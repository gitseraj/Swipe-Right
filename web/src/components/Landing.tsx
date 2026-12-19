import { motion } from 'framer-motion';
import { FileUp, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { APP_NAME } from '../lib';

const FLOATERS = [
  { t: 'React.js', x: '8%', y: '18%', r: -12 },
  { t: '₹32 LPA', x: '80%', y: '14%', r: 10 },
  { t: 'Remote 🌴', x: '84%', y: '62%', r: -8 },
  { t: 'Kubernetes', x: '6%', y: '70%', r: 8 },
  { t: '97% match', x: '70%', y: '84%', r: 6 },
  { t: 'GenAI', x: '18%', y: '88%', r: -6 },
];

export default function Landing({ onFile, onDemo, error }: { onFile: (f: File) => void; onDemo: () => void; error: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);

  return (
    <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
      {FLOATERS.map((f, i) => (
        <motion.div
          key={f.t}
          className="glass pointer-events-none absolute hidden rounded-full px-4 py-2 text-sm font-medium text-white/80 md:block"
          style={{ left: f.x, top: f.y, rotate: f.r }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: [0, -14, 0] }}
          transition={{ opacity: { delay: 0.4 + i * 0.1 }, y: { duration: 4 + i, repeat: Infinity, ease: 'easeInOut' } }}
        >
          {f.t}
        </motion.div>
      ))}

      <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-6 font-display text-sm tracking-[0.3em] text-white/60 uppercase">
        {APP_NAME}
      </motion.div>

      <motion.h1
        className="font-display text-5xl leading-[0.95] font-black md:text-7xl lg:text-8xl"
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.1, type: 'spring', stiffness: 80 }}
      >
        Job hunting,
        <br />
        <span className="text-gradient">but make it a match.</span>
      </motion.h1>

      <motion.p className="mt-6 max-w-xl text-lg text-white/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
        Drop your resume. We turn it into your dev card, then deal you real jobs from{' '}
        <span className="font-semibold text-white">1.25 lakh hirist listings</span>. Swipe right on the ones that spark joy.
      </motion.p>

      <motion.div
        className={`mt-10 w-full max-w-md cursor-pointer rounded-3xl border-2 border-dashed p-8 transition ${hover ? 'border-pink bg-pink/10' : 'border-white/20 bg-white/5'}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45 }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setHover(true);
        }}
        onDragLeave={() => setHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setHover(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
      >
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-pink to-amber shadow-[0_0_40px_-5px_#ff3d8b]">
          <FileUp className="h-7 w-7" />
        </div>
        <div className="font-display text-lg font-bold">Drop your resume</div>
        <div className="mt-1 text-sm text-white/60">PDF or text · we only read, never store</div>
        <input
          ref={input}
          type="file"
          accept=".pdf,.txt,.md"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
          }}
        />
      </motion.div>

      <motion.button
        className="mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white"
        onClick={onDemo}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        <Sparkles className="h-4 w-4 text-amber" /> No resume handy? Try a demo profile
      </motion.button>

      {error && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-xl bg-pink/15 px-4 py-2 text-sm text-pink">
          {error}
        </motion.div>
      )}

      <div className="absolute bottom-5 text-xs text-white/40">Powered by the hirist MCP · real jobs, real market data</div>
    </div>
  );
}
