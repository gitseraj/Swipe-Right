export type Market = {
  skill: string;
  activeJobs: number;
  totalJobs: number;
  avgMinSalary: number;
  avgMaxSalary: number;
  candidatesPerJob: number | null;
  medianExpectedCtc: number | null;
  paired: string[];
  monthly: { month: string; jobs: number }[];
  topCompanies: string[];
};

export type Persona = {
  name: string;
  headline: string;
  experienceYears: number;
  city: string | null;
  skills: string[];
  source: 'divyam' | 'heuristic' | 'demo';
  archetype: { title: string; emoji: string; power: string; gradient: [string, string] };
  level: number;
  levelName: string;
  stats: { name: string; value: number }[];
  rarity: 'Legendary' | 'Epic' | 'Rare' | 'Common';
  market: Market[];
  unlockNext: string[];
};

export type Job = {
  id: number;
  title: string;
  company: string;
  companyId: number;
  minExp: number | null;
  maxExp: number | null;
  minSal: number | null;
  maxSal: number | null;
  workMode: 'Office' | 'Remote' | 'Hybrid';
  postedOn: string;
  applicants: number;
  skills: string[];
  matched: string[];
  cities: string[];
  shortlistRate: number;
  score: number;
  reasons: string[];
  twinPick?: { score: number; reason: string } | null;
};

export type Insights = {
  flags: { tone: 'green' | 'red' | 'neutral'; emoji: string; text: string }[];
  responseRate: number | null;
  applicantsTotal: number;
  cameFrom: string[];
  wentTo: string[];
  competition: {
    jobSkills: number;
    youMatch: number;
    youMatchSkills: string[];
    beat: number;
    rivals: { headline: string; experience: number; city: string; expectedCtc: number | null; notice: string | null; matched: number; score: number; status: string }[];
  };
};

export type Twin = {
  id: number;
  name: string;
  headline: string;
  experience: number;
  city: string;
  currentCompany: string;
  currentCtc: number | null;
  expectedCtc: number | null;
  notice: string | null;
  degree: string | null;
  sharedSkills: string[];
  theirExtraSkills: string[];
  workHistory: { designation: string | null; company: string; start: number; end: number | null }[];
  applicationsTotal: number;
  outcomes: Record<string, number>;
};

export type Dir = 'left' | 'right' | 'super';
export type InteractionAction = Dir | 'save';

export type BehavioralInteraction = {
  jobId: number;
  action: InteractionAction;
  weight: number;
  title: string;
  skills: string[];
  category: string;
  location: string;
  salary: string;
  workMode: string;
  at: number;
};

export type BehavioralRankResult = {
  learnedPreferences: string;
  preferredCategoriesAndTech: string[];
  lessPreferredCategories: string[];
  scores: Array<{ id: number; score: number; reason: string }>;
  aiPowered: boolean;
};
export type Outcome = 'Called' | 'Shortlisted' | 'Viewed' | 'Ghosted' | 'Rejected';

export type Swipe = {
  job: Job;
  dir: Dir;
  at: number;
  week: number;
  outcome?: Outcome; // only for right / super
  negotiated?: { from: number; to: number };
  simulated?: boolean;
};
