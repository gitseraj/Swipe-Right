import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { companyColors, monogram, salary, shortCity } from '../lib';
import type { Job, Persona, Swipe } from '../types';

export function fireConfetti() {
  const colors = ['#ff3d8b', '#ffb13d', '#7b5cff', '#00d4ff', '#00e5a0'];
  confetti({ particleCount: 120, spread: 90, origin: { y: 0.6 }, colors });
  setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0 }, colors }), 200);
  setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1 }, colors }), 350);
}

export function MatchOverlay({ job, persona, onClose }: { job: Job | null; persona: Persona; onClose: () => void }) {
  useEffect(() => {
    if (job) fireConfetti();
  }, [job]);
  return (
    <AnimatePresence>
      {job && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/85 px-6 text-center backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="font-display text-5xl font-black italic md:text-7xl"
            initial={{ scale: 0.3, rotate: -10 }}
            animate={{ scale: 1, rotate: -4 }}
            transition={{ type: 'spring', stiffness: 200, damping: 12 }}
          >
            <span className="text-gradient">It’s a Match!</span>
          </motion.div>
          <p className="mt-3 text-white/70">
            You and <b className="text-white">{job.company}</b> are <b className="text-mint">{job.score}%</b> compatible
          </p>
          <div className="mt-10 flex items-center">
            <motion.div
              initial={{ x: -120, opacity: 0, rotate: -20 }}
              animate={{ x: 12, opacity: 1, rotate: -8 }}
              transition={{ type: 'spring', delay: 0.15 }}
              className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-white text-6xl"
              style={{ background: `linear-gradient(140deg, ${persona.archetype.gradient[0]}, ${persona.archetype.gradient[1]})` }}
            >
              {persona.archetype.emoji}
            </motion.div>
            <motion.div
              initial={{ x: 120, opacity: 0, rotate: 20 }}
              animate={{ x: -12, opacity: 1, rotate: 8 }}
              transition={{ type: 'spring', delay: 0.15 }}
              className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-white font-display text-4xl font-black"
              style={{ background: `linear-gradient(140deg, ${companyColors(job.company).join(',')})` }}
            >
              {monogram(job.company)}
            </motion.div>
          </div>
          <div className="mt-8 max-w-sm text-lg font-semibold">{job.title}</div>
          <div className="text-white/60">{salary(job)}</div>
          <button className="mt-10 rounded-full bg-gradient-to-r from-pink to-amber px-8 py-3 font-display font-bold">Keep swiping</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function JobSheet({ job, onClose }: { job: Job | null; onClose: () => void }) {
  const [full, setFull] = useState<any>(null);
  useEffect(() => {
    setFull(null);
    if (job) api.job(job.id).then(setFull).catch(() => setFull({ description: 'Could not load details.' }));
  }, [job]);

  const funnel: [string, number][] = full?.application_funnel
    ? Object.entries(full.application_funnel).filter(([, v]) => typeof v === 'number') as [string, number][]
    : full?.funnel
      ? (Array.isArray(full.funnel) ? full.funnel.map((f: any) => [f.status, f.count]) : Object.entries(full.funnel))
      : [];

  return (
    <AnimatePresence>
      {job && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85vh] max-w-2xl flex-col rounded-t-[2rem] border border-white/10 bg-ink-2"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          >
            <div className="flex items-start justify-between gap-4 p-6 pb-3">
              <div>
                <div className="text-sm text-white/60">{job.company}</div>
                <h3 className="font-display text-2xl font-bold">{job.title}</h3>
                <div className="mt-1 text-sm text-white/60">
                  {salary(job)} · {job.cities.map(shortCity).join(', ')}
                </div>
              </div>
              <button onClick={onClose} className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X className="h-5 w-5" /></button>
            </div>
            <div className="no-scrollbar overflow-y-auto px-6 pb-8">
              <div className="mb-4 rounded-2xl bg-white/5 p-4">
                <div className="mb-2 font-display text-sm font-bold text-mint">Why you’ll vibe ({job.score}%)</div>
                <ul className="space-y-1 text-sm text-white/80">
                  {job.reasons.map((r) => <li key={r}>• {r}</li>)}
                </ul>
              </div>
              {funnel.length > 0 && (
                <div className="mb-4 rounded-2xl bg-white/5 p-4">
                  <div className="mb-2 font-display text-sm font-bold text-amber">What recruiters did with applicants (real)</div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {funnel.map(([k, v]) => (
                      <span key={k} className="rounded-full bg-white/10 px-3 py-1">{k}: <b>{v}</b></span>
                    ))}
                  </div>
                </div>
              )}
              <div className="text-sm leading-relaxed whitespace-pre-line text-white/75">
                {full ? full.description : <span className="animate-pulse">Loading the full listing from hirist…</span>}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

const OUTCOME_STYLE: Record<string, string> = {
  Called: 'bg-mint/20 text-mint',
  Shortlisted: 'bg-cyan/20 text-cyan',
  Viewed: 'bg-amber/20 text-amber',
  Rejected: 'bg-pink/20 text-pink',
  Ghosted: 'bg-white/10 text-white/60',
};

export function MatchesDrawer({ open, swipes, week, onClose }: { open: boolean; swipes: Swipe[]; week: number; onClose: () => void }) {
  const likes = swipes.filter((s) => s.dir !== 'left').slice().reverse();
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-sm flex-col border-l border-white/10 bg-ink-2"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          >
            <div className="flex items-center justify-between p-5">
              <h3 className="font-display text-xl font-bold">Your matches 💘</h3>
              <button onClick={onClose} className="rounded-full bg-white/10 p-2"><X className="h-4 w-4" /></button>
            </div>
            <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto px-5 pb-6">
              {likes.length === 0 && <div className="mt-10 text-center text-white/50">No matches yet. Go swipe right on something!</div>}
              {likes.map((s) => {
                const revealed = s.week < week;
                return (
                  <div key={s.job.id + '-' + s.at} className="glass flex items-center gap-3 rounded-2xl p-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-sm font-black"
                      style={{ background: `linear-gradient(140deg, ${companyColors(s.job.company).join(',')})` }}
                    >
                      {monogram(s.job.company)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{s.job.title}</div>
                      <div className="truncate text-xs text-white/50">{s.job.company} · {s.job.score}%{s.dir === 'super' ? ' · ⭐' : ''}</div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${revealed ? OUTCOME_STYLE[s.outcome ?? 'Ghosted'] : 'bg-white/10 text-white/60'}`}>
                      {revealed ? s.outcome : 'Sent ✈️'}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
