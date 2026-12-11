import { type FormEvent, useEffect, useState } from 'react';
import { Camera, Check, CloudLightning, CloudMoon, CloudRain, CloudSnow, Leaf, MoonStar, RotateCcw, Sun, Sunrise, Sunset } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CAMERA_PRESET_OPTIONS } from '../../config/cameras';
import { TIME_LABELS, WEATHER_LABELS } from '../../config/environments';
import { REACTION_LIST } from '../../config/reactions';
import { getMemberActivityIcon, MEMBER_STATUS_PRESETS } from '../../config/statuses';
import { useCampfireActions } from '../../hooks/useRealtimeCampfire';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import { useWalkStore } from '../../stores/useWalkStore';
import type { TimeOfDayId, WeatherId } from '../../types';

type ActiveBottomMenu = 'camera' | 'environment' | 'status' | null;
const timeIcons = { morning: Sunrise, noon: Sun, sunset: Sunset, night: MoonStar };
const weatherIcons = { clear: CloudMoon, drizzle: CloudRain, storm: CloudLightning, snow: CloudSnow, autumn: Leaf };
const times = Object.keys(TIME_LABELS) as TimeOfDayId[];
const weathers = Object.keys(WEATHER_LABELS) as WeatherId[];

function SpaceOption({ Icon, label, selected, onClick }: { Icon: typeof Sun; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-9 items-center gap-1.5 rounded-lg border px-2 text-left text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-campfire ${
        selected ? 'border-campfire/40 bg-campfire/15 text-campfire' : 'border-ivory/10 bg-ivory/5 text-ivory/90 hover:bg-ivory/10'
      }`}
    >
      <Icon size={14} className="shrink-0" aria-hidden="true" /> {label}
      {selected && <Check size={13} className="ml-auto shrink-0" aria-hidden="true" />}
    </button>
  );
}

export function BottomControls() {
  const currentMember = useAuthStore((s) => s.currentMember);

  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const timeOfDay = useUIStore((s) => s.timeOfDay);
  const weather = useUIStore((s) => s.weather);
  const setCameraPreset = useUIStore((s) => s.setCameraPreset);
  const setTimeOfDay = useUIStore((s) => s.setTimeOfDay);
  const setWeather = useUIStore((s) => s.setWeather);
  const triggerCameraReset = useUIStore((s) => s.triggerCameraReset);
  const walking = useWalkStore((s) => s.localPose !== null);

  const { triggerReaction, changeStatus } = useCampfireActions();

  const [openMenu, setOpenMenu] = useState<ActiveBottomMenu>(null);
  const [customStatus, setCustomStatus] = useState('');

  const WeatherIcon = weather === 'clear' ? timeIcons[timeOfDay] : weatherIcons[weather];

  const currentCamLabel = CAMERA_PRESET_OPTIONS.find((option) => option.id === cameraPreset)?.label ?? 'Góc nhìn cân đối';

  useEffect(() => {
    if (walking) setOpenMenu((menu) => menu === 'environment' ? menu : null);
  }, [walking]);

  const toggleMenu = (menu: ActiveBottomMenu) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const handleCustomStatusSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customStatus.trim();
    if (!trimmed) return;
    await changeStatus(trimmed);
    setCustomStatus('');
    setOpenMenu(null);
  };

  return (
    <>
      {/* Bottom-Left: Camera Presets, Environment Presets & Member Status */}
      <div className={`fixed left-3 bottom-16 xl:left-5 xl:bottom-5 flex flex-wrap items-center gap-1.5 pointer-events-auto ${openMenu ? 'z-30' : 'z-20'}`}>
        {/* Camera Preset Selector */}
        {!walking && <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('camera')}
            className="hearth-pill rounded-full px-3 py-2 text-xs text-ivory flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-campfire" />
            <span className="hidden sm:inline">{currentCamLabel}</span>
            <span className="sm:hidden">Góc nhìn</span>
          </button>

          <AnimatePresence>
            {openMenu === 'camera' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute left-0 bottom-full mb-2 w-56 hearth-panel rounded-2xl p-2 space-y-1"
              >
                <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-ivory/50">
                  Chọn góc máy điện ảnh
                </div>
                {CAMERA_PRESET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCameraPreset(opt.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      cameraPreset === opt.id
                        ? 'bg-campfire/20 text-campfire font-medium'
                        : 'text-ivory/85 hover:bg-ivory/10'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {cameraPreset === opt.id && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>}

        <div>
          <button
            type="button"
            onClick={() => toggleMenu('environment')}
            aria-expanded={openMenu === 'environment'}
            title={`${TIME_LABELS[timeOfDay]} · ${WEATHER_LABELS[weather]}`}
            className="hearth-pill rounded-full px-3 py-2 text-xs text-ivory flex items-center gap-1.5 cursor-pointer"
          >
            <WeatherIcon className="w-3.5 h-3.5 text-campfire" aria-hidden="true" />
            <span>Không gian</span>
          </button>

          <AnimatePresence>
            {openMenu === 'environment' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute left-0 bottom-full mb-2 w-[min(20rem,calc(100vw-1.5rem))] hearth-panel rounded-2xl p-3 space-y-3"
              >
                <fieldset>
                  <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ivory/65">Thời gian</legend>
                  <div className="grid grid-cols-2 gap-1.5">
                    {times.map((time) => (
                      <SpaceOption key={time} Icon={timeIcons[time]} selected={time === timeOfDay} label={TIME_LABELS[time]} onClick={() => setTimeOfDay(time)} />
                    ))}
                  </div>
                </fieldset>
                <fieldset className="border-t border-ivory/10 pt-2">
                  <legend className="pr-2 text-[11px] font-semibold uppercase tracking-wider text-ivory/65">Thời tiết</legend>
                  <div className="grid grid-cols-2 gap-1.5">
                    {weathers.map((condition) => (
                      <SpaceOption key={condition} Icon={weatherIcons[condition]} selected={condition === weather} label={WEATHER_LABELS[condition]} onClick={() => setWeather(condition)} />
                    ))}
                  </div>
                </fieldset>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Member Status Selector */}
        {!walking && currentMember && (
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('status')}
              className="hearth-pill rounded-full px-3 py-2 text-xs text-ivory flex items-center gap-1.5 cursor-pointer max-w-[180px]"
            >
              <span aria-hidden="true" className="shrink-0">{getMemberActivityIcon(currentMember.status)}</span>
              <span className="truncate">{currentMember.status || 'Đang chill'}</span>
            </button>

            <AnimatePresence>
              {openMenu === 'status' && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute left-0 bottom-full mb-2 w-64 hearth-panel rounded-2xl p-2.5 space-y-2"
                >
                  <div className="px-1.5 text-[10px] uppercase tracking-wider text-ivory/50">
                    Tâm trạng bên đống lửa
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    {MEMBER_STATUS_PRESETS.map(({ label, icon }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={async () => {
                          await changeStatus(label);
                          setOpenMenu(null);
                        }}
                        className={`flex items-start gap-1.5 px-2 py-1.5 rounded-xl text-left text-[11px] transition-colors cursor-pointer ${
                          currentMember.status === label
                            ? 'bg-campfire/25 text-campfire font-medium'
                            : 'text-ivory/80 hover:bg-ivory/10'
                        }`}
                      >
                        <span aria-hidden="true">{icon}</span>
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleCustomStatusSubmit} className="flex gap-1 pt-1 border-t border-ivory/10">
                    <input
                      type="text"
                      value={customStatus}
                      onChange={(e) => setCustomStatus(e.target.value)}
                      placeholder="Hoặc tự viết trạng thái..."
                      maxLength={48}
                      className="flex-1 rounded-xl bg-midnight-deep/75 border border-ivory/15 px-2.5 py-1.5 text-[11px] text-ivory placeholder:text-ivory/40 focus:outline-none focus:border-campfire/60"
                    />
                    <button
                      type="submit"
                      disabled={!customStatus.trim()}
                      className="px-2.5 py-1.5 rounded-xl bg-campfire text-midnight-deep text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Lưu
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Bottom-Center: Interactive Emoji Reaction Toolbar + Camera Reset */}
      <div className="fixed left-3 sm:left-1/2 sm:-translate-x-1/2 bottom-3 sm:bottom-5 z-20 flex items-center gap-1.5 pointer-events-auto max-w-[calc(100vw-165px)] sm:max-w-none">
        <div className="hearth-pill rounded-full px-2 py-1 flex items-center gap-0.5 sm:gap-1 overflow-x-auto campfire-scroll">
          {REACTION_LIST.map((reaction) => (
            <button
              key={reaction.type}
              type="button"
              onClick={() => triggerReaction(reaction.type)}
              title={reaction.label}
              aria-label={reaction.label}
              className="group relative px-2 py-1.5 rounded-full hover:bg-ivory/12 active:scale-90 transition-all cursor-pointer shrink-0"
            >
              <span className="text-base sm:text-lg leading-none block group-hover:-translate-y-0.5 transition-transform">
                {reaction.emoji}
              </span>
            </button>
          ))}
        </div>

        {!walking && <button
          type="button"
          onClick={triggerCameraReset}
          title="Đặt lại góc nhìn mặc định"
          aria-label="Đặt lại góc nhìn mặc định"
          className="hearth-pill rounded-full p-2.5 text-ivory/85 hover:text-campfire cursor-pointer shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>}
      </div>
    </>
  );
}
