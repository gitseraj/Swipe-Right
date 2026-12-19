import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { Briefcase, Clock, Info, Mic, MapPin, Users, Wallet } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { companyColors, daysAgo, monogram, salary, shortCity } from '../lib';
import type { Dir, Job } from '../types';

function MatchRing({ score }: { score: number }) {
  const r = 22, c = 2 * Math.PI * r;
  const color = score >= 90 ? '#00e5a0' : score >= 75 ? '#ffb13d' : '#ff3d8b';
  return (
    <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-ink/70 backdrop-blur">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} stroke="rgba(255,255,255,.12)" strokeWidth="5" fill="none" />
        <motion.circle
          cx="28" cy="28" r={r} stroke={color} strokeWidth="5" fill="none" strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - score / 100) }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </svg>
      <div className="text-center leading-none">
        <div className="font-display text-base font-black">{score}</div>
        <div className="text-[8px] font-bold tracking-wider text-white/60 uppercase">match</div>
      </div>
    </div>
  );
}

const Stamp = ({ text, color, rotate, style }: { text: string; color: string; rotate: number; style: any }) => (
  <motion.div
    className="pointer-events-none absolute z-20 rounded-xl border-4 px-4 py-1 font-display text-4xl font-black tracking-wider"
    style={{ color, borderColor: color, rotate, ...style }}
  >
    {text}
  </motion.div>
);

type Props = {
  job: Job;
  depth: number; // 0 = top card
  force: Dir | null;
  onSwipe: (d: Dir) => void;
  onInfo: () => void;
  onPitch: () => void;
  pitching: boolean;
};

