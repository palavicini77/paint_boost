import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import type { RegionIdMap } from './idMap';
import type { NumbersOverlay } from './numbersOverlay';

interface ActivePointer {
  x: number;
  y: number;
}

/**
 * Controlador unificado de entrada (Pointer Events + rueda + atajos de teclado).
 * Soporta clic, arrastre fluido interpolado, paneo, zoom hacia el cursor y pellizco táctil.
 */
export class PaintController {
  private readonly target: HTMLElement;
  private readonly state: PaintState;
  private readonly camera: Camera2D;
  private readonly idMap: RegionIdMap;
  private readonly overlay: NumbersOverlay;

  private pointerUvValue: [number, number] = [0.5, 0.5];
  private readonly activePointers = new Map<number, ActivePointer>();
  private spacePressed = false;
  private activeGesture: 'none' | 'paint' | 'pan' | 'pinch' = 'none';
  private lastPaintPoint: ActivePointer | null = null;
  private lastPanPoint: ActivePointer | null = null;
  private lastPinchDistance = 0;
  private lastPinchMid: ActivePointer | null = null;

  constructor(
    target: HTMLElement,
    state: PaintState,
    camera: Camera2D,
    idMap: RegionIdMap,
    overlay: NumbersOverlay,
  ) {
    this.target = target;
    this.state = state;
    this.camera = camera;
    this.idMap = idMap;
    this.overlay = overlay;

    this.bindEvents();
  }

  get pointerUv(): readonly [number, number] {
    return this.pointerUvValue;
  }

  private getLocalCoords(event: PointerEvent | WheelEvent): ActivePointer {
    const rect = this.target.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  private getActiveColorHex(): string {
    const mat = this.state.artwork.palette.find((m) => m.numberId === this.state.activeNumberId);
    return mat?.baseHex ?? '#1E6FA8';
  }

  private tryPaintAtScreen(x: number, y: number, nowMs: number): void {
    const uv = this.camera.screenToArtworkUv(x, y);
    const regionId = this.idMap.hitTest(uv.u, uv.v);
    if (regionId > 0) {
      this.state.paintRegion(regionId, uv.u, uv.v, nowMs);
    }
  }

  private paintInterpolated(from: ActivePointer, to: ActivePointer, nowMs: number): void {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 3));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = from.x + (to.x - from.x) * t;
      const sy = from.y + (to.y - from.y) * t;
      this.tryPaintAtScreen(sx, sy, nowMs);
    }
  }

  private bindEvents(): void {
    this.target.addEventListener('pointerdown', (event) => {
      const pt = this.getLocalCoords(event);
      this.target.setPointerCapture(event.pointerId);
      this.activePointers.set(event.pointerId, pt);

      const uv = this.camera.screenToArtworkUv(pt.x, pt.y);
      this.pointerUvValue = [uv.u, uv.v];

      if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const p0 = pts[0];
        const p1 = pts[1];
        if (p0 && p1) {
          this.activeGesture = 'pinch';
          this.lastPinchDistance = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          this.lastPinchMid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
        }
        this.lastPaintPoint = null;
        return;
      }

      const wantsPan =
        event.button === 1 ||
        event.button === 2 ||
        this.spacePressed ||
        this.state.toolMode === 'pan';

      if (wantsPan) {
        this.activeGesture = 'pan';
        this.lastPanPoint = pt;
        this.target.classList.add('is-panning');
      } else {
        this.activeGesture = 'paint';
        this.lastPaintPoint = pt;
        const nowMs = performance.now();
        this.overlay.addTrailPoint(pt.x, pt.y, this.getActiveColorHex(), nowMs);
        this.tryPaintAtScreen(pt.x, pt.y, nowMs);
      }
    });

    this.target.addEventListener('pointermove', (event) => {
      const pt = this.getLocalCoords(event);
      const uv = this.camera.screenToArtworkUv(pt.x, pt.y);
      this.pointerUvValue = [uv.u, uv.v];

      if (!this.activePointers.has(event.pointerId)) return;
      this.activePointers.set(event.pointerId, pt);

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
        this.lastPanPoint = pt;
        return;
      }

      if (this.activeGesture === 'paint' && this.lastPaintPoint) {
        const nowMs = performance.now();
        this.overlay.addTrailPoint(pt.x, pt.y, this.getActiveColorHex(), nowMs);
        this.paintInterpolated(this.lastPaintPoint, pt, nowMs);
        this.lastPaintPoint = pt;
      }
    });

    const endPointer = (event: PointerEvent): void => {
      this.activePointers.delete(event.pointerId);
      if (this.target.hasPointerCapture(event.pointerId)) {
        this.target.releasePointerCapture(event.pointerId);
      }

      if (this.activePointers.size < 2 && this.activeGesture === 'pinch') {
        this.activeGesture = 'none';
        this.lastPinchDistance = 0;
        this.lastPinchMid = null;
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
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (event.code === 'Space') {
        this.spacePressed = true;
        this.target.classList.add('is-pan-ready');
        event.preventDefault();
        return;
      }

      const key = event.key.toLowerCase();
      if (key >= '1' && key <= '9') {
        const num = Number(key);
        this.state.setActiveNumber(num);
        return;
      }

      if (key === 'r') {
        this.camera.reframe();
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
