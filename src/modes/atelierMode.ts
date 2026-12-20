import type { PaintState } from '../core/state';

/**
 * Orquesta el avance suave al siguiente color pendiente al completar uno al 100%.
 * Si el usuario está enfocado en una zona o filtrando por vista, prioriza el
 * siguiente color pendiente dentro de ese mismo sector.
 */
export class AtelierMode {
  private readonly state: PaintState;
  private readonly getVisibleRect?: () => { minU: number; minV: number; maxU: number; maxV: number };
  private readonly unsubscribers: Array<() => void> = [];
  private pendingTimer: number | null = null;

  constructor(
    state: PaintState,
    getVisibleRect?: () => { minU: number; minV: number; maxU: number; maxV: number },
  ) {
    this.state = state;
    this.getVisibleRect = getVisibleRect;

    this.unsubscribers.push(
      state.events.on('numberCompleted', (numberId) => {
        if (this.state.isCompleted) return;
        const focus = this.state.focusRect;
        let nextNum: number | null = null;

        if (focus) {
          nextNum = this.state.findNextVisibleUnpaintedNumber(focus, numberId);
        } else if (this.state.filterPaletteToView && this.getVisibleRect) {
          nextNum = this.state.findNextVisibleUnpaintedNumber(this.getVisibleRect(), numberId);
        } else {
          nextNum = this.state.findNextUnpaintedNumber(numberId);
        }

        if (nextNum === null) return;

        this.schedule(() => {
          if (this.state.activeNumberId === numberId && !this.state.isCompleted) {
            this.state.setActiveNumber(nextNum);
          }
        }, 360);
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
