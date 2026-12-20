import type { PaintState } from '../core/state';
import type { StrokeRecord } from '../core/types';
import type { Camera2D } from './camera';

const TIMELAPSE_DURATION_MS = 7800;
const HOLD_END_MS = 650;

/**
 * Reproduce el nacimiento completo de la obra en ~8 segundos usando
 * el historial compacto de trazos registrado durante la partida.
 */
export class TimelapseController {
  private readonly state: PaintState;
  private readonly camera: Camera2D;
  private active = false;
  private startedAtMs = 0;
  private nextIndex = 0;
  private records: ReadonlyArray<StrokeRecord> = [];
  private totalDurationMs = TIMELAPSE_DURATION_MS;

  constructor(state: PaintState, camera: Camera2D) {
    this.state = state;
    this.camera = camera;
  }

  get isPlaying(): boolean {
    return this.active;
  }

  start(nowMs: number): boolean {
    const strokes = this.state.strokes;
    if (strokes.length === 0) return false;

    this.records = [...strokes];
    this.nextIndex = 0;
    this.startedAtMs = nowMs;
    this.totalDurationMs = this.state.reducedMotion ? 2200 : TIMELAPSE_DURATION_MS;
    this.active = true;

    this.camera.reframe();
    this.state.beginTimelapseReplay();
    this.state.events.emit('timelapseProgress', 0);
    return true;
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.records = [];
    this.nextIndex = 0;
    this.state.endTimelapseReplay();
  }

  update(nowMs: number): void {
    if (!this.active) return;

    const elapsed = nowMs - this.startedAtMs;
    const progress = Math.min(1, elapsed / this.totalDurationMs);
    this.state.events.emit('timelapseProgress', progress);

    const targetCount = Math.min(
      this.records.length,
      Math.ceil(progress * this.records.length),
    );
    const fillMs = this.state.reducedMotion ? 160 : 420;

    while (this.nextIndex < targetCount) {
      const record = this.records[this.nextIndex];
      if (record) {
        this.state.applyTimelapseStroke(record, nowMs, fillMs);
      }
      this.nextIndex++;
    }

    if (elapsed >= this.totalDurationMs + HOLD_END_MS) {
      this.stop();
    }
  }
}
