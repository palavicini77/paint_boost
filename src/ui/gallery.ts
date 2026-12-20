import { ARTWORK_CATEGORIES, type ArtworkFilterId } from '../artworks/catalog';
import type { PaintState } from '../core/state';
import type { StorageService } from '../core/storage';
import type {
  ArtworkSummary,
  AtmosphereId,
  DifficultyLevel,
  PaintingTechnique,
  UnlockData,
} from '../core/types';
import { ATMOSPHERES } from '../materials/atmospheres';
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

export type GalleryTab = 'gallery' | 'achievements';

export interface GalleryCallbacks {
  readonly onSelectSession: (
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ) => void;
  readonly onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  readonly onUnlockPreviewAtmospheres: () => void;
  readonly onClose?: () => void;
}

/**
 * Modal editorial unificado con dos vistas:
 * - **Galería**: filtro por temática, selector de Dificultad (Nv. 1..5), Técnica (4+2) y Horas del Sol.
 * - **Logros**: medallero por temática con estrellas de dificultad (★/☆) y sellos de técnicas.
 */
export class GalleryOverlay {
  private readonly root: HTMLElement;
  private readonly catalog: ReadonlyArray<ArtworkSummary>;
  private readonly storage: StorageService;
  private readonly callbacks: GalleryCallbacks;

  private readonly backdrop: HTMLDivElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly mainTabBtns = new Map<GalleryTab, HTMLButtonElement>();
  private readonly galleryPane: HTMLDivElement;
  private readonly achievementsPane: HTMLDivElement;

  private readonly categoryTabs = new Map<ArtworkFilterId, HTMLButtonElement>();
  private readonly difficultyBtns = new Map<DifficultyLevel, HTMLButtonElement>();
  private readonly techniqueBtns = new Map<PaintingTechnique, HTMLButtonElement>();
  private readonly atmButtons = new Map<AtmosphereId, HTMLButtonElement>();
  private readonly unlockBtn: HTMLButtonElement;
  private readonly gridEl: HTMLDivElement;

  private activeState: PaintState | null = null;
  private unlocks: UnlockData | null = null;
  private activeTab: GalleryTab = 'gallery';
  private selectedCategory: ArtworkFilterId = 'all';
  private selectedDifficulty: DifficultyLevel = 2;
  private selectedTechnique: PaintingTechnique = 'watercolor';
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

    // Cabecera editorial + selector Galería / Logros
    const header = document.createElement('div');
    header.className = 'gallery-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'gallery-title-wrap';
    const kicker = document.createElement('span');
    kicker.className = 'gallery-kicker';
    kicker.textContent = 'Paint Boost · Colección Fase 1';
    const title = document.createElement('h2');
    title.id = 'gallery-title';
    title.className = 'gallery-title';
    title.textContent = 'Atelier y Logros';
    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'gallery-subtitle';
    titleWrap.append(kicker, title, this.subtitleEl);

    const headerActions = document.createElement('div');
    headerActions.className = 'gallery-header-actions';

    const mainSwitch = document.createElement('div');
    mainSwitch.className = 'gallery-main-switch';
    mainSwitch.setAttribute('role', 'tablist');
    const galTab = document.createElement('button');
    galTab.type = 'button';
    galTab.className = 'gallery-main-tab';
    galTab.setAttribute('role', 'tab');
    galTab.innerHTML = `${ICONS.gallery}<span>Galería</span>`;
    galTab.addEventListener('click', () => this.switchMainTab('gallery'));

    const achTab = document.createElement('button');
    achTab.type = 'button';
    achTab.className = 'gallery-main-tab';
    achTab.setAttribute('role', 'tab');
    achTab.innerHTML = `${ICONS.trophy}<span>Logros</span>`;
    achTab.addEventListener('click', () => this.switchMainTab('achievements'));

    mainSwitch.append(galTab, achTab);
    this.mainTabBtns.set('gallery', galTab);
    this.mainTabBtns.set('achievements', achTab);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn gallery-close-btn';
    closeBtn.title = 'Cerrar (Esc)';
    closeBtn.setAttribute('aria-label', 'Cerrar');
    closeBtn.innerHTML = ICONS.close;
    closeBtn.addEventListener('click', () => this.close());

