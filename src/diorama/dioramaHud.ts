import type {
  AssemblyDifficultyMode,
  AtmosphereId,
  UiTheme,
  UnlockData,
  UserPreferences,
} from '../core/types';
import { ATMOSPHERES, getAtmosphere } from '../materials/atmospheres';
import { ICONS } from '../ui/icons';
import type { DioramaAssemblyState } from './dioramaState';

export interface DioramaHudCallbacks {
  readonly onExitToMenu: () => void;
  readonly onSetMode: (mode: AssemblyDifficultyMode) => void;
  readonly onRotatePiece: () => void;
  readonly onTriggerCompass: () => void;
  readonly onReframe: () => void;
  readonly onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  readonly onUnlockPreviewAtmospheres: () => void;
  readonly onToggleMute: () => boolean;
  readonly onReplayTimelapse: () => void;
  readonly onSkipTimelapse: () => void;
  readonly onExportPostcard: () => Promise<void>;
  readonly onResetDiorama: () => void;
  readonly onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  readonly onToggleTheme: () => UiTheme;
  readonly onExportBackup: () => void;
  readonly onImportBackup: (file: File) => void;
  readonly onTrayDragStart: (groupKey: string, clientX: number, clientY: number, pointerId: number) => void;
}

/**
 * HUD editorial del taller de construcción "Maquetas 3D" estilo Pocket World 3D:
 * barra superior (etapa, Relajado/Artesano, Girar 90°, Brújula, Horas del Sol),
 * bandeja inferior con miniaturas 3D reales y soporte de clic o arrastrar.
 */
export class DioramaHud {
  private readonly root: HTMLElement;
  private readonly state: DioramaAssemblyState;
  private readonly thumbnails: ReadonlyMap<string, string>;
  private readonly callbacks: DioramaHudCallbacks;
  private unlocks: UnlockData;

  private readonly hudEl: HTMLDivElement;
  private readonly stagePill: HTMLElement;
  private readonly countLabel: HTMLElement;
  private readonly pctText: HTMLElement;
  private readonly ringProgress: SVGCircleElement;

  private readonly modeRelaxedBtn: HTMLButtonElement;
  private readonly modeArtisanBtn: HTMLButtonElement;
  private readonly rotateBtn: HTMLButtonElement;
  private readonly atmPopover: HTMLDivElement;
  private readonly atmGrid: HTMLDivElement;
  private readonly atmNote: HTMLDivElement;
  private readonly previewBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly settingsPopover: HTMLDivElement;
  private readonly themeCheckbox: HTMLInputElement;
  private readonly musicCheckbox: HTMLInputElement;
  private readonly rmCheckbox: HTMLInputElement;

  private readonly trayWrap: HTMLElement;
  private readonly trayTitle: HTMLElement;
  private readonly traySubtitle: HTMLElement;
  private readonly trayList: HTMLDivElement;
  private readonly trayRotateBadge: HTMLElement;

  private readonly hintRibbon: HTMLDivElement;
  private readonly hintDismissedKey = 'paint_boost:v2:diorama_hint_done';
  private hintDismissed = false;

  private readonly toastEl: HTMLDivElement;
  private toastTimer: number | null = null;
  private readonly timelapseBar: HTMLDivElement;
  private readonly timelapseFill: HTMLDivElement;
  private readonly completionCard: HTMLDivElement;

  private readonly unsubs: Array<() => void> = [];
  private readonly docClickHandler: () => void;

