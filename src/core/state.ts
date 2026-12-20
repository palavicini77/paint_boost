import { EventBus } from './events';
import type {
  AmbientKey,
  AppEvents,
  AtmosphereId,
  BuiltArtwork,
  GameMode,
  LayerProgress,
  NumberProgress,
  RegionPaintEntry,
  RegionRuntimeMeta,
  StrokeRecord,
  ToolMode,
} from './types';

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function computeMaxRadius(meta: RegionRuntimeMeta, originU: number, originV: number): number {
  const corners: ReadonlyArray<readonly [number, number]> = [
    [meta.bbox.minU, meta.bbox.minV],
    [meta.bbox.maxU, meta.bbox.minV],
    [meta.bbox.minU, meta.bbox.maxV],
    [meta.bbox.maxU, meta.bbox.maxV],
  ];
  let maxDist = 0.02;
  for (const [cu, cv] of corners) {
    const du = cu - originU;
    const dv = cv - originV;
    const dist = Math.hypot(du, dv);
    if (dist > maxDist) maxDist = dist;
  }
  return maxDist;
}

const AMBIENT_KEYS: ReadonlyArray<{ readonly key: AmbientKey; readonly layer: number }> = [
  { key: 'sea', layer: 2 },
  { key: 'village', layer: 3 },
  { key: 'foliage', layer: 4 },
  { key: 'lanterns', layer: 5 },
];

export interface PaintStateOptions {
  readonly mode?: GameMode;
  readonly atmosphere?: AtmosphereId;
  readonly reducedMotionOverride?: boolean | null;
  readonly highContrastNumbers?: boolean;
}

export class PaintState {
  readonly artwork: BuiltArtwork;
  readonly events = new EventBus<AppEvents>();

  private activeNumberIdValue: number;
  private activeLayerValue: number;
  private gameModeValue: GameMode;
  private atmosphereValue: AtmosphereId;
  private toolModeValue: ToolMode = 'paint';
  private hudVisibleValue = true;
  private systemReducedMotion = false;
  private reducedMotionOverrideValue: boolean | null = null;
  private highContrastNumbersValue = false;
  private completedEmitted = false;
  private restoredCompletedValue = false;
  private timelapseActiveValue = false;
  private startTimeMs = performance.now();

  private readonly entries = new Map<number, RegionPaintEntry>();
  private readonly replayEntries = new Map<number, RegionPaintEntry>();
  private readonly totalsGlobalByNumber = new Map<number, number>();
  private readonly paintedGlobalByNumber = new Map<number, number>();
  private readonly totalsByLayer = new Map<number, number>();
  private readonly paintedByLayer = new Map<number, number>();
  private readonly totalsByLayerAndNumber = new Map<string, number>();
  private readonly paintedByLayerAndNumber = new Map<string, number>();
  private readonly awakeAmbients = new Set<AmbientKey>();
  private readonly materialFlashUntilMs = new Map<number, number>();
  private readonly strokeHistory: StrokeRecord[] = [];
  private stateDirty = true;

  private readonly mq: MediaQueryList | null = null;
  private readonly onMotionChange: ((event: MediaQueryListEvent) => void) | null = null;

