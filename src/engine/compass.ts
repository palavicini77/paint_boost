import type { PaintState } from '../core/state';
import type { CompassTarget } from '../core/types';
import type { Camera2D } from './camera';
import { computeLayerParallax } from './parallax';

const PULSE_DURATION_MS = 3200;

/**
 * Brújula / pulso guía suave para localizar regiones pequeñas o finales
 * sin frustración: enfoca suavemente la cámara, dibuja un anillo pulsante
 * y muestra una flecha direccional cuando quedan ≤ 3 regiones fuera de vista.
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

    if (state.isLayeredMode && state.activeLayer !== region.layer) {
      state.setActiveLayer(region.layer);
    }

    const target: CompassTarget = {
      regionId: region.id,
      u: region.labelU,
      v: region.labelV,
      layer: region.layer,
      startedAtMs: nowMs,
    };
    this.activeTarget = target;
    camera.focusOnArtworkUv(region.labelU, region.labelV, 1.55);
    state.events.emit('compassTriggered', target);
    return target;
  }

  render(
    ctx: CanvasRenderingContext2D,
    cssWidth: number,
    cssHeight: number,
    state: PaintState,
    camera: Camera2D,
    pointerNorm: readonly [number, number],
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
        const layerDef = state.artwork.layerByIndex.get(this.activeTarget.layer);
        const [px, py] = computeLayerParallax(
          pointerNorm[0],
          pointerNorm[1],
          layerDef?.parallax ?? 0,
          state.reducedMotion,
        );
        const pt = camera.artworkUvToScreen(this.activeTarget.u + px, this.activeTarget.v + py);
        const fadeOut = 1 - Math.max(0, (elapsed - PULSE_DURATION_MS * 0.65) / (PULSE_DURATION_MS * 0.35));

        ctx.save();
        if (state.reducedMotion) {
          ctx.globalAlpha = 0.85 * fadeOut;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 26, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          for (let i = 0; i < 2; i++) {
            const phase = ((elapsed / 1000) * 1.05 + i * 0.5) % 1;
            const radius = 14 + phase * 42;
            ctx.globalAlpha = (1 - phase) * 0.85 * fadeOut;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2.6 - phase * 1.2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // 2. Indicador direccional discreto si quedan ≤ 3 regiones del número activo fuera de pantalla.
    const remaining = state.findUnpaintedRegionsForActiveNumber();
    if (remaining.length > 0 && remaining.length <= 3) {
      const margin = 48;
      for (const reg of remaining) {
        const layerDef = state.artwork.layerByIndex.get(reg.layer);
        const [px, py] = computeLayerParallax(
          pointerNorm[0],
          pointerNorm[1],
          layerDef?.parallax ?? 0,
          state.reducedMotion,
        );
        const pt = camera.artworkUvToScreen(reg.labelU + px, reg.labelV + py);
        const inView =
          pt.x >= margin && pt.x <= cssWidth - margin && pt.y >= margin && pt.y <= cssHeight - margin;
        if (inView) continue;

        const cx = cssWidth * 0.5;
        const cy = cssHeight * 0.5;
        const angle = Math.atan2(pt.y - cy, pt.x - cx);
        const edgeX = Math.max(margin, Math.min(cssWidth - margin, pt.x));
        const edgeY = Math.max(88, Math.min(cssHeight - 108, pt.y));

        ctx.save();
        ctx.translate(edgeX, edgeY);
        ctx.rotate(angle);
        ctx.fillStyle = isNight ? 'rgba(247, 210, 122, 0.92)' : 'rgba(201, 138, 31, 0.9)';
        ctx.beginPath();
        ctx.moveTo(10, 0);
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
