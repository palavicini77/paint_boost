import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import type { CompassGuide } from './compass';

interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly bornMs: number;
  readonly colorHex: string;
}

const BRUMA_LABEL_RADIUS = 0.22;

/**
 * Overlay 2D sincronizado para números altamente legibles posicionados en el
 * Polo de Inaccesibilidad (`inscribedRadiusPx`) de cada región, estela del
 * pincel y pulso guía de brújula.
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
    compass: CompassGuide,
    pointerUv: readonly [number, number],
    nowMs: number,
  ): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    const scaleToScreen = camera.state.zoom / state.artwork.height;
    const activeNum = state.activeNumberId;
    const isBruma = state.gameMode === 'bruma';
    const isNight = state.atmosphere === 'night';
    const highContrast = state.highContrastNumbers;

    if (state.hudVisible && !state.timelapseActive && !state.isCompleted) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const region of state.artwork.regions) {
        const progress = state.getRegionProgress(region.id, nowMs);
        if (progress >= 0.42) continue;

        const screen = camera.artworkUvToScreen(region.labelU, region.labelV);
        if (
          screen.x < -30 ||
          screen.x > this.cssWidth + 30 ||
          screen.y < -30 ||
          screen.y > this.cssHeight + 30
        ) {
          continue;
        }

        // En Bruma, revelar números solo dentro del aura del cursor.
        let brumaAlpha = 1;
        if (isBruma) {
          const du = (region.labelU - pointerUv[0]) * camera.artworkAspect;
          const dv = region.labelV - pointerUv[1];
          const dist = Math.hypot(du, dv);
          if (dist > BRUMA_LABEL_RADIUS * 1.25) continue;
          brumaAlpha = Math.max(
            0,
            1 - Math.max(0, dist - BRUMA_LABEL_RADIUS * 0.4) / (BRUMA_LABEL_RADIUS * 0.85),
          );
          if (brumaAlpha <= 0.04) continue;
        }

        const isActive = region.numberId === activeNum;
        const screenRadiusPx = region.inscribedRadiusPx * scaleToScreen;
        const fadeByPaint = 1 - Math.min(1, progress / 0.38);

        // Si es del color activo pero aún muy pequeña al estar alejado, dibujar un punto guía sutil.
        if (screenRadiusPx < 5.0) {
          if (isActive && brumaAlpha > 0.1) {
            ctx.save();
            ctx.globalAlpha = 0.85 * fadeByPaint * brumaAlpha;
            ctx.beginPath();
            ctx.arc(screen.x, screen.y, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = isNight ? '#F7D27A' : '#1B6599';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = isNight ? '#101829' : '#FFFFFF';
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }

        // Ocultar números NO activos si quedan demasiado apretados (anti-ruido visual).
        if (!isActive && screenRadiusPx < 7.2) continue;

        const baseAlpha = highContrast
          ? isActive
            ? 1
            : 0.84
          : isActive
            ? 0.98
            : Math.min(0.68, 0.28 + (screenRadiusPx - 7) * 0.05);
        const alpha = baseAlpha * fadeByPaint * brumaAlpha;
        if (alpha <= 0.04) continue;

        // Escalado preciso dentro del círculo inscrito máximo de cada forma.
        const maxFitFont = screenRadiusPx * (region.numberId >= 10 ? 1.12 : 1.32);
        const fontSize = Math.max(
          isActive ? 8.5 : 8,
          Math.min(highContrast ? 20 : 18, maxFitFont),
        );

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isActive || (highContrast && screenRadiusPx >= 8)) {
          const haloRadius = Math.max(fontSize * 0.72, Math.min(screenRadiusPx * 0.9, fontSize * 0.96));
          ctx.beginPath();
          ctx.arc(screen.x, screen.y, haloRadius, 0, Math.PI * 2);
          if (highContrast) {
            ctx.fillStyle = isActive
              ? '#111A24'
              : isNight
                ? 'rgba(18, 28, 46, 0.92)'
                : 'rgba(255, 255, 255, 0.94)';
            ctx.fill();
            ctx.lineWidth = isActive ? 2 : 1.1;
            ctx.strokeStyle = isActive
              ? '#F4C458'
              : isNight
                ? 'rgba(255,255,255,0.45)'
                : 'rgba(17,26,36,0.38)';
            ctx.stroke();
          } else {
            ctx.fillStyle = isNight ? 'rgba(18, 28, 48, 0.92)' : 'rgba(255, 252, 245, 0.92)';
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = isNight ? 'rgba(244, 196, 98, 0.78)' : 'rgba(27, 101, 153, 0.68)';
            ctx.stroke();
          }
        }

        ctx.font = `${isActive || highContrast ? 700 : 600} ${fontSize.toFixed(1)}px ${
          highContrast ? 'Inter, system-ui, sans-serif' : 'Inter, -apple-system, sans-serif'
        }`;
        if (highContrast) {
          ctx.fillStyle = isActive ? '#FFF9E8' : isNight ? '#F4EFE4' : '#111A24';
        } else {
          ctx.fillStyle = isNight
            ? isActive
              ? '#FFE9B3'
              : '#D4E0F5'
            : isActive
              ? '#162738'
              : '#364454';
        }
        ctx.fillText(String(region.numberId), screen.x, screen.y + 0.4);
        ctx.restore();
      }
    }

    // Brújula / pulso guía.
    compass.render(ctx, this.cssWidth, this.cssHeight, state, camera, nowMs);

    // Estela sutil del pincel al arrastrar.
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
