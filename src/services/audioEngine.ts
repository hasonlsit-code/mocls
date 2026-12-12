import type { TimeOfDayId, WeatherId } from '../types';
import { VehicleAudio } from './vehicleAudio';

/**
 * Procedural Web Audio API cozy campfire soundscape engine.
 * Synthesizes 100% original audio layers:
 *  - Campfire crackling & warm hearth rumble
 *  - Countryside wind, forest rustle and rain
 *  - Night insects (distant soothing crickets)
 *  - Optional nostalgic acoustic pentatonic instrumental chords
 *
 * Strictly obeys browser autoplay policy: never starts AudioContext until explicit user gesture,
 * and falls back silently if Web Audio API is unavailable.
 */
class CampfireAudioEngine {
  private ctx: AudioContext | null = null;
  private vehicleAudio: VehicleAudio | null = null;
  private masterAmbientGain: GainNode | null = null;
  private masterMusicGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private insectGain: GainNode | null = null;

  private crackleTimer: number | null = null;
  private insectTimer: number | null = null;
  private musicTimer: number | null = null;

  private initialized = false;
  private isMuted = false;
  private ambientVolume = 0.65;
  private musicVolume = 0.35;
  private timeOfDay: TimeOfDayId = 'night';
  private weather: WeatherId = 'clear';
  private chordStep = 0;

  public async unlockAndStart(): Promise<boolean> {
    try {
      if (!this.initialized) {
        this.initGraph();
      }
      const ctx = this.ctx;
      if (!ctx) return false;
      if (ctx.state !== 'running') await ctx.resume();
      this.applyVolumes();
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  public setVolumes(ambient: number, music: number, muted: boolean): void {
    this.ambientVolume = Math.max(0, Math.min(1, ambient));
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.isMuted = muted;
    this.applyVolumes();
  }

  public setEnvironment(timeOfDay: TimeOfDayId, weather: WeatherId): void {
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.applyEnvironmentMix();
  }

  public getVehicleAudio(): VehicleAudio | null {
    if (this.ctx?.state !== 'running' || !this.masterAmbientGain) return null;
    this.vehicleAudio ??= new VehicleAudio(this.ctx, this.masterAmbientGain);
    return this.vehicleAudio;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Warm pink-brown blended noise
      data[i] = (lastOut + 0.045 * white) / 1.045;
      lastOut = data[i];
      data[i] *= 2.6;
    }
    return buffer;
  }

  private initGraph(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const ambientMaster = ctx.createGain();
    ambientMaster.gain.value = 0;
    ambientMaster.connect(ctx.destination);
    this.masterAmbientGain = ambientMaster;

    const musicMaster = ctx.createGain();
    musicMaster.gain.value = 0;
    musicMaster.connect(ctx.destination);
    this.masterMusicGain = musicMaster;

    const noiseBuffer = this.createNoiseBuffer(ctx, 4);

    // 1. Warm Hearth Fire Base Rumble
    const hearthSrc = ctx.createBufferSource();
    hearthSrc.buffer = noiseBuffer;
    hearthSrc.loop = true;
    const hearthFilter = ctx.createBiquadFilter();
    hearthFilter.type = 'lowpass';
    hearthFilter.frequency.value = 240;
    const hearthGain = ctx.createGain();
    hearthGain.gain.value = 0.34;
    hearthSrc.connect(hearthFilter);
    hearthFilter.connect(hearthGain);
    hearthGain.connect(ambientMaster);
    hearthSrc.start();

    // 2. Gentle Wind & Forest Leaves Ambience (LFO modulated bandpass)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 440;
    windFilter.Q.value = 1.8;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.09;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 180;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.14;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ambientMaster);
    windSrc.start();
    this.windGain = windGain;

    // 3. Rain Patter Layer (active during 'rainy_night')
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1350;
    rainFilter.Q.value = 0.7;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ambientMaster);
    rainSrc.start();
    this.rainGain = rainGain;

    // 4. Night Insects Gain Bus
    const insectGain = ctx.createGain();
    insectGain.gain.value = 0.08;
    insectGain.connect(ambientMaster);
    this.insectGain = insectGain;

