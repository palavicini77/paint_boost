import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import { computeLayerParallax } from './parallax';

interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly bornMs: number;
  readonly colorHex: string;
}

/**
 * Overlay 2D sincronizado para tipografía nítida de números de la capa activa
 * (anclados con parallax exacto) y estela suave del pincel.
 */
export class NumbersOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;
  private readonly trail: TrailPoint[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar Canvas2D para el overlay de números.');
    }
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    this.cssWidth = Math.max(1, width);
    this.cssHeight = Math.max(1, height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(this.cssWidth * this.dpr);
    const targetH = Math.round(this.cssHeight * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  addTrailPoint(x: number, y: number, colorHex: string, nowMs: number): void {
    const last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(x - last.x, y - last.y) < 4) return;
    this.trail.push({ x, y, bornMs: nowMs, colorHex });
    if (this.trail.length > 48) {
      this.trail.shift();
    }
  }

  clearTrail(): void {
    this.trail.length = 0;
  }

  render(
    state: PaintState,
    camera: Camera2D,
    pointerNorm: readonly [number, number],
    nowMs: number,
  ): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    const camZoom = camera.state.zoom;
    const activeNum = state.activeNumberId;
    const activeLayer = state.activeLayer;

    // 1. Números únicamente de la capa activa (ocultos en timelapse o modo Admirar).
    if (state.hudVisible && !state.timelapseActive && !state.isCompleted) {
      const layerDef = state.artwork.layerByIndex.get(activeLayer);
      const [px, py] = computeLayerParallax(
        pointerNorm[0],
        pointerNorm[1],
        layerDef?.parallax ?? 0,
        state.reducedMotion,
      );

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const region of state.artwork.regions) {
        if (region.layer !== activeLayer) continue;

        const progress = state.getRegionProgress(region.id, nowMs);
        if (progress >= 0.45) continue;

        const fadeByPaint = 1 - Math.min(1, progress / 0.42);
        const screen = camera.artworkUvToScreen(region.labelU + px, region.labelV + py);

        if (
          screen.x < -40 ||
          screen.x > this.cssWidth + 40 ||
          screen.y < -40 ||
          screen.y > this.cssHeight + 40
        ) {
          continue;
        }

        const regionW = (region.bbox.maxU - region.bbox.minU) * camZoom * camera.artworkAspect;
        const regionH = (region.bbox.maxV - region.bbox.minV) * camZoom;
        const minDim = Math.min(regionW, regionH);

        if (minDim < 12) continue;
        const zoomFade = Math.min(1, (minDim - 12) / 16);

        const isActive = region.numberId === activeNum;
        const baseAlpha = isActive ? 0.96 : 0.48;
        const alpha = baseAlpha * fadeByPaint * zoomFade;
        if (alpha <= 0.03) continue;

        const fontSize = Math.max(10, Math.min(18, Math.round(minDim * 0.25 + 6)));

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isActive) {
          const haloRadius = fontSize * 0.8;
          ctx.beginPath();
          ctx.arc(screen.x, screen.y, haloRadius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 252, 245, 0.9)';
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(30, 111, 168, 0.58)';
          ctx.stroke();
        }

        ctx.font = `${isActive ? 700 : 500} ${fontSize}px ui-serif, Georgia, Cambria, serif`;
        ctx.fillStyle = isActive ? '#1C2A39' : '#43505F';
        ctx.fillText(String(region.numberId), screen.x, screen.y + 0.5);
        ctx.restore();
      }
    }

    // 2. Estela sutil del pincel al arrastrar.
    if (!state.reducedMotion && !state.timelapseActive && this.trail.length > 0) {
      const lifeMs = 340;
      while (this.trail.length > 0 && nowMs - (this.trail[0]?.bornMs ?? 0) > lifeMs) {
        this.trail.shift();
      }

      if (this.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < this.trail.length; i++) {
          const prev = this.trail[i - 1];
          const curr = this.trail[i];
          if (!prev || !curr) continue;
          const age = (nowMs - curr.bornMs) / lifeMs;
          const alpha = Math.max(0, 1 - age) * 0.36;
          if (alpha <= 0.01) continue;
          ctx.strokeStyle = curr.colorHex;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = Math.max(2, (1 - age) * 10);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
}
