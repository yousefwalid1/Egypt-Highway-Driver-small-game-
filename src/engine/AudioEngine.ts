import { RadioStationId } from '../types/game';
import { VehicleSpec } from '../types/vehicle';

export type EngineAudioProfile = '4cyl' | 'v6v8' | 'turbo-sport' | 'diesel-van';

interface EngineTuning {
  baseMinHz: number;
  baseSpanHz: number;
  harmonicMult: number;
  filterMinHz: number;
  filterSpanHz: number;
  osc1Type: OscillatorType;
  osc2Type: OscillatorType;
  gainBoost: number;
}

const ENGINE_TUNINGS: Record<EngineAudioProfile, EngineTuning> = {
  '4cyl': {
    baseMinHz: 40,
    baseSpanHz: 135,
    harmonicMult: 2.0,
    filterMinHz: 260,
    filterSpanHz: 1550,
    osc1Type: 'sawtooth',
    osc2Type: 'triangle',
    gainBoost: 1.0,
  },
  v6v8: {
    baseMinHz: 34,
    baseSpanHz: 122,
    harmonicMult: 1.5,
    filterMinHz: 230,
    filterSpanHz: 1850,
    osc1Type: 'sawtooth',
    osc2Type: 'sawtooth',
    gainBoost: 1.15,
  },
  'turbo-sport': {
    baseMinHz: 46,
    baseSpanHz: 162,
    harmonicMult: 1.98,
    filterMinHz: 320,
    filterSpanHz: 2250,
    osc1Type: 'sawtooth',
    osc2Type: 'square',
    gainBoost: 1.08,
  },
  'diesel-van': {
    baseMinHz: 28,
    baseSpanHz: 86,
    harmonicMult: 1.33,
    filterMinHz: 170,
    filterSpanHz: 860,
    osc1Type: 'square',
    osc2Type: 'triangle',
    gainBoost: 1.18,
  },
};

