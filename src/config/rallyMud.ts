export type MudSplashSource = 'puddle' | 'roostertail' | 'drift';

export interface MudDrop {
  dx: number;
  dy: number;
  r: number;
}

export interface MudBlob {
  id: number;
  /** Normalized screen coordinates [0..1]. */
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
  lobes: number[];
  drops: MudDrop[];
  drip: number;
  maxDrip: number;
  alpha: number;
  /** 0 = chunky fresh mud, 1 = smeared wiper film. */
  smeared: number;
}

export interface MudState {
  blobs: MudBlob[];
  filmAlpha: number;
  coverage: number;
  wiperAt: number;
  wiperDuration: number;
  wiperCooldownUntil: number;
  washerAt: number;
  washerDuration: number;
  washerCooldownUntil: number;
  lastSplashAt: number;
  nextId: number;
}

export const WIPER_COOLDOWN_MS = 5500;
export const WIPER_DURATION_MS = 950;
export const WASHER_COOLDOWN_MS = 10_000;
export const WASHER_DURATION_MS = 1550;
export const MAX_MUD_COVERAGE = 95;

const MUD_PALETTE = ['#3b2413', '#4e3119', '#5a3a1e', '#2d1a0d', '#624022', '#442a15'] as const;

export function createMudState(): MudState {
  return {
    blobs: [],
    filmAlpha: 0,
    coverage: 0,
    wiperAt: 0,
    wiperDuration: WIPER_DURATION_MS,
    wiperCooldownUntil: 0,
    washerAt: 0,
    washerDuration: WASHER_DURATION_MS,
    washerCooldownUntil: 0,
    lastSplashAt: 0,
    nextId: 1,
  };
}

function makeBlob(id: number, source: MudSplashSource, scaleFactor: number): MudBlob {
  const spreadX = source === 'drift' ? 0.85 : 0.72;
  const centerBias = (Math.random() + Math.random()) * 0.5 - 0.5;
  const x = Math.max(0.04, Math.min(0.96, 0.5 + centerBias * spreadX + (Math.random() - 0.5) * 0.14));
  const y = Math.max(0.06, Math.min(0.92, (source === 'puddle' ? 0.44 : source === 'roostertail' ? 0.36 : 0.62) + (Math.random() - 0.5) * 0.56));
  const baseR = (source === 'puddle' ? 0.068 : source === 'roostertail' ? 0.056 : 0.036) * (0.7 + Math.random() * 0.72) * scaleFactor;
  const rx = baseR * (1.1 + Math.random() * 0.55);
  const ry = baseR * (0.78 + Math.random() * 0.5);
  const lobes = Array.from({ length: 12 }, () => 0.68 + Math.random() * 0.62);
  const dropCount = source === 'drift' ? 4 : 7;
  const drops = Array.from({ length: dropCount }, () => {
    const angle = Math.random() * Math.PI * 2;
    const dist = 1.05 + Math.random() * 1.15;
    return { dx: Math.cos(angle) * rx * dist, dy: Math.sin(angle) * ry * dist, r: baseR * (0.12 + Math.random() * 0.18) };
  });
  return {
    id,
    x,
    y,
    rx,
    ry,
    rot: (Math.random() - 0.5) * Math.PI,
    color: MUD_PALETTE[Math.floor(Math.random() * MUD_PALETTE.length)],
    lobes,
    drops,
    drip: 0,
    maxDrip: source === 'drift' ? 0.03 : 0.065 + Math.random() * 0.11,
    alpha: 0.92 + Math.random() * 0.08,
    smeared: 0,
  };
}

function recalcCoverage(state: MudState) {
  let area = state.filmAlpha * 46;
  for (const blob of state.blobs) {
    const weight = blob.smeared > 0.5 ? 0.36 : 1.0;
    area += blob.rx * blob.ry * Math.PI * 105 * blob.alpha * weight;
  }
  state.coverage = Math.min(MAX_MUD_COVERAGE, Math.max(0, 100 * (1 - Math.exp(-area / 95))));
}

