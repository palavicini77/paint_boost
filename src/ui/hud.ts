import type { ArtworkSummary } from '../core/types';
import type { PaintState } from '../core/state';
import type { Camera2D } from '../engine/camera';

const RING_RADIUS = 23;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 155;
}

interface SwatchRefs {
  button: HTMLButtonElement;
  ringFg: SVGCircleElement;
  core: HTMLSpanElement;
}

export interface HudCallbacks {
  onSelectArtwork: (artworkId: string) => void;
  onToggleMute: () => boolean;
  onReplayTimelapse: () => void;
  onSkipTimelapse: () => void;
  onExportPostcard: () => Promise<void>;
}

/**
 * Interfaz editorial del modo Atelier con selector de obras, capítulos I–V,
 * paleta con progreso por capítulo, audio, timelapse y exportación PNG.
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private state: PaintState;
  private readonly camera: Camera2D;
  private readonly callbacks: HudCallbacks;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;

  private readonly artworkSelect: HTMLSelectElement;
  private readonly chaptersStrip: HTMLDivElement;
  private readonly percentEl: HTMLSpanElement;
  private readonly countEl: HTMLSpanElement;
  private readonly chapterLabelEl: HTMLSpanElement;
  private readonly activeMatNameEl: HTMLElement;
  private readonly activeMatCountEl: HTMLSpanElement;
  private readonly paintModeBtn: HTMLButtonElement;
  private readonly panModeBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly chapterToast: HTMLDivElement;
  private readonly completionBanner: HTMLDivElement;
  private readonly completionText: HTMLSpanElement;
  private readonly exportBtn: HTMLButtonElement;
  private readonly timelapseBar: HTMLDivElement;
  private readonly timelapseFill: HTMLDivElement;
  private readonly showHudFab: HTMLButtonElement;
  private readonly dock: HTMLDivElement;

  private readonly chapterPills = new Map<number, HTMLButtonElement>();
  private readonly swatches = new Map<number, SwatchRefs>();
  private unsubscribers: Array<() => void> = [];
  private toastTimer: number | null = null;
  private completionShown = false;

  constructor(
    root: HTMLElement,
    glCanvas: HTMLCanvasElement,
    catalog: ReadonlyArray<ArtworkSummary>,
    state: PaintState,
    camera: Camera2D,
    callbacks: HudCallbacks,
  ) {
    this.root = root;
    this.glCanvas = glCanvas;
    this.catalog = catalog;
    this.state = state;
    this.camera = camera;
    this.callbacks = callbacks;

    // Barra superior.
    const topBar = document.createElement('div');
    topBar.className = 'hud-top hud-chrome';

    const brandBar = document.createElement('div');
    brandBar.className = 'hud-card brand-bar';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'brand-title-group';
    const kicker = document.createElement('span');
    kicker.className = 'brand-kicker';
    kicker.textContent = 'Paint Boost · Atelier';

    this.artworkSelect = document.createElement('select');
    this.artworkSelect.className = 'artwork-select';
    this.artworkSelect.setAttribute('aria-label', 'Seleccionar obra');
    for (const item of this.catalog) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.title;
      if (item.id === state.artwork.id) opt.selected = true;
      this.artworkSelect.append(opt);
    }
    this.artworkSelect.addEventListener('change', () => {
      this.callbacks.onSelectArtwork(this.artworkSelect.value);
    });
    titleGroup.append(kicker, this.artworkSelect);

    this.chaptersStrip = document.createElement('div');
    this.chaptersStrip.className = 'chapters-strip';
    this.chaptersStrip.setAttribute('role', 'tablist');
    this.chaptersStrip.setAttribute('aria-label', 'Capítulos del cuadro');

    const progressPill = document.createElement('div');
    progressPill.className = 'progress-pill';
    this.percentEl = document.createElement('span');
    this.percentEl.className = 'progress-percent';
    this.countEl = document.createElement('span');
    this.countEl.className = 'progress-count';
    progressPill.append(this.percentEl, this.countEl);

    brandBar.append(titleGroup, this.chaptersStrip, progressPill);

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
    this.muteBtn = this.makeBtn('Audio', 'Silenciar o activar audio (M)', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteButton(muted);
    });
    const resetBtn = this.makeBtn('Reiniciar', 'Reiniciar obra', () => {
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
      this.muteBtn,
      resetBtn,
    );

    topBar.append(brandBar, controlsBar);

    // Toast poético de cambio de capítulo.
    this.chapterToast = document.createElement('div');
    this.chapterToast.className = 'chapter-toast';
    this.chapterToast.setAttribute('aria-live', 'polite');

    // Banner de obra completada.
    this.completionBanner = document.createElement('div');
    this.completionBanner.className = 'completion-banner hud-chrome';
    this.completionBanner.hidden = true;
    this.completionText = document.createElement('span');
    this.completionText.className = 'completion-text';

    const timelapseBtn = this.makeBtn('Ver timelapse', 'Reproducir el proceso completo', () => {
      this.callbacks.onReplayTimelapse();
    });
    this.exportBtn = this.makeBtn('Guardar postal', 'Descargar imagen PNG sin interfaz', () => {
      void this.handleExport();
    });
    this.exportBtn.classList.add('is-primary');

    const admireBtn = this.makeBtn('Admirar', 'Ocultar interfaz (H)', () => {
      this.state.toggleHudVisible();
    });
    const replayBtn = this.makeBtn('Pintar de nuevo', 'Reiniciar esta obra', () => {
      this.state.reset();
    });
    this.completionBanner.append(
      this.completionText,
      timelapseBtn,
      this.exportBtn,
      admireBtn,
      replayBtn,
    );

    // Barra minimalista de Timelapse.
    this.timelapseBar = document.createElement('div');
    this.timelapseBar.className = 'timelapse-bar';
    this.timelapseBar.hidden = true;
    const tlLabel = document.createElement('span');
    tlLabel.className = 'timelapse-label';
    tlLabel.textContent = 'Timelapse de la obra';
    const tlTrack = document.createElement('div');
    tlTrack.className = 'timelapse-track';
    this.timelapseFill = document.createElement('div');
    this.timelapseFill.className = 'timelapse-fill';
    tlTrack.append(this.timelapseFill);
    const skipBtn = this.makeBtn('Omitir', 'Saltar timelapse', () => {
      this.callbacks.onSkipTimelapse();
    });
    this.timelapseBar.append(tlLabel, tlTrack, skipBtn);

    // Botón flotante para recuperar la interfaz oculta.
    this.showHudFab = document.createElement('button');
    this.showHudFab.type = 'button';
    this.showHudFab.className = 'hud-card ctrl-btn hud-toggle-fab';
    this.showHudFab.textContent = 'Mostrar interfaz';
    this.showHudFab.hidden = true;
    this.showHudFab.addEventListener('click', () => {
      this.state.toggleHudVisible();
    });

    // Barra inferior: capítulo actual + paleta.
    const bottomBar = document.createElement('div');
    bottomBar.className = 'hud-bottom hud-chrome';

    const metaPill = document.createElement('div');
    metaPill.className = 'palette-meta';
    this.chapterLabelEl = document.createElement('span');
    this.chapterLabelEl.className = 'chapter-label';
    this.activeMatNameEl = document.createElement('strong');
    this.activeMatCountEl = document.createElement('span');
    const sep1 = document.createElement('span');
    sep1.setAttribute('aria-hidden', 'true');
    sep1.textContent = '·';
    const sep2 = document.createElement('span');
    sep2.setAttribute('aria-hidden', 'true');
    sep2.textContent = '·';
    const hint = document.createElement('span');
    hint.textContent = 'Arrastra para pintar';
    metaPill.append(this.chapterLabelEl, sep1, this.activeMatNameEl, this.activeMatCountEl, sep2, hint);

    this.dock = document.createElement('div');
    this.dock.className = 'hud-card palette-dock';
    this.dock.setAttribute('role', 'radiogroup');
    this.dock.setAttribute('aria-label', 'Paleta de materiales por número');

    bottomBar.append(metaPill, this.dock);
    this.root.append(
      topBar,
      this.chapterToast,
      this.completionBanner,
      this.timelapseBar,
      this.showHudFab,
      bottomBar,
    );

    this.attachState(state);
  }

  attachState(state: PaintState): void {
    this.detachState();
    this.state = state;
    this.completionShown = false;
    this.completionBanner.hidden = true;
    this.timelapseBar.hidden = true;
    this.root.classList.remove('is-timelapse', 'is-hidden');
    this.showHudFab.hidden = true;
    this.artworkSelect.value = state.artwork.id;
    this.completionText.textContent = `Obra completada · ${state.artwork.title}`;

    this.rebuildChapters();
    this.rebuildPalette();
    this.bindStateEvents();
    this.syncAll();
  }

  syncMuteButton(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'Silencio' : 'Audio';
    this.muteBtn.classList.toggle('is-active', !muted);
  }

  private detachState(): void {
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  private rebuildChapters(): void {
    this.chaptersStrip.innerHTML = '';
    this.chapterPills.clear();

    for (const layer of this.state.artwork.layers) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'chapter-pill';
      pill.setAttribute('role', 'tab');
      pill.textContent = layer.roman;
      pill.title = `Capítulo ${layer.roman}: ${layer.name}`;
      pill.addEventListener('click', () => {
        this.state.setActiveLayer(layer.index);
        this.state.setToolMode('paint');
      });
      this.chaptersStrip.append(pill);
      this.chapterPills.set(layer.index, pill);
    }
  }

  private rebuildPalette(): void {
    this.dock.innerHTML = '';
    this.swatches.clear();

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

      this.dock.append(btn);
      this.swatches.set(mat.numberId, { button: btn, ringFg, core });
    }
  }

  private async handleExport(): Promise<void> {
    this.exportBtn.disabled = true;
    const prevLabel = this.exportBtn.textContent;
    this.exportBtn.textContent = 'Generando...';
    try {
      await this.callbacks.onExportPostcard();
      this.exportBtn.textContent = 'Postal guardada';
      window.setTimeout(() => {
        this.exportBtn.textContent = prevLabel ?? 'Guardar postal';
        this.exportBtn.disabled = false;
      }, 1600);
    } catch (error) {
      console.error(error);
      this.exportBtn.textContent = 'Error al exportar';
      window.setTimeout(() => {
        this.exportBtn.textContent = prevLabel ?? 'Guardar postal';
        this.exportBtn.disabled = false;
      }, 1800);
    }
  }

  private showToast(message: string): void {
    this.chapterToast.textContent = message;
    this.chapterToast.classList.add('is-visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.chapterToast.classList.remove('is-visible');
      this.toastTimer = null;
    }, 2400);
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
    this.unsubscribers.push(
      this.state.events.on('activeNumberChanged', () => this.syncProgress()),
      this.state.events.on('layerChanged', () => this.syncProgress()),
      this.state.events.on('toolModeChanged', () => this.syncToolMode()),
      this.state.events.on('regionPainted', () => this.syncProgress()),
      this.state.events.on('layerCompleted', ({ roman, name }) => {
        if (!this.state.isCompleted) {
          this.showToast(`Capítulo ${roman} completado · ${name}`);
        }
      }),
      this.state.events.on('ambientAwakened', (key) => {
        const labels: Record<string, string> = {
          sea: 'El mar Egeo cobra vida',
          village: 'Las aves cruzan el horizonte',
          foliage: 'La brisa mece las buganvillas',
          lanterns: 'Los faroles iluminan la terraza',
        };
        const msg = labels[key];
        if (msg && !this.state.isCompleted) {
          this.showToast(msg);
        }
      }),
      this.state.events.on('timelapseStarted', () => {
        this.root.classList.add('is-timelapse');
        this.completionBanner.hidden = true;
        this.timelapseBar.hidden = false;
        this.timelapseFill.style.width = '0%';
      }),
      this.state.events.on('timelapseProgress', (progress) => {
        this.timelapseFill.style.width = `${Math.round(progress * 100)}%`;
      }),
      this.state.events.on('timelapseEnded', () => {
        this.root.classList.remove('is-timelapse');
        this.timelapseBar.hidden = true;
        if (this.completionShown || this.state.isCompleted) {
          this.completionBanner.hidden = false;
        }
      }),
      this.state.events.on('artworkCompleted', () => {
        this.completionShown = true;
      }),
      this.state.events.on('stateReset', () => {
        this.completionShown = false;
        this.completionBanner.hidden = true;
        this.timelapseBar.hidden = true;
        this.root.classList.remove('is-timelapse');
        this.syncAll();
      }),
      this.state.events.on('hudVisibilityChanged', (visible) => {
        this.root.classList.toggle('is-hidden', !visible);
        this.showHudFab.hidden = visible;
      }),
    );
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

    const activeLayer = this.state.activeLayer;
    const activeLayerProgress = this.state.getLayerProgress(activeLayer);
    this.chapterLabelEl.textContent = `Cap. ${activeLayerProgress.roman} · ${activeLayerProgress.name}`;

    for (const layer of this.state.artwork.layers) {
      const pill = this.chapterPills.get(layer.index);
      if (!pill) continue;
      const lp = this.state.getLayerProgress(layer.index);
      const isActive = layer.index === activeLayer;
      const isComplete = lp.total > 0 && lp.painted >= lp.total;
      pill.classList.toggle('is-active', isActive);
      pill.classList.toggle('is-complete', isComplete);
      pill.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }

    const activeId = this.state.activeNumberId;

    for (const mat of this.state.artwork.palette) {
      const refs = this.swatches.get(mat.numberId);
      if (!refs) continue;
      const progress = this.state.getNumberProgress(mat.numberId, activeLayer);
      const isActive = mat.numberId === activeId;
      const isUnused = progress.total === 0;
      const isComplete = progress.total > 0 && progress.painted >= progress.total;

      refs.button.classList.toggle('is-active', isActive);
      refs.button.classList.toggle('is-unused', isUnused);
      refs.button.classList.toggle('is-complete', isComplete);
      refs.button.setAttribute('aria-checked', isActive ? 'true' : 'false');

      const dashOffset = RING_CIRCUMFERENCE * (1 - (isUnused ? 0 : progress.ratio));
      refs.ringFg.setAttribute('stroke-dashoffset', String(dashOffset));
      refs.core.textContent = isComplete ? '✓' : String(mat.numberId);

      if (isActive) {
        this.activeMatNameEl.textContent = `${mat.numberId} · ${mat.name}`;
        this.activeMatCountEl.textContent = isUnused
          ? '(no en este capítulo)'
          : `${progress.painted}/${progress.total}`;
      }
    }
  }
}
