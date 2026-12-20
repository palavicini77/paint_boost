import { ARTWORK_CATEGORIES } from '../artworks/catalog';
import type { PaintState } from '../core/state';
import type {
  ArtworkSummary,
  AtmosphereId,
  DifficultyLevel,
  FocusRect,
  PaintingTechnique,
  UnlockData,
  UserPreferences,
} from '../core/types';
import type { Camera2D } from '../engine/camera';
import { ATMOSPHERES } from '../materials/atmospheres';
import { DIFFICULTIES, getDifficulty } from '../materials/difficulties';
import {
  BASE_TECHNIQUES,
  TECHNIQUES,
  getBaseTechniquesCompletedCount,
  getTechnique,
  isTechniqueUnlocked,
} from '../materials/techniques';
import { ICONS, type IconName } from './icons';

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
  onOpenHome: () => void;
  onOpenAchievements: () => void;
  onSelectArtwork: (artworkId: string) => void;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  onSelectTechnique: (technique: PaintingTechnique) => void;
  onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  onUnlockPreviewAtmospheres: () => void;
  onToggleMute: () => boolean;
  onTriggerCompass: () => void;
  onNextVisibleColor: () => void;
  onReframe: () => void;
  onReplayTimelapse: () => void;
  onSkipTimelapse: () => void;
  onExportPostcard: () => Promise<void>;
  onResetArtwork: () => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

