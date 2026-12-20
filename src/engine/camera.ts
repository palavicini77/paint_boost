import type { CameraState } from '../core/types';

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Cámara 2D con amortiguación exponencial independiente del framerate.
 * `zoom` representa la altura en píxeles CSS que ocupa la obra en pantalla.
 */
export class Camera2D {
  private artworkAspectValue: number;

  private viewportW = 1280;
  private viewportH = 720;
  private fitZoom = 600;
  private minZoom = 240;
  private maxRelativeZoomValue = 9.0;
  private maxZoom = 5400;

  private current: CameraState = { x: 0.5, y: 0.5, zoom: 600 };
  private target: CameraState = { x: 0.5, y: 0.5, zoom: 600 };

  constructor(artworkAspect: number) {
    this.artworkAspectValue = artworkAspect;
  }

  get artworkAspect(): number {
    return this.artworkAspectValue;
  }

  setArtworkAspect(aspect: number): void {
    this.artworkAspectValue = aspect;
    this.setViewport(this.viewportW, this.viewportH, true);
  }

  get state(): Readonly<CameraState> {
    return this.current;
  }

  get relativeZoom(): number {
    return this.fitZoom > 0 ? this.current.zoom / this.fitZoom : 1;
  }

  get maxRelativeZoom(): number {
    return this.maxRelativeZoomValue;
  }

  setMaxRelativeZoom(val: number): void {
    this.maxRelativeZoomValue = Math.max(4, val);
    this.maxZoom = this.fitZoom * this.maxRelativeZoomValue;
    this.target.zoom = clamp(this.target.zoom, this.minZoom, this.maxZoom);
    this.current.zoom = clamp(this.current.zoom, this.minZoom, this.maxZoom);
  }

  get baseFitZoom(): number {
    return this.fitZoom;
  }

  setViewport(width: number, height: number, snapIfFirst = false): void {
    const prevFit = this.fitZoom;
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);

    // Reservamos aire para barra superior y el riel lateral derecho slim.
    const usableW = Math.max(200, this.viewportW - (this.viewportW > 680 ? 124 : 32));
    const usableH = Math.max(200, this.viewportH - (this.viewportW > 680 ? 116 : 152));
    const heightForW = usableW / this.artworkAspect;
    this.fitZoom = Math.max(180, Math.min(usableH, heightForW));
    this.minZoom = this.fitZoom * 0.65;
    this.maxZoom = this.fitZoom * this.maxRelativeZoomValue;

