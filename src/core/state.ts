import { getDifficulty } from '../materials/difficulties';
import { getTechnique } from '../materials/techniques';
import { EventBus } from './events';
import type {
  AmbientKey,
  AppEvents,
  AtmosphereId,
  BuiltArtwork,
  FocusRect,
  NumberProgress,
  PaintingTechnique,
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
  readonly technique?: PaintingTechnique;
  readonly atmosphere?: AtmosphereId;
  readonly reducedMotionOverride?: boolean | null;
  readonly highContrastNumbers?: boolean;
}

export class PaintState {
  readonly artwork: BuiltArtwork;
  readonly events = new EventBus<AppEvents>();

  private activeNumberIdValue: number;
  private techniqueValue: PaintingTechnique;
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
  private readonly colorHexByNumber = new Map<number, string>();
  private readonly zoneTotals: number[] = [];
  private readonly zonePainted: number[] = [];
  private readonly completedZoneIndices = new Set<number>();
  private readonly awakeAmbients = new Set<AmbientKey>();
  private readonly materialFlashUntilMs = new Map<number, number>();
  private readonly strokeHistory: StrokeRecord[] = [];
  private stateDirty = true;

  private readonly mq: MediaQueryList | null = null;
  private readonly onMotionChange: ((event: MediaQueryListEvent) => void) | null = null;

