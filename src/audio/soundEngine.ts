import type { MaterialId } from '../core/types';

// Escala pentatónica mayor mediterránea (C4, D4, E4, G4, A4, C5, D5, E5).
const SCALE_HZ: ReadonlyArray<number> = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

/**
 * Motor de audio táctil procedural con Web Audio API.
 * Incluye firma sonora por material, brisa marina ambiental y capas musicales
 * adaptativas que responden al medidor de Armonía en modo Flujo.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private seaGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private seaStarted = false;
  private seaWanted = false;
  private padStarted = false;
  private harmonyLevel = 0;
  private arpStep = 0;
  private mutedValue = false;
  private lastPaintMs = 0;

  get muted(): boolean {
    return this.mutedValue;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.mutedValue ? 0 : 0.42;
    masterGain.connect(ctx.destination);

    // Buffer de ruido rosa suave para papel, cal y brisa marina.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.45;
    }

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.noiseBuffer = buffer;

    if (this.seaWanted) this.startSeaBed();
    if (this.harmonyLevel > 0.05) this.ensureHarmonyPad();
  }

  setMuted(muted: boolean): void {
    this.mutedValue = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, now, 0.06);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.mutedValue);
    return this.mutedValue;
  }

  setSeaAmbientActive(active: boolean): void {
    this.seaWanted = active;
    if (!this.ctx || !this.masterGain) return;
    if (active && !this.seaStarted) {
      this.startSeaBed();
    } else if (this.seaGain) {
      const now = this.ctx.currentTime;
      this.seaGain.gain.cancelScheduledValues(now);
      this.seaGain.gain.setTargetAtTime(active ? 0.055 : 0.0, now, 0.9);
    }
  }

  setHarmonyLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    this.harmonyLevel = clamped;
    if (!this.ctx || !this.masterGain) return;
    if (clamped > 0.05 && !this.padStarted) {
      this.ensureHarmonyPad();
    }
    if (this.padGain) {
      const now = this.ctx.currentTime;
      this.padGain.gain.cancelScheduledValues(now);
      this.padGain.gain.setTargetAtTime(clamped * 0.065, now, 0.55);
    }
  }

  private ensureHarmonyPad(): void {
    if (!this.ctx || !this.masterGain || this.padStarted) return;
    const ctx = this.ctx;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;

    // Acorde suave abierto Cmaj9 como cama armónica en Flujo.
    const freqs = [130.81, 196.0, 246.94, 293.66];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0.25;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    }

    filter.connect(padGain);
    padGain.connect(this.masterGain);
    this.padGain = padGain;
    this.padStarted = true;
  }

  private startSeaBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.seaStarted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 135;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const seaGain = ctx.createGain();
    seaGain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(seaGain);
    seaGain.connect(this.masterGain);

    src.start();
    lfo.start();
    seaGain.gain.setTargetAtTime(0.055, ctx.currentTime, 1.4);

    this.seaGain = seaGain;
    this.seaStarted = true;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    detune = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.mutedValue) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delaySec;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (detune !== 0) osc.detune.setValueAtTime(detune, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(start);
    osc.stop(start + durationSec + 0.04);
  }

  private playNoiseBurst(filterFreq: number, q: number, durationSec: number, volume: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.mutedValue) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 0.8, durationSec + 0.04);
  }

  playMaterialPaint(materialId: MaterialId, areaNorm: number): void {
    if (!this.ctx || this.mutedValue) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPaintMs < 55) return;
    this.lastPaintMs = nowMs;

    const sizeFactor = Math.max(0, Math.min(1, areaNorm * 14));
    const jitter = (Math.random() - 0.5) * 14;

    switch (materialId) {
      case 'limewash':
        this.playNoiseBurst(1600 - sizeFactor * 300, 1.4, 0.14 + sizeFactor * 0.08, 0.16);
        this.playTone(SCALE_HZ[0] ?? 261.63, 0.16, 'sine', 0.04, 0, jitter);
        break;
      case 'lime_shadow':
        this.playNoiseBurst(920, 1.1, 0.2, 0.13);
        this.playTone(SCALE_HZ[2] ?? 329.63, 0.26, 'sine', 0.055, 0, jitter);
        break;
      case 'aegean_watercolor':
        this.playTone(340 - sizeFactor * 80, 0.28, 'sine', 0.11, 0, jitter);
        this.playNoiseBurst(1200, 2.2, 0.26, 0.09);
        break;
      case 'terracotta_oil':
        this.playNoiseBurst(540, 0.9, 0.22, 0.18);
        this.playTone(196 + (1 - sizeFactor) * 45, 0.22, 'triangle', 0.08, 0, jitter);
        break;
      case 'ceramic_glaze':
        this.playTone(SCALE_HZ[5] ?? 523.25, 0.22, 'sine', 0.09, 0, jitter);
        this.playTone((SCALE_HZ[5] ?? 523.25) * 1.5, 0.12, 'sine', 0.035, 0.02);
        break;
      case 'bougainvillea':
        this.playNoiseBurst(2100, 1.8, 0.12, 0.1);
        this.playTone(SCALE_HZ[4] ?? 440, 0.22, 'triangle', 0.06, 0, jitter);
        break;
      case 'olive_foliage':
        this.playNoiseBurst(1350, 1.3, 0.18, 0.12);
        this.playTone(SCALE_HZ[3] ?? 392, 0.24, 'sine', 0.055, 0, jitter);
        break;
      case 'gold_leaf':
        this.playTone(SCALE_HZ[7] ?? 659.25, 0.52, 'sine', 0.1, 0, jitter * 0.5);
        this.playTone((SCALE_HZ[7] ?? 659.25) * 2.0, 0.3, 'sine', 0.04, 0.02);
        break;
    }

    // Capa musical adaptativa en modo Flujo según nivel de Armonía.
    if (this.harmonyLevel > 0.28) {
      const noteIdx = this.arpStep % SCALE_HZ.length;
      this.arpStep++;
      const freq = SCALE_HZ[noteIdx] ?? 392;
      // Guitarra/cuerda suave desde Armonía media.
      this.playTone(freq, 0.48, 'triangle', 0.035 + this.harmonyLevel * 0.04, 0.03);
      // Armónicos de marimba en Armonía alta.
      if (this.harmonyLevel > 0.65) {
        this.playTone(freq * 2, 0.36, 'sine', 0.032, 0.09);
      }
    }
  }

  playResonanceDrop(): void {
    this.playTone(196.0, 1.35, 'sine', 0.16, 0);
    const cascade = [329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    cascade.forEach((hz, i) => {
      this.playTone(hz, 0.85, i % 2 === 0 ? 'sine' : 'triangle', 0.07, 0.05 + i * 0.055);
    });
  }

  playCompassPing(): void {
    this.playTone(587.33, 0.35, 'sine', 0.07, 0);
    this.playTone(880.0, 0.45, 'sine', 0.05, 0.06);
  }

  playNumberComplete(): void {
    this.playTone(SCALE_HZ[3] ?? 392, 0.42, 'sine', 0.09, 0);
    this.playTone(SCALE_HZ[5] ?? 523.25, 0.48, 'sine', 0.09, 0.07);
    this.playTone(SCALE_HZ[7] ?? 659.25, 0.65, 'sine', 0.08, 0.14);
  }

  playLayerComplete(layerIndex: number): void {
    const base = Math.max(0, Math.min(3, layerIndex - 1));
    const notes = [
      SCALE_HZ[base],
      SCALE_HZ[base + 2],
      SCALE_HZ[base + 4],
      (SCALE_HZ[base] ?? 261.63) * 2,
    ];
    notes.forEach((hz, i) => {
      this.playTone(hz ?? 329.63, 0.85, 'sine', 0.09, i * 0.09);
    });
  }

  playArtworkComplete(): void {
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((hz, i) => {
      this.playTone(hz, 1.5, i % 2 === 0 ? 'sine' : 'triangle', 0.075, i * 0.11);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.seaGain = null;
      this.padGain = null;
      this.noiseBuffer = null;
      this.seaStarted = false;
      this.padStarted = false;
    }
  }
}
