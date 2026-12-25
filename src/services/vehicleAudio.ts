import type { CarId } from '../config/mapRides';

const ENGINES = {
  car: { pulse: 3, tone: 0.78, horn: [310, 403] },
  porsche: { pulse: 3, tone: 1.08, horn: [392, 494] },
  rangerover: { pulse: 4, tone: 0.81, horn: [335, 415] },
  mercedes: { pulse: 4, tone: 0.96, horn: [370, 465] },
  audi: { pulse: 3, tone: 1.03, horn: [400, 502] },
  vf9: { pulse: 1, tone: 1.12, horn: [414, 522] },
  lambo: { pulse: 5, tone: 1.16, horn: [426, 538] },
} as const satisfies Record<CarId, { pulse: number; tone: number; horn: readonly number[] }>;

const gearLimits = [36, 72, 112, 156, 204, 290] as const;

export function vehicleGear(kmh: number) {
  const gear = gearLimits.findIndex((limit) => kmh < limit);
  return gear === -1 ? gearLimits.length : gear + 1;
}

export interface AudibleVehicle {
  key: string;
  car: CarId;
  speed: number;
  throttle?: number;
  level: number;
  pan: number;
  horn?: number;
}

interface EngineVoice {
  car: CarId;
  firing: OscillatorNode;
  crank: OscillatorNode;
  turbo: OscillatorNode;
  turboGain: GainNode;
  grit: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  exhaust: GainNode;
  output: GainNode;
  pan: StereoPannerNode | null;
  speed: number;
  gear: number;
}

export class VehicleAudio {
  private readonly noise: AudioBuffer;
  private readonly wave: PeriodicWave;
  private readonly wind: AudioBufferSourceNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly windGain: GainNode;
  private readonly screech: AudioBufferSourceNode;
  private readonly screechFilter: BiquadFilterNode;
  private readonly screechGain: GainNode;
  private readonly masterGain: GainNode;
  private readonly voices = new Map<string, EngineVoice>();
  private readonly horns = new Map<string, number>();
  private impactId = 0;