    this.initialized = true;
    this.scheduleCrackles();
    this.scheduleInsects();
    this.scheduleMusicNotes();
    this.applyEnvironmentMix();
  }

  private scheduleCrackles(): void {
    const tick = () => {
      if (this.ctx && this.ctx.state === 'running' && !this.isMuted && this.ambientVolume > 0.01) {
        this.triggerFireCrackle();
      }
      const nextDelay = 120 + Math.random() * 480;
      this.crackleTimer = window.setTimeout(tick, nextDelay);
    };
    tick();
  }

  private triggerFireCrackle(): void {
    const ctx = this.ctx;
    const out = this.masterAmbientGain;
    if (!ctx || !out) return;

    const now = ctx.currentTime;
    const dur = 0.018 + Math.random() * 0.032;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i += 1) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ch.length * 0.35));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + Math.random() * 2400;
    bp.Q.value = 2.4;

    const gain = ctx.createGain();
    const peak = 0.07 + Math.random() * 0.16;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(now);
  }

  private scheduleInsects(): void {
    const tick = () => {
      if (this.ctx && this.ctx.state === 'running' && !this.isMuted && this.ambientVolume > 0.01) {
        if (this.weather === 'clear' || this.weather === 'autumn') {
          this.triggerCricketChirp();
        }
      }
      const nextDelay = 1800 + Math.random() * 3400;
      this.insectTimer = window.setTimeout(tick, nextDelay);
    };
    tick();
  }

  private triggerCricketChirp(): void {
    const ctx = this.ctx;
    const out = this.insectGain;
    if (!ctx || !out) return;

    const baseTime = ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 2);
    const freq = 3950 + Math.random() * 350;

    for (let i = 0; i < pulses; i += 1) {
      const start = baseTime + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.042);

      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.046);
    }
  }

  private scheduleMusicNotes(): void {
    // Cozy Korean indie / acoustic campfire pentatonic progression (Fmaj7 - Cmaj7 - Dm7 - Bbmaj7)
    const chords: number[][] = [
      [174.61, 261.63, 329.63, 440.0],
      [130.81, 261.63, 329.63, 392.0],
      [146.83, 261.63, 349.23, 440.0],
      [116.54, 220.0, 293.66, 349.23],
    ];

    const tick = () => {
      if (this.ctx && this.ctx.state === 'running' && !this.isMuted && this.musicVolume > 0.01) {
        const chord = chords[this.chordStep % chords.length];
        this.chordStep += 1;
        this.playWarmAcousticChord(chord);
      }
      this.musicTimer = window.setTimeout(tick, 4200);
    };
    tick();
  }

  private playWarmAcousticChord(notes: number[]): void {
    const ctx = this.ctx;
    const out = this.masterMusicGain;
    if (!ctx || !out) return;

    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.34 + Math.random() * 0.04;
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq * 2, start);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.09, start);
      subGain.gain.exponentialRampToValueAtTime(0.001, start + 1.1);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1150, start);
      filter.frequency.exponentialRampToValueAtTime(360, start + 3.2);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 3.6);

      osc.connect(filter);
      subOsc.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      osc.start(start);
      subOsc.start(start);
      osc.stop(start + 3.7);
      subOsc.stop(start + 1.3);
    });
  }

  private applyEnvironmentMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.rainGain) {
      const targetRain = this.weather === 'storm' ? 0.44 : this.weather === 'drizzle' ? 0.20 : 0;
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.5);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(this.weather === 'storm' ? 0.28 : this.weather === 'snow' ? 0.09 : 0.14, now, 0.7);
    }
    if (this.insectGain) {
      const targetInsect =
        this.timeOfDay === 'night'
          ? 0.08
          : this.timeOfDay === 'sunset'
            ? 0.05
            : this.timeOfDay === 'morning'
              ? 0.03
              : 0.0;
      this.insectGain.gain.setTargetAtTime(targetInsect, now, 0.5);
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterAmbientGain || !this.masterMusicGain) return;
    const now = this.ctx.currentTime;
    const targetAmbient = this.isMuted ? 0 : this.ambientVolume * 0.85;
    const targetMusic = this.isMuted ? 0 : this.musicVolume * 0.7;

    this.masterAmbientGain.gain.setTargetAtTime(targetAmbient, now, 0.12);
    this.masterMusicGain.gain.setTargetAtTime(targetMusic, now, 0.15);
  }

  /** Short synthesized elevator cues: a button click, the arrival chime, and a soft motor hum while the car travels. */
  public playLiftCue(kind: 'button' | 'chime' | 'travel', delaySeconds = 0, seconds = 0): void {
    const ctx = this.ctx;
    if (!ctx || this.isMuted || ctx.state !== 'running') return;
    try {
      const level = Math.max(0.2, this.ambientVolume);
      const start = ctx.currentTime + Math.max(0, delaySeconds);
      const tone = (frequency: number, at: number, peak: number, decay: number, type: OscillatorType = 'sine') => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(peak * level, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(at);
        oscillator.stop(at + decay + 0.05);
      };
      if (kind === 'button') {
        tone(2350, start, 0.035, 0.06, 'triangle');
        return;
      }
      if (kind === 'chime') {
        for (const [frequency, offset] of [[1318.5, 0], [1046.5, 0.34]] as const) {
          tone(frequency, start + offset, 0.075, 1.5);
          tone(frequency * 2.01, start + offset, 0.012, 0.6);
        }
        return;
      }
      const length = Math.max(0.6, seconds);
      const hum = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      hum.gain.setValueAtTime(0.0001, start);
      hum.gain.exponentialRampToValueAtTime(0.05 * level, start + 0.45);
      hum.gain.setValueAtTime(0.05 * level, start + length - 0.5);
      hum.gain.exponentialRampToValueAtTime(0.0001, start + length);
      filter.connect(hum);
      hum.connect(ctx.destination);
      for (const [frequency, type] of [[57, 'sine'], [114, 'triangle'], [171, 'sine']] as const) {
        const oscillator = ctx.createOscillator();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        oscillator.connect(filter);
        oscillator.start(start);
        oscillator.stop(start + length + 0.05);
      }
    } catch {
      // Cues are decorative; ignore audio failures.
    }
  }

  public dispose(): void {
    this.vehicleAudio?.dispose();
    this.vehicleAudio = null;
    if (this.crackleTimer) window.clearTimeout(this.crackleTimer);
    if (this.insectTimer) window.clearTimeout(this.insectTimer);
    if (this.musicTimer) window.clearTimeout(this.musicTimer);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.initialized = false;
  }
}

export const campfireAudio = new CampfireAudioEngine();
