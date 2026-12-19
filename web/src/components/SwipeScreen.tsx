import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Gift, Heart, Inbox, RotateCcw, Sparkles, Star, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { APP_NAME, salary, seeded, simulateOutcome, usePersisted, WEEK_GOAL } from '../lib';
import type { BehavioralInteraction, Dir, InteractionAction, Job, Persona, Swipe } from '../types';
import { matchLine, pitchLine, quip } from '../lines';
import { speak, stop, toggleMute, useVoice } from '../voice';
import JobCard from './JobCard';
import VoiceCaption from './VoiceCaption';
import BossFight from './BossFight';
import { describeTaste, learnTaste, tasteBonus } from '../taste';
import { JobSheet, MatchesDrawer, MatchOverlay } from './Overlays';

type Props = {
  persona: Persona;
  week: number;
  swipes: Swipe[];
  setSwipes: (f: (s: Swipe[]) => Swipe[]) => void;
  onWrap: (weekSwipes: Swipe[]) => void;
  onShowProfile: () => void;
  onRestart: () => void;
};

const QUIPS: Record<Dir, string[]> = {
  right: ['Application sent ✈️', 'Shot your shot 🏀', 'Résumé delivered 📬', 'They’ll see you soon 👀'],
  left: ['Not your type 💅', 'Next! ⏭️', 'Swiped into the void 🕳️', 'Boundaries ✨'],
  super: ['SUPER-applied ⭐ They’ll notice', 'Big energy ⭐'],
};

