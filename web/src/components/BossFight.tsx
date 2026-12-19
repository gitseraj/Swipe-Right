import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { companyColors, monogram } from '../lib';
import type { Job, Persona } from '../types';
import { speak, stop } from '../voice';
import { fireConfetti } from './Overlays';

type Setup = Awaited<ReturnType<typeof api.negotiateSetup>>;
type MoveId = 'market' | 'rare' | 'offers' | 'thin';
type Move = { id: MoveId; emoji: string; name: string; fact: string; resolve: (offer: number, s: Setup) => { delta: number; success: boolean } };

const r1 = (n: number) => Math.round(n * 2) / 2; // nearest 0.5 LPA

function buildMoves(s: Setup, matches: number, city: string | null): Move[] {
  const target = Math.max(s.marketAvgMax ?? 0, s.companyAvgMax ?? 0);
  return [
    {
      id: 'market',
      emoji: '📊',
      name: 'Drop market data',
      fact: s.marketSkill
        ? `${s.marketSkill} roles${city ? ` in ${city}` : ''} pay up to ₹${s.marketAvgMax}L on average${s.companyAvgMax ? `; this company averages ₹${s.companyAvgMax}L` : ''}`
        : 'Market data for your stack',
      resolve: (o, s) =>
        o < target ? { delta: Math.min((s.ceiling - o) * 0.5, (target - o) * 0.7 + 1.5), success: true } : { delta: (s.ceiling - o) * 0.08, success: true },
    },
    {
      id: 'rare',
      emoji: '💎',
      name: 'Flex your rare skill',
      fact: s.rareSkill ? `Only ${s.rareCandidatesPerJob} candidates per open ${s.rareSkill} job` : 'Your skills are in demand',
      resolve: (o, s) => {
        const c = s.rareCandidatesPerJob ?? 2;
        if (c < 0.5) return { delta: (s.ceiling - o) * 0.3, success: true };
        if (c < 1) return { delta: (s.ceiling - o) * 0.18, success: true };
        return { delta: 0, success: false };
      },
    },
    {
      id: 'offers',
      emoji: '⚔️',
      name: '"I have other offers"',
      fact: `You matched with ${matches} compan${matches === 1 ? 'y' : 'ies'} this week`,
      resolve: (o, s) =>
        matches >= 3 ? { delta: (s.ceiling - o) * 0.25, success: true } : matches === 2 ? { delta: (s.ceiling - o) * 0.1, success: true } : { delta: 0, success: false },
    },
    {
      id: 'thin',
      emoji: '🧊',
      name: '"You’re short on candidates"',
      fact: `${s.applicants} people applied to this job`,
      resolve: (o, s) => (s.applicants < 20 ? { delta: (s.ceiling - o) * 0.25, success: true } : { delta: -Math.min(2, o - s.opening * 0.9), success: false }),
    },
  ];
}

const FALLBACK: Record<MoveId, [string, string]> = {
  market: ['[sighs] Fine, you’ve done your homework. New offer: {o} lakh.', 'Market data? Cute. {o} lakh, take it or leave it.'],
  rare: ['[gasps] That rare? Okay, okay. {o} lakh.', '[laughs] Everyone has that skill, darling. Still {o} lakh.'],
  offers: ['Other offers?! [sighs] Don’t go anywhere. {o} lakh.', '[chuckles] One match is not a bidding war. {o} lakh.'],
  thin: ['…how did you know that? Fine. {o} lakh.', '[laughs] Short on candidates? We have a queue. Offer drops to {o} lakh.'],
};

