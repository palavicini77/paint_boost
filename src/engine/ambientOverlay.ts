import type { PaintState } from '../core/state';
import type { Camera2D } from './camera';
import { computeLayerParallax } from './parallax';

interface Bird {
  baseU: number;
  baseV: number;
  speed: number;
  wingPhase: number;
  scale: number;
}

interface Petal {
  u: number;
  v: number;
  speedV: number;
  swayPhase: number;
  swayAmp: number;
  size: number;
  color: string;
}

interface DustMote {
  baseU: number;
  baseV: number;
  phase: number;
  speed: number;
  radius: number;
}

/**
 * Capa ambiental viva 2D sincronizada con la cámara, el parallax y la atmósfera
 * activa de Horas del Sol.
 */
export class AmbientOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

  private readonly birds: ReadonlyArray<Bird> = [
    { baseU: 0.28, baseV: 0.24, speed: 0.018, wingPhase: 0.0, scale: 1.0 },
    { baseU: 0.56, baseV: 0.19, speed: 0.014, wingPhase: 1.8, scale: 0.8 },
    { baseU: 0.72, baseV: 0.27, speed: 0.021, wingPhase: 3.4, scale: 0.7 },
    { baseU: 0.14, baseV: 0.31, speed: 0.016, wingPhase: 5.1, scale: 0.65 },
  ];

  private readonly petals: ReadonlyArray<Petal> = Array.from({ length: 14 }, (_, i) => ({
    u: 0.2 + ((i * 0.618) % 0.62),
    v: (i * 0.31) % 0.85,
    speedV: 0.026 + (i % 5) * 0.006,
    swayPhase: i * 1.17,
    swayAmp: 0.014 + (i % 3) * 0.006,
    size: 3.2 + (i % 4) * 0.8,
    color: i % 3 === 0 ? '#E35B8D' : i % 3 === 1 ? '#C93B72' : '#F28FB3',
  }));

  private readonly motes: ReadonlyArray<DustMote> = Array.from({ length: 18 }, (_, i) => ({
    baseU: 0.32 + ((i * 0.371) % 0.42),
    baseV: 0.18 + ((i * 0.523) % 0.68),
    phase: i * 0.91,
    speed: 0.012 + (i % 4) * 0.004,
    radius: 1.6 + (i % 3) * 0.9,
  }));

  private readonly stars: ReadonlyArray<readonly [number, number, number]> = Array.from(
    { length: 24 },
    (_, i) => [
      0.16 + ((i * 0.431) % 0.68),
      0.06 + ((i * 0.293) % 0.32),
      0.9 + (i % 3) * 0.65,
    ],
  );

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar Canvas2D para la capa ambiental.');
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

  render(
    state: PaintState,
    camera: Camera2D,
    pointerNorm: readonly [number, number],
    timeSec: number,
  ): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    if (state.timelapseActive) return;

    const tl = camera.artworkUvToScreen(0, 0);
    const br = camera.artworkUvToScreen(1, 1);
    const frameW = br.x - tl.x;
    const frameH = br.y - tl.y;
    if (frameW <= 10 || frameH <= 10) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(tl.x, tl.y, frameW, frameH);
    ctx.clip();

    const reduced = state.reducedMotion;
    const isNight = state.atmosphere === 'night';
    const isSunset = state.atmosphere === 'sunset';
    const zoomScale = Math.max(0.55, Math.min(1.8, camera.relativeZoom));

    const seaAwake = state.isAmbientAwake('sea') || state.isCompleted;
    const villageAwake = state.isAmbientAwake('village') || state.isCompleted;
    const foliageAwake = state.isAmbientAwake('foliage') || state.isCompleted;
    const lanternsAwake = state.isAmbientAwake('lanterns') || state.isCompleted || isNight;

    // 0. Estrellas tenues en Noche de Faroles.
    if (isNight && state.gameMode !== 'bruma') {
      const [px, py] = computeLayerParallax(pointerNorm[0], pointerNorm[1], 0.15, reduced);
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        if (!s) continue;
        const twinkle = reduced ? 0.65 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + i * 2.1));
        const pt = camera.artworkUvToScreen(s[0] + px, s[1] + py);
        ctx.save();
        ctx.globalAlpha = 0.58 * twinkle;
        ctx.fillStyle = '#FFF6DC';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, s[2] * zoomScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 1. Capa 2: destellos solares suaves sobre el mar.
    if (seaAwake) {
      const [px, py] = computeLayerParallax(pointerNorm[0], pointerNorm[1], 0.35, reduced);
      const glints = [
        [0.45, 0.51],
        [0.54, 0.53],
        [0.48, 0.58],
        [0.52, 0.62],
        [0.43, 0.65],
        [0.58, 0.6],
      ] as const;

      for (let i = 0; i < glints.length; i++) {
        const g = glints[i];
        if (!g) continue;
        const pulse = reduced
          ? 0.5
          : 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * 2.2 + i * 1.4), 2);
        const pt = camera.artworkUvToScreen(g[0] + px, g[1] + py);
        const w = (16 + (i % 3) * 8) * zoomScale;
        ctx.save();
        ctx.globalAlpha = (isNight ? 0.22 : 0.3) * pulse;
        ctx.strokeStyle = isSunset ? '#FFD4A3' : isNight ? '#BFD4FF' : '#FFF8DC';
        ctx.lineWidth = Math.max(1.2, 2.2 * zoomScale);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x - w * 0.5, pt.y);
        ctx.lineTo(pt.x + w * 0.5, pt.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Capa 3: aves mediterráneas cruzando el horizonte.
    if (villageAwake && !reduced && !isNight) {
      const [px, py] = computeLayerParallax(pointerNorm[0], pointerNorm[1], 0.65, reduced);
      ctx.save();
      ctx.strokeStyle = isSunset ? 'rgba(62, 34, 42, 0.56)' : 'rgba(42, 56, 72, 0.56)';
      ctx.lineCap = 'round';

      for (const bird of this.birds) {
        const u = 0.16 + ((bird.baseU + timeSec * bird.speed) % 0.68);
        const v = bird.baseV + Math.sin(timeSec * 0.9 + bird.wingPhase) * 0.012;
        const pt = camera.artworkUvToScreen(u + px, v + py);
        const span = 8 * bird.scale * zoomScale;
        const flap = Math.sin(timeSec * 4.4 + bird.wingPhase) * span * 0.42;

        ctx.lineWidth = Math.max(1.1, 1.5 * bird.scale * zoomScale);
        ctx.beginPath();
        ctx.moveTo(pt.x - span, pt.y + flap);
        ctx.quadraticCurveTo(pt.x - span * 0.45, pt.y - span * 0.35, pt.x, pt.y);
        ctx.quadraticCurveTo(pt.x + span * 0.45, pt.y - span * 0.35, pt.x + span, pt.y + flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Capa 4: pétalos de buganvilla y respiración sutil del gato.
    if (foliageAwake) {
      const [px, py] = computeLayerParallax(pointerNorm[0], pointerNorm[1], 1.0, reduced);

      if (!reduced) {
        for (const p of this.petals) {
          const v = 0.12 + ((p.v + timeSec * p.speedV) % 0.78);
          const u = p.u + Math.sin(timeSec * 1.1 + p.swayPhase) * p.swayAmp;
          const pt = camera.artworkUvToScreen(u + px, v + py);
          const alpha = Math.sin(((v - 0.12) / 0.78) * Math.PI) * (isNight ? 0.38 : 0.62);
          if (alpha <= 0.03) continue;

          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(timeSec * 0.8 + p.swayPhase);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * zoomScale, p.size * 0.56 * zoomScale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const hasCat = state.artwork.regions.some((r) => r.semanticGroup === 'cat');
      if (hasCat) {
        const catPt = camera.artworkUvToScreen(0.626 + px, 0.848 + py);
        const breath = reduced ? 1 : 0.88 + 0.18 * Math.sin(timeSec * 1.6);
        const r = 34 * zoomScale * breath;
        const grad = ctx.createRadialGradient(catPt.x, catPt.y, r * 0.1, catPt.x, catPt.y, r);
        grad.addColorStop(0, 'rgba(255, 240, 196, 0.24)');
        grad.addColorStop(1, 'rgba(255, 240, 196, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(catPt.x, catPt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Capa 5: halos cálidos de faroles y motas/luciérnagas.
    if (lanternsAwake) {
      const [px, py] = computeLayerParallax(pointerNorm[0], pointerNorm[1], 1.15, reduced);
      const lanternRegions = state.artwork.regions.filter(
        (r) => r.layer === 5 && r.semanticGroup === 'lanterns' && r.materialId === 'gold_leaf',
      );
      const haloBoost = isNight ? 1.55 : isSunset ? 1.25 : 1.0;

      for (let i = 0; i < lanternRegions.length; i++) {
        const reg = lanternRegions[i];
        if (!reg) continue;
        if (!isNight && !state.isRegionPainted(reg.id) && !state.isCompleted) continue;

        const pt = camera.artworkUvToScreen(reg.labelU + px, reg.labelV + py);
        const flicker = reduced ? 1 : 0.92 + 0.1 * Math.sin(timeSec * 3.1 + i * 2.2);
        const radius = 58 * haloBoost * zoomScale * flicker;
        const grad = ctx.createRadialGradient(pt.x, pt.y, 4 * zoomScale, pt.x, pt.y, radius);
        grad.addColorStop(0, isNight ? 'rgba(255, 224, 132, 0.65)' : 'rgba(255, 232, 160, 0.42)');
        grad.addColorStop(0.5, isNight ? 'rgba(244, 178, 72, 0.26)' : 'rgba(244, 196, 98, 0.16)');
        grad.addColorStop(1, 'rgba(244, 196, 98, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        for (const m of this.motes) {
          const u = m.baseU + Math.sin(timeSec * 0.45 + m.phase) * 0.02;
          const v = 0.16 + ((m.baseV - timeSec * m.speed + 10) % 0.7);
          const pt = camera.artworkUvToScreen(u + px, v + py);
          const alpha = 0.25 + 0.38 * (0.5 + 0.5 * Math.sin(timeSec * 1.9 + m.phase));
          ctx.save();
          ctx.globalAlpha = isNight ? alpha * 1.25 : alpha;
          ctx.fillStyle = isNight ? '#FFE28A' : isSunset ? '#FFD7A1' : '#FFF4CE';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, m.radius * (isNight ? 1.15 : 1) * zoomScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }
}
