import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BICYCLE_PEDALS, CAR_MODELS } from '../../config/mapRides';
import { raceGround } from '../../config/raceTrack';
import { furnitureKind, getPoseGround, getWalkingHeight, type WalkPose } from '../../config/world';
import { workoutPhase } from '../../config/workout';
import { STANDING_GESTURES } from '../../config/standingGestures';
import { walkFrame } from '../../stores/useWalkStore';
import type { ActiveReaction, ActiveSpeechBubble, GraphicsQuality, Member } from '../../types';
import { StylizedChibiCharacter } from './StylizedChibiCharacter';
import { Bicycle, Car, SwingSeat } from '../environment/MapRides';

const WORKOUT_LABELS = {
  chair: 'Đang ngồi', bed: 'Đang nằm nghỉ', treadmill: 'Đang chạy bộ', cycle: 'Đang đạp xe tập', press: 'Đang đẩy tạ',
  punch: 'Đang đấm bao cát', board: 'Đang vẽ chiến thuật',
} as const;

interface WalkingMemberProps {
  member: Member;
  pose: WalkPose;
  reducedMotion: boolean;
  quality: GraphicsQuality;
  reaction: ActiveReaction | null;
  bubble: ActiveSpeechBubble | null;
  speaking: boolean;
  onSelect: () => void;
  local?: boolean;
  firstPerson?: boolean;
}

export function WalkingMember({ member, pose, reducedMotion, quality, reaction, bubble, speaking, onSelect, local = false, firstPerson = false }: WalkingMemberProps) {
  const root = useRef<THREE.Group>(null);
  const initial = useRef(pose).current;
  const initialPosition = useRef<[number, number, number]>([initial.x, getPoseGround(initial) + (initial.height ?? 0), initial.z]).current;
  const initialRotation = useRef<[number, number, number]>([0, initial.yaw, 0]).current;
  const visibleHeight = useRef(initial.height ?? 0);
  const pedalAngle = useRef(0);
  const airborne = (pose.height ?? 0) > 0.08;
  const ride = pose.ride;
  const kind = furnitureKind(pose);
  const lying = kind === 'bed' || kind === 'press';
  const standingSpot = kind === 'treadmill' || kind === 'punch' || kind === 'board';
  const furnitureLabel = kind ? WORKOUT_LABELS[kind] : null;
  const actionLabel = ride ? (ride.kind === 'car' ? `Đang lái ${CAR_MODELS[ride.id].name}` : ride.kind === 'bike' ? 'Đang đạp xe' : 'Đang ngồi xích đu')
    : furnitureLabel ?? (airborne ? 'Nhảy' : pose.gesture ? STANDING_GESTURES[pose.gesture.type].label : null);

  useFrame(({ clock }, delta) => {
    if (kind === 'cycle') pedalAngle.current = workoutPhase.pedal(clock.getElapsedTime());
    const group = root.current;
    if (!group) return;
    if (local) {
      const frame = walkFrame.pose ?? pose;
      group.position.set(frame.x, getPoseGround(frame) + (frame.height ?? 0), frame.z);
      group.rotation.y = frame.yaw;
    } else {
      group.position.x = THREE.MathUtils.damp(group.position.x, pose.x, 15, delta);
      group.position.z = THREE.MathUtils.damp(group.position.z, pose.z, 15, delta);
      visibleHeight.current = THREE.MathUtils.damp(visibleHeight.current, pose.height ?? 0, 19, delta);
      const { x, z } = group.position;
      group.position.y = (pose.race ? raceGround(x, z) : pose.floor === undefined ? getWalkingHeight(x, z) : getPoseGround(pose)) + visibleHeight.current;
      const turn = THREE.MathUtils.euclideanModulo(pose.yaw - group.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
      group.rotation.y += turn * (1 - Math.exp(-16 * delta));
    }
    if (pose.race) {
      const { x, z } = group.position;
      const dx = 1.18 * Math.sin(group.rotation.y);
      const dz = 1.18 * Math.cos(group.rotation.y);
      group.rotation.order = 'YXZ';
      group.rotation.x = -Math.atan2(raceGround(x + dx, z + dz) - raceGround(x - dx, z - dz), 2.36);
    }
  });

  const avatar = !firstPerson && <StylizedChibiCharacter
        member={member}
        seatAngle={0}
        targetLookAngle={null}
        isSpeaking={speaking}
        isArriving={false}
        latestReaction={reaction}
        quality={quality}
        reducedMotion={reducedMotion}
        standing={!ride && (!kind || lying || standingSpot)}
        reclining={lying}
        workout={kind === 'press' ? 'press' : kind === 'punch' ? 'punch' : kind === 'board' ? 'draw' : undefined}
        driving={ride?.kind === 'car'}
        pedalAngle={ride?.kind === 'bike' || kind === 'cycle' ? pedalAngle : undefined}
        moving={!ride && (kind === 'treadmill' || (pose.moving && !airborne))}
        airborne={airborne}
        gesture={pose.gesture}
      />;
  return (
    <group ref={root} position={initialPosition} rotation={initialRotation} onClick={(event) => {
      if (event.delta > 4) return;
      event.stopPropagation();
      onSelect();
    }}>
      {ride?.kind === 'car' ? <Car id={ride.id} quality={quality} local={local} speed={ride.speed} steer={ride.steer}>
        <group position={CAR_MODELS[ride.id].seat as unknown as [number, number, number]} scale={CAR_MODELS[ride.id].scale}>{avatar}</group>
      </Car> : ride?.kind === 'bike' ? <Bicycle key={ride.id} id={ride.id} quality={quality} local={local} speed={ride.speed} steer={ride.steer} pedalAngle={pedalAngle}>
        <group position={[0, BICYCLE_PEDALS.riderY, BICYCLE_PEDALS.riderZ]}>{avatar}</group>
      </Bicycle> : ride?.kind === 'swing' ? <SwingSeat quality={quality} local={local} angle={ride.angle}>
        <group position={[0, -0.447, -0.052]}>{avatar}</group>
      </SwingSeat> : kind === 'bed' ? <group position={[0, 0.73, 0.62]} rotation={[-Math.PI / 2, 0, 0]}>{avatar}</group>
        : kind === 'press' ? <group position={[0, 0.5, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>{avatar}</group>
          : kind === 'treadmill' ? <group position={[0, 0.19, 0]}>{avatar}</group>
            : kind === 'cycle' ? <group position={[0, BICYCLE_PEDALS.riderY, 0]}>{avatar}</group>
              : kind === 'chair' ? <group position={[0, -0.07, 0]}>{avatar}</group> : avatar}
      {!local && !pose.race && actionLabel && <Html position={[0, 2.16, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <span className="whitespace-nowrap rounded-full border border-campfire/60 bg-[#192c28] px-2.5 py-1 text-xs font-semibold text-campfire-glow shadow-hearth">{actionLabel}</span>
      </Html>}
      {!local && <Html position={[0, 1.91, 0]} center distanceFactor={8.5} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className="flex flex-col items-center gap-1.5 min-w-[150px]">
          {!actionLabel && reaction && <span className="hearth-pill rounded-full px-2 py-1 text-xl" aria-label={reaction.label}>{reaction.emoji}</span>}
          {bubble && <span className="max-w-[230px] break-words rounded-xl bg-ivory px-3 py-2 text-center text-xs text-midnight">{bubble.previewText}</span>}
          <button type="button" aria-label={`Nhìn về phía ${member.full_name}`} onClick={onSelect} className="hearth-pill pointer-events-auto cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium text-ivory whitespace-nowrap">
            {member.full_name}
          </button>
        </div>
      </Html>}
    </group>
  );
}
