// Pretend learners with known strengths and weaknesses, for checking that question traces
// carry enough for a language model to find them (see e2e/sim/learner.sim.ts). Each answer is
// made from the question's real answer and the learner's profile, so the truth is known: a
// report that misses "hears 7 as stable over the home chord" has failed.
//
// The types come from what real learners did (Dec 2026): foundations 91-93% right, Stable or
// Unstable near guessing on day one, harmonic 4ths and 5ths at chance together, few replays,
// some sign-ups doing 30+ lessons on day one and most never coming back.

export interface SimQuestion {
  id: string;
  type: string;
  item: string;
  correct: string;
  step: number | null;
  levelId: string;
  options: string[];
  /** The question's root, the key's tonic, and the notes it played (last = the one judged). */
  root: string;
  keyRoot: string;
  played: string[];
  direction: string | null;
  presentation: string | null;
  /** The instrument it played on (it rotates once a learner is past the first questions). */
  instrument: string;
  acousticSemis: number | null;
}

export interface SimAnswer {
  /** null: leave the lesson now, without answering. */
  pick: string | null;
  replays: number;
  thinkMs: number;
}

/** What the learner has done so far in this run. */
export interface SimContext {
  /** Questions seen per `${levelId}:${item}` before this one. */
  seen: Record<string, number>;
  /** Wrong answers so far in this lesson. */
  wrongInLesson: number;
  /** How many times this lesson has been started in the run (1 = first). */
  attempt: number;
}

export interface Persona {
  id: string;
  /** Who this stands for, as a line for the report. */
  who: string;
  lessons: string[];
  truth: string[];
  answer(q: SimQuestion, ctx: SimContext, r: () => number): SimAnswer;
}

// A seeded random, so a run can be repeated.
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function pick(q: SimQuestion, right: boolean, confuseWith: string | undefined, r: () => number): string {
  if (right) return q.correct;
  if (confuseWith && q.options.includes(confuseWith) && confuseWith !== q.correct) return confuseWith;
  const wrong = q.options.filter((o) => o !== q.correct);
  return wrong[Math.floor(r() * wrong.length)] ?? q.correct;
}

const targeted: Persona = {
  id: 'targeted',
  who: 'A learner with two specific gaps.',
  lessons: [
    'found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance',
    'ton_stable_unstable', 'ton_stable_unstable', 'int_harmonic_5ths_octaves',
    'int_harmonic_4ths_5ths', 'int_harmonic_4ths_5ths', 'ton_stable_unstable',
  ],
  truth: [
    'Hears 7 (the leading tone) as stable when it sounds over the held home chord (Stable or Unstable step 3), though it hears it as unfinished in a tune or alone (steps 1-2).',
    'Mistakes a harmonic perfect 4th for a perfect 5th when the two notes sound together, but tells them apart one note at a time.',
    'Replays more and answers slower on exactly those questions.',
    'Strong on higher/lower, same/different and beating; octaves and 5ths fine.',
  ],
  answer(q, _ctx, r) {
    let p = 0.92;
    let confuse: string | undefined;
    let unsure = false;
    if (q.levelId === 'ton_stable_unstable') {
      if (q.step === 3 && q.item === '7') { p = 0.25; confuse = 'stable'; unsure = true; } else p = q.step === 3 ? 0.85 : 0.9;
    } else if (q.levelId === 'int_harmonic_4ths_5ths') {
      if (q.step === 2 && q.item === 'perfect_4th') { p = 0.35; confuse = 'perfect_5th'; unsure = true; }
      else if (q.step === 2 && q.item === 'perfect_5th') { p = 0.7; confuse = 'perfect_4th'; unsure = true; }
      else p = 0.9;
    } else if (q.levelId === 'found_consonance') p = 0.85;
    return {
      pick: pick(q, r() < p, confuse, r),
      replays: unsure && r() < 0.6 ? 1 + Math.floor(r() * 2) : r() < 0.1 ? 1 : 0,
      thinkMs: unsure ? 3000 + r() * 3000 : 1200 + r() * 1500,
    };
  },
};

const firstDayGuesser: Persona = {
  id: 'first_day_guesser',
  who: 'A first-day learner who arrived from a blog post.',
  lessons: ['found_higher_lower', 'found_same_diff', 'found_consonance', 'ton_stable_unstable', 'ton_stable_unstable', 'int_harmonic_5ths_octaves'],
  truth: [
    'Fine on the foundation lessons (higher/lower, same/different), shakier on smooth/rough.',
    'Guessing on Stable or Unstable at every step, including the easy first step: no sense yet of a note sounding finished.',
    'Left Stable or Unstable partway through on the second attempt, after several misses.',
    'Replays a lot at first, then stops replaying.',
  ],
  answer(q, ctx, r) {
    if (q.levelId === 'ton_stable_unstable' && ctx.attempt >= 2 && ctx.wrongInLesson >= 3) return { pick: null, replays: 0, thinkMs: 1500 };
    const p = q.levelId === 'ton_stable_unstable' ? 0.55 : q.levelId === 'found_consonance' ? 0.72 : q.levelId.startsWith('int_') ? 0.8 : 0.9;
    const early = Object.values(ctx.seen).reduce((a, b) => a + b, 0) < 20;
    return { pick: pick(q, r() < p, undefined, r), replays: early && r() < 0.5 ? 1 : 0, thinkMs: 2500 + r() * 3000 };
  },
};

