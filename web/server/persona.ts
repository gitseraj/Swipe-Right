import { callTool } from './mcp.ts';
import type { ResumeProfile } from './resume.ts';

const CLUSTERS = {
  Frontend: ['React.js', 'Javascript', 'TypeScript', 'Next.js', 'Vue.js', 'Angular', 'AngularJS', 'HTML', 'CSS', 'Redux', 'Tailwind CSS', 'UI', 'Figma', 'Frontend'],
  Backend: ['Java', 'Spring Boot', 'Node.js', 'Golang', 'Microservices', 'Microservices Architecture', 'Spring', 'Django', 'FastAPI', '.Net', 'C#', 'PHP', 'Ruby on Rails', 'RESTful API', 'GraphQL', 'Kafka', 'Redis', 'PostgreSQL', 'MongoDB', 'SQL', 'MySQL', 'Rust', 'C++', 'System Design'],
  'Data & AI': ['Python', 'Machine Learning', 'Deep Learning', 'LLM', 'Generative AI', 'NLP', 'PyTorch', 'Tensorflow', 'Data Science', 'Data Engineering', 'Spark', 'PySpark', 'Power BI', 'Tableau', 'Computer Vision', 'AI'],
  Cloud: ['AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'DevOps', 'Linux', 'Jenkins'],
  Mobile: ['Android', 'iOS', 'Kotlin', 'SWIFT', 'Flutter', 'React Native'],
} as const;
type Cluster = keyof typeof CLUSTERS;

const ARCHETYPES: Record<Cluster, { title: string; emoji: string; power: string; gradient: [string, string] }> = {
  Frontend: { title: 'The Pixel Wizard', emoji: '🪄', power: 'Turns Figma files into reality at 60fps', gradient: ['#ff3d8b', '#ffb13d'] },
  Backend: { title: 'The API Whisperer', emoji: '🐉', power: 'Speaks fluent microservice', gradient: ['#7b5cff', '#00d4ff'] },
  'Data & AI': { title: 'The Prompt Sorcerer', emoji: '🔮', power: 'Bends tensors to their will', gradient: ['#00e5a0', '#7b5cff'] },
  Cloud: { title: 'The Cloud Shepherd', emoji: '☁️', power: 'Herds containers, tames YAML', gradient: ['#00d4ff', '#00e5a0'] },
  Mobile: { title: 'The Pocket Architect', emoji: '📱', power: 'Ships apps that live in your pocket', gradient: ['#ffb13d', '#ff3d8b'] },
};

const LEVELS = [
  [1, 'Fresh Spawn'], [2, 'Side-Quest Hunter'], [4, 'Mid-Game Boss'], [7, 'Raid Leader'], [11, 'Final Boss'], [99, 'Legend'],
] as const;

function lower(s: string) { return s.toLowerCase(); }

export async function buildPersona(p: ResumeProfile) {
  const sk = p.skills.map(lower);
  const scores = Object.fromEntries(
    (Object.keys(CLUSTERS) as Cluster[]).map((c) => {
      const hits = CLUSTERS[c].filter((s) => sk.includes(lower(s))).length;
      return [c, hits];
    }),
  ) as Record<Cluster, number>;
  const ranked = (Object.keys(scores) as Cluster[]).sort((a, b) => scores[b] - scores[a]);
  const top = ranked[0];
  const isHybrid = scores[ranked[1]] >= Math.max(2, scores[top] - 1);
  const base = ARCHETYPES[top];
  const pair = [top, ranked[1]].sort().join('+');
  const HYBRIDS: Record<string, [string, string]> = {
    'Backend+Frontend': ['The Full-Stack Chimera', '🦄'],
    'Backend+Cloud': ['The Platform Titan', '🏗️'],
    'Backend+Data & AI': ['The Data Plumber', '🛠️'],
    'Cloud+Data & AI': ['The MLOps Ninja', '🥷'],
    'Frontend+Mobile': ['The Interface Shapeshifter', '🦎'],
    'Data & AI+Frontend': ['The AI Product Hacker', '⚡'],
  };
  const [hTitle, hEmoji] = HYBRIDS[pair] ?? [`The ${top} Polymath`, '🧬'];
  const archetype = isHybrid
    ? { ...base, title: hTitle, emoji: hEmoji, power: `${top} by day, ${ranked[1]} by night`, gradient: [base.gradient[0], ARCHETYPES[ranked[1]].gradient[1]] as [string, string] }
    : base;

  const maxHits = Math.max(1, ...Object.values(scores));
  const stats = (Object.keys(CLUSTERS) as Cluster[]).map((c) => ({
    name: c,
    value: Math.round(12 + (scores[c] / maxHits) * 85),
  }));

  const levelName = LEVELS.find(([y]) => p.experienceYears < y)?.[1] ?? 'Legend';

  // Real market numbers for the user's top skills, straight from hirist.
  const topSkills = p.skills.slice(0, 3);
  const insights = await Promise.all(
    topSkills.map((s) =>
      callTool<any>('skill_market_insights', { skill: s, ...(p.city ? { city: p.city } : {}) }).catch(() => null),
    ),
  );
  const market = insights
    .filter((i) => i && i.demand?.total_jobs)
    .map((i) => ({
      skill: i.skill as string,
      activeJobs: i.demand.active_jobs as number,
      totalJobs: i.demand.total_jobs as number,
      avgMinSalary: i.demand.avg_min_salary_lpa as number,
      avgMaxSalary: i.demand.avg_max_salary_lpa as number,
      candidatesPerJob: i.supply?.candidates_per_active_job as number | null,
      medianExpectedCtc: i.supply?.expected_ctc_lpa?.median as number | null,
      paired: (i.frequently_paired_skills ?? []).slice(0, 4).map((x: any) => x.skill as string),
      monthly: (i.demand.monthly_postings ?? []).slice(-12),
      topCompanies: (i.top_hiring_companies ?? []).slice(0, 3).map((x: any) => x.company as string),
    }));

  const hottest = [...market].sort((a, b) => b.activeJobs - a.activeJobs)[0];
  const cpj = hottest?.candidatesPerJob ?? 1;
  const rarity = cpj < 0.4 ? 'Legendary' : cpj < 0.8 ? 'Epic' : cpj < 1.5 ? 'Rare' : 'Common';

  // Skills that pair with theirs but that they don't have: "unlock next".
  const missing = new Map<string, number>();
  for (const m of market) for (const s of m.paired) if (!sk.includes(lower(s))) missing.set(s, (missing.get(s) ?? 0) + 1);
  const unlockNext = [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s);

  return {
    ...p,
    archetype,
    level: Math.max(1, Math.round(p.experienceYears)),
    levelName,
    stats,
    rarity,
    market,
    unlockNext,
  };
}