  constructor(private readonly context: AudioContext, output: AudioNode) {
    this.masterGain = context.createGain();
    this.masterGain.gain.value = 1;
    this.masterGain.connect(output);

    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    let low = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const white = Math.random() * 2 - 1;
      low = low * 0.93 + white * 0.07;
      samples[i] = white * 0.58 + low * 0.42;
    }
    this.wave = context.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, 0.57, 0.3, 0.18, 0.13, 0.09, 0.04]));

    this.wind = this.noiseSource();
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 680;
    this.windFilter.Q.value = 0.52;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
    this.wind.start();

    this.screech = this.noiseSource();
    this.screechFilter = context.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1520;
    this.screechFilter.Q.value = 3.2;
    this.screechGain = context.createGain();
    this.screechGain.gain.value = 0;
    this.screech.connect(this.screechFilter).connect(this.screechGain).connect(this.masterGain);
    this.screech.start();
  }

  private noiseSource() {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    return source;
  }

  private startEngine(car: CarId, speed: number): EngineVoice {
    const ctx = this.context;
    const firing = ctx.createOscillator();
    if (car === 'vf9') firing.type = 'triangle';
    else firing.setPeriodicWave(this.wave);
    const crank = ctx.createOscillator();
    crank.type = 'sine';
    const low = ctx.createGain();
    low.gain.value = car === 'vf9' ? 0.08 : 0.35;
    const turbo = ctx.createOscillator();
    turbo.type = 'sine';
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    const grit = this.noiseSource();
    const exhaust = ctx.createGain();
    exhaust.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    filter.Q.value = 0.65;
    const output = ctx.createGain();
    output.gain.value = 0;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    firing.connect(filter);
    crank.connect(low).connect(filter);
    turbo.connect(turboGain).connect(output);
    grit.connect(exhaust).connect(filter);
    filter.connect(output);
    if (pan) output.connect(pan).connect(this.masterGain);
    else output.connect(this.masterGain);
    firing.start();
    crank.start();
    turbo.start();
    grit.start();
    return { car, firing, crank, turbo, turboGain, grit, filter, exhaust, output, pan, speed, gear: vehicleGear(Math.abs(speed) * 3.6) };
  }

  private releaseEngine(voice: EngineVoice) {
    const now = this.context.currentTime;
    voice.output.gain.setTargetAtTime(0, now, 0.035);
    voice.firing.onended = () => { voice.output.disconnect(); voice.pan?.disconnect(); };
    for (const source of [voice.firing, voice.crank, voice.turbo, voice.grit]) source.stop(now + 0.14);
  }

  private exhaustPop() {
    const ctx = this.context;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.onended = () => gain.disconnect();
    src.start(now, 0.05, 0.11);
  }

  private horn(sample: AudibleVehicle) {
    const ctx = this.context;
    const now = ctx.currentTime;
    const level = ctx.createGain();
    level.gain.setValueAtTime(0.0001, now);
    level.gain.exponentialRampToValueAtTime(0.22 * sample.level, now + 0.032);
    level.gain.setValueAtTime(0.18 * sample.level, now + 0.26);
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1630;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    filter.connect(level);
    if (pan) { pan.pan.value = sample.pan; level.connect(pan).connect(this.masterGain); }
    else level.connect(this.masterGain);
    ENGINES[sample.car].horn.forEach((frequency, index) => {
      const note = ctx.createOscillator();
      const mix = ctx.createGain();
      note.type = index === 0 ? 'sawtooth' : 'triangle';
      note.frequency.setValueAtTime(frequency * 0.97, now);
      note.frequency.exponentialRampToValueAtTime(frequency, now + 0.08);
      mix.gain.value = index === 0 ? 0.67 : 0.53;
      note.connect(mix).connect(filter);
      if (index === 0) note.onended = () => { level.disconnect(); pan?.disconnect(); };
      note.start(now);
      note.stop(now + 0.50);
    });
  }

  private impact(strength: number) {
    const ctx = this.context;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.26);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(strength * 0.42, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    source.connect(filter).connect(envelope).connect(this.masterGain);
    source.onended = () => envelope.disconnect();
    source.start(now, 0.15, 0.3);
  }

  playMudSplat(intensity = 0.7) {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(210, now + 0.2);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * Math.min(1.2, intensity), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.onended = () => gain.disconnect();
    src.start(now, Math.random() * 0.5, 0.24);
  }

  playWiper() {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.42]) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(offset === 0 ? 520 : 780, now + offset);
      filter.frequency.exponentialRampToValueAtTime(offset === 0 ? 840 : 480, now + offset + 0.34);
      filter.Q.value = 2.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.36);
      src.connect(filter).connect(gain).connect(this.masterGain);
      src.onended = () => gain.disconnect();
      src.start(now + offset, 0.2, 0.38);
    }
  }

  playWasherSpray() {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    gain.gain.setValueAtTime(0.22, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.onended = () => gain.disconnect();
    src.start(now, 0.1, 0.9);
    this.playWiper();
  }

  playCliffFall() {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 1.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    osc.connect(filter).connect(gain).connect(this.masterGain);
    osc.onended = () => gain.disconnect();
    osc.start(now);
    osc.stop(now + 1.2);
  }

  playRadioBeep() {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.setValueAtTime(1520, now + 0.055);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.onended = () => gain.disconnect();
    osc.start(now);
    osc.stop(now + 0.15);
  }

  update(
    samples: AudibleVehicle[],
    raceSpeed: number,
    boosting: boolean,
    impactId: number,
    impact: number,
    driftIntensity = 0,
    ducking = 1
  ) {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(ducking, now, 0.09);

    const keys = new Set(samples.map((sample) => sample.key));
    for (const [key, voice] of this.voices) {
      if (!keys.has(key)) { this.releaseEngine(voice); this.voices.delete(key); }
    }
    for (const sample of samples) {
      const previous = this.voices.get(sample.key);
      const voice = previous?.car === sample.car ? previous : this.startEngine(sample.car, sample.speed);
      if (voice !== previous) {
        if (previous) this.releaseEngine(previous);
        this.voices.set(sample.key, voice);
      }
      const speed = Math.abs(sample.speed);
      const kmh = speed * 3.6;
      const throttle = sample.throttle ?? (speed >= Math.abs(voice.speed) - 0.095 && speed > 0.3 ? 0.8 : 0.12);
      const gear = vehicleGear(kmh);
      const low = gearLimits[gear - 2] ?? 0;
      const high = gearLimits[gear - 1];
      const rev = Math.max(0, Math.min(1, (kmh - low) / Math.max(1, high - low)));
      const rpm = 960 + (gear === 1 ? 0 : 1950) + rev * (gear === 1 ? 4900 : 3800) + Math.max(0, throttle) * 290;
      const { pulse, tone } = ENGINES[sample.car];
      const electric = sample.car === 'vf9';
      const frequency = electric ? 54 + speed * 6.5 : (rpm / 60) * pulse * tone;
      voice.firing.frequency.setTargetAtTime(frequency, now, gear === voice.gear ? 0.068 : 0.032);
      voice.crank.frequency.setTargetAtTime(electric ? frequency * 1.49 : (rpm / 60) * tone * 1.03, now, 0.068);
      voice.turbo.frequency.setTargetAtTime(950 + speed * 26 + (boosting ? 650 : 0), now, 0.08);
      voice.turboGain.gain.setTargetAtTime(sample.level * (boosting ? 0.045 : Math.max(0, (speed - 28) / 1400)), now, 0.08);
      voice.filter.frequency.setTargetAtTime(electric ? 760 + speed * 14 : 380 + frequency * (1.2 + throttle * 0.92), now, 0.065);
      voice.exhaust.gain.setTargetAtTime(electric ? 0.015 + speed * 0.0014 : 0.03 + throttle * 0.105, now, 0.06);
      const gain = electric ? 0.024 + throttle * 0.032 + speed * 0.0013 : 0.072 + throttle * 0.086 + speed * 0.0015;
      voice.output.gain.setTargetAtTime(sample.level * gain * (gear === voice.gear ? 1 : 0.54), now, 0.056);
      voice.pan?.pan.setTargetAtTime(sample.pan, now, 0.068);

      if (sample.level > 0.5 && gear !== voice.gear && gear > voice.gear && kmh > 65 && !electric) {
        this.exhaustPop();
      }
      voice.speed = sample.speed;
      voice.gear = gear;
      if (sample.horn && this.horns.get(sample.key) !== sample.horn) {
        this.horns.set(sample.key, sample.horn);
        if (sample.level > 0.018) this.horn(sample);
      }
    }

    const air = Math.min(1.35, Math.abs(raceSpeed) / 58);
    this.windFilter.frequency.setTargetAtTime(580 + 1150 * air + (boosting ? 290 : 0), now, 0.12);
    this.windGain.gain.setTargetAtTime(air ** 2 * (boosting ? 0.42 : 0.28), now, 0.1);
    const screechLvl = Math.min(0.24, Math.max(0, driftIntensity - 0.14) * 0.52);
    this.screechFilter.frequency.setTargetAtTime(1250 + Math.abs(raceSpeed) * 9, now, 0.08);
    this.screechGain.gain.setTargetAtTime(screechLvl, now, 0.06);

    if (impactId !== this.impactId && impact > 0.07) this.impact(impact);
    this.impactId = impactId;
  }

  silence() {
    for (const voice of this.voices.values()) this.releaseEngine(voice);
    this.voices.clear();
    this.windGain.gain.setTargetAtTime(0, this.context.currentTime, 0.055);
    this.screechGain.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
  }

  dispose() {
    this.silence();
    this.wind.stop();
    this.screech.stop();
    this.windGain.disconnect();
    this.screechGain.disconnect();
    this.masterGain.disconnect();
  }
}
