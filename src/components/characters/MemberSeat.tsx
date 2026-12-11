import { useEffect, useMemo, useState } from 'react';
import { Html } from '@react-three/drei';
import { Armchair } from 'lucide-react';
import * as THREE from 'three';
import { getSeatTransform, UI_STRINGS } from '../../config/constants';
import { getMemberActivity, getMemberActivityIcon } from '../../config/statuses';
import type {
  ActiveReaction,
  ActiveSpeechBubble,
  GraphicsQuality,
  Member,
  SeatTransform,
} from '../../types';
import { StylizedChibiCharacter } from './StylizedChibiCharacter';
import { AwayCup } from './ActivityProps';

interface MemberSeatProps {
  seatTransform: SeatTransform;
  member: Member | null;
  isCurrentUser: boolean;
  hideAvatarInView: boolean;
  canSit: boolean;
  isOnline: boolean;
  isFocused: boolean;
  showLabels: boolean;
  speechBubble: ActiveSpeechBubble | null;
  memberReactions: ActiveReaction[];
  isSpeaking: boolean;
  isArriving: boolean;
  activeSpeakerSeatIndex: number | null;
  quality: GraphicsQuality;
  reducedMotion: boolean;
  onSelectMember: (member: Member) => void;
}

function createNameplateTexture(label: string, isOnline: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#4e3726';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isOnline ? 'rgba(246, 163, 75, 0.65)' : 'rgba(237, 226, 203, 0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 36px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = isOnline ? '#EDE2CB' : 'rgba(237, 226, 203, 0.72)';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function MemberSeat({
  seatTransform,
  member,
  isCurrentUser,
  hideAvatarInView,
  canSit,
  isOnline,
  isFocused,
  showLabels,
  speechBubble,
  memberReactions,
  isSpeaking,
  isArriving,
  activeSpeakerSeatIndex,
  quality,
  reducedMotion,
  onSelectMember,
}: MemberSeatProps) {
  const [hovered, setHovered] = useState(false);

  const plateLabel = member ? member.full_name : `Ghế #${seatTransform.seatIndex}`;
  const nameplateTex = useMemo(
    () => createNameplateTexture(plateLabel, isOnline),
    [plateLabel, isOnline]
  );

  useEffect(() => {
    return () => {
      nameplateTex.dispose();
    };
  }, [nameplateTex]);

  const targetLookAngle = useMemo(() => {
    if (
      !activeSpeakerSeatIndex ||
      !member ||
      activeSpeakerSeatIndex === member.seat_index
    ) {
      return null;
    }
    const speakerSeat = getSeatTransform(activeSpeakerSeatIndex);
    const dx = speakerSeat.position[0] - seatTransform.position[0];
    const dz = speakerSeat.position[2] - seatTransform.position[2];
    return Math.atan2(dx, dz);
  }, [activeSpeakerSeatIndex, member, seatTransform]);

  const latestReaction =
    memberReactions.length > 0 ? memberReactions[memberReactions.length - 1] : null;
  const activity = getMemberActivity(member?.status);
  const isAway = activity === 'away' && isOnline;

  return (
    <group
      position={seatTransform.position}
      rotation={[0, seatTransform.rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (member) {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        if (member) {
          onSelectMember(member);
        }
      }}
    >
      {/* Permanent Handcrafted Wooden Bench Seat */}
      <group>
        {/* Main Wooden Plank */}
        <mesh position={[0, 0.44, 0]} castShadow={quality !== 'low'} receiveShadow>
          <boxGeometry args={[1.06, 0.13, 0.52]} />
          <meshStandardMaterial
            color={canSit ? '#b78146' : hovered ? '#9c724f' : '#886142'}
            emissive={canSit ? '#e0a25d' : '#000000'}
            emissiveIntensity={canSit ? (hovered ? 0.38 : 0.18) : 0}
            roughness={0.86}
            flatShading
          />
        </mesh>

        {/* Sturdy Timber Legs */}
        {[-0.36, 0.36].map((lx, idx) => (
          <mesh
            key={idx}
            position={[lx, 0.21, 0]}
            castShadow={quality === 'high'}
            receiveShadow
          >
            <boxGeometry args={[0.16, 0.42, 0.42]} />
            <meshStandardMaterial color="#573d2a" roughness={0.92} flatShading />
          </mesh>
        ))}

        {/* Physical 3D Wooden Nameplate Mounted on Front-Facing Edge (facing campfire) */}
        <group position={[0, 0.31, 0.265]}>
          <mesh>
            <boxGeometry args={[0.76, 0.18, 0.03]} />
            <meshStandardMaterial color="#3f2b1d" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.018]}>
            <planeGeometry args={[0.72, 0.15]} />
            <meshStandardMaterial map={nameplateTex} roughness={0.78} />
          </mesh>
        </group>

        {/* Subtle Wooden Peg Online/Offline Indicator Beside Seat */}
        <group position={[0.62, 0.14, 0.12]}>
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.2, 6]} />
            <meshStandardMaterial color="#4e3726" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.09, 0]}>
            <sphereGeometry args={[0.048, 10, 10]} />
            <meshStandardMaterial
              color={isOnline ? '#9BE382' : '#505B63'}
              emissive={isOnline ? '#6FD658' : '#1E2830'}
              emissiveIntensity={isOnline ? 1.8 : 0.2}
            />
          </mesh>
        </group>
      </group>

      {member && canSit && (
        <Html position={[0, 0.83, 0]} center distanceFactor={7} zIndexRange={[18, 0]} occlude style={{ pointerEvents: 'none' }}>
          <button type="button" onClick={() => onSelectMember(member)} aria-label="Ngồi xuống ghế của bạn" className="hearth-pill pointer-events-auto cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] text-ivory flex items-center gap-1.5">
            <Armchair size={13} className="text-campfire" aria-hidden="true" /> Ghế của bạn
          </button>
        </Html>
      )}

      {/* Online 3D Chibi Character Sitting in Permanent Assigned Seat */}
      {isAway && !hideAvatarInView && <AwayCup />}
      {member && isOnline && !isAway && !hideAvatarInView && (
        <StylizedChibiCharacter
          member={member}
          seatAngle={seatTransform.angle}
          targetLookAngle={targetLookAngle}
          isSpeaking={isSpeaking}
          isArriving={isArriving}
          latestReaction={latestReaction}
          quality={quality}
          reducedMotion={reducedMotion}
        />
      )}

      {/* Floating 3D Speech Bubble, Emoji Reactions, Name & Hover Tooltip */}
      {member && showLabels && !hideAvatarInView && (
        <Html
          position={[0, isOnline && !isAway ? 1.72 : 0.89, 0]}
          center
          distanceFactor={8.5}
          zIndexRange={[20, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="flex flex-col items-center gap-1.5 min-w-[160px]">
            {/* Animated Emoji Reaction Above Head */}
            {latestReaction && (
              <div
                key={latestReaction.id}
                className="px-2.5 py-1 rounded-full bg-midnight/80 border border-campfire/40 shadow-ember flex items-center gap-1.5 animate-bounce"
              >
                <span className="text-xl leading-none">{latestReaction.emoji}</span>
                <span className="text-[11px] font-medium text-ivory whitespace-nowrap">
                  {latestReaction.label}
                </span>
              </div>
            )}

            {/* 6-Second 3D Speech Bubble Preview */}
            {isOnline && speechBubble && (
              <div
                key={speechBubble.id}
                className="relative max-w-[230px] px-3 py-2 rounded-2xl bg-ivory text-midnight text-xs font-medium leading-snug shadow-hearth border border-campfire/40 text-center break-words"
              >
                <span>{speechBubble.previewText}</span>
                <span
                  className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 bg-ivory rotate-45 border-r border-b border-campfire/40"
                  aria-hidden="true"
                />
              </div>
            )}

            {/* Online Character Name & Status Badge */}
            {isOnline && (
              <button
                type="button"
                title={isCurrentUser ? 'Góc nhìn thứ nhất' : undefined}
                onClick={() => onSelectMember(member)}
                className={`pointer-events-auto cursor-pointer px-2.5 py-1 rounded-full backdrop-blur-md border transition-all flex flex-col items-center ${
                  isCurrentUser || isFocused
                    ? 'bg-midnight/85 border-campfire/55 shadow-ember'
                    : 'bg-midnight/70 border-ivory/15'
                }`}
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-medium text-ivory tracking-wide">
                    {member.full_name}
                  </span>
                  {isCurrentUser && (
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-campfire/20 text-campfire">
                      Bạn
                    </span>
                  )}
                </div>

                {(activity !== 'chill' || hovered || isFocused) && (
                  <div className="mt-0.5 text-[10px] text-campfire-glow whitespace-nowrap">
                    <span aria-hidden="true">{getMemberActivityIcon(member.status)} </span>
                    {member.status || 'Đang chill'}
                  </div>
                )}
              </button>
            )}

            {/* Empty Seat Nameplate & Hover Waiting Tooltip */}
            {!isOnline && (
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`px-2.5 py-0.5 rounded-full backdrop-blur-sm border transition-opacity flex items-center gap-1.5 whitespace-nowrap ${
                    hovered
                      ? 'bg-midnight/85 border-ivory/30 opacity-100'
                      : 'bg-midnight/50 border-ivory/10 opacity-70'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400/60" />
                  <span className="text-[10px] text-ivory/75">{member.full_name}</span>
                </div>

                {hovered && (
                  <div className="px-3 py-1.5 rounded-xl bg-midnight/90 border border-ivory/20 shadow-hearth text-center whitespace-nowrap">
                    <div className="text-[10px] uppercase tracking-wider text-ivory/55">
                      {UI_STRINGS.seatOfflineTooltip}
                    </div>
                    <div className="text-[11px] text-ivory mt-0.5">
                      {UI_STRINGS.emptySeatWaiting(member.full_name)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