    if (snapIfFirst || prevFit <= 0) {
      this.reframe(true);
    } else {
      const ratio = this.fitZoom / prevFit;
      this.target.zoom = clamp(this.target.zoom * ratio, this.minZoom, this.maxZoom);
      this.current.zoom = clamp(this.current.zoom * ratio, this.minZoom, this.maxZoom);
      this.clampTargetCenter();
    }
  }

  reframe(immediate = false): void {
    this.target.x = 0.5;
    this.target.y = 0.52;
    this.target.zoom = this.fitZoom;
    if (immediate) {
      this.current.x = this.target.x;
      this.current.y = this.target.y;
      this.current.zoom = this.target.zoom;
    }
  }

  zoomByFactor(factor: number, screenX = this.viewportW * 0.5, screenY = this.viewportH * 0.5): void {
    const nextZoom = clamp(this.target.zoom * factor, this.minZoom, this.maxZoom);
    this.zoomAtScreenPoint(nextZoom, screenX, screenY);
  }

  zoomAtScreenPoint(nextZoom: number, screenX: number, screenY: number): void {
    const clampedZoom = clamp(nextZoom, this.minZoom, this.maxZoom);
    const anchorBefore = this.screenToArtworkUvWith(screenX, screenY, this.target);

    this.target.zoom = clampedZoom;

    const centeredX = screenX - this.viewportW * 0.5;
    const centeredY = screenY - this.viewportH * 0.5;
    const artworkW = clampedZoom * this.artworkAspect;
    this.target.x = anchorBefore.u - centeredX / artworkW;
    this.target.y = anchorBefore.v - centeredY / clampedZoom;

    this.clampTargetCenter();
  }

  panByScreenDelta(dx: number, dy: number): void {
    const artworkW = this.target.zoom * this.artworkAspect;
    this.target.x -= dx / Math.max(1, artworkW);
    this.target.y -= dy / Math.max(1, this.target.zoom);
    this.clampTargetCenter();
  }

  /**
   * Enfoca suavemente un punto UV (ej. región guiada por la brújula).
   */
  focusOnArtworkUv(u: number, v: number, minRelativeZoom = 1.65): void {
    const desiredZoom = Math.max(this.target.zoom, this.fitZoom * minRelativeZoom);
    this.target.zoom = clamp(desiredZoom, this.minZoom, this.maxZoom);
    this.target.x = u;
    this.target.y = v;
    this.clampTargetCenter();
  }

  /**
   * Encuadra exactamente un rectángulo UV (bloque sugerido 3×2 o recuadro libre).
   */
  focusOnRect(minU: number, minV: number, maxU: number, maxV: number, paddingRatio = 0.08): void {
    const spanU = Math.max(0.05, maxU - minU);
    const spanV = Math.max(0.05, maxV - minV);
    const availW = Math.max(200, this.viewportW - (this.viewportW > 680 ? 150 : 36));
    const availH = Math.max(200, this.viewportH - (this.viewportW > 680 ? 140 : 168));

    const zoomForW = availW / (spanU * this.artworkAspect * (1 + paddingRatio * 2));
    const zoomForH = availH / (spanV * (1 + paddingRatio * 2));
    const nextZoom = clamp(Math.min(zoomForW, zoomForH), this.minZoom, this.maxZoom);

    this.target.zoom = nextZoom;
    this.target.x = (minU + maxU) * 0.5;
    this.target.y = (minV + maxV) * 0.5;
    this.clampTargetCenter();
  }

  /**
   * Rectángulo UV actualmente visible dentro del viewport, acotado a [0..1].
   */
  getVisibleArtworkRect(): { minU: number; minV: number; maxU: number; maxV: number } {
    const tl = this.screenToArtworkUv(0, 0);
    const br = this.screenToArtworkUv(this.viewportW, this.viewportH);
    return {
      minU: clamp(tl.u, 0, 1),
      minV: clamp(tl.v, 0, 1),
      maxU: clamp(br.u, 0, 1),
      maxV: clamp(br.v, 0, 1),
    };
  }

  update(dtSec: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.current.x = this.target.x;
      this.current.y = this.target.y;
      this.current.zoom = this.target.zoom;
      return;
    }
    const alpha = 1 - Math.exp(-14 * Math.min(dtSec, 0.05));
    this.current.x += (this.target.x - this.current.x) * alpha;
    this.current.y += (this.target.y - this.current.y) * alpha;
    this.current.zoom += (this.target.zoom - this.current.zoom) * alpha;
  }

  screenToArtworkUv(screenX: number, screenY: number): { u: number; v: number } {
    return this.screenToArtworkUvWith(screenX, screenY, this.current);
  }

  artworkUvToScreen(u: number, v: number): { x: number; y: number } {
    const artworkH = this.current.zoom;
    const artworkW = artworkH * this.artworkAspect;
    return {
      x: this.viewportW * 0.5 + (u - this.current.x) * artworkW,
      y: this.viewportH * 0.5 + (v - this.current.y) * artworkH,
    };
  }

  private screenToArtworkUvWith(
    screenX: number,
    screenY: number,
    state: CameraState,
  ): { u: number; v: number } {
    const artworkH = Math.max(1, state.zoom);
    const artworkW = artworkH * this.artworkAspect;
    const centeredX = screenX - this.viewportW * 0.5;
    const centeredY = screenY - this.viewportH * 0.5;
    return {
      u: state.x + centeredX / artworkW,
      v: state.y + centeredY / artworkH,
    };
  }

  private clampTargetCenter(): void {
    // Permitir margen cómodo alrededor de la lámina sin perderla fuera de vista.
    const margin = 0.28;
    this.target.x = clamp(this.target.x, -margin, 1 + margin);
    this.target.y = clamp(this.target.y, -margin, 1 + margin);
  }
}
