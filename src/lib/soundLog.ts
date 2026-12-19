// What the app actually sent to the speakers, note by note. Every instrument in the audio
// engine reports here as it is triggered (audioEngine's `tapInstrument`), so a question's
// trace (src/lib/questionTrace.ts) says what was played, not what the lesson meant to play:
// a lesson that sounds D major when it means C major shows up as D major.
//
// The app labels what each sound was for (the key primer, the question, a replay, the sound
// after a wrong answer). A primer belongs to the question after it, so primer sounds wait in
// `next` until that question opens.

export type SoundPhase = 'primer' | 'question' | 'replay' | 'feedback' | 'other';

export interface SoundEvent {
  /** Audio-clock seconds when it starts sounding. */
  at: number;
  /** Note names as played, e.g. ['C3', 'E3', 'G3']. Empty for unpitched clicks and hits. */
  notes: string[];
  /** Seconds, or null for a note held until released (the drone, a singer's guide tone). */
  dur: number | null;
  /** Which instrument: 'piano', 'sine', 'drone', 'chime', 'click'… */
  instrument: string;
  phase: SoundPhase;
}

const MAX_EVENTS = 400;

let phase: SoundPhase = 'other';
let current: SoundEvent[] = [];
let next: SoundEvent[] = [];

export function setSoundPhase(p: SoundPhase): void {
  phase = p;
}

export function getSoundPhase(): SoundPhase {
  return phase;
}

export function recordSound(e: Omit<SoundEvent, 'phase'>): void {
  const bucket = phase === 'primer' ? next : current;
  if (bucket.length >= MAX_EVENTS) return;
  bucket.push({ ...e, phase });
}

/**
 * The engine cut its sound at audio-clock `at` (AudioEngine.cutPlayback, when the learner
 * moves on): notes that hadn't started never sounded, and ones still sounding stopped there.
 * `carriesOn`: instruments the cut leaves alone (the drone, the rhythm drums).
 */
export function recordCut(at: number, carriesOn: (instrument: string) => boolean): void {
  current = current
    .filter((e) => carriesOn(e.instrument) || e.at < at)
    .map((e) => (!carriesOn(e.instrument) && (e.dur === null || e.at + e.dur > at) ? { ...e, dur: Math.max(0, at - e.at) } : e));
}

/** A new question starts: it takes the primer played just before it. */
export function openQuestionSounds(): void {
  current = next;
  next = [];
}

/** Everything heard since the question opened, for its trace. Clears it. */
export function takeQuestionSounds(): SoundEvent[] {
  const out = current;
  current = [];
  return out;
}

/** A lesson starts: forget anything from before. */
export function resetSounds(): void {
  phase = 'other';
  current = [];
  next = [];
}
