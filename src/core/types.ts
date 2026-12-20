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

export type GameMode = 'atelier' | 'flujo' | 'bruma';

export type ArtworkCategoryGroup = 'paisajes-reales' | 'paisajes-ficticios' | 'arquitectura';

export type AtmosphereId = 'noon' | 'sunset' | 'night' | 'dawn';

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

export interface FlujoMetrics {
  readonly harmony: number;
  readonly resonanceCharge: number;
  readonly resonanceReady: boolean;
  readonly resonanceArmed: boolean;
  readonly streak: number;
  readonly peakStreak: number;
  readonly precisionPct: number;
}

export interface CompassTarget {
  readonly regionId: number;
  readonly u: number;
  readonly v: number;
  readonly startedAtMs: number;
}

export interface UserPreferences {
  readonly muted: boolean;
  readonly reducedMotionOverride: boolean | null;
  readonly highContrastNumbers: boolean;
  readonly onboardingDismissed: boolean;
  readonly lastArtworkId: string;
  readonly lastMode: GameMode;
  readonly lastAtmosphere: AtmosphereId;
}

export interface SavedProgress {
  readonly version: 2;
  readonly artworkId: string;
  readonly mode: GameMode;
  readonly strokes: ReadonlyArray<StrokeRecord>;
  readonly activeNumberId: number;
  readonly completed: boolean;
  readonly updatedAt: number;
}

export interface FlujoBestRecord {
  readonly peakStreak: number;
  readonly precisionPct: number;
}

export interface UnlockData {
  readonly version: 1;
  readonly completedArtworkIds: ReadonlyArray<string>;
  readonly sunHoursUnlocked: boolean;
  readonly previewUnlocked: boolean;
  readonly flujoBest: Readonly<Record<string, FlujoBestRecord>>;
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

/** Color individual dentro de la paleta rica de una obra realista (24–36 tonos). */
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

export interface ArtworkSummary {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly categoryGroup: ArtworkCategoryGroup;
  readonly styleLabel: string;
  readonly colorCount: number;
  readonly regionCount: number;
  readonly thumbUrl: string;
  readonly load: () => Promise<BuiltArtwork>;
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
  modeChanged: GameMode;
  atmosphereChanged: AtmosphereId;
  flujoUpdated: FlujoMetrics;
  resonanceTriggered: {
    readonly u: number;
    readonly v: number;
    readonly count: number;
  };
  compassTriggered: CompassTarget;
  unlocksChanged: UnlockData;
  preferencesChanged: UserPreferences;
  toolModeChanged: ToolMode;
  regionPainted: {
    readonly regionId: number;
    readonly numberId: number;
    readonly materialId: MaterialId;
    readonly areaNorm: number;
    readonly paintedCount: number;
    readonly totalCount: number;
  };
  numberCompleted: number;
  ambientAwakened: AmbientKey;
  artworkCompleted: void;
  timelapseStarted: void;
  timelapseProgress: number;
  timelapseEnded: void;
  stateReset: void;
  hudVisibilityChanged: boolean;
  muteChanged: boolean;
}
