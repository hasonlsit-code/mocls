import { useEffect } from 'react';
import { getSeatTransform } from '../config/constants';
import { campfireAudio } from '../services/audioEngine';
import type { AudibleVehicle, VehicleAudio } from '../services/vehicleAudio';
import { useAuthStore } from '../stores/useAuthStore';
import { raceFeedback } from '../stores/useRaceStore';
import { HORN_VISIBLE_MS, useWalkStore, walkFrame } from '../stores/useWalkStore';

export function useVehicleAudio() {
  const member = useAuthStore((state) => state.phase === 'ready' ? state.currentMember : null);
  useEffect(() => {
    if (!member) return;
    const seat = getSeatTransform(member.seat_index);
    let mixer: VehicleAudio | null = null;
    const update = () => {
      const { localPose, peers } = useWalkStore.getState();
      const local = localPose && (walkFrame.pose ?? localPose);
      const x = local ? local.x : seat.position[0];
      const z = local ? local.z : seat.position[2];
      const yaw = local ? local.yaw : seat.rotationY;
      const now = Date.now();
      const radius = local?.race ? 62 : 32;
      const nearby: AudibleVehicle[] = [];
      for (const [key, { pose, seenAt }] of Object.entries(peers)) {
        if (key === member.id || now - seenAt > 8000 || pose.ride?.kind !== 'car' || pose.race !== local?.race || pose.floor !== local?.floor) continue;
        const dx = pose.x - x;
        const dz = pose.z - z;
        const distance = Math.hypot(dx, dz);
        if (distance >= radius) continue;
        nearby.push({
          key, car: pose.ride.id, speed: pose.ride.speed, level: 0.72 * (1 - distance / radius) ** 1.7,
          pan: Math.max(-1, Math.min(1, (dz * Math.sin(yaw) - dx * Math.cos(yaw)) / 13)),
          horn: pose.horn && now - seenAt <= HORN_VISIBLE_MS ? pose.horn : undefined,
        });
      }
      nearby.sort((a, b) => b.level - a.level);
      const vehicles = nearby.slice(0, 4);
      if (local?.ride?.kind === 'car') {
        vehicles.push({
          key: member.id, car: local.ride.id, speed: local.ride.speed, throttle: walkFrame.throttle,
          level: 1, pan: 0, horn: local.horn && now - local.horn <= HORN_VISIBLE_MS ? local.horn : undefined,
        });
      }
      if (vehicles.length) mixer = campfireAudio.getVehicleAudio();
      const race = local?.race && local.ride?.kind === 'car' ? local.ride : null;
      const feedback = race ? raceFeedback() : undefined;
      mixer?.update(vehicles, race?.speed ?? 0, feedback?.boosting ?? false, feedback?.hit ?? 0, feedback?.impact ?? 0);
    };
    const interval = window.setInterval(update, 50);
    const unsubscribe = useWalkStore.subscribe((next, previous) => {
      const horn = next.localPose?.horn;
      if ((horn && horn !== previous.localPose?.horn) || (next.peers !== previous.peers &&
        Object.entries(next.peers).some(([key, { pose }]) => pose.horn && pose.horn !== previous.peers[key]?.pose.horn))) update();
    });
    return () => {
      window.clearInterval(interval);
      unsubscribe();
      mixer?.silence();
    };
  }, [member?.id, member?.seat_index]);
}
