import { EventBus } from '../core/events';
import type {
  AssemblyDifficultyMode,
  AtmosphereId,
  DioramaPlacementRecord,
  SavedDioramaProgress,
} from '../core/types';
import type {
  AssemblyPieceDef,
  AssemblyStageId,
  AssemblyStageMeta,
  BuiltAssemblyDiorama,
  DioramaAwakeKey,
} from './types';

export interface TrayGroupEntry {
  readonly groupKey: string;
  readonly name: string;
  readonly samplePiece: AssemblyPieceDef;
  readonly remaining: number;
  readonly rotationSymmetric: boolean;
}

export interface DioramaAssemblyEvents {
  selectionChanged: string | null;
  rotationChanged: number;
  modeChanged: AssemblyDifficultyMode;
  stageChanged: AssemblyStageId;
  atmosphereChanged: AtmosphereId;
  piecePlaced: {
    readonly piece: AssemblyPieceDef;
    readonly placedCount: number;
    readonly totalCount: number;
  };
  stageCompleted: AssemblyStageMeta;
  completed: void;
  reset: void;
}

export class DioramaAssemblyState {
  readonly diorama: BuiltAssemblyDiorama;
  readonly events = new EventBus<DioramaAssemblyEvents>();

  private readonly placedSet = new Set<string>();
  private readonly placementLog: DioramaPlacementRecord[] = [];
  private readonly awakeKeysSet = new Set<DioramaAwakeKey>();

  private currentStageId: AssemblyStageId = 1;
  private selectedKey: string | null = null;
  private rotationSteps = 0; // 0, 1, 2, 3 (múltiplos de 90°)
  private mode: AssemblyDifficultyMode = 'relaxed';
  private atmosphereId: AtmosphereId;
  private completedFlag = false;
  private restoredCompletedFlag = false;
  private reducedMotionOverride: boolean | null;

  constructor(
    diorama: BuiltAssemblyDiorama,
    options: {
      atmosphere: AtmosphereId;
      reducedMotionOverride: boolean | null;
    },
  ) {
    this.diorama = diorama;
    this.atmosphereId = options.atmosphere;
    this.reducedMotionOverride = options.reducedMotionOverride;
    this.recomputeStageAndSelection(true);
  }

  get totalCount(): number {
    return this.diorama.pieces.length;
  }

  get placedCount(): number {
    return this.placedSet.size;
  }

  get placedIds(): ReadonlySet<string> {
    return this.placedSet;
  }

  get placements(): ReadonlyArray<DioramaPlacementRecord> {
    return this.placementLog;
  }

  get currentStage(): AssemblyStageId {
    return this.currentStageId;
  }

  get currentStageMeta(): AssemblyStageMeta {
    return (
      this.diorama.stages.find((s) => s.id === this.currentStageId) ??
      this.diorama.stages[this.diorama.stages.length - 1]!
    );
  }

  get selectedGroupKey(): string | null {
    return this.selectedKey;
  }

  get manualRotationSteps(): number {
    return this.rotationSteps;
  }

  get manualRotationRad(): number {
    return (this.rotationSteps % 4) * (Math.PI / 2);
  }

  get difficultyMode(): AssemblyDifficultyMode {
    return this.mode;
  }

  get atmosphere(): AtmosphereId {
    return this.atmosphereId;
  }

  get awakeKeys(): ReadonlySet<DioramaAwakeKey> {
    return this.awakeKeysSet;
  }

  get isCompleted(): boolean {
    return this.completedFlag;
  }

  get wasRestoredCompleted(): boolean {
    return this.restoredCompletedFlag;
  }

  get reducedMotion(): boolean {
    if (this.reducedMotionOverride !== null) return this.reducedMotionOverride;
    return (
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );
  }

  isPlaced(pieceId: string): boolean {
    return this.placedSet.has(pieceId);
  }

  getStageProgress(stageId: AssemblyStageId): { done: number; total: number } {
    let total = 0;
    let done = 0;
    for (const p of this.diorama.pieces) {
      if (p.stage === stageId) {
        total++;
        if (this.placedSet.has(p.id)) done++;
      }
    }
    return { done, total };
  }