  constructor(artwork: BuiltArtwork, options?: PaintStateOptions) {
    this.artwork = artwork;
    this.techniqueValue = options?.technique ?? 'watercolor';
    this.atmosphereValue = options?.atmosphere ?? 'noon';
    this.reducedMotionOverrideValue = options?.reducedMotionOverride ?? null;
    this.highContrastNumbersValue = options?.highContrastNumbers ?? false;

    for (const color of artwork.palette) {
      this.totalsByNumber.set(color.numberId, 0);
      this.paintedByNumber.set(color.numberId, 0);
      this.colorHexByNumber.set(color.numberId, color.hex);
    }

    const { cols, rows } = this.getZoneGridDims();
    for (let i = 0; i < cols * rows; i++) {
      this.zoneTotals.push(0);
      this.zonePainted.push(0);
    }

    for (const region of artwork.regions) {
      this.totalsByNumber.set(
        region.numberId,
        (this.totalsByNumber.get(region.numberId) ?? 0) + 1,
      );
      const zIdx = this.getRegionZoneIndex(region);
      this.zoneTotals[zIdx] = (this.zoneTotals[zIdx] ?? 0) + 1;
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

  get technique(): PaintingTechnique {
    return this.techniqueValue;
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

  getZoneGridDims(): { cols: number; rows: number } {
    const def = getDifficulty(this.artwork.difficulty);
    return { cols: def.gridCols, rows: def.gridRows };
  }

  private getRegionZoneIndex(region: RegionRuntimeMeta): number {
    const { cols, rows } = this.getZoneGridDims();
    const col = Math.min(cols - 1, Math.max(0, Math.floor(region.labelU * cols)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(region.labelV * rows)));
    return row * cols + col;
  }

  private getZoneRectByIndex(zoneIndex: number): FocusRect {
    const { cols, rows } = this.getZoneGridDims();
    const col = zoneIndex % cols;
    const row = Math.floor(zoneIndex / cols);
    return {
      minU: col / cols,
      minV: row / rows,
      maxU: (col + 1) / cols,
      maxV: (row + 1) / rows,
      label: `Zona ${zoneIndex + 1}`,
      zoneIndex,
    };
  }

  /**
   * Progreso de los bloques sugeridos adaptados a la dificultad (3×2, 4×3 o 5×4).
   */
  getZoneProgressList(): ReadonlyArray<ZoneProgress> {
    const { cols, rows } = this.getZoneGridDims();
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
   * Devuelve los colores con al menos una región pendiente intersectando el rectángulo UV.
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

  findNextVisibleUnpaintedNumber(
    rect: { minU: number; minV: number; maxU: number; maxV: number },
    fromNumberId: number,
  ): number | null {
    const visible = this.getNumbersVisibleInRect(rect);
    if (visible.size === 0) return this.findNextUnpaintedNumber(fromNumberId);
    const palette = this.artwork.palette;
    const startIdx = Math.max(0, palette.findIndex((p) => p.numberId === fromNumberId));
    for (let step = 1; step <= palette.length; step++) {
      const candidate = palette[(startIdx + step) % palette.length];
      if (candidate && visible.has(candidate.numberId)) {
        return candidate.numberId;
      }
    }
    return this.findNextUnpaintedNumber(fromNumberId);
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

  setTechnique(technique: PaintingTechnique): void {
    if (this.techniqueValue === technique) return;
    this.techniqueValue = technique;
    this.stateDirty = true;
    this.events.emit('techniqueChanged', technique);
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

  paintRegion(regionId: number, originU: number, originV: number, nowMs: number): boolean {
    if (this.timelapseActiveValue) return false;
    const meta = this.artwork.regionById.get(regionId);
    if (!meta) return false;
    if (meta.numberId !== this.activeNumberIdValue) return false;
    if (this.entries.has(regionId)) return false;

    return this.commitRegionPaint(meta, originU, originV, nowMs);
  }

  private commitRegionPaint(
    meta: RegionRuntimeMeta,
    originU: number,
    originV: number,
    nowMs: number,
  ): boolean {
    const u = clamp01(originU);
    const v = clamp01(originV);
    const tech = getTechnique(this.techniqueValue);
    const durationMs = this.reducedMotion
      ? 110
      : Math.round(meta.fillDurationMs * tech.fillDurationScale);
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
      originU: u,
      originV: v,
      colorHex: this.colorHexByNumber.get(meta.numberId) ?? '#1B6599',
      paintedCount: this.paintedCount,
      totalCount: this.totalCount,
    });

    // Detección O(1) de bloque sugerido completado.
    const zIdx = this.getRegionZoneIndex(meta);
    const nextZonePainted = (this.zonePainted[zIdx] ?? 0) + 1;
    this.zonePainted[zIdx] = nextZonePainted;
    const zTotal = this.zoneTotals[zIdx] ?? 0;
    if (zTotal > 0 && nextZonePainted >= zTotal && !this.completedZoneIndices.has(zIdx)) {
      this.completedZoneIndices.add(zIdx);
      const rect = this.getZoneRectByIndex(zIdx);
      this.events.emit('zoneCompleted', {
        zoneIndex: zIdx,
        label: rect.label ?? `Zona ${zIdx + 1}`,
        rect,
      });
    }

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
    this.zonePainted.fill(0);
    this.completedZoneIndices.clear();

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
      const zIdx = this.getRegionZoneIndex(meta);
      this.zonePainted[zIdx] = (this.zonePainted[zIdx] ?? 0) + 1;

      this.strokeHistory.push({
        timestampMs: stroke.timestampMs,
        regionId: meta.id,
        originU: u,
        originV: v,
      });
    }

    for (let i = 0; i < this.zoneTotals.length; i++) {
      const zTotal = this.zoneTotals[i] ?? 0;
      if (zTotal > 0 && (this.zonePainted[i] ?? 0) >= zTotal) {
        this.completedZoneIndices.add(i);
      }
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
   * Textura de estado `texWidth × (rowsPerField * 3)` (RGBA32F, NEAREST),
   * indexada en 2D para soportar hasta 8.191 regiones (2048 × 12):
   * - Campo 0 (filas 0..3): (progress, originU, originV, maxRadius)
   * - Campo 1 (filas 4..7): (baseR, baseG, baseB, highlightFlag)
   * - Campo 2 (filas 8..11): (1.0, flashWave, ambientAwake, 0.0)
   */
  writeStateTexture(
    target: Float32Array,
    texWidth: number,
    rowsPerField: number,
    nowMs: number,
  ): void {
    const fieldStride = texWidth * rowsPerField * 4;
    const source = this.timelapseActiveValue ? this.replayEntries : this.entries;
    const ambientGlobal = this.awakeAmbients.has('sea') ? 1 : 0;
    const maxCapacity = texWidth * rowsPerField;

    for (const meta of this.artwork.regions) {
      const id = meta.id;
      if (id <= 0 || id >= maxCapacity) continue;

      const x = id & (texWidth - 1);
      const y = id >> 11;
      const baseIdx = (y * texWidth + x) * 4;
      const idx0 = baseIdx;
      const idx1 = fieldStride + baseIdx;
      const idx2 = fieldStride * 2 + baseIdx;
      const entry = source.get(id);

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
    this.zonePainted.fill(0);
    this.completedZoneIndices.clear();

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
