import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getWalkingHeight, type WalkPose } from '../../config/world';
import { STANDING_GESTURES } from '../../config/standingGestures';
import { walkFrame } from '../../stores/useWalkStore';
import type { ActiveReaction, ActiveSpeechBubble, GraphicsQuality, Member } from '../../types';
import { StylizedChibiCharacter } from './StylizedChibiCharacter';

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
}

export function WalkingMember({ member, pose, reducedMotion, quality, reaction, bubble, speaking, onSelect, local = false }: WalkingMemberProps) {
  const root = useRef<THREE.Group>(null);
  const initial = useRef(pose).current;
  const initialPosition = useRef<[number, number, number]>([initial.x, getWalkingHeight(initial.x, initial.z) + (initial.height ?? 0), initial.z]).current;
  const initialRotation = useRef<[number, number, number]>([0, initial.yaw, 0]).current;
  const visibleHeight = useRef(initial.height ?? 0);
  const airborne = (pose.height ?? 0) > 0.08;
  const actionLabel = airborne ? 'Nhảy' : pose.gesture ? STANDING_GESTURES[pose.gesture.type].label : null;

  useFrame((_, delta) => {
    const group = root.current;
    if (!group) return;
    if (local) {
      const frame = walkFrame.pose ?? pose;
      group.position.set(frame.x, getWalkingHeight(frame.x, frame.z) + (frame.height ?? 0), frame.z);
      group.rotation.y = frame.yaw;
      return;
    }
    group.position.x = THREE.MathUtils.damp(group.position.x, pose.x, 15, delta);
    group.position.z = THREE.MathUtils.damp(group.position.z, pose.z, 15, delta);
    visibleHeight.current = THREE.MathUtils.damp(visibleHeight.current, pose.height ?? 0, 19, delta);
    group.position.y = getWalkingHeight(group.position.x, group.position.z) + visibleHeight.current;
    const turn = THREE.MathUtils.euclideanModulo(pose.yaw - group.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
    group.rotation.y += turn * (1 - Math.exp(-16 * delta));
  });

  return (
    <group ref={root} position={initialPosition} rotation={initialRotation} onClick={(event) => {
      if (event.delta > 4) return;
      event.stopPropagation();
      onSelect();
    }}>
      <StylizedChibiCharacter
        member={member}
        seatAngle={0}
        targetLookAngle={null}
        isSpeaking={speaking}
        isArriving={false}
        latestReaction={reaction}
        quality={quality}
        reducedMotion={reducedMotion}
        standing
        moving={pose.moving && !airborne}
        airborne={airborne}
        gesture={pose.gesture}
      />
      {!local && actionLabel && <Html position={[0, 2.16, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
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
