import type { PaintState } from '../core/state';

/**
 * Orquesta la progresión automática:
 * - En Atelier: avanza capítulo a capítulo (capas 1..5) y entre materiales de la capa.
 * - En Flujo / Bruma: salta suavemente al siguiente número global pendiente al completar uno.
 */
export class AtelierMode {
  private readonly state: PaintState;
  private readonly unsubscribers: Array<() => void> = [];
  private pendingTimer: number | null = null;

  constructor(state: PaintState) {
    this.state = state;

    this.unsubscribers.push(
      state.events.on('numberCompleted', ({ numberId, layer }) => {
        if (this.state.isCompleted) return;

        if (this.state.isLayeredMode) {
          if (layer !== this.state.activeLayer) return;
          const layerProgress = this.state.getLayerProgress(layer);
          if (layerProgress.painted >= layerProgress.total) return;

          const nextNum = this.state.findNextUnpaintedNumberInLayer(layer, numberId);
          if (nextNum === null) return;

          this.schedule(() => {
            if (
              this.state.isLayeredMode &&
              this.state.activeLayer === layer &&
              this.state.activeNumberId === numberId
            ) {
              this.state.setActiveNumber(nextNum);
            }
          }, 360);
        } else {
          const nextNum = this.state.findNextUnpaintedNumberGlobal(numberId);
          if (nextNum === null) return;

          this.schedule(() => {
            if (!this.state.isLayeredMode && this.state.activeNumberId === numberId) {
              this.state.setActiveNumber(nextNum);
            }
          }, 380);
        }
      }),
    );

    this.unsubscribers.push(
      state.events.on('layerCompleted', ({ layerIndex }) => {
        if (!this.state.isLayeredMode || this.state.isCompleted) return;
        const nextLayer = this.state.findNextIncompleteLayer(layerIndex);
        if (nextLayer === null) return;

        this.schedule(() => {
          if (
            this.state.isLayeredMode &&
            this.state.activeLayer === layerIndex &&
            !this.state.isCompleted
          ) {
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
        if (!this.state.isLayeredMode) return;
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
      state.events.on('modeChanged', (mode) => {
        this.clearTimer();
        if (mode === 'atelier') {
          const nextLayer = this.state.findNextIncompleteLayer(0);
          if (nextLayer !== null) {
            this.state.setActiveLayer(nextLayer);
            const firstNum = this.state.findFirstUnpaintedNumberInLayer(nextLayer);
            if (firstNum !== null) this.state.setActiveNumber(firstNum);
          }
        } else {
          const p = this.state.getNumberProgress(this.state.activeNumberId);
          if (p.total === 0 || p.painted >= p.total) {
            const firstGlobal = this.state.findFirstUnpaintedNumberGlobal();
            if (firstGlobal !== null) this.state.setActiveNumber(firstGlobal);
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
