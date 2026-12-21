import { ARTWORK_CATEGORIES, type ArtworkFilterId } from '../artworks/catalog';
import { DIORAMA_CATALOG, type DioramaSummary } from '../diorama/catalog';
import type { PaintState } from '../core/state';
import type { StorageService } from '../core/storage';
import type {
  ArtworkCategoryGroup,
  ArtworkSummary,
  DifficultyLevel,
  PaintingTechnique,
  UiTheme,
  UnlockData,
  UserPreferences,
} from '../core/types';
import { DIFFICULTIES, getDifficulty } from '../materials/difficulties';
import {
  BASE_TECHNIQUES,
  TECHNIQUES,
  getBaseTechniquesCompletedCount,
  getTechnique,
  hasUnlockedBonusTechniques,
  isTechniqueUnlocked,
} from '../materials/techniques';
import { ICONS } from './icons';

export type HomeTab = 'home' | 'collection' | 'diorama' | 'achievements';

export interface HomeScreenCallbacks {
  readonly onStartSession: (
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ) => void;
  readonly onStartDiorama: (dioramaId: string) => void;
  readonly onResumeActiveCanvas: () => void;
  readonly onToggleTheme: () => UiTheme;
  readonly onToggleMute: () => boolean;
  readonly onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  readonly onExportBackup: () => void;
  readonly onImportBackup: (file: File) => void;
}

export interface HomeOpenContext {
  readonly activeState: PaintState | null;
  readonly activeMode?: '2d' | '3d' | 'none';
  readonly unlocks: UnlockData;
  readonly prefs: UserPreferences;
  readonly tab?: HomeTab;
}

const THEME_DESCRIPTIONS: Record<ArtworkCategoryGroup, string> = {
  'paisajes-reales': 'Costa mediterránea, bosques de otoño y luz natural.',
  'paisajes-ficticios': 'Escenarios oníricos, arquitectura flotante y botánica luminosa.',
  arquitectura: 'Puentes históricos, relieves urbanos y reflejos al atardecer.',
};

/**
 * Pantalla inicial editorial de pantalla completa ("El Salón del Atelier").
 * Separa claramente la exploración (Inicio · Colección · Logros) de la
 * preparación de la partida (**Ficha de Obra** en 2 pasos: Dificultad + Técnica).
 */
export class HomeScreen {
  private readonly root: HTMLElement;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private readonly storage: StorageService;
  private readonly callbacks: HomeScreenCallbacks;

  private readonly screenEl: HTMLDivElement;
  private readonly navTabBtns = new Map<HomeTab, HTMLButtonElement>();
  private readonly resumeNavBtn: HTMLButtonElement;
  private readonly starsNavBtn: HTMLButtonElement;
  private readonly themeNavBtn: HTMLButtonElement;
  private readonly muteNavBtn: HTMLButtonElement;
  private readonly settingsNavBtn: HTMLButtonElement;

  private readonly settingsPopover: HTMLDivElement;
  private readonly themeCheckbox: HTMLInputElement;
  private readonly musicCheckbox: HTMLInputElement;
  private readonly rmCheckbox: HTMLInputElement;
  private readonly hcCheckbox: HTMLInputElement;

  private readonly contentEl: HTMLElement;
  private readonly sheetBackdrop: HTMLDivElement;

  private activeState: PaintState | null = null;
  private activeMode: '2d' | '3d' | 'none' = 'none';
  private unlocks: UnlockData | null = null;
  private prefs: UserPreferences | null = null;
  private activeTab: HomeTab = 'home';
  private selectedCategory: ArtworkFilterId = 'all';
  private openFlag = false;

  // Estado temporal de la Ficha de Obra abierta.
  private sheetArtwork: ArtworkSummary | null = null;
  private sheetDifficulty: DifficultyLevel = 2;
  private sheetTechnique: PaintingTechnique = 'watercolor';

  constructor(
    root: HTMLElement,
    catalog: ReadonlyArray<ArtworkSummary>,
    storage: StorageService,
    callbacks: HomeScreenCallbacks,
  ) {
    this.root = root;
    this.catalog = catalog;
    this.storage = storage;
    this.callbacks = callbacks;

    this.screenEl = document.createElement('div');
    this.screenEl.className = 'home-screen';
    this.screenEl.hidden = true;

    // -----------------------------------------------------------------------
    // Barra superior editorial (Opción 1)
    // -----------------------------------------------------------------------
    const nav = document.createElement('header');
    nav.className = 'home-nav';

    const brand = document.createElement('button');
    brand.type = 'button';
    brand.className = 'home-brand';
    brand.innerHTML =
      '<span class="home-brand-title">Paint Boost</span><span class="home-brand-sub">Atelier de Pintura</span>';
    brand.addEventListener('click', () => this.switchTab('home'));

    const navTabs = document.createElement('nav');
    navTabs.className = 'home-nav-tabs';
    navTabs.setAttribute('role', 'tablist');
    navTabs.setAttribute('aria-label', 'Navegación principal');
    const tabDefs: ReadonlyArray<{ readonly id: HomeTab; readonly label: string }> = [
      { id: 'home', label: 'Inicio' },
      { id: 'collection', label: 'Colección' },
      { id: 'diorama', label: 'Maquetas 3D' },
      { id: 'achievements', label: 'Logros' },
    ];
    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'home-nav-tab';
      btn.setAttribute('role', 'tab');
      btn.textContent = def.label;
      btn.addEventListener('click', () => this.switchTab(def.id));
      navTabs.append(btn);
      this.navTabBtns.set(def.id, btn);
    }

    const navActions = document.createElement('div');
    navActions.className = 'home-nav-actions';

    this.resumeNavBtn = document.createElement('button');
    this.resumeNavBtn.type = 'button';
    this.resumeNavBtn.className = 'home-resume-btn';
    this.resumeNavBtn.innerHTML = `<span>Volver al lienzo</span>${ICONS.arrowRight}`;
    this.resumeNavBtn.hidden = true;
    this.resumeNavBtn.addEventListener('click', () => {
      this.closePopovers();
      this.closeSheet();
      this.callbacks.onResumeActiveCanvas();
    });

    this.starsNavBtn = document.createElement('button');
    this.starsNavBtn.type = 'button';
    this.starsNavBtn.className = 'home-stars-pill';
    this.starsNavBtn.title = 'Ver medallero de Logros';
    this.starsNavBtn.addEventListener('click', () => this.switchTab('achievements'));

