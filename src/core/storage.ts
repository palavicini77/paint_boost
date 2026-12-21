import type {
  AssemblyDifficultyMode,
  AtmosphereId,
  DifficultyLevel,
  DioramaPlacementRecord,
  PaintingTechnique,
  SavedDioramaProgress,
  SavedProgress,
  StrokeRecord,
  UnlockData,
  UserPreferences,
} from './types';

const PREFS_KEY = 'paint_boost:v1:prefs';
const UNLOCKS_KEY = 'paint_boost:v1:unlocks';
const PROGRESS_PREFIX = 'paint_boost:v3:progress:';
const DIORAMA_PREFIX = 'paint_boost:v2:diorama:';

const VALID_TECHNIQUES: ReadonlySet<string> = new Set([
  'watercolor',
  'impasto',
  'stained_glass',
  'kintsugi',
  'chalk_dark',
  'pointillism',
]);
const VALID_DIFFICULTIES: ReadonlySet<number> = new Set([1, 2, 3, 4, 5]);
const VALID_ATMOSPHERES: ReadonlySet<string> = new Set(['noon', 'sunset', 'night', 'dawn']);

export const DEFAULT_PREFERENCES: UserPreferences = {
  muted: false,
  ambientMusic: false,
  uiTheme: 'light',
  reducedMotionOverride: null,
  highContrastNumbers: false,
  onboardingDismissed: false,
  lastArtworkId: 'terraza-sobre-el-egeo',
  lastTechnique: 'watercolor',
  lastDifficulty: 2,
  lastAtmosphere: 'noon',
};

export const DEFAULT_UNLOCKS: UnlockData = {
  version: 2,
  completedArtworkIds: [],
  completedDioramaIds: [],
  completedDifficulties: {},
  completedTechniques: {},
  sunHoursUnlocked: false,
  previewUnlocked: false,
};

function safeGet(storage: Storage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Cuota llena o modo privado estricto.
  }
}

function safeRemove(storage: Storage | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignorar error de acceso a storage.
  }
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidStroke(value: unknown): value is StrokeRecord {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.timestampMs === 'number' &&
    Number.isFinite(v.timestampMs) &&
    typeof v.regionId === 'number' &&
    Number.isInteger(v.regionId) &&
    v.regionId > 0 &&
    typeof v.originU === 'number' &&
    Number.isFinite(v.originU) &&
    typeof v.originV === 'number' &&
    Number.isFinite(v.originV)
  );
}

function isValidDioramaPlacement(value: unknown): value is DioramaPlacementRecord {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.timestampMs === 'number' &&
    Number.isFinite(v.timestampMs) &&
    typeof v.pieceId === 'string' &&
    v.pieceId.length > 0
  );
}

function normalizeDifficultyMode(value: unknown): AssemblyDifficultyMode {
  return value === 'artisan' ? 'artisan' : 'relaxed';
}

/**
 * Persistencia local automática versionada (`paint_boost:v3:progress:*` y `paint_boost:v2:diorama:*`).
 * Cada combinación (obra, dificultad, técnica) y cada maqueta 3D guarda su propio avance independiente.
 */
export class StorageService {
  private readonly storage: Storage | null;
  private saveTimer: number | null = null;
  private dioramaSaveTimer: number | null = null;

  constructor(storage?: Storage | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
  }

  private progressKey(
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): string {
    return `${PROGRESS_PREFIX}${artworkId}:d${difficulty}:${technique}`;
  }

  private dioramaKey(dioramaId: string): string {
    return `${DIORAMA_PREFIX}${dioramaId}`;
  }

