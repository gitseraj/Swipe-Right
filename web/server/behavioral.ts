// Behavioral Recommendation Engine powered by Divyam AI
// Uses interaction weights (+3 right, -2 left, +4 super/up, +2 saved)

const DIVYAM_BASE_URL = process.env.DIVYAM_BASE_URL ?? 'https://api.preview.divyam.ai/v1';
const DIVYAM_MODEL = process.env.DIVYAM_MODEL ?? 'divyam-as/claude-opus-5-5';

export type InteractionAction = 'right' | 'left' | 'super' | 'save';

export const INTERACTION_WEIGHTS: Record<InteractionAction, number> = {
  right: 3,
  left: -2,
  super: 4,
  save: 2,
};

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

export type RemainingOpportunity = {
  id: number;
  title: string;
  company: string;
  skills: string[];
  cities: string[];
  workMode: string;
  minSal: number | null;
  maxSal: number | null;
};

export type BehavioralRankResult = {
  learnedPreferences: string;
  preferredCategoriesAndTech: string[];
  lessPreferredCategories: string[];
  scores: Array<{ id: number; score: number; reason: string }>;
  aiPowered: boolean;
};

const cache = new Map<string, { at: number; value: BehavioralRankResult }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

const clamp = (n: unknown, min = 0, max = 100): number => {
  const num = Number(n);
  if (!Number.isFinite(num)) return 50;
  return Math.max(min, Math.min(max, Math.round(num)));
};

function localFallbackRank(
  history: BehavioralInteraction[],
  opportunities: RemainingOpportunity[],
): BehavioralRankResult {
  if (!history.length) {
    return {
      learnedPreferences: 'No interactions yet — starting with neutral scores.',
      preferredCategoriesAndTech: [],
      lessPreferredCategories: [],
      scores: opportunities.map((o) => ({
        id: o.id,
        score: 50,
        reason: 'Neutral starting score (no swipe history yet)',
      })),
      aiPowered: false,
    };
  }

  const skillWeights = new Map<string, number>();
  const modeWeights = new Map<string, number>();
  const locWeights = new Map<string, number>();

  for (const h of history) {
    const w = h.weight ?? INTERACTION_WEIGHTS[h.action] ?? 0;
    for (const s of h.skills) {
      const k = s.toLowerCase();
      skillWeights.set(k, (skillWeights.get(k) ?? 0) + w);
    }
    if (h.workMode) {
      modeWeights.set(h.workMode.toLowerCase(), (modeWeights.get(h.workMode.toLowerCase()) ?? 0) + w);
    }
    if (h.location) {
      locWeights.set(h.location.toLowerCase(), (locWeights.get(h.location.toLowerCase()) ?? 0) + w);
    }
  }

  const preferred = [...skillWeights.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k]) => k);

  const lessPreferred = [...skillWeights.entries()]
    .filter(([, v]) => v < 0)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 4)
    .map(([k]) => k);

  const scores = opportunities.map((opp) => {
    let delta = 0;
    for (const s of opp.skills) {
      delta += skillWeights.get(s.toLowerCase()) ?? 0;
    }
    delta += (modeWeights.get(opp.workMode.toLowerCase()) ?? 0) * 1.5;
    for (const c of opp.cities) {
      delta += locWeights.get(c.toLowerCase()) ?? 0;
    }
    const score = clamp(50 + delta * 3);
    const reason =
      delta > 0
        ? 'Aligns with your positively weighted interactions'
        : delta < 0
          ? 'Similar to roles or attributes you previously skipped'
          : 'Neutral behavioral match';
    return { id: opp.id, score, reason };
  });

  scores.sort((a, b) => b.score - a.score);

  return {
    learnedPreferences: preferred.length
      ? `Leaning toward ${preferred.slice(0, 3).join(', ')} based on your interaction weights.`
      : 'Learning from your recent swipes.',
    preferredCategoriesAndTech: preferred,
    lessPreferredCategories: lessPreferred,
    scores,
    aiPowered: false,
  };
}

export async function rankWithDivyamBehavior(
  history: BehavioralInteraction[],
  opportunities: RemainingOpportunity[],
  role: 'candidate' | 'recruiter' = 'candidate',
): Promise<BehavioralRankResult> {
  if (!opportunities.length) {
    return {
      learnedPreferences: '',
      preferredCategoriesAndTech: [],
      lessPreferredCategories: [],
      scores: [],
      aiPowered: false,
    };
  }

  // New users start with a neutral score of 50
  if (!history.length) {
    return localFallbackRank([], opportunities);
  }

  const apiKey = process.env.DIVYAM_API_KEY?.trim();
  if (!apiKey) {
    return localFallbackRank(history, opportunities);
  }

  const cacheKey = `${role}:${history.slice(-10).map((h) => `${h.jobId}:${h.action}`).join('|')}:${opportunities.map((o) => o.id).join(',')}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const systemPrompt = `You are Divyam AI, a behavioral recommendation engine for ${role}s (like Instagram's feed).
Analyze the user's interaction history (each with weight: right=+3, left=-2, super=+4, save=+2) and score each remaining opportunity from 0 to 100.
Identify patterns across related roles, skills, work mode, location, and salary — not just exact keyword matches.
Return valid JSON with:
- learnedPreferences: string (1 concise sentence summarizing emerging preferences)
- preferredCategoriesAndTech: string[] (up to 6 preferred categories/technologies)
- lessPreferredCategories: string[] (up to 5 less preferred categories/technologies)
- scores: array of { id: number, score: number (0-100), reason: string (1 short phrase) }`;

    const res = await fetch(`${DIVYAM_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: DIVYAM_MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              interactionHistory: history.slice(-25),
              remainingOpportunities: opportunities,
            }),
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Divyam AI HTTP ${res.status}`);
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty Divyam AI response');

    const parsed = JSON.parse(content.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()) as {
      learnedPreferences?: string;
      preferredCategoriesAndTech?: string[];
      lessPreferredCategories?: string[];
      scores?: Array<{ id: number; score: number; reason: string }>;
    };

    const byId = new Map<number, { score: number; reason: string }>();
    for (const s of parsed.scores ?? []) {
      const id = Number(s.id);
      if (Number.isInteger(id)) {
        byId.set(id, {
          score: clamp(s.score),
          reason: typeof s.reason === 'string' && s.reason.trim() ? s.reason.trim() : 'Ranked by Divyam AI',
        });
      }
    }

    const scores = opportunities.map((opp) => {
      const hitScore = byId.get(opp.id);
      return {
        id: opp.id,
        score: hitScore ? hitScore.score : 50,
        reason: hitScore ? hitScore.reason : 'Neutral behavioral score',
      };
    });
    scores.sort((a, b) => b.score - a.score);

    const result: BehavioralRankResult = {
      learnedPreferences:
        typeof parsed.learnedPreferences === 'string' && parsed.learnedPreferences.trim()
          ? parsed.learnedPreferences.trim()
          : 'Updated preferences from your interactions.',
      preferredCategoriesAndTech: Array.isArray(parsed.preferredCategoriesAndTech)
        ? parsed.preferredCategoriesAndTech.map(String).slice(0, 6)
        : [],
      lessPreferredCategories: Array.isArray(parsed.lessPreferredCategories)
        ? parsed.lessPreferredCategories.map(String).slice(0, 5)
        : [],
      scores,
      aiPowered: true,
    };

    cache.set(cacheKey, { at: Date.now(), value: result });
    return result;
  } catch (err) {
    console.warn('[behavioral] Divyam AI fallback:', (err as Error).message);
    return localFallbackRank(history, opportunities);
  } finally {
    clearTimeout(timer);
  }
}
