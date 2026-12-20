import { EventBus } from './events';
import type {
  AmbientKey,
  AppEvents,
  AtmosphereId,
  BuiltArtwork,
  FocusRect,
  GameMode,
  NumberProgress,
  RegionPaintEntry,
  RegionRuntimeMeta,
  StrokeRecord,
  ToolMode,
  ZoneProgress,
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

const AMBIENT_THRESHOLDS: ReadonlyArray<{ readonly key: AmbientKey; readonly ratio: number }> = [
  { key: 'sea', ratio: 0.2 },
  { key: 'village', ratio: 0.45 },
  { key: 'foliage', ratio: 0.7 },
  { key: 'lanterns', ratio: 0.9 },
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
  private gameModeValue: GameMode;
  private atmosphereValue: AtmosphereId;
  private toolModeValue: ToolMode = 'paint';
  private focusRectValue: FocusRect | null = null;
  private filterPaletteToViewValue = false;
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
  private readonly totalsByNumber = new Map<number, number>();
  private readonly paintedByNumber = new Map<number, number>();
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

    for (const color of artwork.palette) {
      this.totalsByNumber.set(color.numberId, 0);
      this.paintedByNumber.set(color.numberId, 0);
    }

    for (const region of artwork.regions) {
      this.totalsByNumber.set(
        region.numberId,
        (this.totalsByNumber.get(region.numberId) ?? 0) + 1,
      );
    }

    this.activeNumberIdValue =
      this.findFirstUnpaintedNumber() ?? artwork.palette[0]?.numberId ?? 1;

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

  get gameMode(): GameMode {
    return this.gameModeValue;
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

  get toolMode(): ToolMode {
    return this.toolModeValue;
  }

  get focusRect(): FocusRect | null {
    return this.focusRectValue;
  }

  get filterPaletteToView(): boolean {
    return this.filterPaletteToViewValue;
  }

  setFocusRect(rect: FocusRect | null): void {
    this.focusRectValue = rect;
    this.events.emit('focusRectChanged', rect);
  }

  setFilterPaletteToView(enabled: boolean): void {
    if (this.filterPaletteToViewValue === enabled) return;
    this.filterPaletteToViewValue = enabled;
    this.events.emit('paletteFilterChanged', enabled);
  }

  /**
   * Progreso de los 6 bloques sugeridos (cuadrícula 3×2).
   */
  getZoneProgressList(): ReadonlyArray<ZoneProgress> {
    const cols = 3;
    const rows = 2;
    const counts = Array.from({ length: cols * rows }, () => ({ painted: 0, total: 0 }));

    for (const region of this.artwork.regions) {
      const col = Math.min(cols - 1, Math.max(0, Math.floor(region.labelU * cols)));
      const row = Math.min(rows - 1, Math.max(0, Math.floor(region.labelV * rows)));
      const idx = row * cols + col;
      const cell = counts[idx];
      if (!cell) continue;
      cell.total++;
      if (this.entries.has(region.id)) cell.painted++;
    }

    const result: ZoneProgress[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        const c = counts[idx] ?? { painted: 0, total: 0 };
        result.push({
          index: idx,
          col,
          row,
          rect: {
            minU: col / cols,
            minV: row / rows,
            maxU: (col + 1) / cols,
            maxV: (row + 1) / rows,
            label: `Zona ${idx + 1}`,
            zoneIndex: idx,
          },
          painted: c.painted,
          total: c.total,
          ratio: c.total > 0 ? c.painted / c.total : 1,
        });
      }
    }
    return result;
  }

  findNextIncompleteZone(afterIndex = -1): ZoneProgress | null {
    const zones = this.getZoneProgressList();
    for (let step = 1; step <= zones.length; step++) {
      const idx = (afterIndex + step) % zones.length;
      const z = zones[idx];
      if (z && z.total > 0 && z.painted < z.total) {
        return z;
      }
    }
    return null;
  }

  /**
   * Devuelve el conjunto de colores que tienen al menos una región pendiente
   * intersectando el rectángulo UV dado.
   */
  getNumbersVisibleInRect(rect: { minU: number; minV: number; maxU: number; maxV: number }): Set<number> {
    const visible = new Set<number>();
    for (const region of this.artwork.regions) {
      if (this.entries.has(region.id)) continue;
      const intersects =
        region.bbox.maxU >= rect.minU &&
        region.bbox.minU <= rect.maxU &&
        region.bbox.maxV >= rect.minV &&
        region.bbox.minV <= rect.maxV;
      if (intersects) {
        visible.add(region.numberId);
      }
    }
    return visible;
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

  get completionRatio(): number {
    return this.totalCount > 0 ? this.paintedCount / this.totalCount : 0;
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
    if (!this.totalsByNumber.has(numberId)) return;
    this.activeNumberIdValue = numberId;
    this.stateDirty = true;
    this.events.emit('activeNumberChanged', numberId);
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

  getNumberProgress(numberId: number): NumberProgress {
    const total = this.totalsByNumber.get(numberId) ?? 0;
    const painted = this.paintedByNumber.get(numberId) ?? 0;
    return {
      numberId,
      painted,
      total,
      ratio: total > 0 ? painted / total : 1,
    };
  }

  findFirstUnpaintedNumber(): number | null {
    for (const color of this.artwork.palette) {
      const p = this.getNumberProgress(color.numberId);
      if (p.total > 0 && p.painted < p.total) {
        return color.numberId;
      }
    }
    return null;
  }

  findNextUnpaintedNumber(fromNumberId: number): number | null {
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

  findUnpaintedRegionsForActiveNumber(): ReadonlyArray<RegionRuntimeMeta> {
    const list: RegionRuntimeMeta[] = [];
    for (const region of this.artwork.regions) {
      if (this.entries.has(region.id)) continue;
      if (region.numberId !== this.activeNumberIdValue) continue;
      list.push(region);
    }
    return list;
  }

  /**
   * Encuentra la región pendiente prioritaria para la brújula guía (priorizando
   * zonas pequeñas difíciles de localizar del número activo).
   */
  findGuideRegion(): RegionRuntimeMeta | null {
    let candidates = this.findUnpaintedRegionsForActiveNumber();
    if (candidates.length === 0) {
      const nextNum = this.findFirstUnpaintedNumber();
      if (nextNum !== null) {
        this.setActiveNumber(nextNum);
        candidates = this.findUnpaintedRegionsForActiveNumber();
      }
    }
    if (candidates.length === 0) return null;

    // Si hay una zona enfocada, priorizar primero las regiones pendientes dentro de ella.
    const rect = this.focusRectValue;
    if (rect) {
      const inside = candidates.filter(
        (r) =>
          r.labelU >= rect.minU &&
          r.labelU <= rect.maxU &&
          r.labelV >= rect.minV &&
          r.labelV <= rect.maxV,
      );
      if (inside.length > 0) {
        candidates = inside;
      }
    }

    const sorted = [...candidates].sort((a, b) => a.inscribedRadiusPx - b.inscribedRadiusPx);
    return sorted[0] ?? null;
  }

  /**
   * Selecciona un racimo de regiones sin pintar cercanas para la Gota de Resonancia.
   */
  findRegionsForResonance(
    centerU: number,
    centerV: number,
    maxCount = 12,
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
      if (item.dist <= 0.65) chosen.push(item.meta);
    }
    for (const item of others) {
      if (chosen.length >= maxCount) break;
      if (item.dist <= 0.42) chosen.push(item.meta);
    }
    return chosen;
  }

  paintRegion(regionId: number, originU: number, originV: number, nowMs: number): boolean {
    if (this.timelapseActiveValue) return false;
    const meta = this.artwork.regionById.get(regionId);
    if (!meta) return false;
    if (meta.numberId !== this.activeNumberIdValue) return false;
    if (this.entries.has(regionId)) return false;

    return this.commitRegionPaint(meta, originU, originV, nowMs);
  }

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

    const nextNumPainted = (this.paintedByNumber.get(meta.numberId) ?? 0) + 1;
    this.paintedByNumber.set(meta.numberId, nextNumPainted);

    this.strokeHistory.push({
      timestampMs: Math.max(0, Math.round(nowMs - this.startTimeMs)),
      regionId: meta.id,
      originU: u,
      originV: v,
    });

    this.stateDirty = true;

    this.events.emit('regionPainted', {
      regionId: meta.id,
      numberId: meta.numberId,
      materialId: meta.materialId,
      areaNorm: meta.areaNorm,
      paintedCount: this.paintedCount,
      totalCount: this.totalCount,
    });

    const numTotal = this.totalsByNumber.get(meta.numberId) ?? 0;
    if (numTotal > 0 && nextNumPainted >= numTotal) {
      this.materialFlashUntilMs.set(meta.numberId, nowMs + 950);
      this.events.emit('numberCompleted', meta.numberId);
    }

    const ratio = this.completionRatio;
    for (const threshold of AMBIENT_THRESHOLDS) {
      if (!this.awakeAmbients.has(threshold.key) && ratio >= threshold.ratio) {
        this.awakeAmbients.add(threshold.key);
        this.events.emit('ambientAwakened', threshold.key);
      }
    }

    if (this.isCompleted && !this.completedEmitted) {
      this.completedEmitted = true;
      this.events.emit('artworkCompleted', undefined);
    }

    return true;
  }

  restoreFromStrokes(strokes: ReadonlyArray<StrokeRecord>, savedNumber?: number): void {
    this.entries.clear();
    this.strokeHistory.length = 0;
    this.awakeAmbients.clear();
    this.materialFlashUntilMs.clear();

    for (const color of this.artwork.palette) {
      this.paintedByNumber.set(color.numberId, 0);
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

      this.paintedByNumber.set(
        meta.numberId,
        (this.paintedByNumber.get(meta.numberId) ?? 0) + 1,
      );

      this.strokeHistory.push({
        timestampMs: stroke.timestampMs,
        regionId: meta.id,
        originU: u,
        originV: v,
      });
    }

    const ratio = this.completionRatio;
    for (const threshold of AMBIENT_THRESHOLDS) {
      if (ratio >= threshold.ratio) {
        this.awakeAmbients.add(threshold.key);
      }
    }

    if (savedNumber && this.totalsByNumber.has(savedNumber)) {
      const prog = this.getNumberProgress(savedNumber);
      if (prog.painted < prog.total) {
        this.activeNumberIdValue = savedNumber;
      } else {
        const next = this.findFirstUnpaintedNumber();
        if (next !== null) this.activeNumberIdValue = next;
      }
    } else {
      const next = this.findFirstUnpaintedNumber();
      if (next !== null) this.activeNumberIdValue = next;
    }

    this.completedEmitted = this.isCompleted;
    this.restoredCompletedValue = this.isCompleted;
    this.stateDirty = true;
  }

  // --- Timelapse ---

  beginTimelapseReplay(): void {
    this.timelapseActiveValue = true;
    this.replayEntries.clear();
    this.stateDirty = true;
    this.events.emit('timelapseStarted', undefined);
  }

  applyTimelapseStroke(record: StrokeRecord, nowMs: number, durationMs = 460): void {
    if (!this.timelapseActiveValue) return;
    const meta = this.artwork.regionById.get(record.regionId);
    if (!meta || this.replayEntries.has(record.regionId)) return;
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
      if (nowMs < until) return true;
    }
    return false;
  }

  /**
   * Textura de estado `texWidth × 3` (RGBA32F, NEAREST):
   * - Fila 0: (progress, originU, originV, maxRadius)
   * - Fila 1: (baseR, baseG, baseB, highlightFlag)
   * - Fila 2: (1.0, flashWave, ambientAwake, 0.0)
   */
  writeStateTexture(target: Float32Array, texWidth: number, nowMs: number): void {
    const row1Offset = texWidth * 4;
    const row2Offset = texWidth * 8;
    const source = this.timelapseActiveValue ? this.replayEntries : this.entries;
    const ambientGlobal = this.awakeAmbients.has('sea') ? 1 : 0;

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

      const isHighlighted =
        !this.timelapseActiveValue && !entry && meta.numberId === this.activeNumberIdValue ? 1 : 0;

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

      target[idx2] = 1.0;
      target[idx2 + 1] = flashWave;
      target[idx2 + 2] = ambientGlobal;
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

    for (const color of this.artwork.palette) {
      this.paintedByNumber.set(color.numberId, 0);
    }

    this.activeNumberIdValue =
      this.findFirstUnpaintedNumber() ?? this.artwork.palette[0]?.numberId ?? 1;
    this.focusRectValue = null;
    this.filterPaletteToViewValue = false;
    this.stateDirty = true;

    this.events.emit('focusRectChanged', null);
    this.events.emit('paletteFilterChanged', false);
    this.events.emit('hudVisibilityChanged', true);
    this.events.emit('stateReset', undefined);
    this.events.emit('activeNumberChanged', this.activeNumberIdValue);
  }
}
