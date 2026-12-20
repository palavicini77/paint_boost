import type { PaintState } from '../core/state';
import type { CompassTarget } from '../core/types';
import type { Camera2D } from './camera';

const PULSE_DURATION_MS = 3400;

/**
 * Brújula / pulso guía suave con auto-zoom adaptativo basado en el radio
 * inscrito real (`inscribedRadiusPx`), dejando cómoda cualquier región pequeña.
 */
export class CompassGuide {
  private activeTarget: CompassTarget | null = null;

  clear(): void {
    this.activeTarget = null;
  }

  trigger(state: PaintState, camera: Camera2D, nowMs: number): CompassTarget | null {
    if (state.isCompleted || state.timelapseActive) return null;
    const region = state.findGuideRegion();
    if (!region) return null;

    const target: CompassTarget = {
      regionId: region.id,
      u: region.labelU,
      v: region.labelV,
      startedAtMs: nowMs,
    };
    this.activeTarget = target;

    // Calcular zoom para que el radio inscrito ocupe al menos ~26 px en pantalla.
    const neededZoomPx = (26 * state.artwork.height) / Math.max(2.2, region.inscribedRadiusPx);
    const minRelZoom = Math.min(
      camera.maxRelativeZoom * 0.9,
      Math.max(1.7, neededZoomPx / Math.max(1, camera.baseFitZoom)),
    );
    camera.focusOnArtworkUv(region.labelU, region.labelV, minRelZoom);

    state.events.emit('compassTriggered', target);
    return target;
  }

  render(
    ctx: CanvasRenderingContext2D,
    cssWidth: number,
    cssHeight: number,
    state: PaintState,
    camera: Camera2D,
    nowMs: number,
  ): void {
    if (state.timelapseActive || state.isCompleted) return;
    const isNight = state.atmosphere === 'night';
    const accent = isNight ? '#F7D27A' : '#C98A1F';

    // 1. Anillo concéntrico pulsante sobre la región enfocada.
    if (this.activeTarget) {
      const elapsed = nowMs - this.activeTarget.startedAtMs;
      if (elapsed >= PULSE_DURATION_MS || state.isRegionPainted(this.activeTarget.regionId)) {
        this.activeTarget = null;
      } else {
        const pt = camera.artworkUvToScreen(this.activeTarget.u, this.activeTarget.v);
        const fadeOut =
          1 - Math.max(0, (elapsed - PULSE_DURATION_MS * 0.65) / (PULSE_DURATION_MS * 0.35));

        ctx.save();
        if (state.reducedMotion) {
          ctx.globalAlpha = 0.88 * fadeOut;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 26, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          for (let i = 0; i < 2; i++) {
            const phase = ((elapsed / 1000) * 1.1 + i * 0.5) % 1;
            const radius = 12 + phase * 44;
            ctx.globalAlpha = (1 - phase) * 0.88 * fadeOut;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2.8 - phase * 1.2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // 2. Flechas direccionales cuando quedan ≤ 4 regiones del color activo fuera de vista.
    const remaining = state.findUnpaintedRegionsForActiveNumber();
    if (remaining.length > 0 && remaining.length <= 4) {
      const margin = 48;
      for (const reg of remaining) {
        const pt = camera.artworkUvToScreen(reg.labelU, reg.labelV);
        const inView =
          pt.x >= margin && pt.x <= cssWidth - margin && pt.y >= 88 && pt.y <= cssHeight - 108;
        if (inView) continue;

        const cx = cssWidth * 0.5;
        const cy = cssHeight * 0.5;
        const angle = Math.atan2(pt.y - cy, pt.x - cx);
        const edgeX = Math.max(margin, Math.min(cssWidth - margin, pt.x));
        const edgeY = Math.max(88, Math.min(cssHeight - 108, pt.y));

        ctx.save();
        ctx.translate(edgeX, edgeY);
        ctx.rotate(angle);
        ctx.fillStyle = isNight ? 'rgba(247, 210, 122, 0.94)' : 'rgba(201, 138, 31, 0.94)';
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
