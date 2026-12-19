// Divyam.ai: OpenAI-compatible LLM router. Two tiers so routing is visible:
//   smart → accuracy-critical work (reading resumes)
//   fast  → high-volume, low-stakes work (one pickup line per job card)
const BASE = process.env.DIVYAM_BASE_URL ?? 'https://api.preview.divyam.ai/v1';
const SMART = () => process.env.DIVYAM_MODEL_SMART ?? 'divyam-as/claude-opus-5-5';
// This account's catalogue has one routed model; Divyam picks the backing model per request.
const FAST = () => process.env.DIVYAM_MODEL_FAST ?? SMART();

export const llmEnabled = () => !!process.env.DIVYAM_API_KEY;

async function call(model: string, system: string, user: string, maxTokens: number) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.DIVYAM_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Divyam ${model} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data: any = await res.json();
  const text: string = data.choices?.[0]?.message?.content ?? '';
  console.log(`[divyam] ${model} ${Date.now() - t0}ms tokens=${data.usage?.total_tokens ?? '?'}`);
  return text;
}

export async function chat(tier: 'smart' | 'fast', system: string, user: string, maxTokens = 600) {
  if (!llmEnabled()) throw new Error('DIVYAM_API_KEY missing');
  try {
    return await call(tier === 'smart' ? SMART() : FAST(), system, user, maxTokens);
  } catch (e) {
    if (tier === 'fast') {
      // The fast model id may not exist in this account's catalogue; fall back to smart.
      console.warn('[divyam] fast tier failed, retrying on smart:', (e as Error).message);
      return call(SMART(), system, user, maxTokens);
    }
    throw e;
  }
}

/** Pull the first JSON object out of a model reply (tolerates ```json fences). */
export function parseJson<T = any>(text: string): T {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON in LLM reply');
  return JSON.parse(m[0]) as T;
}
