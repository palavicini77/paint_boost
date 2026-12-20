import type { PaintState } from '../core/state';
import type { FocusRect, PaintingTechnique } from '../core/types';
import type { Camera2D } from './camera';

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

interface PaintParticle {
  u: number;
  v: number;
  vu: number;
  vv: number;
  bornMs: number;
  lifeMs: number;
  size: number;
  angle: number;
  colorHex: string;
  technique: PaintingTechnique;
}

interface PaintRing {
  u: number;
  v: number;
  bornMs: number;
  lifeMs: number;
  colorHex: string;
}

interface ZoneFlash {
  rect: FocusRect;
  bornMs: number;
  lifeMs: number;
}

/**
 * Capa atmosférica viva 2D sobre la obra realista:
 * - Despertar ambiental gradual (estrellas, aves, pétalos, motas).
 * - Micro-partículas diferenciadas por técnica al pintar cada región.
 * - Destello dorado suave al completar una zona sugerida.
 */
export class AmbientOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

  private readonly particles: PaintParticle[] = [];
  private readonly rings: PaintRing[] = [];
  private readonly zoneFlashes: ZoneFlash[] = [];

  private readonly birds: ReadonlyArray<Bird> = [
    { baseU: 0.34, baseV: 0.24, speed: 0.016, wingPhase: 0.0, scale: 0.9 },
    { baseU: 0.56, baseV: 0.19, speed: 0.012, wingPhase: 1.8, scale: 0.72 },
    { baseU: 0.72, baseV: 0.27, speed: 0.019, wingPhase: 3.4, scale: 0.65 },
  ];

  private readonly petals: ReadonlyArray<Petal> = Array.from({ length: 12 }, (_, i) => ({
    u: 0.12 + ((i * 0.618) % 0.76),
    v: (i * 0.29) % 0.85,
    speedV: 0.022 + (i % 5) * 0.005,
    swayPhase: i * 1.17,
    swayAmp: 0.014 + (i % 3) * 0.006,
    size: 2.8 + (i % 4) * 0.7,
    color: i % 3 === 0 ? '#E35B8D' : i % 3 === 1 ? '#C93B72' : '#F28FB3',
  }));

  private readonly motes: ReadonlyArray<DustMote> = Array.from({ length: 18 }, (_, i) => ({
    baseU: 0.18 + ((i * 0.371) % 0.64),
    baseV: 0.14 + ((i * 0.523) % 0.72),
    phase: i * 0.91,
    speed: 0.01 + (i % 4) * 0.004,
    radius: 1.4 + (i % 3) * 0.8,
  }));

  private readonly stars: ReadonlyArray<readonly [number, number, number]> = Array.from(
    { length: 24 },
    (_, i) => [
      0.16 + ((i * 0.431) % 0.68),
      0.06 + ((i * 0.293) % 0.3),
      0.9 + (i % 3) * 0.6,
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

  spawnPaintBurst(
    u: number,
    v: number,
    colorHex: string,
    technique: PaintingTechnique,
    nowMs: number,
    reducedMotion: boolean,
  ): void {
    if (reducedMotion) return;

    if (technique === 'watercolor') {
      this.rings.push({ u, v, bornMs: nowMs, lifeMs: 520, colorHex });
      if (this.rings.length > 10) this.rings.shift();
    }

    const count = technique === 'pointillism' ? 10 : technique === 'kintsugi' ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const spd =
        technique === 'kintsugi'
          ? 0.009 + Math.random() * 0.012
          : technique === 'chalk_dark'
            ? 0.006 + Math.random() * 0.011
            : 0.014 + Math.random() * 0.018;
      this.particles.push({
        u,
        v,
        vu: Math.cos(ang) * spd,
        vv: technique === 'kintsugi' ? -Math.abs(Math.sin(ang) * spd) - 0.008 : Math.sin(ang) * spd,
        bornMs: nowMs,
        lifeMs: technique === 'kintsugi' ? 780 : technique === 'chalk_dark' ? 620 : 480,
        size: technique === 'chalk_dark' ? 5.5 + Math.random() * 4 : 2.2 + Math.random() * 2.2,
        angle: ang,
        colorHex: technique === 'kintsugi' ? '#F4C95D' : technique === 'stained_glass' ? '#FFFDF5' : colorHex,
        technique,
      });
    }
    if (this.particles.length > 96) {
      this.particles.splice(0, this.particles.length - 96);
    }
  }

  triggerZoneFlash(rect: FocusRect, nowMs: number): void {
    this.zoneFlashes.push({ rect, bornMs: nowMs, lifeMs: 1150 });
    if (this.zoneFlashes.length > 4) this.zoneFlashes.shift();
  }

  clearEffects(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.zoneFlashes.length = 0;
  }

  render(
    state: PaintState,
    camera: Camera2D,
    pointerNorm: readonly [number, number],
    timeSec: number,
    nowMs = performance.now(),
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
    const interactive = state.isCompleted && !reduced;
    const px = interactive ? (pointerNorm[0] - 0.5) * 0.012 : 0;
    const py = interactive ? (pointerNorm[1] - 0.5) * 0.012 : 0;

    const villageAwake = state.isAmbientAwake('village') || state.isCompleted;
    const foliageAwake = state.isAmbientAwake('foliage') || state.isCompleted;
    const lanternsAwake = state.isAmbientAwake('lanterns') || state.isCompleted || isNight;

    // Destellos de zona completada.
    for (let i = this.zoneFlashes.length - 1; i >= 0; i--) {
      const f = this.zoneFlashes[i]!;
      const elapsed = nowMs - f.bornMs;
      if (elapsed >= f.lifeMs) {
        this.zoneFlashes.splice(i, 1);
        continue;
      }
      const t = elapsed / f.lifeMs;
      const alpha = Math.sin(t * Math.PI) * 0.42;
      const zTL = camera.artworkUvToScreen(f.rect.minU, f.rect.minV);
      const zBR = camera.artworkUvToScreen(f.rect.maxU, f.rect.maxV);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#F7D27A';
      ctx.fillRect(zTL.x, zTL.y, zBR.x - zTL.x, zBR.y - zTL.y);
      ctx.strokeStyle = '#FFF5D0';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(zTL.x, zTL.y, zBR.x - zTL.x, zBR.y - zTL.y);
      ctx.restore();
    }

    // Estrellas tenues en Noche de Faroles.
    if (isNight) {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        if (!s) continue;
        const twinkle = reduced
          ? 0.65
          : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + i * 2.1));
        const pt = camera.artworkUvToScreen(s[0] + px * 0.35, s[1] + py * 0.35);
        ctx.save();
        ctx.globalAlpha = 0.52 * twinkle;
        ctx.fillStyle = '#FFF6DC';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, s[2] * zoomScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Aves cruzando suavemente el cielo.
    if (villageAwake && !reduced && !isNight) {
      ctx.save();
      ctx.strokeStyle = isSunset ? 'rgba(62, 34, 42, 0.45)' : 'rgba(42, 56, 72, 0.42)';
      ctx.lineCap = 'round';
      for (const bird of this.birds) {
        const u = 0.14 + ((bird.baseU + timeSec * bird.speed) % 0.72);
        const v = bird.baseV + Math.sin(timeSec * 0.9 + bird.wingPhase) * 0.01;
        const pt = camera.artworkUvToScreen(u + px * 0.6, v + py * 0.6);
        const span = 7 * bird.scale * zoomScale;
        const flap = Math.sin(timeSec * 4.4 + bird.wingPhase) * span * 0.4;
        ctx.lineWidth = Math.max(1.0, 1.35 * bird.scale * zoomScale);
        ctx.beginPath();
        ctx.moveTo(pt.x - span, pt.y + flap);
        ctx.quadraticCurveTo(pt.x - span * 0.45, pt.y - span * 0.3, pt.x, pt.y);
        ctx.quadraticCurveTo(pt.x + span * 0.45, pt.y - span * 0.3, pt.x + span, pt.y + flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pétalos flotando suavemente con la brisa.
    if (foliageAwake && !reduced) {
      for (const p of this.petals) {
        const v = 0.08 + ((p.v + timeSec * p.speedV) % 0.84);
        const u = p.u + Math.sin(timeSec * 1.1 + p.swayPhase) * p.swayAmp;
        const pt = camera.artworkUvToScreen(u + px, v + py);
        const alpha = Math.sin(((v - 0.08) / 0.84) * Math.PI) * (isNight ? 0.32 : 0.48);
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

    // Motas doradas o luciérnagas nocturnas.
    if (lanternsAwake && !reduced) {
      for (const m of this.motes) {
        const u = m.baseU + Math.sin(timeSec * 0.45 + m.phase) * 0.02;
        const v = 0.14 + ((m.baseV - timeSec * m.speed + 10) % 0.72);
        const pt = camera.artworkUvToScreen(u + px * 1.1, v + py * 1.1);
        const alpha = 0.22 + 0.36 * (0.5 + 0.5 * Math.sin(timeSec * 1.9 + m.phase));
        ctx.save();
        ctx.globalAlpha = isNight ? alpha * 1.25 : alpha;
        ctx.fillStyle = isNight ? '#FFE28A' : isSunset ? '#FFD7A1' : '#FFF4CE';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, m.radius * (isNight ? 1.15 : 1) * zoomScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Anillos de acuarela al tocar.
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      const elapsed = nowMs - r.bornMs;
      if (elapsed >= r.lifeMs) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = elapsed / r.lifeMs;
      const pt = camera.artworkUvToScreen(r.u, r.v);
      const rad = (6 + t * 34) * zoomScale;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.34;
      ctx.strokeStyle = r.colorHex;
      ctx.lineWidth = Math.max(1, 2.2 * (1 - t));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Micro-partículas diferenciadas por técnica.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      const elapsed = nowMs - p.bornMs;
      if (elapsed >= p.lifeMs) {
        this.particles.splice(i, 1);
        continue;
      }
      const t = elapsed / p.lifeMs;
      const ease = 1 - (1 - t) * (1 - t);
      const sec = (elapsed / 1000) * (1 - ease * 0.45);
      const pt = camera.artworkUvToScreen(p.u + p.vu * sec, p.v + p.vv * sec);
      const alpha = (1 - t) * (p.technique === 'chalk_dark' ? 0.32 : 0.78);
      const sz = p.size * (p.technique === 'chalk_dark' ? 1 + t * 1.4 : 1 - t * 0.5);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = p.colorHex;

      if (p.technique === 'stained_glass') {
        // Destello de 4 puntas.
        ctx.rotate(t * 1.1);
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (Math.PI / 2) * k;
          ctx.lineTo(Math.cos(a) * sz * 1.8, Math.sin(a) * sz * 1.8);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * sz * 0.45, Math.sin(a + Math.PI / 4) * sz * 0.45);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.technique === 'impasto') {
        // Briznas cortas inclinadas de óleo.
        ctx.rotate(p.angle);
        ctx.beginPath();
        ctx.roundRect(-sz * 1.4, -sz * 0.45, sz * 2.8, sz * 0.9, sz * 0.4);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.6, sz), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
