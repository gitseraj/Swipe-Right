import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { extractText, getDocumentProxy } from 'unpdf';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(here, '../.env'), quiet: true });

const { callTool, sql, sqlStr } = await import('./mcp.ts');
const { parseResume, normaliseSkills, DEMO_PROFILE } = await import('./resume.ts');
const { buildPersona } = await import('./persona.ts');
const { tts, voiceEnabled, voiceBlockedReason } = await import('./voice.ts');
const { jobInsights, findTwin, pitch, negotiationSetup, recruiterLine } = await import('./insights.ts');
const { llmEnabled } = await import('./llm.ts');
const { rankWithDivyamBehavior } = await import('./behavioral.ts');

const app = express();
app.use(express.json({ limit: '1mb' }));
const upload = multer({ limits: { fileSize: 8 * 1024 * 1024 } });

const wrap =
  (fn: (req: express.Request, res: express.Response) => Promise<unknown>) =>
  (req: express.Request, res: express.Response) =>
    fn(req, res).catch((e) => {
      console.error(e);
      res.status(500).json({ error: (e as Error).message });
    });

// ---- Resume -> profile -> persona -----------------------------------------
app.post(
  '/api/resume',
  upload.single('resume'),
  wrap(async (req, res) => {
    let text = (req.body?.text as string) ?? '';
    if (req.file) {
      if (req.file.mimetype === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf')) {
        const pdf = await getDocumentProxy(new Uint8Array(req.file.buffer));
        text = (await extractText(pdf, { mergePages: true })).text as string;
      } else {
        text = req.file.buffer.toString('utf8');
      }
    }
    if (!text.trim()) return res.status(400).json({ error: 'Could not read any text from that resume.' });
    const profile = await parseResume(text);
    if (profile.skills.length < 2) return res.status(422).json({ error: 'Found too few skills in that resume. Try another file or the demo.' });
    res.json(await buildPersona(profile));
  }),
);

app.post(
  '/api/demo',
  wrap(async (_req, res) => res.json(await buildPersona(DEMO_PROFILE))),
);

app.post(
  '/api/persona',
  wrap(async (req, res) => {
    const p = req.body;
    p.skills = await normaliseSkills(p.skills ?? []);
    res.json(await buildPersona(p));
  }),
);

// ---- Deck: rank active jobs by overlap with the user's skills (run_sql) -----
type DeckReq = { skills: string[]; experienceYears: number; city: string | null; exclude: number[] };

