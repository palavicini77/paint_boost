import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import type { CompassGuide } from './compass';
import type { RegionIdMap } from './idMap';
import { computeLayerParallax } from './parallax';

interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly bornMs: number;
  readonly colorHex: string;
}

const BRUMA_LABEL_RADIUS = 0.21;

/**
 * Overlay 2D sincronizado para tipografía nítida de números (con oclusión
 * multicapa, aura de Bruma, modo alto contraste y tema nocturno), estela
 * suave del pincel y pulso de la brújula guía.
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
    idMap: RegionIdMap,
    compass: CompassGuide,
    pointerUv: readonly [number, number],
    pointerNorm: readonly [number, number],
    nowMs: number,
  ): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    const camZoom = camera.state.zoom;
    const activeNum = state.activeNumberId;
    const isLayered = state.isLayeredMode;
    const isBruma = state.gameMode === 'bruma';
    const isNight = state.atmosphere === 'night';
    const highContrast = state.highContrastNumbers;

    if (state.hudVisible && !state.timelapseActive && !state.isCompleted) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const region of state.artwork.regions) {
        if (isLayered && region.layer !== state.activeLayer) continue;

        const progress = state.getRegionProgress(region.id, nowMs);
        if (progress >= 0.45) continue;

        const layerDef = state.artwork.layerByIndex.get(region.layer);
        const [px, py] = computeLayerParallax(
          pointerNorm[0],
          pointerNorm[1],
          layerDef?.parallax ?? 0,
          state.reducedMotion,
        );
        const frameU = region.labelU + px;
        const frameV = region.labelV + py;

        // Ocultar números enterrados bajo una capa opaca superior en modos multicapa.
        if (
          !isLayered &&
          idMap.isOccludedByHigherOpaqueLayer(
            frameU,
            frameV,
            region.layer,
            pointerNorm,
            state.reducedMotion,
            state.artwork.regionById,
          )
        ) {
          continue;
        }

        // En Bruma, revelar números solo dentro del aura alrededor del cursor.
        let brumaAlpha = 1;
        if (isBruma) {
          const du = (frameU - pointerUv[0]) * camera.artworkAspect;
          const dv = frameV - pointerUv[1];
          const dist = Math.hypot(du, dv);
          if (dist > BRUMA_LABEL_RADIUS * 1.25) continue;
          brumaAlpha = Math.max(0, 1 - Math.max(0, dist - BRUMA_LABEL_RADIUS * 0.4) / (BRUMA_LABEL_RADIUS * 0.85));
          if (brumaAlpha <= 0.04) continue;
        }

        const fadeByPaint = 1 - Math.min(1, progress / 0.42);
        const screen = camera.artworkUvToScreen(frameU, frameV);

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
        const baseAlpha = highContrast
          ? isActive
            ? 1
            : 0.82
          : isActive
            ? 0.96
            : 0.48;
        const alpha = baseAlpha * fadeByPaint * zoomFade * brumaAlpha;
        if (alpha <= 0.03) continue;

        const baseSize = Math.max(10, Math.min(18, Math.round(minDim * 0.25 + 6)));
        const fontSize = highContrast ? Math.min(20, baseSize + 2) : baseSize;

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isActive || highContrast) {
          const haloRadius = fontSize * (highContrast ? 0.86 : 0.8);
          ctx.beginPath();
          ctx.arc(screen.x, screen.y, haloRadius, 0, Math.PI * 2);
          if (highContrast) {
            ctx.fillStyle = isActive
              ? '#111A24'
              : isNight
                ? 'rgba(18, 28, 46, 0.9)'
                : 'rgba(255, 255, 255, 0.94)';
            ctx.fill();
            ctx.lineWidth = isActive ? 2 : 1.2;
            ctx.strokeStyle = isActive ? '#F4C458' : isNight ? 'rgba(255,255,255,0.45)' : 'rgba(17,26,36,0.4)';
            ctx.stroke();
          } else {
            ctx.fillStyle = isNight ? 'rgba(20, 30, 52, 0.9)' : 'rgba(255, 252, 245, 0.9)';
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = isNight ? 'rgba(244, 196, 98, 0.72)' : 'rgba(30, 111, 168, 0.58)';
            ctx.stroke();
          }
        }

        ctx.font = `${isActive || highContrast ? 700 : 500} ${fontSize}px ${
          highContrast ? 'Inter, system-ui, sans-serif' : 'ui-serif, Georgia, Cambria, serif'
        }`;
        if (highContrast) {
          ctx.fillStyle = isActive ? '#FFF9E8' : isNight ? '#F4EFE4' : '#111A24';
        } else {
          ctx.fillStyle = isNight
            ? isActive
              ? '#FFE9B3'
              : '#CBD8EE'
            : isActive
              ? '#1C2A39'
              : '#43505F';
        }
        ctx.fillText(String(region.numberId), screen.x, screen.y + 0.5);
        ctx.restore();
      }
    }

    // 2. Brújula / pulso guía suave.
    compass.render(ctx, this.cssWidth, this.cssHeight, state, camera, pointerNorm, nowMs);

    // 3. Estela sutil del pincel al arrastrar.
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