    headerActions.append(mainSwitch, closeBtn);
    header.append(titleWrap, headerActions);

    // -------------------- Vista Galería --------------------
    this.galleryPane = document.createElement('div');
    this.galleryPane.className = 'gallery-pane';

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

    // Fila de dificultad (1..5) + atmósfera
    const diffRow = document.createElement('div');
    diffRow.className = 'gallery-session-controls';

    const diffGroup = document.createElement('div');
    diffGroup.className = 'gallery-pill-group';
    const diffLabel = document.createElement('span');
    diffLabel.className = 'gallery-group-label';
    diffLabel.textContent = 'Dificultad';
    diffGroup.append(diffLabel);

    for (const diff of DIFFICULTIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-choice-pill';
      btn.title = diff.description;
      btn.textContent = `${diff.shortName} · ${diff.name}`;
      btn.addEventListener('click', () => {
        this.selectedDifficulty = diff.level;
        this.renderDifficultyBtns();
        this.renderCards();
      });
      diffGroup.append(btn);
      this.difficultyBtns.set(diff.level, btn);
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

    diffRow.append(diffGroup, atmGroup);

    // Fila de técnicas (4 base + 2 desbloqueables)
    const techGroup = document.createElement('div');
    techGroup.className = 'gallery-pill-group';
    const techLabel = document.createElement('span');
    techLabel.className = 'gallery-group-label';
    techLabel.textContent = 'Técnica';
    techGroup.append(techLabel);

    for (const tech of TECHNIQUES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-choice-pill';
      if (tech.unlockable) btn.classList.add('is-bonus');
      btn.title = tech.unlockable
        ? `${tech.name} — Se desbloquea al completar las 4 técnicas base en una obra`
        : `${tech.name} — ${tech.description}`;
      const dot = document.createElement('span');
      dot.className = 'gallery-tech-dot';
      dot.style.backgroundColor = tech.accentHex;
      const label = document.createElement('span');
      label.textContent = tech.unlockable ? `${tech.shortName} ✦` : tech.shortName;
      btn.append(dot, label);
      btn.addEventListener('click', () => {
        this.selectedTechnique = tech.id;
        this.renderTechniqueBtns();
        this.renderCards();
      });
      techGroup.append(btn);
      this.techniqueBtns.set(tech.id, btn);
    }

    toolbar.append(tabs, diffRow, techGroup);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'gallery-grid';
    this.galleryPane.append(toolbar, this.gridEl);

    // -------------------- Vista Logros --------------------
    this.achievementsPane = document.createElement('div');
    this.achievementsPane.className = 'achievements-pane';
    this.achievementsPane.hidden = true;

    modal.append(header, this.galleryPane, this.achievementsPane);
    this.backdrop.append(modal);
    this.root.append(this.backdrop);
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(activeState: PaintState, unlocks: UnlockData, initialTab: GalleryTab = 'gallery'): void {
    this.activeState = activeState;
    this.unlocks = unlocks;
    this.selectedDifficulty = activeState.artwork.difficulty;
    this.selectedTechnique = activeState.technique;
    this.activeAtmosphere = activeState.atmosphere;
    this.activeTab = initialTab;
    this.openFlag = true;
    this.backdrop.hidden = false;

    this.renderAll();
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
    this.renderAll();
  }

  private switchMainTab(tab: GalleryTab): void {
    this.activeTab = tab;
    this.renderMainTabs();
    if (tab === 'achievements') {
      this.renderAchievements();
    } else {
      this.renderCards();
    }
  }

  private renderAll(): void {
    this.renderHeader();
    this.renderMainTabs();
    this.renderTabs();
    this.renderDifficultyBtns();
    this.renderTechniqueBtns();
    this.renderAtmospheres();
    this.renderCards();
    this.renderAchievements();
  }

  private renderMainTabs(): void {
    for (const [id, btn] of this.mainTabBtns) {
      const active = id === this.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    this.galleryPane.hidden = this.activeTab !== 'gallery';
    this.achievementsPane.hidden = this.activeTab !== 'achievements';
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

  private renderHeader(): void {
    const t = this.computeGlobalTotals();
    this.subtitleEl.textContent = `★ ${t.starsEarned}/${t.starsTotal} estrellas de dificultad · ${t.techEarned}/${t.techTotal} técnicas · Guardado automático`;
  }

  private renderTabs(): void {
    for (const [id, btn] of this.categoryTabs) {
      const active = id === this.selectedCategory;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  private renderDifficultyBtns(): void {
    for (const [level, btn] of this.difficultyBtns) {
      const active = level === this.selectedDifficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  private renderTechniqueBtns(): void {
    for (const [id, btn] of this.techniqueBtns) {
      const active = id === this.selectedTechnique;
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

  private computeSessionProgress(
    item: ArtworkSummary,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): { pct: number; completed: boolean; inProgress: boolean; isCurrent: boolean } {
    const isCurrent =
      this.activeState !== null &&
      this.activeState.artwork.id === item.id &&
      this.activeState.artwork.difficulty === difficulty &&
      this.activeState.technique === technique;

    if (isCurrent && this.activeState) {
      const total = Math.max(1, this.activeState.totalCount);
      const ratio = this.activeState.paintedCount / total;
      const pct = Math.min(100, Math.round(ratio * 100));
      const completed = this.activeState.isCompleted || pct >= 100;
      return {
        pct: completed ? 100 : pct,
        completed,
        inProgress: this.activeState.paintedCount > 0 && !completed,
        isCurrent: true,
      };
    }

    const levelMeta = item.levels[difficulty];
    const saved = this.storage.loadProgress(item.id, difficulty, technique);
    if (!saved || saved.strokes.length === 0) {
      return { pct: 0, completed: false, inProgress: false, isCurrent: false };
    }

    const ratio = saved.strokes.length / Math.max(1, levelMeta.regionCount);
    const pct = saved.completed ? 100 : Math.min(99, Math.round(ratio * 100));
    return {
      pct,
      completed: saved.completed,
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

    const diffMeta = getDifficulty(this.selectedDifficulty);
    const techMeta = getTechnique(this.selectedTechnique);

    for (const item of items) {
      const unlocked =
        !this.unlocks || isTechniqueUnlocked(item.id, this.selectedTechnique, this.unlocks);
      const baseDone = this.unlocks ? getBaseTechniquesCompletedCount(item.id, this.unlocks) : 0;
      const starsDone = new Set(this.unlocks?.completedDifficulties[item.id] ?? []);
      const levelStats = item.levels[this.selectedDifficulty];
      const stats = this.computeSessionProgress(
        item,
        this.selectedDifficulty,
        this.selectedTechnique,
      );

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      if (stats.isCurrent) card.classList.add('is-current');
      if (stats.completed) card.classList.add('is-completed');
      if (!unlocked) {
        card.classList.add('is-locked');
        card.disabled = true;
      }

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
      if (!unlocked) {
        badge.classList.add('is-locked');
        badge.textContent = `Bloqueada · ${baseDone}/${BASE_TECHNIQUES.length}`;
      } else if (stats.completed) {
        badge.classList.add('is-done');
        badge.textContent = 'Completada ✓';
      } else if (stats.inProgress) {
        badge.classList.add('is-progress');
        badge.textContent = `${stats.pct}%`;
      } else {
        badge.textContent = `${diffMeta.shortName} · ${techMeta.shortName}`;
      }

      thumbWrap.append(img, badge);

      const body = document.createElement('div');
      body.className = 'gallery-card-body';

      const topRow = document.createElement('div');
      topRow.className = 'gallery-card-toprow';
      const cat = document.createElement('span');
      cat.className = 'gallery-card-cat';
      cat.textContent = item.category;
      const starRow = document.createElement('span');
      starRow.className = 'gallery-card-stars';
      starRow.title = `${starsDone.size}/5 dificultades superadas`;
      starRow.textContent = DIFFICULTIES.map((d) => (starsDone.has(d.level) ? '★' : '☆')).join('');
      topRow.append(cat, starRow);

      const title = document.createElement('h3');
      title.className = 'gallery-card-title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';
      meta.textContent = !unlocked
        ? `Completa las ${BASE_TECHNIQUES.length} técnicas base en esta obra (${baseDone}/${BASE_TECHNIQUES.length})`
        : `${levelStats.colorCount} tonos · ${levelStats.regionCount.toLocaleString('es-ES')} divisiones · Técnicas ${baseDone}/${BASE_TECHNIQUES.length}`;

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
      if (!unlocked) {
        cta.textContent = '🔒 Bloqueada';
      } else if (stats.isCurrent) {
        cta.textContent = stats.completed ? 'Admirar' : 'Continuar';
      } else if (stats.inProgress) {
        cta.textContent = 'Continuar';
      } else if (stats.completed) {
        cta.textContent = 'Reabrir';
      } else {
        cta.textContent = 'Pintar';
      }

      footer.append(track, cta);
      body.append(topRow, title, meta, footer);
      card.append(thumbWrap, body);

      if (unlocked) {
        card.addEventListener('click', () => {
          const d = this.selectedDifficulty;
          const t = this.selectedTechnique;
          this.close();
          this.callbacks.onSelectSession(item.id, d, t);
        });
      }

      this.gridEl.append(card);
    }
  }

  private renderAchievements(): void {
    this.achievementsPane.innerHTML = '';
    if (!this.unlocks) return;

    const totals = this.computeGlobalTotals();
    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'ach-summary-grid';
    summaryGrid.append(
      this.makeSummaryCard('Estrellas de dificultad', `${totals.starsEarned} / ${totals.starsTotal} ★`),
      this.makeSummaryCard('Técnicas completadas', `${totals.techEarned} / ${totals.techTotal}`),
      this.makeSummaryCard(
        'Escenas con técnicas secretas',
        `${totals.masteredArtworks} / ${this.catalog.length}`,
      ),
    );
    this.achievementsPane.append(summaryGrid);

    const hint = document.createElement('p');
    hint.className = 'ach-hint';
    hint.textContent =
      'Haz clic en cualquier estrella (Nv. 1–5) o sello de técnica para abrir esa obra directamente. Completa las 4 técnicas base en una escena para desbloquear Pastel Negro y Puntillismo.';
    this.achievementsPane.append(hint);

    for (const cat of ARTWORK_CATEGORIES) {
      if (cat.id === 'all') continue;
      const items = this.catalog.filter((item) => item.categoryGroup === cat.id);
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

        const info = document.createElement('div');
        info.className = 'ach-row-info';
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

        // Estrellas de dificultad Nv. 1..5
        const starsWrap = document.createElement('div');
        starsWrap.className = 'ach-stars-group';
        for (const diff of DIFFICULTIES) {
          const done = starsSet.has(diff.level);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ach-star-btn';
          if (done) btn.classList.add('is-earned');
          btn.title = `Abrir ${item.title} en ${diff.shortName} · ${diff.name}${done ? ' (superado)' : ''}`;
          btn.innerHTML = `<span class="ach-star-glyph">${done ? '★' : '☆'}</span><span>${diff.level}</span>`;
          btn.addEventListener('click', () => {
            const tech = this.activeState?.technique ?? 'watercolor';
            const safeTech = isTechniqueUnlocked(item.id, tech, this.unlocks!)
              ? tech
              : 'watercolor';
            this.close();
            this.callbacks.onSelectSession(item.id, diff.level, safeTech);
          });
          starsWrap.append(btn);
        }

        // Sellos de técnicas (4 base + 2 desbloqueables)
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
              const targetDiff = this.activeState?.artwork.difficulty ?? 2;
              this.close();
              this.callbacks.onSelectSession(item.id, targetDiff, tech.id);
            });
          }
          techsWrap.append(chip);
        }

        row.append(info, starsWrap, techsWrap);
        section.append(row);
      }

      this.achievementsPane.append(section);
    }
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
}
