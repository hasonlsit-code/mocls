import { useEffect } from 'react';
import { getSeatTransform } from '../config/constants';
import { campfireAudio } from '../services/audioEngine';
import type { AudibleVehicle, VehicleAudio } from '../services/vehicleAudio';
import { useAuthStore } from '../stores/useAuthStore';
import { navigatorSmoothCar, raceFeedback, rallySfx, useRaceStore } from '../stores/useRaceStore';
import { isRemoteSpeaking } from '../stores/useVoiceStore';
import { HORN_VISIBLE_MS, useWalkStore, walkFrame } from '../stores/useWalkStore';

export function useVehicleAudio() {
  const member = useAuthStore((state) => (state.phase === 'ready' ? state.currentMember : null));
  useEffect(() => {
    if (!member) return;
    const seat = getSeatTransform(member.seat_index);
    let mixer: VehicleAudio | null = null;
    let lastMud = rallySfx.mudSplat;
    let lastWiper = rallySfx.wiper;
    let lastWasher = rallySfx.washer;
    let lastFall = rallySfx.cliffFall;
    let lastBeep = rallySfx.radioBeep;

    const update = () => {
      const { localPose, peers } = useWalkStore.getState();
      const local = localPose && (walkFrame.pose ?? localPose);
      const raceState = useRaceStore.getState();
      const isNav = local?.race && raceState.role === 'navigator' && navigatorSmoothCar.valid;
      const x = isNav ? navigatorSmoothCar.x : local ? local.x : seat.position[0];
      const z = isNav ? navigatorSmoothCar.z : local ? local.z : seat.position[2];
      const yaw = isNav ? navigatorSmoothCar.yaw : local ? local.yaw : seat.rotationY;
      const now = Date.now();
      const radius = local?.race ? 82 : 32;
      const nearby: AudibleVehicle[] = [];

      for (const [key, { pose, seenAt }] of Object.entries(peers)) {
        if (key === member.id || now - seenAt > 8000 || pose.ride?.kind !== 'car' || pose.race !== local?.race || pose.floor !== local?.floor) continue;
        if (isNav && key === raceState.partnerId) continue;
        const dx = pose.x - x;
        const dz = pose.z - z;
        const distance = Math.hypot(dx, dz);
        if (distance >= radius) continue;
        nearby.push({
          key,
          car: pose.ride.id,
          speed: pose.ride.speed,
          level: 0.72 * (1 - distance / radius) ** 1.7,
          pan: Math.max(-1, Math.min(1, (dz * Math.sin(yaw) - dx * Math.cos(yaw)) / 13)),
          horn: pose.horn && now - seenAt <= HORN_VISIBLE_MS ? pose.horn : undefined,
        });
      }

      nearby.sort((a, b) => b.level - a.level);
      const vehicles = nearby.slice(0, 4);

      if (isNav) {
        const teamCar = raceState.view?.room?.teams.find((t) => t.teamId === raceState.teamId)?.carId ?? 'car';
        vehicles.push({
          key: 'nav-car',
          car: teamCar,
          speed: navigatorSmoothCar.speed,
          throttle: Math.abs(navigatorSmoothCar.speed) > 1 ? 0.8 : 0.1,
          level: 0.88,
          pan: -0.25,
        });
      } else if (local?.ride?.kind === 'car') {
        vehicles.push({
          key: member.id,
          car: local.ride.id,
          speed: local.ride.speed,
          throttle: walkFrame.throttle,
          level: 1,
          pan: 0,
          horn: local.horn && now - local.horn <= HORN_VISIBLE_MS ? local.horn : undefined,
        });
      }

      if (vehicles.length || local?.race) mixer = campfireAudio.getVehicleAudio();
      const raceSpeed = isNav ? navigatorSmoothCar.speed : local?.race && local.ride?.kind === 'car' ? local.ride.speed : 0;
      const feedback = local?.race && !isNav ? raceFeedback() : undefined;
      const boosting = isNav ? navigatorSmoothCar.boosting : feedback?.boosting ?? false;
      const drift = isNav ? Math.abs(navigatorSmoothCar.drift) : Math.abs(feedback?.drift ?? 0);
      const ducking = isRemoteSpeaking() ? 0.56 : 1;

      mixer?.update(vehicles, raceSpeed, boosting, feedback?.hit ?? 0, feedback?.impact ?? 0, drift, ducking);

      if (mixer) {
        if (rallySfx.mudSplat !== lastMud) {
          lastMud = rallySfx.mudSplat;
          mixer.playMudSplat(rallySfx.mudIntensity);
        }
        if (rallySfx.wiper !== lastWiper) {
          lastWiper = rallySfx.wiper;
          mixer.playWiper();
        }
        if (rallySfx.washer !== lastWasher) {
          lastWasher = rallySfx.washer;
          mixer.playWasherSpray();
        }
        if (rallySfx.cliffFall !== lastFall) {
          lastFall = rallySfx.cliffFall;
          mixer.playCliffFall();
        }
        if (rallySfx.radioBeep !== lastBeep) {
          lastBeep = rallySfx.radioBeep;
          mixer.playRadioBeep();
        }
      }
    };

    const interval = window.setInterval(update, 50);
    const unsubscribe = useWalkStore.subscribe((next, previous) => {
      const horn = next.localPose?.horn;
      if (
        (horn && horn !== previous.localPose?.horn) ||
        (next.peers !== previous.peers &&
          Object.entries(next.peers).some(([key, { pose }]) => pose.horn && pose.horn !== previous.peers[key]?.pose.horn))
      ) {
        update();
      }
    });
    return () => {
      window.clearInterval(interval);
      unsubscribe();
      mixer?.silence();
    };
  }, [member?.id, member?.seat_index]);
}
