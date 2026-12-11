import { type FormEvent, useState } from 'react';
import { Camera, CloudMoon, RotateCcw, Sparkles, Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CAMERA_PRESET_OPTIONS } from '../../config/cameras';
import { ENVIRONMENT_PRESET_LIST } from '../../config/environments';
import { REACTION_LIST } from '../../config/reactions';
import { MEMBER_STATUS_PRESETS } from '../../config/statuses';
import { useCampfireActions } from '../../hooks/useRealtimeCampfire';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';

type ActiveBottomMenu = 'camera' | 'environment' | 'status' | null;

export function BottomControls() {
  const currentMember = useAuthStore((s) => s.currentMember);

  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const environmentPreset = useUIStore((s) => s.environmentPreset);
  const setCameraPreset = useUIStore((s) => s.setCameraPreset);
  const setEnvironmentPreset = useUIStore((s) => s.setEnvironmentPreset);
  const triggerCameraReset = useUIStore((s) => s.triggerCameraReset);

  const { triggerReaction, changeStatus } = useCampfireActions();

  const [openMenu, setOpenMenu] = useState<ActiveBottomMenu>(null);
  const [customStatus, setCustomStatus] = useState('');

  const currentEnvLabel =
    ENVIRONMENT_PRESET_LIST.find((e) => e.id === environmentPreset)?.label ?? 'Đêm đầy sao';

  const currentCamLabel =
    CAMERA_PRESET_OPTIONS.find((c) => c.id === cameraPreset)?.label ?? 'Góc nhìn cân đối';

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
      <div className="fixed left-3 bottom-16 xl:left-5 xl:bottom-5 z-20 flex flex-wrap items-center gap-1.5 pointer-events-auto">
        {/* Camera Preset Selector */}
        <div className="relative">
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
        </div>

        {/* Environment Preset Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('environment')}
            className="hearth-pill rounded-full px-3 py-2 text-xs text-ivory flex items-center gap-1.5 cursor-pointer"
          >
            <CloudMoon className="w-3.5 h-3.5 text-campfire" />
            <span>{currentEnvLabel}</span>
          </button>

          <AnimatePresence>
            {openMenu === 'environment' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute left-0 bottom-full mb-2 w-64 hearth-panel rounded-2xl p-2 space-y-1"
              >
                <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-ivory/50">
                  Không gian riêng của bạn
                </div>
                {ENVIRONMENT_PRESET_LIST.map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => {
                      setEnvironmentPreset(env.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      environmentPreset === env.id
                        ? 'bg-campfire/20 border border-campfire/35'
                        : 'hover:bg-ivory/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-ivory">
                      <span>{env.label}</span>
                      {environmentPreset === env.id && (
                        <Check className="w-3.5 h-3.5 text-campfire" />
                      )}
                    </div>
                    <div className="text-[10px] text-ivory/55 mt-0.5 leading-snug">
                      {env.description}
                    </div>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Member Status Selector */}
        {currentMember && (
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('status')}
              className="hearth-pill rounded-full px-3 py-2 text-xs text-ivory flex items-center gap-1.5 cursor-pointer max-w-[180px]"
            >
              <Sparkles className="w-3.5 h-3.5 text-campfire shrink-0" />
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
                    {MEMBER_STATUS_PRESETS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          await changeStatus(st);
                          setOpenMenu(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-left text-[11px] truncate transition-colors cursor-pointer ${
                          currentMember.status === st
                            ? 'bg-campfire/25 text-campfire font-medium'
                            : 'text-ivory/80 hover:bg-ivory/10'
                        }`}
                      >
                        {st}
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

        <button
          type="button"
          onClick={triggerCameraReset}
          title="Đặt lại góc nhìn mặc định"
          aria-label="Đặt lại góc nhìn mặc định"
          className="hearth-pill rounded-full p-2.5 text-ivory/85 hover:text-campfire cursor-pointer shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </>
  );
}
