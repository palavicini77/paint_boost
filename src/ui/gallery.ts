import { ARTWORK_CATEGORIES, type ArtworkFilterId } from '../artworks/catalog';
import type { PaintState } from '../core/state';
import type { StorageService } from '../core/storage';
import type { ArtworkSummary, AtmosphereId, GameMode, UnlockData } from '../core/types';
import { ATMOSPHERES } from '../materials/atmospheres';
import { ICONS } from './icons';

export interface GalleryCallbacks {
  readonly onSelectSession: (artworkId: string, mode: GameMode) => void;
  readonly onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  readonly onUnlockPreviewAtmospheres: () => void;
  readonly onClose?: () => void;
}

const MODE_OPTIONS: ReadonlyArray<{ readonly id: GameMode; readonly label: string; readonly title: string }> = [
  { id: 'atelier', label: 'Atelier', title: 'Zen clásico sin reloj' },
  { id: 'flujo', label: 'Flujo', title: 'Zen-arcade con Armonía y Gota de Resonancia' },
  { id: 'bruma', label: 'Bruma', title: 'Descubre el paisaje bajo la neblina marina' },
];

/**
 * Galería editorial modal para explorar la colección multi-temática,
 * filtrar por categoría, revisar el progreso guardado por modo y ajustar
 * la atmósfera ("Horas del Sol") antes o durante una sesión.
 */
export class GalleryOverlay {
  private readonly root: HTMLElement;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private readonly storage: StorageService;
  private readonly callbacks: GalleryCallbacks;

  private readonly backdrop: HTMLDivElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly categoryTabs = new Map<ArtworkFilterId, HTMLButtonElement>();
  private readonly modeButtons = new Map<GameMode, HTMLButtonElement>();
  private readonly atmButtons = new Map<AtmosphereId, HTMLButtonElement>();
  private readonly unlockBtn: HTMLButtonElement;
  private readonly gridEl: HTMLDivElement;

  private activeState: PaintState | null = null;
  private unlocks: UnlockData | null = null;
  private selectedCategory: ArtworkFilterId = 'all';
  private selectedMode: GameMode = 'atelier';
  private activeAtmosphere: AtmosphereId = 'noon';
  private openFlag = false;