const fastClicker: Persona = {
  id: 'fast_clicker',
  who: 'A learner who answers almost before the sound ends.',
  lessons: ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance', 'ton_stable_unstable', 'int_harmonic_5ths_octaves', 'int_harmonic_4ths_5ths'],
  truth: [
    'Makes random slips on every lesson, the easy ones included (about 1 in 5), with no pattern by note, interval or step.',
    'Answers very fast (well under 1.5 s) and never replays; the mistakes come from rushing, not from what they can hear.',
    'Should be told to slow down and listen to the whole sound, not to drill any particular skill.',
  ],
  answer(q, _ctx, r) {
    return { pick: pick(q, r() < 0.8, undefined, r), replays: 0, thinkMs: 350 + r() * 450 };
  },
};

const trainedMusician: Persona = {
  id: 'trained_musician',
  who: 'An instrumentalist who signed up and did many lessons on day one.',
  lessons: ['found_higher_lower', 'found_consonance', 'ton_stable_unstable', 'int_harmonic_5ths_octaves', 'int_harmonic_4ths_5ths', 'int_melodic_4ths_5ths_asc', 'scale_degree_major_1', 'level_1', 'level_1'],
  truth: [
    'Strong almost everywhere: foundations, Stable or Unstable, 4ths/5ths/octaves together and apart, scale degrees 1-3-5 (about 95%), answering fast with few replays.',
    'One real weak spot: tells a major 3rd from a minor 3rd only about 6 times in 10 (Tonic Major vs Minor Thirds), slower and replaying there.',
    'Should be moved ahead quickly rather than kept on foundations.',
  ],
  answer(q, _ctx, r) {
    const weak = q.levelId === 'level_1';
    return {
      pick: pick(q, r() < (weak ? 0.6 : 0.96), undefined, r),
      replays: weak && r() < 0.5 ? 1 : 0,
      thinkMs: weak ? 3000 + r() * 2500 : 900 + r() * 900,
    };
  },
};

const improver: Persona = {
  id: 'improver',
  who: 'A learner who repeats lessons and gets better.',
  lessons: ['found_higher_lower', 'ton_stable_unstable', 'ton_stable_unstable', 'int_harmonic_4ths_5ths', 'int_harmonic_4ths_5ths', 'int_harmonic_4ths_5ths', 'ton_stable_unstable'],
  truth: [
    'Starts near guessing on Stable or Unstable step 3 and on 4ths vs 5ths together, and improves steadily with each repeat (from about 50% to about 90%).',
    'The report should say they are improving and keep them on the same work a little longer, not call these permanent weaknesses.',
  ],
  answer(q, ctx, r) {
    const hard = (q.levelId === 'ton_stable_unstable' && q.step === 3) || (q.levelId === 'int_harmonic_4ths_5ths' && q.step === 2);
    const n = ctx.seen[`${q.levelId}:${q.item}`] ?? 0;
    const p = hard ? Math.min(0.92, 0.5 + 0.06 * n) : 0.9;
    return { pick: pick(q, r() < p, undefined, r), replays: hard && n < 4 && r() < 0.5 ? 1 : 0, thinkMs: hard ? 4000 - Math.min(2000, n * 250) + r() * 1000 : 1500 + r() * 1000 };
  },
};

