import { ShieldAlert, Sliders, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import type { GraphicsQuality } from '../../types';

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string; desc: string }> = [
  { id: 'low', label: 'Thấp', desc: 'Tiết kiệm pin, tắt bóng đổ & hiệu ứng hậu kỳ' },
  { id: 'medium', label: 'Vừa', desc: 'Cân bằng độ mượt và ánh sáng ấm' },
  { id: 'high', label: 'Cao', desc: 'Đầy đủ bóng đổ mềm, đom đóm & ánh lửa Bloom' },
];

export function SettingsModal() {
  const mode = useAuthStore((s) => s.mode);
  const isOpen = useUIStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);

  const graphicsQuality = useUIStore((s) => s.graphicsQuality);
  const reducedMotion = useUIStore((s) => s.reducedMotion);
  const ambientVolume = useUIStore((s) => s.ambientVolume);
  const musicVolume = useUIStore((s) => s.musicVolume);

  const setGraphicsQuality = useUIStore((s) => s.setGraphicsQuality);
  const setReducedMotion = useUIStore((s) => s.setReducedMotion);
  const setAmbientVolume = useUIStore((s) => s.setAmbientVolume);
  const setMusicVolume = useUIStore((s) => s.setMusicVolume);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-40 bg-midnight-deep/65 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md hearth-panel rounded-3xl p-6 space-y-5 max-h-[88vh] overflow-y-auto campfire-scroll"
          >
            <div className="flex items-center justify-between border-b border-ivory/10 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-campfire" />
                <h2 className="font-display text-xl font-semibold text-ivory">
                  Cài đặt bình nguyên
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-full hover:bg-ivory/10 text-ivory/70 hover:text-ivory cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Graphics Quality */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-ivory/85 block">
                Chất lượng đồ họa 3D
              </label>
              <div className="grid grid-cols-3 gap-2">
                {QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setGraphicsQuality(q.id)}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      graphicsQuality === q.id
                        ? 'bg-campfire/20 border-campfire/55 text-ivory'
                        : 'bg-midnight-deep/50 border-ivory/10 text-ivory/70 hover:bg-ivory/10'
                    }`}
                  >
                    <div className="text-xs font-semibold">{q.label}</div>
                    <div className="text-[10px] text-ivory/55 mt-0.5 leading-tight">
                      {q.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Reduced Motion */}
            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-xs font-medium text-ivory">Giảm chuyển động</div>
                <div className="text-[11px] text-ivory/55">
                  Tắt chuyển cảnh camera dài và làm dịu dao động hạt
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reducedMotion}
                onClick={() => setReducedMotion(!reducedMotion)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  reducedMotion ? 'bg-campfire' : 'bg-ivory/20'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-midnight-deep transition-transform ${
                    reducedMotion ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Audio Levels */}
            <div className="space-y-3 pt-1 border-t border-ivory/10">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-ivory/80">
                  <span>Tiếng lửa tí tách, gió & rừng đêm</span>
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
                <div className="flex justify-between text-xs text-ivory/80">
                  <span>Nhạc nền acoustic êm dịu</span>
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
            </div>

            {/* Transparent Security & Backend Mode Disclosure */}
            <div className="rounded-2xl bg-midnight-deep/65 border border-ivory/12 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-campfire">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Lưu ý bảo mật & Kết nối</span>
              </div>
              <p className="text-[11px] text-ivory/65 leading-relaxed">
                Họ và tên là định danh nhận diện người nhà cho bản thử nghiệm, không thay thế mật khẩu bảo mật cao. Khi triển khai công khai trên Internet, hãy bật{' '}
                <code className="text-ivory/85">CAMPFIRE_REQUIRE_PIN=true</code> trên Supabase Edge Functions để kích hoạt mã PIN hoặc mã mời riêng cho từng thành viên.
              </p>
              <p className="text-[10px] text-ivory/45">
                Chế độ hiện tại:{' '}
                {mode === 'supabase'
                  ? 'Supabase Realtime & PostgreSQL (Đồng bộ đa thiết bị)'
                  : 'Máy chủ Demo Cục bộ (Kiểm thử trên máy local)'}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
