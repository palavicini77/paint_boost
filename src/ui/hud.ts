import type { PaintState } from '../core/state';
import type { Camera2D } from '../engine/camera';

const RING_RADIUS = 23;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 155;
}

interface SwatchRefs {
  button: HTMLButtonElement;
  ringFg: SVGCircleElement;
  core: HTMLSpanElement;
}

/**
 * Interfaz editorial mínima desacoplada del motor WebGL2.
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly state: PaintState;
  private readonly camera: Camera2D;

  private readonly percentEl: HTMLSpanElement;
  private readonly countEl: HTMLSpanElement;
  private readonly activeMatNameEl: HTMLElement;
  private readonly activeMatCountEl: HTMLSpanElement;
  private readonly paintModeBtn: HTMLButtonElement;
  private readonly panModeBtn: HTMLButtonElement;
  private readonly completionBanner: HTMLDivElement;
  private readonly showHudFab: HTMLButtonElement;
  private readonly swatches = new Map<number, SwatchRefs>();

  constructor(
    root: HTMLElement,
    glCanvas: HTMLCanvasElement,
    state: PaintState,
    camera: Camera2D,
  ) {
    this.root = root;
    this.glCanvas = glCanvas;
    this.state = state;
    this.camera = camera;

    // Construir estructura superior.
    const topBar = document.createElement('div');
    topBar.className = 'hud-top hud-chrome';

    const brandBar = document.createElement('div');
    brandBar.className = 'hud-card brand-bar';
    brandBar.innerHTML = `
      <div class="brand-title-group">
        <span class="brand-kicker">Paint Boost · MVP Hito 1</span>
        <span class="brand-title">${this.state.artwork.title}</span>
      </div>
      <div class="progress-pill">
        <span class="progress-percent">0%</span>
        <span class="progress-count">0 / ${this.state.totalCount}</span>
      </div>
    `;
    this.percentEl = brandBar.querySelector('.progress-percent') as HTMLSpanElement;
    this.countEl = brandBar.querySelector('.progress-count') as HTMLSpanElement;

    const controlsBar = document.createElement('div');
    controlsBar.className = 'hud-card controls-bar';

    this.paintModeBtn = this.makeBtn('Pincel', 'Modo pintar (clic o arrastrar)', () => {
      this.state.setToolMode('paint');
    });
    this.panModeBtn = this.makeBtn('Mover', 'Modo desplazar lienzo (o Espacio)', () => {
      this.state.setToolMode('pan');
    });
    const zoomOutBtn = this.makeBtn('−', 'Alejar zoom', () => {
      this.camera.zoomByFactor(1 / 1.2);
    });
    const zoomInBtn = this.makeBtn('+', 'Acercar zoom', () => {
      this.camera.zoomByFactor(1.2);
    });
    const reframeBtn = this.makeBtn('Encuadrar', 'Reencuadrar obra (R)', () => {
      this.camera.reframe();
    });
    const resetBtn = this.makeBtn('Reiniciar', 'Reiniciar lienzo', () => {
      this.state.reset();
    });

    controlsBar.append(
      this.paintModeBtn,
      this.panModeBtn,
      this.makeDivider(),
      zoomOutBtn,
      zoomInBtn,
      reframeBtn,
      this.makeDivider(),
      resetBtn,
    );

    topBar.append(brandBar, controlsBar);

    // Banner de obra completada.
    this.completionBanner = document.createElement('div');
    this.completionBanner.className = 'completion-banner hud-chrome';
    this.completionBanner.hidden = true;
    const msg = document.createElement('span');
    msg.className = 'completion-text';
    msg.textContent = 'Obra completada · Patio del Sol';
    const admireBtn = this.makeBtn('Admirar', 'Ocultar interfaz para admirar la obra', () => {
      this.state.toggleHudVisible();
    });
    const replayBtn = this.makeBtn('Pintar de nuevo', 'Reiniciar esta obra', () => {
      this.state.reset();
    });
    this.completionBanner.append(msg, admireBtn, replayBtn);

    // Botón flotante para recuperar la interfaz cuando está oculta.
    this.showHudFab = document.createElement('button');
    this.showHudFab.type = 'button';
    this.showHudFab.className = 'hud-card ctrl-btn hud-toggle-fab';
    this.showHudFab.textContent = 'Mostrar interfaz';
    this.showHudFab.hidden = true;
    this.showHudFab.addEventListener('click', () => {
      this.state.toggleHudVisible();
    });

    // Construir paleta inferior.
    const bottomBar = document.createElement('div');
    bottomBar.className = 'hud-bottom hud-chrome';

    const metaPill = document.createElement('div');
    metaPill.className = 'palette-meta';
    metaPill.innerHTML = `<strong class="mat-name"></strong><span class="mat-count"></span><span aria-hidden="true">·</span><span>Arrastra para pintar</span>`;
    this.activeMatNameEl = metaPill.querySelector('.mat-name') as HTMLElement;
    this.activeMatCountEl = metaPill.querySelector('.mat-count') as HTMLSpanElement;

    const dock = document.createElement('div');
    dock.className = 'hud-card palette-dock';
    dock.setAttribute('role', 'radiogroup');
    dock.setAttribute('aria-label', 'Paleta de materiales por número');

    for (const mat of this.state.artwork.palette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `Número ${mat.numberId}: ${mat.name}`);
      btn.title = `${mat.numberId} · ${mat.name}`;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 54 54');
      svg.classList.add('swatch-ring');

      const ringBg = document.createElementNS(svgNS, 'circle');
      ringBg.setAttribute('cx', '27');
      ringBg.setAttribute('cy', '27');
      ringBg.setAttribute('r', String(RING_RADIUS));
      ringBg.classList.add('swatch-ring-bg');

      const ringFg = document.createElementNS(svgNS, 'circle');
      ringFg.setAttribute('cx', '27');
      ringFg.setAttribute('cy', '27');
      ringFg.setAttribute('r', String(RING_RADIUS));
      ringFg.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
      ringFg.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));
      ringFg.classList.add('swatch-ring-fg');

      svg.append(ringBg, ringFg);

      const core = document.createElement('span');
      core.className = 'swatch-core';
      core.style.backgroundColor = mat.baseHex;
      core.style.color = isDarkHex(mat.baseHex) ? '#FFFDF8' : '#24313F';
      core.textContent = String(mat.numberId);

      btn.append(svg, core);
      btn.addEventListener('click', () => {
        this.state.setActiveNumber(mat.numberId);
        this.state.setToolMode('paint');
      });

      dock.append(btn);
      this.swatches.set(mat.numberId, { button: btn, ringFg, core });
    }

    bottomBar.append(metaPill, dock);
    this.root.append(topBar, this.completionBanner, this.showHudFab, bottomBar);

    this.bindStateEvents();
    this.syncAll();
  }

  private makeBtn(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctrl-btn';
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeDivider(): HTMLSpanElement {
    const el = document.createElement('span');
    el.className = 'ctrl-divider';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  private bindStateEvents(): void {
    this.state.events.on('activeNumberChanged', () => this.syncAll());
    this.state.events.on('toolModeChanged', () => this.syncToolMode());
    this.state.events.on('regionPainted', () => this.syncProgress());
    this.state.events.on('numberCompleted', (completedNumber) => {
      // Salto suave opcional al siguiente material pendiente para mantener el flujo.
      const next = this.state.findNextUnpaintedNumber(completedNumber);
      if (next !== null) {
        window.setTimeout(() => {
          if (this.state.activeNumberId === completedNumber) {
            this.state.setActiveNumber(next);
          }
        }, 380);
      }
    });
    this.state.events.on('artworkCompleted', () => {
      this.completionBanner.hidden = false;
    });
    this.state.events.on('stateReset', () => {
      this.completionBanner.hidden = true;
      this.syncAll();
    });
    this.state.events.on('hudVisibilityChanged', (visible) => {
      this.root.classList.toggle('is-hidden', !visible);
      this.showHudFab.hidden = visible;
    });
  }

  private syncAll(): void {
    this.syncToolMode();
    this.syncProgress();
  }

  private syncToolMode(): void {
    const isPaint = this.state.toolMode === 'paint';
    this.paintModeBtn.classList.toggle('is-active', isPaint);
    this.panModeBtn.classList.toggle('is-active', !isPaint);
    this.glCanvas.classList.toggle('tool-pan', !isPaint);
  }

  private syncProgress(): void {
    const total = this.state.totalCount;
    const painted = this.state.paintedCount;
    const pct = total > 0 ? Math.round((painted / total) * 100) : 0;

    this.percentEl.textContent = `${pct}%`;
    this.countEl.textContent = `${painted} / ${total}`;

    const activeId = this.state.activeNumberId;

    for (const mat of this.state.artwork.palette) {
      const refs = this.swatches.get(mat.numberId);
      if (!refs) continue;
      const progress = this.state.getNumberProgress(mat.numberId);
      const isActive = mat.numberId === activeId;
      const isComplete = progress.total > 0 && progress.painted >= progress.total;

      refs.button.classList.toggle('is-active', isActive);
      refs.button.classList.toggle('is-complete', isComplete);
      refs.button.setAttribute('aria-checked', isActive ? 'true' : 'false');

      const dashOffset = RING_CIRCUMFERENCE * (1 - progress.ratio);
      refs.ringFg.setAttribute('stroke-dashoffset', String(dashOffset));
      refs.core.textContent = isComplete ? '✓' : String(mat.numberId);

      if (isActive) {
        this.activeMatNameEl.textContent = `${mat.numberId} · ${mat.name}`;
        this.activeMatCountEl.textContent = `${progress.painted}/${progress.total}`;
      }
    }
  }
}