/**
 * HUD editorial con:
 * - Botones de Galería y Logros (★ X/30) + selectores rápidos de obra, dificultad (Nv. 1..5) y técnica (4+2).
 * - Paleta lateral vertical SLIM con filtro "Solo en vista/zona" y botón "Siguiente color" (`N`).
 * - Miniatura fija de referencia a color (NO ampliable) con cuadrícula dinámica (3×2, 4×3 o 5×4).
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private state: PaintState;
  private readonly camera: Camera2D;
  private readonly callbacks: HudCallbacks;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private unlocks: UnlockData;

  private readonly achievementsCountEl: HTMLSpanElement;
  private readonly kickerEl: HTMLSpanElement;
  private readonly artworkSelect: HTMLSelectElement;
  private readonly difficultySelect: HTMLSelectElement;
  private readonly techniqueSelect: HTMLSelectElement;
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
  private readonly refCaptionEl: HTMLParagraphElement;
  private readonly refViewportBox: HTMLDivElement;
  private readonly refZonesGrid: HTMLDivElement;
  private readonly refZonesBtn: HTMLButtonElement;
  private readonly refRestoreChip: HTMLButtonElement;
  private zoneButtons: HTMLButtonElement[] = [];
  private currentZoneGridKey = '';
  private refHiddenByUser = false;
  private zonesGridOpen = false;

  private readonly metaDot: HTMLSpanElement;
  private readonly activeMatNameEl: HTMLElement;
  private readonly activeMatCountEl: HTMLSpanElement;
  private readonly zoneChip: HTMLButtonElement;

  private readonly atmPopover: HTMLDivElement;
  private readonly atmCards = new Map<AtmosphereId, HTMLButtonElement>();
  private readonly atmUnlockNote: HTMLDivElement;

  private readonly settingsPopover: HTMLDivElement;
  private readonly themeCheckbox: HTMLInputElement;
  private readonly ambientMusicCheckbox: HTMLInputElement;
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
    galleryBtn.title = 'Volver al menú principal';
    galleryBtn.setAttribute('aria-label', 'Volver al menú principal');
    galleryBtn.innerHTML = `${ICONS.home}<span>Menú</span>`;
    galleryBtn.addEventListener('click', () => {
      this.atmPopover.hidden = true;
      this.settingsPopover.hidden = true;
      this.callbacks.onOpenHome();
    });

    const achievementsBtn = document.createElement('button');
    achievementsBtn.type = 'button';
    achievementsBtn.className = 'brand-gallery-btn brand-trophy-btn';
    achievementsBtn.title = 'Ver Logros y estrellas por temática';
    achievementsBtn.setAttribute('aria-label', 'Abrir panel de logros');
    const trophyIcon = document.createElement('span');
    trophyIcon.className = 'btn-icon-inline';
    trophyIcon.innerHTML = ICONS.trophy;
    this.achievementsCountEl = document.createElement('span');
    this.achievementsCountEl.textContent = '★ 0/30';
    achievementsBtn.append(trophyIcon, this.achievementsCountEl);
    achievementsBtn.addEventListener('click', () => {
      this.atmPopover.hidden = true;
      this.settingsPopover.hidden = true;
      this.callbacks.onOpenAchievements();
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

    const sessionPickers = document.createElement('div');
    sessionPickers.className = 'session-pickers';

    this.difficultySelect = document.createElement('select');
    this.difficultySelect.className = 'compact-select';
    this.difficultySelect.setAttribute('aria-label', 'Nivel de dificultad');
    this.difficultySelect.title = 'Dificultad (cantidad de tonos y divisiones)';
    this.difficultySelect.addEventListener('change', () => {
      this.callbacks.onSelectDifficulty(Number(this.difficultySelect.value) as DifficultyLevel);
    });

    this.techniqueSelect = document.createElement('select');
    this.techniqueSelect.className = 'compact-select';
    this.techniqueSelect.setAttribute('aria-label', 'Tipo de pintura');
    this.techniqueSelect.title = 'Técnica o tipo de pintura';
    this.techniqueSelect.addEventListener('change', () => {
      this.callbacks.onSelectTechnique(this.techniqueSelect.value as PaintingTechnique);
    });

    sessionPickers.append(this.difficultySelect, this.techniqueSelect);

    const progressPill = document.createElement('div');
    progressPill.className = 'progress-pill';
    this.percentEl = document.createElement('span');
    this.percentEl.className = 'progress-percent';
    this.countEl = document.createElement('span');
    this.countEl.className = 'progress-count';
    progressPill.append(this.percentEl, this.countEl);

    brandBar.append(
      galleryBtn,
      achievementsBtn,
      this.makeDivider(),
      titleGroup,
      sessionPickers,
      progressPill,
    );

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
      this.camera.zoomByFactor(1 / 1.25);
    });
    const zoomInBtn = this.makeIconBtn('zoomIn', 'Acercar zoom (+)', () => {
      this.camera.zoomByFactor(1.25);
    });
    const reframeBtn = this.makeIconBtn('reframe', 'Ver cuadro completo (R)', () => {
      this.callbacks.onReframe();
    });
    this.atmosphereBtn = this.makeIconBtn('sun', 'Luz del cuadro (filtro de iluminación)', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.settingsBtn = this.makeIconBtn('sliders', 'Accesibilidad y ajustes', () => {
      this.togglePopover(this.settingsPopover, this.atmPopover);
    });
    this.muteBtn = this.makeIconBtn('volumeOn', 'Silenciar o activar audio (M)', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteButton(muted);
    });
    const resetBtn = this.makeIconBtn('reset', 'Reiniciar este lienzo', () => {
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
    // 2. Riel lateral vertical SLIM de paleta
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

    const nextColorBtn = document.createElement('button');
    nextColorBtn.type = 'button';
    nextColorBtn.className = 'rail-filter-btn rail-next-btn';
    nextColorBtn.title = 'Siguiente color pendiente en vista (N)';
    nextColorBtn.setAttribute('aria-label', 'Siguiente color pendiente en vista');
    nextColorBtn.innerHTML = `${ICONS.nextColor}<span>Sig.</span>`;
    nextColorBtn.addEventListener('click', () => {
      this.callbacks.onNextVisibleColor();
    });

    const railDiv = document.createElement('span');
    railDiv.className = 'palette-rail-divider';

    this.dock = document.createElement('div');
    this.dock.className = 'palette-dock';
    this.dock.setAttribute('role', 'radiogroup');
    this.dock.setAttribute('aria-label', 'Colores por número');

    rail.append(this.railFilterBtn, nextColorBtn, railDiv, this.dock);

    this.railTooltip = document.createElement('div');
    this.railTooltip.className = 'rail-tooltip';
    this.railTooltip.setAttribute('aria-hidden', 'true');

    // -----------------------------------------------------------------------
    // 3. Miniatura de referencia fija (no ampliable) + zonas adaptativas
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
    this.refZonesBtn.title = 'Mostrar bloques sugeridos';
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

    refFrame.append(this.refImg, this.refViewportBox, this.refZonesGrid);
    this.refCaptionEl = document.createElement('p');
    this.refCaptionEl.className = 'ref-caption';
    this.refCard.append(refHeader, refFrame, this.refCaptionEl);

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
    atmTitle.textContent = 'Luz del cuadro';
    const atmClose = this.makeBtn('×', 'Cerrar', () => {
      this.atmPopover.hidden = true;
    });
    atmHeader.append(atmTitle, atmClose);

    const atmLead = document.createElement('div');
    atmLead.className = 'unlock-note';
    atmLead.textContent = 'Iluminación sobre la pintura y postal (no cambia el tema del sitio).';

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
    noteText.textContent = 'Completa cualquier obra para desbloquear todas las luces de galería.';
    const previewBtn = this.makeBtn('Activar vista previa', 'Probar todas ahora', () => {
      this.callbacks.onUnlockPreviewAtmospheres();
    });
    previewBtn.classList.add('is-primary');
    this.atmUnlockNote.append(noteText, previewBtn);
    this.atmPopover.append(atmHeader, atmLead, atmGrid, this.atmUnlockNote);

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

    const themeRow = document.createElement('label');
    themeRow.className = 'setting-row';
    const themeText = document.createElement('span');
    themeText.textContent = 'Tema oscuro del Atelier';
    this.themeCheckbox = document.createElement('input');
    this.themeCheckbox.type = 'checkbox';
    this.themeCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({
        uiTheme: this.themeCheckbox.checked ? 'dark' : 'light',
      });
    });
    themeRow.append(themeText, this.themeCheckbox);

    const musicRow = document.createElement('label');
    musicRow.className = 'setting-row';
    const musicText = document.createElement('span');
    musicText.textContent = 'Música ambiente zen';
    this.ambientMusicCheckbox = document.createElement('input');
    this.ambientMusicCheckbox.type = 'checkbox';
    this.ambientMusicCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({
        ambientMusic: this.ambientMusicCheckbox.checked,
      });
    });
    musicRow.append(musicText, this.ambientMusicCheckbox);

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

    const saveHint = document.createElement('div');
    saveHint.className = 'unlock-note';
    saveHint.textContent =
      'Guardado automático activo en este navegador para cada (obra, dificultad, técnica).';

    const backupRow = document.createElement('div');
    backupRow.className = 'backup-actions';
    const exportBackupBtn = this.makeBtn('Exportar respaldo', 'Descargar copia .json de todo tu progreso', () => {
      this.callbacks.onExportBackup();
    });
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.json,application/json';
    importInput.hidden = true;
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) {
        this.callbacks.onImportBackup(file);
      }
      importInput.value = '';
    });
    const importBackupBtn = this.makeBtn('Importar respaldo', 'Restaurar progreso desde un archivo .json', () => {
      importInput.click();
    });
    backupRow.append(exportBackupBtn, importBackupBtn, importInput);

    const keysHint = document.createElement('div');
    keysHint.className = 'unlock-note';
    keysHint.textContent =
      'Doble clic zoom rápido · Alt+clic cuentagotas · N siguiente color · Z enmarcar · G guía · R cuadro completo · M audio · H ocultar';

    this.settingsPopover.append(setHeader, themeRow, musicRow, rmRow, hcRow, saveHint, backupRow, keysHint);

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

    const galleryBannerBtn = this.makeBtn('Menú', 'Volver al menú principal', () => {
      this.callbacks.onOpenHome();
    });
    const achBannerBtn = this.makeBtn('Logros', 'Ver estrellas y sellos', () => {
      this.callbacks.onOpenAchievements();
    });
    const timelapseBtn = this.makeBtn('Timelapse', 'Reproducir el proceso completo', () => {
      this.callbacks.onReplayTimelapse();
    });
    const hoursBtn = this.makeBtn('Luz del cuadro', 'Cambiar la iluminación de la pintura', () => {
      this.togglePopover(this.atmPopover, this.settingsPopover);
    });
    this.exportBtn = this.makeBtn('Guardar postal', 'Descargar PNG sin interfaz', () => {
      void this.handleExport();
    });
    this.exportBtn.classList.add('is-primary');
    const admireBtn = this.makeBtn('Admirar', 'Ocultar interfaz (H)', () => {
      this.state.toggleHudVisible();
    });
    const replayBtn = this.makeBtn('Reiniciar', 'Pintar de nuevo este lienzo', () => {
      this.callbacks.onResetArtwork();
    });
    this.completionBanner.append(
      this.completionText,
      this.completionStats,
      galleryBannerBtn,
      achBannerBtn,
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
    // 6. Píldora inferior ultra-discreta
    // -----------------------------------------------------------------------
    const bottomBar = document.createElement('div');
    bottomBar.className = 'hud-bottom hud-chrome';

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
    bottomBar.append(metaPill);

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

  private rebuildZonesGrid(): void {
    const { cols, rows } = this.state.getZoneGridDims();
    const key = `${cols}x${rows}`;
    if (key === this.currentZoneGridKey) return;
    this.currentZoneGridKey = key;

    this.refZonesGrid.innerHTML = '';
    this.refZonesGrid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    this.refZonesGrid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    this.refZonesBtn.title = `Mostrar bloques sugeridos (${cols}×${rows})`;
    this.zoneButtons = [];

    const totalCells = cols * rows;
    for (let i = 0; i < totalCells; i++) {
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
    this.artworkSelect.value = state.artwork.id;
    this.reducedMotionCheckbox.checked = state.reducedMotion;
    this.highContrastCheckbox.checked = state.highContrastNumbers;
    this.refImg.src = state.artwork.artImage.src;
    const summary = this.catalog.find((item) => item.id === state.artwork.id);
    this.refCaptionEl.textContent = summary?.description ?? '';
    this.lastVisibleKey = '';

    this.rebuildZonesGrid();
    this.rebuildPalette();
    this.bindStateEvents();
    this.syncAll();
  }

  updateUnlocks(unlocks: UnlockData): void {
    this.unlocks = unlocks;
    this.syncPickersAndStats();
    this.syncAtmosphereUI();
  }

  syncPreferences(prefs: UserPreferences): void {
    this.themeCheckbox.checked = prefs.uiTheme === 'dark';
    this.ambientMusicCheckbox.checked = prefs.ambientMusic;
    this.reducedMotionCheckbox.checked = this.state.reducedMotion;
    this.highContrastCheckbox.checked = prefs.highContrastNumbers;
    this.syncMuteButton(prefs.muted);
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
    this.refCard.hidden = this.refHiddenByUser;
    this.refRestoreChip.hidden = !this.refHiddenByUser;
  }

  private syncZonesGrid(): void {
    const zones = this.state.getZoneProgressList();
    const activeZoneIdx = this.state.focusRect?.zoneIndex;
    const compactText = zones.length >= 16;
    for (let i = 0; i < this.zoneButtons.length; i++) {
      const btn = this.zoneButtons[i];
      const z = zones[i];
      if (!btn || !z) continue;
      const pct = Math.round(z.ratio * 100);
      btn.textContent = pct >= 100 ? '✓' : compactText ? `${pct}` : `${pct}%`;
      btn.classList.toggle('is-compact', compactText);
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
    }, 2600);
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
      this.state.events.on('techniqueChanged', () => this.syncPickersAndStats()),
      this.state.events.on('atmosphereChanged', () => this.syncAtmosphereUI()),
      this.state.events.on('toolModeChanged', () => this.syncToolMode()),
      this.state.events.on('regionPainted', () => {
        this.syncProgress();
        if (this.zonesGridOpen) this.syncZonesGrid();
        this.lastVisibleKey = '';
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
    this.syncPickersAndStats();
    this.syncAtmosphereUI();
    this.syncToolMode();
    this.syncRefVisibility();
    this.syncZoneChip(this.state.focusRect);
    this.syncZonesGrid();
    this.syncProgress();
    this.syncCompletionStats();
    this.railFilterCountEl.textContent = String(this.state.artwork.palette.length);
  }

  private syncPickersAndStats(): void {
    const artId = this.state.artwork.id;
    const diff = getDifficulty(this.state.artwork.difficulty);
    const tech = getTechnique(this.state.technique);

    this.kickerEl.textContent = `${diff.shortName} ${diff.name} · ${this.state.artwork.palette.length} tonos · ${this.state.totalCount.toLocaleString('es-ES')} div.`;
    this.completionText.textContent = `Completada · ${this.state.artwork.title}`;

    // Total de estrellas para el botón Logros.
    let earnedStars = 0;
    for (const item of this.catalog) {
      earnedStars += this.unlocks.completedDifficulties[item.id]?.length ?? 0;
    }
    this.achievementsCountEl.textContent = `★ ${earnedStars}/${this.catalog.length * DIFFICULTIES.length}`;

    // Selector de dificultad con estrellas en niveles superados.
    const starsSet = new Set(this.unlocks.completedDifficulties[artId] ?? []);
    this.difficultySelect.innerHTML = '';
    for (const d of DIFFICULTIES) {
      const opt = document.createElement('option');
      opt.value = String(d.level);
      opt.textContent = `${starsSet.has(d.level) ? '★ ' : ''}${d.shortName} · ${d.name}`;
      if (d.level === this.state.artwork.difficulty) opt.selected = true;
      this.difficultySelect.append(opt);
    }

    // Selector de técnicas con ✓ y 🔒 para las 2 secretas.
    const techSet = new Set(this.unlocks.completedTechniques[artId] ?? []);
    const baseCount = getBaseTechniquesCompletedCount(artId, this.unlocks);
    this.techniqueSelect.innerHTML = '';
    for (const t of TECHNIQUES) {
      const unlocked = isTechniqueUnlocked(artId, t.id, this.unlocks);
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.disabled = !unlocked;
      opt.textContent = !unlocked
        ? `🔒 ${t.shortName} (${baseCount}/${BASE_TECHNIQUES.length})`
        : `${techSet.has(t.id) ? '✓ ' : ''}${t.shortName}`;
      if (t.id === this.state.technique) opt.selected = true;
      this.techniqueSelect.append(opt);
    }

    this.completionStats.textContent = `${diff.shortName} ${diff.name} · ${tech.shortName}`;
  }

  private syncZoneChip(rect: FocusRect | null): void {
    if (!rect) {
      this.zoneChip.hidden = true;
      return;
    }
    this.zoneChip.hidden = false;
    this.zoneChip.textContent = `${rect.label ?? 'Zona'} ×`;
  }

  private syncAtmosphereUI(): void {
    const atmId = this.state.atmosphere;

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

  private syncCompletionStats(): void {
    const diff = getDifficulty(this.state.artwork.difficulty);
    const tech = getTechnique(this.state.technique);
    this.completionStats.textContent = `${diff.shortName} ${diff.name} · ${tech.shortName}`;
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
    const pct = total > 0 ? Math.round((painted / total) * 100) : 0;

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
