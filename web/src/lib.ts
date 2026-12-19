import { useEffect, useState } from 'react';
import type { Job, Outcome } from './types';

export const APP_NAME = 'swipe/right';
export const WEEK_GOAL = 15; // swipes that "complete" a week and unlock the Wrapped

export function usePersisted<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem('sr:' + key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    localStorage.setItem('sr:' + key, JSON.stringify(v));
  }, [key, v]);
  return [v, setV] as const;
}

export function resetAll() {
  Object.keys(localStorage).filter((k) => k.startsWith('sr:')).forEach((k) => localStorage.removeItem(k));
}

// Deterministic PRNG so a job always gets the same "recruiter response".
export function seeded(seed: number) {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simulate the recruiter's response using the job's REAL shortlist rate on hirist
 * (from the applications table), nudged by how well the user matches.
 */
export function simulateOutcome(job: Job, superLike: boolean): Outcome {
  const r = seeded(job.id * 7 + (superLike ? 3 : 0))();
  const base = Math.max(0.12, job.shortlistRate);
  const pGood = Math.min(0.75, base + (job.score - 70) / 100 + (superLike ? 0.15 : 0));
  if (r < pGood * 0.35) return 'Called';
  if (r < pGood) return 'Shortlisted';
  if (r < pGood + 0.25) return 'Viewed';
  if (r < pGood + 0.45) return 'Rejected';
  return 'Ghosted';
}

export const salary = (j: Pick<Job, 'minSal' | 'maxSal'>) =>
  j.maxSal ? (j.minSal ? `₹${j.minSal}–${j.maxSal} LPA` : `up to ₹${j.maxSal} LPA`) : 'Salary undisclosed';

export const shortCity = (c: string) =>
  c.replace('Bengaluru / Bangalore', 'Bangalore').replace('Anywhere in India/Multiple Locations', 'Anywhere in India');

const PALETTES: [string, string][] = [
  ['#ff3d8b', '#ffb13d'],
  ['#7b5cff', '#00d4ff'],
  ['#00e5a0', '#00d4ff'],
  ['#ffb13d', '#ff5f3d'],
  ['#ff3d8b', '#7b5cff'],
  ['#00d4ff', '#7b5cff'],
  ['#c6ff3d', '#00e5a0'],
];
export function companyColors(name: string): [string, string] {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return PALETTES[Math.abs(h) % PALETTES.length];
}
export const monogram = (name: string) =>
  name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function daysAgo(date: string) {
  const d = Math.round((Date.now() - new Date(date).getTime()) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.round(d / 30)}mo ago`;
  return `${Math.round(d / 365)}y ago`;
}
