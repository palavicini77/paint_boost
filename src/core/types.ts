export type MaterialId =
  | 'limewash'
  | 'lime_shadow'
  | 'aegean_watercolor'
  | 'terracotta_oil'
  | 'ceramic_glaze'
  | 'bougainvillea'
  | 'olive_foliage'
  | 'gold_leaf';

export type RgbColor = readonly [number, number, number];

export type AmbientKey = 'sea' | 'village' | 'foliage' | 'lanterns';

export type PaintingTechnique =
  | 'watercolor'
  | 'impasto'
  | 'stained_glass'
  | 'kintsugi'
  | 'chalk_dark'
  | 'pointillism';

export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;

export type ArtworkCategoryGroup = 'paisajes-reales' | 'paisajes-ficticios' | 'arquitectura';

export type AtmosphereId = 'noon' | 'sunset' | 'night' | 'dawn';

export type UiTheme = 'light' | 'dark';

export interface TechniqueDef {
  readonly id: PaintingTechnique;
  readonly shaderIndex: number;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly unlockable: boolean;
  readonly fillDurationScale: number;
  readonly darkCanvas: boolean;
  readonly accentHex: string;
}

export interface DifficultyDef {
  readonly level: DifficultyLevel;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly gridCols: number;
  readonly gridRows: number;
  readonly maxRelativeZoom: number;
}

export interface AtmosphereDef {
  readonly id: AtmosphereId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly uiTheme: 'light' | 'dark';
  readonly previewHex: string;
  readonly deskRgb: RgbColor;
  readonly paperRgb: RgbColor;
  readonly lineRgb: RgbColor;
  readonly tintRgb: RgbColor;
  /** [tintStrength, saturation, brightness, goldEmissive] */
  readonly params: readonly [number, number, number, number];
}

export interface CompassTarget {
  readonly regionId: number;
  readonly u: number;
  readonly v: number;
  readonly startedAtMs: number;
}

export interface UserPreferences {
  readonly muted: boolean;
  readonly ambientMusic: boolean;
  readonly uiTheme: UiTheme;
  readonly reducedMotionOverride: boolean | null;
  readonly highContrastNumbers: boolean;
  readonly onboardingDismissed: boolean;
  readonly lastArtworkId: string;
  readonly lastTechnique: PaintingTechnique;
  readonly lastDifficulty: DifficultyLevel;
  readonly lastAtmosphere: AtmosphereId;
}

export interface SavedProgress {
  readonly version: 3;
  readonly artworkId: string;
  readonly difficulty: DifficultyLevel;
  readonly technique: PaintingTechnique;
  readonly strokes: ReadonlyArray<StrokeRecord>;
  readonly activeNumberId: number;
  readonly completed: boolean;
  readonly updatedAt: number;
}

export type AssemblyDifficultyMode = 'relaxed' | 'artisan';

export interface DioramaPlacementRecord {
  readonly timestampMs: number;
  readonly pieceId: string;
}

export interface SavedDioramaProgress {
  readonly version: 2;
  readonly dioramaId: string;
  readonly placements: ReadonlyArray<DioramaPlacementRecord>;
  readonly difficultyMode: AssemblyDifficultyMode;
  readonly completed: boolean;
  readonly updatedAt: number;
}

export interface UnlockData {
  readonly version: 2;
  readonly completedArtworkIds: ReadonlyArray<string>;
  readonly completedDioramaIds: ReadonlyArray<string>;
  readonly completedDifficulties: Readonly<Record<string, ReadonlyArray<DifficultyLevel>>>;
  readonly completedTechniques: Readonly<Record<string, ReadonlyArray<PaintingTechnique>>>;
  readonly sunHoursUnlocked: boolean;
  readonly previewUnlocked: boolean;
}

export interface MaterialDef {
  readonly id: MaterialId;
  readonly numberId: number;
  readonly shaderType: number;
  readonly name: string;
  readonly baseHex: string;
  readonly accentHex: string;
  readonly baseRgb: RgbColor;
  readonly accentRgb: RgbColor;
  readonly fillDurationMs: number;
}

/** Color individual dentro de la paleta de una obra realista (16–66 tonos según nivel). */
export interface ArtworkColorDef {
  readonly numberId: number;
  readonly name: string;
  readonly hex: string;
  readonly rgb: RgbColor;
  readonly materialId: MaterialId;
  readonly materialIndex: number;
  readonly fillDurationMs: number;
}

