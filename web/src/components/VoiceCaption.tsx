import { AnimatePresence, motion } from 'framer-motion';
import { useVoice } from '../voice';

/** Live captions for the narrator, with a little equalizer. */
export default function VoiceCaption({ className = 'bottom-28 md:bottom-32' }: { className?: string }) {
  const { caption, loading } = useVoice();
  return (
    <AnimatePresence>
      {caption && (
        <motion.div
          key={caption}
          className={`pointer-events-none fixed inset-x-0 z-[60] mx-auto flex w-fit max-w-[min(560px,92vw)] items-center gap-3 rounded-2xl border border-white/15 bg-ink/80 px-4 py-3 shadow-[0_10px_40px_-10px_#ff3d8b] backdrop-blur-xl ${className}`}
          initial={{ y: 20, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 10, opacity: 0 }}
        >
          <div className="flex h-6 shrink-0 items-center gap-[3px]">
            {[0, 1, 2, 3, 4].map((k) => (
              <motion.span
                key={k}
                className="w-[3px] rounded-full bg-gradient-to-t from-pink to-amber"
                animate={loading ? { height: [4, 8, 4] } : { height: [6, 22, 10, 18, 6] }}
                transition={{ repeat: Infinity, duration: loading ? 0.9 : 0.7 + k * 0.08, delay: k * 0.07 }}
              />
            ))}
          </div>
          <div className="text-sm leading-snug text-white/90 italic">“{caption}”</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
