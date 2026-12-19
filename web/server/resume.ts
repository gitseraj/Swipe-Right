import { chat, llmEnabled, parseJson } from './llm.ts';
import { callTool } from './mcp.ts';

export type ResumeProfile = {
  name: string;
  headline: string;
  experienceYears: number;
  city: string | null;
  skills: string[]; // exact hirist skill names
  source: 'divyam' | 'heuristic' | 'demo';
};

// ---------------------------------------------------------------------------
// Divyam (smart tier): an LLM reads the resume and maps skills onto hirist's
// exact skill names. Falls back to the local heuristic parser on any failure.
// ---------------------------------------------------------------------------
async function parseWithLLM(text: string): Promise<ResumeProfile | null> {
  if (!llmEnabled()) return null;
  try {
    const dict = await getSkillDict();
    const reply = await chat(
      'smart',
      `You extract structured data from tech resumes for an Indian job platform. Reply with ONLY a JSON object:
{"name": string, "headline": string (current or most recent job title), "experience_years": number (total professional experience, decimals ok),
 "city": string|null (current Indian city, e.g. "Bangalore", "Gurgaon", "Hyderabad"), "skills": string[] (up to 18, most important first)}
For skills, prefer these exact platform spellings when one fits: ${dict.join(', ')}.
Only include technical skills actually evidenced in the resume. Never include job titles as skills.`,
      text.slice(0, 12000),
      700,
    );
    const v = parseJson<any>(reply);
    const skills = await normaliseSkills(Array.isArray(v.skills) ? v.skills.slice(0, 18) : []);
    if (skills.length < 2) return null;
    return {
      name: String(v.name || 'Mystery Techie'),
      headline: String(v.headline || 'Software Engineer'),
      experienceYears: Math.max(0, Math.min(40, Number(v.experience_years) || 3)),
      city: v.city ? String(v.city) : null,
      skills,
      source: 'divyam',
    };
  } catch (e) {
    console.warn('[divyam] resume parse failed, falling back to heuristic:', (e as Error).message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Skill dictionary: the most common skills on hirist, fetched once via the MCP.
// ---------------------------------------------------------------------------
let skillDict: string[] | null = null;
async function getSkillDict(): Promise<string[]> {
  if (skillDict) return skillDict;
  const rows = await callTool<{ skill: string }[]>('list_reference_data', { type: 'skills', limit: 500 });
  skillDict = rows.map((r) => r.skill);
  return skillDict;
}

const ALIASES: Record<string, string> = {
  react: 'React.js', reactjs: 'React.js', 'react js': 'React.js',
  node: 'Node.js', nodejs: 'Node.js', 'node js': 'Node.js',
  javascript: 'Javascript', js: 'Javascript', es6: 'Javascript',
  typescript: 'TypeScript', ts: 'TypeScript',
  go: 'Golang', golang: 'Golang',
  k8s: 'Kubernetes', kubernetes: 'Kubernetes',
  'next js': 'Next.js', nextjs: 'Next.js', vue: 'Vue.js', vuejs: 'Vue.js',
  angular: 'Angular', angularjs: 'AngularJS',
  postgres: 'PostgreSQL', postgresql: 'PostgreSQL', mongo: 'MongoDB',
  'gen ai': 'Generative AI', genai: 'Generative AI', llms: 'LLM', 'large language models': 'LLM',
  ml: 'Machine Learning', 'deep learning': 'Deep Learning', tensorflow: 'Tensorflow',
  'spring boot': 'Spring Boot', springboot: 'Spring Boot', dotnet: '.Net', '.net': '.Net',
  'c sharp': 'C#', cpp: 'C++', swift: 'SWIFT', gcp: 'GCP', 'google cloud': 'GCP',
  'ci/cd': 'CI/CD', cicd: 'CI/CD', tailwind: 'Tailwind CSS', pyspark: 'PySpark',
  microservices: 'Microservices Architecture', 'micro services': 'Microservices Architecture',
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function normaliseSkills(raw: string[]): Promise<string[]> {
  const dict = await getSkillDict();
  const byLower = new Map(dict.map((s) => [s.toLowerCase(), s]));
  const out = new Set<string>();
  for (const r of raw) {
    const l = r.toLowerCase().trim();
    out.add(ALIASES[l] ?? byLower.get(l) ?? r.trim());
  }
  return [...out];
}

function extractSkills(text: string, dict: string[]): string[] {
  const found = new Map<string, number>(); // skill -> mention count
  const bump = (s: string, n: number) => n && found.set(s, (found.get(s) ?? 0) + n);
  const count = (re: RegExp) => (text.match(re) ?? []).length;

  for (const skill of dict) {
    if (skill.length <= 2) {
      // "C", "R", "Go"… only match exact-case standalone tokens
      bump(skill, count(new RegExp(`(?<![\\w.#+])${esc(skill)}(?![\\w#+])`, 'g')));
    } else {
      bump(skill, count(new RegExp(`(?<![\\w])${esc(skill)}(?![\\w+#])`, 'gi')));
    }
  }
  for (const [alias, skill] of Object.entries(ALIASES)) {
    if (alias.length <= 2) continue;
    bump(skill, count(new RegExp(`(?<![\\w])${esc(alias)}(?![\\w+#])`, 'gi')));
  }
  return [...found.entries()]
    .filter(([s]) => !/(scientist|analyst|engineer|developer|manager|architect|lead)$/i.test(s))
    .sort((a, b) => b[1] - a[1])
    .map(([s]) => s)
    .slice(0, 18);
}

function extractExperience(text: string): number {
  const explicit = [...text.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years|yrs|year)/gi)]
    .map((m) => parseFloat(m[1]))
    .filter((n) => n > 0 && n < 40);
  if (explicit.length) return Math.max(...explicit);

  // Infer from date ranges like "2019 – Present" / "Jan 2018 - Mar 2021"
  const now = new Date().getFullYear();
  const years = [...text.matchAll(/(20\d{2}|19\d{2})\s*[-–—to]+\s*(present|current|now|20\d{2})/gi)].flatMap((m) => [
    parseInt(m[1]),
    /\d/.test(m[2]) ? parseInt(m[2]) : now,
  ]);
  if (years.length) return Math.max(1, Math.min(30, Math.max(...years) - Math.min(...years)));
  return 3;
}

const CITIES: [RegExp, string][] = [
  [/bengaluru|bangalore/i, 'Bangalore'], [/hyderabad/i, 'Hyderabad'], [/\bpune\b/i, 'Pune'],
  [/chennai/i, 'Chennai'], [/gurgaon|gurugram/i, 'Gurgaon'], [/\bnoida\b/i, 'Noida'],
  [/mumbai|bombay/i, 'Mumbai'], [/\bdelhi\b/i, 'Delhi'], [/kolkata/i, 'Kolkata'],
  [/ahmedabad/i, 'Ahmedabad'], [/kochi|cochin/i, 'Kochi'], [/jaipur/i, 'Jaipur'],
  [/indore/i, 'Indore'], [/chandigarh/i, 'Chandigarh'], [/coimbatore/i, 'Coimbatore'],
];

const TITLE_RE =
  /\b((?:senior|sr\.?|lead|staff|principal|junior|jr\.?|associate)\s+)?((?:software|frontend|front[- ]end|backend|back[- ]end|full[- ]?stack|data|ml|machine learning|ai|devops|cloud|mobile|android|ios|qa|test|platform|site reliability|product)\s+)(engineer|developer|scientist|analyst|architect|manager|designer)\b/i;

function titleCase(s: string) {
  return s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
}

export async function parseResume(text: string): Promise<ResumeProfile> {
  const viaLLM = await parseWithLLM(text);
  if (viaLLM) return viaLLM;

  const dict = await getSkillDict();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const nameLine = lines.slice(0, 6).find((l) => /^[A-Za-z][A-Za-z .'-]{2,40}$/.test(l) && l.split(/\s+/).length <= 4);
  const title = text.match(TITLE_RE)?.[0];

  return {
    name: nameLine ? titleCase(nameLine) : 'Mystery Techie',
    headline: title ? titleCase(title) : 'Software Engineer',
    experienceYears: extractExperience(text),
    city: CITIES.find(([re]) => re.test(text))?.[1] ?? null,
    skills: extractSkills(text, dict),
    source: 'heuristic',
  };
}

export const DEMO_PROFILE: ResumeProfile = {
  name: 'Aanya Rao',
  headline: 'Senior Full Stack Engineer',
  experienceYears: 5,
  city: 'Bangalore',
  skills: ['React.js', 'TypeScript', 'Node.js', 'Next.js', 'GraphQL', 'AWS', 'Docker', 'PostgreSQL', 'Python', 'Redux', 'LLM'],
  source: 'demo',
};
