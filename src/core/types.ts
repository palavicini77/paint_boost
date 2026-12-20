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
  readonly layer: number;
  readonly startedAtMs: number;
}

export interface UserPreferences {
  readonly muted: boolean;
  readonly reducedMotionOverride: boolean | null;
  readonly highContrastNumbers: boolean;
  readonly lastArtworkId: string;
  readonly lastMode: GameMode;
  readonly lastAtmosphere: AtmosphereId;
}

export interface SavedProgress {
  readonly version: 1;
  readonly artworkId: string;
  readonly mode: GameMode;
  readonly strokes: ReadonlyArray<StrokeRecord>;
  readonly activeLayer: number;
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

export interface LayerDef {
  readonly index: number;
  readonly name: string;
  readonly roman: string;
  readonly parallax: number;
  readonly ambientKey?: AmbientKey;
}

export type RegionShape =
  | {
      readonly kind: 'rect';
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
      readonly r?: number;
    }
  | {
      readonly kind: 'ellipse';
      readonly cx: number;
      readonly cy: number;
      readonly rx: number;
      readonly ry: number;
      readonly rotation?: number;
    }
  | {
      readonly kind: 'poly';
      readonly points: ReadonlyArray<readonly [number, number]>;
    }
  | {
      readonly kind: 'dome';
      readonly cx: number;
      readonly baseY: number;
      readonly rx: number;
      readonly ry: number;
    }
  | {
      readonly kind: 'archFrame';
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
      readonly openingX: number;
      readonly openingY: number;
      readonly openingW: number;
      readonly openingH: number;
      readonly openingArchR: number;
    }
  | {
      readonly kind: 'path';
      readonly bounds: readonly [number, number, number, number];
      readonly commands: (ctx: CanvasRenderingContext2D) => void;
    };

export interface ArtworkRegionDef {
  readonly id: number;
  readonly layer: number;
  readonly numberId: number;
  readonly materialId: MaterialId;
  readonly semanticGroup: string;
  readonly shape: RegionShape;
  readonly strokeWidth?: number;
  readonly omitStroke?: boolean;
  /** Desplazamiento sutil respecto al color base del material (-0.18..0.18). */
  readonly tintShift?: number;
  /** Opacidad del pigmento (1 por defecto; <1 para sombras y rayos translúcidos). */
  readonly opacity?: number;
}

export interface NormalizedBBox {
  readonly minU: number;
  readonly minV: number;
  readonly maxU: number;
  readonly maxV: number;
}

export interface RegionRuntimeMeta {
  readonly id: number;
  readonly layer: number;
  readonly numberId: number;
  readonly materialId: MaterialId;
  readonly materialIndex: number;
  readonly semanticGroup: string;
  readonly areaPx: number;
  readonly areaNorm: number;
  readonly bbox: NormalizedBBox;
  /** Punto interior garantizado (UV normalizado 0..1) para dibujar el número. */
  readonly labelU: number;
  readonly labelV: number;
  readonly baseRgb: RgbColor;
  readonly opacity: number;
  readonly fillDurationMs: number;
}

export interface LayerArtworkData {
  readonly index: number;
  readonly name: string;
  readonly roman: string;
  readonly parallax: number;
  readonly ambientKey?: AmbientKey;
  /** Buffer Uint16 exclusivo de esta capa (0 = transparente). */
  readonly idBuffer: Uint16Array;
  /** Textura RGBA8 (R = id low, G = id high, B = materialIndex, A = 255 si id>0, 0 si vacío). */
  readonly idTextureData: Uint8Array;
  /** Contornos anti-aliased exclusivos de esta capa. */
  readonly linesCanvas: HTMLCanvasElement;
}

export interface BuiltArtwork {
  readonly id: string;
  readonly title: string;
  readonly world: string;
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: number;
  readonly layers: ReadonlyArray<LayerArtworkData>;
  readonly layerByIndex: ReadonlyMap<number, LayerArtworkData>;
  readonly regions: ReadonlyArray<RegionRuntimeMeta>;
  readonly regionById: ReadonlyMap<number, RegionRuntimeMeta>;
  readonly palette: ReadonlyArray<MaterialDef>;
}

export interface ArtworkSummary {
  readonly id: string;
  readonly title: string;
  readonly world: string;
  readonly subtitle: string;
  readonly build: () => BuiltArtwork;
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

export interface LayerProgress extends ProgressCounts {
  readonly layerIndex: number;
  readonly name: string;
  readonly roman: string;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export type ToolMode = 'paint' | 'pan';

export interface AppEvents {
  activeNumberChanged: number;
  layerChanged: number;
  layerCompleted: {
    readonly layerIndex: number;
    readonly name: string;
    readonly roman: string;
  };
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
    readonly layer: number;
    readonly numberId: number;
    readonly materialId: MaterialId;
    readonly areaNorm: number;
    readonly paintedCount: number;
    readonly totalCount: number;
  };
  numberCompleted: {
    readonly numberId: number;
    readonly layer: number;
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
