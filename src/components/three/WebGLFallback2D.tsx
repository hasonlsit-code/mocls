import { Flame, Home } from 'lucide-react';
import { APP_BRAND, UI_STRINGS } from '../../config/constants';
import { composeEnvironment } from '../../config/environments';
import { getMemberActivityIcon } from '../../config/statuses';
import { useAuthStore } from '../../stores/useAuthStore';
import { useCampfireStore } from '../../stores/useCampfireStore';
import { useUIStore } from '../../stores/useUIStore';

/**
 * Lightweight 2D illustrated fallback rendered automatically if the visitor's
 * browser or device does not support WebGL, preserving all 7 permanent seats,
 * live online presence, speech bubbles, reactions, and group chat.
 */
export function WebGLFallback2D() {
  const phase = useAuthStore((s) => s.phase);
  const seats = useAuthStore((s) => s.seats);
  const currentMember = useAuthStore((s) => s.currentMember);
  const time = useUIStore((s) => s.timeOfDay);
  const weather = useUIStore((s) => s.weather);
  const environment = composeEnvironment(time, weather);

  const onlinePresence = useCampfireStore((s) => s.onlinePresence);
  const speechBubbles = useCampfireStore((s) => s.speechBubbles);
  const activeReactions = useCampfireStore((s) => s.activeReactions);

  const isAuth = phase === 'ready' || phase === 'entering';

  // Arrange 7 seats in a visual circle around the central 2D campfire
  const seatAngles = [225, 270, 315, 0, 45, 90, 135];

  return (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-hidden"
      style={{ background: `linear-gradient(${environment.skyTopColor}, ${environment.skyHorizonColor} 48%, ${environment.snowDepth ? '#a7bfcc' : environment.groundColor} 75%)` }}
    >
      {/* Subtle starry backdrop */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: environment.starsOpacity * 0.5,
          backgroundImage:
            'radial-gradient(1.5px 1.5px at 18% 22%, #EDE2CB, transparent), radial-gradient(1px 1px at 62% 16%, #EDE2CB, transparent), radial-gradient(1.5px 1.5px at 82% 34%, #F6A34B, transparent), radial-gradient(1px 1px at 35% 44%, #EDE2CB, transparent)',
          backgroundSize: '260px 260px',
        }}
      />

      <div className="relative w-[min(90vw,540px)] h-[min(90vw,540px)] flex items-center justify-center">
        {/* Wooden Cabin Landmark Top */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="px-3.5 py-1.5 rounded-xl bg-wood/40 border border-ivory/20 flex items-center gap-2 shadow-hearth">
            <Home className="w-4 h-4 text-campfire" />
            <span className="font-display text-sm text-ivory tracking-wide">
              {APP_BRAND.name}
            </span>
          </div>
          <span className="mt-1 text-[10px] text-ivory/50">
            Chế độ 2D nhẹ (Thiết bị chưa bật WebGL)
          </span>
        </div>

        {/* Central Glowing Campfire */}
        <div className="relative w-28 h-28 rounded-full bg-campfire/15 border border-campfire/35 flex flex-col items-center justify-center shadow-ember">
          <Flame className="w-10 h-10 text-campfire animate-pulse" />
          <span className="text-[11px] text-ivory/80 mt-1 font-display italic">
            Đống lửa ấm
          </span>
        </div>

        {/* 7 Permanent Seats in a Circle */}
        {isAuth &&
          seatAngles.map((deg, idx) => {
            const seatIndex = idx + 1;
            const rad = (deg * Math.PI) / 180;
            const radiusPct = 37;
            const leftPct = 50 + Math.sin(rad) * radiusPct;
            const topPct = 53 + Math.cos(rad) * radiusPct;

            const member = seats.find((s) => s.seat_index === seatIndex) ?? null;
            const isOnline = Boolean(
              member &&
                (onlinePresence[member.id] ||
                  (currentMember && member.id === currentMember.id))
            );
            const bubble = member ? speechBubbles[member.id] : undefined;
            const reaction = member
              ? activeReactions.filter((r) => r.memberId === member.id).slice(-1)[0]
              : undefined;

            return (
              <div
                key={seatIndex}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group"
              >
                {reaction && (
                  <div className="mb-1 px-2 py-0.5 rounded-full bg-midnight/90 border border-campfire/40 text-sm animate-bounce">
                    {reaction.emoji}
                  </div>
                )}
                {bubble && (
                  <div className="mb-1 max-w-[140px] px-2.5 py-1 rounded-xl bg-ivory text-midnight text-[11px] font-medium text-center shadow">
                    {bubble.previewText}
                  </div>
                )}

                <div
                  className={`px-3 py-1.5 rounded-2xl border text-center transition-all ${
                    isOnline
                      ? 'bg-midnight/85 border-campfire/55 shadow-ember'
                      : 'bg-midnight/45 border-ivory/15 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{
                        backgroundColor: isOnline
                          ? member?.avatar_color || '#879A82'
                          : '#475569',
                      }}
                    />
                    <span className="text-xs font-medium text-ivory whitespace-nowrap">
                      {member?.full_name ?? `Ghế ${seatIndex}`}
                    </span>
                  </div>
                  <div className="text-[10px] text-ivory/60 mt-0.5">
                    {isOnline && <span aria-hidden="true">{getMemberActivityIcon(member?.status)} </span>}
                    {isOnline
                      ? member?.status || UI_STRINGS.seatOnlineTooltip
                      : UI_STRINGS.seatOfflineTooltip}
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
