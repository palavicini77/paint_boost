import type { SoundEngine } from '../audio/soundEngine';
import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import type { RegionIdMap } from './idMap';
import type { NumbersOverlay } from './numbersOverlay';

interface ActivePointer {
  x: number;
  y: number;
}

export interface PainterCallbacks {
  readonly onToggleMute: () => void;
  readonly onTriggerCompass: () => void;
  readonly onNextVisibleColor: () => void;
  readonly onReframe: () => void;
  readonly onEyedropperPick: (numberId: number) => void;
  readonly isOverlayOpen?: () => boolean;
}

interface PendingTouchPaint {
  pointerId: number;
  x: number;
  y: number;
  timerId: number;
}

/**
 * Controlador unificado de entrada (Pointer Events + rueda + atajos de teclado).
 * Incluye cuentagotas (`Alt + clic`), selección de área (`Z`), micro-aviso al
 * tocar otro número y arrastre fluido interpolado.
 */
export class PaintController {
  private readonly target: HTMLElement;
  private state: PaintState;
  private readonly camera: Camera2D;
  private idMap: RegionIdMap;
  private readonly overlay: NumbersOverlay;
  private readonly sound: SoundEngine;
  private readonly callbacks: PainterCallbacks;

  private pointerUvValue: [number, number] = [0.5, 0.5];
  private pointerNormValue: [number, number] = [0.5, 0.5];
  private readonly activePointers = new Map<number, ActivePointer>();
  private spacePressed = false;
  private activeGesture: 'none' | 'paint' | 'pan' | 'pinch' | 'boxZoom' = 'none';
  private lastPaintPoint: ActivePointer | null = null;
  private lastPanPoint: ActivePointer | null = null;
  private boxStartPoint: ActivePointer | null = null;
  private lastPinchDistance = 0;
  private lastPinchMid: ActivePointer | null = null;
  private pendingTouchPaint: PendingTouchPaint | null = null;
  private lastIdleTap: { x: number; y: number; timeMs: number } | null = null;

  constructor(
    target: HTMLElement,
    state: PaintState,
    camera: Camera2D,
    idMap: RegionIdMap,
    overlay: NumbersOverlay,
    sound: SoundEngine,
    callbacks: PainterCallbacks,
  ) {
    this.target = target;
    this.state = state;
    this.camera = camera;
    this.idMap = idMap;
    this.overlay = overlay;
    this.sound = sound;
    this.callbacks = callbacks;

    this.bindEvents();
  }

  setContext(state: PaintState, idMap: RegionIdMap): void {
    this.state = state;
    this.idMap = idMap;
    this.clearPendingTouchPaint();
    this.activeGesture = 'none';
    this.lastPaintPoint = null;
    this.lastPanPoint = null;
    this.boxStartPoint = null;
    this.overlay.setSelectionBox(null);
    this.activePointers.clear();
  }

  private clearPendingTouchPaint(): void {
    if (this.pendingTouchPaint !== null) {
      window.clearTimeout(this.pendingTouchPaint.timerId);
      this.pendingTouchPaint = null;
    }
  }

  private commitPendingTouchPaint(): void {
    if (this.pendingTouchPaint === null) return;
    const pending = this.pendingTouchPaint;
    this.pendingTouchPaint = null;
    window.clearTimeout(pending.timerId);
    if (this.activePointers.size >= 2 || this.activeGesture !== 'paint') return;
    const nowMs = performance.now();
    this.lastPaintPoint = { x: pending.x, y: pending.y };
    if (!this.state.isCompleted && !this.state.timelapseActive) {
      this.overlay.addTrailPoint(
        pending.x,
        pending.y,
        this.getColorHex(this.state.activeNumberId),
        nowMs,
      );
      this.tryPaintAtScreen(pending.x, pending.y, nowMs, true);
    }
  }

  get pointerUv(): readonly [number, number] {
    return this.pointerUvValue;
  }

  get pointerNorm(): readonly [number, number] {
    return this.pointerNormValue;
  }

