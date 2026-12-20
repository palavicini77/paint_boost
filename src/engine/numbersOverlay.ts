import type { PaintState } from '../core/state';
import { getTechnique } from '../materials/techniques';
import type { Camera2D } from './camera';
import type { CompassGuide } from './compass';

interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly bornMs: number;
  readonly colorHex: string;
}

interface WrongHint {
  readonly x: number;
  readonly y: number;
  readonly numberId: number;
  readonly colorHex: string;
  readonly bornMs: number;
}

export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Overlay 2D sincronizado:
 * - Números escalados por `inscribedRadiusPx` (Polo de Inaccesibilidad).
 * - Adaptado también a lienzos oscuros (Noche de Faroles y Pastel sobre Negro).
 * - Máscara suave de enfoque para bloques sugeridos / recuadro libre.
 * - Marquesina de selección de área (`boxZoom`), micro-aviso de error y estela.
 */
export class NumbersOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;
  private readonly trail: TrailPoint[] = [];
  private readonly wrongHints: WrongHint[] = [];
  private selectionBox: ScreenRect | null = null;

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

  setSelectionBox(rect: ScreenRect | null): void {
    this.selectionBox = rect;
  }

  addWrongNumberHint(x: number, y: number, numberId: number, colorHex: string, nowMs: number): void {
    this.wrongHints.push({ x, y, numberId, colorHex, bornMs: nowMs });
    if (this.wrongHints.length > 6) {
      this.wrongHints.shift();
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
    this.wrongHints.length = 0;
    this.selectionBox = null;
  }

  render(
    state: PaintState,
    camera: Camera2D,
    compass: CompassGuide,
    nowMs: number,
  ): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    const scaleToScreen = camera.state.zoom / state.artwork.height;
    const activeNum = state.activeNumberId;
    const isDarkCanvas =
      state.atmosphere === 'night' || getTechnique(state.technique).darkCanvas;
    const highContrast = state.highContrastNumbers;

    // 1. Velo suave fuera de la zona enfocada.
    if (state.focusRect && !state.timelapseActive && !state.isCompleted) {
      const f = state.focusRect;
      const artTL = camera.artworkUvToScreen(0, 0);
      const artBR = camera.artworkUvToScreen(1, 1);
      const zTL = camera.artworkUvToScreen(f.minU, f.minV);
      const zBR = camera.artworkUvToScreen(f.maxU, f.maxV);

      ctx.save();
      ctx.fillStyle = isDarkCanvas ? 'rgba(6, 10, 22, 0.50)' : 'rgba(28, 36, 48, 0.24)';
      ctx.beginPath();
      ctx.rect(artTL.x, artTL.y, artBR.x - artTL.x, artBR.y - artTL.y);
      ctx.rect(zTL.x, zTL.y, zBR.x - zTL.x, zBR.y - zTL.y);
      ctx.fill('evenodd');

      ctx.strokeStyle = isDarkCanvas ? 'rgba(245, 204, 112, 0.82)' : 'rgba(201, 151, 50, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(zTL.x, zTL.y, zBR.x - zTL.x, zBR.y - zTL.y);
      ctx.restore();
    }

    // 2. Números de guía.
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

        const isActive = region.numberId === activeNum;
        const screenRadiusPx = region.inscribedRadiusPx * scaleToScreen;
        const fadeByPaint = 1 - Math.min(1, progress / 0.38);

        if (screenRadiusPx < 5.0) {
          if (isActive) {
            ctx.save();
            ctx.globalAlpha = 0.88 * fadeByPaint;
            ctx.beginPath();
            ctx.arc(screen.x, screen.y, 3.0, 0, Math.PI * 2);
            ctx.fillStyle = isDarkCanvas ? '#F7D27A' : '#1B6599';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = isDarkCanvas ? '#101829' : '#FFFFFF';
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }

        if (!isActive && screenRadiusPx < 7.2) continue;

        const baseAlpha = highContrast
          ? isActive
            ? 1
            : 0.84
          : isActive
            ? 0.98
            : Math.min(0.68, 0.28 + (screenRadiusPx - 7) * 0.05);
        const alpha = baseAlpha * fadeByPaint;
        if (alpha <= 0.04) continue;

        const maxFitFont = screenRadiusPx * (region.numberId >= 10 ? 1.12 : 1.32);
        const fontSize = Math.max(
          isActive ? 8.5 : 8,
          Math.min(highContrast ? 20 : 18, maxFitFont),
        );

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isActive || (highContrast && screenRadiusPx >= 8)) {
          const haloRadius = Math.max(
            fontSize * 0.72,
            Math.min(screenRadiusPx * 0.9, fontSize * 0.96),
          );
          ctx.beginPath();
          ctx.arc(screen.x, screen.y, haloRadius, 0, Math.PI * 2);
          if (highContrast) {
            ctx.fillStyle = isActive
              ? '#111A24'
              : isDarkCanvas
                ? 'rgba(18, 28, 46, 0.92)'
                : 'rgba(255, 255, 255, 0.94)';
            ctx.fill();
            ctx.lineWidth = isActive ? 2 : 1.1;
            ctx.strokeStyle = isActive
              ? '#F4C458'
              : isDarkCanvas
                ? 'rgba(255,255,255,0.45)'
                : 'rgba(17,26,36,0.38)';
            ctx.stroke();
          } else {
            ctx.fillStyle = isDarkCanvas ? 'rgba(18, 22, 34, 0.92)' : 'rgba(255, 252, 245, 0.92)';
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = isDarkCanvas
              ? 'rgba(244, 196, 98, 0.80)'
              : 'rgba(27, 101, 153, 0.68)';
            ctx.stroke();
          }
        }

        ctx.font = `${isActive || highContrast ? 700 : 600} ${fontSize.toFixed(1)}px Inter, -apple-system, sans-serif`;
        if (highContrast) {
          ctx.fillStyle = isActive ? '#FFF9E8' : isDarkCanvas ? '#F4EFE4' : '#111A24';
        } else {
          ctx.fillStyle = isDarkCanvas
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

    // 3. Marquesina de selección de área (`boxZoom`).
    if (this.selectionBox) {
      const b = this.selectionBox;
      ctx.save();
      ctx.fillStyle = isDarkCanvas ? 'rgba(240, 190, 91, 0.14)' : 'rgba(27, 101, 153, 0.12)';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = isDarkCanvas ? '#F5CC70' : '#1B6599';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }

    // 4. Brújula / pulso guía.
    compass.render(ctx, this.cssWidth, this.cssHeight, state, camera, nowMs);

    // 5. Micro-aviso fugaz al tocar una celda de otro número.
    if (this.wrongHints.length > 0) {
      const lifeMs = state.reducedMotion ? 550 : 880;
      while (this.wrongHints.length > 0 && nowMs - (this.wrongHints[0]?.bornMs ?? 0) > lifeMs) {
        this.wrongHints.shift();
      }
      for (const h of this.wrongHints) {
        const age = Math.min(1, (nowMs - h.bornMs) / lifeMs);
        const rise = state.reducedMotion ? 0 : age * 18;
        const alpha = age < 0.7 ? 1 : (1 - age) / 0.3;
        const py = h.y - 16 - rise;

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.beginPath();
        ctx.roundRect(h.x - 19, py - 12, 38, 24, 12);
        ctx.fillStyle = isDarkCanvas ? 'rgba(20, 28, 46, 0.94)' : 'rgba(255, 252, 245, 0.96)';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = h.colorHex;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(h.x - 9, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = h.colorHex;
        ctx.fill();

        ctx.font = '700 11.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isDarkCanvas ? '#F4EEE1' : '#1E2936';
        ctx.fillText(String(h.numberId), h.x - 1, py + 0.5);
        ctx.restore();
      }
    }

    // 6. Estela sutil del pincel al arrastrar, diferenciada según la técnica.
    if (!state.reducedMotion && !state.timelapseActive && this.trail.length > 0) {
      const lifeMs = state.technique === 'kintsugi' ? 440 : 340;
      while (this.trail.length > 0 && nowMs - (this.trail[0]?.bornMs ?? 0) > lifeMs) {
        this.trail.shift();
      }

      if (state.technique === 'pointillism') {
        ctx.save();
        for (const pt of this.trail) {
          const age = (nowMs - pt.bornMs) / lifeMs;
          const alpha = Math.max(0, 1 - age) * 0.55;
          if (alpha <= 0.02) continue;
          ctx.fillStyle = pt.colorHex;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(1.5, (1 - age) * 4.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (this.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const baseWidth =
          state.technique === 'impasto'
            ? 14
            : state.technique === 'chalk_dark'
              ? 13
              : state.technique === 'stained_glass'
                ? 5
                : state.technique === 'kintsugi'
                  ? 6
                  : 10;
        for (let i = 1; i < this.trail.length; i++) {
          const prev = this.trail[i - 1];
          const curr = this.trail[i];
          if (!prev || !curr) continue;
          const age = (nowMs - curr.bornMs) / lifeMs;
          const alpha = Math.max(0, 1 - age) * (state.technique === 'kintsugi' ? 0.62 : 0.36);
          if (alpha <= 0.01) continue;
          ctx.strokeStyle =
            state.technique === 'kintsugi'
              ? '#F5C85C'
              : state.technique === 'stained_glass'
                ? '#FFFDF6'
                : curr.colorHex;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = Math.max(1.5, (1 - age) * baseWidth);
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
