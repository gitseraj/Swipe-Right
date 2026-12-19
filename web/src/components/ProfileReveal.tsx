import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { ArrowRight, Flame, Lock, TrendingUp } from 'lucide-react';
import type { Persona } from '../types';

const RARITY: Record<Persona['rarity'], { color: string; blurb: string }> = {
  Legendary: { color: '#ffb13d', blurb: 'Recruiters outnumber people like you' },
  Epic: { color: '#b76bff', blurb: 'More jobs than candidates for your stack' },
  Rare: { color: '#00d4ff', blurb: 'Healthy demand for your stack' },
  Common: { color: '#9aa4b2', blurb: 'Crowded market. Time to stand out' },
};

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 26}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" className="h-8 w-24" preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function DevCard({ persona, compact = false }: { persona: Persona; compact?: boolean }) {
  const mx = useMotionValue(0.5), my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [10, -10]), { stiffness: 150, damping: 15 });
  const ry = useSpring(useTransform(mx, [0, 1], [-12, 12]), { stiffness: 150, damping: 15 });
  const [c1, c2] = persona.archetype.gradient;
  const rar = RARITY[persona.rarity];

  return (
    <motion.div
      className={`relative ${compact ? 'w-72' : 'w-80 md:w-[22rem]'} shrink-0 rounded-[1.75rem] p-[2px]`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900, background: `linear-gradient(140deg, ${c1}, ${c2})`, boxShadow: `0 30px 80px -20px ${c1}aa` }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width);
        my.set((e.clientY - r.top) / r.height);
      }}
      onMouseLeave={() => {
        mx.set(0.5);
        my.set(0.5);
      }}
    >
      <div className="relative overflow-hidden rounded-[1.65rem] bg-ink-2 p-5">
        <div className="holo pointer-events-none absolute inset-0" />
        <div className="flex items-center justify-between text-xs font-bold tracking-widest uppercase">
          <span style={{ color: rar.color }}>★ {persona.rarity}</span>
          <span className="text-white/50">Lvl {persona.level}</span>
        </div>

        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl text-5xl" style={{ background: `linear-gradient(140deg, ${c1}55, ${c2}55)` }}>
            {persona.archetype.emoji}
          </div>
          <div className="min-w-0">
            <div className="truncate font-display text-xl font-bold">{persona.name}</div>
            <div className="truncate text-sm text-white/60">{persona.headline}</div>
            <div className="mt-1 text-xs text-white/50">
              {persona.experienceYears} yrs · {persona.levelName}
              {persona.city ? ` · ${persona.city}` : ''}
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-2xl bg-white/5 p-3">
          <div className="font-display text-lg leading-tight font-black" style={{ color: c1 }}>
            {persona.archetype.title}
          </div>
          <div className="mt-0.5 text-sm text-white/70">⚡ {persona.archetype.power}</div>
        </div>

        <div className="mt-4 space-y-2">
          {persona.stats.map((s, i) => (
            <div key={s.name} className="flex items-center gap-3 text-xs">
              <div className="w-20 text-white/60">{s.name}</div>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: `linear-gradient(90deg, ${c1}, ${c2})` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${s.value}%` }}
                  transition={{ delay: 0.5 + i * 0.12, duration: 0.9, ease: 'easeOut' }}
                />
              </div>
              <div className="w-6 text-right font-bold tabular-nums">{s.value}</div>
            </div>
          ))}
        </div>

        {!compact && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {persona.skills.slice(0, 9).map((s) => (
              <span key={s} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function ProfileReveal({ persona, onContinue }: { persona: Persona; onContinue: () => void }) {
  const rar = RARITY[persona.rarity];
  return (
    <div className="no-scrollbar flex h-full flex-col items-center overflow-y-auto px-6 py-10 lg:flex-row lg:justify-center lg:gap-16">
      <motion.div
        initial={{ rotateY: 180, scale: 0.6, opacity: 0 }}
        animate={{ rotateY: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 60, damping: 12 }}
        style={{ transformPerspective: 1200 }}
      >
        <div className="mb-4 text-center font-display text-sm tracking-[0.3em] text-white/50 uppercase">Your dev card</div>
        <DevCard persona={persona} />
        <div className="mt-4 text-center text-xs text-white/45">
          {persona.source === 'divyam'
            ? '✨ Resume read by an LLM, routed by Divyam'
            : persona.source === 'heuristic'
              ? 'Resume read by our quick parser'
              : 'Demo profile'}
        </div>
      </motion.div>

      <motion.div className="mt-10 w-full max-w-md lg:mt-0" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 }}>
        <h2 className="font-display text-3xl font-black">
          You’re <span style={{ color: rar.color }}>{persona.rarity}</span>.
        </h2>
        <p className="mt-1 text-white/60">{rar.blurb}. Live numbers from hirist:</p>

        <div className="mt-5 space-y-3">
          {persona.market.map((m, i) => (
            <motion.div
              key={m.skill}
              className="glass flex items-center gap-4 rounded-2xl p-4"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 + i * 0.15 }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-bold">
                  {i === 0 && <Flame className="h-4 w-4 text-amber" />}
                  {m.skill}
                </div>
                <div className="mt-0.5 text-sm text-white/60">
                  <span className="font-semibold text-white">{m.activeJobs.toLocaleString('en-IN')}</span> open roles · avg up to{' '}
                  <span className="font-semibold text-white">₹{m.avgMaxSalary} LPA</span>
                </div>
                {m.candidatesPerJob != null && (
                  <div className="mt-0.5 text-xs text-white/45">{m.candidatesPerJob} candidates per open job</div>
                )}
              </div>
              <Sparkline data={m.monthly.slice(0, -1).map((x) => x.jobs)} color={['#ff3d8b', '#ffb13d', '#00d4ff'][i]} />
            </motion.div>
          ))}
        </div>

        {persona.unlockNext.length > 0 && (
          <motion.div className="mt-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
            <div className="mb-2 flex items-center gap-2 text-sm text-white/60">
              <TrendingUp className="h-4 w-4" /> Skills to unlock next (often paired with yours)
            </div>
            <div className="flex flex-wrap gap-2">
              {persona.unlockNext.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/70">
                  <Lock className="h-3 w-3" /> {s}
                </span>
              ))}
            </div>
          </motion.div>
        )}

        <motion.button
          onClick={onContinue}
          className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink to-amber px-8 py-4 font-display text-lg font-bold shadow-[0_10px_40px_-10px_#ff3d8b]"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.6 }}
        >
          Start swiping <ArrowRight className="h-5 w-5" />
        </motion.button>
      </motion.div>
    </div>
  );
}