  private getLocalCoords(event: PointerEvent | WheelEvent): {
    x: number;
    y: number;
    normX: number;
    normY: number;
  } {
    const rect = this.target.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return {
      x,
      y,
      normX: rect.width > 0 ? x / rect.width : 0.5,
      normY: rect.height > 0 ? y / rect.height : 0.5,
    };
  }

  private getColorHex(numberId: number): string {
    const color = this.state.artwork.palette.find((c) => c.numberId === numberId);
    return color?.hex ?? '#1E6FA8';
  }

  private tryPaintAtScreen(x: number, y: number, nowMs: number, isClick: boolean): boolean {
    if (this.state.timelapseActive || this.state.isCompleted) return false;
    const uv = this.camera.screenToArtworkUv(x, y);
    const hit = this.idMap.hitTest(uv.u, uv.v);

    if (hit.regionId > 0) {
      const painted = this.state.paintRegion(hit.regionId, hit.sampleU, hit.sampleV, nowMs);
      if (isClick && !painted) {
        const meta = this.state.artwork.regionById.get(hit.regionId);
        const alreadyPainted = this.state.isRegionPainted(hit.regionId);
        if (!alreadyPainted && meta && meta.numberId !== this.state.activeNumberId) {
          this.overlay.addWrongNumberHint(
            x,
            y,
            meta.numberId,
            this.getColorHex(meta.numberId),
            nowMs,
          );
        } else if (alreadyPainted) {
          this.handlePotentialDoubleTap(x, y, nowMs);
        }
      } else if (isClick && painted) {
        this.lastIdleTap = null;
      }
      return painted;
    }

    if (isClick) {
      this.handlePotentialDoubleTap(x, y, nowMs);
    }
    return false;
  }

  private handlePotentialDoubleTap(x: number, y: number, nowMs: number): void {
    const prev = this.lastIdleTap;
    if (prev && nowMs - prev.timeMs <= 320 && Math.hypot(x - prev.x, y - prev.y) <= 26) {
      this.lastIdleTap = null;
      if (this.camera.relativeZoom < 2.1) {
        const targetRel = Math.min(this.camera.maxRelativeZoom * 0.48, 3.4);
        this.camera.zoomAtScreenPoint(this.camera.baseFitZoom * targetRel, x, y);
      } else {
        this.callbacks.onReframe();
      }
      return;
    }
    this.lastIdleTap = { x, y, timeMs: nowMs };
  }

