// The narrator: ElevenLabs via our server, falling back to the browser's own voice.
import { useSyncExternalStore } from 'react';

type State = { caption: string | null; tag: string | null; loading: boolean; speaking: boolean; muted: boolean };

let state: State = { caption: null, tag: null, loading: false, speaking: false, muted: localStorage.getItem('sr:muted') === '1' };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
};

let audio: HTMLAudioElement | null = null;
let seq = 0;
let server: boolean | null = null; // is ElevenLabs configured?
fetch('/api/voice/status')
  .then((r) => r.json())
  .then((d) => (server = !!d.enabled))
  .catch(() => (server = false));

// Browser voices load asynchronously (often empty on the first call), so keep a
// warm list and pick the best-sounding English voice rather than the default.
let voices: SpeechSynthesisVoice[] = [];
const loadVoices = () => (voices = window.speechSynthesis?.getVoices() ?? []);
loadVoices();
window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
const PREFERRED = [
  /Google UK English (Female|Male)/, /Google US English/, /\((Premium|Enhanced)\)/, /Serena|Daniel|Karen|Moira|Tessa|Samantha|Ava|Zoe/,
];
function bestVoice() {
  const en = (voices.length ? voices : loadVoices()).filter((v) => v.lang.startsWith('en'));
  for (const re of PREFERRED) {
    const v = en.find((x) => re.test(x.name));
    if (v) return v;
  }
  return en[0] ?? null;
}

const clean = (t: string) => t.replace(/\[[^\]]+\]\s*/g, '').trim();

export function stop() {
  seq++;
  audio?.pause();
  audio = null;
  window.speechSynthesis?.cancel();
  set({ caption: null, tag: null, loading: false, speaking: false });
}

function browserSpeak(text: string, my: number) {
  const synth = window.speechSynthesis;
  const done = () => my === seq && set({ caption: null, tag: null, speaking: false, loading: false });
  // Safety net: some browsers never fire onend, so don't let the caption get stuck.
  setTimeout(done, 2500 + clean(text).split(/\s+/).length * 420);
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(clean(text));
  u.voice = bestVoice();
  u.rate = 0.97;
  u.pitch = 0.95;
  synth.resume(); // Chrome sometimes leaves the queue paused
  u.onstart = () => my === seq && set({ loading: false, speaking: true });
  u.onend = done;
  u.onerror = done;
  synth.speak(u);
}

/** Speak a line. `polite` lines are skipped if the narrator is already talking. */
/** Speak a line (or a line that's still being written). `polite` lines are skipped if the narrator is busy. */
export async function speak(line: string | Promise<string>, opts: { polite?: boolean; tag?: string } = {}) {
  if (state.muted) return;
  if (opts.polite && (state.speaking || state.loading)) return;
  stop();
  const my = seq;
  set({ caption: typeof line === 'string' ? clean(line) : '…', tag: opts.tag ?? null, loading: true });
  const text = await line;
  if (my !== seq) return;
  set({ caption: clean(text) });

  if (server) {
    try {
      const res = await fetch('/api/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        server = false; // circuit breaker: go straight to the browser voice from now on
        throw new Error(String(res.status));
      }
      const url = URL.createObjectURL(await res.blob());
      if (my !== seq) return;
      audio = new Audio(url);
      audio.onplay = () => my === seq && set({ loading: false, speaking: true });
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (my === seq) set({ caption: null, tag: null, speaking: false });
      };
      await audio.play();
      return;
    } catch {
      if (my !== seq) return;
    }
  }
  browserSpeak(text, my);
}

export function toggleMute() {
  const muted = !state.muted;
  localStorage.setItem('sr:muted', muted ? '1' : '0');
  if (muted) stop();
  set({ muted });
}

export function useVoice() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );
}