/** Add chunky mud splatter to the windshield; caps effective occlusion at 95%. */
export function addMudSplash(state: MudState, amount: number, source: MudSplashSource, now = performance.now()) {
  const clamped = Math.max(0.15, Math.min(1.5, amount));
  const count = source === 'drift' ? Math.max(1, Math.round(clamped * 2)) : Math.max(2, Math.round(clamped * 4.5));
  const scaleFactor = 0.8 + clamped * 0.42;
  for (let i = 0; i < count; i += 1) {
    state.blobs.push(makeBlob(state.nextId++, source, scaleFactor));
  }
  if (state.blobs.length > 72) {
    state.blobs.splice(0, state.blobs.length - 72);
  }
  state.filmAlpha = Math.min(0.68, state.filmAlpha + (source === 'puddle' ? 0.055 : source === 'roostertail' ? 0.042 : 0.015) * clamped);
  state.lastSplashAt = now;
  recalcCoverage(state);
}

/** Step drips and extremely slow drying so mud stays a real hazard unless cleared. */
export function stepMud(state: MudState, dt: number, speed: number) {
  if (!state.blobs.length && state.filmAlpha <= 0.001) {
    state.coverage = 0;
    return;
  }
  const dripSpeed = 0.018 + Math.min(0.032, Math.abs(speed) * 0.0005);
  const dryRate = 0.0045;
  for (const blob of state.blobs) {
    if (blob.drip < blob.maxDrip) {
      blob.drip = Math.min(blob.maxDrip, blob.drip + dt * dripSpeed * (1 - blob.smeared * 0.6));
    }
    blob.alpha = Math.max(0, blob.alpha - dt * dryRate * (blob.smeared > 0.5 ? 1.8 : 0.45));
  }
  state.blobs = state.blobs.filter((blob) => blob.alpha > 0.04);
  state.filmAlpha = Math.max(0, state.filmAlpha - dt * 0.003);
  recalcCoverage(state);
}

/** Check if a normalized screen coordinate sits inside the twin wiper blade sweep arcs. */
function inWiperArc(x: number, y: number) {
  const dLeft = Math.hypot((x - 0.30) * 1.1, (y - 1.04) * 1.0);
  const dRight = Math.hypot((x - 0.72) * 1.1, (y - 1.04) * 1.0);
  return dLeft < 0.78 || dRight < 0.78;
}

/**
 * Driver wiper: slow 5.5s cooldown, smears heavy mud and clears only ~38% of coverage
 * so the Driver still struggles in heavy mud zones and relies on the Navigator.
 */
export function triggerDriverWiper(state: MudState, now = performance.now()): boolean {
  if (now < state.wiperCooldownUntil) return false;
  state.wiperAt = now;
  state.wiperDuration = WIPER_DURATION_MS;
  state.wiperCooldownUntil = now + WIPER_COOLDOWN_MS;
  const survivors: MudBlob[] = [];
  for (const blob of state.blobs) {
    if (!inWiperArc(blob.x, blob.y)) {
      survivors.push(blob);
      continue;
    }
    // Clear ~45% outright; smear the rest into streaky brown haze!
    if (Math.random() < 0.45) continue;
    blob.smeared = Math.min(1, blob.smeared + 0.85);
    blob.alpha *= 0.54;
    blob.rx *= 1.12;
    survivors.push(blob);
  }
  state.blobs = survivors;
  state.filmAlpha = Math.min(0.42, state.filmAlpha * 0.58 + 0.04);
  recalcCoverage(state);
  return true;
}

/**
 * Navigator Washer Assist: 10s cooldown, pressurized spray + double sweep clearing ~72% of mud & film!
 */
export function triggerNavigatorWash(state: MudState, now = performance.now()): boolean {
  if (now < state.washerCooldownUntil) return false;
  state.washerAt = now;
  state.washerDuration = WASHER_DURATION_MS;
  state.washerCooldownUntil = now + WASHER_COOLDOWN_MS;
  state.blobs = state.blobs.filter((blob) => {
    if (!inWiperArc(blob.x, blob.y)) return Math.random() > 0.55;
    if (Math.random() < 0.82) return false;
    blob.alpha *= 0.32;
    blob.smeared = 1;
    return blob.alpha > 0.06;
  });
  state.filmAlpha = Math.max(0, state.filmAlpha * 0.16);
  recalcCoverage(state);
  return true;
}
