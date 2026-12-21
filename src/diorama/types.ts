import type * as THREE from 'three';

import type { AssemblySoundMaterial, SoundEngine } from '../audio/soundEngine';
import type { StorageService } from '../core/storage';
import type {
  AssemblyDifficultyMode,
  AtmosphereId,
  UiTheme,
  UnlockData,
  UserPreferences,
} from '../core/types';

export type AssemblyStageId = 1 | 2 | 3 | 4 | 5;

export type DioramaAwakeKey = 'sea' | 'terrace' | 'village' | 'windmill' | 'life';

export interface AssemblyStageMeta {
  readonly id: AssemblyStageId;
  readonly title: string;
  readonly subtitle: string;
  readonly awakeKey: DioramaAwakeKey;
  readonly awakeToast: string;
}

export interface AssemblyPieceDef {
  readonly id: string;
  /** Identificador de tipo visual: piezas con el mismo groupKey comparten miniatura y encaje. */
  readonly groupKey: string;
  readonly name: string;
  readonly stage: AssemblyStageId;
  readonly soundMaterial: AssemblySoundMaterial;
  readonly targetPosition: readonly [number, number, number];
  readonly targetRotationY: number;
  /** Si es true, cualquier rotación de 90° encaja visualmente igual (ej. cúpulas, árboles). */
  readonly rotationSymmetric: boolean;
  /** Dirección normalizada preferida para enfocar con la Brújula (G). */
  readonly idealViewDir: readonly [number, number, number];
  readonly focusDistance: number;
  /** Soporte futuro opcional para piezas cargadas desde archivos `.glb` externos (Opción C). */
  readonly glbUrl?: string;
  readonly glbNodeName?: string;
  /** Construye el THREE.Group autocontenido de la pieza en origen local. */
  readonly buildMesh: () => THREE.Group;
  /** Offset opcional del punto de enfoque de partículas / brújula respecto al origen de la pieza. */
  readonly anchorOffset?: readonly [number, number, number];
}

export interface DioramaAtmospherePreset {
  readonly id: AtmosphereId;
  readonly skyTopHex: string;
  readonly skyBottomHex: string;
  readonly fogHex: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly sunColor: string;
  readonly sunIntensity: number;
  readonly sunPosition: readonly [number, number, number];
  readonly hemiSkyColor: string;
  readonly hemiGroundColor: string;
  readonly hemiIntensity: number;
  readonly ambientColor: string;
  readonly ambientIntensity: number;
  readonly fillLightColor: string;
  readonly fillLightIntensity: number;
  readonly pedestalHex: string;
  readonly lanternEmissiveIntensity: number;
  readonly lanternPointIntensity: number;
}

export interface BuiltAssemblyDiorama {
  readonly id: string;
  readonly stages: ReadonlyArray<AssemblyStageMeta>;
  readonly pieces: ReadonlyArray<AssemblyPieceDef>;
  readonly pieceById: ReadonlyMap<string, AssemblyPieceDef>;
  readonly root: THREE.Group;
  readonly pedestalMaterial: THREE.MeshStandardMaterial;
  readonly lanternGlowMaterial: THREE.MeshStandardMaterial;
  readonly lanternLights: ReadonlyArray<{
    readonly light: THREE.PointLight;
    readonly halo?: THREE.Sprite;
    readonly pieceId: string;
  }>;
  readonly updateWaterTime?: (timeSec: number) => void;
  readonly updateAmbient: (
    timeSec: number,
    dtSec: number,
    placedIds: ReadonlySet<string>,
    awakeKeys: ReadonlySet<DioramaAwakeKey>,
    reducedMotion: boolean,
    atmosphere: DioramaAtmospherePreset,
    pieceGroups: ReadonlyMap<string, THREE.Group>,
  ) => void;
  readonly dispose: () => void;
}

export interface DioramaSessionCallbacks {
  readonly onExitToMenu: (tab: 'diorama' | 'achievements') => void;
  readonly onToggleMute: () => boolean;
  readonly onToggleTheme: () => UiTheme;
  readonly onSelectAtmosphere: (atmosphere: AtmosphereId) => void;
  readonly onUnlockPreviewAtmospheres: () => void;
  readonly onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  readonly onExportBackup: () => void;
  readonly onImportBackup: (file: File) => void;
  readonly onDioramaCompleted: (dioramaId: string, title: string, firstTime: boolean) => void;
}

export interface DioramaSessionOptions {
  readonly container: HTMLElement;
  readonly dioramaId: string;
  readonly storage: StorageService;
  readonly sound: SoundEngine;
  readonly prefs: UserPreferences;
  readonly unlocks: UnlockData;
  readonly callbacks: DioramaSessionCallbacks;
}

export interface DioramaSessionHandle {
  readonly dioramaId: string;
  readonly pause: () => void;
  readonly resume: () => void;
  readonly resize: () => void;
  readonly syncPreferences: (prefs: UserPreferences) => void;
  readonly syncUnlocks: (unlocks: UnlockData) => void;
  readonly syncMute: (muted: boolean) => void;
  readonly flushSave: () => void;
  readonly dispose: () => void;
}

export type { AssemblyDifficultyMode };