  getAvailableTrayGroups(): TrayGroupEntry[] {
    if (this.completedFlag) return [];
    const map = new Map<string, TrayGroupEntry>();
    for (const p of this.diorama.pieces) {
      if (p.stage !== this.currentStageId || this.placedSet.has(p.id)) continue;
      const existing = map.get(p.groupKey);
      if (existing) {
        map.set(p.groupKey, { ...existing, remaining: existing.remaining + 1 });
      } else {
        map.set(p.groupKey, {
          groupKey: p.groupKey,
          name: p.name,
          samplePiece: p,
          remaining: 1,
          rotationSymmetric: p.rotationSymmetric,
        });
      }
    }
    return [...map.values()];
  }

  getPendingPiecesForGroup(groupKey: string): AssemblyPieceDef[] {
    return this.diorama.pieces.filter(
      (p) =>
        p.stage === this.currentStageId &&
        p.groupKey === groupKey &&
        !this.placedSet.has(p.id),
    );
  }

  getCurrentStagePendingPieces(): AssemblyPieceDef[] {
    return this.diorama.pieces.filter(
      (p) => p.stage === this.currentStageId && !this.placedSet.has(p.id),
    );
  }

  selectGroupKey(groupKey: string | null): void {
    if (groupKey === this.selectedKey) return;
    if (groupKey !== null && this.getPendingPiecesForGroup(groupKey).length === 0) return;
    this.selectedKey = groupKey;
    if (this.mode === 'artisan' && groupKey !== null) {
      // Empezar ligeramente girada en modo Artesano si no es simétrica, para que tenga juego real.
      const sample = this.getPendingPiecesForGroup(groupKey)[0];
      if (sample && !sample.rotationSymmetric) {
        this.rotationSteps = (Math.floor(Math.random() * 3) + 1) % 4;
      } else {
        this.rotationSteps = 0;
      }
    } else {
      this.rotationSteps = 0;
    }
    this.events.emit('selectionChanged', this.selectedKey);
    this.events.emit('rotationChanged', this.rotationSteps);
  }

  rotateSelected(delta = 1): void {
    this.rotationSteps = (this.rotationSteps + delta + 40) % 4;
    this.events.emit('rotationChanged', this.rotationSteps);
  }

  /**
   * En modo Relajado, la orientación es siempre automática.
   * En modo Artesano, una pieza asimétrica requiere alinear `manualRotationRad`
   * con `targetRotationY` (tolerancia de ~18°).
   */
  isRotationAligned(piece: AssemblyPieceDef): boolean {
    if (this.mode === 'relaxed' || piece.rotationSymmetric) return true;
    const current = this.manualRotationRad;
    const diff = Math.atan2(
      Math.sin(current - piece.targetRotationY),
      Math.cos(current - piece.targetRotationY),
    );
    return Math.abs(diff) < 0.32;
  }

  canPlacePiece(pieceId: string): { ok: boolean; reason?: 'wrong-stage' | 'already-placed' | 'rotation' | 'wrong-type' } {
    const piece = this.diorama.pieceById.get(pieceId);
    if (!piece) return { ok: false, reason: 'wrong-type' };
    if (this.placedSet.has(piece.id)) return { ok: false, reason: 'already-placed' };
    if (piece.stage !== this.currentStageId) return { ok: false, reason: 'wrong-stage' };
    if (this.selectedKey !== piece.groupKey) return { ok: false, reason: 'wrong-type' };
    if (!this.isRotationAligned(piece)) return { ok: false, reason: 'rotation' };
    return { ok: true };
  }

