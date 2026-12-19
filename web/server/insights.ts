import { chat, llmEnabled } from './llm.ts';
import { callTool } from './mcp.ts';

type Flag = { tone: 'green' | 'red' | 'neutral'; emoji: string; text: string };

// ---------------------------------------------------------------------------
// "Their dating profile": red/green flags + competition, for one job.
// get_company (funnel, salary bands, activity) + talent_flow (where people go)
// + match_candidates_to_job (the real applicant pool, ranked by hirist).
// ---------------------------------------------------------------------------
export async function jobInsights(opts: { jobId: number; companyId: number; userSkills: string[]; topSkill?: string; marketAvgMax?: number }) {
  const [company, flow, rivals] = await Promise.all([
    callTool<any>('get_company', { company_id: opts.companyId }).catch(() => null),
    callTool<any>('talent_flow', { company_id: opts.companyId, top: 5 }).catch(() => null),
    callTool<any>('match_candidates_to_job', { job_id: opts.jobId, only_applicants: true, limit: 5 }).catch(() => null),
  ]);

  const flags: Flag[] = [];
  let responseRate: number | null = null;
  let applicantsTotal = 0;
  if (company) {
    const f: Record<string, number> = company.application_funnel ?? {};
    const total = Object.values(f).reduce((a, b) => a + b, 0);
    const responded = total - (f.Applied ?? 0);
    applicantsTotal = total;
    if (total >= 20) {
      const r = Math.round((responded / total) * 100);
      responseRate = r;
      if (r < 10) flags.push({ tone: 'red', emoji: '👻', text: `Ghosts ${100 - r}% of applicants (${total.toLocaleString('en-IN')} applied, ${responded} got a response)` });
      else if (r >= 30) flags.push({ tone: 'green', emoji: '💬', text: `Actually replies: ${r}% of applicants heard back` });
      else flags.push({ tone: 'neutral', emoji: '💬', text: `Replies to ${r}% of applicants` });
      const sl = (f.Shortlisted ?? 0) + (f.Called ?? 0);
      if (sl / total >= 0.04) flags.push({ tone: 'green', emoji: '✅', text: `Shortlists ${Math.round((sl / total) * 100)}% of applicants` });
    }
    const band = company.salary_bands;
    if (band?.avg_max_lpa && opts.marketAvgMax) {
      const d = Math.round(((band.avg_max_lpa - opts.marketAvgMax) / opts.marketAvgMax) * 100);
      if (d >= 10) flags.push({ tone: 'green', emoji: '💸', text: `Pays ${d}% above the market for ${opts.topSkill ?? 'your stack'} (avg up to ₹${band.avg_max_lpa} LPA)` });
      else if (d <= -10) flags.push({ tone: 'red', emoji: '🪙', text: `Pays ${-d}% below the market for ${opts.topSkill ?? 'your stack'} (avg up to ₹${band.avg_max_lpa} LPA)` });
    }
    const active = company.jobs_by_status?.active ?? 0;
    const last = company.last_job_posted ? (Date.now() - new Date(company.last_job_posted).getTime()) / 86400000 : 999;
    if (last <= 60) flags.push({ tone: 'green', emoji: '🔥', text: `Actively hiring: ${active} open role${active === 1 ? '' : 's'}, last posted ${Math.max(1, Math.round(last))}d ago` });
    else if (last > 180) flags.push({ tone: 'red', emoji: '🕸️', text: `Hasn't posted a job in ${Math.round(last / 30)} months` });
  }
  if (flow?.people_in_data >= 3) {
    const tiers: { tier: string; people: number }[] = flow.education_tiers ?? [];
    const t1 = tiers.find((t) => t.tier === 'Tier 1')?.people ?? 0;
    const all = tiers.reduce((a, t) => a + t.people, 0);
    if (all && t1 / all >= 0.6) flags.push({ tone: 'neutral', emoji: '🎓', text: `Tier-1 heavy: ${Math.round((t1 / all) * 100)}% of their people` });
  }
  const wentTo = (flow?.went_to ?? []).slice(0, 3).map((x: any) => x.company as string);
  const cameFrom = (flow?.came_from ?? []).slice(0, 3).map((x: any) => x.company as string);
  if (wentTo.length) flags.push({ tone: 'neutral', emoji: '🚀', text: `Alumni went on to ${wentTo.join(', ')}` });

  // Competition: hirist's ranking of the real applicants vs. the user's overlap.
  const jobSkills: string[] = rivals?.job_skills ?? [];
  const mine = new Set(opts.userSkills.map((s) => s.toLowerCase()));
  const youMatch = jobSkills.filter((s) => mine.has(s.toLowerCase()));
  const top = (rivals?.results ?? []).map((r: any) => ({
    headline: r.headline as string,
    experience: r.total_experience_yrs as number,
    city: String(r.current_city ?? '').replace('Bengaluru / Bangalore', 'Bangalore'),
    expectedCtc: r.expected_ctc_lpa as number | null,
    notice: r.notice_period as string | null,
    matched: (r.matched_skills ?? []).length as number,
    score: r.score as number,
    status: r.application_status as string,
  }));
  const beat = top.filter((r: any) => youMatch.length > r.matched).length;

  return {
    flags,
    responseRate,
    applicantsTotal,
    cameFrom,
    wentTo,
    competition: { jobSkills: jobSkills.length, youMatch: youMatch.length, youMatchSkills: youMatch, rivals: top, beat },
  };
}