    this.themeNavBtn = document.createElement('button');
    this.themeNavBtn.type = 'button';
    this.themeNavBtn.className = 'icon-btn';
    this.themeNavBtn.title = 'Cambiar tema claro / oscuro';
    this.themeNavBtn.setAttribute('aria-label', 'Cambiar tema claro u oscuro');
    this.themeNavBtn.innerHTML = ICONS.moon;
    this.themeNavBtn.addEventListener('click', () => {
      const next = this.callbacks.onToggleTheme();
      this.syncThemeIcon(next);
    });

    this.muteNavBtn = document.createElement('button');
    this.muteNavBtn.type = 'button';
    this.muteNavBtn.className = 'icon-btn';
    this.muteNavBtn.title = 'Audio';
    this.muteNavBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteIcon(muted);
    });

    this.settingsNavBtn = document.createElement('button');
    this.settingsNavBtn.type = 'button';
    this.settingsNavBtn.className = 'icon-btn';
    this.settingsNavBtn.title = 'Ajustes y accesibilidad';
    this.settingsNavBtn.setAttribute('aria-label', 'Ajustes');
    this.settingsNavBtn.innerHTML = ICONS.sliders;
    this.settingsNavBtn.addEventListener('click', () => {
      const willOpen = this.settingsPopover.hidden;
      this.closePopovers();
      this.settingsPopover.hidden = !willOpen;
    });

    navActions.append(
      this.resumeNavBtn,
      this.starsNavBtn,
      this.themeNavBtn,
      this.muteNavBtn,
      this.settingsNavBtn,
    );
    nav.append(brand, navTabs, navActions);

    // Popover Ajustes
    this.settingsPopover = document.createElement('div');
    this.settingsPopover.className = 'hud-card home-popover';
    this.settingsPopover.hidden = true;
    const setHeader = document.createElement('div');
    setHeader.className = 'popover-header';
    const setTitle = document.createElement('span');
    setTitle.textContent = 'Ajustes y accesibilidad';
    const setClose = document.createElement('button');
    setClose.type = 'button';
    setClose.className = 'ctrl-btn';
    setClose.textContent = '×';
    setClose.addEventListener('click', () => {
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
    this.musicCheckbox = document.createElement('input');
    this.musicCheckbox.type = 'checkbox';
    this.musicCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({ ambientMusic: this.musicCheckbox.checked });
    });
    musicRow.append(musicText, this.musicCheckbox);

    const rmRow = document.createElement('label');
    rmRow.className = 'setting-row';
    const rmText = document.createElement('span');
    rmText.textContent = 'Movimiento reducido';
    this.rmCheckbox = document.createElement('input');
    this.rmCheckbox.type = 'checkbox';
    this.rmCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({ reducedMotionOverride: this.rmCheckbox.checked });
    });
    rmRow.append(rmText, this.rmCheckbox);

    const hcRow = document.createElement('label');
    hcRow.className = 'setting-row';
    const hcText = document.createElement('span');
    hcText.textContent = 'Alto contraste en números';
    this.hcCheckbox = document.createElement('input');
    this.hcCheckbox.type = 'checkbox';
    this.hcCheckbox.addEventListener('change', () => {
      this.callbacks.onUpdatePreferences({ highContrastNumbers: this.hcCheckbox.checked });
    });
    hcRow.append(hcText, this.hcCheckbox);

    const autoSaveNote = document.createElement('div');
    autoSaveNote.className = 'unlock-note';
    autoSaveNote.textContent =
      'Guardado automático activo en este navegador. Cada combinación (obra, dificultad, técnica) conserva su avance.';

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
      const file = importInput.files?.[0];
      if (file) this.callbacks.onImportBackup(file);
      importInput.value = '';
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'ctrl-btn';
    importBtn.textContent = 'Importar respaldo';
    importBtn.addEventListener('click', () => importInput.click());
    backupRow.append(exportBtn, importBtn, importInput);

    this.settingsPopover.append(setHeader, themeRow, musicRow, rmRow, hcRow, autoSaveNote, backupRow);

    // Contenido desplazable principal
    this.contentEl = document.createElement('main');
    this.contentEl.className = 'home-content';
    this.contentEl.addEventListener('click', (event) => {
      if (event.target === this.contentEl) {
        this.closePopovers();
      }
    });

    // Ficha de Obra (modal de preparación de 2 pasos)
    this.sheetBackdrop = document.createElement('div');
    this.sheetBackdrop.className = 'artwork-sheet-backdrop';
    this.sheetBackdrop.hidden = true;
    this.sheetBackdrop.addEventListener('click', (event) => {
      if (event.target === this.sheetBackdrop) {
        this.closeSheet();
      }
    });

    this.screenEl.append(nav, this.settingsPopover, this.contentEl, this.sheetBackdrop);
    this.root.append(this.screenEl);
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(context: HomeOpenContext): void {
    this.activeState = context.activeState;
    this.activeMode = context.activeMode ?? (context.activeState ? '2d' : 'none');
    this.unlocks = context.unlocks;
    this.prefs = context.prefs;
    if (context.tab) this.activeTab = context.tab;
    this.openFlag = true;
    this.screenEl.hidden = false;
    this.closePopovers();
    this.closeSheet();
    this.renderNav();
    this.renderTabContent();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.closePopovers();
    this.closeSheet();
    this.screenEl.hidden = true;
  }

  handleEscape(): boolean {
    if (!this.openFlag) return false;
    if (!this.sheetBackdrop.hidden) {
      this.closeSheet();
      return true;
    }
    if (!this.settingsPopover.hidden) {
      this.closePopovers();
      return true;
    }
    if (this.activeMode !== 'none') {
      this.callbacks.onResumeActiveCanvas();
      return true;
    }
    return false;
  }

  syncState(
    unlocks: UnlockData,
    prefs: UserPreferences,
    activeState: PaintState | null,
    activeMode?: '2d' | '3d' | 'none',
  ): void {
    this.unlocks = unlocks;
    this.prefs = prefs;
    this.activeState = activeState;
    if (activeMode !== undefined) this.activeMode = activeMode;
    if (!this.openFlag) return;
    this.renderNav();
    this.renderTabContent();
    if (this.sheetArtwork && !this.sheetBackdrop.hidden) {
      this.renderArtworkSheet();
    }
  }

  private closePopovers(): void {
    this.settingsPopover.hidden = true;
  }

  private syncThemeIcon(theme: UiTheme): void {
    const isDark = theme === 'dark';
    this.themeNavBtn.innerHTML = isDark ? ICONS.sun : ICONS.moon;
    this.themeNavBtn.title = isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    this.themeNavBtn.setAttribute('aria-label', this.themeNavBtn.title);
    this.themeNavBtn.classList.toggle('is-active', isDark);
  }

  private switchTab(tab: HomeTab): void {
    this.activeTab = tab;
    this.closePopovers();
    this.renderNav();
    this.renderTabContent();
    this.screenEl.scrollTop = 0;
  }

  private syncMuteIcon(muted: boolean): void {
    this.muteNavBtn.innerHTML = muted ? ICONS.volumeOff : ICONS.volumeOn;
    this.muteNavBtn.title = muted ? 'Activar audio' : 'Silenciar audio';
    this.muteNavBtn.setAttribute('aria-label', this.muteNavBtn.title);
    this.muteNavBtn.classList.toggle('is-active', !muted);
  }

  private computeGlobalTotals(): {
    starsEarned: number;
    starsTotal: number;
    techEarned: number;
    techTotal: number;
    masteredArtworks: number;
  } {
    let starsEarned = 0;
    let techEarned = 0;
    let masteredArtworks = 0;
    for (const item of this.catalog) {
      starsEarned += this.unlocks?.completedDifficulties[item.id]?.length ?? 0;
      techEarned += this.unlocks?.completedTechniques[item.id]?.length ?? 0;
      if (this.unlocks && hasUnlockedBonusTechniques(item.id, this.unlocks)) {
        masteredArtworks++;
      }
    }
    return {
      starsEarned,
      starsTotal: this.catalog.length * DIFFICULTIES.length,
      techEarned,
      techTotal: this.catalog.length * TECHNIQUES.length,
      masteredArtworks,
    };
  }

  private renderNav(): void {
    for (const [id, btn] of this.navTabBtns) {
      const active = id === this.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    this.resumeNavBtn.hidden = this.activeMode === 'none';
    const resumeSpan = this.resumeNavBtn.querySelector('span');
    if (resumeSpan) {
      resumeSpan.textContent =
        this.activeMode === '3d' ? 'Volver a la maqueta 3D' : 'Volver al lienzo';
    }

    const totals = this.computeGlobalTotals();
    this.starsNavBtn.textContent = `★ ${totals.starsEarned}/${totals.starsTotal}`;

    if (this.prefs) {
      this.syncMuteIcon(this.prefs.muted);
      this.syncThemeIcon(this.prefs.uiTheme);
      this.themeCheckbox.checked = this.prefs.uiTheme === 'dark';
      this.musicCheckbox.checked = this.prefs.ambientMusic;
      this.rmCheckbox.checked = Boolean(
        this.prefs.reducedMotionOverride ??
          (typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
      );
      this.hcCheckbox.checked = this.prefs.highContrastNumbers;
    }
  }

  private renderTabContent(): void {
    this.contentEl.innerHTML = '';
    if (this.activeTab === 'home') {
      this.renderHomeTab();
    } else if (this.activeTab === 'collection') {
      this.renderCollectionTab();
    } else if (this.activeTab === 'diorama') {
      this.renderDioramaTab();
    } else {
      this.renderAchievementsTab();
    }
  }

  private resolveHeroSession(): {
    artwork: ArtworkSummary;
    difficulty: DifficultyLevel;
    technique: PaintingTechnique;
    pct: number;
    hasProgress: boolean;
    completed: boolean;
  } {
    if (this.activeState && !this.activeState.isCompleted && this.activeState.paintedCount > 0) {
      const art = this.catalog.find((c) => c.id === this.activeState!.artwork.id) ?? this.catalog[0]!;
      const pct = Math.min(
        99,
        Math.round((this.activeState.paintedCount / Math.max(1, this.activeState.totalCount)) * 100),
      );
      return {
        artwork: art,
        difficulty: this.activeState.artwork.difficulty,
        technique: this.activeState.technique,
        pct,
        hasProgress: true,
        completed: false,
      };
    }

    const latest = this.storage.findLatestInProgress();
    if (latest) {
      const art = this.catalog.find((c) => c.id === latest.artworkId) ?? this.catalog[0]!;
      const levelTotal = art.levels[latest.difficulty].regionCount;
      const pct = Math.min(99, Math.round((latest.strokes.length / Math.max(1, levelTotal)) * 100));
      const safeTech =
        this.unlocks && isTechniqueUnlocked(art.id, latest.technique, this.unlocks)
          ? latest.technique
          : 'watercolor';
      return {
        artwork: art,
        difficulty: latest.difficulty,
        technique: safeTech,
        pct,
        hasProgress: true,
        completed: false,
      };
    }

    const defaultArt =
      this.catalog.find((c) => c.id === this.prefs?.lastArtworkId) ?? this.catalog[0]!;
    const defaultDiff = this.prefs?.lastDifficulty ?? 2;
    const rawTech = this.prefs?.lastTechnique ?? 'watercolor';
    const safeTech =
      this.unlocks && isTechniqueUnlocked(defaultArt.id, rawTech, this.unlocks)
        ? rawTech
        : 'watercolor';
    const saved = this.storage.loadProgress(defaultArt.id, defaultDiff, safeTech);
    const hasProgress = Boolean(saved && saved.strokes.length > 0);
    const pct = saved
      ? saved.completed
        ? 100
        : Math.min(
            99,
            Math.round((saved.strokes.length / Math.max(1, defaultArt.levels[defaultDiff].regionCount)) * 100),
          )
      : 0;
    return {
      artwork: defaultArt,
      difficulty: defaultDiff,
      technique: safeTech,
      pct,
      hasProgress,
      completed: Boolean(saved?.completed),
    };
  }

  private renderHomeTab(): void {
    const heroData = this.resolveHeroSession();
    const diffDef = getDifficulty(heroData.difficulty);
    const techDef = getTechnique(heroData.technique);
    const levelMeta = heroData.artwork.levels[heroData.difficulty];

    // 1. Hero protagonista
    const hero = document.createElement('section');
    hero.className = 'home-hero';

    const frame = document.createElement('button');
    frame.type = 'button';
    frame.className = 'home-hero-frame';
    frame.title = `Abrir ${heroData.artwork.title}`;
    const heroImg = document.createElement('img');
    heroImg.className = 'home-hero-img';
    heroImg.src = `./artworks/${heroData.artwork.id}/art.jpg`;
    heroImg.alt = heroData.artwork.title;
    heroImg.draggable = false;
    frame.append(heroImg);
    frame.addEventListener('click', () => {
      this.openArtworkSheet(heroData.artwork, heroData.difficulty, heroData.technique);
    });

    const copy = document.createElement('div');
    copy.className = 'home-hero-copy';

    const kicker = document.createElement('span');
    kicker.className = 'home-kicker';
    kicker.textContent = heroData.hasProgress && !heroData.completed
      ? 'Continuar tu obra'
      : 'Escena destacada';

    const title = document.createElement('h1');
    title.className = 'home-hero-title';
    title.textContent = heroData.artwork.title;

    const meta = document.createElement('p');
    meta.className = 'home-hero-meta';
    meta.textContent = `${heroData.artwork.category} · ${diffDef.shortName} ${diffDef.name} · ${techDef.shortName}`;

    const heroDesc = document.createElement('p');
    heroDesc.className = 'home-hero-desc';
    heroDesc.textContent = heroData.artwork.description;

    const specs = document.createElement('p');
    specs.className = 'home-hero-specs';
    specs.textContent = `${levelMeta.colorCount} tonos · ${levelMeta.regionCount.toLocaleString('es-ES')} divisiones · Guardado automático`;

    copy.append(kicker, title, meta, heroDesc, specs);

    if (heroData.hasProgress) {
      const progWrap = document.createElement('div');
      progWrap.className = 'home-hero-progress';
      const track = document.createElement('div');
      track.className = 'gallery-progress';
      const fill = document.createElement('div');
      fill.className = 'gallery-progress-fill';
      fill.style.width = `${heroData.pct}%`;
      track.append(fill);
      const pctLabel = document.createElement('span');
      pctLabel.textContent = heroData.completed ? 'Completada ✓' : `${heroData.pct}% pintado`;
      progWrap.append(track, pctLabel);
      copy.append(progWrap);
    }

    const actions = document.createElement('div');
    actions.className = 'home-hero-actions';

    const primaryBtn = document.createElement('button');
    primaryBtn.type = 'button';
    primaryBtn.className = 'home-cta-primary';
    primaryBtn.innerHTML = `<span>${
      heroData.hasProgress && !heroData.completed
        ? `Continuar pintando`
        : heroData.completed
          ? 'Abrir obra completada'
          : 'Empezar a pintar'
    }</span>${ICONS.arrowRight}`;
    primaryBtn.addEventListener('click', () => {
      this.callbacks.onStartSession(heroData.artwork.id, heroData.difficulty, heroData.technique);
    });

    const secondaryBtn = document.createElement('button');
    secondaryBtn.type = 'button';
    secondaryBtn.className = 'home-cta-secondary';
    secondaryBtn.textContent = 'Elegir dificultad y técnica';
    secondaryBtn.addEventListener('click', () => {
      this.openArtworkSheet(heroData.artwork, heroData.difficulty, heroData.technique);
    });

    actions.append(primaryBtn, secondaryBtn);
    copy.append(actions);
    hero.append(frame, copy);
    this.contentEl.append(hero);

    // 2. Explorar por temática
    const themesSection = document.createElement('section');
    themesSection.className = 'home-section';
    const themesHead = this.makeSectionHeader(
      'Explorar por temática',
      'Ver colección completa',
      () => {
        this.selectedCategory = 'all';
        this.switchTab('collection');
      },
    );
    const themesGrid = document.createElement('div');
    themesGrid.className = 'home-themes-grid';

    for (const cat of ARTWORK_CATEGORIES) {
      if (cat.id === 'all') continue;
      const items = this.catalog.filter((it) => it.categoryGroup === cat.id);
      if (items.length === 0) continue;
      const cover = items[0]!;
      let earned = 0;
      for (const it of items) {
        earned += this.unlocks?.completedDifficulties[it.id]?.length ?? 0;
      }

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'home-theme-card';
      const img = document.createElement('img');
      img.className = 'home-theme-img';
      img.src = cover.thumbUrl;
      img.alt = cat.label;
      img.loading = 'lazy';
      img.draggable = false;

      const body = document.createElement('div');
      body.className = 'home-theme-body';
      const label = document.createElement('strong');
      label.textContent = cat.label;
      const desc = document.createElement('span');
      desc.className = 'home-theme-desc';
      desc.textContent = THEME_DESCRIPTIONS[cat.id];
      const foot = document.createElement('span');
      foot.className = 'home-theme-meta';
      foot.textContent = `${items.length} ${items.length === 1 ? 'obra' : 'obras'} · ★ ${earned}/${items.length * DIFFICULTIES.length}`;
      body.append(label, desc, foot);
      card.append(img, body);
      card.addEventListener('click', () => {
        this.selectedCategory = cat.id;
        this.switchTab('collection');
      });
      themesGrid.append(card);
    }

    themesSection.append(themesHead, themesGrid);
    this.contentEl.append(themesSection);

    // 2.5 Banda destacada: Modo Diorama Blanco (3D)
    const featuredDiorama = DIORAMA_CATALOG[0];
    if (featuredDiorama) {
      const dioBanner = this.makeDioramaBanner(featuredDiorama);
      this.contentEl.append(dioBanner);
    }

    // 3. Toda la colección (acceso directo a Ficha de Obra)
    const collSection = document.createElement('section');
    collSection.className = 'home-section';
    const collHead = this.makeSectionHeader(
      'Catálogo del Atelier',
      'Ir a Logros',
      () => this.switchTab('achievements'),
    );
    const grid = document.createElement('div');
    grid.className = 'collection-grid';
    for (const item of this.catalog) {
      grid.append(this.makeCollectionCard(item));
    }
    collSection.append(collHead, grid);
    this.contentEl.append(collSection);
  }

  private renderCollectionTab(): void {
    const header = document.createElement('section');
    header.className = 'collection-header';
    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = 'Colección';
    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent = 'Elige una pintura para abrir su ficha y seleccionar dificultad y técnica.';

    const tabs = document.createElement('div');
    tabs.className = 'gallery-tabs';
    tabs.setAttribute('role', 'tablist');
    for (const cat of ARTWORK_CATEGORIES) {
      const count =
        cat.id === 'all'
          ? this.catalog.length
          : this.catalog.filter((it) => it.categoryGroup === cat.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-tab';
      btn.classList.toggle('is-active', cat.id === this.selectedCategory);
      btn.setAttribute('aria-selected', cat.id === this.selectedCategory ? 'true' : 'false');
      btn.innerHTML = `<span>${cat.label}</span><span class="gallery-tab-count">${count}</span>`;
      btn.addEventListener('click', () => {
        this.selectedCategory = cat.id;
        this.renderTabContent();
      });
      tabs.append(btn);
    }

    header.append(title, subtitle, tabs);

    const items =
      this.selectedCategory === 'all'
        ? this.catalog
        : this.catalog.filter((it) => it.categoryGroup === this.selectedCategory);

    const grid = document.createElement('div');
    grid.className = 'collection-grid';
    for (const item of items) {
      grid.append(this.makeCollectionCard(item));
    }

    this.contentEl.append(header, grid);
  }

  private getDioramaStatus(item: DioramaSummary): {
    pct: number;
    hasProgress: boolean;
    completed: boolean;
    related2dDone: boolean;
  } {
    const saved = this.storage.loadDioramaProgress(item.id);
    const completedFlag = Boolean(
      saved?.completed || this.unlocks?.completedDioramaIds.includes(item.id),
    );
    const hasProgress = Boolean(saved && saved.placements.length > 0);
    const pct = completedFlag
      ? 100
      : hasProgress
        ? Math.min(99, Math.round((saved!.placements.length / Math.max(1, item.pieceCountEstimate)) * 100))
        : 0;
    const related2dDone = Boolean(
      this.unlocks?.completedArtworkIds.includes(item.relatedArtworkId),
    );
    return { pct, hasProgress, completed: completedFlag, related2dDone };
  }

  private makeDioramaBanner(item: DioramaSummary): HTMLElement {
    const st = this.getDioramaStatus(item);
    const banner = document.createElement('section');
    banner.className = 'home-diorama-banner';
    banner.innerHTML = `
      <div class="home-diorama-thumb-wrap">
        <img src="${item.thumbUrl}" alt="${item.title} 3D" loading="lazy" draggable="false" />
        <span class="home-diorama-badge">${ICONS.cube}<span>NUEVO · 3D</span></span>
      </div>
      <div class="home-diorama-copy">
        <span class="home-kicker">Fase 2 · Maquetas 3D</span>
        <h2>${item.title} — Construye la maqueta</h2>
        <p>${item.description}</p>
        <div class="home-diorama-meta">
          <span>${item.stageCount} etapas · ${item.pieceCountEstimate} piezas 3D · Modos Relajado y Artesano</span>
          ${st.related2dDone ? '<span class="diorama-2d-chip">★ Obra 2D completada</span>' : ''}
        </div>
      </div>
      <div class="home-diorama-cta-wrap">
        <button type="button" class="home-cta-primary" data-action="open-3d">
          <span>${st.completed ? 'Admirar maqueta 3D' : st.hasProgress ? `Continuar · ${st.pct}%` : 'Construir Maqueta 3D'}</span>
          ${ICONS.arrowRight}
        </button>
      </div>
    `;
    banner.querySelector('[data-action="open-3d"]')?.addEventListener('click', () => {
      this.callbacks.onStartDiorama(item.id);
    });
    return banner;
  }

  private renderDioramaTab(): void {
    const header = document.createElement('section');
    header.className = 'collection-header';
    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = 'Maquetas 3D';
    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent =
      'Arma maquetas arquitectónicas pieza por pieza en 3D: encajes magnéticos, modos Relajado y Artesano, vida ambiental y Horas del Sol.';
    header.append(title, subtitle);
    this.contentEl.append(header);

    const grid = document.createElement('div');
    grid.className = 'diorama-catalog-grid';

    for (const item of DIORAMA_CATALOG) {
      const st = this.getDioramaStatus(item);
      const card = document.createElement('article');
      card.className = 'diorama-showcase-card';

      const imgCol = document.createElement('button');
      imgCol.type = 'button';
      imgCol.className = 'diorama-showcase-media';
      imgCol.innerHTML = `
        <img src="${item.thumbUrl}" alt="${item.title} (3D)" draggable="false" />
        <span class="home-diorama-badge">${ICONS.cube}<span>Maqueta 3D</span></span>
      `;
      imgCol.addEventListener('click', () => this.callbacks.onStartDiorama(item.id));

      const body = document.createElement('div');
      body.className = 'diorama-showcase-body';
      body.innerHTML = `
        <span class="home-kicker">${item.category}</span>
        <h2>${item.title}</h2>
        <p class="home-hero-desc">${item.description}</p>
        <p class="home-hero-specs">${item.stageCount} etapas narrativas · ${item.pieceCountEstimate} piezas compuestas con miniaturas 3D · Rotación manual (Artesano) o automática (Relajado) · Timelapse constructivo y postal PNG.</p>
      `;

      const badges = document.createElement('div');
      badges.className = 'diorama-showcase-badges';
      badges.innerHTML = `
        <span class="diorama-status-pill">${st.completed ? '✓ Maqueta completada' : st.hasProgress ? `${st.pct}% construida` : 'Disponible desde el inicio'}</span>
        ${st.related2dDone ? '<span class="diorama-2d-chip">★ Versión 2D completada</span>' : ''}
      `;
      body.append(badges);

      if (st.hasProgress || st.completed) {
        const track = document.createElement('div');
        track.className = 'gallery-progress';
        const fill = document.createElement('div');
        fill.className = 'gallery-progress-fill';
        fill.style.width = `${st.pct}%`;
        track.append(fill);
        body.append(track);
      }

      const actions = document.createElement('div');
      actions.className = 'home-hero-actions';

      const launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.className = 'home-cta-primary';
      launchBtn.innerHTML = `<span>${
        st.completed
          ? 'Admirar maqueta 3D'
          : st.hasProgress
            ? `Continuar maqueta · ${st.pct}%`
            : 'Construir maqueta 3D'
      }</span>${ICONS.arrowRight}`;
      launchBtn.addEventListener('click', () => this.callbacks.onStartDiorama(item.id));

      const related2d = this.catalog.find((c) => c.id === item.relatedArtworkId);
      actions.append(launchBtn);
      if (related2d) {
        const view2dBtn = document.createElement('button');
        view2dBtn.type = 'button';
        view2dBtn.className = 'home-cta-secondary';
        view2dBtn.textContent = 'Ver cuadro 2D';
        view2dBtn.addEventListener('click', () => {
          this.openArtworkSheet(related2d, this.prefs?.lastDifficulty ?? 2, 'watercolor');
        });
        actions.append(view2dBtn);
      }

      body.append(actions);
      card.append(imgCol, body);
      grid.append(card);
    }

    this.contentEl.append(grid);
  }

  private makeSectionHeader(titleText: string, linkText: string, onLink: () => void): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'home-section-head';
    const h = document.createElement('h2');
    h.textContent = titleText;
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'home-section-link';
    link.innerHTML = `<span>${linkText}</span>${ICONS.arrowRight}`;
    link.addEventListener('click', onLink);
    row.append(h, link);
    return row;
  }

  private makeCollectionCard(item: ArtworkSummary): HTMLButtonElement {
    const starsSet = new Set(this.unlocks?.completedDifficulties[item.id] ?? []);
    const baseDone = this.unlocks ? getBaseTechniquesCompletedCount(item.id, this.unlocks) : 0;
    const bonusUnlocked = this.unlocks ? hasUnlockedBonusTechniques(item.id, this.unlocks) : false;
    const bestProgress = this.storage.findBestProgressForArtwork(item.id);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'collection-card';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'collection-thumb-wrap';
    const img = document.createElement('img');
    img.className = 'collection-thumb';
    img.src = item.thumbUrl;
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.draggable = false;

    const badge = document.createElement('span');
    badge.className = 'gallery-badge';
    if (bestProgress && !bestProgress.completed) {
      const total = item.levels[bestProgress.difficulty].regionCount;
      const pct = Math.min(99, Math.round((bestProgress.strokes.length / Math.max(1, total)) * 100));
      badge.classList.add('is-progress');
      badge.textContent = `En curso · ${pct}%`;
    } else if (starsSet.size > 0) {
      badge.classList.add('is-done');
      badge.textContent = `★ ${starsSet.size}/5`;
    } else {
      badge.textContent = 'Nueva';
    }
    thumbWrap.append(img, badge);

    const body = document.createElement('div');
    body.className = 'collection-card-body';

    const topRow = document.createElement('div');
    topRow.className = 'gallery-card-toprow';
    const cat = document.createElement('span');
    cat.className = 'gallery-card-cat';
    cat.textContent = item.category;
    const stars = document.createElement('span');
    stars.className = 'gallery-card-stars';
    stars.textContent = DIFFICULTIES.map((d) => (starsSet.has(d.level) ? '★' : '☆')).join('');
    topRow.append(cat, stars);

    const title = document.createElement('h3');
    title.className = 'collection-card-title';
    title.textContent = item.title;

    const foot = document.createElement('div');
    foot.className = 'collection-card-foot';
    const techNote = document.createElement('span');
    techNote.className = 'collection-card-meta';
    techNote.textContent = bonusUnlocked
      ? '✦ 2 técnicas secretas activas'
      : `${item.styleLabel} · ${baseDone}/${BASE_TECHNIQUES.length} base`;
    const cta = document.createElement('span');
    cta.className = 'gallery-card-cta';
    cta.textContent = 'Preparar →';
    foot.append(techNote, cta);

    body.append(topRow, title, foot);
    card.append(thumbWrap, body);
    card.addEventListener('click', () => {
      const defDiff = bestProgress?.difficulty ?? this.prefs?.lastDifficulty ?? 2;
      const rawTech = bestProgress?.technique ?? this.prefs?.lastTechnique ?? 'watercolor';
      const safeTech =
        this.unlocks && isTechniqueUnlocked(item.id, rawTech, this.unlocks)
          ? rawTech
          : 'watercolor';
      this.openArtworkSheet(item, defDiff, safeTech);
    });
    return card;
  }

  private renderAchievementsTab(): void {
    const header = document.createElement('section');
    header.className = 'collection-header';
    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = 'Logros del Atelier';
    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent =
      'Completa dificultades para encender las 5 estrellas y termina las 4 técnicas base de una escena para desbloquear Pastel Negro y Puntillismo.';
    header.append(title, subtitle);
    this.contentEl.append(header);

    const pane = document.createElement('div');
    pane.className = 'achievements-pane is-fullpage';
    if (!this.unlocks) {
      this.contentEl.append(pane);
      return;
    }

    const totals = this.computeGlobalTotals();
    const completedDioramasCount = DIORAMA_CATALOG.filter((d) =>
      this.unlocks?.completedDioramaIds.includes(d.id),
    ).length;
    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'ach-summary-grid';
    summaryGrid.append(
      this.makeSummaryCard('Estrellas de dificultad', `${totals.starsEarned} / ${totals.starsTotal} ★`),
      this.makeSummaryCard('Técnicas completadas', `${totals.techEarned} / ${totals.techTotal}`),
      this.makeSummaryCard(
        'Escenas con técnicas secretas',
        `${totals.masteredArtworks} / ${this.catalog.length}`,
      ),
      this.makeSummaryCard(
        'Maquetas 3D',
        `${completedDioramasCount} / ${DIORAMA_CATALOG.length}`,
      ),
    );
    pane.append(summaryGrid);

    // Sección de maquetas 3D en Logros
    const dioSec = document.createElement('section');
    dioSec.className = 'ach-section';
    const dioHeader = document.createElement('div');
    dioHeader.className = 'ach-section-header';
    dioHeader.innerHTML = `<h3>Maquetas 3D</h3><span>${completedDioramasCount} / ${DIORAMA_CATALOG.length} completadas</span>`;
    dioSec.append(dioHeader);
    for (const dio of DIORAMA_CATALOG) {
      const st = this.getDioramaStatus(dio);
      const row = document.createElement('div');
      row.className = 'ach-row';
      const info = document.createElement('button');
      info.type = 'button';
      info.className = 'ach-row-info ach-row-info-btn';
      info.innerHTML = `
        <img class="ach-thumb" src="${dio.thumbUrl}" alt="${dio.title} 3D" loading="lazy" />
        <div class="ach-row-titles">
          <strong>${dio.title} · 3D</strong>
          <span>${st.completed ? '✓ Maqueta completada' : st.hasProgress ? `${st.pct}% construida` : `${dio.stageCount} etapas · ${dio.pieceCountEstimate} piezas`}</span>
        </div>
      `;
      info.addEventListener('click', () => this.callbacks.onStartDiorama(dio.id));
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = `ach-tech-chip ${st.completed ? 'is-earned' : ''}`;
      actionBtn.innerHTML = st.completed ? '✓ Completada' : `${ICONS.cube} Construir 3D`;
      actionBtn.addEventListener('click', () => this.callbacks.onStartDiorama(dio.id));
      row.append(info, actionBtn);
      dioSec.append(row);
    }
    pane.append(dioSec);

    for (const cat of ARTWORK_CATEGORIES) {
      if (cat.id === 'all') continue;
      const items = this.catalog.filter((it) => it.categoryGroup === cat.id);
      if (items.length === 0) continue;

      const section = document.createElement('section');
      section.className = 'ach-section';

      let groupStars = 0;
      for (const it of items) {
        groupStars += this.unlocks.completedDifficulties[it.id]?.length ?? 0;
      }
      const secHeader = document.createElement('div');
      secHeader.className = 'ach-section-header';
      const secTitle = document.createElement('h3');
      secTitle.textContent = cat.label;
      const secCount = document.createElement('span');
      secCount.textContent = `★ ${groupStars} / ${items.length * DIFFICULTIES.length}`;
      secHeader.append(secTitle, secCount);
      section.append(secHeader);

      for (const item of items) {
        const starsSet = new Set(this.unlocks.completedDifficulties[item.id] ?? []);
        const techSet = new Set(this.unlocks.completedTechniques[item.id] ?? []);
        const baseCount = getBaseTechniquesCompletedCount(item.id, this.unlocks);
        const bonusUnlocked = hasUnlockedBonusTechniques(item.id, this.unlocks);

        const row = document.createElement('div');
        row.className = 'ach-row';

        const info = document.createElement('button');
        info.type = 'button';
        info.className = 'ach-row-info ach-row-info-btn';
        const thumb = document.createElement('img');
        thumb.className = 'ach-thumb';
        thumb.src = item.thumbUrl;
        thumb.alt = item.title;
        thumb.loading = 'lazy';
        const titles = document.createElement('div');
        titles.className = 'ach-row-titles';
        const nameEl = document.createElement('strong');
        nameEl.textContent = item.title;
        const subEl = document.createElement('span');
        subEl.textContent = bonusUnlocked
          ? '✦ Técnicas secretas desbloqueadas'
          : `${baseCount}/${BASE_TECHNIQUES.length} técnicas base para desbloquear +2`;
        titles.append(nameEl, subEl);
        info.append(thumb, titles);
        info.addEventListener('click', () => {
          this.openArtworkSheet(item, this.prefs?.lastDifficulty ?? 2, 'watercolor');
        });

        const starsWrap = document.createElement('div');
        starsWrap.className = 'ach-stars-group';
        for (const diff of DIFFICULTIES) {
          const done = starsSet.has(diff.level);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ach-star-btn';
          if (done) btn.classList.add('is-earned');
          btn.title = `Jugar ${item.title} en ${diff.shortName} · ${diff.name}${done ? ' (superado)' : ''}`;
          btn.innerHTML = `<span class="ach-star-glyph">${done ? '★' : '☆'}</span><span>${diff.level}</span>`;
          btn.addEventListener('click', () => {
            const rawTech = this.activeState?.technique ?? this.prefs?.lastTechnique ?? 'watercolor';
            const safeTech = isTechniqueUnlocked(item.id, rawTech, this.unlocks!)
              ? rawTech
              : 'watercolor';
            this.callbacks.onStartSession(item.id, diff.level, safeTech);
          });
          starsWrap.append(btn);
        }

        const techsWrap = document.createElement('div');
        techsWrap.className = 'ach-techs-group';
        for (const tech of TECHNIQUES) {
          const unlocked = !tech.unlockable || bonusUnlocked;
          const done = techSet.has(tech.id);
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'ach-tech-chip';
          if (done) chip.classList.add('is-earned');
          if (!unlocked) {
            chip.classList.add('is-locked');
            chip.disabled = true;
          }
          chip.title = !unlocked
            ? `${tech.name} — Completa las 4 técnicas base (${baseCount}/4)`
            : `${tech.name}${done ? ' (completada)' : ' (jugar)'}`;
          chip.textContent = !unlocked
            ? `🔒 ${tech.shortName}`
            : `${done ? '✓ ' : ''}${tech.shortName}`;
          if (unlocked) {
            chip.addEventListener('click', () => {
              const targetDiff = this.activeState?.artwork.difficulty ?? this.prefs?.lastDifficulty ?? 2;
              this.callbacks.onStartSession(item.id, targetDiff, tech.id);
            });
          }
          techsWrap.append(chip);
        }

        row.append(info, starsWrap, techsWrap);
        section.append(row);
      }

      pane.append(section);
    }

    this.contentEl.append(pane);
  }

  private makeSummaryCard(label: string, value: string): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'ach-summary-card';
    const val = document.createElement('strong');
    val.textContent = value;
    const lbl = document.createElement('span');
    lbl.textContent = label;
    card.append(val, lbl);
    return card;
  }

  // -------------------------------------------------------------------------
  // Ficha de Obra (modal limpio de 2 pasos: Dificultad + Técnica)
  // -------------------------------------------------------------------------
  private openArtworkSheet(
    item: ArtworkSummary,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): void {
    this.closePopovers();
    this.sheetArtwork = item;
    this.sheetDifficulty = difficulty;
    this.sheetTechnique =
      this.unlocks && isTechniqueUnlocked(item.id, technique, this.unlocks)
        ? technique
        : 'watercolor';
    this.sheetBackdrop.hidden = false;
    this.renderArtworkSheet();
  }

  private closeSheet(): void {
    this.sheetBackdrop.hidden = true;
    this.sheetArtwork = null;
  }

  private renderArtworkSheet(): void {
    const item = this.sheetArtwork;
    if (!item) return;

    this.sheetBackdrop.innerHTML = '';
    const sheet = document.createElement('div');
    sheet.className = 'artwork-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'sheet-title');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn sheet-close-btn';
    closeBtn.title = 'Cerrar (Esc)';
    closeBtn.setAttribute('aria-label', 'Cerrar ficha de obra');
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', () => this.closeSheet());

    // Columna izquierda: vista previa
    const left = document.createElement('div');
    left.className = 'sheet-preview-col';
    const imgWrap = document.createElement('div');
    imgWrap.className = 'sheet-img-wrap';
    const img = document.createElement('img');
    img.src = `./artworks/${item.id}/art.jpg`;
    img.alt = item.title;
    img.draggable = false;
    imgWrap.append(img);

    const starsSet = new Set(this.unlocks?.completedDifficulties[item.id] ?? []);
    const techSet = new Set(this.unlocks?.completedTechniques[item.id] ?? []);
    const baseDone = this.unlocks ? getBaseTechniquesCompletedCount(item.id, this.unlocks) : 0;

    const catEl = document.createElement('span');
    catEl.className = 'home-kicker';
    catEl.textContent = item.category;

    const titleEl = document.createElement('h2');
    titleEl.id = 'sheet-title';
    titleEl.className = 'sheet-title';
    titleEl.textContent = item.title;

    const descEl = document.createElement('p');
    descEl.className = 'sheet-desc';
    descEl.textContent = item.description;

    const starsLine = document.createElement('div');
    starsLine.className = 'sheet-stars-line';
    starsLine.textContent = `${DIFFICULTIES.map((d) => (starsSet.has(d.level) ? '★' : '☆')).join('')}  ·  ${starsSet.size}/5 dificultades  ·  ${baseDone}/${BASE_TECHNIQUES.length} técnicas base`;

    const saved = this.getSheetSessionProgress(item);
    const statusBox = document.createElement('div');
    statusBox.className = 'sheet-status-box';
    const statusText = document.createElement('span');
    statusText.textContent = saved.completed
      ? 'Ya completaste esta combinación. Puedes reabrirla para admirarla o exportar una postal.'
      : saved.hasProgress
        ? `Tienes ${saved.pct}% guardado automáticamente en esta combinación.`
        : 'Lienzo nuevo listo para pintar. El progreso se guarda automáticamente.';
    const bar = document.createElement('div');
    bar.className = 'gallery-progress';
    const fill = document.createElement('div');
    fill.className = 'gallery-progress-fill';
    fill.style.width = `${saved.completed ? 100 : saved.pct}%`;
    bar.append(fill);
    statusBox.append(statusText, bar);

    left.append(imgWrap, catEl, titleEl, descEl, starsLine, statusBox);

    // Columna derecha: Paso 1 Dificultad + Paso 2 Técnica + CTA
    const right = document.createElement('div');
    right.className = 'sheet-config-col';

    const diffStep = document.createElement('div');
    diffStep.className = 'sheet-step';
    const diffHeading = document.createElement('h3');
    diffHeading.textContent = '1. Elige la dificultad';
    const diffGrid = document.createElement('div');
    diffGrid.className = 'sheet-diff-grid';

    for (const d of DIFFICULTIES) {
      const lm = item.levels[d.level];
      const earned = starsSet.has(d.level);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sheet-diff-card';
      btn.classList.toggle('is-selected', d.level === this.sheetDifficulty);
      btn.innerHTML = `
        <div class="sheet-diff-top">
          <strong>${d.shortName} · ${d.name}</strong>
          <span class="sheet-star ${earned ? 'is-earned' : ''}">${earned ? '★' : '☆'}</span>
        </div>
        <span>${lm.colorCount} tonos · ${lm.regionCount.toLocaleString('es-ES')} div.</span>
      `;
      btn.addEventListener('click', () => {
        this.sheetDifficulty = d.level;
        this.renderArtworkSheet();
      });
      diffGrid.append(btn);
    }
    diffStep.append(diffHeading, diffGrid);

    const techStep = document.createElement('div');
    techStep.className = 'sheet-step';
    const techHeading = document.createElement('h3');
    techHeading.textContent = '2. Elige el tipo de pintura';
    const techGrid = document.createElement('div');
    techGrid.className = 'sheet-tech-grid';

    for (const t of TECHNIQUES) {
      const unlocked = !this.unlocks || isTechniqueUnlocked(item.id, t.id, this.unlocks);
      const done = techSet.has(t.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sheet-tech-card';
      if (t.id === this.sheetTechnique) btn.classList.add('is-selected');
      if (!unlocked) {
        btn.classList.add('is-locked');
        btn.disabled = true;
      }
      btn.innerHTML = `
        <div class="sheet-tech-top">
          <span class="gallery-tech-dot" style="background:${t.accentHex}"></span>
          <strong>${t.shortName}</strong>
          <span class="sheet-tech-state">${
            !unlocked ? `🔒 ${baseDone}/4` : done ? '✓' : t.unlockable ? '✦' : ''
          }</span>
        </div>
        <span class="sheet-tech-desc">${
          !unlocked ? 'Completa las 4 técnicas base en esta obra.' : t.description
        }</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.sheetTechnique = t.id;
          this.renderArtworkSheet();
        });
      }
      techGrid.append(btn);
    }
    techStep.append(techHeading, techGrid);

    const ctaRow = document.createElement('div');
    ctaRow.className = 'sheet-cta-row';
    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'home-cta-primary sheet-launch-btn';
    const label = saved.completed
      ? 'Admirar obra completada'
      : saved.hasProgress
        ? `Continuar · ${saved.pct}%`
        : 'Pintar esta obra';
    launchBtn.innerHTML = `<span>${label}</span>${ICONS.arrowRight}`;
    launchBtn.addEventListener('click', () => {
      const diff = this.sheetDifficulty;
      const tech = this.sheetTechnique;
      this.closeSheet();
      this.callbacks.onStartSession(item.id, diff, tech);
    });
    ctaRow.append(launchBtn);

    const relatedDiorama = DIORAMA_CATALOG.find((d) => d.relatedArtworkId === item.id);
    if (relatedDiorama) {
      const dioBtn = document.createElement('button');
      dioBtn.type = 'button';
      dioBtn.className = 'home-cta-secondary sheet-diorama-btn';
      dioBtn.innerHTML = `${ICONS.cube}<span>Construir Maqueta 3D</span>`;
      dioBtn.addEventListener('click', () => {
        this.closeSheet();
        this.callbacks.onStartDiorama(relatedDiorama.id);
      });
      ctaRow.append(dioBtn);
    }

    right.append(diffStep, techStep, ctaRow);
    sheet.append(closeBtn, left, right);
    this.sheetBackdrop.append(sheet);
  }

  private getSheetSessionProgress(item: ArtworkSummary): {
    pct: number;
    hasProgress: boolean;
    completed: boolean;
  } {
    if (
      this.activeState &&
      this.activeState.artwork.id === item.id &&
      this.activeState.artwork.difficulty === this.sheetDifficulty &&
      this.activeState.technique === this.sheetTechnique
    ) {
      const pct = Math.min(
        100,
        Math.round((this.activeState.paintedCount / Math.max(1, this.activeState.totalCount)) * 100),
      );
      return {
        pct: this.activeState.isCompleted ? 100 : pct,
        hasProgress: this.activeState.paintedCount > 0,
        completed: this.activeState.isCompleted,
      };
    }

    const saved = this.storage.loadProgress(item.id, this.sheetDifficulty, this.sheetTechnique);
    if (!saved || saved.strokes.length === 0) {
      return { pct: 0, hasProgress: false, completed: false };
    }
    const total = item.levels[this.sheetDifficulty].regionCount;
    return {
      pct: saved.completed ? 100 : Math.min(99, Math.round((saved.strokes.length / Math.max(1, total)) * 100)),
      hasProgress: true,
      completed: saved.completed,
    };
  }
}