  loadPreferences(): UserPreferences {
    const raw = safeGet(this.storage, PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    try {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_PREFERENCES.muted,
        ambientMusic:
          typeof parsed.ambientMusic === 'boolean'
            ? parsed.ambientMusic
            : DEFAULT_PREFERENCES.ambientMusic,
        uiTheme:
          parsed.uiTheme === 'dark' || parsed.uiTheme === 'light'
            ? parsed.uiTheme
            : DEFAULT_PREFERENCES.uiTheme,
        reducedMotionOverride:
          typeof parsed.reducedMotionOverride === 'boolean' || parsed.reducedMotionOverride === null
            ? parsed.reducedMotionOverride
            : null,
        highContrastNumbers:
          typeof parsed.highContrastNumbers === 'boolean'
            ? parsed.highContrastNumbers
            : DEFAULT_PREFERENCES.highContrastNumbers,
        onboardingDismissed:
          typeof parsed.onboardingDismissed === 'boolean'
            ? parsed.onboardingDismissed
            : DEFAULT_PREFERENCES.onboardingDismissed,
        lastArtworkId:
          typeof parsed.lastArtworkId === 'string' && parsed.lastArtworkId.length > 0
            ? parsed.lastArtworkId
            : DEFAULT_PREFERENCES.lastArtworkId,
        lastTechnique:
          typeof parsed.lastTechnique === 'string' && VALID_TECHNIQUES.has(parsed.lastTechnique)
            ? (parsed.lastTechnique as PaintingTechnique)
            : DEFAULT_PREFERENCES.lastTechnique,
        lastDifficulty:
          typeof parsed.lastDifficulty === 'number' && VALID_DIFFICULTIES.has(parsed.lastDifficulty)
            ? (parsed.lastDifficulty as DifficultyLevel)
            : DEFAULT_PREFERENCES.lastDifficulty,
        lastAtmosphere:
          typeof parsed.lastAtmosphere === 'string' && VALID_ATMOSPHERES.has(parsed.lastAtmosphere)
            ? (parsed.lastAtmosphere as AtmosphereId)
            : DEFAULT_PREFERENCES.lastAtmosphere,
      };
    } catch {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  savePreferences(prefs: UserPreferences): void {
    safeSet(this.storage, PREFS_KEY, JSON.stringify(prefs));
  }

  loadUnlocks(): UnlockData {
    const raw = safeGet(this.storage, UNLOCKS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_UNLOCKS,
        completedArtworkIds: [],
        completedDioramaIds: [],
        completedDifficulties: {},
        completedTechniques: {},
      };
    }
    try {
      const parsed = JSON.parse(raw) as {
        version?: number;
        completedArtworkIds?: unknown;
        completedDioramaIds?: unknown;
        completedDifficulties?: unknown;
        completedTechniques?: unknown;
        sunHoursUnlocked?: unknown;
        previewUnlocked?: unknown;
      };

      const completedArtworkIds = Array.isArray(parsed.completedArtworkIds)
        ? parsed.completedArtworkIds.filter((x): x is string => typeof x === 'string')
        : [];

      const completedDioramaIds = Array.isArray(parsed.completedDioramaIds)
        ? parsed.completedDioramaIds.filter((x): x is string => typeof x === 'string')
        : [];

      const completedDifficulties: Record<string, DifficultyLevel[]> = {};
      if (parsed.completedDifficulties && typeof parsed.completedDifficulties === 'object') {
        for (const [id, list] of Object.entries(parsed.completedDifficulties)) {
          if (!Array.isArray(list)) continue;
          const valid = list.filter(
            (n): n is DifficultyLevel => typeof n === 'number' && VALID_DIFFICULTIES.has(n),
          );
          if (valid.length > 0) completedDifficulties[id] = [...new Set(valid)].sort((a, b) => a - b);
        }
      }

      const completedTechniques: Record<string, PaintingTechnique[]> = {};
      if (parsed.completedTechniques && typeof parsed.completedTechniques === 'object') {
        for (const [id, list] of Object.entries(parsed.completedTechniques)) {
          if (!Array.isArray(list)) continue;
          const valid = list.filter(
            (t): t is PaintingTechnique => typeof t === 'string' && VALID_TECHNIQUES.has(t),
          );
          if (valid.length > 0) completedTechniques[id] = [...new Set(valid)];
        }
      }

      // Migración automática v1 -> v2: conservar obras ya completadas como Nv. 2 · Acuarela.
      for (const artId of completedArtworkIds) {
        if (!completedDifficulties[artId] || completedDifficulties[artId]!.length === 0) {
          completedDifficulties[artId] = [2];
        }
        if (!completedTechniques[artId] || completedTechniques[artId]!.length === 0) {
          completedTechniques[artId] = ['watercolor'];
        }
      }

      return {
        version: 2,
        completedArtworkIds: [...new Set(completedArtworkIds)],
        completedDioramaIds: [...new Set(completedDioramaIds)],
        completedDifficulties,
        completedTechniques,
        sunHoursUnlocked: Boolean(parsed.sunHoursUnlocked),
        previewUnlocked: Boolean(parsed.previewUnlocked),
      };
    } catch {
      return {
        ...DEFAULT_UNLOCKS,
        completedArtworkIds: [],
        completedDioramaIds: [],
        completedDifficulties: {},
        completedTechniques: {},
      };
    }
  }

  saveUnlocks(unlocks: UnlockData): void {
    safeSet(this.storage, UNLOCKS_KEY, JSON.stringify(unlocks));
  }

  loadProgress(
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): SavedProgress | null {
    const raw = safeGet(this.storage, this.progressKey(artworkId, difficulty, technique));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      if (parsed.version !== 3 || !Array.isArray(parsed.strokes)) return null;
      const strokes = parsed.strokes.filter(isValidStroke);
      return {
        version: 3,
        artworkId: typeof parsed.artworkId === 'string' ? parsed.artworkId : artworkId,
        difficulty:
          typeof parsed.difficulty === 'number' && VALID_DIFFICULTIES.has(parsed.difficulty)
            ? (parsed.difficulty as DifficultyLevel)
            : difficulty,
        technique:
          typeof parsed.technique === 'string' && VALID_TECHNIQUES.has(parsed.technique)
            ? (parsed.technique as PaintingTechnique)
            : technique,
        strokes,
        activeNumberId:
          typeof parsed.activeNumberId === 'number' && parsed.activeNumberId >= 1
            ? Math.round(parsed.activeNumberId)
            : 1,
        completed: Boolean(parsed.completed),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return null;
    }
  }

  saveProgress(progress: SavedProgress): void {
    safeSet(
      this.storage,
      this.progressKey(progress.artworkId, progress.difficulty, progress.technique),
      JSON.stringify(progress),
    );
  }

  scheduleSaveProgress(progress: SavedProgress, delayMs = 300): void {
    if (typeof window === 'undefined') {
      this.saveProgress(progress);
      return;
    }
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.saveProgress(progress);
    }, delayMs);
  }

  cancelPendingSave(): void {
    if (this.saveTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }

  clearProgress(
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): void {
    this.cancelPendingSave();
    safeRemove(this.storage, this.progressKey(artworkId, difficulty, technique));
  }

  /**
   * Lista todas las sesiones guardadas (`paint_boost:v3:progress:*`) ordenadas
   * de la más reciente a la más antigua.
   */
  findAllProgress(): SavedProgress[] {
    if (!this.storage) return [];
    const results: SavedProgress[] = [];
    try {
      for (let i = 0; i < this.storage.length; i++) {
        const key = this.storage.key(i);
        if (!key || !key.startsWith(PROGRESS_PREFIX)) continue;
        const raw = safeGet(this.storage, key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as Partial<SavedProgress>;
          if (parsed.version !== 3 || !Array.isArray(parsed.strokes)) continue;
          if (typeof parsed.artworkId !== 'string') continue;
          if (typeof parsed.difficulty !== 'number' || !VALID_DIFFICULTIES.has(parsed.difficulty)) {
            continue;
          }
          if (typeof parsed.technique !== 'string' || !VALID_TECHNIQUES.has(parsed.technique)) {
            continue;
          }
          const strokes = parsed.strokes.filter(isValidStroke);
          results.push({
            version: 3,
            artworkId: parsed.artworkId,
            difficulty: parsed.difficulty as DifficultyLevel,
            technique: parsed.technique as PaintingTechnique,
            strokes,
            activeNumberId:
              typeof parsed.activeNumberId === 'number' && parsed.activeNumberId >= 1
                ? Math.round(parsed.activeNumberId)
                : 1,
            completed: Boolean(parsed.completed),
            updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
          });
        } catch {
          // Ignorar entrada corrupta.
        }
      }
    } catch {
      return [];
    }
    results.sort((a, b) => b.updatedAt - a.updatedAt);
    return results;
  }

  findLatestInProgress(): SavedProgress | null {
    const all = this.findAllProgress();
    return all.find((p) => p.strokes.length > 0 && !p.completed) ?? null;
  }

  findBestProgressForArtwork(artworkId: string): SavedProgress | null {
    const matches = this.findAllProgress().filter(
      (p) => p.artworkId === artworkId && p.strokes.length > 0,
    );
    if (matches.length === 0) return null;
    return matches.find((p) => !p.completed) ?? matches[0] ?? null;
  }

  loadDioramaProgress(dioramaId: string): SavedDioramaProgress | null {
    const raw = safeGet(this.storage, this.dioramaKey(dioramaId));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<SavedDioramaProgress>;
      if (parsed.version !== 2 || !Array.isArray(parsed.placements)) return null;
      const placements = parsed.placements.filter(isValidDioramaPlacement);
      return {
        version: 2,
        dioramaId: typeof parsed.dioramaId === 'string' ? parsed.dioramaId : dioramaId,
        placements,
        difficultyMode: normalizeDifficultyMode(parsed.difficultyMode),
        completed: Boolean(parsed.completed),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return null;
    }
  }

  saveDioramaProgress(progress: SavedDioramaProgress): void {
    safeSet(this.storage, this.dioramaKey(progress.dioramaId), JSON.stringify(progress));
  }

  scheduleSaveDioramaProgress(progress: SavedDioramaProgress, delayMs = 300): void {
    if (typeof window === 'undefined') {
      this.saveDioramaProgress(progress);
      return;
    }
    if (this.dioramaSaveTimer !== null) {
      window.clearTimeout(this.dioramaSaveTimer);
    }
    this.dioramaSaveTimer = window.setTimeout(() => {
      this.dioramaSaveTimer = null;
      this.saveDioramaProgress(progress);
    }, delayMs);
  }

  cancelPendingDioramaSave(): void {
    if (this.dioramaSaveTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.dioramaSaveTimer);
      this.dioramaSaveTimer = null;
    }
  }

  clearDioramaProgress(dioramaId: string): void {
    this.cancelPendingDioramaSave();
    safeRemove(this.storage, this.dioramaKey(dioramaId));
  }

  findAllDioramaProgress(): SavedDioramaProgress[] {
    if (!this.storage) return [];
    const results: SavedDioramaProgress[] = [];
    try {
      for (let i = 0; i < this.storage.length; i++) {
        const key = this.storage.key(i);
        if (!key || !key.startsWith(DIORAMA_PREFIX)) continue;
        const raw = safeGet(this.storage, key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as Partial<SavedDioramaProgress>;
          if (parsed.version !== 2 || !Array.isArray(parsed.placements)) continue;
          if (typeof parsed.dioramaId !== 'string') continue;
          results.push({
            version: 2,
            dioramaId: parsed.dioramaId,
            placements: parsed.placements.filter(isValidDioramaPlacement),
            difficultyMode: normalizeDifficultyMode(parsed.difficultyMode),
            completed: Boolean(parsed.completed),
            updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
          });
        } catch {
          // Ignorar entrada corrupta.
        }
      }
    } catch {
      return [];
    }
    results.sort((a, b) => b.updatedAt - a.updatedAt);
    return results;
  }

  exportBackupJson(): string {
    const payload = {
      app: 'paint_boost',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      prefs: this.loadPreferences(),
      unlocks: this.loadUnlocks(),
      progress: this.findAllProgress(),
      dioramaProgress: this.findAllDioramaProgress(),
    };
    return JSON.stringify(payload, null, 2);
  }

  importBackupJson(raw: string): { importedSessions: number; restoredStars: number } {
    const parsed = JSON.parse(raw) as {
      app?: unknown;
      prefs?: Partial<UserPreferences>;
      unlocks?: Partial<UnlockData>;
      progress?: unknown;
      dioramaProgress?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || parsed.app !== 'paint_boost') {
      throw new Error('El archivo no es un respaldo válido de Paint Boost.');
    }

    if (parsed.prefs && typeof parsed.prefs === 'object') {
      const merged: UserPreferences = {
        ...DEFAULT_PREFERENCES,
        muted:
          typeof parsed.prefs.muted === 'boolean'
            ? parsed.prefs.muted
            : DEFAULT_PREFERENCES.muted,
        ambientMusic:
          typeof parsed.prefs.ambientMusic === 'boolean'
            ? parsed.prefs.ambientMusic
            : DEFAULT_PREFERENCES.ambientMusic,
        uiTheme:
          parsed.prefs.uiTheme === 'dark' || parsed.prefs.uiTheme === 'light'
            ? parsed.prefs.uiTheme
            : DEFAULT_PREFERENCES.uiTheme,
        reducedMotionOverride:
          typeof parsed.prefs.reducedMotionOverride === 'boolean' ||
          parsed.prefs.reducedMotionOverride === null
            ? parsed.prefs.reducedMotionOverride
            : null,
        highContrastNumbers:
          typeof parsed.prefs.highContrastNumbers === 'boolean'
            ? parsed.prefs.highContrastNumbers
            : DEFAULT_PREFERENCES.highContrastNumbers,
        onboardingDismissed:
          typeof parsed.prefs.onboardingDismissed === 'boolean'
            ? parsed.prefs.onboardingDismissed
            : DEFAULT_PREFERENCES.onboardingDismissed,
        lastArtworkId:
          typeof parsed.prefs.lastArtworkId === 'string' && parsed.prefs.lastArtworkId.length > 0
            ? parsed.prefs.lastArtworkId
            : DEFAULT_PREFERENCES.lastArtworkId,
        lastTechnique:
          typeof parsed.prefs.lastTechnique === 'string' &&
          VALID_TECHNIQUES.has(parsed.prefs.lastTechnique)
            ? (parsed.prefs.lastTechnique as PaintingTechnique)
            : DEFAULT_PREFERENCES.lastTechnique,
        lastDifficulty:
          typeof parsed.prefs.lastDifficulty === 'number' &&
          VALID_DIFFICULTIES.has(parsed.prefs.lastDifficulty)
            ? (parsed.prefs.lastDifficulty as DifficultyLevel)
            : DEFAULT_PREFERENCES.lastDifficulty,
        lastAtmosphere:
          typeof parsed.prefs.lastAtmosphere === 'string' &&
          VALID_ATMOSPHERES.has(parsed.prefs.lastAtmosphere)
            ? (parsed.prefs.lastAtmosphere as AtmosphereId)
            : DEFAULT_PREFERENCES.lastAtmosphere,
      };
      this.savePreferences(merged);
    }

    let restoredStars = 0;
    if (parsed.unlocks && typeof parsed.unlocks === 'object') {
      safeSet(this.storage, UNLOCKS_KEY, JSON.stringify(parsed.unlocks));
      const cleanUnlocks = this.loadUnlocks();
      this.saveUnlocks(cleanUnlocks);
      for (const arr of Object.values(cleanUnlocks.completedDifficulties)) {
        restoredStars += arr.length;
      }
    }

    let importedSessions = 0;
    if (Array.isArray(parsed.progress)) {
      for (const item of parsed.progress) {
        if (!item || typeof item !== 'object') continue;
        const p = item as Partial<SavedProgress>;
        if (
          typeof p.artworkId !== 'string' ||
          typeof p.difficulty !== 'number' ||
          !VALID_DIFFICULTIES.has(p.difficulty) ||
          typeof p.technique !== 'string' ||
          !VALID_TECHNIQUES.has(p.technique) ||
          !Array.isArray(p.strokes)
        ) {
          continue;
        }
        const strokes = p.strokes.filter(isValidStroke);
        this.saveProgress({
          version: 3,
          artworkId: p.artworkId,
          difficulty: p.difficulty as DifficultyLevel,
          technique: p.technique as PaintingTechnique,
          strokes,
          activeNumberId:
            typeof p.activeNumberId === 'number' && p.activeNumberId >= 1
              ? Math.round(p.activeNumberId)
              : 1,
          completed: Boolean(p.completed),
          updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
        });
        importedSessions++;
      }
    }

    if (Array.isArray(parsed.dioramaProgress)) {
      for (const item of parsed.dioramaProgress) {
        if (!item || typeof item !== 'object') continue;
        const p = item as Partial<SavedDioramaProgress>;
        if (
          p.version !== 2 ||
          typeof p.dioramaId !== 'string' ||
          !Array.isArray(p.placements)
        ) {
          continue;
        }
        this.saveDioramaProgress({
          version: 2,
          dioramaId: p.dioramaId,
          placements: p.placements.filter(isValidDioramaPlacement),
          difficultyMode: normalizeDifficultyMode(p.difficultyMode),
          completed: Boolean(p.completed),
          updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
        });
        importedSessions++;
      }
    }

    return { importedSessions, restoredStars };
  }
}
