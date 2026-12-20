import type { SoundEngine } from '../audio/soundEngine';
import type { PaintState } from '../core/state';
import type { FlujoMetrics } from '../core/types';

interface QueuedDrop {
  readonly regionId: number;
  readonly originU: number;
  readonly originV: number;
  readonly fireAtMs: number;
}

export interface RippleState {
  readonly active: boolean;
  readonly u: number;
  readonly v: number;
  readonly progress: number;
}

const HARMONY_DECAY_PER_SEC = 0.042;
const RESONANCE_GAIN_PER_REGION = 0.14;
const RIPPLE_DURATION_MS = 1050;
const SLOW_MO_DURATION_MS = 650;

/**
 * Orquesta el modo Flujo (zen-arcade): todas las capas activas, medidor de
 * Armonía, música reactiva por capas y Gota de Resonancia en cámara lenta.
 */
export class FlujoMode {
  private readonly state: PaintState;
  private readonly sound: SoundEngine;
  private readonly unsubscribers: Array<() => void> = [];

  private harmony = 0;
  private resonanceCharge = 0;
  private resonanceArmed = false;
  private streak = 0;
  private peakStreak = 0;
  private hitAttempts = 0;
  private hitSuccesses = 0;
  private lastPaintMs = 0;
  private lastEmitMs = 0;

  private rippleOrigin: readonly [number, number] = [0.5, 0.5];
  private rippleStartMs = -99999;
  private slowMoUntilMs = 0;
  private readonly queue: QueuedDrop[] = [];

  constructor(state: PaintState, sound: SoundEngine) {
    this.state = state;
    this.sound = sound;

    this.unsubscribers.push(
      state.events.on('regionPainted', () => {
        if (this.state.gameMode !== 'flujo' || this.state.timelapseActive) return;
        const nowMs = performance.now();
        const dt = nowMs - this.lastPaintMs;
        this.lastPaintMs = nowMs;

        this.streak = dt < 4200 ? this.streak + 1 : 1;
        if (this.streak > this.peakStreak) this.peakStreak = this.streak;

        this.harmony = Math.min(1, this.harmony + 0.11);
        if (!this.resonanceArmed && this.resonanceCharge < 1) {
          this.resonanceCharge = Math.min(1, this.resonanceCharge + RESONANCE_GAIN_PER_REGION);
        }
        this.sound.setHarmonyLevel(this.harmony);
        this.emitMetrics(true);
      }),
    );

    this.unsubscribers.push(
      state.events.on('stateReset', () => {
        this.resetMetrics();
      }),
    );

    this.unsubscribers.push(
      state.events.on('modeChanged', (mode) => {
        if (mode !== 'flujo') {
          this.resonanceArmed = false;
          this.sound.setHarmonyLevel(0);
        } else {
          this.sound.setHarmonyLevel(this.harmony);
        }
        this.emitMetrics(true);
      }),
    );
  }

  get metrics(): FlujoMetrics {
    const precisionPct =
      this.hitAttempts > 0 ? Math.round((this.hitSuccesses / this.hitAttempts) * 100) : 100;
    return {
      harmony: this.harmony,
      resonanceCharge: this.resonanceCharge,
      resonanceReady: this.resonanceCharge >= 0.999,
      resonanceArmed: this.resonanceArmed,
      streak: this.streak,
      peakStreak: this.peakStreak,
      precisionPct,
    };
  }

  get isResonanceArmed(): boolean {
    return this.state.gameMode === 'flujo' && this.resonanceArmed && this.resonanceCharge >= 0.999;
  }

  getTimeScale(nowMs: number): number {
    if (this.state.reducedMotion) return 1.0;
    return nowMs < this.slowMoUntilMs ? 0.55 : 1.0;
  }

  getRippleState(nowMs: number): RippleState {
    const duration = this.state.reducedMotion ? 520 : RIPPLE_DURATION_MS;
    const elapsed = nowMs - this.rippleStartMs;
    if (elapsed < 0 || elapsed >= duration) {
      return { active: false, u: 0.5, v: 0.5, progress: 0 };
    }
    return {
      active: true,
      u: this.rippleOrigin[0],
      v: this.rippleOrigin[1],
      progress: elapsed / duration,
    };
  }

  recordAttempt(matched: boolean): void {
    if (this.state.gameMode !== 'flujo' || this.state.isCompleted) return;
    this.hitAttempts++;
    if (matched) {
      this.hitSuccesses++;
    }
    this.emitMetrics(false);
  }

  toggleArmResonance(): boolean {
    if (this.state.gameMode !== 'flujo' || this.resonanceCharge < 0.999) {
      this.resonanceArmed = false;
      return false;
    }
    this.resonanceArmed = !this.resonanceArmed;
    this.emitMetrics(true);
    return this.resonanceArmed;
  }

  triggerResonanceAt(u: number, v: number, nowMs: number): boolean {
    if (!this.isResonanceArmed) return false;
    const targets = this.state.findRegionsForResonance(u, v, 9);
    if (targets.length === 0) return false;

    this.resonanceCharge = 0;
    this.resonanceArmed = false;
    this.harmony = Math.min(1, this.harmony + 0.25);
    this.rippleOrigin = [u, v];
    this.rippleStartMs = nowMs;
    this.slowMoUntilMs = this.state.reducedMotion ? 0 : nowMs + SLOW_MO_DURATION_MS;

    const stepMs = this.state.reducedMotion ? 20 : 52;
    targets.forEach((meta, idx) => {
      this.queue.push({
        regionId: meta.id,
        originU: u,
        originV: v,
        fireAtMs: nowMs + idx * stepMs,
      });
    });

    this.sound.playResonanceDrop();
    this.sound.setHarmonyLevel(this.harmony);
    this.state.events.emit('resonanceTriggered', { u, v, count: targets.length });
    this.emitMetrics(true);
    return true;
  }

  update(dtSec: number, nowMs: number): void {
    // Procesar cascada programada de Gota de Resonancia.
    if (this.queue.length > 0) {
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const drop = this.queue[i];
        if (!drop) continue;
        if (nowMs >= drop.fireAtMs) {
          this.queue.splice(i, 1);
          this.state.paintRegionForce(drop.regionId, drop.originU, drop.originV, nowMs, 560);
        }
      }
    }

    if (this.state.gameMode !== 'flujo' || this.state.isCompleted || this.state.timelapseActive) {
      return;
    }

    if (this.harmony > 0 && nowMs - this.lastPaintMs > 1600) {
      this.harmony = Math.max(0, this.harmony - HARMONY_DECAY_PER_SEC * dtSec);
      this.sound.setHarmonyLevel(this.harmony);
      if (this.harmony <= 0.01) {
        this.streak = 0;
      }
      this.emitMetrics(false);
    }
  }

  private emitMetrics(force: boolean): void {
    const nowMs = performance.now();
    if (!force && nowMs - this.lastEmitMs < 90) return;
    this.lastEmitMs = nowMs;
    this.state.events.emit('flujoUpdated', this.metrics);
  }

  private resetMetrics(): void {
    this.harmony = 0;
    this.resonanceCharge = 0;
    this.resonanceArmed = false;
    this.streak = 0;
    this.peakStreak = 0;
    this.hitAttempts = 0;
    this.hitSuccesses = 0;
    this.queue.length = 0;
    this.rippleStartMs = -99999;
    this.slowMoUntilMs = 0;
    this.sound.setHarmonyLevel(0);
    this.emitMetrics(true);
  }

  dispose(): void {
    this.queue.length = 0;
    this.sound.setHarmonyLevel(0);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;
  }
}
