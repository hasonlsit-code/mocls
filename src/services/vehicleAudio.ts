import type { CarId } from '../config/mapRides';

const ENGINES = {
  car: { pulse: 2, tone: 0.88, horn: [348, 433] },
  porsche: { pulse: 3, tone: 1.06, horn: [392, 494] },
  rangerover: { pulse: 4, tone: 0.79, horn: [335, 415] },
  mercedes: { pulse: 4, tone: 0.94, horn: [370, 465] },
  audi: { pulse: 3, tone: 1, horn: [400, 502] },
  vf9: { pulse: 1, tone: 1.1, horn: [414, 522] },
  lambo: { pulse: 5, tone: 1.12, horn: [426, 538] },
} as const satisfies Record<CarId, { pulse: number; tone: number; horn: readonly number[] }>;

const gearLimits = [29, 53, 82, 117, 151, 194] as const;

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
  private readonly voices = new Map<string, EngineVoice>();
  private readonly horns = new Map<string, number>();
  private impactId = 0;

  constructor(private readonly context: AudioContext, private readonly output: AudioNode) {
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
    this.windFilter.frequency.value = 640;
    this.windFilter.Q.value = 0.51;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(output);
    this.wind.start();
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
    low.gain.value = car === 'vf9' ? 0.08 : 0.33;
    const grit = this.noiseSource();
    const exhaust = ctx.createGain();
    exhaust.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.55;
    const output = ctx.createGain();
    output.gain.value = 0;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    firing.connect(filter);
    crank.connect(low).connect(filter);
    grit.connect(exhaust).connect(filter);
    filter.connect(output);
    if (pan) output.connect(pan).connect(this.output);
    else output.connect(this.output);
    firing.start();
    crank.start();
    grit.start();
    return { car, firing, crank, grit, filter, exhaust, output, pan, speed, gear: vehicleGear(Math.abs(speed) * 3.6) };
  }

  private releaseEngine(voice: EngineVoice) {
    const now = this.context.currentTime;
    voice.output.gain.setTargetAtTime(0, now, 0.035);
    voice.firing.onended = () => { voice.output.disconnect(); voice.pan?.disconnect(); };
    for (const source of [voice.firing, voice.crank, voice.grit]) source.stop(now + 0.14);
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
    if (pan) { pan.pan.value = sample.pan; level.connect(pan).connect(this.output); }
    else level.connect(this.output);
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
    filter.frequency.setValueAtTime(1300, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 0.23);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(strength * 0.38, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    source.connect(filter).connect(envelope).connect(this.output);
    source.onended = () => envelope.disconnect();
    source.start(now, 0.15, 0.29);
  }

  update(samples: AudibleVehicle[], raceSpeed: number, boosting: boolean, impactId: number, impact: number) {
    const ctx = this.context;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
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
      const throttle = sample.throttle ?? (speed >= Math.abs(voice.speed) - 0.095 && speed > 0.3 ? 0.76 : 0.10);
      const gear = vehicleGear(kmh);
      const low = gearLimits[gear - 2] ?? 0;
      const high = gearLimits[gear - 1];
      const rev = Math.max(0, Math.min(1, (kmh - low) / (high - low)));
      const rpm = 930 + (gear === 1 ? 0 : 1780) + rev * (gear === 1 ? 4630 : 3500) + Math.max(0, throttle) * 245;
      const { pulse, tone } = ENGINES[sample.car];
      const electric = sample.car === 'vf9';
      const frequency = electric ? 49 + speed * 5.8 : rpm / 60 * pulse * tone;
      voice.firing.frequency.setTargetAtTime(frequency, now, gear === voice.gear ? 0.072 : 0.036);
      voice.crank.frequency.setTargetAtTime(electric ? frequency * 1.49 : rpm / 60 * tone * 1.03, now, 0.070);
      voice.filter.frequency.setTargetAtTime(electric ? 740 + speed * 13 : 355 + frequency * (1.15 + throttle * 0.86), now, 0.069);
      voice.exhaust.gain.setTargetAtTime(electric ? 0.015 + speed * 0.0015 : 0.027 + throttle * 0.095, now, 0.065);
      const gain = electric ? 0.024 + throttle * 0.030 + speed * 0.0012 : 0.070 + throttle * 0.082 + speed * 0.0014;
      voice.output.gain.setTargetAtTime(sample.level * gain * (gear === voice.gear ? 1 : 0.56), now, 0.059);
      voice.pan?.pan.setTargetAtTime(sample.pan, now, 0.068);
      voice.speed = sample.speed;
      voice.gear = gear;
      if (sample.horn && this.horns.get(sample.key) !== sample.horn) {
        this.horns.set(sample.key, sample.horn);
        if (sample.level > 0.018) this.horn(sample);
      }
    }
    const air = Math.min(1.15, Math.abs(raceSpeed) / 46);
    this.windFilter.frequency.setTargetAtTime(560 + 980 * air + (boosting ? 225 : 0), now, 0.14);
    this.windGain.gain.setTargetAtTime(air ** 2 * (boosting ? 0.38 : 0.25), now, 0.11);
    if (impactId !== this.impactId && impact > 0.07) this.impact(impact);
    this.impactId = impactId;
  }

  silence() {
    for (const voice of this.voices.values()) this.releaseEngine(voice);
    this.voices.clear();
    this.windGain.gain.setTargetAtTime(0, this.context.currentTime, 0.055);
  }

  dispose() {
    this.silence();
    this.wind.stop();
    this.windGain.disconnect();
  }
}
