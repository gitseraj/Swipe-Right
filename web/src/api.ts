import type { Job, Persona } from './types';

async function j<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body as T;
}

export const api = {
  uploadResume: (file: File) => {
    const fd = new FormData();
    fd.append('resume', file);
    return fetch('/api/resume', { method: 'POST', body: fd }).then(j<Persona>);
  },
  demo: () => fetch('/api/demo', { method: 'POST' }).then(j<Persona>),
  deck: (p: Pick<Persona, 'skills' | 'experienceYears' | 'city'>, exclude: number[]) =>
    fetch('/api/deck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skills: p.skills, experienceYears: p.experienceYears, city: p.city, exclude }),
    }).then(j<{ cards: Job[] }>),
  job: (id: number) => fetch(`/api/job/${id}`).then(j<any>),
  wrappedMarket: (city: string | null, topSkill: string | undefined) =>
    fetch('/api/wrapped-market', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city, topSkill }),
    }).then(j<any>),
};