// ---------------------------------------------------------------------------
// The user's hirist twin: the closest real candidate (search_candidates),
// their full story (get_candidate) and hirist's own picks for them
// (match_jobs_to_candidate), which we blend into the user's deck.
// ---------------------------------------------------------------------------
const twinCache = new Map<string, Promise<any>>();

export function findTwin(p: { skills: string[]; experienceYears: number; city: string | null }) {
  const key = JSON.stringify([p.skills.slice(0, 3), Math.round(p.experienceYears), p.city]);
  if (!twinCache.has(key)) twinCache.set(key, computeTwin(p).catch((e) => (twinCache.delete(key), Promise.reject(e))));
  return twinCache.get(key)!;
}

async function computeTwin(p: { skills: string[]; experienceYears: number; city: string | null }) {
  const exp = p.experienceYears;
  let hit: any = null;
  // Loosen the search until someone turns up: 3 skills + city, 2 skills + city, 2 skills anywhere, 1 skill.
  for (const [n, useCity] of [[3, true], [2, true], [2, false], [1, false]] as const) {
    const r = await callTool<any>('search_candidates', {
      skills: p.skills.slice(0, n),
      min_experience_yrs: Math.max(0, exp - 1.5),
      max_experience_yrs: exp + 1.5,
      ...(useCity && p.city ? { city: p.city } : {}),
      limit: 5,
    }).catch(() => null);
    if (r?.results?.length) {
      hit = r.results[0];
      break;
    }
  }
  if (!hit) return null;

  const [full, picks] = await Promise.all([
    callTool<any>('get_candidate', { candidate_id: hit.id, applications_limit: 100 }),
    callTool<any>('match_jobs_to_candidate', { candidate_id: hit.id, limit: 15 }).catch(() => null),
  ]);
  const apps: any[] = full.recent_applications ?? [];
  const outcomes: Record<string, number> = {};
  apps.forEach((a) => (outcomes[a.status] = (outcomes[a.status] ?? 0) + 1));
  const mySkills = new Set(p.skills.map((s) => s.toLowerCase()));
  const theirSkills: string[] = (full.skills ?? []).map((s: any) => (typeof s === 'string' ? s : s.skill));

  return {
    id: full.id,
    name: full.name as string,
    headline: full.headline as string,
    experience: full.total_experience_yrs as number,
    city: String(full.current_city ?? '').replace('Bengaluru / Bangalore', 'Bangalore'),
    currentCompany: full.current_company as string,
    currentCtc: full.current_ctc_lpa as number | null,
    expectedCtc: full.expected_ctc_lpa as number | null,
    notice: full.notice_period as string | null,
    degree: full.highest_degree as string | null,
    sharedSkills: theirSkills.filter((s) => mySkills.has(s.toLowerCase())).slice(0, 6),
    theirExtraSkills: theirSkills.filter((s) => !mySkills.has(s.toLowerCase())).slice(0, 4),
    workHistory: (full.work_history ?? []).slice(0, 4).map((w: any) => ({ designation: w.designation, company: w.company, start: w.start_year, end: w.end_year })),
    applicationsTotal: full.applications_total as number,
    outcomes,
    picks: (picks?.results ?? []).map((j: any) => ({ id: j.id as number, score: j.score as number, reasons: j.reasons as string[] })),
  };
}

// ---------------------------------------------------------------------------
// Pitch lines: Divyam (fast tier) reads the real listing (get_job) and writes
// the job's flirty one-liner for the narrator.
// ---------------------------------------------------------------------------
const pitchCache = new Map<string, Promise<string>>();

export function pitch(job: { id: number; company: string; title: string; matched: string[]; score: number; minSal: number | null; maxSal: number | null }, name: string) {
  const key = `${job.id}|${name}`;
  if (!pitchCache.has(key)) {
    pitchCache.set(
      key,
      writePitch(job, name).catch((e) => {
        pitchCache.delete(key);
        throw e;
      }),
    );
  }
  return pitchCache.get(key)!;
}