  constructor(
    root: HTMLElement,
    catalog: ReadonlyArray<ArtworkSummary>,
    storage: StorageService,
    callbacks: GalleryCallbacks,
  ) {
    this.root = root;
    this.catalog = catalog;
    this.storage = storage;
    this.callbacks = callbacks;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'gallery-backdrop';
    this.backdrop.hidden = true;
    this.backdrop.addEventListener('click', (event) => {
      if (event.target === this.backdrop) {
        this.close();
      }
    });

    const modal = document.createElement('div');
    modal.className = 'gallery-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'gallery-title');

    // Cabecera editorial
    const header = document.createElement('div');
    header.className = 'gallery-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'gallery-title-wrap';
    const kicker = document.createElement('span');
    kicker.className = 'gallery-kicker';
    kicker.textContent = 'Colección Fase 1';
    const title = document.createElement('h2');
    title.id = 'gallery-title';
    title.className = 'gallery-title';
    title.textContent = 'Galería del Atelier';
    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'gallery-subtitle';
    titleWrap.append(kicker, title, this.subtitleEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn gallery-close-btn';
    closeBtn.title = 'Cerrar galería (Esc)';
    closeBtn.setAttribute('aria-label', 'Cerrar galería');
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleWrap, closeBtn);

    // Barra de controles integrados: categorías + modo + atmósfera
    const toolbar = document.createElement('div');
    toolbar.className = 'gallery-toolbar';

    const tabs = document.createElement('div');
    tabs.className = 'gallery-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Filtrar obras por temática');
    for (const cat of ARTWORK_CATEGORIES) {
      const count =
        cat.id === 'all'
          ? this.catalog.length
          : this.catalog.filter((item) => item.categoryGroup === cat.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-tab';
      btn.setAttribute('role', 'tab');
      btn.innerHTML = `<span>${cat.label}</span><span class="gallery-tab-count">${count}</span>`;
      btn.addEventListener('click', () => {
        this.selectedCategory = cat.id;
        this.renderTabs();
        this.renderCards();
      });
      tabs.append(btn);
      this.categoryTabs.set(cat.id, btn);
    }

    const sessionControls = document.createElement('div');
    sessionControls.className = 'gallery-session-controls';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'gallery-mode-switch';
    modeGroup.setAttribute('role', 'group');
    modeGroup.setAttribute('aria-label', 'Modo para abrir obra');
    for (const mode of MODE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-pill';
      btn.textContent = mode.label;
      btn.title = mode.title;
      btn.addEventListener('click', () => {
        this.selectedMode = mode.id;
        this.renderModeSwitch();
        this.renderCards();
      });
      modeGroup.append(btn);
      this.modeButtons.set(mode.id, btn);
    }

    const atmGroup = document.createElement('div');
    atmGroup.className = 'gallery-atm-strip';
    atmGroup.setAttribute('role', 'group');
    atmGroup.setAttribute('aria-label', 'Atmósfera Horas del Sol');
    for (const atm of ATMOSPHERES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-atm-btn';
      btn.title = atm.description;
      const dot = document.createElement('span');
      dot.className = 'gallery-atm-dot';
      dot.style.background =
        atm.id === 'night'
          ? 'linear-gradient(135deg, #16203a, #e5b85b)'
          : atm.id === 'sunset'
            ? 'linear-gradient(135deg, #d8734a, #f2b079)'
            : atm.id === 'dawn'
              ? 'linear-gradient(135deg, #c598b8, #f4dce7)'
              : 'linear-gradient(135deg, #1e6fa8, #6bb5cf)';
      const label = document.createElement('span');
      label.textContent = atm.shortName;
      btn.append(dot, label);
      btn.addEventListener('click', () => {
        this.callbacks.onSelectAtmosphere(atm.id);
      });
      atmGroup.append(btn);
      this.atmButtons.set(atm.id, btn);
    }

    this.unlockBtn = document.createElement('button');
    this.unlockBtn.type = 'button';
    this.unlockBtn.className = 'gallery-unlock-link';
    this.unlockBtn.textContent = 'Probar atmósferas';
    this.unlockBtn.addEventListener('click', () => {
      this.callbacks.onUnlockPreviewAtmospheres();
    });
    atmGroup.append(this.unlockBtn);

    sessionControls.append(modeGroup, atmGroup);
    toolbar.append(tabs, sessionControls);

    // Cuadrícula de obras
    this.gridEl = document.createElement('div');
    this.gridEl.className = 'gallery-grid';

    modal.append(header, toolbar, this.gridEl);
    this.backdrop.append(modal);
    this.root.append(this.backdrop);
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(activeState: PaintState, unlocks: UnlockData): void {
    this.activeState = activeState;
    this.unlocks = unlocks;
    this.selectedMode = activeState.gameMode;
    this.activeAtmosphere = activeState.atmosphere;
    this.openFlag = true;
    this.backdrop.hidden = false;

    this.renderHeader();
    this.renderTabs();
    this.renderModeSwitch();
    this.renderAtmospheres();
    this.renderCards();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.backdrop.hidden = true;
    this.callbacks.onClose?.();
  }

  syncUnlocks(unlocks: UnlockData, activeAtmosphere: AtmosphereId): void {
    this.unlocks = unlocks;
    this.activeAtmosphere = activeAtmosphere;
    if (!this.openFlag) return;
    this.renderHeader();
    this.renderAtmospheres();
    this.renderCards();
  }

  private renderHeader(): void {
    const completedCount = this.catalog.filter((item) =>
      this.unlocks?.completedArtworkIds.includes(item.id),
    ).length;
    this.subtitleEl.textContent = `${completedCount} de ${this.catalog.length} obras completadas · Elige una escena y el modo en el que deseas pintarla`;
  }

  private renderTabs(): void {
    for (const [id, btn] of this.categoryTabs) {
      const active = id === this.selectedCategory;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  private renderModeSwitch(): void {
    for (const [id, btn] of this.modeButtons) {
      const active = id === this.selectedMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  private renderAtmospheres(): void {
    const unlockedAll = Boolean(this.unlocks?.sunHoursUnlocked || this.unlocks?.previewUnlocked);
    this.unlockBtn.hidden = unlockedAll;

    for (const atm of ATMOSPHERES) {
      const btn = this.atmButtons.get(atm.id);
      if (!btn) continue;
      const isLocked = atm.id !== 'noon' && !unlockedAll;
      const isActive = atm.id === this.activeAtmosphere;
      btn.disabled = isLocked;
      btn.classList.toggle('is-active', isActive);
    }
  }

  private computeProgress(item: ArtworkSummary): { pct: number; completed: boolean; inProgress: boolean; isCurrent: boolean } {
    const isCurrent =
      this.activeState !== null &&
      this.activeState.artwork.id === item.id &&
      this.activeState.gameMode === this.selectedMode;

    const completedGlobally = Boolean(this.unlocks?.completedArtworkIds.includes(item.id));

    if (isCurrent && this.activeState) {
      const total = Math.max(1, this.activeState.totalCount);
      const ratio = this.activeState.paintedCount / total;
      const pct = Math.min(100, Math.round(ratio * 100));
      const completed = this.activeState.isCompleted || pct >= 100;
      return {
        pct: completed ? 100 : pct,
        completed: completed || completedGlobally,
        inProgress: this.activeState.paintedCount > 0 && !completed,
        isCurrent: true,
      };
    }

    const saved = this.storage.loadProgress(item.id, this.selectedMode);
    if (!saved || saved.strokes.length === 0) {
      return { pct: 0, completed: completedGlobally, inProgress: false, isCurrent: false };
    }

    const ratio = saved.strokes.length / Math.max(1, item.regionCount);
    const pct = saved.completed ? 100 : Math.min(99, Math.round(ratio * 100));
    return {
      pct,
      completed: saved.completed || completedGlobally,
      inProgress: !saved.completed && saved.strokes.length > 0,
      isCurrent: false,
    };
  }

  private renderCards(): void {
    this.gridEl.innerHTML = '';

    const items =
      this.selectedCategory === 'all'
        ? this.catalog
        : this.catalog.filter((item) => item.categoryGroup === this.selectedCategory);

    for (const item of items) {
      const stats = this.computeProgress(item);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      if (stats.isCurrent) card.classList.add('is-current');
      if (stats.completed) card.classList.add('is-completed');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'gallery-thumb-wrap';
      const img = document.createElement('img');
      img.className = 'gallery-thumb';
      img.src = item.thumbUrl;
      img.alt = item.title;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;

      const badge = document.createElement('span');
      badge.className = 'gallery-badge';
      if (stats.completed) {
        badge.classList.add('is-done');
        badge.textContent = 'Completada ✓';
      } else if (stats.inProgress) {
        badge.classList.add('is-progress');
        badge.textContent = `${stats.pct}%`;
      } else {
        badge.textContent = 'Nueva';
      }

      thumbWrap.append(img, badge);

      const body = document.createElement('div');
      body.className = 'gallery-card-body';

      const cat = document.createElement('span');
      cat.className = 'gallery-card-cat';
      cat.textContent = item.category;

      const title = document.createElement('h3');
      title.className = 'gallery-card-title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';
      meta.textContent = `${item.styleLabel} · ${item.colorCount} tonos · ${item.regionCount} regiones`;

      const footer = document.createElement('div');
      footer.className = 'gallery-card-footer';

      const track = document.createElement('div');
      track.className = 'gallery-progress';
      const fill = document.createElement('div');
      fill.className = 'gallery-progress-fill';
      fill.style.width = `${stats.completed ? 100 : stats.pct}%`;
      track.append(fill);

      const cta = document.createElement('span');
      cta.className = 'gallery-card-cta';
      if (stats.isCurrent) {
        cta.textContent = stats.completed ? 'Admirar' : 'Continuar';
      } else if (stats.inProgress) {
        cta.textContent = 'Continuar';
      } else if (stats.completed) {
        cta.textContent = 'Abrir';
      } else {
        cta.textContent = 'Pintar';
      }

      footer.append(track, cta);
      body.append(cat, title, meta, footer);
      card.append(thumbWrap, body);

      card.addEventListener('click', () => {
        const targetMode = this.selectedMode;
        this.close();
        this.callbacks.onSelectSession(item.id, targetMode);
      });

      this.gridEl.append(card);
    }
  }
}
