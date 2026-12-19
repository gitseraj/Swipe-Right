import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

const STEPS = [
  'Reading your resume…',
  'Counting your semicolons…',
  'Matching skills against hirist’s catalogue…',
  'Asking the market what you’re worth…',
  'Rolling your character stats…',
  'Shuffling 1.25 lakh jobs…',
];

export default function Building() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, STEPS.length - 1)), 700);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <div className="relative h-44 w-44">
        {[0, 1, 2].map((k) => (
          <motion.div
            key={k}
            className="absolute inset-0 rounded-[2rem] border-2"
            style={{ borderColor: ['#ff3d8b', '#ffb13d', '#7b5cff'][k] }}
            animate={{ rotate: [k * 15, k * 15 + 360], scale: [1, 1.08, 1] }}
            transition={{ rotate: { duration: 6 - k, repeat: Infinity, ease: 'linear' }, scale: { duration: 2, repeat: Infinity } }}
          />
        ))}
        <motion.div
          className="absolute inset-6 flex items-center justify-center rounded-3xl bg-gradient-to-br from-pink to-amber text-6xl"
          animate={{ scale: [1, 1.12, 1] }}
          transition={{ duration: 0.9, repeat: Infinity }}
        >
          💘
        </motion.div>
      </div>
      <div className="h-10 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={i}
            className="font-display text-xl font-bold md:text-2xl"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -16, opacity: 0 }}
          >
            {STEPS[i]}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