export default function SwipeScreen({ persona, week, swipes, setSwipes, onWrap, onShowProfile, onRestart }: Props) {
  const [deck, setDeck] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [force, setForce] = useState<Dir | null>(null);
  const [matchJob, setMatchJob] = useState<Job | null>(null);
  const [infoJob, setInfoJob] = useState<Job | null>(null);
  const [bossJob, setBossJob] = useState<Job | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState<{ text: string; key: number; dir: Dir } | null>(null);
  const [behaviorHistory, setBehaviorHistory] = usePersisted<BehavioralInteraction[]>('candidate_behavior_history', []);
  const [learnedNote, setLearnedNote] = useState<string | null>(null);
  const rankTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetching = useRef(false);
  const voice = useVoice();
  const narr = useRef({ leftStreak: 0, rights: 0, count: 0, lastQuip: -99 });

  useEffect(() => () => stop(), []);

  const weekSwipes = useMemo(() => swipes.filter((s) => s.week === week), [swipes, week]);
  const weekDone = weekSwipes.length >= WEEK_GOAL;
  const totalLikes = swipes.filter((s) => s.dir !== 'left').length;

  // Learn from every swipe and re-rank the cards the user hasn't seen yet
  // (the top two stay put so nothing jumps under their thumb).
  const taste = useMemo(() => learnTaste(swipes), [swipes]);
  const tasteChip = useMemo(() => describeTaste(taste), [taste]);
  useEffect(() => {
    if (taste.n < 3) return;
    setDeck((d) => {
      if (d.length < 4) return d;
      // Twin picks keep their slots; everything else re-sorts around them.
      const rest = d.slice(2);
      const sorted = rest
        .filter((j) => !j.twinPick)
        .map((j) => ({ j, k: j.score + tasteBonus(taste, j) }))
        .sort((a, b) => b.k - a.k)
        .map((x) => x.j);
      const out = rest.map((j) => (j.twinPick ? j : sorted.shift()!));
      return [...d.slice(0, 2), ...out];
    });
  }, [taste]);

  const refill = useCallback(
    async (current: Job[]) => {
      if (fetching.current) return;
      fetching.current = true;
      try {
        const exclude = [...swipes.map((s) => s.job.id), ...current.map((j) => j.id)];
        const { cards } = await api.deck(persona, exclude);
        setDeck((d) => [...d, ...cards.filter((c) => !d.some((x) => x.id === c.id))]);
        setErr(null);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        fetching.current = false;
        setLoading(false);
      }
    },
    [persona, swipes],
  );

  useEffect(() => {
    refill([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading && deck.length < 6) refill(deck);
  }, [deck, loading, refill]);

  // Pitch lines: written by Divyam from the real listing, template if unavailable.
  // The top card's line is prefetched so the button feels instant.
  const pitches = useRef(new Map<number, Promise<string>>());
  const getPitch = useCallback(
    (job: Job) => {
      if (!pitches.current.has(job.id)) {
        const fallback = pitchLine(job, persona);
        pitches.current.set(job.id, api.pitch(job, persona.name.split(' ')[0]).catch(() => fallback));
      }
      return pitches.current.get(job.id)!;
    },
    [persona],
  );
  useEffect(() => {
    if (deck[0]) getPitch(deck[0]);
  }, [deck, getPitch]);

  const deckRef = useRef(deck);
  deckRef.current = deck;
  const weekCountRef = useRef(0);
  weekCountRef.current = weekSwipes.length;

  const WEIGHTS: Record<InteractionAction, number> = { right: 3, left: -2, super: 4, save: 2 };

  const recordAndRerank = useCallback(
    (job: Job, action: InteractionAction, remaining: Job[]) => {
      const entry: BehavioralInteraction = {
        jobId: job.id,
        action,
        weight: WEIGHTS[action],
        title: job.title,
        skills: job.skills,
        category: job.title.split(' ').slice(0, 2).join(' '),
        location: job.cities[0] ?? 'India',
        salary: salary(job),
        workMode: job.workMode,
        at: Date.now(),
      };
      const nextHistory = [...behaviorHistory, entry];
      setBehaviorHistory(nextHistory);

      if (rankTimer.current) clearTimeout(rankTimer.current);
      if (!remaining.length) return;
      rankTimer.current = setTimeout(() => {
        api
          .rankRecommendations(nextHistory, remaining, 'candidate')
          .then((res) => {
            if (res.learnedPreferences) setLearnedNote(res.learnedPreferences);
            const scoreMap = new Map(res.scores.map((s) => [s.id, s]));
            setDeck((curr) =>
              [...curr]
                .map((j) => {
                  const hit = scoreMap.get(j.id);
                  return hit ? { ...j, score: hit.score, reasons: [hit.reason, ...j.reasons.slice(1)] } : j;
                })
                .sort((a, b) => b.score - a.score),
            );
          })
          .catch(() => {});
      }, 350);
    },
    [behaviorHistory, setBehaviorHistory],
  );

  const handleSwipe = useCallback(
    (dir: Dir) => {
      setForce(null);
      const job = deckRef.current[0];
      if (!job) return;
      const remaining = deckRef.current.filter((j) => j.id !== job.id);
      setDeck((d) => (d[0]?.id === job.id ? d.slice(1) : d));
      const outcome = dir === 'left' ? undefined : simulateOutcome(job, dir === 'super');
      setSwipes((s) => [...s, { job, dir, at: Date.now(), week, outcome }]);
      const q = QUIPS[dir];
      setToast({ text: q[Math.floor(Math.random() * q.length)], key: Date.now(), dir });
      const isMatch = dir === 'super' || (dir === 'right' && job.score >= 90 && Math.random() < 0.55);
      if (isMatch) setTimeout(() => setMatchJob(job), 150);

      // Narrator: always on a match, otherwise an occasional comment (at most one every 4 swipes).
      const n = narr.current;
      n.count += 1;
      n.leftStreak = dir === 'left' ? n.leftStreak + 1 : 0;
      if (dir !== 'left') n.rights += 1;
      const weekCount = weekCountRef.current + 1;
      const say = (line: string) => {
        n.lastQuip = n.count;
        speak(line);
      };
      if (isMatch) say(dir === 'super' && Math.random() < 0.5 ? quip('superLike') : matchLine(job, persona));
      else if (weekCount === WEEK_GOAL) say(quip('weekDone'));
      else if (n.count - n.lastQuip < 4) stop();
      else if (n.leftStreak === 3) say(quip('leftStreak'));
      else if (dir === 'right' && n.rights === 1) say(quip('firstRight'));
      else if (n.count === 10) say(quip('milestone'));
      else stop();

      recordAndRerank(job, dir, remaining);
    },
    [recordAndRerank, setSwipes, week, persona],
  );

  const handleSave = useCallback(() => {
    const job = deckRef.current[0];
    if (!job) return;
    setToast({ text: 'Saved (+2) 🔖', key: Date.now(), dir: 'right' });
    recordAndRerank(job, 'save', deckRef.current.slice(1));
  }, [recordAndRerank]);

  const undo = () => {
    const last = weekSwipes[weekSwipes.length - 1];
    if (!last) return;
    setSwipes((s) => s.slice(0, -1));
    setDeck((d) => [last.job, ...d]);
  };

  const trigger = useCallback(
    (d: Dir) => {
      if (!deck.length || force || matchJob || infoJob || bossJob) return;
      setForce(d);
    },
    [deck.length, force, matchJob, infoJob, bossJob],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') trigger('right');
      else if (e.key === 'ArrowLeft') trigger('left');
      else if (e.key === 'ArrowUp') trigger('super');
      else if (e.key === 'Escape') {
        setMatchJob(null);
        setInfoJob(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trigger]);

  // If the user hasn't swiped much, pad the week with simulated swipes from the
  // deck so the Wrapped always has a good story to tell (mock data).
  function wrap() {
    let ws = [...weekSwipes];
    if (ws.length < 12) {
      const rnd = seeded(week * 101 + ws.length);
      const pool = deck.slice(1).filter((j) => !ws.some((s) => s.job.id === j.id));
      const need = Math.min(pool.length, 14 - ws.length);
      for (let i = 0; i < need; i++) {
        const job = pool[i];
        const r = rnd();
        const dir: Dir = r < 0.08 ? 'super' : r < 0.45 ? 'right' : 'left';
        const daysBack = Math.floor(rnd() * 6) + 1;
        const hour = rnd() < 0.55 ? 21 + Math.floor(rnd() * 4) : 9 + Math.floor(rnd() * 10);
        const d = new Date();
        d.setDate(d.getDate() - daysBack);
        d.setHours(hour % 24, Math.floor(rnd() * 60));
        ws.push({ job, dir, at: d.getTime(), week, outcome: dir === 'left' ? undefined : simulateOutcome(job, dir === 'super'), simulated: true });
      }
    }
    onWrap(ws);
  }

  const progress = Math.min(1, weekSwipes.length / WEEK_GOAL);

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-3 px-4 pt-4 md:px-8">
        <button onClick={() => confirm("Start over with a new resume? Your swipes will be cleared.") && onRestart()} className="font-display text-lg font-black" title="Start over">
          <span className="text-gradient">{APP_NAME}</span>
        </button>

        <button onClick={wrap} className="glass group flex items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5" title="Wrap this week">
          <div className="relative h-9 w-9">
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15" stroke="rgba(255,255,255,.15)" strokeWidth="3.5" fill="none" />
              <motion.circle
                cx="18" cy="18" r="15" stroke="url(#wk)" strokeWidth="3.5" fill="none" strokeLinecap="round"
                strokeDasharray={94.2}
                animate={{ strokeDashoffset: 94.2 * (1 - progress) }}
              />
              <defs>
                <linearGradient id="wk"><stop stopColor="#ff3d8b" /><stop offset="1" stopColor="#ffb13d" /></linearGradient>
              </defs>
            </svg>
            <Gift className="absolute inset-0 m-auto h-4 w-4 text-white/80 group-hover:text-amber" />
          </div>
          <div className="text-left leading-tight">
            <div className="font-display text-sm font-bold">Week {week}</div>
            <div className="text-[11px] text-white/55">{weekSwipes.length}/{WEEK_GOAL} swipes<span className="hidden sm:inline"> · wrap it</span></div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button onClick={toggleMute} className="glass rounded-full p-2.5" title={voice.muted ? 'Unmute narrator' : 'Mute narrator'}>
            {voice.muted ? <VolumeX className="h-5 w-5 text-white/50" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <button onClick={() => setDrawer(true)} className="glass relative rounded-full p-2.5" title="Matches">
            <Inbox className="h-5 w-5" />
            {totalLikes > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-pink px-1 text-[10px] font-bold">{totalLikes}</span>
            )}
          </button>
          <button
            onClick={onShowProfile}
            className="flex h-10 w-10 items-center justify-center rounded-full text-xl"
            style={{ background: `linear-gradient(140deg, ${persona.archetype.gradient.join(',')})` }}
            title="Your dev card"
          >
            {persona.archetype.emoji}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {weekDone && (
          <motion.button
            onClick={wrap}
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1, scale: [1, 1.04, 1] }}
            transition={{ scale: { repeat: Infinity, duration: 1.6 } }}
            className="mx-auto mt-3 rounded-full bg-gradient-to-r from-violet via-pink to-amber px-5 py-2 font-display text-sm font-bold shadow-[0_0_40px_-8px_#ff3d8b]"
          >
            🎁 Your Week {week} Wrapped is ready. Unwrap it!
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {tasteChip && (
          <motion.div
            key={tasteChip.likes.join('|') + tasteChip.avoid}
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className="glass mx-auto mt-3 flex max-w-[92vw] items-center gap-2 overflow-hidden rounded-full px-4 py-1.5 text-xs"
            title="Your deck re-ranks itself after every swipe"
          >
            <span className="shrink-0 font-bold text-violet">🧠 Learning your type</span>
            <span className="truncate text-white/80">
              {tasteChip.likes.join(' · ')}
              {tasteChip.avoid && <span className="text-pink/80">{tasteChip.likes.length ? ' · ' : ''}not into {tasteChip.avoid}</span>}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Deck */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
        <div className="relative h-[min(560px,68vh)] w-[min(380px,92vw)]">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[2rem] border border-white/10 bg-white/5">
              <motion.div className="text-5xl" animate={{ rotate: [0, 15, -15, 0] }} transition={{ repeat: Infinity, duration: 1 }}>🃏</motion.div>
              <div className="text-white/60">Dealing your deck from hirist…</div>
            </div>
          )}
          {!loading && deck.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center">
              <div className="text-5xl">🫠</div>
              <div className="font-display font-bold">You’ve swiped through everything</div>
              <div className="text-sm text-white/60">{err ?? 'Wrap your week, or come back for fresh postings.'}</div>
            </div>
          )}
          {deck.slice(0, 3).map((job, i) => (
            <JobCard key={job.id} job={job} depth={i} force={i === 0 ? force : null} onSwipe={handleSwipe} onInfo={() => setInfoJob(job)} onPitch={() => speak(getPitch(job), { tag: `pitch-${job.id}` })} pitching={voice.tag === `pitch-${job.id}`} />
          ))}
        </div>

        <AnimatePresence>
          {toast && !voice.caption && (
            <motion.div
              key={toast.key}
              className={`pointer-events-none absolute bottom-2 rounded-full px-4 py-2 text-sm font-semibold ${toast.dir === 'left' ? 'bg-white/10' : toast.dir === 'super' ? 'bg-cyan/25 text-cyan' : 'bg-mint/20 text-mint'}`}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -10, opacity: 0 }}
              onAnimationComplete={() => setTimeout(() => setToast((t) => (t?.key === toast.key ? null : t)), 900)}
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {learnedNote && (
        <div className="mx-auto mb-1 flex max-w-[380px] items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-[11px] text-cyan/90">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{learnedNote}</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 pt-2 pb-6 md:gap-6">
        <CtrlBtn onClick={undo} size="sm" title="Undo" disabled={!weekSwipes.length}>
          <RotateCcw className="h-5 w-5 text-amber" />
        </CtrlBtn>
        <CtrlBtn onClick={() => trigger('left')} size="lg" title="Pass (←)" glow="#ff3d8b">
          <X className="h-8 w-8 text-pink" strokeWidth={3} />
        </CtrlBtn>
        <CtrlBtn onClick={() => trigger('super')} size="sm" title="Super apply (↑)" glow="#00d4ff">
          <Star className="h-5 w-5 fill-cyan text-cyan" />
        </CtrlBtn>
        <CtrlBtn onClick={handleSave} size="sm" title="Save (+2)" glow="#ffb13d" disabled={!deck.length}>
          <Bookmark className="h-5 w-5 text-amber" />
        </CtrlBtn>
        <CtrlBtn onClick={() => trigger('right')} size="lg" title="Apply (→)" glow="#00e5a0">
          <Heart className="h-8 w-8 fill-mint text-mint" />
        </CtrlBtn>
      </div>
      <div className="hidden pb-3 text-center text-xs text-white/35 md:block">← pass · ↑ super apply · → apply · tap ⓘ for the full listing</div>

      {!bossJob && <VoiceCaption />}
      <MatchOverlay
        job={matchJob}
        persona={persona}
        onClose={() => setMatchJob(null)}
        onNegotiate={() => {
          setBossJob(matchJob);
          setMatchJob(null);
        }}
      />
      <AnimatePresence>
        {bossJob && (
          <BossFight
            job={bossJob}
            persona={persona}
            matches={weekSwipes.filter((s) => s.dir !== 'left').length}
            onDone={(r) => {
              if (r) setSwipes((all) => all.map((s) => (s.job.id === bossJob.id && s.week === week ? { ...s, negotiated: r } : s)));
              setBossJob(null);
            }}
          />
        )}
      </AnimatePresence>
      <JobSheet job={infoJob} persona={persona} onClose={() => setInfoJob(null)} />
      <MatchesDrawer open={drawer} swipes={swipes} week={week} onClose={() => setDrawer(false)} />
    </div>
  );
}

function CtrlBtn({ children, onClick, size, title, glow, disabled }: { children: React.ReactNode; onClick: () => void; size: 'sm' | 'lg'; title: string; glow?: string; disabled?: boolean }) {
  return (
    <motion.button
      onClick={onClick}
      title={title}
      disabled={disabled}
      whileHover={{ scale: 1.1, boxShadow: glow ? `0 0 30px -4px ${glow}` : undefined }}
      whileTap={{ scale: 0.88 }}
      className={`glass flex items-center justify-center rounded-full disabled:opacity-30 ${size === 'lg' ? 'h-16 w-16 md:h-[72px] md:w-[72px]' : 'h-12 w-12'}`}
    >
      {children}
    </motion.button>
  );
}