export interface NormalizedBBox {
  readonly minU: number;
  readonly minV: number;
  readonly maxU: number;
  readonly maxV: number;
}

export interface RegionRuntimeMeta {
  readonly id: number;
  readonly numberId: number;
  readonly materialId: MaterialId;
  readonly materialIndex: number;
  readonly areaPx: number;
  readonly areaNorm: number;
  readonly bbox: NormalizedBBox;
  /** Polo de inaccesibilidad (UV normalizado 0..1) calculado con Distance Transform. */
  readonly labelU: number;
  readonly labelV: number;
  /** Radio del círculo inscrito máximo en píxeles de la obra nativa. */
  readonly inscribedRadiusPx: number;
  readonly baseRgb: RgbColor;
  readonly fillDurationMs: number;
}

export interface BuiltArtwork {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly styleLabel: string;
  readonly difficulty: DifficultyLevel;
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: number;
  /** Pintura realista original revelada progresivamente al pintar. */
  readonly artImage: HTMLImageElement;
  /** Buffer Uint16 con regionId por píxel (fila-mayor, origen arriba-izquierda). */
  readonly idBuffer: Uint16Array;
  /** Textura RGBA8 sin pérdida (R=id low, G=id high, B=materialIndex, A=255). */
  readonly idTextureData: Uint8Array;
  /** Contornos blancos anti-aliased en canal alfa para teñido dinámico. */
  readonly linesImage: HTMLImageElement;
  readonly regions: ReadonlyArray<RegionRuntimeMeta>;
  readonly regionById: ReadonlyMap<number, RegionRuntimeMeta>;
  readonly palette: ReadonlyArray<ArtworkColorDef>;
}

export interface ArtworkLevelMeta {
  readonly colorCount: number;
  readonly regionCount: number;
}

export interface ArtworkSummary {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly categoryGroup: ArtworkCategoryGroup;
  readonly styleLabel: string;
  readonly thumbUrl: string;
  readonly levels: Readonly<Record<DifficultyLevel, ArtworkLevelMeta>>;
  readonly load: (difficulty: DifficultyLevel) => Promise<BuiltArtwork>;
}

export interface RegionPaintEntry {
  readonly regionId: number;
  readonly startedAtMs: number;
  readonly durationMs: number;
  readonly originU: number;
  readonly originV: number;
  readonly maxRadius: number;
}

export interface StrokeRecord {
  readonly timestampMs: number;
  readonly regionId: number;
  readonly originU: number;
  readonly originV: number;
}

export interface ProgressCounts {
  readonly painted: number;
  readonly total: number;
  readonly ratio: number;
}

export interface NumberProgress extends ProgressCounts {
  readonly numberId: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export type ToolMode = 'paint' | 'pan' | 'boxZoom';

export interface FocusRect {
  readonly minU: number;
  readonly minV: number;
  readonly maxU: number;
  readonly maxV: number;
  readonly label?: string;
  readonly zoneIndex?: number;
}

export interface ZoneProgress {
  readonly index: number;
  readonly col: number;
  readonly row: number;
  readonly rect: FocusRect;
  readonly painted: number;
  readonly total: number;
  readonly ratio: number;
}

export interface AppEvents {
  activeNumberChanged: number;
  focusRectChanged: FocusRect | null;
  paletteFilterChanged: boolean;
  techniqueChanged: PaintingTechnique;
  atmosphereChanged: AtmosphereId;
  compassTriggered: CompassTarget;
  unlocksChanged: UnlockData;
  preferencesChanged: UserPreferences;
  toolModeChanged: ToolMode;
  regionPainted: {
    readonly regionId: number;
    readonly numberId: number;
    readonly materialId: MaterialId;
    readonly areaNorm: number;
    readonly originU: number;
    readonly originV: number;
    readonly colorHex: string;
    readonly paintedCount: number;
    readonly totalCount: number;
  };
  numberCompleted: number;
  zoneCompleted: {
    readonly zoneIndex: number;
    readonly label: string;
    readonly rect: FocusRect;
  };
  ambientAwakened: AmbientKey;
  artworkCompleted: void;
  timelapseStarted: void;
  timelapseProgress: number;
  timelapseEnded: void;
  stateReset: void;
  hudVisibilityChanged: boolean;
  muteChanged: boolean;
}
