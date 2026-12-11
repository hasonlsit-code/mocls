import { readSharedWorld, TIME_LABELS, WEATHER_LABELS, type SharedWorld } from '../config/environments';
import { useAuthStore } from '../stores/useAuthStore';
import { useUIStore } from '../stores/useUIStore';
import type { TimeOfDayId, WeatherId } from '../types';

let sender: ((world: SharedWorld) => void) | null = null;
let liveChanges = 0;
let saveTimer: number | null = null;

export function setWorldSender(next: ((world: SharedWorld) => void) | null) {
  sender = next;
}

function endpoint() {
  const { mode, sessionToken } = useAuthStore.getState();
  if (!sessionToken || mode === 'static_demo') return null;
  return { url: mode === 'supabase' ? '/api/campfire-world' : '/api/local-campfire/world', sessionToken };
}

function show(world: SharedWorld) {
  const ui = useUIStore.getState();
  if (ui.timeOfDay !== world.timeOfDay || ui.weather !== world.weather) ui.setEnvironment(world.timeOfDay, world.weather);
}

/** Someone else changed the space: everyone follows it. */
export function receiveSharedWorld(memberId: string, value: unknown) {
  const world = readSharedWorld(value);
  if (!world) return;
  liveChanges += 1;
  const ui = useUIStore.getState();
  if (ui.timeOfDay === world.timeOfDay && ui.weather === world.weather) return;
  show(world);
  const name = useAuthStore.getState().seats.find((member) => member.id === memberId)?.full_name ?? 'Một thành viên';
  ui.showToast(`${name} đã đổi không gian: ${TIME_LABELS[world.timeOfDay]} · ${WEATHER_LABELS[world.weather]}`);
}

/** Loads the space the group last chose, unless a live change arrived meanwhile. */
export async function loadSharedWorld() {
  const target = endpoint();
  if (!target) return;
  const before = liveChanges;
  try {
    const res = await fetch(target.url, { headers: { 'x-campfire-session': target.sessionToken } });
    if (!res.ok) return;
    const world = readSharedWorld(((await res.json()) as { world?: unknown }).world);
    if (world && before === liveChanges) show(world);
  } catch {
    // Keep the space already on screen.
  }
}

/** Changes the space for everyone at the campfire. */
export function changeSharedWorld(patch: { timeOfDay?: TimeOfDayId; weather?: WeatherId }) {
  const ui = useUIStore.getState();
  const world: SharedWorld = {
    timeOfDay: patch.timeOfDay ?? ui.timeOfDay,
    weather: patch.weather ?? ui.weather,
    changedBy: useAuthStore.getState().currentMember?.id ?? null,
    updatedAt: new Date().toISOString(),
  };
  liveChanges += 1;
  show(world);
  sender?.(world);
  const target = endpoint();
  if (!target) return;
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    const { timeOfDay, weather } = useUIStore.getState();
    void fetch(target.url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-campfire-session': target.sessionToken },
      body: JSON.stringify({ timeOfDay, weather }),
    }).catch(() => {});
  }, 350);
}
