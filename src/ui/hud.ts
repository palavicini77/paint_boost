import { ARTWORK_CATEGORIES } from '../artworks/catalog';
import type {
  ArtworkSummary,
  AtmosphereId,
  FlujoMetrics,
  FocusRect,
  GameMode,
  UnlockData,
  UserPreferences,
} from '../core/types';
import type { PaintState } from '../core/state';
import type { Camera2D } from '../engine/camera';
import { ATMOSPHERES } from '../materials/atmospheres';
import { ICONS, type IconName } from './icons';

const RING_MIN_VISIBLE = 0;

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 155;
}

interface SwatchRefs {
  button: HTMLButtonElement;
  numEl: HTMLSpanElement;
  fillEl: HTMLDivElement;
}

export interface HudCallbacks {
  onOpenGallery: () => void;
  onSelectArtwork: (artworkId: string) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  onUnlockPreviewAtmospheres: () => void;
  onToggleMute: () => boolean;
  onTriggerCompass: () => void;
  onToggleResonance: () => void;
  onReframe: () => void;
  onReplayTimelapse: () => void;
  onSkipTimelapse: () => void;
  onExportPostcard: () => Promise<void>;
  onResetArtwork: () => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
}

const MODE_LABELS: ReadonlyArray<{ readonly id: GameMode; readonly label: string; readonly title: string }> = [
  { id: 'atelier', label: 'Atelier', title: 'Zen clásico sin reloj' },
  { id: 'flujo', label: 'Flujo', title: 'Zen-arcade con Armonía y Gota de Resonancia' },
  { id: 'bruma', label: 'Bruma', title: 'Descubre el paisaje bajo la neblina marina' },
];

