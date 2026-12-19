// ElevenLabs text-to-speech with a disk cache, so repeated demo runs cost no credits.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CACHE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.voice-cache');
fs.mkdirSync(CACHE_DIR, { recursive: true });

// Smooth, warm narrator by default. Swap with ELEVENLABS_VOICE_ID.
const DEFAULT_VOICE = 'JBFqnCBsd6RMkjVDRZzb';
// v4 Turbo: ~100ms and understands audio tags like [whispers]. Flash is the fallback.
const MODELS = [process.env.ELEVENLABS_MODEL ?? 'eleven_v4_turbo', 'eleven_flash_v2_5'];

// Set when ElevenLabs refuses the account (blocked, unpaid, out of credits): stop
// retrying so the browser falls back instantly instead of after a slow failure.
let blockedReason: string | null = null;
export const voiceEnabled = () => !!process.env.ELEVENLABS_API_KEY && !blockedReason;
export const voiceBlockedReason = () => blockedReason;

const stripTags = (t: string) => t.replace(/\[[^\]]+\]\s*/g, '').trim();

async function synth(text: string, model: string): Promise<Buffer> {
  const voice = process.env.ELEVENLABS_VOICE_ID ?? DEFAULT_VOICE;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: model,
      voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.55, speed: 0.95, use_speaker_boost: true },
    }),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 401 || res.status === 402 || /quota_exceeded|detected_unusual_activity|payment/i.test(body)) {
      blockedReason = body.match(/"message":"([^"]+)/)?.[1] ?? `HTTP ${res.status}`;
      console.warn('[voice] ElevenLabs refused this account; using browser voice from now on:', blockedReason);
    }
    throw new Error(`ElevenLabs ${model} HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export async function tts(text: string): Promise<Buffer> {
  const key = crypto.createHash('sha1').update(`${process.env.ELEVENLABS_VOICE_ID ?? DEFAULT_VOICE}|${MODELS[0]}|${text}`).digest('hex');
  const file = path.join(CACHE_DIR, key + '.mp3');
  if (fs.existsSync(file)) return fs.readFileSync(file);

  let lastErr: unknown;
  for (const [i, model] of MODELS.entries()) {
    try {
      const t0 = Date.now();
      // Only the first (tag-aware) model gets the [tags]; the fallback gets clean text.
      const audio = await synth(i === 0 ? text : stripTags(text), model);
      fs.writeFileSync(file, audio);
      console.log(`[voice] ${model} ${Date.now() - t0}ms "${stripTags(text).slice(0, 50)}…"`);
      return audio;
    } catch (e) {
      lastErr = e;
      console.warn('[voice]', (e as Error).message);
      if (blockedReason) break; // same account on every model: don't retry
    }
  }
  throw lastErr;
}
