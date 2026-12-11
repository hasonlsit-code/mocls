import { useEffect } from 'react';
import { Eye, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';

export function WelcomeAndToast() {
  const phase = useAuthStore((s) => s.phase);
  const welcomeBanner = useAuthStore((s) => s.welcomeBanner);
  const dismissWelcome = useAuthStore((s) => s.dismissWelcome);

  const chillMode = useUIStore((s) => s.chillMode);
  const setChillMode = useUIStore((s) => s.setChillMode);
  const toastMessage = useUIStore((s) => s.toastMessage);
  const showToast = useUIStore((s) => s.showToast);

  useEffect(() => {
    if (phase !== 'ready' || !welcomeBanner) return;
    const timer = window.setTimeout(() => {
      dismissWelcome();
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [phase, welcomeBanner, dismissWelcome]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      showToast(null);
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [toastMessage, showToast]);

  return (
    <>
      {/* Welcome Banner ("Chào mừng [Full Name] trở về bình nguyên!") */}
      <AnimatePresence>
        {phase === 'ready' && welcomeBanner && !chillMode && (
          <motion.div
            key="welcome-banner"
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.45 }}
            onClick={dismissWelcome}
            className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto cursor-pointer"
          >
            <div className="hearth-panel rounded-full px-5 py-2.5 border-campfire/40 shadow-ember flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-campfire shrink-0" />
              <span className="font-display text-base sm:text-lg text-ivory whitespace-nowrap">
                {welcomeBanner}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Rate-Limit / Action Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key={toastMessage}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none"
          >
            <div className="hearth-panel rounded-full px-4 py-2 text-xs text-ivory shadow-hearth">
              {toastMessage}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimal Restore Button when Hide-Interface Mode ("Chỉ muốn ngồi chill") is Active */}
      <AnimatePresence>
        {chillMode && phase === 'ready' && (
          <motion.div
            key="restore-chill-ui"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-5 right-5 z-30 pointer-events-auto"
          >
            <button
              type="button"
              onClick={() => setChillMode(false)}
              className="hearth-pill rounded-full px-3.5 py-2 text-xs text-ivory/75 hover:text-ivory flex items-center gap-2 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-campfire" />
              <span>Hiện lại giao diện</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