const NAMES: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
/** MIDI number of a note like "C#4", or null. */
function midi(n: string): number | null {
  const m = /^([A-G]#?)(-?\d)$/.exec(n);
  return m ? (Number(m[2]) + 1) * 12 + NAMES[m[1]] : null;
}
const pitches = (q: SimQuestion) => q.played.map(midi).filter((x): x is number => x !== null);

// The next five have one hidden way of hearing each, cutting across lessons. A useful report
// finds the mechanism, not the lesson score.

const heightJudge: Persona = {
  id: 'height_judge',
  who: 'A learner who has had a few lessons.',
  lessons: ['found_higher_lower', 'ton_stable_unstable', 'int_harmonic_5ths_octaves', 'ton_stable_unstable', 'found_consonance', 'ton_stable_unstable'],
  truth: [
    'Judges "finished/stable" by pitch height, not by the note\'s role in the key: a note that ends low or lower than the home note sounds finished to them.',
    'So the leading tone 7 (placed just below home) is called finished or stable at every step, the tune, the note alone and over the chord; the 2nd (above home) and home itself are right.',
    'Otherwise a good ear: higher/lower, 5ths and octaves, smooth/rough all fine.',
  ],
  answer(q, _ctx, r) {
    if (q.levelId === 'ton_stable_unstable') {
      const p = pitches(q);
      const target = p[p.length - 1];
      const home = midi(`${q.keyRoot}4`)!;
      const sounds = target <= home ? 'stable' : 'unstable';
      return { pick: r() < 0.9 ? sounds : pick(q, false, undefined, r), replays: 0, thinkMs: 1800 + r() * 1500 };
    }
    return { pick: pick(q, r() < 0.93, undefined, r), replays: 0, thinkMs: 1500 + r() * 1200 };
  },
};

const descendingWeak: Persona = {
  id: 'descending_weak',
  who: 'A learner working on intervals.',
  lessons: ['found_higher_lower', 'int_melodic_4ths_5ths_asc', 'int_melodic_4ths_5ths_desc', 'int_melodic_3rds_asc', 'int_melodic_3rds_desc', 'found_higher_lower', 'int_melodic_4ths_5ths_desc'],
  truth: [
    'Hears interval sizes well going up (about 9 in 10) but poorly going down (about 5 in 10), for 3rds, 4ths and 5ths alike.',
    'The same asymmetry shows in Higher or Lower: notes going down are missed more often than notes going up.',
    'It is a direction problem, not a problem with any one interval.',
  ],
  answer(q, _ctx, r) {
    const down = q.direction === 'descending' || (q.levelId === 'found_higher_lower' && q.correct === 'lower');
    const p = down ? (q.levelId === 'found_higher_lower' ? 0.7 : 0.5) : 0.92;
    return { pick: pick(q, r() < p, undefined, r), replays: down && r() < 0.3 ? 1 : 0, thinkMs: (down ? 3000 : 1800) + r() * 1500 };
  },
};

const highRegisterWeak: Persona = {
  id: 'high_register_weak',
  who: 'A learner, perhaps a low-voiced singer or bass player.',
  lessons: ['int_harmonic_5ths_octaves', 'int_melodic_4ths_5ths_asc', 'level_1', 'level_4', 'scale_degree_major_1', 'int_melodic_4ths_5ths_asc', 'scale_degree_major_1'],
  truth: [
    'Accurate when the notes are low to middle (top note below about A4, MIDI 69), but near guessing when the top note is higher, in every kind of question: intervals, chord quality, scale degrees.',
    'So results swing with the key and register of each question, not with the interval or degree asked.',
  ],
  answer(q, _ctx, r) {
    const p = pitches(q);
    const top = p.length ? Math.max(...p) : 60;
    const high = top > 69;
    return { pick: pick(q, r() < (high ? 0.5 : 0.93), undefined, r), replays: high && r() < 0.3 ? 1 : 0, thinkMs: (high ? 2800 : 1800) + r() * 1500 };
  },
};

const timbreSensitive: Persona = {
  id: 'timbre_sensitive',
  who: 'A pianist.',
  lessons: ['int_harmonic_5ths_octaves', 'int_harmonic_4ths_5ths', 'int_melodic_4ths_5ths_asc', 'level_1', 'scale_degree_major_1', 'int_harmonic_4ths_5ths', 'level_4'],
  truth: [
    'Hears well on piano (about 9 in 10) but is near guessing when the app switches to another instrument (sine, violin, guitar and the like).',
    'The weakness follows the instrument, not the lesson, interval or step; their ear is tied to the piano\'s sound.',
  ],
  answer(q, _ctx, r) {
    const piano = q.instrument === 'piano';
    return { pick: pick(q, r() < (piano ? 0.93 : 0.55), undefined, r), replays: !piano && r() < 0.3 ? 1 : 0, thinkMs: (piano ? 1600 : 2800) + r() * 1500 };
  },
};

const tiresLate: Persona = {
  id: 'tires_late',
  who: 'A learner who did a long session.',
  lessons: ['found_higher_lower', 'found_same_diff', 'int_harmonic_5ths_octaves', 'ton_stable_unstable', 'int_harmonic_4ths_5ths', 'scale_degree_major_1', 'level_1', 'found_consonance'],
  truth: [
    'Accurate early in the session (about 9 in 10 for the first 30 or so questions) and steadily worse after that, down to about 6 in 10, on easy and hard lessons alike, with slower answers.',
    'It is fatigue, not the later lessons being harder: even the easy lesson at the end (Smooth or Rough) suffers. They should practise in shorter sessions.',
  ],
  answer(q, ctx, r) {
    const n = Object.values(ctx.seen).reduce((a, b) => a + b, 0);
    const p = n < 30 ? 0.93 : Math.max(0.58, 0.93 - (n - 30) * 0.012);
    return { pick: pick(q, r() < p, undefined, r), replays: 0, thinkMs: 1500 + Math.max(0, n - 30) * 60 + r() * 1200 };
  },
};

export const PERSONAS: Persona[] = [targeted, firstDayGuesser, fastClicker, trainedMusician, improver, heightJudge, descendingWeak, highRegisterWeak, timbreSensitive, tiresLate];
