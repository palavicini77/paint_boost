import type { MaterialId, PaintingTechnique } from '../core/types';

export type AssemblySoundMaterial =
  | 'stone'
  | 'wood'
  | 'plaster'
  | 'ceramic'
  | 'foliage'
  | 'water'
  | 'metal';

// Escala pentatónica mayor mediterránea (C4, D4, E4, G4, A4, C5, D5, E5).
const SCALE_HZ: ReadonlyArray<number> = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const ZEN_CHORD_HZ: ReadonlyArray<number> = [130.81, 196.0, 293.66, 329.63];

/**
 * Motor de audio táctil procedural con Web Audio API.
 * Incluye firma sonora por técnica de pintura, brisa marina, micro-clics
 * de interfaz y banda sonora zen generativa opcional (0 KB extra).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private seaGain: GainNode | null = null;
  private musicPadGain: GainNode | null = null;
  private musicNoteTimer: number | null = null;
  private seaStarted = false;
  private seaWanted = false;
  private musicWanted = false;
  private musicStarted = false;
  private mutedValue = false;
  private lastPaintMs = 0;
  private stepIdx = 0;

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

    // Buffer de ruido rosa suave para papel, espátula, tiza y brisa.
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
    if (this.musicWanted) this.startZenMusic();
  }

  setMuted(muted: boolean): void {
    this.mutedValue = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, now, 0.06);
    }
    this.syncMusicTimer();
  }

  toggleMute(): boolean {
    this.setMuted(!this.mutedValue);
    return this.mutedValue;
  }

  setAmbientMusicEnabled(enabled: boolean): void {
    this.musicWanted = enabled;
    if (!this.ctx || !this.masterGain) return;
    if (enabled && !this.musicStarted) {
      this.startZenMusic();
    } else if (this.musicPadGain) {
      const now = this.ctx.currentTime;
      this.musicPadGain.gain.cancelScheduledValues(now);
      this.musicPadGain.gain.setTargetAtTime(enabled ? 0.055 : 0.0, now, 0.9);
    }
    this.syncMusicTimer();
  }

  private startZenMusic(): void {
    if (!this.ctx || !this.masterGain || this.musicStarted) return;
    const ctx = this.ctx;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.06;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    for (const freq of ZEN_CHORD_HZ) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    }

    filter.connect(padGain);
    padGain.connect(this.masterGain);
    lfo.start();
    padGain.gain.setTargetAtTime(0.055, ctx.currentTime, 1.8);

    this.musicPadGain = padGain;
    this.musicStarted = true;
    this.syncMusicTimer();
  }

  private syncMusicTimer(): void {
    if (this.musicNoteTimer !== null) {
      window.clearTimeout(this.musicNoteTimer);
      this.musicNoteTimer = null;
    }
    if (!this.musicWanted || this.mutedValue || !this.ctx) return;

    const scheduleNext = (): void => {
      const delay = 2800 + Math.random() * 1900;
      this.musicNoteTimer = window.setTimeout(() => {
        this.musicNoteTimer = null;
        if (!this.musicWanted || this.mutedValue || !this.ctx) return;
        const hz = SCALE_HZ[Math.floor(Math.random() * SCALE_HZ.length)] ?? 392;
        this.playTone(hz, 1.65, 'sine', 0.032, 0, (Math.random() - 0.5) * 6);
        if (Math.random() > 0.62) {
          this.playTone(hz * 1.5, 1.25, 'triangle', 0.016, 0.38);
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  setSeaAmbientActive(active: boolean): void {
    this.seaWanted = active;
    if (!this.ctx || !this.masterGain) return;
    if (active && !this.seaStarted) {
      this.startSeaBed();
    } else if (this.seaGain) {
      const now = this.ctx.currentTime;
      this.seaGain.gain.cancelScheduledValues(now);
      this.seaGain.gain.setTargetAtTime(active ? 0.045 : 0.0, now, 0.9);
    }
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
    seaGain.gain.setTargetAtTime(0.045, ctx.currentTime, 1.4);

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
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.014);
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
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 0.8, durationSec + 0.04);
  }

  playUiTick(): void {
    if (!this.ctx || this.mutedValue) return;
    this.playTone(460, 0.055, 'sine', 0.028, 0, (Math.random() - 0.5) * 18);
  }

  playTechniquePaint(
    technique: PaintingTechnique,
    materialId: MaterialId,
    areaNorm: number,
  ): void {
    if (!this.ctx || this.mutedValue) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPaintMs < 55) return;
    this.lastPaintMs = nowMs;

    const sizeFactor = Math.max(0, Math.min(1, areaNorm * 16));
    const jitter = (Math.random() - 0.5) * 14;
    const baseHz = SCALE_HZ[this.stepIdx % SCALE_HZ.length] ?? 329.63;
    this.stepIdx++;

    switch (technique) {
      case 'watercolor': {
        const pitchOffset = materialId === 'aegean_watercolor' ? -40 : materialId === 'gold_leaf' ? 140 : 0;
        this.playNoiseBurst(1350 - sizeFactor * 280, 1.8, 0.2 + sizeFactor * 0.08, 0.11);
        this.playTone(Math.max(180, baseHz + pitchOffset), 0.26, 'sine', 0.07, 0, jitter);
        break;
      }
      case 'impasto': {
        this.playNoiseBurst(520 + (1 - sizeFactor) * 180, 0.85, 0.22 + sizeFactor * 0.06, 0.2);
        this.playTone(185 + (1 - sizeFactor) * 55, 0.18, 'triangle', 0.065, 0, jitter);
        break;
      }
      case 'stained_glass': {
        const glassHz = baseHz * 1.5;
        this.playTone(glassHz, 0.34, 'sine', 0.08, 0, jitter * 0.4);
        this.playTone(glassHz * 2.0, 0.18, 'sine', 0.032, 0.015);
        break;
      }
      case 'kintsugi': {
        this.playNoiseBurst(1900, 1.5, 0.12, 0.1);
        this.playTone(baseHz * 2.0, 0.46, 'sine', 0.065, 0.01, jitter * 0.3);
        break;
      }
      case 'chalk_dark': {
        this.playNoiseBurst(2400 - sizeFactor * 400, 1.3, 0.18, 0.14);
        this.playTone(baseHz, 0.22, 'triangle', 0.04, 0, jitter);
        break;
      }
      case 'pointillism': {
        this.playTone(baseHz * 1.25, 0.09, 'triangle', 0.085, 0, jitter * 0.5);
        this.playTone(baseHz * 2.5, 0.07, 'sine', 0.04, 0.045, jitter * 0.5);
        break;
      }
    }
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

  playZoneComplete(): void {
    this.playTone(329.63, 0.38, 'triangle', 0.07, 0);
    this.playTone(440.0, 0.44, 'sine', 0.08, 0.06);
    this.playTone(659.25, 0.72, 'sine', 0.085, 0.13);
  }

  playArtworkComplete(): void {
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((hz, i) => {
      this.playTone(hz, 1.5, i % 2 === 0 ? 'sine' : 'triangle', 0.075, i * 0.11);
    });
  }

  playAssemblyPick(): void {
    if (!this.ctx || this.mutedValue) return;
    this.playTone(390, 0.06, 'sine', 0.032, 0, 12);
    this.playNoiseBurst(1600, 1.8, 0.04, 0.035);
  }

  playAssemblyRotate(): void {
    if (!this.ctx || this.mutedValue) return;
    this.playTone(510, 0.055, 'triangle', 0.032, 0, -8);
    this.playTone(620, 0.05, 'sine', 0.022, 0.025);
  }

  playAssemblySnap(material: AssemblySoundMaterial, comboIndex = 0): void {
    if (!this.ctx || this.mutedValue) return;
    const scaleHz = SCALE_HZ[comboIndex % SCALE_HZ.length] ?? 329.63;
    switch (material) {
      case 'stone':
        this.playNoiseBurst(380, 1.1, 0.12, 0.18);
        this.playTone(135, 0.14, 'triangle', 0.095, 0);
        this.playTone(scaleHz * 0.75, 0.18, 'sine', 0.05, 0.025);
        break;
      case 'plaster':
        this.playNoiseBurst(680, 1.3, 0.1, 0.13);
        this.playTone(180, 0.12, 'triangle', 0.075, 0);
        this.playTone(scaleHz, 0.22, 'sine', 0.055, 0.02);
        break;
      case 'wood':
        this.playNoiseBurst(920, 1.8, 0.085, 0.14);
        this.playTone(235, 0.1, 'triangle', 0.09, 0);
        this.playTone(330, 0.09, 'sine', 0.045, 0.02);
        this.playTone(scaleHz, 0.2, 'sine', 0.045, 0.035);
        break;
      case 'ceramic':
        this.playTone(scaleHz * 1.5, 0.24, 'sine', 0.07, 0);
        this.playTone(scaleHz * 2.25, 0.14, 'sine', 0.035, 0.015);
        break;
      case 'foliage':
        this.playNoiseBurst(2100, 1.2, 0.16, 0.095);
        this.playTone(scaleHz * 1.0, 0.18, 'sine', 0.048, 0.02);
        break;
      case 'water':
        this.playNoiseBurst(1250, 2.1, 0.22, 0.11);
        this.playTone(scaleHz * 0.9, 0.28, 'sine', 0.06, 0.01);
        this.playTone(scaleHz * 1.35, 0.22, 'sine', 0.04, 0.055);
        break;
      case 'metal':
        this.playTone(scaleHz * 2.0, 0.36, 'sine', 0.068, 0);
        this.playTone(scaleHz * 3.0, 0.22, 'sine', 0.03, 0.012);
        break;
    }
  }

  playAssemblyWrong(): void {
    if (!this.ctx || this.mutedValue) return;
    this.playTone(210, 0.1, 'triangle', 0.042, 0);
    this.playTone(175, 0.12, 'triangle', 0.036, 0.06);
  }

  playStageComplete(): void {
    if (!this.ctx || this.mutedValue) return;
    const notes = [293.66, 392.0, 493.88, 587.33];
    notes.forEach((hz, i) => {
      this.playTone(hz, 0.68, i % 2 === 0 ? 'sine' : 'triangle', 0.068, i * 0.085);
    });
  }

  dispose(): void {
    if (this.musicNoteTimer !== null) {
      window.clearTimeout(this.musicNoteTimer);
      this.musicNoteTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.seaGain = null;
      this.musicPadGain = null;
      this.noiseBuffer = null;
      this.seaStarted = false;
      this.musicStarted = false;
    }
  }
}
