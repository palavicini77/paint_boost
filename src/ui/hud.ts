import type {
  ArtworkSummary,
  AtmosphereId,
  FlujoMetrics,
  GameMode,
  UnlockData,
  UserPreferences,
} from '../core/types';
import type { PaintState } from '../core/state';
import type { Camera2D } from '../engine/camera';
import { ATMOSPHERES } from '../materials/atmospheres';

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
  onSelectMode: (mode: GameMode) => void;
  onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  onUnlockPreviewAtmospheres: () => void;
  onToggleMute: () => boolean;
  onTriggerCompass: () => void;
  onToggleResonance: () => void;
  onReplayTimelapse: () => void;
  onSkipTimelapse: () => void;
  onExportPostcard: () => Promise<void>;
  onResetArtwork: () => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
}

const MODE_LABELS: ReadonlyArray<{ readonly id: GameMode; readonly label: string; readonly title: string }> = [
  { id: 'atelier', label: 'Atelier', title: 'Modo zen por 5 capítulos' },
  { id: 'flujo', label: 'Flujo', title: 'Zen-arcade con Armonía y Gota de Resonancia' },
  { id: 'bruma', label: 'Bruma', title: 'Descubre el paisaje bajo la neblina marina' },
];

/**
 * Interfaz editorial completa de Fase 1: selector de obras, selector de modos
 * (Atelier / Flujo / Bruma), capítulos, barra de Armonía, selector de Horas del Sol,
 * brújula guía, ajustes de accesibilidad, timelapse y exportación PNG.
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private state: PaintState;
  private readonly camera: Camera2D;
  private readonly callbacks: HudCallbacks;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private unlocks: UnlockData;

  private readonly artworkSelect: HTMLSelectElement;
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly chaptersStrip: HTMLDivElement;
  private readonly percentEl: HTMLSpanElement;
  private readonly countEl: HTMLSpanElement;
  private readonly chapterLabelEl: HTMLSpanElement;
  private readonly activeMatNameEl: HTMLElement;
  private readonly activeMatCountEl: HTMLSpanElement;
  private readonly hintEl: HTMLSpanElement;
  private readonly paintModeBtn: HTMLButtonElement;
  private readonly panModeBtn: HTMLButtonElement;
  private readonly guideBtn: HTMLButtonElement;
  private readonly atmosphereBtn: HTMLButtonElement;
  private readonly settingsBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly chapterToast: HTMLDivElement;
  private readonly completionBanner: HTMLDivElement;
  private readonly completionText: HTMLSpanElement;
  private readonly completionStats: HTMLSpanElement;
  private readonly exportBtn: HTMLButtonElement;
  private readonly timelapseBar: HTMLDivElement;
  private readonly timelapseFill: HTMLDivElement;
  private readonly showHudFab: HTMLButtonElement;
  private readonly dock: HTMLDivElement;

  private readonly flujoStrip: HTMLDivElement;
  private readonly harmonyFill: HTMLDivElement;
  private readonly resonanceFill: HTMLDivElement;
  private readonly streakEl: HTMLSpanElement;
  private readonly resonanceBtn: HTMLButtonElement;

  private readonly atmPopover: HTMLDivElement;
  private readonly atmCards = new Map<AtmosphereId, HTMLButtonElement>();
  private readonly atmUnlockNote: HTMLDivElement;

  private readonly settingsPopover: HTMLDivElement;
  private readonly reducedMotionCheckbox: HTMLInputElement;
  private readonly highContrastCheckbox: HTMLInputElement;

  private readonly chapterPills = new Map<number, HTMLButtonElement>();
  private readonly swatches = new Map<number, SwatchRefs>();
  private unsubscribers: Array<() => void> = [];
  private toastTimer: number | null = null;
  private completionShown = false;
  private lastFlujoMetrics: FlujoMetrics | null = null;

  constructor(
    root: HTMLElement,
    glCanvas: HTMLCanvasElement,
    catalog: ReadonlyArray<ArtworkSummary>,
    state: PaintState,
    camera: Camera2D,
    unlocks: UnlockData,
    callbacks: HudCallbacks,
  ) {
    this.root = root;
    this.glCanvas = glCanvas;
    this.catalog = catalog;
    this.state = state;
    this.camera = camera;
    this.unlocks = unlocks;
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
    kicker.textContent = 'Paint Boost';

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

    // Selector de modo (Atelier / Flujo / Bruma).
    const modeSwitch = document.createElement('div');
    modeSwitch.className = 'mode-switch';
    modeSwitch.setAttribute('role', 'tablist');
    modeSwitch.setAttribute('aria-label', 'Modo de juego');
    for (const m of MODE_LABELS) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'mode-pill';
      pill.setAttribute('role', 'tab');
      pill.textContent = m.label;
      pill.title = m.title;
      pill.addEventListener('click', () => {
        this.callbacks.onSelectMode(m.id);
      });
      modeSwitch.append(pill);
      this.modeButtons.set(m.id, pill);
    }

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

    brandBar.append(titleGroup, modeSwitch, this.chaptersStrip, progressPill);

    // Barra de controles derecha.
    const controlsBar = document.createElement('div');
    controlsBar.className = 'hud-card controls-bar';

    this.paintModeBtn = this.makeBtn('Pincel', 'Modo pintar (clic o arrastrar)', () => {
      this.state.setToolMode('paint');
    });
    this.panModeBtn = this.makeBtn('Mover', 'Desplazar lienzo (o Espacio)', () => {
      this.state.setToolMode('pan');
    });
    this.guideBtn = this.makeBtn('Guía', 'Localizar región pendiente (G)', () => {
      this.callbacks.onTriggerCompass();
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
    this.atmosphereBtn = this.makeBtn('Luz', 'Horas del Sol (atmósferas)', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.settingsBtn = this.makeBtn('Ajustes', 'Accesibilidad y preferencias', () => {
      this.togglePopover(this.settingsPopover, this.atmPopover);
    });
    this.muteBtn = this.makeBtn('Audio', 'Silenciar o activar audio (M)', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteButton(muted);
    });
    const resetBtn = this.makeBtn('Reiniciar', 'Reiniciar obra en este modo', () => {
      this.callbacks.onResetArtwork();
    });

    controlsBar.append(
      this.paintModeBtn,
      this.panModeBtn,
      this.guideBtn,
      this.makeDivider(),
      zoomOutBtn,
      zoomInBtn,
      reframeBtn,
      this.makeDivider(),
      this.atmosphereBtn,
      this.settingsBtn,
      this.muteBtn,
      resetBtn,
    );

    topBar.append(brandBar, controlsBar);

    // Popover: Horas del Sol.
    this.atmPopover = document.createElement('div');
    this.atmPopover.className = 'hud-card popover-panel hud-chrome';
    this.atmPopover.hidden = true;
    const atmHeader = document.createElement('div');
    atmHeader.className = 'popover-header';
    const atmTitle = document.createElement('span');
    atmTitle.textContent = 'Horas del Sol';
    const atmClose = this.makeBtn('×', 'Cerrar', () => {
      this.atmPopover.hidden = true;
    });
    atmHeader.append(atmTitle, atmClose);

    const atmGrid = document.createElement('div');
    atmGrid.className = 'atm-grid';
    for (const atm of ATMOSPHERES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'atm-card';
      const sw = document.createElement('span');
      sw.className = 'atm-swatch';
      sw.style.background =
        atm.id === 'night'
          ? 'linear-gradient(135deg, #16203a, #32446d 65%, #e5b85b)'
          : atm.id === 'sunset'
            ? 'linear-gradient(135deg, #d8734a, #f2b079)'
            : atm.id === 'dawn'
              ? 'linear-gradient(135deg, #c598b8, #f4dce7)'
              : 'linear-gradient(135deg, #1e6fa8, #6bb5cf 70%, #f8f4ec)';
      const name = document.createElement('span');
      name.className = 'atm-name';
      name.textContent = atm.shortName;
      const desc = document.createElement('span');
      desc.className = 'atm-desc';
      desc.textContent = atm.description;
      card.append(sw, name, desc);
      card.addEventListener('click', () => {
        this.callbacks.onSelectAtmosphere(atm.id);
      });
      atmGrid.append(card);
      this.atmCards.set(atm.id, card);
    }

    this.atmUnlockNote = document.createElement('div');
    this.atmUnlockNote.className = 'unlock-note';
    const noteText = document.createElement('span');
    noteText.textContent = 'Completa cualquier obra para desbloquear todas las atmósferas.';
    const previewBtn = this.makeBtn('Activar vista previa', 'Probar todas las atmósferas ahora', () => {
      this.callbacks.onUnlockPreviewAtmospheres();
    });
    previewBtn.classList.add('is-primary');
    this.atmUnlockNote.append(noteText, previewBtn);

    this.atmPopover.append(atmHeader, atmGrid, this.atmUnlockNote);

    // Popover: Accesibilidad y ajustes.
    this.settingsPopover = document.createElement('div');
    this.settingsPopover.className = 'hud-card popover-panel hud-chrome';
    this.settingsPopover.hidden = true;
    const setHeader = document.createElement('div');
    setHeader.className = 'popover-header';
    const setTitle = document.createElement('span');
    setTitle.textContent = 'Accesibilidad y ajustes';
    const setClose = this.makeBtn('×', 'Cerrar', () => {
      this.settingsPopover.hidden = true;
    });
    setHeader.append(setTitle, setClose);

    const rmRow = document.createElement('label');
    rmRow.className = 'setting-row';
    const rmText = document.createElement('span');
    rmText.textContent = 'Movimiento reducido';
    this.reducedMotionCheckbox = document.createElement('input');
    this.reducedMotionCheckbox.type = 'checkbox';
    this.reducedMotionCheckbox.checked = state.reducedMotion;
    this.reducedMotionCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({
        reducedMotionOverride: this.reducedMotionCheckbox.checked,
      });
    });
    rmRow.append(rmText, this.reducedMotionCheckbox);

    const hcRow = document.createElement('label');
    hcRow.className = 'setting-row';
    const hcText = document.createElement('span');
    hcText.textContent = 'Alto contraste en números';
    this.highContrastCheckbox = document.createElement('input');
    this.highContrastCheckbox.type = 'checkbox';
    this.highContrastCheckbox.checked = state.highContrastNumbers;
    this.highContrastCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({
        highContrastNumbers: this.highContrastCheckbox.checked,
      });
    });
    hcRow.append(hcText, this.highContrastCheckbox);

    const keysHint = document.createElement('div');
    keysHint.className = 'unlock-note';
    keysHint.textContent = 'Atajos: 1–8 color · G guía · Q resonancia · M audio · R encuadrar · H interfaz';

    this.settingsPopover.append(setHeader, rmRow, hcRow, keysHint);

    // Toast poético.
    this.chapterToast = document.createElement('div');
    this.chapterToast.className = 'chapter-toast';
    this.chapterToast.setAttribute('aria-live', 'polite');

    // Banner de obra completada.
    this.completionBanner = document.createElement('div');
    this.completionBanner.className = 'completion-banner hud-chrome';
    this.completionBanner.hidden = true;
    this.completionText = document.createElement('span');
    this.completionText.className = 'completion-text';
    this.completionStats = document.createElement('span');
    this.completionStats.className = 'completion-stats';

    const timelapseBtn = this.makeBtn('Timelapse', 'Reproducir el proceso completo', () => {
      this.callbacks.onReplayTimelapse();
    });
    const hoursBtn = this.makeBtn('Horas del Sol', 'Cambiar la luz y atmósfera de la obra', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.exportBtn = this.makeBtn('Guardar postal', 'Descargar imagen PNG sin interfaz', () => {
      void this.handleExport();
    });
    this.exportBtn.classList.add('is-primary');
    const admireBtn = this.makeBtn('Admirar', 'Ocultar interfaz (H)', () => {
      this.state.toggleHudVisible();
    });
    const replayBtn = this.makeBtn('Reiniciar', 'Pintar esta obra de nuevo', () => {
      this.callbacks.onResetArtwork();
    });
    this.completionBanner.append(
      this.completionText,
      this.completionStats,
      timelapseBtn,
      hoursBtn,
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

    // Botón flotante para recuperar la interfaz.
    this.showHudFab = document.createElement('button');
    this.showHudFab.type = 'button';
    this.showHudFab.className = 'hud-card ctrl-btn hud-toggle-fab';
    this.showHudFab.textContent = 'Mostrar interfaz';
    this.showHudFab.hidden = true;
    this.showHudFab.addEventListener('click', () => {
      this.state.toggleHudVisible();
    });

    // Barra inferior: tira Flujo + meta + paleta.
    const bottomBar = document.createElement('div');
    bottomBar.className = 'hud-bottom hud-chrome';

    this.flujoStrip = document.createElement('div');
    this.flujoStrip.className = 'flujo-strip';
    this.flujoStrip.hidden = true;

    const harmonyGroup = document.createElement('div');
    harmonyGroup.className = 'flujo-bar-group';
    const hLabel = document.createElement('span');
    hLabel.textContent = 'Armonía';
    const hTrack = document.createElement('div');
    hTrack.className = 'flujo-track';
    this.harmonyFill = document.createElement('div');
    this.harmonyFill.className = 'flujo-fill';
    hTrack.append(this.harmonyFill);
    harmonyGroup.append(hLabel, hTrack);

    const resGroup = document.createElement('div');
    resGroup.className = 'flujo-bar-group';
    const rTrack = document.createElement('div');
    rTrack.className = 'flujo-track';
    this.resonanceFill = document.createElement('div');
    this.resonanceFill.className = 'flujo-fill is-resonance';
    rTrack.append(this.resonanceFill);
    this.resonanceBtn = document.createElement('button');
    this.resonanceBtn.type = 'button';
    this.resonanceBtn.className = 'resonance-btn';
    this.resonanceBtn.textContent = 'Gota (Q)';
    this.resonanceBtn.disabled = true;
    this.resonanceBtn.addEventListener('click', () => {
      this.callbacks.onToggleResonance();
    });
    resGroup.append(rTrack, this.resonanceBtn);

    this.streakEl = document.createElement('span');
    this.streakEl.textContent = 'Racha 0';

    this.flujoStrip.append(harmonyGroup, this.streakEl, resGroup);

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
    this.hintEl = document.createElement('span');
    this.hintEl.textContent = 'Arrastra para pintar';
    metaPill.append(this.chapterLabelEl, sep1, this.activeMatNameEl, this.activeMatCountEl, sep2, this.hintEl);

    this.dock = document.createElement('div');
    this.dock.className = 'hud-card palette-dock';
    this.dock.setAttribute('role', 'radiogroup');
    this.dock.setAttribute('aria-label', 'Paleta de materiales por número');

    bottomBar.append(this.flujoStrip, metaPill, this.dock);
    this.root.append(
      topBar,
      this.atmPopover,
      this.settingsPopover,
      this.chapterToast,
      this.completionBanner,
      this.timelapseBar,
      this.showHudFab,
      bottomBar,
    );

    this.attachState(state);
    this.syncAtmosphereUI();
  }

  private togglePopover(target: HTMLDivElement, other: HTMLDivElement): void {
    other.hidden = true;
    target.hidden = !target.hidden;
  }

  attachState(state: PaintState): void {
    this.detachState();
    this.state = state;
    this.completionShown = state.isCompleted;
    this.completionBanner.hidden = !state.isCompleted;
    this.timelapseBar.hidden = true;
    this.root.classList.remove('is-timelapse', 'is-hidden');
    this.showHudFab.hidden = true;
    this.artworkSelect.value = state.artwork.id;
    this.completionText.textContent = `Obra completada · ${state.artwork.title}`;
    this.reducedMotionCheckbox.checked = state.reducedMotion;
    this.highContrastCheckbox.checked = state.highContrastNumbers;

    this.rebuildChapters();
    this.rebuildPalette();
    this.bindStateEvents();
    this.syncAll();
  }

  updateUnlocks(unlocks: UnlockData): void {
    this.unlocks = unlocks;
    this.syncAtmosphereUI();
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

  showToast(message: string): void {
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
      this.state.events.on('modeChanged', () => this.syncModeUI()),
      this.state.events.on('atmosphereChanged', () => this.syncAtmosphereUI()),
      this.state.events.on('toolModeChanged', () => this.syncToolMode()),
      this.state.events.on('regionPainted', () => this.syncProgress()),
      this.state.events.on('flujoUpdated', (metrics) => {
        this.lastFlujoMetrics = metrics;
        this.syncFlujoUI(metrics);
      }),
      this.state.events.on('resonanceTriggered', ({ count }) => {
        this.showToast(`Gota de Resonancia · ${count} zonas florecieron`);
      }),
      this.state.events.on('layerCompleted', ({ roman, name }) => {
        if (this.state.isLayeredMode && !this.state.isCompleted) {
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
        this.atmPopover.hidden = true;
        this.settingsPopover.hidden = true;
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
          this.syncCompletionStats();
        }
      }),
      this.state.events.on('artworkCompleted', () => {
        this.completionShown = true;
        this.syncCompletionStats();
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
    this.syncModeUI();
    this.syncAtmosphereUI();
    this.syncToolMode();
    this.syncProgress();
    this.syncCompletionStats();
  }

  private syncModeUI(): void {
    const mode = this.state.gameMode;
    for (const [id, btn] of this.modeButtons) {
      const active = id === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    this.chaptersStrip.hidden = mode !== 'atelier';
    this.flujoStrip.hidden = mode !== 'flujo';
    this.glCanvas.classList.remove('is-resonance-armed');

    if (mode === 'bruma') {
      this.hintEl.textContent = 'Explora la bruma con tu pincel';
    } else if (mode === 'flujo') {
      this.hintEl.textContent = 'Encadena trazos para cargar la Gota';
    } else {
      this.hintEl.textContent = 'Arrastra para pintar';
    }

    this.syncProgress();
  }

  private syncAtmosphereUI(): void {
    const atmId = this.state.atmosphere;
    document.documentElement.dataset.atmosphere = atmId;

    const unlockedAll = this.unlocks.sunHoursUnlocked || this.unlocks.previewUnlocked;
    this.atmUnlockNote.hidden = unlockedAll;

    for (const atm of ATMOSPHERES) {
      const card = this.atmCards.get(atm.id);
      if (!card) continue;
      const isActive = atm.id === atmId;
      const isLocked = atm.id !== 'noon' && !unlockedAll;
      card.classList.toggle('is-active', isActive);
      card.disabled = isLocked;
    }

    const activeAtm = ATMOSPHERES.find((a) => a.id === atmId);
    this.atmosphereBtn.textContent = atmId === 'noon' ? 'Luz' : activeAtm?.shortName ?? 'Luz';
  }

  private syncFlujoUI(metrics: FlujoMetrics): void {
    this.harmonyFill.style.width = `${Math.round(metrics.harmony * 100)}%`;
    this.resonanceFill.style.width = `${Math.round(metrics.resonanceCharge * 100)}%`;
    this.streakEl.textContent = `Racha ${metrics.streak}`;

    this.resonanceBtn.disabled = !metrics.resonanceReady;
    this.resonanceBtn.classList.toggle('is-ready', metrics.resonanceReady && !metrics.resonanceArmed);
    this.resonanceBtn.classList.toggle('is-armed', metrics.resonanceArmed);
    this.resonanceBtn.textContent = metrics.resonanceArmed
      ? 'Toca el lienzo'
      : metrics.resonanceReady
        ? '¡Gota lista! (Q)'
        : 'Gota (Q)';

    this.glCanvas.classList.toggle('is-resonance-armed', metrics.resonanceArmed);
  }

  private syncCompletionStats(): void {
    if (this.state.gameMode === 'flujo' && this.lastFlujoMetrics) {
      this.completionStats.textContent = `Fluidez máxima ${this.lastFlujoMetrics.peakStreak} · Precisión ${this.lastFlujoMetrics.precisionPct}%`;
    } else if (this.state.gameMode === 'bruma') {
      this.completionStats.textContent = 'Neblina despejada por completo';
    } else {
      this.completionStats.textContent = '';
    }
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

    const isLayered = this.state.isLayeredMode;
    const activeLayer = this.state.activeLayer;

    if (isLayered) {
      const lp = this.state.getLayerProgress(activeLayer);
      this.chapterLabelEl.textContent = `Cap. ${lp.roman} · ${lp.name}`;
    } else if (this.state.gameMode === 'flujo') {
      this.chapterLabelEl.textContent = 'Modo Flujo · 5 capas activas';
    } else {
      this.chapterLabelEl.textContent = 'Modo Bruma · Exploración 2D';
    }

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
      const progress = isLayered
        ? this.state.getNumberProgress(mat.numberId, activeLayer)
        : this.state.getNumberProgress(mat.numberId);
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