export default function BossFight({ job, persona, matches, onDone }: { job: Job; persona: Persona; matches: number; onDone: (r: { from: number; to: number } | null) => void }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [offer, setOffer] = useState(0);
  const [used, setUsed] = useState<MoveId[]>([]);
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<{ v: number; k: number } | null>(null);
  const [line, setLine] = useState('');
  const [done, setDone] = useState(false);
  const shake = useAnimationControls();
  const name = persona.name.split(' ')[0];
  const [c1, c2] = companyColors(job.company);
  const moves = useRef<Move[]>([]);

  useEffect(() => {
    api.negotiateSetup(job, persona).then((s) => {
      moves.current = buildMoves(s, matches, persona.city);
      setSetup(s);
      setOffer(s.opening);
      const open = `Hi ${name}! We’d love to have you at ${job.company}. Our offer is ${s.opening} lakh. Generous, no?`;
      setLine(open.replace(/\[[^\]]+\]\s*/g, ''));
      speak(open);
    });
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function play(m: Move) {
    if (!setup || busy || done) return;
    setBusy(true);
    setUsed((u) => [...u, m.id]);
    const { delta, success } = m.resolve(offer, setup);
    const next = Math.max(setup.opening * 0.9, Math.min(setup.ceiling, r1(offer + delta)));
    const fallback = FALLBACK[m.id][success ? 0 : 1].replace('{o}', String(next));
    const linePromise = Promise.race([
      api.recruiterLine({ company: job.company, title: job.title, move: m.name, success, offer: next, previous: offer, name, fact: m.fact }),
      new Promise<string>((_, rej) => setTimeout(() => rej(new Error('slow')), 3500)),
    ]).catch(() => fallback);

    shake.start(success ? { x: [0, -14, 12, -8, 6, 0], transition: { duration: 0.45 } } : { y: [0, 8, -4, 0], transition: { duration: 0.35 } });
    setPop({ v: Math.round((next - offer) * 10) / 10, k: Date.now() });
    setOffer(next);
    const text = await linePromise;
    setLine(text.replace(/\[[^\]]+\]\s*/g, ''));
    speak(text);
    setBusy(false);
  }

  function accept() {
    if (!setup) return;
    setDone(true);
    fireConfetti();
    const gain = Math.round(((offer - setup.opening) / setup.opening) * 100);
    const outro = gain > 0 ? `Deal! ${offer} lakh. You just negotiated ${gain} percent more. [laughs] Remind me never to play poker with you.` : `Deal at ${offer} lakh. Not bad, ${name}.`;
    speak(outro);
  }

  const hp = setup ? Math.max(0, (setup.ceiling - offer) / (setup.ceiling - setup.opening)) : 1;
  const gainPct = setup ? Math.round(((offer - setup.opening) / setup.opening) * 100) : 0;

  return (
    <motion.div className="fixed inset-0 z-[55] flex items-center justify-center bg-ink/95 p-4 backdrop-blur-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="w-full max-w-2xl">
        <motion.div className="text-center font-display text-sm font-bold tracking-[0.4em] text-pink uppercase" initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          ⚔️ Salary boss fight
        </motion.div>

        {/* Arena */}
        <div className="mt-6 flex items-center justify-between gap-4">
          <div className="text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl text-5xl" style={{ background: `linear-gradient(140deg, ${persona.archetype.gradient.join(',')})` }}>
              {persona.archetype.emoji}
            </div>
            <div className="mt-2 text-sm font-bold">{name}</div>
          </div>

          <div className="relative flex-1 text-center">
            <div className="text-xs font-bold tracking-widest text-white/50 uppercase">Current offer</div>
            <motion.div key={offer} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="font-display text-5xl font-black md:text-6xl">
              ₹{offer}
              <span className="text-2xl text-white/60"> LPA</span>
            </motion.div>
            {setup && <div className="text-xs text-white/45">opened at ₹{setup.opening} · posted up to ₹{setup.postedMax}</div>}
            <AnimatePresence>
              {pop && (
                <motion.div
                  key={pop.k}
                  className={`absolute -top-6 left-1/2 font-display text-3xl font-black ${pop.v >= 0 ? 'text-mint' : 'text-pink'}`}
                  initial={{ y: 10, x: '-50%', opacity: 0 }}
                  animate={{ y: -30, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6 }}
                  onAnimationComplete={() => setTimeout(() => setPop(null), 500)}
                >
                  {pop.v >= 0 ? '+' : ''}
                  {pop.v}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.div className="text-center" animate={shake}>
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl font-display text-2xl font-black" style={{ background: `linear-gradient(140deg, ${c1}, ${c2})` }}>
              {monogram(job.company)}
            </div>
            <div className="mt-2 w-28 truncate text-sm font-bold">{job.company}</div>
            <div className="mx-auto mt-1 h-2 w-24 overflow-hidden rounded-full bg-white/10" title="Recruiter's budget left">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-pink to-amber" animate={{ width: `${hp * 100}%` }} />
            </div>
            <div className="mt-0.5 text-[10px] font-bold tracking-wider text-white/40 uppercase">budget HP</div>
          </motion.div>
        </div>

        {/* Recruiter speech */}
        <motion.div key={line} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass mt-6 min-h-16 rounded-2xl px-5 py-4 text-center text-white/90 italic">
          {setup ? `“${line}”` : 'Pulling real salary data from hirist…'}
        </motion.div>

        {/* Moves */}
        {!done ? (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {moves.current.map((m) => {
                const isUsed = used.includes(m.id);
                return (
                  <motion.button
                    key={m.id}
                    disabled={!setup || isUsed || busy}
                    onClick={() => play(m)}
                    whileHover={!isUsed ? { scale: 1.03, y: -2 } : undefined}
                    whileTap={{ scale: 0.97 }}
                    className={`rounded-2xl border p-4 text-left transition ${isUsed ? 'border-white/5 bg-white/[0.02] opacity-35' : 'border-white/15 bg-white/[0.07] hover:border-pink/60'}`}
                  >
                    <div className="font-display text-base font-bold">
                      {m.emoji} {m.name}
                    </div>
                    <div className="mt-1 text-xs text-white/55">{m.fact}</div>
                  </motion.button>
                );
              })}
            </div>
            <div className="mt-4 flex gap-3">
              <button onClick={() => onDone(null)} className="flex-1 rounded-full bg-white/10 py-3 text-sm font-semibold text-white/70">
                Walk away
              </button>
              <motion.button
                onClick={accept}
                disabled={!setup || busy}
                animate={used.length === 4 ? { scale: [1, 1.05, 1] } : {}}
                transition={{ repeat: Infinity, duration: 1.2 }}
                className="flex-[2] rounded-full bg-gradient-to-r from-mint to-cyan py-3 font-display font-bold text-ink"
              >
                🤝 Accept ₹{offer} LPA
              </motion.button>
            </div>
          </>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-6 text-center">
            <div className="font-display text-5xl font-black italic">
              <span className="text-gradient">DEAL!</span>
            </div>
            <div className="mt-2 text-lg">
              ₹{setup?.opening} → <b className="text-mint">₹{offer} LPA</b>
              {gainPct > 0 && <span className="text-mint"> (+{gainPct}%)</span>}
            </div>
            <div className="mt-1 text-xs text-white/45">Every move was powered by real hirist market data.</div>
            <button onClick={() => setup && onDone({ from: setup.opening, to: offer })} className="mt-6 rounded-full bg-gradient-to-r from-pink to-amber px-8 py-3 font-display font-bold">
              Back to swiping
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
