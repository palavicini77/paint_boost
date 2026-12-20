import { EventBus } from './events';
import type {
  AppEvents,
  BuiltArtwork,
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

export class PaintState {
  readonly artwork: BuiltArtwork;
  readonly events = new EventBus<AppEvents>();

  private activeNumberIdValue: number;
  private toolModeValue: ToolMode = 'paint';
  private hudVisibleValue = true;
  private reducedMotionValue = false;
  private completedEmitted = false;
  private startTimeMs = performance.now();

  private readonly entries = new Map<number, RegionPaintEntry>();
  private readonly totalsByNumber = new Map<number, number>();
  private readonly paintedByNumber = new Map<number, number>();
  private readonly strokeHistory: StrokeRecord[] = [];
  private stateDirty = true;

  constructor(artwork: BuiltArtwork) {
    this.artwork = artwork;
    this.activeNumberIdValue = artwork.palette[0]?.numberId ?? 1;

    for (const mat of artwork.palette) {
      this.totalsByNumber.set(mat.numberId, 0);
      this.paintedByNumber.set(mat.numberId, 0);
    }
    for (const region of artwork.regions) {
      const prev = this.totalsByNumber.get(region.numberId) ?? 0;
      this.totalsByNumber.set(region.numberId, prev + 1);
    }

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotionValue = mq.matches;
      const onChange = (event: MediaQueryListEvent): void => {
        this.reducedMotionValue = event.matches;
      };
      mq.addEventListener('change', onChange);
    }
  }

  get activeNumberId(): number {
    return this.activeNumberIdValue;
  }

  get toolMode(): ToolMode {
    return this.toolModeValue;
  }

  get hudVisible(): boolean {
    return this.hudVisibleValue;
  }

  get reducedMotion(): boolean {
    return this.reducedMotionValue;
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

  get strokes(): ReadonlyArray<StrokeRecord> {
    return this.strokeHistory;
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
    const entry = this.entries.get(regionId);
    if (!entry) return 0;
    if (this.reducedMotionValue || entry.durationMs <= 0) return 1;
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

  paintRegion(regionId: number, originU: number, originV: number, nowMs: number): boolean {
    const meta = this.artwork.regionById.get(regionId);
    if (!meta) return false;
    if (meta.numberId !== this.activeNumberIdValue) return false;
    if (this.entries.has(regionId)) return false;

    const u = clamp01(originU);
    const v = clamp01(originV);
    const durationMs = this.reducedMotionValue ? 140 : meta.fillDurationMs;
    const maxRadius = computeMaxRadius(meta, u, v);

    this.entries.set(regionId, {
      regionId,
      startedAtMs: nowMs,
      durationMs,
      originU: u,
      originV: v,
      maxRadius,
    });

    const nextNumberCount = (this.paintedByNumber.get(meta.numberId) ?? 0) + 1;
    this.paintedByNumber.set(meta.numberId, nextNumberCount);

    this.strokeHistory.push({
      timestampMs: Math.max(0, Math.round(nowMs - this.startTimeMs)),
      regionId,
      originU: u,
      originV: v,
    });

    this.stateDirty = true;

    this.events.emit('regionPainted', {
      regionId,
      numberId: meta.numberId,
      paintedCount: this.paintedCount,
      totalCount: this.totalCount,
    });

    const numberTotal = this.totalsByNumber.get(meta.numberId) ?? 0;
    if (nextNumberCount >= numberTotal && numberTotal > 0) {
      this.events.emit('numberCompleted', meta.numberId);
    }

    if (this.isCompleted && !this.completedEmitted) {
      this.completedEmitted = true;
      this.events.emit('artworkCompleted', undefined);
    }

    return true;
  }

  findNextUnpaintedNumber(fromNumberId: number): number | null {
    const palette = this.artwork.palette;
    const startIdx = Math.max(0, palette.findIndex((p) => p.numberId === fromNumberId));
    for (let step = 1; step <= palette.length; step++) {
      const candidate = palette[(startIdx + step) % palette.length];
      if (!candidate) continue;
      const progress = this.getNumberProgress(candidate.numberId);
      if (progress.painted < progress.total) {
        return candidate.numberId;
      }
    }
    return null;
  }

  hasActiveAnimations(nowMs: number): boolean {
    if (this.stateDirty) return true;
    for (const entry of this.entries.values()) {
      if (nowMs - entry.startedAtMs < entry.durationMs + 40) {
        return true;
      }
    }
    return false;
  }

  /**
   * Vuelca el estado de todas las regiones en la textura Float32 (width * 2 * 4):
   * - Fila 0: (progress, originU, originV, maxRadius)
   * - Fila 1: (baseR, baseG, baseB, highlightFlag)
   */
  writeStateTexture(target: Float32Array, texWidth: number, nowMs: number): void {
    const row1Offset = texWidth * 4;

    for (const meta of this.artwork.regions) {
      const col = meta.id;
      if (col <= 0 || col >= texWidth) continue;

      const idx0 = col * 4;
      const idx1 = row1Offset + col * 4;
      const entry = this.entries.get(col);

      if (entry) {
        const raw = this.reducedMotionValue
          ? (nowMs - entry.startedAtMs) / 140
          : (nowMs - entry.startedAtMs) / entry.durationMs;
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

      const isHighlighted = !entry && meta.numberId === this.activeNumberIdValue ? 1 : 0;
      target[idx1] = meta.baseRgb[0];
      target[idx1 + 1] = meta.baseRgb[1];
      target[idx1 + 2] = meta.baseRgb[2];
      target[idx1 + 3] = isHighlighted;
    }

    this.stateDirty = false;
  }

  reset(): void {
    this.entries.clear();
    this.strokeHistory.length = 0;
    this.completedEmitted = false;
    this.startTimeMs = performance.now();
    this.hudVisibleValue = true;
    for (const mat of this.artwork.palette) {
      this.paintedByNumber.set(mat.numberId, 0);
    }
    this.activeNumberIdValue = this.artwork.palette[0]?.numberId ?? 1;
    this.stateDirty = true;
    this.events.emit('hudVisibilityChanged', true);
    this.events.emit('stateReset', undefined);
    this.events.emit('activeNumberChanged', this.activeNumberIdValue);
  }
}