export function resolveEngineProfile(spec: VehicleSpec): EngineAudioProfile {
  if (spec.bodyShape === 'microbus') return 'diesel-van';
  if (spec.bodyShape === 'coupe' || (spec.hasTurbo && spec.maxSpeedKmh >= 210 && spec.bodyShape === 'sedan')) {
    return 'turbo-sport';
  }
  if (spec.bodyShape === 'luxury-sedan' || spec.bodyShape === 'suv') {
    return 'v6v8';
  }
  return '4cyl';
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private tireGain: GainNode | null = null;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  private radioGain: GainNode | null = null;
  private radioStation: RadioStationId = 'off';
  private radioIntervalId: number | null = null;
  private radioStep = 0;

  private engineProfile: EngineAudioProfile = 'v6v8';
  private muted = false;
  private volume = 0.75;
  private initialized = false;
  private prevThrottle = 0;
  private lastBlowoffTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      const tuning = ENGINE_TUNINGS[this.engineProfile];

      // Engine harmonic synth
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = tuning.filterMinHz;
      engineFilter.Q.value = 2.4;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.08;

      const osc1 = ctx.createOscillator();
      osc1.type = tuning.osc1Type;
      osc1.frequency.value = tuning.baseMinHz;

      const osc2 = ctx.createOscillator();
      osc2.type = tuning.osc2Type;
      osc2.frequency.value = tuning.baseMinHz * tuning.harmonicMult;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Turbo spool whine
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1200;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Shared white noise buffer for wind & tire screech
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Wind rush
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 0.7;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();
      this.windGain = windGain;

      // Tire screech
      const tireSource = ctx.createBufferSource();
      tireSource.buffer = noiseBuffer;
      tireSource.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1650;
      tireFilter.Q.value = 4.5;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSource.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      tireSource.start();
      this.tireGain = tireGain;

      // Dual-tone horn
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      const h1 = ctx.createOscillator();
      h1.type = 'sawtooth';
      h1.frequency.value = 415;
      const h2 = ctx.createOscillator();
      h2.type = 'sawtooth';
      h2.frequency.value = 518;
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1800;
      h1.connect(hornFilter);
      h2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);
      h1.start();
      h2.start();
      this.hornOsc1 = h1;
      this.hornOsc2 = h2;
      this.hornGain = hornGain;

      // Police pursuit siren
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 660;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      // Radio bus
      const radioGain = ctx.createGain();
      radioGain.gain.value = 0.22;
      radioGain.connect(master);
      this.radioGain = radioGain;

      this.initialized = true;
      if (this.radioStation !== 'off') {
        this.startRadioLoop();
      }
    } catch {
      // Ignore if AudioContext blocked
    }
  }

  public setEngineProfile(spec: VehicleSpec): void {
    this.engineProfile = resolveEngineProfile(spec);
    const tuning = ENGINE_TUNINGS[this.engineProfile];
    if (this.engineOsc1) this.engineOsc1.type = tuning.osc1Type;
    if (this.engineOsc2) this.engineOsc2.type = tuning.osc2Type;
  }

  public setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
    if (!this.initialized) return;
    if (station === 'off') {
      this.stopRadioLoop();
    } else {
      this.startRadioLoop();
    }
  }

  private stopRadioLoop(): void {
    if (this.radioIntervalId !== null) {
      window.clearInterval(this.radioIntervalId);
      this.radioIntervalId = null;
    }
  }

  private startRadioLoop(): void {
    this.stopRadioLoop();
    if (!this.ctx || !this.radioGain) return;
    this.radioStep = 0;
    this.radioIntervalId = window.setInterval(() => {
      if (!this.ctx || !this.radioGain || this.muted || this.radioStation === 'off') {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.radioStep++;

      if (this.radioStation === 'cairo-synth') {
        // Egyptian Hijaz synthwave bassline + shimmering arp
        const hijaz = [146.83, 155.56, 196.0, 220.0, 233.08, 277.18, 293.66, 220.0];
        const freq = hijaz[step % hijaz.length];
        this.triggerRadioNote(now, freq, 'sawtooth', 0.14, 0.11, 900);
        if (step % 2 === 0) {
          this.triggerRadioNote(now, 73.42, 'triangle', 0.18, 0.16, 420);
        }
      } else if (this.radioStation === 'nile-lofi') {
        // Warm Rhodes chill chord progression
        const chords = [
          [261.63, 329.63, 392.0, 493.88],
          [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 349.23],
          [196.0, 246.94, 293.66, 392.0],
        ];
        if (step % 4 === 0) {
          const chord = chords[Math.floor(step / 4) % chords.length];
          for (const f of chord) {
            this.triggerRadioNote(now, f, 'sine', 0.52, 0.055, 1100);
          }
        }
      } else if (this.radioStation === 'desert-rock') {
        // Driving desert highway riff
        const riff = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 98.0];
        const f = riff[step % riff.length];
        this.triggerRadioNote(now, f, 'sawtooth', 0.16, 0.12, 1250);
      }
    }, 240);
  }

  private triggerRadioNote(
    when: number,
    freq: number,
    type: OscillatorType,
    durationSec: number,
    peakGain: number,
    cutoffHz: number,
  ): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, when);

    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(peakGain, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, when + durationSec);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.radioGain);
    osc.start(when);
    osc.stop(when + durationSec + 0.03);
  }

  public setSettings(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : volume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public update(params: {
    rpm: number;
    throttle: number;
    speedKmh: number;
    slipIntensity: number;
    hasTurbo: boolean;
    hornPressed: boolean;
    policePursuit: boolean;
    nitroActive: boolean;
    active: boolean;
    dt: number;
  }): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0.015, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.05);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const tuning = ENGINE_TUNINGS[this.engineProfile];
    const rpmNorm = Math.min(1.05, Math.max(0, params.rpm / 7500));
    const baseFreq = tuning.baseMinHz + rpmNorm * tuning.baseSpanHz;

    this.engineOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2?.frequency.setTargetAtTime(
      baseFreq * tuning.harmonicMult,
      now,
      0.04,
    );
    this.engineFilter?.frequency.setTargetAtTime(
      tuning.filterMinHz +
        rpmNorm * tuning.filterSpanHz +
        params.throttle * 680 +
        (params.nitroActive ? 550 : 0),
      now,
      0.05,
    );
    this.engineGain?.gain.setTargetAtTime(
      (0.058 + params.throttle * 0.075 + (params.nitroActive ? 0.03 : 0)) *
        tuning.gainBoost,
      now,
      0.06,
    );

    if (params.hasTurbo || params.nitroActive) {
      const boost = Math.max(
        params.nitroActive ? 0.85 : 0,
        Math.max(0, (params.rpm - 2400) / 5000) * params.throttle,
      );
      this.turboOsc?.frequency.setTargetAtTime(1100 + boost * 2400, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(boost * 0.026, now, 0.08);

      if (
        this.prevThrottle > 0.6 &&
        params.throttle < 0.15 &&
        params.rpm > 3800 &&
        now - this.lastBlowoffTime > 0.7
      ) {
        this.lastBlowoffTime = now;
        this.playTurboBlowoff();
      }
    } else {
      this.turboGain?.gain.setTargetAtTime(0, now, 0.05);
    }
    this.prevThrottle = params.throttle;

    const absSpeed = Math.abs(params.speedKmh);
    const windVol =
      absSpeed > 70 ? Math.min(0.11, ((absSpeed - 70) / 170) * 0.11) : 0;
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.1);

    this.tireGain?.gain.setTargetAtTime(params.slipIntensity * 0.09, now, 0.04);
    this.hornGain?.gain.setTargetAtTime(params.hornPressed ? 0.12 : 0, now, 0.02);

    if (params.policePursuit) {
      this.sirenPhase += params.dt * 2.4;
      const wail = 640 + Math.sin(this.sirenPhase * Math.PI * 2) * 210;
      this.sirenOsc?.frequency.setTargetAtTime(wail, now, 0.04);
      this.sirenGain?.gain.setTargetAtTime(0.042, now, 0.06);
    } else {
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  private playTurboBlowoff(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2600, now);
    osc.frequency.exponentialRampToValueAtTime(950, now + 0.18);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playImpact(strength: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    g.gain.setValueAtTime(Math.min(0.35, 0.12 + strength * 0.22), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playChime(positive = true): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(positive ? 587 : 310, now);
    osc.frequency.exponentialRampToValueAtTime(positive ? 880 : 210, now + 0.15);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playTrafficHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(370, now);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    o1.connect(g);
    g.connect(this.masterGain);
    o1.start(now);
    o1.stop(now + 0.3);
  }

  public playRadarShutter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public dispose(): void {
    this.stopRadioLoop();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.turboOsc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.sirenOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
  }
}