  setDifficultyMode(mode: AssemblyDifficultyMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'relaxed') {
      this.rotationSteps = 0;
    } else if (this.selectedKey) {
      const sample = this.getPendingPiecesForGroup(this.selectedKey)[0];
      if (sample && !sample.rotationSymmetric) {
        this.rotationSteps = 1;
      }
    }
    this.events.emit('modeChanged', mode);
    this.events.emit('rotationChanged', this.rotationSteps);
  }

  setAtmosphere(atm: AtmosphereId): void {
    if (this.atmosphereId === atm) return;
    this.atmosphereId = atm;
    this.events.emit('atmosphereChanged', atm);
  }

  setReducedMotionOverride(value: boolean | null): void {
    this.reducedMotionOverride = value;
  }

  placePiece(pieceId: string, nowMs: number): boolean {
    const check = this.canPlacePiece(pieceId);
    if (!check.ok) return false;
    const piece = this.diorama.pieceById.get(pieceId)!;

    this.placedSet.add(piece.id);
    this.placementLog.push({ timestampMs: Math.round(nowMs), pieceId: piece.id });

    this.events.emit('piecePlaced', {
      piece,
      placedCount: this.placedSet.size,
      totalCount: this.totalCount,
    });

    const stageProg = this.getStageProgress(this.currentStageId);
    if (stageProg.done >= stageProg.total) {
      const meta = this.currentStageMeta;
      this.awakeKeysSet.add(meta.awakeKey);
      this.events.emit('stageCompleted', meta);
    }

    if (this.placedSet.size >= this.totalCount) {
      this.completedFlag = true;
      this.restoredCompletedFlag = false;
      this.selectedKey = null;
      for (const s of this.diorama.stages) {
        this.awakeKeysSet.add(s.awakeKey);
      }
      this.events.emit('selectionChanged', null);
      this.events.emit('completed', undefined);
      return true;
    }

    const prevStage = this.currentStageId;
    this.recomputeStageAndSelection(false);
    if (this.currentStageId !== prevStage) {
      this.events.emit('stageChanged', this.currentStageId);
    }
    return true;
  }

  private recomputeStageAndSelection(silent: boolean): void {
    for (const s of this.diorama.stages) {
      const prog = this.getStageProgress(s.id);
      if (prog.done < prog.total) {
        this.currentStageId = s.id;
        break;
      }
    }

    const tray = this.getAvailableTrayGroups();
    const stillValid = tray.some((t) => t.groupKey === this.selectedKey);
    if (!stillValid) {
      this.selectedKey = tray[0]?.groupKey ?? null;
      if (this.mode === 'artisan' && this.selectedKey) {
        const sample = this.getPendingPiecesForGroup(this.selectedKey)[0];
        this.rotationSteps = sample && !sample.rotationSymmetric ? 1 : 0;
      } else {
        this.rotationSteps = 0;
      }
      if (!silent) {
        this.events.emit('selectionChanged', this.selectedKey);
        this.events.emit('rotationChanged', this.rotationSteps);
      }
    }
  }

  restoreFromProgress(saved: SavedDioramaProgress): void {
    this.placedSet.clear();
    this.placementLog.length = 0;
    this.awakeKeysSet.clear();
    this.mode = saved.difficultyMode;

    for (const rec of saved.placements) {
      const piece = this.diorama.pieceById.get(rec.pieceId);
      if (!piece || this.placedSet.has(piece.id)) continue;
      this.placedSet.add(piece.id);
      this.placementLog.push(rec);
    }

    for (const s of this.diorama.stages) {
      const prog = this.getStageProgress(s.id);
      if (prog.done >= prog.total) {
        this.awakeKeysSet.add(s.awakeKey);
      }
    }

    this.completedFlag = this.placedSet.size >= this.totalCount;
    this.restoredCompletedFlag = this.completedFlag;
    if (this.completedFlag) {
      this.selectedKey = null;
      for (const s of this.diorama.stages) this.awakeKeysSet.add(s.awakeKey);
    } else {
      this.recomputeStageAndSelection(true);
    }
  }

  reset(): void {
    this.placedSet.clear();
    this.placementLog.length = 0;
    this.awakeKeysSet.clear();
    this.completedFlag = false;
    this.restoredCompletedFlag = false;
    this.currentStageId = 1;
    this.rotationSteps = 0;
    this.selectedKey = null;
    this.recomputeStageAndSelection(true);
    this.events.emit('reset', undefined);
    this.events.emit('stageChanged', this.currentStageId);
    this.events.emit('selectionChanged', this.selectedKey);
    this.events.emit('rotationChanged', this.rotationSteps);
  }

  dispose(): void {
    this.placedSet.clear();
    this.awakeKeysSet.clear();
  }
}
