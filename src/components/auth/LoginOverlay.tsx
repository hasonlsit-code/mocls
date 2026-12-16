import { type FormEvent, useState } from 'react';
import { Flame, Loader2, Sparkles, FastForward } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { APP_BRAND, UI_STRINGS } from '../../config/constants';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { useAuthStore } from '../../stores/useAuthStore';
import { normalizeBirthDate } from '../../utils/birthDate';

const loginInputClass = 'w-full rounded-2xl bg-midnight-deep/75 border border-ivory/20 px-4 py-3 text-base sm:text-sm text-ivory placeholder:text-ivory/35 text-center focus:outline-none focus:border-campfire/70 focus:ring-2 focus:ring-campfire/20 transition-all';

export function LoginOverlay() {
  const phase = useAuthStore((s) => s.phase);
  const login = useAuthStore((s) => s.login);
  const skipEntrance = useAuthStore((s) => s.skipEntrance);
  const loginError = useAuthStore((s) => s.loginError);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [dateError, setDateError] = useState(false);
  const error = dateError ? 'Ngày sinh chưa hợp lệ. Bạn nhập theo mẫu dd/mm/yyyy nhé.' : loginError;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !fullName.trim()) return;
    const date = normalizeBirthDate(birthDate);
    if (birthDate.trim() && !date) {
      setDateError(true);
      return;
    }
    await login(fullName, date ?? '');
  };

  if (phase === 'ready') {
    return null;
  }

  return (
    <>
      {/* Subtle cinematic vignette behind login card */}
      <AnimatePresence>
        {(phase === 'login' || phase === 'checking') && (
          <motion.div
            key="login-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-30 flex flex-col items-center justify-between gap-3 overflow-y-auto px-4 py-7 sm:py-10 bg-gradient-to-b from-midnight/55 via-transparent to-midnight/75 pointer-events-auto"
          >
            {/* Top Subtle Mode Badge */}
            <div className="w-full max-w-md flex justify-center">
              {!isSupabaseConfigured && (
                <div className="px-3 py-1 rounded-full bg-midnight/70 border border-campfire/30 text-[11px] text-ivory/80 backdrop-blur-md flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-campfire" />
                  <span>Chế độ Demo Cục bộ · Kiểm thử trực quan trên trình duyệt</span>
                </div>
              )}
            </div>

            {/* Center Minimalist Login Form */}
            {phase === 'checking' ? (
              <div className="hearth-panel rounded-3xl px-7 py-6 flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-campfire animate-spin" />
                <span className="text-sm text-ivory/85">Đang nhóm lửa bên bình nguyên...</span>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.1 }}
                className="w-full max-w-[420px] hearth-panel rounded-3xl px-6 py-7 sm:px-8 sm:py-9 text-center"
              >
                {/* Campfire Emblem Logo */}
                <div className="mx-auto w-12 h-12 rounded-2xl bg-campfire/15 border border-campfire/35 flex items-center justify-center shadow-ember mb-4">
                  <Flame className="w-6 h-6 text-campfire" />
                </div>

                <p className="text-[11px] uppercase tracking-[0.24em] text-campfire/85 font-medium">
                  {APP_BRAND.englishSubtitle}
                </p>

                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ivory mt-1 tracking-wide">
                  {APP_BRAND.name}
                </h1>

                <p className="font-display italic text-lg text-ivory/90 mt-1.5">
                  {APP_BRAND.tagline}
                </p>

                <p className="text-xs text-ivory/65 mt-1 leading-relaxed">
                  {APP_BRAND.secondaryTagline}
                </p>

                <div className="my-5 h-px bg-gradient-to-r from-transparent via-ivory/15 to-transparent" />

                <form onSubmit={handleSubmit} autoComplete="off" className="text-left space-y-3.5">
                  <label
                    htmlFor="member-fullname-input"
                    className="block text-xs font-medium text-ivory/85 text-center"
                  >
                    {UI_STRINGS.loginPrompt}
                  </label>

                  <div>
                    <input
                      id="member-fullname-input"
                      name="campfire_identity_input"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={UI_STRINGS.loginPlaceholder}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="words"
                      spellCheck={false}
                      maxLength={80}
                      disabled={isSubmitting}
                      className={loginInputClass}
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="member-birthdate-input" className="block text-xs font-medium text-ivory/85 text-center">
                      Ngày sinh
                    </label>
                    <input
                      id="member-birthdate-input"
                      name="birthDate"
                      type="text"
                      inputMode="numeric"
                      placeholder="dd/mm/yyyy"
                      autoComplete="off"
                      maxLength={10}
                      value={birthDate}
                      disabled={isSubmitting}
                      aria-invalid={dateError}
                      className={loginInputClass}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const digits = raw.replace(/\D/g, '').slice(0, 8);
                        const appendedDigit = raw.length === birthDate.length + 1 &&
                          (/^\d+$/.test(raw) || /^\d{2}\/\d{3}$/.test(raw));
                        setBirthDate(appendedDigit
                          ? [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
                          : raw);
                        setDateError(false);
                      }}
                    />
                  </div>

                  {/* Validation Error Message */}
                  <AnimatePresence mode="wait">
                    {error && (
                      <motion.div
                        key={error}
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="rounded-2xl bg-red-950/55 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-200 text-center leading-relaxed"
                      >
                        {error}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <button
                    type="submit"
                    disabled={isSubmitting || !fullName.trim()}
                    className="w-full rounded-2xl bg-campfire hover:bg-campfire-glow disabled:opacity-45 disabled:hover:bg-campfire text-midnight-deep font-semibold text-sm py-3 px-5 shadow-ember transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang mở cổng bình nguyên...</span>
                      </>
                    ) : (
                      <span>{UI_STRINGS.loginSubmit}</span>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {/* Quiet poetic footer */}
            <p className="font-display italic text-sm text-ivory/65 tracking-wide text-center">
              “{APP_BRAND.closingQuote}”
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Skip Cinematic Entrance Button during camera fly-in */}
      <AnimatePresence>
        {phase === 'entering' && (
          <motion.div
            key="skip-entrance"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-7 left-1/2 -translate-x-1/2 z-30"
          >
            <button
              type="button"
              onClick={skipEntrance}
              className="hearth-pill rounded-full px-4 py-2 text-xs text-ivory/90 flex items-center gap-2 cursor-pointer shadow-hearth"
            >
              <FastForward className="w-3.5 h-3.5 text-campfire" />
              <span>Bỏ qua hoạt cảnh</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