export default function JobCard({ job, depth, force, onSwipe, onInfo, onPitch, pitching }: Props) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-22, 22]);
  const likeO = useTransform(x, [30, 130], [0, 1]);
  const nopeO = useTransform(x, [-130, -30], [1, 0]);
  const superO = useTransform(y, [-140, -40], [1, 0]);
  const gone = useRef(false);
  const [c1, c2] = companyColors(job.company);
  const isTop = depth === 0;

  function fly(d: Dir) {
    if (gone.current) return;
    gone.current = true;
    const w = window.innerWidth;
    const opts = { duration: 0.38, ease: [0.4, 0, 0.6, 1] as const };
    if (d === 'super') animate(y, -window.innerHeight, opts);
    else animate(x, d === 'right' ? w : -w, opts);
    setTimeout(() => onSwipe(d), 260);
  }

  useEffect(() => {
    if (isTop && force) fly(force);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [force, isTop]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const { offset, velocity } = info;
    if (offset.y < -120 && Math.abs(offset.x) < 120) return fly('super');
    if (offset.x > 120 || velocity.x > 700) return fly('right');
    if (offset.x < -120 || velocity.x < -700) return fly('left');
    animate(x, 0, { type: 'spring', stiffness: 400, damping: 30 });
    animate(y, 0, { type: 'spring', stiffness: 400, damping: 30 });
  }

  const matchedSet = new Set(job.matched.map((s) => s.toLowerCase()));
  const others = job.skills.filter((s) => !matchedSet.has(s.toLowerCase()));
  const city = job.cities.map(shortCity)[0] ?? 'India';

  return (
    <motion.div
      className="absolute inset-0 touch-none select-none"
      style={{ x, y, rotate, zIndex: 10 - depth }}
      initial={{ scale: 0.9, y: 30, opacity: 0 }}
      animate={{ scale: 1 - depth * 0.05, y: depth * 18, opacity: depth > 2 ? 0 : 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      drag={isTop}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      onDragEnd={onDragEnd}
      whileDrag={{ cursor: 'grabbing' }}
    >
      <div
        className="relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-ink-2 shadow-2xl"
        style={{ boxShadow: isTop ? `0 30px 80px -25px ${c1}99` : undefined, cursor: isTop ? 'grab' : 'default' }}
      >
        {isTop && (
          <>
            <Stamp text="APPLY" color="#00e5a0" rotate={-14} style={{ opacity: likeO, top: 36, left: 22 }} />
            <Stamp text="NOPE" color="#ff3d8b" rotate={14} style={{ opacity: nopeO, top: 36, right: 22 }} />
            <Stamp text="SUPER" color="#00d4ff" rotate={-6} style={{ opacity: superO, bottom: 140, left: '50%', x: '-50%' }} />
          </>
        )}

        {/* Hero band */}
        <div className="relative h-40 shrink-0 overflow-hidden" style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}>
          <div
            className="absolute inset-0 opacity-25"
            style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1.5px, transparent 0)', backgroundSize: '18px 18px' }}
          />
          <div className="absolute -bottom-16 -left-6 font-display text-[10rem] leading-none font-black text-white/15">{monogram(job.company)}</div>
          <div className="absolute top-4 left-4 flex gap-2">
            <span className="rounded-full bg-ink/60 px-3 py-1 text-xs font-semibold backdrop-blur">
              {job.workMode === 'Remote' ? '🌴 Remote' : '🏢 ' + job.workMode}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-ink/60 px-3 py-1 text-xs font-semibold backdrop-blur">
              <Clock className="h-3 w-3" /> {daysAgo(job.postedOn)}
            </span>
          </div>
          {job.twinPick && (
            <div className="absolute top-12 left-4 rounded-full bg-violet/90 px-3 py-1 text-xs font-bold shadow-lg backdrop-blur">
              🔮 Twin pick · hirist scored {job.twinPick.score}
            </div>
          )}
          <div className="absolute top-3 right-3">
            <MatchRing score={job.score} />
          </div>
          <div className="absolute bottom-3 left-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white font-display text-lg font-black" style={{ color: c1 }}>
              {monogram(job.company)}
            </div>
            <div className="font-semibold drop-shadow">{job.company}</div>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col p-5">
          <h3 className="line-clamp-2 font-display text-[1.35rem] leading-tight font-bold">{job.title}</h3>

          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="flex items-center gap-2 text-white/80"><Wallet className="h-4 w-4 text-mint" />{salary(job)}</div>
            <div className="flex items-center gap-2 text-white/80"><Briefcase className="h-4 w-4 text-amber" />{job.minExp ?? 0}–{job.maxExp ?? '∞'} yrs</div>
            <div className="flex items-center gap-2 truncate text-white/80"><MapPin className="h-4 w-4 shrink-0 text-pink" /><span className="truncate">{city}</span></div>
            <div className="flex items-center gap-2 text-white/80"><Users className="h-4 w-4 text-cyan" />{job.applicants} applied</div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 overflow-hidden" style={{ maxHeight: 64 }}>
            {job.matched.map((s) => (
              <span key={s} className="rounded-full border border-mint/50 bg-mint/15 px-2.5 py-1 text-xs font-semibold text-mint">
                ✓ {s}
              </span>
            ))}
            {others.slice(0, 6).map((s) => (
              <span key={s} className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/55">{s}</span>
            ))}
          </div>

          <div className="mt-4 min-w-0 space-y-1 text-[13px] text-white/60">
            <div className="text-[11px] font-bold tracking-widest text-white/40 uppercase">Why you’ll vibe</div>
            {job.reasons.slice(1).map((r) => (
              <div key={r} className="truncate">✦ {r}</div>
            ))}
          </div>

          <div className="mt-auto flex items-end justify-between gap-4 pt-3">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex justify-between text-[11px] font-bold tracking-widest text-white/40 uppercase">
                <span>Competition</span>
                <span className={job.applicants < 15 ? 'text-mint' : job.applicants < 60 ? 'text-amber' : 'text-pink'}>
                  {job.applicants < 15 ? 'Low 🧊' : job.applicants < 60 ? 'Warm 🔥' : 'Spicy 🌶️'}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-mint via-amber to-pink"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, 8 + (Math.log10(job.applicants + 1) / 2.3) * 92)}%` }}
                  transition={{ duration: 0.8, delay: 0.2 }}
                />
              </div>
            </div>
            {isTop && (
              <motion.button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onPitch}
                animate={pitching ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                transition={pitching ? { repeat: Infinity, duration: 0.8 } : {}}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-pink to-violet px-3 text-xs font-bold shadow-[0_0_20px_-4px_#ff3d8b]"
                aria-label="Hear their pitch"
              >
                <Mic className="h-3.5 w-3.5" /> {pitching ? 'Talking…' : 'Hear pitch'}
              </motion.button>
            )}
            {isTop && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onInfo}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                aria-label="Job details"
              >
                <Info className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
