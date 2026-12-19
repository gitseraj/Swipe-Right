// What the narrator says. Flirty dating-show host, never more than a line or two.
// [tags] are ElevenLabs v4 audio cues; they're stripped for captions and fallbacks.
import { seeded } from './lib';
import type { Job, Persona } from './types';

const pick = <T,>(xs: T[], seed = Math.random() * 1e9) => xs[Math.floor(seeded(Math.floor(seed))() * xs.length)];
const first = (p: Persona) => p.name.split(' ')[0];

const pay = (j: Job) =>
  j.maxSal ? (j.minSal ? `${j.minSal} to ${j.maxSal} lakh a year` : `up to ${j.maxSal} lakh a year`) : 'a salary I’d rather discuss over coffee';

const place = (j: Job) => {
  const c = (j.cities[0] ?? '').replace('Bengaluru / Bangalore', 'Bangalore');
  if (j.workMode === 'Remote' || /Anywhere|Any Location/.test(c)) return 'and I’m remote, so we can take things slow';
  return `and I’m based in ${c || 'India'}`;
};

/** The job's own pickup line, built from real listing data. */
export function pitchLine(job: Job, p: Persona) {
  const skill = job.matched[0] ?? p.skills[0];
  const name = first(p);
  return pick(
    [
      `[softly] Hey ${name}. I’m ${job.company}. I couldn’t help noticing your ${skill}… I pay ${pay(job)}, ${place(job)}. Swipe right. You know you want to.`,
      `${name}… [whispers] I’ve read your résumé. Twice. We share ${job.matched.length} skills, I pay ${pay(job)}, and I think we’d compile perfectly together.`,
      `They call me ${job.title}. ${job.score} percent compatible with you, ${name}. ${pay(job)}. [chuckles] I don’t usually make the first move.`,
      `Is it hot in here, or is that your ${skill}? I’m ${job.company}. ${job.applicants < 15 ? 'And barely anyone has applied. It could be just us.' : 'Lots of people want me. But I want you.'}`,
    ],
    job.id,
  );
}

export function matchLine(job: Job, p: Persona) {
  return pick([
    `[gasps] Oh. Oh my. ${first(p)} and ${job.company}. ${job.score} percent. I need a moment.`,
    `Well, well, well. ${job.company} is into you too, ${first(p)}. Don’t keep them waiting.`,
    `It’s a match! [laughs] I knew you two would hit it off.`,
  ]);
}

export const quips = {
  superLike: ['A super like? Somebody’s confident.', '[laughs] Shooting your shot. I love that for you.', 'Ooh, straight to the top of their pile.'],
  leftStreak: ['Picky tonight, aren’t we?', '[sighs] Another heart broken.', 'Ouch. Remind me never to apply to you.'],
  firstRight: ['Ooh, bold. I like it.', 'And so it begins.'],
  milestone: ['Ten swipes in. Your thumb is getting quite the workout.'],
  weekDone: ['[softly] Your week is ready, darling. Go unwrap it.'],
};
export const quip = (k: keyof typeof quips) => pick(quips[k]);

export const wrappedIntro = (p: Persona, week: number) => `${first(p)}… [whispers] your week ${week}. Wrapped. Let’s see how you hunted.`;
export const wrappedOutro = (backs: number) =>
  backs > 0
    ? `${backs} recruiter${backs === 1 ? '' : 's'} swiped back. Not bad at all. Same time next week?`
    : `Quiet week. Their loss. Same time next week?`;
