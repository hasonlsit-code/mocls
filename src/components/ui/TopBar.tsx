import { useState } from 'react';
import {
  EyeOff,
  CircleHelp,
  Fingerprint,
  Flame,
  Spade,
  LogOut,
  Map,
  Maximize2,
  Minimize2,
  Music,
  Newspaper,
  Settings,
  Shirt,
  Target,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { APP_BRAND, UI_STRINGS } from '../../config/constants';
import { campfireAudio } from '../../services/audioEngine';
import { useAuthStore } from '../../stores/useAuthStore';
import { useCampfireStore } from '../../stores/useCampfireStore';
import { useUIStore } from '../../stores/useUIStore';
import { getInitials } from '../../utils/formatTime';
import { selectCampfireMember } from '../../stores/useWalkStore';
import { VoiceChat } from '../chat/VoiceChat';

export function TopBar({ onOpenCards, onOpenSpy, onOpenWardrobe, onOpenGuide, onOpenMap, onOpenShooting, onOpenBulletin }: {
  onOpenCards: () => void; onOpenSpy: () => void; onOpenWardrobe: () => void; onOpenGuide: () => void;
  onOpenMap: () => void;
  onOpenShooting?: () => void; onOpenBulletin?: () => void;
}) {
  const mode = useAuthStore((s) => s.mode);
  const currentMember = useAuthStore((s) => s.currentMember);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const seats = useAuthStore((s) => s.seats);
  const logout = useAuthStore((s) => s.logout);

  const onlinePresence = useCampfireStore((s) => s.onlinePresence);
  const focusedMemberId = useCampfireStore((s) => s.focusedMemberId);

  const ambientVolume = useUIStore((s) => s.ambientVolume);
  const musicVolume = useUIStore((s) => s.musicVolume);
  const isMuted = useUIStore((s) => s.isMuted);
  const isAudioPopoverOpen = useUIStore((s) => s.isAudioPopoverOpen);
  const setAmbientVolume = useUIStore((s) => s.setAmbientVolume);
  const setMusicVolume = useUIStore((s) => s.setMusicVolume);
  const toggleMute = useUIStore((s) => s.toggleMute);
  const setAudioPopoverOpen = useUIStore((s) => s.setAudioPopoverOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const setChillMode = useUIStore((s) => s.setChillMode);

  const [showRoster, setShowRoster] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Unique online member count (always includes current authenticated member)
  const uniqueOnlineIds = new Set(Object.keys(onlinePresence));
  if (currentMember) uniqueOnlineIds.add(currentMember.id);
  const onlineCount = Math.min(7, uniqueOnlineIds.size);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore if fullscreen is blocked by browser container
    }
  };

  return (
    <header className="fixed top-0 inset-x-0 z-20 px-3.5 py-3 sm:px-5 sm:py-4 flex items-start justify-between gap-3 pointer-events-none">
      {/* Top-Left: Website Logo & Subtitle */}
      <div className="flex flex-col gap-1 pointer-events-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-midnight/75 border border-campfire/35 backdrop-blur-md flex items-center justify-center shadow-ember">
            <Flame className="w-4 h-4 text-campfire" />
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-semibold text-ivory leading-none tracking-wide drop-shadow">
              {APP_BRAND.name}
            </h1>
            <p className="text-[11px] text-ivory/70 mt-0.5 drop-shadow">
              {APP_BRAND.tagline}
            </p>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap gap-1.5">
          {onOpenBulletin && <button type="button" onClick={onOpenBulletin} className="hearth-pill rounded-full px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-ivory cursor-pointer">
            <Newspaper className="w-3.5 h-3.5 text-campfire" aria-hidden="true" /> Bản tin
          </button>}
          <button type="button" onClick={onOpenSpy} title="Ai là gián điệp? (I)" aria-label="Ai là gián điệp?" className="hearth-pill rounded-full px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-campfire-glow cursor-pointer">
            <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" /> Gián điệp
          </button>
          <button type="button" onClick={onOpenMap} title="Bản đồ (M)" className="hearth-pill rounded-full px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-campfire-glow cursor-pointer">
            <Map className="w-3.5 h-3.5" aria-hidden="true" /> Bản đồ
          </button>
        </div>

        {mode !== 'supabase' && (
          <span className="self-start mt-0.5 px-2.5 py-0.5 rounded-full bg-midnight/70 border border-campfire/30 text-[10px] text-campfire-glow backdrop-blur-sm">
            Chế độ Demo Cục bộ
          </span>
        )}
      </div>

      {/* Top-Right: Online Count, Sound, Chill Mode, Settings, User Avatar */}
      <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto flex-wrap justify-end">
        <button
          type="button"
          onClick={onOpenCards}
          className="hearth-pill rounded-full px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-campfire-glow cursor-pointer [@media(pointer:fine)]:hidden"
        >
          <Spade className="w-3.5 h-3.5" aria-hidden="true" />
          Chơi bài
        </button>
        <button type="button" onClick={onOpenGuide} title="Hướng dẫn (H)" aria-label="Hướng dẫn" className="hearth-pill grid h-8 w-8 place-items-center rounded-full text-campfire-glow cursor-pointer">
          <CircleHelp className="w-4 h-4" aria-hidden="true" />
        </button>
        <VoiceChat key={sessionToken} />
        {/* Online Member Counter + Expandable 7-Member Seat Roster */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowRoster((v) => !v);
              setAudioPopoverOpen(false);
              setShowUserMenu(false);
            }}
            className="hearth-pill rounded-full px-3 py-1.5 flex items-center gap-2 text-xs text-ivory cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <Users className="w-3.5 h-3.5 text-campfire hidden sm:inline" />
            <span className="font-medium whitespace-nowrap">
              {UI_STRINGS.onlineCounter(onlineCount)}
            </span>
          </button>

          <AnimatePresence>
            {showRoster && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute right-0 mt-2 w-72 hearth-panel rounded-2xl p-3 space-y-1.5"
              >
                <div className="text-[11px] font-medium text-ivory/65 px-1 pb-1 border-b border-ivory/10">
                  7 chiếc ghế bên đống lửa (chọn để hướng góc nhìn)
                </div>
                {seats.map((seat) => {
                  const online = uniqueOnlineIds.has(seat.id);
                  const focused = focusedMemberId === seat.id;
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => {
                        selectCampfireMember(seat.id);
                        setShowRoster(false);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        focused ? 'bg-campfire/20 border border-campfire/40' : 'hover:bg-ivory/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: online ? seat.avatar_color : '#475569',
                          }}
                        />
                        <div className="truncate">
                          <div className="text-xs font-medium text-ivory truncate">
                            {seat.full_name}
                          </div>
                          <div className="text-[10px] text-ivory/55 truncate">
                            {online
                              ? seat.status || UI_STRINGS.seatOnlineTooltip
                              : UI_STRINGS.seatOfflineTooltip}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                          online
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-ivory/5 text-ivory/45'
                        }`}
                      >
                        Ghế {seat.seat_index}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sound Toggle & Quick Volume Mixer */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              campfireAudio.unlockAndStart();
              setAudioPopoverOpen(!isAudioPopoverOpen);
              setShowRoster(false);
              setShowUserMenu(false);
            }}
            title="Âm thanh & Nhạc nền"
            aria-label="Âm thanh & Nhạc nền"
            className="hearth-pill rounded-full p-2 text-ivory/85 hover:text-ivory cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-ivory/50" />
            ) : (
              <Volume2 className="w-4 h-4 text-campfire" />
            )}
          </button>

          <AnimatePresence>
            {isAudioPopoverOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute right-0 mt-2 w-64 hearth-panel rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ivory">Không gian âm thanh</span>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-ivory/10 hover:bg-ivory/15 text-campfire cursor-pointer"
                  >
                    {isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-ivory/75">
                    <span className="flex items-center gap-1.5">
                      <Flame className="w-3 h-3 text-campfire" /> Lửa trại, gió & dế đêm
                    </span>
                    <span>{Math.round(ambientVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={ambientVolume}
                    onChange={(e) => setAmbientVolume(Number(e.target.value))}
                    className="w-full accent-campfire cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-ivory/75">
                    <span className="flex items-center gap-1.5">
                      <Music className="w-3 h-3 text-campfire" /> Nhạc nền không lời
                    </span>
                    <span>{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={musicVolume}
                    onChange={(e) => setMusicVolume(Number(e.target.value))}
                    className="w-full accent-campfire cursor-pointer"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Hide-Interface Chill Mode ("Chỉ muốn ngồi chill") */}
        <button
          type="button"
          onClick={() => setChillMode(true)}
          title={UI_STRINGS.chillModeLabel}
          className="hearth-pill rounded-full px-3 py-1.5 text-xs text-ivory/85 hover:text-ivory hidden md:flex items-center gap-1.5 cursor-pointer"
        >
          <EyeOff className="w-3.5 h-3.5 text-campfire" />
          <span>{UI_STRINGS.chillModeLabel}</span>
        </button>

        {/* Fullscreen Toggle */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title="Toàn màn hình"
          aria-label="Toàn màn hình"
          className="hearth-pill rounded-full p-2 text-ivory/85 hover:text-ivory hidden sm:flex cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>

        {/* Settings Trigger */}
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            setShowRoster(false);
            setShowUserMenu(false);
          }}
          title="Cài đặt bình nguyên"
          aria-label="Cài đặt bình nguyên"
          className="hearth-pill rounded-full p-2 text-ivory/85 hover:text-ivory cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Current User Avatar & Logout Dropdown */}
        {currentMember && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowUserMenu((v) => !v);
                setShowRoster(false);
                setAudioPopoverOpen(false);
              }}
              aria-label={`Mở menu của ${currentMember.full_name}`}
              aria-expanded={showUserMenu}
              className="hearth-pill rounded-full pl-1.5 pr-3 py-1 flex items-center gap-2 cursor-pointer"
            >
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-midnight-deep shadow-inner"
                style={{ backgroundColor: currentMember.avatar_color }}
              >
                {getInitials(currentMember.full_name)}
              </span>
              <span className="text-xs font-medium text-ivory hidden sm:inline max-w-[130px] truncate">
                {currentMember.full_name}
              </span>
            </button>

            <AnimatePresence>
              {showUserMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute right-0 mt-2 w-56 hearth-panel rounded-2xl p-2.5 space-y-1.5"
                >
                  <div className="px-2.5 py-1.5 border-b border-ivory/10">
                    <div className="text-xs font-semibold text-ivory">
                      {currentMember.full_name}
                    </div>
                    <div className="text-[11px] text-ivory/60">
                      Ghế cố định số {currentMember.seat_index} · {currentMember.status}
                    </div>
                  </div>

                  <button type="button" onClick={() => { setShowUserMenu(false); onOpenCards(); }} className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-ivory hover:bg-ivory/10 flex items-center gap-2 cursor-pointer [@media(pointer:coarse)]:hidden">
                    <Spade className="w-4 h-4 text-campfire" /> Chơi bài <kbd className="ml-auto text-ivory/45">G</kbd>
                  </button>

                  {onOpenShooting && <button type="button" onClick={() => { setShowUserMenu(false); onOpenShooting(); }} className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-ivory hover:bg-ivory/10 flex items-center gap-2 cursor-pointer">
                    <Target className="w-4 h-4 text-campfire" /> Sân bắn súng
                  </button>}

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      onOpenWardrobe();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-ivory hover:bg-ivory/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Shirt className="w-4 h-4 text-campfire" />
                    <span>Tủ đồ</span>
                    <kbd className="ml-auto text-ivory/45 [@media(pointer:coarse)]:hidden">T</kbd>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChillMode(true);
                      setShowUserMenu(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-ivory/85 hover:bg-ivory/10 flex items-center gap-2 md:hidden cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5 text-campfire" />
                    <span>{UI_STRINGS.chillModeLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      logout();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-red-300 hover:bg-red-500/15 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{UI_STRINGS.logoutLabel}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </header>
  );
}