async function deckCards(q: DeckReq, mode: { ids: number[] } | null, limit = 30) {
  const userSkills = q.skills.slice(0, 15);
  const exp = Math.max(0, Math.min(40, Number(q.experienceYears) || 0));
  const excl = (q.exclude ?? []).map(Number).filter(Number.isInteger).slice(-400);
  const city = q.city;
  const cityExpr = city
    ? `EXISTS (SELECT 1 FROM job_locations jl JOIN cities ci ON ci.id=jl.city_id WHERE jl.job_id=j.id AND (ci.name LIKE ${sqlStr('%' + city + '%')} OR ci.region LIKE ${sqlStr('%' + city + '%')} OR (ci.kind='flexible' AND ci.name<>'Others')))`
    : '1';
  const where = mode
    ? `j.id IN (${mode.ids.map(Number).filter(Number.isInteger).join(',') || 0})`
    : `m.job_id IS NOT NULL AND j.status='active'
        AND (j.min_experience_yrs IS NULL OR j.min_experience_yrs<=${exp + 1})
        AND (j.max_experience_yrs IS NULL OR j.max_experience_yrs>=${Math.max(0, exp - 1)})`;

  const rows = await sql<any>(`
    SELECT j.id, j.title, j.company_id, c.name AS company, j.min_experience_yrs AS min_exp, j.max_experience_yrs AS max_exp,
      j.min_salary_lpa AS min_sal, j.max_salary_lpa AS max_sal, j.work_mode, DATE(j.posted_at) AS posted_on,
      j.applications_count AS applicants, COALESCE(m.matched,0) AS matched, m.matched_skills, ${cityExpr} AS city_fit,
      (SELECT GROUP_CONCAT(js2.skill ORDER BY js2.is_mandatory DESC SEPARATOR '|') FROM job_skills js2 WHERE js2.job_id=j.id) AS skills,
      (SELECT GROUP_CONCAT(ci.name SEPARATOR '|') FROM job_locations jl JOIN cities ci ON ci.id=jl.city_id WHERE jl.job_id=j.id) AS cities,
      (SELECT ROUND(AVG(a.status IN ('Shortlisted','Called')),3) FROM applications a WHERE a.job_id=j.id) AS shortlist_rate
    FROM jobs j JOIN companies c ON c.id=j.company_id
    LEFT JOIN (SELECT js.job_id, COUNT(*) matched, GROUP_CONCAT(js.skill SEPARATOR '|') matched_skills
          FROM job_skills js WHERE js.skill IN (${userSkills.map(sqlStr).join(',')}) GROUP BY js.job_id) m ON m.job_id=j.id
    WHERE ${where}
      ${excl.length ? `AND j.id NOT IN (${excl.join(',')})` : ''}
    ORDER BY LEAST(COALESCE(m.matched,0), 6) DESC, (j.posted_at >= DATE_SUB(CURDATE(), INTERVAL 240 DAY)) DESC, city_fit DESC, j.posted_at DESC
    LIMIT ${limit}`);

  return rows.map((r) => {
    const jobSkills: string[] = (r.skills ?? '').split('|').filter(Boolean);
    const matched: string[] = (r.matched_skills ?? '').split('|').filter(Boolean);
    const denom = Math.max(1, Math.min(jobSkills.length, userSkills.length, 6));
    const skillPart = Math.min(1, matched.length / denom);
    const expFit = (r.min_exp ?? 0) <= exp && exp <= (r.max_exp ?? 99) ? 1 : 0.5;
    const cityFit = Number(r.city_fit) ? 1 : 0;
    const fresh = Date.now() - new Date(r.posted_on).getTime() < 120 * 86400000 ? 1 : 0;
    const score = Math.min(99, Math.round(36 + 42 * skillPart + 10 * expFit + 8 * cityFit + 3 * fresh));
    const reasons = [
      `${matched.length} of your skills: ${matched.slice(0, 3).join(', ')}${matched.length > 3 ? '…' : ''}`,
      expFit === 1 ? `Your ${exp} yrs sits right in their ${r.min_exp ?? 0}–${r.max_exp ?? '∞'} yr range` : `A stretch on experience (${r.min_exp}–${r.max_exp} yrs)`,
      cityFit ? (city ? `Hiring in or near ${city}` : 'Location-flexible') : `Based in ${(r.cities ?? '').split('|')[0]}`,
    ];
    return {
      id: r.id as number,
      title: String(r.title).replace(/\s*\(\d+-\d+ yrs\)\s*$/, ''),
      company: r.company,
      companyId: r.company_id,
      minExp: r.min_exp, maxExp: r.max_exp,
      minSal: r.min_sal, maxSal: r.max_sal,
      workMode: r.work_mode,
      postedOn: r.posted_on,
      applicants: r.applicants ?? 0,
      skills: jobSkills,
      matched,
      cities: (r.cities ?? '').split('|').filter(Boolean),
      shortlistRate: Number(r.shortlist_rate ?? 0),
      score,
      reasons,
      twinPick: null as null | { score: number; reason: string },
    };
  });
}

app.post(
  '/api/deck',
  wrap(async (req, res) => {
    const q = req.body as DeckReq;
    if (!q.skills?.length) return res.status(400).json({ error: 'No skills' });
    // The twin lookup is slow the first time: give it a few seconds, else skip this batch.
    const twinP = Promise.race([findTwin(q).catch(() => null), new Promise((r) => setTimeout(() => r(null), 6000))]) as Promise<any>;
    const [cards, twin] = await Promise.all([deckCards(q, null), twinP]);
    // Mostly by score, with a little shuffle so the deck doesn't feel robotic.
    cards.sort((a, b) => b.score - a.score + (Math.random() - 0.5) * 6);

    // Blend in hirist's own matcher picks for the user's twin (match_jobs_to_candidate).
    const seen = new Set([...(q.exclude ?? []), ...cards.map((c) => c.id)]);
    const picks = (twin?.picks ?? []).filter((p: any) => !seen.has(p.id)).slice(0, 3);
    if (picks.length) {
      const pickCards = await deckCards(q, { ids: picks.map((p: any) => p.id) }, picks.length).catch(() => []);
      pickCards.forEach((c, k) => {
        const p = picks.find((x: any) => x.id === c.id)!;
        c.twinPick = { score: p.score, reason: p.reasons?.[0] ?? '' };
        c.reasons = [c.reasons[0], `hirist’s matcher scored it ${p.score} for your twin`, c.reasons[1]];
        cards.splice(Math.min(cards.length, 2 + k * 4), 0, c);
      });
    }
    res.json({ cards });
  }),
);