  private paintInterpolated(from: ActivePointer, to: ActivePointer, nowMs: number): void {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 3));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = from.x + (to.x - from.x) * t;
      const sy = from.y + (to.y - from.y) * t;
      this.tryPaintAtScreen(sx, sy, nowMs, false);
    }
  }

  private bindEvents(): void {
    this.target.addEventListener('pointerdown', (event) => {
      this.sound.unlock();
      const pt = this.getLocalCoords(event);
      this.target.setPointerCapture(event.pointerId);
      this.activePointers.set(event.pointerId, { x: pt.x, y: pt.y });

      this.pointerNormValue = [pt.normX, pt.normY];
      const uv = this.camera.screenToArtworkUv(pt.x, pt.y);
      this.pointerUvValue = [uv.u, uv.v];

      if (this.activePointers.size === 2) {
        this.clearPendingTouchPaint();
        const pts = [...this.activePointers.values()];
        const p0 = pts[0];
        const p1 = pts[1];
        if (p0 && p1) {
          this.activeGesture = 'pinch';
          this.lastPinchDistance = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          this.lastPinchMid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
        }
        this.lastPaintPoint = null;
        this.boxStartPoint = null;
        this.overlay.setSelectionBox(null);
        return;
      }

      // Cuentagotas rápido: Alt + clic selecciona el color de la región bajo el cursor.
      if (event.altKey && !this.state.timelapseActive) {
        const hit = this.idMap.hitTest(uv.u, uv.v);
        if (hit.regionId > 0) {
          const meta = this.state.artwork.regionById.get(hit.regionId);
          if (meta) {
            this.state.setActiveNumber(meta.numberId);
            this.state.setToolMode('paint');
            this.callbacks.onEyedropperPick(meta.numberId);
          }
        }
        this.activeGesture = 'none';
        return;
      }

      const wantsPan =
        event.button === 1 ||
        event.button === 2 ||
        this.spacePressed ||
        this.state.toolMode === 'pan' ||
        this.state.timelapseActive;

      if (wantsPan) {
        this.activeGesture = 'pan';
        this.lastPanPoint = { x: pt.x, y: pt.y };
        this.target.classList.add('is-panning');
      } else if (this.state.toolMode === 'boxZoom') {
        this.activeGesture = 'boxZoom';
        this.boxStartPoint = { x: pt.x, y: pt.y };
        this.overlay.setSelectionBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
      } else {
        this.activeGesture = 'paint';
        if (event.pointerType === 'touch') {
          this.clearPendingTouchPaint();
          const timerId = window.setTimeout(() => {
            this.commitPendingTouchPaint();
          }, 60);
          this.pendingTouchPaint = {
            pointerId: event.pointerId,
            x: pt.x,
            y: pt.y,
            timerId,
          };
          this.lastPaintPoint = null;
        } else {
          this.lastPaintPoint = { x: pt.x, y: pt.y };
          const nowMs = performance.now();
          if (!this.state.isCompleted) {
            this.overlay.addTrailPoint(pt.x, pt.y, this.getColorHex(this.state.activeNumberId), nowMs);
            this.tryPaintAtScreen(pt.x, pt.y, nowMs, true);
          }
        }
      }
    });

    this.target.addEventListener('pointermove', (event) => {
      const pt = this.getLocalCoords(event);
      this.pointerNormValue = [pt.normX, pt.normY];
      const uv = this.camera.screenToArtworkUv(pt.x, pt.y);
      this.pointerUvValue = [uv.u, uv.v];

      if (!this.activePointers.has(event.pointerId)) return;
      this.activePointers.set(event.pointerId, { x: pt.x, y: pt.y });

      if (this.activeGesture === 'pinch' && this.activePointers.size >= 2) {
        const pts = [...this.activePointers.values()];
        const p0 = pts[0];
        const p1 = pts[1];
        if (p0 && p1 && this.lastPinchDistance > 0 && this.lastPinchMid) {
          const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          const mid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
          const scale = dist / this.lastPinchDistance;
          this.camera.panByScreenDelta(mid.x - this.lastPinchMid.x, mid.y - this.lastPinchMid.y);
          this.camera.zoomByFactor(scale, mid.x, mid.y);
          this.lastPinchDistance = dist;
          this.lastPinchMid = mid;
        }
        return;
      }

      if (this.activeGesture === 'pan' && this.lastPanPoint) {
        this.camera.panByScreenDelta(pt.x - this.lastPanPoint.x, pt.y - this.lastPanPoint.y);
        this.lastPanPoint = { x: pt.x, y: pt.y };
        return;
      }

      if (this.activeGesture === 'boxZoom' && this.boxStartPoint) {
        const x = Math.min(this.boxStartPoint.x, pt.x);
        const y = Math.min(this.boxStartPoint.y, pt.y);
        const w = Math.abs(pt.x - this.boxStartPoint.x);
        const h = Math.abs(pt.y - this.boxStartPoint.y);
        this.overlay.setSelectionBox({ x, y, w, h });
        return;
      }

      if (this.activeGesture === 'paint') {
        if (this.pendingTouchPaint && this.pendingTouchPaint.pointerId === event.pointerId) {
          const moved = Math.hypot(
            pt.x - this.pendingTouchPaint.x,
            pt.y - this.pendingTouchPaint.y,
          );
          if (moved <= 8) return;
          this.commitPendingTouchPaint();
        }
        if (this.lastPaintPoint) {
          const nowMs = performance.now();
          if (!this.state.isCompleted && !this.state.timelapseActive) {
            this.overlay.addTrailPoint(pt.x, pt.y, this.getColorHex(this.state.activeNumberId), nowMs);
            this.paintInterpolated(this.lastPaintPoint, { x: pt.x, y: pt.y }, nowMs);
          }
          this.lastPaintPoint = { x: pt.x, y: pt.y };
        }
      }
    });

    const endPointer = (event: PointerEvent): void => {
      const pt = this.getLocalCoords(event);

      if (
        this.pendingTouchPaint &&
        this.pendingTouchPaint.pointerId === event.pointerId
      ) {
        if (event.type === 'pointerup' && this.activePointers.size === 1) {
          this.commitPendingTouchPaint();
        } else {
          this.clearPendingTouchPaint();
        }
      }

      if (this.activeGesture === 'boxZoom' && this.boxStartPoint) {
        const minX = Math.min(this.boxStartPoint.x, pt.x);
        const maxX = Math.max(this.boxStartPoint.x, pt.x);
        const minY = Math.min(this.boxStartPoint.y, pt.y);
        const maxY = Math.max(this.boxStartPoint.y, pt.y);
        this.overlay.setSelectionBox(null);
        this.boxStartPoint = null;

        if (maxX - minX >= 18 && maxY - minY >= 18) {
          const tl = this.camera.screenToArtworkUv(minX, minY);
          const br = this.camera.screenToArtworkUv(maxX, maxY);
          const minU = Math.max(0, Math.min(1, tl.u));
          const minV = Math.max(0, Math.min(1, tl.v));
          const maxU = Math.max(0, Math.min(1, br.u));
          const maxV = Math.max(0, Math.min(1, br.v));
          if (maxU - minU > 0.03 && maxV - minV > 0.03) {
            this.state.setFocusRect({ minU, minV, maxU, maxV, label: 'Área seleccionada' });
            this.state.setFilterPaletteToView(true);
            this.camera.focusOnRect(minU, minV, maxU, maxV, 0.06);
          }
        }
        this.state.setToolMode('paint');
      }

      this.activePointers.delete(event.pointerId);
      if (this.target.hasPointerCapture(event.pointerId)) {
        this.target.releasePointerCapture(event.pointerId);
      }

      if (this.activePointers.size < 2 && this.activeGesture === 'pinch') {
        this.activeGesture = 'none';
        this.lastPinchDistance = 0;
        this.lastPinchMid = null;
      }

      if (this.activeGesture === 'pan') {
        const nowMs = performance.now();
        this.handlePotentialDoubleTap(pt.x, pt.y, nowMs);
      }

      if (this.activePointers.size === 0) {
        this.activeGesture = 'none';
        this.lastPaintPoint = null;
        this.lastPanPoint = null;
        this.target.classList.remove('is-panning');
      }
    };

    this.target.addEventListener('pointerup', endPointer);
    this.target.addEventListener('pointercancel', endPointer);

    this.target.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    this.target.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const pt = this.getLocalCoords(event);
        const factor = Math.exp(-event.deltaY * 0.0014);
        this.camera.zoomByFactor(factor, pt.x, pt.y);
      },
      { passive: false },
    );

    window.addEventListener('keydown', (event) => {
      if (this.callbacks.isOverlayOpen?.()) {
        return;
      }
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      this.sound.unlock();

      if (event.code === 'Space') {
        this.spacePressed = true;
        this.target.classList.add('is-pan-ready');
        event.preventDefault();
        return;
      }

      const key = event.key.toLowerCase();
      if (key >= '1' && key <= '9') {
        this.state.setActiveNumber(Number(key));
        return;
      }

      if (key === 'r') {
        this.callbacks.onReframe();
        return;
      }

      if (key === 'z') {
        this.state.setToolMode(this.state.toolMode === 'boxZoom' ? 'paint' : 'boxZoom');
        return;
      }

      if (key === 'g') {
        this.callbacks.onTriggerCompass();
        return;
      }

      if (key === 'n') {
        this.callbacks.onNextVisibleColor();
        return;
      }

      if (key === '+' || key === '=') {
        this.camera.zoomByFactor(1.2);
        return;
      }

      if (key === '-' || key === '_') {
        this.camera.zoomByFactor(1 / 1.2);
        return;
      }

      if (key === 'h') {
        this.state.toggleHudVisible();
        return;
      }

      if (key === 'm') {
        this.callbacks.onToggleMute();
      }
    });

    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space') {
        this.spacePressed = false;
        this.target.classList.remove('is-pan-ready');
      }
    });
  }
}
