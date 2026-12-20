import type {
  AtmosphereId,
  FlujoBestRecord,
  GameMode,
  SavedProgress,
  StrokeRecord,
  UnlockData,
  UserPreferences,
} from './types';

const PREFS_KEY = 'paint_boost:v1:prefs';
const UNLOCKS_KEY = 'paint_boost:v1:unlocks';
const PROGRESS_PREFIX = 'paint_boost:v2:progress:';

const VALID_MODES: ReadonlySet<string> = new Set(['atelier', 'flujo', 'bruma']);
const VALID_ATMOSPHERES: ReadonlySet<string> = new Set(['noon', 'sunset', 'night', 'dawn']);

export const DEFAULT_PREFERENCES: UserPreferences = {
  muted: false,
  reducedMotionOverride: null,
  highContrastNumbers: false,
  onboardingDismissed: false,
  lastArtworkId: 'terraza-sobre-el-egeo',
  lastMode: 'atelier',
  lastAtmosphere: 'noon',
};

export const DEFAULT_UNLOCKS: UnlockData = {
  version: 1,
  completedArtworkIds: [],
  sunHoursUnlocked: false,
  previewUnlocked: false,
  flujoBest: {},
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

/**
 * Persistencia local versionada (`paint_boost:v2:progress:*` para obras realistas).
 */
export class StorageService {
  private readonly storage: Storage | null;
  private saveTimer: number | null = null;

  constructor(storage?: Storage | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
  }

  private progressKey(artworkId: string, mode: GameMode): string {
    return `${PROGRESS_PREFIX}${artworkId}:${mode}`;
  }

  loadPreferences(): UserPreferences {
    const raw = safeGet(this.storage, PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    try {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_PREFERENCES.muted,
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
        lastMode:
          typeof parsed.lastMode === 'string' && VALID_MODES.has(parsed.lastMode)
            ? (parsed.lastMode as GameMode)
            : DEFAULT_PREFERENCES.lastMode,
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
    if (!raw) return { ...DEFAULT_UNLOCKS, completedArtworkIds: [], flujoBest: {} };
    try {
      const parsed = JSON.parse(raw) as Partial<UnlockData>;
      const completedArtworkIds = Array.isArray(parsed.completedArtworkIds)
        ? parsed.completedArtworkIds.filter((x): x is string => typeof x === 'string')
        : [];
      const flujoBest: Record<string, FlujoBestRecord> = {};
      if (parsed.flujoBest && typeof parsed.flujoBest === 'object') {
        for (const [key, val] of Object.entries(parsed.flujoBest)) {
          if (
            val &&
            typeof val === 'object' &&
            typeof val.peakStreak === 'number' &&
            typeof val.precisionPct === 'number'
          ) {
            flujoBest[key] = {
              peakStreak: Math.max(0, Math.round(val.peakStreak)),
              precisionPct: Math.max(0, Math.min(100, Math.round(val.precisionPct))),
            };
          }
        }
      }
      return {
        version: 1,
        completedArtworkIds,
        sunHoursUnlocked: Boolean(parsed.sunHoursUnlocked),
        previewUnlocked: Boolean(parsed.previewUnlocked),
        flujoBest,
      };
    } catch {
      return { ...DEFAULT_UNLOCKS, completedArtworkIds: [], flujoBest: {} };
    }
  }

  saveUnlocks(unlocks: UnlockData): void {
    safeSet(this.storage, UNLOCKS_KEY, JSON.stringify(unlocks));
  }

  loadProgress(artworkId: string, mode: GameMode): SavedProgress | null {
    const raw = safeGet(this.storage, this.progressKey(artworkId, mode));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      if (parsed.version !== 2 || !Array.isArray(parsed.strokes)) return null;
      const strokes = parsed.strokes.filter(isValidStroke);
      return {
        version: 2,
        artworkId: typeof parsed.artworkId === 'string' ? parsed.artworkId : artworkId,
        mode:
          typeof parsed.mode === 'string' && VALID_MODES.has(parsed.mode)
            ? (parsed.mode as GameMode)
            : mode,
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
    safeSet(this.storage, this.progressKey(progress.artworkId, progress.mode), JSON.stringify(progress));
  }

  scheduleSaveProgress(progress: SavedProgress, delayMs = 320): void {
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

  clearProgress(artworkId: string, mode: GameMode): void {
    this.cancelPendingSave();
    safeRemove(this.storage, this.progressKey(artworkId, mode));
  }
}
