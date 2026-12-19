import type { BehavioralInteraction, BehavioralRankResult, Insights, Job, Persona, Twin } from './types';

async function j<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body as T;
}

const post = <T,>(url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(j<T>);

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
  insights: (job: Job, p: Persona) =>
    post<Insights>('/api/job-insights', {
      jobId: job.id,
      companyId: job.companyId,
      userSkills: p.skills,
      topSkill: p.market[0]?.skill,
      marketAvgMax: p.market[0]?.avgMaxSalary,
    }),
  twin: (p: Persona) => post<Twin>('/api/twin', { skills: p.skills, experienceYears: p.experienceYears, city: p.city }),
  pitch: (job: Job, name: string) => post<{ line: string }>('/api/pitch', { job, name }).then((r) => r.line),
  negotiateSetup: (job: Job, p: Persona) =>
    post<{
      opening: number; ceiling: number; postedMax: number; marketSkill: string | null; marketAvgMax: number | null;
      rareSkill: string | null; rareCandidatesPerJob: number | null; applicants: number; companyAvgMax: number | null; companyHighest: number | null;
    }>('/api/negotiate/setup', {
      job: { id: job.id, companyId: job.companyId, minSal: job.minSal, maxSal: job.maxSal, applicants: job.applicants, matched: job.matched },
      city: p.city,
      fallbackSkill: p.skills[0],
    }),
  recruiterLine: (o: { company: string; title: string; move: string; success: boolean; offer: number; previous: number; name: string; fact: string }) =>
    post<{ line: string }>('/api/negotiate/line', o).then((r) => r.line),
  wrappedMarket: (city: string | null, topSkill: string | undefined) =>
    fetch('/api/wrapped-market', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city, topSkill }),
    }).then(j<any>),
  rankRecommendations: (
    history: BehavioralInteraction[],
    opportunities: Job[],
    role: 'candidate' | 'recruiter' = 'candidate',
  ) =>
    fetch('/api/recommendations/rank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history,
        opportunities: opportunities.map((o) => ({
          id: o.id,
          title: o.title,
          company: o.company,
          skills: o.skills,
          cities: o.cities,
          workMode: o.workMode,
          minSal: o.minSal,
          maxSal: o.maxSal,
        })),
        role,
      }),
    }).then(j<BehavioralRankResult>),
};
