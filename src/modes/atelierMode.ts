import type { PaintState } from '../core/state';

/**
 * Orquesta el modo principal Atelier: progresión zen capítulo a capítulo (capas 1..5).
 */
export class AtelierMode {
  private readonly state: PaintState;
  private readonly unsubscribers: Array<() => void> = [];
  private pendingTimer: number | null = null;

  constructor(state: PaintState) {
    this.state = state;

    this.unsubscribers.push(
      state.events.on('numberCompleted', ({ numberId, layer }) => {
        if (layer !== this.state.activeLayer) return;
        const layerProgress = this.state.getLayerProgress(layer);
        if (layerProgress.painted >= layerProgress.total) return;

        const nextNum = this.state.findNextUnpaintedNumberInLayer(layer, numberId);
        if (nextNum === null) return;

        this.schedule(() => {
          if (this.state.activeLayer === layer && this.state.activeNumberId === numberId) {
            this.state.setActiveNumber(nextNum);
          }
        }, 360);
      }),
    );

    this.unsubscribers.push(
      state.events.on('layerCompleted', ({ layerIndex }) => {
        const nextLayer = this.state.findNextIncompleteLayer(layerIndex);
        if (nextLayer === null) return;

        this.schedule(() => {
          if (this.state.activeLayer === layerIndex && !this.state.isCompleted) {
            this.state.setActiveLayer(nextLayer);
            const firstNum = this.state.findFirstUnpaintedNumberInLayer(nextLayer);
            if (firstNum !== null) {
              this.state.setActiveNumber(firstNum);
            }
          }
        }, 720);
      }),
    );

    this.unsubscribers.push(
      state.events.on('layerChanged', (layerIndex) => {
        const activeProgress = this.state.getNumberProgress(this.state.activeNumberId, layerIndex);
        if (activeProgress.total === 0 || activeProgress.painted >= activeProgress.total) {
          const candidate = this.state.findFirstUnpaintedNumberInLayer(layerIndex);
          if (candidate !== null && candidate !== this.state.activeNumberId) {
            this.state.setActiveNumber(candidate);
          }
        }
      }),
    );

    this.unsubscribers.push(
      state.events.on('stateReset', () => {
        this.clearTimer();
      }),
    );
  }

  private schedule(fn: () => void, delayMs: number): void {
    this.clearTimer();
    this.pendingTimer = window.setTimeout(() => {
      this.pendingTimer = null;
      fn();
    }, delayMs);
  }

  private clearTimer(): void {
    if (this.pendingTimer !== null) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  dispose(): void {
    this.clearTimer();
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
