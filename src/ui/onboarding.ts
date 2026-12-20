import type { PaintState } from '../core/state';

const COMPLETE_THRESHOLD = 3;

/**
 * Cinta discreta de onboarding instantáneo (1 sola línea).
 * Se oculta automáticamente y se recuerda al pintar 3 regiones o al cerrarla.
 */
export class OnboardingRibbon {
  private readonly el: HTMLDivElement;
  private readonly textEl: HTMLSpanElement;
  private readonly countEl: HTMLSpanElement;
  private readonly onDismiss: () => void;
  private hasAutoDismissed = false;

  constructor(root: HTMLElement, onDismiss: () => void) {
    this.onDismiss = onDismiss;

    this.el = document.createElement('div');
    this.el.className = 'onboarding-ribbon hud-chrome';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    this.el.hidden = true;

    this.textEl = document.createElement('span');
    this.textEl.className = 'onboarding-text';
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    this.textEl.textContent = isCoarsePointer
      ? 'Toca o arrastra sobre las zonas rayadas · Pellizca con 2 dedos para acercar o mover'
      : 'Haz clic o arrastra sobre las zonas rayadas para pintar · Usa Guía (G) o Zonas 3×2 para acercarte';

    this.countEl = document.createElement('span');
    this.countEl.className = 'onboarding-count';
    this.countEl.textContent = `0/${COMPLETE_THRESHOLD}`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'onboarding-close';
    closeBtn.title = 'Ocultar sugerencia';
    closeBtn.setAttribute('aria-label', 'Ocultar sugerencia');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this.hide();
      this.onDismiss();
    });

    this.el.append(this.textEl, this.countEl, closeBtn);
    root.append(this.el);
  }

  sync(state: PaintState, dismissed: boolean): void {
    if (dismissed || state.isCompleted) {
      this.hide();
      return;
    }

    const painted = state.paintedCount;
    if (painted >= COMPLETE_THRESHOLD) {
      this.hide();
      if (!this.hasAutoDismissed) {
        this.hasAutoDismissed = true;
        this.onDismiss();
      }
      return;
    }

    this.countEl.textContent = `${painted}/${COMPLETE_THRESHOLD}`;
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }
}
