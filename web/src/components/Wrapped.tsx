import { animate, AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Copy, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { APP_NAME, companyColors, monogram, salary, shortCity } from '../lib';
import type { Outcome, Persona, Swipe, Twin } from '../types';
import { wrappedIntro, wrappedOutro } from '../lines';
import { speak, stop } from '../voice';
import { fireConfetti } from './Overlays';
import VoiceCaption from './VoiceCaption';

const SLIDE_MS = 6500;

function CountUp({ to, decimals = 0, delay = 0.2, suffix = '' }: { to: number; decimals?: number; delay?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const c = animate(0, to, {
      duration: 1.6,
      delay,
      ease: 'easeOut',
      onUpdate: (v) => ref.current && (ref.current.textContent = v.toLocaleString('en-IN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals }) + suffix),
    });
    return () => c.stop();
  }, [to, decimals, delay, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

const up = (d = 0) => ({ initial: { y: 40, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: { delay: d, type: 'spring' as const, stiffness: 90, damping: 14 } });

function useStats(swipes: Swipe[]) {
  return useMemo(() => {
    const likes = swipes.filter((s) => s.dir !== 'left');
    const rights = swipes.filter((s) => s.dir === 'right').length;
    const supers = swipes.filter((s) => s.dir === 'super').length;
    const lefts = swipes.length - likes.length;
    const rate = swipes.length ? likes.length / swipes.length : 0;

    const pick =
      rate < 0.25
        ? { title: 'The Picky Perfectionist', emoji: '🧐', line: 'Standards? Sky-high. Respect.' }
        : rate < 0.55
          ? { title: 'The Strategic Swiper', emoji: '♟️', line: 'Every swipe calculated. Chess, not checkers.' }
          : { title: 'The Hopeless Romantic', emoji: '🥰', line: 'You see potential in everyone. Love that for you.' };
    const pickierThan = Math.max(8, Math.min(96, Math.round(100 - rate * 100 * 1.1 + 12)));

    const count = <T,>(xs: T[]) => {
      const m = new Map<T, number>();
      xs.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const pool = likes.length ? likes : swipes;
    const mode = count(pool.map((s) => s.job.workMode))[0]?.[0] ?? 'Office';
    const city = count(pool.flatMap((s) => s.job.cities.map(shortCity)).filter((c) => c !== 'Others'))[0]?.[0] ?? 'Anywhere';
    const sals = pool.map((s) => s.job.maxSal).filter((x): x is number => !!x);
    const avgSal = sals.length ? Math.round(sals.reduce((a, b) => a + b, 0) / sals.length) : 0;
    const topSkills = count(pool.flatMap((s) => s.job.skills)).slice(0, 5);
    const crush = [...likes].sort((a, b) => b.job.score - a.job.score)[0]?.job ?? swipes[0]?.job;
    const avgScore = pool.length ? Math.round(pool.reduce((a, s) => a + s.job.score, 0) / pool.length) : 0;

    const outcomes = { Called: 0, Shortlisted: 0, Viewed: 0, Rejected: 0, Ghosted: 0 } as Record<Outcome, number>;
    likes.forEach((s) => (outcomes[s.outcome ?? 'Ghosted'] += 1));

    const hours = count(swipes.map((s) => new Date(s.at).getHours()))[0]?.[0] ?? 22;
    const h = Number(hours);
    const clock = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
    const chrono =
      h >= 21 || h < 4
        ? { title: 'Night Owl', emoji: '🦉', line: 'While the city sleeps, you hunt.' }
        : h < 9
          ? { title: 'Early Bird', emoji: '🐦', line: 'Applying before standup. Iconic.' }
          : h >= 12 && h < 15
            ? { title: 'Lunch-Break Lurker', emoji: '🥪', line: 'One bite, one swipe.' }
            : { title: '9-to-5 Hustler', emoji: '💼', line: 'Job hunting on company time? Bold.' };

    const deals = swipes.filter((s) => s.negotiated);
    const dealGain = Math.round(deals.reduce((a, s) => a + (s.negotiated!.to - s.negotiated!.from), 0) * 10) / 10;
    const bestDeal = [...deals].sort((a, b) => b.negotiated!.to - b.negotiated!.from - (a.negotiated!.to - a.negotiated!.from))[0];

    return { deals: deals.length, dealGain, bestDeal, total: swipes.length, likes: likes.length, rights, supers, lefts, rate, pick, pickierThan, mode, city, avgSal, topSkills, crush, avgScore, outcomes, clock, chrono };
  }, [swipes]);
}

type S = ReturnType<typeof useStats>;

export default function Wrapped({ persona, week, swipes, onDone }: { persona: Persona; week: number; swipes: Swipe[]; onDone: () => void }) {
  const st = useStats(swipes);
  const [market, setMarket] = useState<any>(null);
  const [twin, setTwin] = useState<Twin | null | 'none'>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    api.wrappedMarket(persona.city, st.topSkills[0]?.[0] ?? persona.skills[0]).then(setMarket).catch(() => setMarket({}));
  }, [persona, st.topSkills]);
  useEffect(() => {
    api.twin(persona).then(setTwin).catch(() => setTwin('none'));
  }, [persona]);

  const slides = buildSlides(st, persona, week, market, twin);
  const last = slides.length - 1;

  useEffect(() => {
    if (i === last) return;
    const t = setTimeout(() => setI((x) => Math.min(last, x + 1)), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, last]);

  useEffect(() => {
    if (i === 0) speak(wrappedIntro(persona, week));
    else if (i === last) speak(wrappedOutro(st.outcomes.Called + st.outcomes.Shortlisted));
    else stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (slides[i]?.confetti) fireConfetti();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') setI((x) => Math.min(last, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [last, onDone]);

  const s = slides[i];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black" onClick={() => setI((x) => Math.min(last, x + 1))}>
      <div onClick={(e) => e.stopPropagation()} className="relative h-full w-full overflow-hidden md:h-[92vh] md:w-auto md:aspect-[9/16] md:rounded-[2rem]">
        <AnimatePresence mode="popLayout">
          <motion.div
            key={i}
            className="absolute inset-0"
            style={{ background: s.bg }}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
          >
            <Blobs seed={i} />
            <div className={`relative z-10 flex h-full flex-col justify-center px-7 pt-16 pb-12 ${s.dark ? 'text-ink' : 'text-white'}`}>{s.node}</div>
          </motion.div>
        </AnimatePresence>

        {/* progress */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
          {slides.map((_, k) => (
            <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <motion.div
                key={k === i ? `on-${i}` : k}
                className="h-full bg-white"
                initial={{ width: k < i ? '100%' : '0%' }}
                animate={{ width: k <= i ? '100%' : '0%' }}
                transition={k === i ? { duration: k === last ? 0.3 : SLIDE_MS / 1000, ease: 'linear' } : { duration: 0 }}
              />
            </div>
          ))}
        </div>
        <div className="absolute inset-x-4 top-6 z-20 flex items-center justify-between">
          <div className={`font-display text-xs font-bold tracking-widest uppercase ${s.dark ? 'text-ink/70' : 'text-white/80'}`}>
            {APP_NAME} · wk {week}
          </div>
          <button onClick={onDone} className={`rounded-full p-1.5 ${s.dark ? 'text-ink' : 'text-white'}`}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* tap zones */}
        {i !== last && (
          <>
            <div
              className="absolute top-14 bottom-0 left-0 z-10 w-1/3"
              onClick={() => setI((x) => Math.max(0, x - 1))}
            />
            <div
              className="absolute top-14 right-0 bottom-0 z-10 w-2/3"
              onClick={() => setI((x) => Math.min(last, x + 1))}
            />
          </>
        )}
        <VoiceCaption className="top-20" />
        {i === last && (
          <SummaryActions st={st} persona={persona} week={week} onDone={onDone} />
        )}
      </div>
    </div>
  );
}

function Blobs({ seed }: { seed: number }) {
  return (
    <>
      {[0, 1].map((k) => (
        <motion.div
          key={k}
          className="absolute rounded-full mix-blend-overlay"
          style={{
            width: 360,
            height: 360,
            background: 'rgba(255,255,255,.35)',
            filter: 'blur(60px)',
            top: k ? '60%' : '-10%',
            left: k ? '-20%' : `${30 + ((seed * 17) % 40)}%`,
          }}
          animate={{ x: [0, 40, -20, 0], y: [0, -30, 20, 0] }}
          transition={{ duration: 10 + k * 3, repeat: Infinity }}
        />
      ))}
    </>
  );
}

const Big = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`font-display leading-[0.9] font-black ${className}`}>{children}</div>
);

function buildSlides(st: S, persona: Persona, week: number, market: any, twin: Twin | null | 'none') {
  const slides: { bg: string; node: React.ReactNode; dark?: boolean; confetti?: boolean }[] = [];

  slides.push({
    bg: 'linear-gradient(160deg,#2b0a5c,#7b5cff 45%,#ff3d8b)',
    node: (
      <div className="text-center">
        <motion.div className="text-8xl" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 120, delay: 0.2 }}>
          🎁
        </motion.div>
        <motion.div {...up(0.5)} className="mt-8 text-lg font-semibold text-white/80">{persona.name.split(' ')[0]}, your</motion.div>
        <motion.div {...up(0.7)}>
          <Big className="mt-2 text-[3.4rem]">Week {week}</Big>
        </motion.div>
        <motion.div {...up(0.9)}>
          <Big className="mt-1 text-[3.4rem] text-amber">Wrapped</Big>
        </motion.div>
        <motion.div {...up(1.3)} className="mt-8 text-white/70">Let’s see how you hunted.</motion.div>
      </div>
    ),
  });

  slides.push({
    bg: 'linear-gradient(160deg,#ffb13d,#ff7a3d)',
    dark: true,
    node: (
      <div>
        <motion.div {...up(0.1)} className="text-xl font-semibold">This week you swiped</motion.div>
        <Big className="my-2 text-[9rem]"><CountUp to={st.total} /></Big>
        <motion.div {...up(0.4)} className="text-xl font-semibold">times. Your thumb deserves a raise.</motion.div>
        <div className="mt-10 space-y-3">
          {[
            ['💚 Applied', st.rights, '#0b0614'],
            ['⭐ Super-applied', st.supers, '#2b0a5c'],
            ['✕ Passed', st.lefts, 'rgba(11,6,20,.35)'],
          ].map(([label, n, c], k) => (
            <motion.div key={label as string} {...up(0.8 + k * 0.15)} className="flex items-center gap-3">
              <div className="w-32 text-sm font-bold">{label}</div>
              <div className="h-7 flex-1 overflow-hidden rounded-full bg-ink/10">
                <motion.div
                  className="flex h-full items-center justify-end rounded-full pr-2 text-xs font-black text-white"
                  style={{ background: c as string }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(12, ((n as number) / Math.max(1, st.total)) * 100)}%` }}
                  transition={{ delay: 1 + k * 0.15, duration: 0.9 }}
                >
                  {n}
                </motion.div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    ),
  });

  slides.push({
    bg: 'linear-gradient(160deg,#ff3d8b,#b0135a)',
    node: (
      <div>
        <motion.div {...up(0.1)} className="text-xl font-semibold text-white/85">You said yes to</motion.div>
        <Big className="my-2 text-[7.5rem]"><CountUp to={Math.round(st.rate * 100)} suffix="%" /></Big>
        <motion.div {...up(0.4)} className="text-xl font-semibold text-white/85">of the jobs you saw. That makes you…</motion.div>
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.6, type: 'spring' }} className="mt-8 rounded-3xl bg-white/15 p-5 backdrop-blur">
          <div className="text-5xl">{st.pick.emoji}</div>
          <Big className="mt-2 text-3xl">{st.pick.title}</Big>
          <div className="mt-2 text-white/80">{st.pick.line}</div>
          <div className="mt-3 text-sm font-bold text-amber">Pickier than {st.pickierThan}% of techies on hirist</div>
        </motion.div>
      </div>
    ),
  });

  const typeLines = [
    st.mode === 'Remote' ? '🌴 Remote, obviously' : '🏢 Office-going (you like free snacks)',
    st.avgSal ? `💸 Up to ₹${st.avgSal} LPA` : '💸 Salary? Just vibes',
    `📍 ${st.city}`,
    st.topSkills[0] ? `🧠 Must speak ${st.topSkills[0][0]}` : '🧠 Smart. Very smart.',
  ];
  slides.push({
    bg: 'linear-gradient(160deg,#00d4ff,#7b5cff)',
    node: (
      <div>
        <motion.div {...up(0.1)}>
          <Big className="text-5xl">Your type is…</Big>
        </motion.div>
        <div className="mt-10 space-y-4">
          {typeLines.map((l, k) => (
            <motion.div key={l} initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.8 + k * 0.55, type: 'spring' }} className="rounded-2xl bg-white/15 px-5 py-4 text-2xl font-bold backdrop-blur">
              {l}
            </motion.div>
          ))}
        </div>
        <motion.div {...up(3.2)} className="mt-6 text-white/80">Avg match score of your likes: <b>{st.avgScore}%</b></motion.div>
      </div>
    ),
  });

  if (st.topSkills.length) {
    slides.push({
      bg: 'linear-gradient(160deg,#0b0614,#14261d)',
      node: (
        <div>
          <motion.div {...up(0.1)} className="text-lg font-semibold text-mint">Your top skills this week</motion.div>
          <div className="mt-6 space-y-4">
            {st.topSkills.map(([skill, n], k) => (
              <motion.div key={skill} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 + k * 0.25, type: 'spring' }} className="flex items-center gap-4">
                <Big className={`w-12 text-5xl ${k === 0 ? 'text-mint' : 'text-white/40'}`}>{k + 1}</Big>
                <div>
                  <div className={`font-display font-bold ${k === 0 ? 'text-3xl' : 'text-2xl'}`}>{skill}</div>
                  <div className="text-sm text-white/55">in {n} job{n === 1 ? '' : 's'} you looked at{persona.skills.some((x) => x.toLowerCase() === String(skill).toLowerCase()) ? ' · ✓ you have it' : ' · 🔒 not yet'}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ),
    });
  }

  if (st.crush) {
    const [c1, c2] = companyColors(st.crush.company);
    slides.push({
      bg: `linear-gradient(160deg,${c1},${c2})`,
      confetti: true,
      node: (
        <div className="text-center">
          <motion.div {...up(0.1)} className="text-xl font-semibold">Your #1 crush this week 💘</motion.div>
          <motion.div initial={{ rotate: -12, scale: 0.4, opacity: 0 }} animate={{ rotate: -3, scale: 1, opacity: 1 }} transition={{ delay: 0.6, type: 'spring' }} className="mx-auto mt-8 max-w-xs rounded-3xl bg-ink p-6 text-white shadow-2xl">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl font-display text-3xl font-black" style={{ background: `linear-gradient(140deg,${c1},${c2})` }}>
              {monogram(st.crush.company)}
            </div>
            <div className="mt-4 font-display text-xl font-bold">{st.crush.title}</div>
            <div className="text-white/60">{st.crush.company}</div>
            <div className="mt-2 text-sm text-white/60">{salary(st.crush)}</div>
            <Big className="mt-4 text-6xl text-mint"><CountUp to={st.crush.score} delay={1} suffix="%" /></Big>
            <div className="text-xs font-bold tracking-widest text-white/50 uppercase">compatibility</div>
          </motion.div>
        </div>
      ),
    });
  }

  if (st.deals > 0 && st.bestDeal) {
    const d = st.bestDeal.negotiated!;
    slides.push({
      bg: 'linear-gradient(160deg,#0b0614,#3b0a2a 55%,#ff3d8b)',
      confetti: true,
      node: (
        <div>
          <motion.div {...up(0.1)} className="text-lg font-bold tracking-[0.3em] text-pink uppercase">⚔️ Boss fights won</motion.div>
          <motion.div {...up(0.3)} className="mt-6 text-xl font-semibold text-white/80">You talked recruiters up by</motion.div>
          <Big className="my-2 text-[6.5rem] text-mint">+<CountUp to={st.dealGain} decimals={1} delay={0.6} /></Big>
          <motion.div {...up(0.8)} className="text-2xl font-bold">lakh a year</motion.div>
          <motion.div {...up(1.6)} className="mt-8 rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-sm text-white/60">Best deal</div>
            <div className="font-display text-xl font-bold">{st.bestDeal.job.company}</div>
            <div className="text-white/80">
              ₹{d.from} → <b className="text-mint">₹{d.to} LPA</b> (+{Math.round(((d.to - d.from) / d.from) * 100)}%)
            </div>
          </motion.div>
          <motion.div {...up(2.2)} className="mt-4 text-sm text-white/60">Armed with real market data from hirist. The recruiters never stood a chance.</motion.div>
        </div>
      ),
    });
  }

  const oc = st.outcomes;
  const backs = oc.Called + oc.Shortlisted;
  slides.push({
    bg: 'linear-gradient(160deg,#00e5a0,#00a37a)',
    dark: true,
    confetti: backs > 0,
    node: (
      <div>
        <motion.div {...up(0.1)} className="text-xl font-semibold">Of your {st.likes} applications…</motion.div>
        <Big className="my-3 text-[7rem]"><CountUp to={backs} /></Big>
        <motion.div {...up(0.4)}>
          <Big className="text-3xl">recruiters swiped back 💘</Big>
        </motion.div>
        <div className="mt-8 grid grid-cols-2 gap-3">
          {([
            ['📞', 'Called', oc.Called],
            ['✅', 'Shortlisted', oc.Shortlisted],
            ['👀', 'Viewed', oc.Viewed],
            ['👻', 'Ghosted', oc.Ghosted],
            ['💔', 'Rejected', oc.Rejected],
          ] as const).map(([e, l, n], k) => (
            <motion.div key={l} {...up(1 + k * 0.15)} className="rounded-2xl bg-ink/10 p-3">
              <div className="text-2xl">{e} <b className="font-display">{n}</b></div>
              <div className="text-sm font-semibold opacity-70">{l}</div>
            </motion.div>
          ))}
        </div>
        <motion.div {...up(2)} className="mt-4 text-xs font-semibold opacity-60">Simulated from each job’s real recruiter shortlist rate on hirist.</motion.div>
      </div>
    ),
  });

  if (twin !== 'none') {
    slides.push({
      bg: 'linear-gradient(160deg,#ff5f3d,#ff3d8b 60%,#7b5cff)',
      node: twin === null ? (
        <div className="animate-pulse text-center text-xl font-semibold">Searching 1 lakh techies for your twin…</div>
      ) : (
        <TwinSlide twin={twin} st={st} persona={persona} />
      ),
    });
  }

  const sk = market?.skill;
  const rising = market?.risingSkills?.[0];
  slides.push({
    bg: 'linear-gradient(160deg,#1a0b3d,#7b5cff)',
    node: (
      <div>
        <motion.div {...up(0.1)} className="text-xl font-semibold text-white/80">Meanwhile, on hirist…</motion.div>
        {!market ? (
          <div className="mt-10 animate-pulse text-white/60">Reading the market…</div>
        ) : (
          <div className="mt-8 space-y-6">
            {sk?.activeJobs ? (
              <motion.div {...up(0.4)}>
                <Big className="text-6xl text-cyan"><CountUp to={sk.activeJobs} delay={0.6} /></Big>
                <div className="mt-1 text-lg">open roles want <b>{sk.name}</b></div>
              </motion.div>
            ) : null}
            {sk?.applications ? (
              <motion.div {...up(1.2)}>
                <Big className="text-5xl text-amber"><CountUp to={sk.applications} delay={1.4} /></Big>
                <div className="mt-1 text-lg">applications fought over them</div>
              </motion.div>
            ) : null}
            {rising ? (
              <motion.div {...up(2)} className="rounded-2xl bg-white/15 p-4 backdrop-blur">
                <div className="text-sm font-bold text-mint">📈 RISING{persona.city ? ` IN ${persona.city.toUpperCase()}` : ''}</div>
                <div className="font-display text-2xl font-bold">{rising.skill} is up {rising.growth_x}×</div>
                <div className="text-sm text-white/70">in the last 90 days. Just saying.</div>
              </motion.div>
            ) : null}
          </div>
        )}
      </div>
    ),
  });

  slides.push({
    bg: 'linear-gradient(180deg,#05051a,#1b1450)',
    node: (
      <div className="text-center">
        <motion.div {...up(0.1)} className="text-xl font-semibold text-white/80">You swiped hardest at</motion.div>
        <Big className="mt-4 text-8xl text-amber"><motion.span {...up(0.4)} className="inline-block">{st.clock}</motion.span></Big>
        <motion.div className="mt-10 text-8xl" initial={{ y: -200, rotate: -30 }} animate={{ y: 0, rotate: 0 }} transition={{ delay: 1, type: 'spring', bounce: 0.5 }}>
          {st.chrono.emoji}
        </motion.div>
        <motion.div {...up(1.6)}>
          <Big className="mt-4 text-4xl">{st.chrono.title}</Big>
        </motion.div>
        <motion.div {...up(1.9)} className="mt-2 text-white/70">{st.chrono.line}</motion.div>
      </div>
    ),
  });

  slides.push({
    bg: `linear-gradient(160deg,${persona.archetype.gradient[0]},${persona.archetype.gradient[1]})`,
    confetti: true,
    node: <Summary st={st} persona={persona} week={week} />,
  });

  return slides;
}

function Summary({ st, persona, week }: { st: S; persona: Persona; week: number }) {
  const cells = [
    ['Swipes', st.total],
    ['Applied', st.likes],
    ['Swiped back', st.outcomes.Called + st.outcomes.Shortlisted],
    st.deals ? ['Negotiated', `+₹${st.dealGain}L`] : ['Avg match', st.avgScore + '%'],
  ];
  return (
    <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', delay: 0.2 }} className="-mt-10 rounded-[2rem] bg-ink p-6 text-white shadow-2xl">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl text-3xl" style={{ background: `linear-gradient(140deg,${persona.archetype.gradient.join(',')})` }}>
          {persona.archetype.emoji}
        </div>
        <div>
          <div className="text-xs font-bold tracking-widest text-white/50 uppercase">Week {week} Wrapped</div>
          <div className="font-display text-xl font-bold">{persona.name}</div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {cells.map(([l, v]) => (
          <div key={l as string} className="rounded-2xl bg-white/5 p-3">
            <div className="font-display text-3xl font-black">{v}</div>
            <div className="text-xs text-white/55">{l}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-1.5 text-sm">
        <div><span className="text-white/50">Swipe style:</span> {st.pick.emoji} {st.pick.title}</div>
        <div><span className="text-white/50">Chronotype:</span> {st.chrono.emoji} {st.chrono.title}</div>
        {st.topSkills[0] && <div><span className="text-white/50">Top skill:</span> {st.topSkills[0][0]}</div>}
        {st.crush && <div className="truncate"><span className="text-white/50">#1 crush:</span> {st.crush.company}</div>}
      </div>
      <div className="mt-5 text-center font-display text-xs tracking-[0.3em] text-white/40 uppercase">{APP_NAME}</div>
    </motion.div>
  );
}

function SummaryActions({ st, persona, week, onDone }: { st: S; persona: Persona; week: number; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `My ${APP_NAME} Week ${week} Wrapped 🎁\n${st.total} swipes · ${st.likes} applications · ${st.outcomes.Called + st.outcomes.Shortlisted} recruiters swiped back\nI'm ${persona.archetype.title} ${persona.archetype.emoji} and ${st.pick.title} ${st.pick.emoji}`;
  return (
    <div className="absolute inset-x-6 bottom-8 z-20 flex gap-3">
      <button
        onClick={() => {
          navigator.clipboard?.writeText(text);
          setCopied(true);
        }}
        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white/20 py-3.5 font-bold backdrop-blur"
      >
        <Copy className="h-4 w-4" /> {copied ? 'Copied!' : 'Share'}
      </button>
      <button onClick={onDone} className="flex flex-[1.4] items-center justify-center gap-2 rounded-full bg-white py-3.5 font-display font-bold text-ink">
        Start Week {week + 1} <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}

function TwinSlide({ twin, st, persona }: { twin: Twin; st: S; persona: Persona }) {
  const o = twin.outcomes;
  const heard = Object.entries(o).filter(([k]) => k !== 'Applied').reduce((a, [, v]) => a + v, 0);
  const hike = twin.currentCtc && twin.expectedCtc ? Math.round(((twin.expectedCtc - twin.currentCtc) / twin.currentCtc) * 100) : null;
  const first = twin.name.split(' ')[0];
  return (
    <div>
      <motion.div {...up(0.1)} className="text-xl font-semibold text-white/85">Out of 1 lakh techies on hirist…</motion.div>
      <motion.div {...up(0.4)}>
        <Big className="mt-2 text-5xl">Meet your twin 👯</Big>
      </motion.div>
      <motion.div initial={{ rotate: 6, scale: 0.6, opacity: 0 }} animate={{ rotate: 2, scale: 1, opacity: 1 }} transition={{ delay: 1, type: 'spring' }} className="mt-6 rounded-3xl bg-ink p-5 text-white shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber to-pink font-display text-lg font-black">{first[0]}</div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold">{twin.name}</div>
            <div className="truncate text-sm text-white/60">{twin.headline} · {twin.experience} yrs · {twin.city}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {twin.sharedSkills.map((s) => (
            <span key={s} className="rounded-full bg-mint/15 px-2.5 py-1 text-[11px] font-semibold text-mint">✓ {s}</span>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="font-display text-2xl font-black"><CountUp to={twin.applicationsTotal} delay={1.4} /></div>
            <div className="text-[11px] text-white/55">jobs they applied to</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="font-display text-2xl font-black">{twin.expectedCtc ? `₹${twin.expectedCtc}` : '—'}</div>
            <div className="text-[11px] text-white/55">LPA they’re asking{hike ? ` (+${hike}%)` : ''}</div>
          </div>
        </div>
      </motion.div>
      <motion.div {...up(2.2)} className="mt-5 text-lg font-semibold">
        {heard > 0
          ? `Recruiters responded to ${heard} of ${first}'s last ${Object.values(o).reduce((a, b) => a + b, 0)} applications.`
          : `${first} is still waiting to hear back. Classic.`}{' '}
        You applied to {st.likes} this week. {st.likes * 4 >= twin.applicationsTotal ? 'You’re out-hustling your twin. 🏃' : 'Time to out-hustle them. 🏃'}
      </motion.div>
      {twin.theirExtraSkills.length > 0 && (
        <motion.div {...up(2.6)} className="mt-2 text-sm text-white/75">
          They also know {twin.theirExtraSkills.slice(0, 3).join(', ')}. {persona.name.split(' ')[0]}, just saying.
        </motion.div>
      )}
    </div>
  );
}