  constructor(artwork: BuiltArtwork, options?: PaintStateOptions) {
    this.artwork = artwork;
    this.gameModeValue = options?.mode ?? 'atelier';
    this.atmosphereValue = options?.atmosphere ?? 'noon';
    this.reducedMotionOverrideValue = options?.reducedMotionOverride ?? null;
    this.highContrastNumbersValue = options?.highContrastNumbers ?? false;
    this.activeLayerValue = artwork.layers[0]?.index ?? 1;

    for (const layer of artwork.layers) {
      this.totalsByLayer.set(layer.index, 0);
      this.paintedByLayer.set(layer.index, 0);
      for (const mat of artwork.palette) {
        const key = `${layer.index}:${mat.numberId}`;
        this.totalsByLayerAndNumber.set(key, 0);
        this.paintedByLayerAndNumber.set(key, 0);
      }
    }

    for (const mat of artwork.palette) {
      this.totalsGlobalByNumber.set(mat.numberId, 0);
      this.paintedGlobalByNumber.set(mat.numberId, 0);
    }

    for (const region of artwork.regions) {
      this.totalsGlobalByNumber.set(
        region.numberId,
        (this.totalsGlobalByNumber.get(region.numberId) ?? 0) + 1,
      );
      this.totalsByLayer.set(
        region.layer,
        (this.totalsByLayer.get(region.layer) ?? 0) + 1,
      );
      const key = `${region.layer}:${region.numberId}`;
      this.totalsByLayerAndNumber.set(
        key,
        (this.totalsByLayerAndNumber.get(key) ?? 0) + 1,
      );
    }

    this.activeNumberIdValue =
      (this.gameModeValue === 'atelier'
        ? this.findFirstUnpaintedNumberInLayer(this.activeLayerValue)
        : this.findFirstUnpaintedNumberGlobal()) ??
      artwork.palette[0]?.numberId ??
      1;

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.systemReducedMotion = this.mq.matches;
      this.onMotionChange = (event: MediaQueryListEvent): void => {
        this.systemReducedMotion = event.matches;
        this.stateDirty = true;
      };
      this.mq.addEventListener('change', this.onMotionChange);
    }
  }

  dispose(): void {
    if (this.mq && this.onMotionChange) {
      this.mq.removeEventListener('change', this.onMotionChange);
    }
  }

  get activeNumberId(): number {
    return this.activeNumberIdValue;
  }

  get activeLayer(): number {
    return this.activeLayerValue;
  }

  get gameMode(): GameMode {
    return this.gameModeValue;
  }

  get isLayeredMode(): boolean {
    return this.gameModeValue === 'atelier';
  }

  get atmosphere(): AtmosphereId {
    return this.atmosphereValue;
  }

  get highContrastNumbers(): boolean {
    return this.highContrastNumbersValue;
  }

  get reducedMotionOverride(): boolean | null {
    return this.reducedMotionOverrideValue;
  }

  get reducedMotion(): boolean {
    return this.reducedMotionOverrideValue !== null
      ? this.reducedMotionOverrideValue
      : this.systemReducedMotion;
  }

  get maxLayerIndex(): number {
    const last = this.artwork.layers[this.artwork.layers.length - 1];
    return last?.index ?? 5;
  }

  get toolMode(): ToolMode {
    return this.toolModeValue;
  }

  get hudVisible(): boolean {
    return this.hudVisibleValue;
  }

  get timelapseActive(): boolean {
    return this.timelapseActiveValue;
  }

  get paintedCount(): number {
    return this.entries.size;
  }

  get totalCount(): number {
    return this.artwork.regions.length;
  }

  get isCompleted(): boolean {
    return this.totalCount > 0 && this.paintedCount >= this.totalCount;
  }

  get wasRestoredCompleted(): boolean {
    return this.restoredCompletedValue;
  }

  get strokes(): ReadonlyArray<StrokeRecord> {
    return this.strokeHistory;
  }

  isAmbientAwake(key: AmbientKey): boolean {
    return this.awakeAmbients.has(key);
  }

  setGameMode(mode: GameMode): void {
    if (this.gameModeValue === mode) return;
    this.gameModeValue = mode;
    this.stateDirty = true;
    this.events.emit('modeChanged', mode);
  }

  setAtmosphere(atmosphere: AtmosphereId): void {
    if (this.atmosphereValue === atmosphere) return;
    this.atmosphereValue = atmosphere;
    this.stateDirty = true;
    this.events.emit('atmosphereChanged', atmosphere);
  }

  setReducedMotionOverride(override: boolean | null): void {
    if (this.reducedMotionOverrideValue === override) return;
    this.reducedMotionOverrideValue = override;
    this.stateDirty = true;
  }

  setHighContrastNumbers(enabled: boolean): void {
    if (this.highContrastNumbersValue === enabled) return;
    this.highContrastNumbersValue = enabled;
  }

  setActiveNumber(numberId: number): void {
    if (this.activeNumberIdValue === numberId) return;
    if (!this.totalsGlobalByNumber.has(numberId)) return;
    this.activeNumberIdValue = numberId;
    this.stateDirty = true;
    this.events.emit('activeNumberChanged', numberId);
  }

  setActiveLayer(layerIndex: number): void {
    if (this.activeLayerValue === layerIndex) return;
    if (!this.artwork.layerByIndex.has(layerIndex)) return;
    this.activeLayerValue = layerIndex;
    this.stateDirty = true;
    this.events.emit('layerChanged', layerIndex);
  }

  setToolMode(mode: ToolMode): void {
    if (this.toolModeValue === mode) return;
    this.toolModeValue = mode;
    this.events.emit('toolModeChanged', mode);
  }

  toggleHudVisible(): void {
    this.hudVisibleValue = !this.hudVisibleValue;
    this.events.emit('hudVisibilityChanged', this.hudVisibleValue);
  }

  isRegionPainted(regionId: number): boolean {
    return this.entries.has(regionId);
  }

  getRegionProgress(regionId: number, nowMs: number): number {
    const source = this.timelapseActiveValue ? this.replayEntries : this.entries;
    const entry = source.get(regionId);
    if (!entry) return 0;
    if (this.reducedMotion && !this.timelapseActiveValue) return 1;
    if (entry.durationMs <= 0) return 1;
    const raw = (nowMs - entry.startedAtMs) / entry.durationMs;
    return easeOutCubic(raw);
  }

  getNumberProgress(numberId: number, layerIndex?: number): NumberProgress {
    if (layerIndex !== undefined) {
      const key = `${layerIndex}:${numberId}`;
      const total = this.totalsByLayerAndNumber.get(key) ?? 0;
      const painted = this.paintedByLayerAndNumber.get(key) ?? 0;
      return {
        numberId,
        painted,
        total,
        ratio: total > 0 ? painted / total : 0,
      };
    }
    const total = this.totalsGlobalByNumber.get(numberId) ?? 0;
    const painted = this.paintedGlobalByNumber.get(numberId) ?? 0;
    return {
      numberId,
      painted,
      total,
      ratio: total > 0 ? painted / total : 1,
    };
  }

  getLayerProgress(layerIndex: number): LayerProgress {
    const layer = this.artwork.layerByIndex.get(layerIndex);
    const total = this.totalsByLayer.get(layerIndex) ?? 0;
    const painted = this.paintedByLayer.get(layerIndex) ?? 0;
    return {
      layerIndex,
      name: layer?.name ?? `Capa ${layerIndex}`,
      roman: layer?.roman ?? String(layerIndex),
      painted,
      total,
      ratio: total > 0 ? painted / total : 1,
    };
  }

  findFirstUnpaintedNumberGlobal(): number | null {
    for (const mat of this.artwork.palette) {
      const p = this.getNumberProgress(mat.numberId);
      if (p.total > 0 && p.painted < p.total) {
        return mat.numberId;
      }
    }
    return null;
  }

  findNextUnpaintedNumberGlobal(fromNumberId: number): number | null {
    const palette = this.artwork.palette;
    const startIdx = Math.max(0, palette.findIndex((p) => p.numberId === fromNumberId));
    for (let step = 1; step <= palette.length; step++) {
      const candidate = palette[(startIdx + step) % palette.length];
      if (!candidate) continue;
      const p = this.getNumberProgress(candidate.numberId);
      if (p.total > 0 && p.painted < p.total) {
        return candidate.numberId;
      }
    }
    return null;
  }

  findFirstUnpaintedNumberInLayer(layerIndex: number): number | null {
    for (const mat of this.artwork.palette) {
      const p = this.getNumberProgress(mat.numberId, layerIndex);
      if (p.total > 0 && p.painted < p.total) {
        return mat.numberId;
      }
    }
    return null;
  }

  findNextUnpaintedNumberInLayer(layerIndex: number, fromNumberId: number): number | null {
    const palette = this.artwork.palette;
    const startIdx = Math.max(0, palette.findIndex((p) => p.numberId === fromNumberId));
    for (let step = 1; step <= palette.length; step++) {
      const candidate = palette[(startIdx + step) % palette.length];
      if (!candidate) continue;
      const p = this.getNumberProgress(candidate.numberId, layerIndex);
      if (p.total > 0 && p.painted < p.total) {
        return candidate.numberId;
      }
    }
    return null;
  }

  findNextIncompleteLayer(fromLayerIndex: number): number | null {
    for (const layer of this.artwork.layers) {
      if (layer.index <= fromLayerIndex) continue;
      const progress = this.getLayerProgress(layer.index);
      if (progress.total > 0 && progress.painted < progress.total) {
        return layer.index;
      }
    }
    for (const layer of this.artwork.layers) {
      const progress = this.getLayerProgress(layer.index);
      if (progress.total > 0 && progress.painted < progress.total) {
        return layer.index;
      }
    }
    return null;
  }

  findUnpaintedRegionsForActiveNumber(): ReadonlyArray<RegionRuntimeMeta> {
    const list: RegionRuntimeMeta[] = [];
    for (const region of this.artwork.regions) {
      if (this.entries.has(region.id)) continue;
      if (this.isLayeredMode && region.layer !== this.activeLayerValue) continue;
      if (region.numberId !== this.activeNumberIdValue) continue;
      list.push(region);
    }
    return list;
  }

  /**
   * Encuentra la mejor región pendiente para la brújula guía.
   * Prioriza las regiones del número activo (y capa activa en Atelier), y si
   * ese número ya está completo, busca el siguiente número pendiente.
   */
  findGuideRegion(): RegionRuntimeMeta | null {
    let candidates = this.findUnpaintedRegionsForActiveNumber();
    if (candidates.length === 0) {
      const nextNum = this.isLayeredMode
        ? this.findFirstUnpaintedNumberInLayer(this.activeLayerValue)
        : this.findFirstUnpaintedNumberGlobal();
      if (nextNum !== null) {
        this.setActiveNumber(nextNum);
        candidates = this.findUnpaintedRegionsForActiveNumber();
      }
    }
    if (candidates.length === 0) return null;

    // Priorizar regiones pequeñas para ayudar cuando quedan detalles finos.
    const sorted = [...candidates].sort((a, b) => a.areaNorm - b.areaNorm);
    return sorted[0] ?? null;
  }

  /**
   * Selecciona un racimo de regiones sin pintar alrededor de (centerU, centerV)
   * para la cascada de la Gota de Resonancia en modo Flujo.
   */
  findRegionsForResonance(
    centerU: number,
    centerV: number,
    maxCount = 9,
  ): ReadonlyArray<RegionRuntimeMeta> {
    const sameNumber: Array<{ meta: RegionRuntimeMeta; dist: number }> = [];
    const others: Array<{ meta: RegionRuntimeMeta; dist: number }> = [];

    for (const meta of this.artwork.regions) {
      if (this.entries.has(meta.id)) continue;
      const du = (meta.labelU - centerU) * this.artwork.aspectRatio;
      const dv = meta.labelV - centerV;
      const dist = Math.hypot(du, dv);
      if (meta.numberId === this.activeNumberIdValue) {
        sameNumber.push({ meta, dist });
      } else {
        others.push({ meta, dist });
      }
    }

    sameNumber.sort((a, b) => a.dist - b.dist);
    others.sort((a, b) => a.dist - b.dist);

    const chosen: RegionRuntimeMeta[] = [];
    for (const item of sameNumber) {
      if (chosen.length >= maxCount) break;
      chosen.push(item.meta);
    }
    for (const item of others) {
      if (chosen.length >= maxCount) break;
      if (item.dist <= 0.48) {
        chosen.push(item.meta);
      }
    }
    return chosen;
  }

  paintRegion(regionId: number, originU: number, originV: number, nowMs: number): boolean {
    if (this.timelapseActiveValue) return false;
    const meta = this.artwork.regionById.get(regionId);
    if (!meta) return false;
    if (this.isLayeredMode && meta.layer !== this.activeLayerValue) return false;
    if (meta.numberId !== this.activeNumberIdValue) return false;
    if (this.entries.has(regionId)) return false;

    return this.commitRegionPaint(meta, originU, originV, nowMs);
  }

  /**
   * Pinta una región por efecto especial (Gota de Resonancia) independientemente
   * de la capa o número activo.
   */
  paintRegionForce(
    regionId: number,
    originU: number,
    originV: number,
    nowMs: number,
    durationMsOverride?: number,
  ): boolean {
    if (this.timelapseActiveValue) return false;
    const meta = this.artwork.regionById.get(regionId);
    if (!meta || this.entries.has(regionId)) return false;
    return this.commitRegionPaint(meta, originU, originV, nowMs, durationMsOverride);
  }

  private commitRegionPaint(
    meta: RegionRuntimeMeta,
    originU: number,
    originV: number,
    nowMs: number,
    durationMsOverride?: number,
  ): boolean {
    const u = clamp01(originU);
    const v = clamp01(originV);
    const durationMs = this.reducedMotion
      ? 110
      : (durationMsOverride ?? meta.fillDurationMs);
    const maxRadius = computeMaxRadius(meta, u, v);

    this.entries.set(meta.id, {
      regionId: meta.id,
      startedAtMs: nowMs,
      durationMs,
      originU: u,
      originV: v,
      maxRadius,
    });

    const nextGlobalNumPainted = (this.paintedGlobalByNumber.get(meta.numberId) ?? 0) + 1;
    this.paintedGlobalByNumber.set(meta.numberId, nextGlobalNumPainted);

    const nextLayerPainted = (this.paintedByLayer.get(meta.layer) ?? 0) + 1;
    this.paintedByLayer.set(meta.layer, nextLayerPainted);

    const layerNumKey = `${meta.layer}:${meta.numberId}`;
    const nextLayerNumPainted = (this.paintedByLayerAndNumber.get(layerNumKey) ?? 0) + 1;
    this.paintedByLayerAndNumber.set(layerNumKey, nextLayerNumPainted);

    this.strokeHistory.push({
      timestampMs: Math.max(0, Math.round(nowMs - this.startTimeMs)),
      regionId: meta.id,
      originU: u,
      originV: v,
    });

    this.stateDirty = true;

    this.events.emit('regionPainted', {
      regionId: meta.id,
      layer: meta.layer,
      numberId: meta.numberId,
      materialId: meta.materialId,
      areaNorm: meta.areaNorm,
      paintedCount: this.paintedCount,
      totalCount: this.totalCount,
    });

    // En Atelier celebramos completar el número en la capa; en Flujo/Bruma al completarlo globalmente.
    if (this.isLayeredMode) {
      const layerNumTotal = this.totalsByLayerAndNumber.get(layerNumKey) ?? 0;
      if (layerNumTotal > 0 && nextLayerNumPainted >= layerNumTotal) {
        this.materialFlashUntilMs.set(meta.numberId, nowMs + 950);
        this.events.emit('numberCompleted', {
          numberId: meta.numberId,
          layer: meta.layer,
        });
      }
    } else {
      const globalNumTotal = this.totalsGlobalByNumber.get(meta.numberId) ?? 0;
      if (globalNumTotal > 0 && nextGlobalNumPainted >= globalNumTotal) {
        this.materialFlashUntilMs.set(meta.numberId, nowMs + 950);
        this.events.emit('numberCompleted', {
          numberId: meta.numberId,
          layer: meta.layer,
        });
      }
    }

    // Despertar grupos ambientales al completar ≥85% o 100% de su capa.
    const layerTotal = this.totalsByLayer.get(meta.layer) ?? 0;
    if (layerTotal > 0) {
      const ratio = nextLayerPainted / layerTotal;
      for (const spec of AMBIENT_KEYS) {
        if (spec.layer === meta.layer && !this.awakeAmbients.has(spec.key) && ratio >= 0.85) {
          this.awakeAmbients.add(spec.key);
          this.events.emit('ambientAwakened', spec.key);
        }
      }

      if (nextLayerPainted >= layerTotal) {
        const layerDef = this.artwork.layerByIndex.get(meta.layer);
        this.events.emit('layerCompleted', {
          layerIndex: meta.layer,
          name: layerDef?.name ?? `Capa ${meta.layer}`,
          roman: layerDef?.roman ?? String(meta.layer),
        });
      }
    }

    if (this.isCompleted && !this.completedEmitted) {
      this.completedEmitted = true;
      this.events.emit('artworkCompleted', undefined);
    }

    return true;
  }

  /**
   * Restaura progreso persistido instantáneamente sin disparar sonidos ni toasts.
   */
  restoreFromStrokes(
    strokes: ReadonlyArray<StrokeRecord>,
    savedLayer?: number,
    savedNumber?: number,
  ): void {
    this.entries.clear();
    this.strokeHistory.length = 0;
    this.awakeAmbients.clear();
    this.materialFlashUntilMs.clear();

    for (const mat of this.artwork.palette) {
      this.paintedGlobalByNumber.set(mat.numberId, 0);
    }
    for (const layer of this.artwork.layers) {
      this.paintedByLayer.set(layer.index, 0);
      for (const mat of this.artwork.palette) {
        this.paintedByLayerAndNumber.set(`${layer.index}:${mat.numberId}`, 0);
      }
    }

    for (const stroke of strokes) {
      const meta = this.artwork.regionById.get(stroke.regionId);
      if (!meta || this.entries.has(meta.id)) continue;

      const u = clamp01(stroke.originU);
      const v = clamp01(stroke.originV);
      this.entries.set(meta.id, {
        regionId: meta.id,
        startedAtMs: -10000,
        durationMs: 1,
        originU: u,
        originV: v,
        maxRadius: computeMaxRadius(meta, u, v),
      });

      this.paintedGlobalByNumber.set(
        meta.numberId,
        (this.paintedGlobalByNumber.get(meta.numberId) ?? 0) + 1,
      );
      this.paintedByLayer.set(
        meta.layer,
        (this.paintedByLayer.get(meta.layer) ?? 0) + 1,
      );
      const key = `${meta.layer}:${meta.numberId}`;
      this.paintedByLayerAndNumber.set(
        key,
        (this.paintedByLayerAndNumber.get(key) ?? 0) + 1,
      );

      this.strokeHistory.push({
        timestampMs: stroke.timestampMs,
        regionId: meta.id,
        originU: u,
        originV: v,
      });
    }

    for (const spec of AMBIENT_KEYS) {
      const total = this.totalsByLayer.get(spec.layer) ?? 0;
      const painted = this.paintedByLayer.get(spec.layer) ?? 0;
      if (total > 0 && painted / total >= 0.85) {
        this.awakeAmbients.add(spec.key);
      }
    }

    if (savedLayer && this.artwork.layerByIndex.has(savedLayer)) {
      this.activeLayerValue = savedLayer;
    } else if (this.isLayeredMode) {
      const next = this.findNextIncompleteLayer(0);
      if (next !== null) this.activeLayerValue = next;
    }

    if (savedNumber && this.totalsGlobalByNumber.has(savedNumber)) {
      this.activeNumberIdValue = savedNumber;
    } else {
      const candidate = this.isLayeredMode
        ? this.findFirstUnpaintedNumberInLayer(this.activeLayerValue)
        : this.findFirstUnpaintedNumberGlobal();
      if (candidate !== null) this.activeNumberIdValue = candidate;
    }

    this.completedEmitted = this.isCompleted;
    this.restoredCompletedValue = this.isCompleted;
    this.stateDirty = true;
  }

  // --- Soporte de Timelapse ---

  beginTimelapseReplay(): void {
    this.timelapseActiveValue = true;
    this.replayEntries.clear();
    this.stateDirty = true;
    this.events.emit('timelapseStarted', undefined);
  }

  applyTimelapseStroke(record: StrokeRecord, nowMs: number, durationMs = 460): void {
    if (!this.timelapseActiveValue) return;
    const meta = this.artwork.regionById.get(record.regionId);
    if (!meta) return;
    if (this.replayEntries.has(record.regionId)) return;
    const maxRadius = computeMaxRadius(meta, record.originU, record.originV);
    this.replayEntries.set(record.regionId, {
      regionId: record.regionId,
      startedAtMs: nowMs,
      durationMs,
      originU: record.originU,
      originV: record.originV,
      maxRadius,
    });
    this.stateDirty = true;
  }

  endTimelapseReplay(): void {
    this.timelapseActiveValue = false;
    this.replayEntries.clear();
    this.stateDirty = true;
    this.events.emit('timelapseEnded', undefined);
  }

  hasActiveAnimations(nowMs: number): boolean {
    if (this.stateDirty) return true;
    const source = this.timelapseActiveValue ? this.replayEntries : this.entries;
    for (const entry of source.values()) {
      if (nowMs - entry.startedAtMs < entry.durationMs + 40) {
        return true;
      }
    }
    for (const until of this.materialFlashUntilMs.values()) {
      if (nowMs < until) {
        return true;
      }
    }
    return false;
  }

  /**
   * Vuelca el estado de todas las regiones en la textura Float32 (texWidth * 3 * 4):
   * - Fila 0: (progress, originU, originV, maxRadius)
   * - Fila 1: (baseR, baseG, baseB, highlightFlag)
   * - Fila 2: (opacity, flashWave, ambientAwake, 0)
   */
  writeStateTexture(target: Float32Array, texWidth: number, nowMs: number): void {
    const row1Offset = texWidth * 4;
    const row2Offset = texWidth * 8;
    const source = this.timelapseActiveValue ? this.replayEntries : this.entries;
    const layered = this.isLayeredMode;

    for (const meta of this.artwork.regions) {
      const col = meta.id;
      if (col <= 0 || col >= texWidth) continue;

      const idx0 = col * 4;
      const idx1 = row1Offset + col * 4;
      const idx2 = row2Offset + col * 4;
      const entry = source.get(col);

      if (entry) {
        const raw = (nowMs - entry.startedAtMs) / Math.max(1, entry.durationMs);
        const progress = raw >= 1 ? 1 : easeOutCubic(raw);
        target[idx0] = progress;
        target[idx0 + 1] = entry.originU;
        target[idx0 + 2] = entry.originV;
        target[idx0 + 3] = entry.maxRadius;
      } else {
        target[idx0] = 0;
        target[idx0 + 1] = meta.labelU;
        target[idx0 + 2] = meta.labelV;
        target[idx0 + 3] = 0.05;
      }

      const matchesLayer = !layered || meta.layer === this.activeLayerValue;
      const isHighlighted =
        !this.timelapseActiveValue &&
        !entry &&
        matchesLayer &&
        meta.numberId === this.activeNumberIdValue
          ? 1
          : 0;

      target[idx1] = meta.baseRgb[0];
      target[idx1 + 1] = meta.baseRgb[1];
      target[idx1 + 2] = meta.baseRgb[2];
      target[idx1 + 3] = isHighlighted;

      let flashWave = 0;
      const flashUntil = this.materialFlashUntilMs.get(meta.numberId);
      if (flashUntil && nowMs < flashUntil && entry) {
        const t = 1 - (flashUntil - nowMs) / 950;
        flashWave = Math.sin(clamp01(t) * Math.PI);
      }

      const layerDef = this.artwork.layerByIndex.get(meta.layer);
      const ambientFlag =
        layerDef?.ambientKey && this.awakeAmbients.has(layerDef.ambientKey) ? 1 : 0;

      target[idx2] = meta.opacity;
      target[idx2 + 1] = flashWave;
      target[idx2 + 2] = ambientFlag;
      target[idx2 + 3] = 0;
    }

    this.stateDirty = false;
  }

  markDirty(): void {
    this.stateDirty = true;
  }

  reset(): void {
    this.entries.clear();
    this.replayEntries.clear();
    this.awakeAmbients.clear();
    this.materialFlashUntilMs.clear();
    this.strokeHistory.length = 0;
    this.completedEmitted = false;
    this.restoredCompletedValue = false;
    this.timelapseActiveValue = false;
    this.startTimeMs = performance.now();
    this.hudVisibleValue = true;

    for (const mat of this.artwork.palette) {
      this.paintedGlobalByNumber.set(mat.numberId, 0);
    }
    for (const layer of this.artwork.layers) {
      this.paintedByLayer.set(layer.index, 0);
      for (const mat of this.artwork.palette) {
        this.paintedByLayerAndNumber.set(`${layer.index}:${mat.numberId}`, 0);
      }
    }

    this.activeLayerValue = this.artwork.layers[0]?.index ?? 1;
    this.activeNumberIdValue =
      (this.isLayeredMode
        ? this.findFirstUnpaintedNumberInLayer(this.activeLayerValue)
        : this.findFirstUnpaintedNumberGlobal()) ??
      this.artwork.palette[0]?.numberId ??
      1;
    this.stateDirty = true;

    this.events.emit('hudVisibilityChanged', true);
    this.events.emit('stateReset', undefined);
    this.events.emit('layerChanged', this.activeLayerValue);
    this.events.emit('activeNumberChanged', this.activeNumberIdValue);
  }
}