/**
 * HUD editorial con:
 * - Barra superior icónica minimalista.
 * - Paleta lateral vertical SLIM (Opción A) con filtro "Solo en vista/zona" y tooltip lateral.
 * - Miniatura fija de referencia a color (NO ampliable) con indicador de encuadre y zonas 3×2.
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private state: PaintState;
  private readonly camera: Camera2D;
  private readonly callbacks: HudCallbacks;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private unlocks: UnlockData;

  private readonly kickerEl: HTMLSpanElement;
  private readonly artworkSelect: HTMLSelectElement;
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly percentEl: HTMLSpanElement;
  private readonly countEl: HTMLSpanElement;

  private readonly paintModeBtn: HTMLButtonElement;
  private readonly panModeBtn: HTMLButtonElement;
  private readonly boxZoomBtn: HTMLButtonElement;
  private readonly guideBtn: HTMLButtonElement;
  private readonly atmosphereBtn: HTMLButtonElement;
  private readonly settingsBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly railFilterBtn: HTMLButtonElement;
  private readonly railFilterCountEl: HTMLSpanElement;
  private readonly dock: HTMLDivElement;
  private readonly railTooltip: HTMLDivElement;

  private readonly refCard: HTMLDivElement;
  private readonly refImg: HTMLImageElement;
  private readonly refViewportBox: HTMLDivElement;
  private readonly refZonesGrid: HTMLDivElement;
  private readonly refZonesBtn: HTMLButtonElement;
  private readonly refRestoreChip: HTMLButtonElement;
  private readonly zoneButtons: HTMLButtonElement[] = [];
  private refHiddenByUser = false;
  private zonesGridOpen = false;

  private readonly metaDot: HTMLSpanElement;
  private readonly activeMatNameEl: HTMLElement;
  private readonly activeMatCountEl: HTMLSpanElement;
  private readonly zoneChip: HTMLButtonElement;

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

  private readonly chapterToast: HTMLDivElement;
  private readonly completionBanner: HTMLDivElement;
  private readonly completionText: HTMLSpanElement;
  private readonly completionStats: HTMLSpanElement;
  private readonly exportBtn: HTMLButtonElement;
  private readonly timelapseBar: HTMLDivElement;
  private readonly timelapseFill: HTMLDivElement;
  private readonly showHudFab: HTMLButtonElement;

  private readonly swatches = new Map<number, SwatchRefs>();
  private unsubscribers: Array<() => void> = [];
  private toastTimer: number | null = null;
  private completionShown = false;
  private lastFlujoMetrics: FlujoMetrics | null = null;
  private lastVisibleKey = '';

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

    // -----------------------------------------------------------------------
    // 1. Barra superior
    // -----------------------------------------------------------------------
    const topBar = document.createElement('div');
    topBar.className = 'hud-top hud-chrome';

    const brandBar = document.createElement('div');
    brandBar.className = 'hud-card brand-bar';

    const galleryBtn = document.createElement('button');
    galleryBtn.type = 'button';
    galleryBtn.className = 'brand-gallery-btn';
    galleryBtn.title = 'Abrir Galería del Atelier';
    galleryBtn.setAttribute('aria-label', 'Abrir galería de obras');
    galleryBtn.innerHTML = `${ICONS.gallery}<span>Galería</span>`;
    galleryBtn.addEventListener('click', () => {
      this.atmPopover.hidden = true;
      this.settingsPopover.hidden = true;
      this.callbacks.onOpenGallery();
    });

    const titleGroup = document.createElement('div');
    titleGroup.className = 'brand-title-group';
    this.kickerEl = document.createElement('span');
    this.kickerEl.className = 'brand-kicker';

    this.artworkSelect = document.createElement('select');
    this.artworkSelect.className = 'artwork-select';
    this.artworkSelect.setAttribute('aria-label', 'Seleccionar obra');
    for (const cat of ARTWORK_CATEGORIES) {
      if (cat.id === 'all') continue;
      const items = this.catalog.filter((item) => item.categoryGroup === cat.id);
      if (items.length === 0) continue;
      const group = document.createElement('optgroup');
      group.label = cat.label;
      for (const item of items) {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.title;
        if (item.id === state.artwork.id) opt.selected = true;
        group.append(opt);
      }
      this.artworkSelect.append(group);
    }
    this.artworkSelect.addEventListener('change', () => {
      this.callbacks.onSelectArtwork(this.artworkSelect.value);
    });
    titleGroup.append(this.kickerEl, this.artworkSelect);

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

    const progressPill = document.createElement('div');
    progressPill.className = 'progress-pill';
    this.percentEl = document.createElement('span');
    this.percentEl.className = 'progress-percent';
    this.countEl = document.createElement('span');
    this.countEl.className = 'progress-count';
    progressPill.append(this.percentEl, this.countEl);

    brandBar.append(galleryBtn, this.makeDivider(), titleGroup, modeSwitch, progressPill);

    // Barra de controles derecha con iconos SVG minimalistas.
    const controlsBar = document.createElement('div');
    controlsBar.className = 'hud-card controls-bar';

    this.paintModeBtn = this.makeIconBtn('brush', 'Pincel (clic o arrastrar)', () => {
      this.state.setToolMode('paint');
    });
    this.panModeBtn = this.makeIconBtn('hand', 'Mover lienzo (Espacio)', () => {
      this.state.setToolMode('pan');
    });
    this.boxZoomBtn = this.makeIconBtn('boxZoom', 'Enmarcar área para acercar (Z)', () => {
      this.state.setToolMode(this.state.toolMode === 'boxZoom' ? 'paint' : 'boxZoom');
    });
    this.guideBtn = this.makeIconBtn('compass', 'Brújula guía (G)', () => {
      this.callbacks.onTriggerCompass();
    });
    const zoomOutBtn = this.makeIconBtn('zoomOut', 'Alejar zoom (−)', () => {
      this.camera.zoomByFactor(1 / 1.2);
    });
    const zoomInBtn = this.makeIconBtn('zoomIn', 'Acercar zoom (+)', () => {
      this.camera.zoomByFactor(1.2);
    });
    const reframeBtn = this.makeIconBtn('reframe', 'Ver cuadro completo (R)', () => {
      this.callbacks.onReframe();
    });
    this.atmosphereBtn = this.makeIconBtn('sun', 'Horas del Sol (atmósferas)', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.settingsBtn = this.makeIconBtn('sliders', 'Accesibilidad y ajustes', () => {
      this.togglePopover(this.settingsPopover, this.atmPopover);
    });
    this.muteBtn = this.makeIconBtn('volumeOn', 'Silenciar o activar audio (M)', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteButton(muted);
    });
    const resetBtn = this.makeIconBtn('reset', 'Reiniciar obra en este modo', () => {
      this.callbacks.onResetArtwork();
    });

    controlsBar.append(
      this.paintModeBtn,
      this.panModeBtn,
      this.boxZoomBtn,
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

    // -----------------------------------------------------------------------
    // 2. Riel lateral vertical SLIM de paleta (Opción A)
    // -----------------------------------------------------------------------
    const rail = document.createElement('aside');
    rail.className = 'hud-card palette-rail hud-chrome';
    rail.setAttribute('aria-label', 'Paleta de colores');

    this.railFilterBtn = document.createElement('button');
    this.railFilterBtn.type = 'button';
    this.railFilterBtn.className = 'rail-filter-btn';
    this.railFilterBtn.title = 'Filtrar solo colores presentes en tu zona o vista actual';
    this.railFilterBtn.innerHTML = ICONS.filter;
    this.railFilterCountEl = document.createElement('span');
    this.railFilterCountEl.textContent = 'Todos';
    this.railFilterBtn.append(this.railFilterCountEl);
    this.railFilterBtn.addEventListener('click', () => {
      this.state.setFilterPaletteToView(!this.state.filterPaletteToView);
      this.lastVisibleKey = '';
    });

    const railDiv = document.createElement('span');
    railDiv.className = 'palette-rail-divider';

    this.dock = document.createElement('div');
    this.dock.className = 'palette-dock';
    this.dock.setAttribute('role', 'radiogroup');
    this.dock.setAttribute('aria-label', 'Colores por número');

    rail.append(this.railFilterBtn, railDiv, this.dock);

    this.railTooltip = document.createElement('div');
    this.railTooltip.className = 'rail-tooltip';
    this.railTooltip.setAttribute('aria-hidden', 'true');

    // -----------------------------------------------------------------------
    // 3. Miniatura de referencia fija (no ampliable) + Zonas 3x2
    // -----------------------------------------------------------------------
    this.refCard = document.createElement('div');
    this.refCard.className = 'hud-card ref-card hud-chrome';

    const refHeader = document.createElement('div');
    refHeader.className = 'ref-header';
    const refLabel = document.createElement('span');
    refLabel.className = 'ref-label';
    refLabel.textContent = 'Guía';

    const refActions = document.createElement('div');
    refActions.className = 'ref-actions';

    this.refZonesBtn = document.createElement('button');
    this.refZonesBtn.type = 'button';
    this.refZonesBtn.className = 'ref-mini-btn';
    this.refZonesBtn.title = 'Mostrar bloques sugeridos (3×2)';
    this.refZonesBtn.setAttribute('aria-label', 'Bloques sugeridos');
    this.refZonesBtn.innerHTML = ICONS.zones;
    this.refZonesBtn.addEventListener('click', () => {
      this.zonesGridOpen = !this.zonesGridOpen;
      this.refZonesGrid.hidden = !this.zonesGridOpen;
      this.refZonesBtn.classList.toggle('is-active', this.zonesGridOpen);
      this.syncZonesGrid();
    });

    const nextZoneBtn = document.createElement('button');
    nextZoneBtn.type = 'button';
    nextZoneBtn.className = 'ref-mini-btn';
    nextZoneBtn.title = 'Siguiente zona pendiente';
    nextZoneBtn.setAttribute('aria-label', 'Siguiente zona pendiente');
    nextZoneBtn.innerHTML = ICONS.nextZone;
    nextZoneBtn.addEventListener('click', () => {
      const currentIdx = this.state.focusRect?.zoneIndex ?? -1;
      const next = this.state.findNextIncompleteZone(currentIdx);
      if (next) {
        this.focusZone(next.rect);
      } else {
        this.showToast('Todas las zonas están completas');
      }
    });

    const hideRefBtn = document.createElement('button');
    hideRefBtn.type = 'button';
    hideRefBtn.className = 'ref-mini-btn';
    hideRefBtn.title = 'Ocultar miniatura guía';
    hideRefBtn.setAttribute('aria-label', 'Ocultar miniatura guía');
    hideRefBtn.innerHTML = ICONS.eyeOff;
    hideRefBtn.addEventListener('click', () => {
      this.refHiddenByUser = true;
      this.syncRefVisibility();
    });

    refActions.append(this.refZonesBtn, nextZoneBtn, hideRefBtn);
    refHeader.append(refLabel, refActions);

    const refFrame = document.createElement('div');
    refFrame.className = 'ref-frame';
    this.refImg = document.createElement('img');
    this.refImg.className = 'ref-img';
    this.refImg.alt = 'Referencia a color de la obra';
    this.refImg.draggable = false;

    this.refViewportBox = document.createElement('div');
    this.refViewportBox.className = 'ref-viewport-box';

    this.refZonesGrid = document.createElement('div');
    this.refZonesGrid.className = 'ref-zones-grid';
    this.refZonesGrid.hidden = true;
    for (let i = 0; i < 6; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'ref-zone-cell';
      cell.title = `Enfocar zona ${i + 1}`;
      cell.addEventListener('click', () => {
        const zones = this.state.getZoneProgressList();
        const zone = zones[i];
        if (!zone) return;
        if (this.state.focusRect?.zoneIndex === i) {
          this.callbacks.onReframe();
        } else {
          this.focusZone(zone.rect);
        }
      });
      this.refZonesGrid.append(cell);
      this.zoneButtons.push(cell);
    }

    refFrame.append(this.refImg, this.refViewportBox, this.refZonesGrid);
    this.refCard.append(refHeader, refFrame);

    this.refRestoreChip = document.createElement('button');
    this.refRestoreChip.type = 'button';
    this.refRestoreChip.className = 'hud-card ctrl-btn ref-restore-chip hud-chrome';
    this.refRestoreChip.innerHTML = `${ICONS.eye}<span>Guía</span>`;
    this.refRestoreChip.hidden = true;
    this.refRestoreChip.addEventListener('click', () => {
      this.refHiddenByUser = false;
      this.syncRefVisibility();
    });

    // -----------------------------------------------------------------------
    // 4. Popovers (Horas del Sol y Ajustes)
    // -----------------------------------------------------------------------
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
    const previewBtn = this.makeBtn('Activar vista previa', 'Probar todas ahora', () => {
      this.callbacks.onUnlockPreviewAtmospheres();
    });
    previewBtn.classList.add('is-primary');
    this.atmUnlockNote.append(noteText, previewBtn);
    this.atmPopover.append(atmHeader, atmGrid, this.atmUnlockNote);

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
    keysHint.textContent =
      'Alt+clic cuentagotas · Z enmarcar área · G guía · Q resonancia · R cuadro completo · M audio · H ocultar';

    this.settingsPopover.append(setHeader, rmRow, hcRow, keysHint);

    // -----------------------------------------------------------------------
    // 5. Toast, banner de obra completada, timelapse y botón mostrar UI
    // -----------------------------------------------------------------------
    this.chapterToast = document.createElement('div');
    this.chapterToast.className = 'chapter-toast';
    this.chapterToast.setAttribute('aria-live', 'polite');

    this.completionBanner = document.createElement('div');
    this.completionBanner.className = 'completion-banner hud-chrome';
    this.completionBanner.hidden = true;
    this.completionText = document.createElement('span');
    this.completionText.className = 'completion-text';
    this.completionStats = document.createElement('span');
    this.completionStats.className = 'completion-stats';

    const galleryBannerBtn = this.makeBtn('Galería', 'Explorar otras obras de la colección', () => {
      this.callbacks.onOpenGallery();
    });
    const timelapseBtn = this.makeBtn('Timelapse', 'Reproducir el proceso completo', () => {
      this.callbacks.onReplayTimelapse();
    });
    const hoursBtn = this.makeBtn('Horas del Sol', 'Cambiar la luz y atmósfera', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.exportBtn = this.makeBtn('Guardar postal', 'Descargar PNG sin interfaz', () => {
      void this.handleExport();
    });
    this.exportBtn.classList.add('is-primary');
    const admireBtn = this.makeBtn('Admirar', 'Ocultar interfaz (H)', () => {
      this.state.toggleHudVisible();
    });
    const replayBtn = this.makeBtn('Reiniciar', 'Pintar de nuevo', () => {
      this.callbacks.onResetArtwork();
    });
    this.completionBanner.append(
      this.completionText,
      this.completionStats,
      galleryBannerBtn,
      timelapseBtn,
      hoursBtn,
      this.exportBtn,
      admireBtn,
      replayBtn,
    );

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

    this.showHudFab = document.createElement('button');
    this.showHudFab.type = 'button';
    this.showHudFab.className = 'hud-card ctrl-btn hud-toggle-fab';
    this.showHudFab.textContent = 'Mostrar interfaz';
    this.showHudFab.hidden = true;
    this.showHudFab.addEventListener('click', () => {
      this.state.toggleHudVisible();
    });

    // -----------------------------------------------------------------------
    // 6. Píldora inferior ultra-discreta + Flujo strip
    // -----------------------------------------------------------------------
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
    this.metaDot = document.createElement('span');
    this.metaDot.className = 'meta-swatch-dot';
    this.activeMatNameEl = document.createElement('strong');
    this.activeMatCountEl = document.createElement('span');
    this.zoneChip = document.createElement('button');
    this.zoneChip.type = 'button';
    this.zoneChip.className = 'zone-chip';
    this.zoneChip.title = 'Salir de la zona enfocada (R)';
    this.zoneChip.hidden = true;
    this.zoneChip.addEventListener('click', () => {
      this.callbacks.onReframe();
    });

    metaPill.append(this.metaDot, this.activeMatNameEl, this.activeMatCountEl, this.zoneChip);
    bottomBar.append(this.flujoStrip, metaPill);

    this.root.append(
      topBar,
      rail,
      this.railTooltip,
      this.refCard,
      this.refRestoreChip,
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

  private focusZone(rect: FocusRect): void {
    this.state.setFocusRect(rect);
    this.state.setFilterPaletteToView(true);
    this.camera.focusOnRect(rect.minU, rect.minV, rect.maxU, rect.maxV, 0.08);
    this.lastVisibleKey = '';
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
    this.kickerEl.textContent = `${state.artwork.styleLabel} · ${state.artwork.palette.length} tonos`;
    this.artworkSelect.value = state.artwork.id;
    this.completionText.textContent = `Obra completada · ${state.artwork.title}`;
    this.reducedMotionCheckbox.checked = state.reducedMotion;
    this.highContrastCheckbox.checked = state.highContrastNumbers;
    this.refImg.src = state.artwork.artImage.src;
    this.lastVisibleKey = '';

    this.rebuildPalette();
    this.bindStateEvents();
    this.syncAll();
  }

  updateUnlocks(unlocks: UnlockData): void {
    this.unlocks = unlocks;
    this.syncAtmosphereUI();
  }

  syncMuteButton(muted: boolean): void {
    this.muteBtn.innerHTML = muted ? ICONS.volumeOff : ICONS.volumeOn;
    this.muteBtn.title = muted ? 'Activar audio (M)' : 'Silenciar audio (M)';
    this.muteBtn.setAttribute('aria-label', this.muteBtn.title);
    this.muteBtn.classList.toggle('is-active', !muted);
  }

  updateViewportIndicator(rect: { minU: number; minV: number; maxU: number; maxV: number }): void {
    const left = rect.minU * 100;
    const top = rect.minV * 100;
    const width = Math.max(4, (rect.maxU - rect.minU) * 100);
    const height = Math.max(4, (rect.maxV - rect.minV) * 100);
    this.refViewportBox.style.left = `${left.toFixed(2)}%`;
    this.refViewportBox.style.top = `${top.toFixed(2)}%`;
    this.refViewportBox.style.width = `${width.toFixed(2)}%`;
    this.refViewportBox.style.height = `${height.toFixed(2)}%`;

    if (!this.state.filterPaletteToView) {
      if (this.lastVisibleKey !== 'ALL') {
        this.lastVisibleKey = 'ALL';
        this.applyPaletteFilter(null);
      }
      return;
    }

    const queryRect = this.state.focusRect ?? rect;
    const visible = this.state.getNumbersVisibleInRect(queryRect);
    const key = [...visible].sort((a, b) => a - b).join(',');
    if (key !== this.lastVisibleKey) {
      this.lastVisibleKey = key;
      this.applyPaletteFilter(visible);
    }
  }

  private applyPaletteFilter(visibleSet: Set<number> | null): void {
    let shown = 0;
    const total = this.state.artwork.palette.length;

    for (const color of this.state.artwork.palette) {
      const refs = this.swatches.get(color.numberId);
      if (!refs) continue;
      const isVisible =
        visibleSet === null ||
        visibleSet.has(color.numberId) ||
        color.numberId === this.state.activeNumberId;
      refs.button.classList.toggle('is-filtered-out', !isVisible);
      if (isVisible) shown++;
    }

    this.railFilterBtn.classList.toggle('is-active', visibleSet !== null);
    this.railFilterCountEl.textContent = visibleSet === null ? String(total) : `${shown}/${total}`;
  }

  private syncRefVisibility(): void {
    const hiddenByMode = this.state.gameMode === 'bruma' && !this.state.isCompleted;
    const showCard = !hiddenByMode && !this.refHiddenByUser;
    this.refCard.hidden = !showCard;
    this.refRestoreChip.hidden = hiddenByMode || !this.refHiddenByUser;
  }

  private syncZonesGrid(): void {
    const zones = this.state.getZoneProgressList();
    const activeZoneIdx = this.state.focusRect?.zoneIndex;
    for (let i = 0; i < this.zoneButtons.length; i++) {
      const btn = this.zoneButtons[i];
      const z = zones[i];
      if (!btn || !z) continue;
      const pct = Math.round(z.ratio * 100);
      btn.textContent = pct >= 100 ? '✓' : `${pct}%`;
      btn.classList.toggle('is-active', activeZoneIdx === i);
      btn.classList.toggle('is-complete', pct >= 100);
    }
  }

  private detachState(): void {
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  private showRailTooltip(btn: HTMLButtonElement, text: string): void {
    const rect = btn.getBoundingClientRect();
    this.railTooltip.textContent = text;
    this.railTooltip.style.top = `${Math.round(rect.top + rect.height * 0.5)}px`;
    this.railTooltip.classList.add('is-visible');
  }

  private hideRailTooltip(): void {
    this.railTooltip.classList.remove('is-visible');
  }

  private rebuildPalette(): void {
    this.dock.innerHTML = '';
    this.swatches.clear();

    for (const color of this.state.artwork.palette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = color.hex;
      btn.style.color = isDarkHex(color.hex) ? '#FFFDF8' : '#1E2936';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `Número ${color.numberId}: ${color.name}`);

      const numEl = document.createElement('span');
      numEl.className = 'swatch-num';
      numEl.textContent = String(color.numberId);

      const bar = document.createElement('span');
      bar.className = 'swatch-progress-bar';
      const fillEl = document.createElement('div');
      fillEl.className = 'swatch-progress-fill';
      bar.append(fillEl);

      btn.append(numEl, bar);
      btn.addEventListener('click', () => {
        this.state.setActiveNumber(color.numberId);
        this.state.setToolMode('paint');
      });
      btn.addEventListener('pointerenter', () => {
        const p = this.state.getNumberProgress(color.numberId);
        this.showRailTooltip(btn, `${color.numberId} · ${color.name} (${p.painted}/${p.total})`);
      });
      btn.addEventListener('pointerleave', () => this.hideRailTooltip());
      btn.addEventListener('focus', () => {
        const p = this.state.getNumberProgress(color.numberId);
        this.showRailTooltip(btn, `${color.numberId} · ${color.name} (${p.painted}/${p.total})`);
      });
      btn.addEventListener('blur', () => this.hideRailTooltip());

      this.dock.append(btn);
      this.swatches.set(color.numberId, { button: btn, numEl, fillEl });
    }
  }

  private scrollToActiveSwatch(): void {
    const refs = this.swatches.get(this.state.activeNumberId);
    if (refs && !refs.button.classList.contains('is-filtered-out')) {
      refs.button.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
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
    }, 2200);
  }

  private makeIconBtn(icon: IconName, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn';
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.innerHTML = ICONS[icon];
    btn.addEventListener('click', onClick);
    return btn;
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
      this.state.events.on('activeNumberChanged', () => {
        this.syncProgress();
        this.scrollToActiveSwatch();
      }),
      this.state.events.on('focusRectChanged', (rect) => {
        this.syncZoneChip(rect);
        this.syncZonesGrid();
        this.lastVisibleKey = '';
      }),
      this.state.events.on('paletteFilterChanged', () => {
        this.lastVisibleKey = '';
      }),
      this.state.events.on('modeChanged', () => this.syncModeUI()),
      this.state.events.on('atmosphereChanged', () => this.syncAtmosphereUI()),
      this.state.events.on('toolModeChanged', () => this.syncToolMode()),
      this.state.events.on('regionPainted', () => {
        this.syncProgress();
        if (this.zonesGridOpen) this.syncZonesGrid();
        this.lastVisibleKey = '';
      }),
      this.state.events.on('flujoUpdated', (metrics) => {
        this.lastFlujoMetrics = metrics;
        this.syncFlujoUI(metrics);
      }),
      this.state.events.on('resonanceTriggered', ({ count }) => {
        this.showToast(`Gota de Resonancia · ${count} zonas florecieron`);
      }),
      this.state.events.on('ambientAwakened', (key) => {
        const labels: Record<string, string> = {
          sea: 'La luz del paisaje cobra vida',
          village: 'Las aves cruzan el horizonte',
          foliage: 'La brisa trae pétalos suaves',
          lanterns: 'La escena brilla en su esplendor',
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
        this.syncRefVisibility();
        this.syncCompletionStats();
      }),
      this.state.events.on('stateReset', () => {
        this.completionShown = false;
        this.completionBanner.hidden = true;
        this.timelapseBar.hidden = true;
        this.root.classList.remove('is-timelapse');
        this.lastVisibleKey = '';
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
    this.syncRefVisibility();
    this.syncZoneChip(this.state.focusRect);
    this.syncZonesGrid();
    this.syncProgress();
    this.syncCompletionStats();
    this.railFilterCountEl.textContent = String(this.state.artwork.palette.length);
  }

  private syncZoneChip(rect: FocusRect | null): void {
    if (!rect) {
      this.zoneChip.hidden = true;
      return;
    }
    this.zoneChip.hidden = false;
    this.zoneChip.textContent = `${rect.label ?? 'Zona'} ×`;
  }

  private syncModeUI(): void {
    const mode = this.state.gameMode;
    for (const [id, btn] of this.modeButtons) {
      const active = id === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    this.flujoStrip.hidden = mode !== 'flujo';
    this.glCanvas.classList.remove('is-resonance-armed');
    this.syncRefVisibility();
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

    this.atmosphereBtn.classList.toggle('is-active', atmId !== 'noon');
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
    const mode = this.state.toolMode;
    this.paintModeBtn.classList.toggle('is-active', mode === 'paint');
    this.panModeBtn.classList.toggle('is-active', mode === 'pan');
    this.boxZoomBtn.classList.toggle('is-active', mode === 'boxZoom');
    this.glCanvas.classList.toggle('tool-pan', mode === 'pan');
    this.glCanvas.classList.toggle('tool-box-zoom', mode === 'boxZoom');
  }

  private syncProgress(): void {
    const total = this.state.totalCount;
    const painted = this.state.paintedCount;
    const pct = total > RING_MIN_VISIBLE ? Math.round((painted / total) * 100) : 0;

    this.percentEl.textContent = `${pct}%`;
    this.countEl.textContent = `${painted}/${total}`;

    const activeId = this.state.activeNumberId;

    for (const color of this.state.artwork.palette) {
      const refs = this.swatches.get(color.numberId);
      if (!refs) continue;
      const progress = this.state.getNumberProgress(color.numberId);
      const isActive = color.numberId === activeId;
      const isComplete = progress.total > 0 && progress.painted >= progress.total;

      refs.button.classList.toggle('is-active', isActive);
      refs.button.classList.toggle('is-complete', isComplete);
      refs.button.setAttribute('aria-checked', isActive ? 'true' : 'false');

      refs.fillEl.style.width = `${Math.round(progress.ratio * 100)}%`;
      refs.numEl.textContent = isComplete ? '✓' : String(color.numberId);

      if (isActive) {
        this.metaDot.style.backgroundColor = color.hex;
        this.activeMatNameEl.textContent = `${color.numberId} · ${color.name}`;
        this.activeMatCountEl.textContent = `${progress.painted}/${progress.total}`;
      }
    }
  }
}