async function writePitch(job: Parameters<typeof pitch>[0], name: string) {
  if (!llmEnabled()) throw new Error('no-llm');
  const full = await callTool<any>('get_job', { job_id: job.id });
  const desc = String(full.description ?? '').replace(/\s+/g, ' ').slice(0, 1800);
  const pay = job.maxSal ? `${job.minSal ?? ''}${job.minSal ? ' to ' : 'up to '}${job.maxSal} lakh a year` : 'undisclosed';
  const reply = await chat(
    'fast',
    `You are the voice of a job listing on a dating-show style job app, flirting with a candidate. Write ONE pickup line, 25-40 words, spoken in first person as the company.
Be playful, witty and charming, PG-13: flirty, never sexual or crude. Reference one concrete, specific detail from the job description (a technology, product or challenge), not generic praise.
You may use at most one ElevenLabs audio tag at the start of a sentence: [whispers], [softly], [chuckles] or [laughs].
Say salary as words like "twenty to thirty lakh", never with symbols. Output only the line, no quotes.`,
    `Candidate first name: ${name}
Company: ${job.company}
Role: ${job.title}
Shared skills: ${job.matched.join(', ')}
Match score: ${job.score}%
Pay: ${pay}
Job description: ${desc}`,
    160,
  );
  return reply.trim().replace(/^["“]|["”]$/g, '');
}

// ---------------------------------------------------------------------------
// Salary Boss Fight: the real numbers behind each negotiation move.
// skill_market_insights (market pay + rarity of each shared skill, in the
// user's city) and get_company (what this company pays across its jobs).
// ---------------------------------------------------------------------------
export async function negotiationSetup(opts: {
  job: { id: number; companyId: number; minSal: number | null; maxSal: number | null; applicants: number; matched: string[] };
  city: string | null;
  fallbackSkill?: string;
}) {
  const skills = (opts.job.matched.length ? opts.job.matched : [opts.fallbackSkill ?? 'Javascript']).slice(0, 3);
  const [company, ...ins] = await Promise.all([
    callTool<any>('get_company', { company_id: opts.job.companyId }).catch(() => null),
    ...skills.map((s) =>
      callTool<any>('skill_market_insights', { skill: s, ...(opts.city ? { city: opts.city } : {}) }).catch(() => null),
    ),
  ]);
  const market = ins
    .filter((i) => i?.demand?.total_jobs)
    .map((i) => ({
      skill: i.skill as string,
      avgMax: i.demand.avg_max_salary_lpa as number,
      p75: i.supply?.expected_ctc_lpa?.p75 as number | null,
      candidatesPerJob: i.supply?.candidates_per_active_job as number | null,
    }));
  const best = [...market].sort((a, b) => b.avgMax - a.avgMax)[0];
  const rarest = [...market].filter((m) => m.candidatesPerJob != null).sort((a, b) => a.candidatesPerJob! - b.candidatesPerJob!)[0];

  const max = opts.job.maxSal ?? Math.round((best?.avgMax ?? 25) * 1.1);
  const min = opts.job.minSal ?? Math.round(max * 0.65);
  return {
    opening: Math.round((min + (max - min) * 0.15) * 10) / 10,
    ceiling: Math.round(max * 1.08 * 10) / 10, // a little stretch beyond the posted band
    postedMax: max,
    marketSkill: best?.skill ?? null,
    marketAvgMax: best?.avgMax ?? null,
    rareSkill: rarest?.skill ?? null,
    rareCandidatesPerJob: rarest?.candidatesPerJob ?? null,
    applicants: opts.job.applicants,
    companyAvgMax: company?.salary_bands?.avg_max_lpa ?? null,
    companyHighest: company?.salary_bands?.highest_lpa ?? null,
  };
}

/** The recruiter's comeback after each move (Divyam fast tier). */
export async function recruiterLine(o: { company: string; title: string; move: string; success: boolean; offer: number; previous: number; name: string; fact: string }) {
  const reply = await chat(
    'fast',
    `You are a witty, slightly dramatic tech recruiter in a playful salary-negotiation mini-game. Reply in ONE short spoken line (12-25 words), in character, reacting to the candidate's move.
If the move WORKED, concede grudgingly with flair and state the new, higher offer. If it BACKFIRED, gloat: use the fact against them and announce that the offer has gone DOWN (or stayed put); never sound like you are conceding. Say amounts like "twenty-four lakh", never symbols. Optionally start with one audio tag: [sighs], [laughs], [gasps] or [chuckles]. Output only the line.`,
    `Company: ${o.company}. Role: ${o.title}. Candidate: ${o.name}.
Candidate's move: ${o.move}. Fact behind it: ${o.fact}.
Outcome: ${o.success ? 'it WORKED' : 'it BACKFIRED'}. Offer went from ${o.previous} to ${o.offer} lakh per year.`,
    90,
  );
  return reply.trim().replace(/^["“]|["”]$/g, '');
}
