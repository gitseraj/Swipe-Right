// "The deck learns your type": a tiny online preference model over swipes.
import type { Job, Swipe } from './types';

const payBand = (j: Job) => (!j.maxSal ? null : j.maxSal >= 40 ? '₹40L+' : j.maxSal >= 25 ? '₹25–40L' : 'under ₹25L');

function features(j: Job): string[] {
  const f = [`mode:${j.workMode}`];
  const p = payBand(j);
  if (p) f.push(`pay:${p}`);
  j.skills.slice(0, 8).forEach((s) => f.push(`skill:${s}`));
  return f;
}

export type Taste = { weights: Map<string, number>; n: number };

export function learnTaste(swipes: Swipe[]): Taste {
  const w = new Map<string, number>();
  for (const s of swipes) {
    const delta = s.dir === 'super' ? 1.5 : s.dir === 'right' ? 1 : -0.7;
    for (const f of features(s.job)) w.set(f, (w.get(f) ?? 0) + delta);
  }
  return { weights: w, n: swipes.length };
}

/** Bonus points (about -10..+10) for how well a job fits the learned taste. */
export function tasteBonus(t: Taste, j: Job) {
  if (t.n < 3) return 0;
  const sum = features(j).reduce((a, f) => a + (t.weights.get(f) ?? 0), 0);
  return Math.tanh(sum / Math.max(4, Math.sqrt(t.n) * 2)) * 10;
}

/** Human-readable summary of what's been learned, for the chip. */
export function describeTaste(t: Taste) {
  if (t.n < 4) return null;
  const top = (prefix: string, k: number, min: number) =>
    [...t.weights.entries()].filter(([f, v]) => f.startsWith(prefix) && v >= min).sort((a, b) => b[1] - a[1]).slice(0, k).map(([f]) => f.slice(prefix.length));
  const mode = top('mode:', 1, 1.5)[0];
  const pay = top('pay:', 1, 1.5)[0];
  const skills = top('skill:', 2, 2);
  const avoid = [...t.weights.entries()].filter(([f, v]) => f.startsWith('skill:') && v <= -1.4).sort((a, b) => a[1] - b[1])[0]?.[0].slice(6);
  const likes = [mode && (mode === 'Remote' ? '🌴 Remote' : '🏢 Office'), pay && `💸 ${pay}`, ...skills].filter(Boolean) as string[];
  if (!likes.length && !avoid) return null;
  return { likes, avoid: avoid ?? null };
}