// ---- Job "dating profile": flags + competition ------------------------------
app.post(
  '/api/job-insights',
  wrap(async (req, res) => res.json(await jobInsights(req.body))),
);

// ---- Your hirist twin -------------------------------------------------------
app.post(
  '/api/twin',
  wrap(async (req, res) => {
    const t = await findTwin(req.body);
    if (!t) return res.status(404).json({ error: 'No twin found' });
    const { picks: _picks, ...twin } = t;
    res.json(twin);
  }),
);

// ---- Salary Boss Fight -----------------------------------------------------------
app.post('/api/negotiate/setup', wrap(async (req, res) => res.json(await negotiationSetup(req.body))));
app.post(
  '/api/negotiate/line',
  wrap(async (req, res) => {
    if (!llmEnabled()) return res.status(503).json({ error: 'no-llm' });
    res.json({ line: await recruiterLine(req.body) });
  }),
);

// ---- Pitch line written by Divyam (fast tier) ----------------------------------
app.post(
  '/api/pitch',
  wrap(async (req, res) => {
    if (!llmEnabled()) return res.status(503).json({ error: 'no-llm' });
    const { job, name } = req.body;
    res.json({ line: await pitch(job, String(name ?? 'there')) });
  }),
);

// ---- Full job (tap to flip) -------------------------------------------------
app.get(
  '/api/job/:id',
  wrap(async (req, res) => res.json(await callTool('get_job', { job_id: Number(req.params.id) }))),
);

// ---- Real market numbers for the weekly Wrapped ----------------------------
app.post(
  '/api/wrapped-market',
  wrap(async (req, res) => {
    const { city, topSkill } = req.body as { city?: string; topSkill?: string };
    const [trends, skill] = await Promise.all([
      callTool<any>('hiring_trends', { top: 10, ...(city ? { city } : {}) }).catch(() => null),
      topSkill ? callTool<any>('skill_market_insights', { skill: topSkill }).catch(() => null) : null,
    ]);
    res.json({
      risingSkills: (trends?.rising_skills_last_90_days ?? []).filter((s: any) => s.last_90d >= 40).slice(0, 5),
      topSkills: (trends?.top_skills_in_active_jobs ?? []).slice(0, 5),
      topCities: (trends?.top_cities ?? []).slice(0, 5),
      skill: skill
        ? {
            name: skill.skill,
            activeJobs: skill.demand?.active_jobs,
            applications: skill.demand?.applications,
            avgMaxSalary: skill.demand?.avg_max_salary_lpa,
            candidates: skill.supply?.candidates,
          }
        : null,
    });
  }),
);

// ---- Narrator voice (ElevenLabs) ---------------------------------------------
app.get('/api/voice/status', (_req, res) => res.json({ enabled: voiceEnabled(), blocked: voiceBlockedReason() }));
app.post(
  '/api/voice',
  wrap(async (req, res) => {
    const text = String(req.body?.text ?? '').slice(0, 400);
    if (!text) return res.status(400).json({ error: 'No text' });
    if (!voiceEnabled()) return res.status(503).json({ error: 'no-key' });
    const audio = await tts(text);
    res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' }).send(audio);
  }),
);

// ---- Behavioral Recommendation Engine (Divyam AI) --------------------------
app.post(
  '/api/recommendations/rank',
  wrap(async (req, res) => {
    const { history = [], opportunities = [], role = 'candidate' } = req.body ?? {};
    const result = await rankWithDivyamBehavior(history, opportunities, role);
    res.json(result);
  }),
);

// Serve the built frontend in production.
const dist = path.resolve(here, '../dist');
app.use(express.static(dist));
app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));

const PORT = Number(process.env.PORT ?? 8787);
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