  constructor(
    container: HTMLElement,
    title: string,
    state: DioramaAssemblyState,
    thumbnails: ReadonlyMap<string, string>,
    unlocks: UnlockData,
    prefs: UserPreferences,
    callbacks: DioramaHudCallbacks,
  ) {
    this.root = container;
    this.state = state;
    this.thumbnails = thumbnails;
    this.unlocks = unlocks;
    this.callbacks = callbacks;

    try {
      this.hintDismissed = window.localStorage.getItem(this.hintDismissedKey) === '1';
    } catch {
      this.hintDismissed = false;
    }

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'diorama-hud';

    // -----------------------------------------------------------------------
    // Barra superior
    // -----------------------------------------------------------------------
    const topBar = document.createElement('div');
    topBar.className = 'hud-top diorama-hud-top';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'hud-card diorama-top-group hud-chrome';

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'ctrl-btn diorama-menu-btn';
    menuBtn.innerHTML = `${ICONS.home}<span>Menú</span>`;
    menuBtn.addEventListener('click', () => this.callbacks.onExitToMenu());

    const titleWrap = document.createElement('div');
    titleWrap.className = 'diorama-title-wrap';
    const titleEl = document.createElement('strong');
    titleEl.textContent = title;
    this.stagePill = document.createElement('span');
    titleWrap.append(titleEl, this.stagePill);

    const ringWrap = document.createElement('div');
    ringWrap.className = 'diorama-ring-wrap';
    const r = 13;
    const c = 2 * Math.PI * r;
    ringWrap.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="${r}" fill="none" stroke="rgba(128,136,150,0.22)" stroke-width="2.5"></circle>
        <circle class="diorama-ring-fg" cx="16" cy="16" r="${r}" fill="none" stroke="var(--aegean)" stroke-width="2.5" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}" transform="rotate(-90 16 16)"></circle>
      </svg>
    `;
    this.ringProgress = ringWrap.querySelector('.diorama-ring-fg') as SVGCircleElement;
    this.pctText = document.createElement('span');
    this.pctText.className = 'diorama-pct-label';
    ringWrap.append(this.pctText);

    this.countLabel = document.createElement('span');
    this.countLabel.className = 'diorama-piece-counter';

    leftGroup.append(menuBtn, titleWrap, ringWrap, this.countLabel);

    const rightGroup = document.createElement('div');
    rightGroup.className = 'hud-card diorama-top-group hud-chrome';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'diorama-tool-toggle';
    this.modeRelaxedBtn = document.createElement('button');
    this.modeRelaxedBtn.type = 'button';
    this.modeRelaxedBtn.className = 'ctrl-btn';
    this.modeRelaxedBtn.textContent = 'Relajado';
    this.modeRelaxedBtn.title = 'Muestra silueta guía y orienta las piezas automáticamente';
    this.modeRelaxedBtn.addEventListener('click', () => this.callbacks.onSetMode('relaxed'));

    this.modeArtisanBtn = document.createElement('button');
    this.modeArtisanBtn.type = 'button';
    this.modeArtisanBtn.className = 'ctrl-btn';
    this.modeArtisanBtn.textContent = 'Artesano';
    this.modeArtisanBtn.title = 'Sin silueta fija y con rotación manual de 90° (E)';
    this.modeArtisanBtn.addEventListener('click', () => this.callbacks.onSetMode('artisan'));
    modeGroup.append(this.modeRelaxedBtn, this.modeArtisanBtn);

    this.rotateBtn = document.createElement('button');
    this.rotateBtn.type = 'button';
    this.rotateBtn.className = 'ctrl-btn diorama-rotate-btn';
    this.rotateBtn.innerHTML = `${ICONS.rotateCw}<span>90°</span>`;
    this.rotateBtn.title = 'Girar pieza seleccionada 90° (E / Q)';
    this.rotateBtn.addEventListener('click', () => this.callbacks.onRotatePiece());

    const compassBtn = document.createElement('button');
    compassBtn.type = 'button';
    compassBtn.className = 'icon-btn';
    compassBtn.innerHTML = ICONS.compass;
    compassBtn.title = 'Brújula · mostrar y enfocar encaje (G)';
    compassBtn.setAttribute('aria-label', 'Brújula guía');
    compassBtn.addEventListener('click', () => this.callbacks.onTriggerCompass());

    const reframeBtn = document.createElement('button');
    reframeBtn.type = 'button';
    reframeBtn.className = 'icon-btn';
    reframeBtn.innerHTML = ICONS.reframe;
    reframeBtn.title = 'Reencuadrar maqueta (R)';
    reframeBtn.setAttribute('aria-label', 'Reencuadrar');
    reframeBtn.addEventListener('click', () => this.callbacks.onReframe());

    const atmBtn = document.createElement('button');
    atmBtn.type = 'button';
    atmBtn.className = 'icon-btn';
    atmBtn.innerHTML = ICONS.sun;
    atmBtn.title = 'Horas del Sol (Luz 3D)';
    atmBtn.setAttribute('aria-label', 'Horas del Sol');
    atmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = this.atmPopover.hidden;
      this.closePopovers();
      this.atmPopover.hidden = !willOpen;
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'icon-btn';
    this.muteBtn.title = 'Audio (M)';
    this.muteBtn.addEventListener('click', () => {
      this.syncMute(this.callbacks.onToggleMute());
    });

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'icon-btn';
    settingsBtn.innerHTML = ICONS.sliders;
    settingsBtn.title = 'Ajustes';
    settingsBtn.setAttribute('aria-label', 'Ajustes');
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = this.settingsPopover.hidden;
      this.closePopovers();
      this.settingsPopover.hidden = !willOpen;
    });

    rightGroup.append(modeGroup, this.rotateBtn, compassBtn, reframeBtn, atmBtn, this.muteBtn, settingsBtn);
    topBar.append(leftGroup, rightGroup);

    // -----------------------------------------------------------------------
    // Popover Horas del Sol
    // -----------------------------------------------------------------------
    this.atmPopover = document.createElement('div');
    this.atmPopover.className = 'hud-card diorama-popover';
    this.atmPopover.hidden = true;
    this.atmPopover.addEventListener('click', (e) => e.stopPropagation());
    const atmHead = document.createElement('div');
    atmHead.className = 'popover-header';
    atmHead.innerHTML = '<span>Horas del Sol · Luz 3D</span>';
    const atmClose = document.createElement('button');
    atmClose.type = 'button';
    atmClose.className = 'ctrl-btn';
    atmClose.textContent = '×';
    atmClose.addEventListener('click', () => {
      this.atmPopover.hidden = true;
    });
    atmHead.append(atmClose);

    this.atmGrid = document.createElement('div');
    this.atmGrid.className = 'diorama-atm-grid';
    this.atmNote = document.createElement('div');
    this.atmNote.className = 'unlock-note';
    this.previewBtn = document.createElement('button');
    this.previewBtn.type = 'button';
    this.previewBtn.className = 'ctrl-btn diorama-preview-btn';
    this.previewBtn.textContent = 'Probar todas las luces';
    this.previewBtn.addEventListener('click', () => this.callbacks.onUnlockPreviewAtmospheres());
    this.atmPopover.append(atmHead, this.atmGrid, this.atmNote, this.previewBtn);

    // -----------------------------------------------------------------------
    // Popover Ajustes
    // -----------------------------------------------------------------------
    this.settingsPopover = document.createElement('div');
    this.settingsPopover.className = 'hud-card diorama-popover';
    this.settingsPopover.hidden = true;
    this.settingsPopover.addEventListener('click', (e) => e.stopPropagation());
    const setHead = document.createElement('div');
    setHead.className = 'popover-header';
    setHead.innerHTML = '<span>Ajustes</span>';
    const setClose = document.createElement('button');
    setClose.type = 'button';
    setClose.className = 'ctrl-btn';
    setClose.textContent = '×';
    setClose.addEventListener('click', () => {
      this.settingsPopover.hidden = true;
    });
    setHead.append(setClose);

    const makeToggle = (label: string, onChange: (checked: boolean) => void) => {
      const row = document.createElement('label');
      row.className = 'setting-row';
      const txt = document.createElement('span');
      txt.textContent = label;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => onChange(input.checked));
      row.append(txt, input);
      return { row, input };
    };
    const tRow = makeToggle('Tema oscuro del Atelier', (c) =>
      this.callbacks.onUpdatePreferences({ uiTheme: c ? 'dark' : 'light' }),
    );
    this.themeCheckbox = tRow.input;
    const mRow = makeToggle('Música ambiente zen', (c) =>
      this.callbacks.onUpdatePreferences({ ambientMusic: c }),
    );
    this.musicCheckbox = mRow.input;
    const rRow = makeToggle('Movimiento reducido', (c) =>
      this.callbacks.onUpdatePreferences({ reducedMotionOverride: c }),
    );
    this.rmCheckbox = rRow.input;

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ctrl-btn diorama-reset-btn';
    resetBtn.innerHTML = `${ICONS.reset}<span>Reiniciar maqueta</span>`;
    resetBtn.addEventListener('click', () => {
      if (window.confirm('¿Vaciar el pedestal para volver a construir la maqueta desde el inicio?')) {
        this.settingsPopover.hidden = true;
        this.callbacks.onResetDiorama();
      }
    });

    const backupRow = document.createElement('div');
    backupRow.className = 'backup-actions';
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'ctrl-btn';
    exportBtn.textContent = 'Exportar respaldo';
    exportBtn.addEventListener('click', () => this.callbacks.onExportBackup());
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.json,application/json';
    importInput.hidden = true;
    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (f) this.callbacks.onImportBackup(f);
      importInput.value = '';
    });
    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'ctrl-btn';
    importBtn.textContent = 'Importar respaldo';
    importBtn.addEventListener('click', () => importInput.click());
    backupRow.append(exportBtn, importBtn, importInput);
    this.settingsPopover.append(setHead, tRow.row, mRow.row, rRow.row, resetBtn, backupRow);

    // -----------------------------------------------------------------------
    // Cinta discreta de ayuda inicial
    // -----------------------------------------------------------------------
    this.hintRibbon = document.createElement('div');
    this.hintRibbon.className = 'hud-card diorama-hint-ribbon hud-chrome';
    this.hintRibbon.textContent =
      'Elige o arrastra una pieza hacia su silueta · Arrastra el fondo para girar · Pulsa G para pista';
    this.hintRibbon.hidden = this.hintDismissed || this.state.placedCount >= 3 || this.state.isCompleted;

    // -----------------------------------------------------------------------
    // Bandeja inferior estilo Pocket World 3D (miniaturas 3D reales)
    // -----------------------------------------------------------------------
    this.trayWrap = document.createElement('section');
    this.trayWrap.className = 'hud-card diorama-tray hud-chrome';
    this.trayWrap.setAttribute('aria-label', 'Bandeja de piezas 3D');

    const trayHead = document.createElement('div');
    trayHead.className = 'diorama-tray-head';
    const trayMeta = document.createElement('div');
    trayMeta.className = 'diorama-tray-meta';
    this.trayTitle = document.createElement('strong');
    this.traySubtitle = document.createElement('span');
    trayMeta.append(this.trayTitle, this.traySubtitle);

    this.trayRotateBadge = document.createElement('span');
    this.trayRotateBadge.className = 'diorama-rot-badge';
    this.trayRotateBadge.hidden = true;
    trayHead.append(trayMeta, this.trayRotateBadge);

    this.trayList = document.createElement('div');
    this.trayList.className = 'diorama-tray-list';
    this.trayWrap.append(trayHead, this.trayList);

    // -----------------------------------------------------------------------
    // Toast, Timelapse y Tarjeta de cierre
    // -----------------------------------------------------------------------
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'diorama-toast';
    this.toastEl.hidden = true;

    this.timelapseBar = document.createElement('div');
    this.timelapseBar.className = 'hud-card diorama-timelapse-bar';
    this.timelapseBar.hidden = true;
    const tlLabel = document.createElement('span');
    tlLabel.textContent = 'Timelapse de construcción...';
    const tlTrack = document.createElement('div');
    tlTrack.className = 'gallery-progress';
    this.timelapseFill = document.createElement('div');
    this.timelapseFill.className = 'gallery-progress-fill';
    tlTrack.append(this.timelapseFill);
    const tlSkip = document.createElement('button');
    tlSkip.type = 'button';
    tlSkip.className = 'ctrl-btn';
    tlSkip.textContent = 'Omitir';
    tlSkip.addEventListener('click', () => this.callbacks.onSkipTimelapse());
    this.timelapseBar.append(tlLabel, tlTrack, tlSkip);

    this.completionCard = document.createElement('div');
    this.completionCard.className = 'hud-card diorama-completion-card';
    this.completionCard.hidden = true;
    this.completionCard.innerHTML = `
      <div class="diorama-comp-head">
        <strong>¡Maqueta completada!</strong>
        <span>Explora la isla en 360°, prueba las Horas del Sol o guarda una postal desde este ángulo.</span>
      </div>
      <div class="diorama-comp-actions">
        <button type="button" class="ctrl-btn" data-action="timelapse">Ver timelapse</button>
        <button type="button" class="home-cta-primary diorama-comp-primary" data-action="postcard">Guardar postal PNG</button>
        <button type="button" class="ctrl-btn" data-action="reset">Reconstruir</button>
      </div>
    `;
    this.completionCard
      .querySelector('[data-action="timelapse"]')
      ?.addEventListener('click', () => this.callbacks.onReplayTimelapse());
    this.completionCard
      .querySelector('[data-action="postcard"]')
      ?.addEventListener('click', () => void this.callbacks.onExportPostcard());
    this.completionCard
      .querySelector('[data-action="reset"]')
      ?.addEventListener('click', () => {
        if (window.confirm('¿Vaciar el pedestal para volver a construir la maqueta?')) {
          this.callbacks.onResetDiorama();
        }
      });

    this.hudEl.append(
      topBar,
      this.atmPopover,
      this.settingsPopover,
      this.hintRibbon,
      this.trayWrap,
      this.toastEl,
      this.timelapseBar,
      this.completionCard,
    );
    this.root.append(this.hudEl);

    this.docClickHandler = () => this.closePopovers();
    window.addEventListener('click', this.docClickHandler);

    this.unsubs.push(
      this.state.events.on('piecePlaced', ({ placedCount }) => {
        this.renderProgress();
        this.renderTray();
        if (placedCount >= 3 && !this.hintDismissed) {
          this.hintDismissed = true;
          this.hintRibbon.hidden = true;
          try {
            window.localStorage.setItem(this.hintDismissedKey, '1');
          } catch {
            // ignorar
          }
        }
      }),
      this.state.events.on('selectionChanged', () => {
        this.renderTray();
        this.renderRotationBadge();
      }),
      this.state.events.on('rotationChanged', () => this.renderRotationBadge()),
      this.state.events.on('modeChanged', () => {
        this.renderModeControls();
        this.renderTray();
        this.renderRotationBadge();
      }),
      this.state.events.on('stageChanged', () => {
        this.renderProgress();
        this.renderTray();
      }),
      this.state.events.on('atmosphereChanged', () => this.renderAtmospherePopover()),
      this.state.events.on('completed', () => {
        this.renderProgress();
        this.renderTray();
        this.syncCompletionVisible(true);
      }),
      this.state.events.on('reset', () => {
        this.renderProgress();
        this.renderModeControls();
        this.renderTray();
        this.renderRotationBadge();
        this.syncCompletionVisible(false);
      }),
    );

    this.syncPreferences(prefs);
    this.renderProgress();
    this.renderModeControls();
    this.renderTray();
    this.renderRotationBadge();
    this.renderAtmospherePopover();
    this.syncCompletionVisible(this.state.isCompleted);
  }

  private closePopovers(): void {
    this.atmPopover.hidden = true;
    this.settingsPopover.hidden = true;
  }

  syncMute(muted: boolean): void {
    this.muteBtn.innerHTML = muted ? ICONS.volumeOff : ICONS.volumeOn;
    this.muteBtn.title = muted ? 'Activar audio (M)' : 'Silenciar audio (M)';
    this.muteBtn.setAttribute('aria-label', this.muteBtn.title);
    this.muteBtn.classList.toggle('is-active', !muted);
  }

  syncPreferences(prefs: UserPreferences): void {
    this.syncMute(prefs.muted);
    this.themeCheckbox.checked = prefs.uiTheme === 'dark';
    this.musicCheckbox.checked = prefs.ambientMusic;
    this.rmCheckbox.checked = Boolean(
      prefs.reducedMotionOverride ??
        (typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    );
  }

  syncUnlocks(unlocks: UnlockData): void {
    this.unlocks = unlocks;
    this.renderAtmospherePopover();
  }

  setTimelapseActive(active: boolean, progress01 = 0): void {
    this.hudEl.classList.toggle('is-timelapse', active);
    this.timelapseBar.hidden = !active;
    this.timelapseFill.style.width = `${Math.round(progress01 * 100)}%`;
    if (active) {
      this.completionCard.hidden = true;
      this.trayWrap.hidden = true;
    } else {
      this.trayWrap.hidden = this.state.isCompleted;
      if (this.state.isCompleted) this.completionCard.hidden = false;
    }
  }

  private syncCompletionVisible(completed: boolean): void {
    this.completionCard.hidden = !completed;
    this.trayWrap.hidden = completed;
    if (completed) {
      this.hintRibbon.hidden = true;
    }
  }

  private renderProgress(): void {
    const ratio = this.state.totalCount > 0 ? this.state.placedCount / this.state.totalCount : 0;
    const pct = this.state.isCompleted ? 100 : Math.min(99, Math.round(ratio * 100));
    this.pctText.textContent = `${pct}%`;
    const c = 2 * Math.PI * 13;
    this.ringProgress.style.strokeDashoffset = `${(c * (1 - ratio)).toFixed(2)}`;
    this.countLabel.textContent = `${this.state.placedCount}/${this.state.totalCount}`;
    const meta = this.state.currentStageMeta;
    this.stagePill.textContent = this.state.isCompleted
      ? 'Maqueta completada'
      : `Etapa ${meta.id}/${this.state.diorama.stages.length} · ${meta.title}`;
  }

  private renderModeControls(): void {
    const isArtisan = this.state.difficultyMode === 'artisan';
    this.modeRelaxedBtn.classList.toggle('is-active', !isArtisan);
    this.modeArtisanBtn.classList.toggle('is-active', isArtisan);
    this.rotateBtn.hidden = !isArtisan;
  }

  private renderRotationBadge(): void {
    const isArtisan = this.state.difficultyMode === 'artisan';
    const sel = this.state.selectedGroupKey;
    if (!isArtisan || !sel) {
      this.trayRotateBadge.hidden = true;
      return;
    }
    const deg = this.state.manualRotationSteps * 90;
    this.trayRotateBadge.hidden = false;
    this.trayRotateBadge.textContent = `Rotación: ${deg}° (pulsa E)`;
  }

  private renderTray(): void {
    if (this.state.isCompleted) {
      this.trayWrap.hidden = true;
      return;
    }
    this.trayWrap.hidden = false;

    const meta = this.state.currentStageMeta;
    const prog = this.state.getStageProgress(meta.id);
    this.trayTitle.textContent = `Etapa ${meta.id} · ${meta.title} (${prog.done}/${prog.total})`;
    this.traySubtitle.textContent =
      this.state.difficultyMode === 'artisan'
        ? 'Modo Artesano: arrastra o elige pieza, gírala con E hasta encajar.'
        : meta.subtitle;

    this.trayList.innerHTML = '';
    const groups = this.state.getAvailableTrayGroups();
    for (const item of groups) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'diorama-tray-card';
      card.dataset.groupKey = item.groupKey;
      const isSelected = item.groupKey === this.state.selectedGroupKey;
      card.classList.toggle('is-selected', isSelected);

      const thumbUrl = this.thumbnails.get(item.groupKey) ?? '';
      card.innerHTML = `
        <div class="diorama-tray-thumb">
          ${thumbUrl ? `<img src="${thumbUrl}" alt="${item.name}" draggable="false" />` : `<span class="diorama-tray-fallback">${ICONS.cube}</span>`}
          ${item.remaining > 1 ? `<span class="diorama-tray-qty">×${item.remaining}</span>` : ''}
        </div>
        <span class="diorama-tray-name">${item.name}</span>
      `;

      // Clic selecciona; arrastrar hacia arriba inicia drag & drop directo al espacio 3D.
      let downX = 0;
      let downY = 0;
      let startedDrag = false;
      card.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        downX = event.clientX;
        downY = event.clientY;
        startedDrag = false;
        const onMove = (moveEvt: PointerEvent): void => {
          if (startedDrag) return;
          const dist = Math.hypot(moveEvt.clientX - downX, moveEvt.clientY - downY);
          const dy = downY - moveEvt.clientY;
          if (dist > 14 && dy > 6) {
            startedDrag = true;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            this.state.selectGroupKey(item.groupKey);
            this.callbacks.onTrayDragStart(item.groupKey, moveEvt.clientX, moveEvt.clientY, moveEvt.pointerId);
          }
        };
        const onUp = (): void => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (!startedDrag) {
            this.state.selectGroupKey(item.groupKey);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      this.trayList.append(card);
    }
  }

  private renderAtmospherePopover(): void {
    this.atmGrid.innerHTML = '';
    const unlocked = this.unlocks.sunHoursUnlocked || this.unlocks.previewUnlocked;
    const current = this.state.atmosphere;
    for (const atm of ATMOSPHERES) {
      const locked = atm.id !== 'noon' && !unlocked;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diorama-atm-btn';
      btn.classList.toggle('is-active', atm.id === current);
      if (locked) {
        btn.classList.add('is-locked');
        btn.disabled = true;
      }
      btn.innerHTML = `
        <span class="diorama-atm-dot" style="background:${atm.previewHex}"></span>
        <strong>${atm.shortName}${locked ? ' 🔒' : ''}</strong>
        <span>${atm.description}</span>
      `;
      if (!locked) {
        btn.addEventListener('click', () => this.callbacks.onSelectAtmosphere(atm.id));
      }
      this.atmGrid.append(btn);
    }
    const activeDef = getAtmosphere(current);
    this.atmNote.textContent = unlocked
      ? `Luz activa: ${activeDef.name}. Cambia únicamente la maqueta 3D y la postal.`
      : 'Completa una obra 2D o esta maqueta 3D para desbloquear Horas del Sol, o pruébalas ahora.';
    this.previewBtn.hidden = unlocked;
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.toastEl.classList.add('is-visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 2600);
  }

  dispose(): void {
    window.removeEventListener('click', this.docClickHandler);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    for (const unsub of this.unsubs) unsub();
    this.hudEl.remove();
  }
}
