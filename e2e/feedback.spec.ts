import { test, expect, openApp, sounds } from './fixtures';
import type { Page } from '@playwright/test';
import { voiceLead } from '../src/lib/voiceLeading';

// After a wrong answer the learner hears the difference: the right interval beside theirs,
// or an unstable note resolving over the home chord (src/lib/feedbackSounds.ts).

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible({ timeout: 20_000 });
  if (await next.isVisible()) await next.click();
  await go.click();
}

const started = async (page: Page) => {
  const s = await sounds(page);
  return s.synth + s.sample;
};

// Stable or Unstable starts on short tunes (src/lib/stabilityRamp.ts): finished or not?
test('Stable or Unstable starts with a tune, and a miss resolves the note', async ({ page }) => {
  const degrees: string[] = [];
  page.on('console', (m) => {
    const d = /Playing scale degree (\d)/.exec(m.text());
    if (d) degrees.push(d[1]);
  });
  await openApp(page, '/?start=ton_stable_unstable');
  await pastIntro(page);

  const finished = page.getByRole('button', { name: 'Finished', exact: true });
  await expect(finished).toBeEnabled({ timeout: 20_000 });
  await expect(page.getByText('Does the tune sound finished?')).toBeVisible();
  await expect(page.getByTestId('lesson-step')).toHaveText('Step 1 of 3');
  await expect.poll(() => degrees.length).toBeGreaterThan(0);
  expect(['1', '2', '7']).toContain(degrees[degrees.length - 1]);

  // Replay sounds the chord and the three-note tune.
  await page.waitForTimeout(3500);
  const before = await started(page);
  await page.getByLabel('Replay').dispatchEvent('click');
  await expect.poll(() => started(page)).toBeGreaterThanOrEqual(before + 7);

  // Answer wrong on purpose.
  const degree = degrees[degrees.length - 1];
  await page.getByRole('button', { name: degree === '1' ? 'Not finished' : 'Finished', exact: true }).click();
  await page.keyboard.press('Enter');
  // A single note is named by number ("That was 2"), not as a chord ("That was ii").
  await expect(page.getByText(new RegExp(`^That was ${degree}[.,]`))).toBeVisible();
  // A stable note comes after the note that leans onto it (7 onto 1); an unstable one resolves.
  const hear = page.getByRole('button', { name: degree === '1' ? /hear .+ lean onto / : /hear it resolve/ });
  await expect(hear).toBeVisible();

  // It plays by itself once, and again on the button.
  const afterAnswer = await started(page);
  await expect.poll(() => started(page), { timeout: 5_000 }).toBeGreaterThan(afterAnswer + 4);
  await page.waitForTimeout(3000);
  const beforeButton = await started(page);
  await hear.click();
  await expect.poll(() => started(page)).toBeGreaterThan(beforeButton + 4);
});

/** Answers the current Stable or Unstable question, right or wrong, at whatever step it's on. */
async function answerStability(page: Page, degrees: string[], asked: number, right: boolean) {
  await expect.poll(() => degrees.length, { timeout: 20_000 }).toBeGreaterThan(asked);
  const buttons = page.getByRole('button', { name: /^(Finished|Not finished|Stable|Unstable)$/ });
  await expect(buttons.first()).toBeEnabled({ timeout: 20_000 });
  const overChord = await page.getByRole('button', { name: 'Stable', exact: true }).count() > 0;
  const stable = degrees[degrees.length - 1] === '1';
  const pick = stable === right ? (overChord ? 'Stable' : 'Finished') : (overChord ? 'Unstable' : 'Not finished');
  await page.getByRole('button', { name: pick, exact: true }).click();
  await page.keyboard.press('Enter'); // submit
  if (!right) {
    // The last answer of the lesson goes straight to the results.
    const explained = page.getByText(/That was/);
    await expect(explained.or(page.getByText('session complete'))).toBeVisible();
    if (await explained.isVisible()) await page.keyboard.press('Enter'); // on to the next question
  }
  return degrees.length;
}

test('three right moves up a step, two wrong moves back, and the last step asks stable or unstable', async ({ page }) => {
  test.setTimeout(120_000);
  const degrees: string[] = [];
  page.on('console', (m) => {
    const d = /Playing scale degree (\d)/.exec(m.text());
    if (d) degrees.push(d[1]);
  });
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=ton_stable_unstable');
  await pastIntro(page);

  let asked = 0;
  for (let i = 0; i < 3; i++) asked = await answerStability(page, degrees, asked, true);
  await expect(page.getByTestId('lesson-step')).toHaveText('Three in a row. Now just the note, after the chord.', { timeout: 20_000 });
  await expect(page.getByText('Does the note sound finished?')).toBeVisible();
  for (let i = 0; i < 3; i++) asked = await answerStability(page, degrees, asked, true);
  await expect(page.getByTestId('lesson-step')).toHaveText('Three in a row. Now the note over the home chord.', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Unstable', exact: true })).toBeVisible();
  for (let i = 0; i < 2; i++) asked = await answerStability(page, degrees, asked, false);
  await expect(page.getByTestId('lesson-step')).toHaveText('Back to the note after the chord for a moment.', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Not finished', exact: true })).toBeVisible();

  const steps = await page.evaluate(() => (window as unknown as { __fifthsEvents: { event: string; from: number; to: number }[] }).__fifthsEvents
    .filter((e) => e.event === 'lesson_step').map((e) => [e.from, e.to]));
  expect(steps).toEqual([[1, 2], [2, 3], [3, 2]]);
});

test('Stable or Unstable passes only from the last step', async ({ page }) => {
  test.setTimeout(150_000);
  const degrees: string[] = [];
  page.on('console', (m) => {
    const d = /Playing scale degree (\d)/.exec(m.text());
    if (d) degrees.push(d[1]);
  });
  await openApp(page, '/?start=ton_stable_unstable');
  await pastIntro(page);

  // 9 of 12 right (75%), never three in a row after the first: up to step 2, never step 3.
  const plan = [true, true, true, true, true, false, true, true, false, true, true, false];
  let asked = 0;
  for (const right of plan) asked = await answerStability(page, degrees, asked, right);

  await expect(page.getByText('reach step 3', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/To pass, reach step 3/)).toBeVisible();
  await expect(page.getByRole('button', { name: /next lesson/ })).toHaveCount(0);
});

type ShownQuestion = { id: string; item: string; played: string[]; step: number | null; keyRoot: string } | null;
const shown = (page: Page) => page.evaluate(() => (window as unknown as { __fifthsQuestion: ShownQuestion }).__fifthsQuestion);

// All Seven Notes adds notes step by step, every note over the home chord (src/lib/stabilityRamp.ts).
test('All Seven Notes starts with 1, 3 and 5 against 4 and 7, then adds 2', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=ton_stable_unstable_all');
  await pastIntro(page);

  await expect(page.getByTestId('lesson-step')).toHaveText('Step 1 of 3: 1, 3 and 5 against 4 and 7', { timeout: 20_000 });
  await expect(page.getByText('Does the note rest or lean?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finished', exact: true })).toHaveCount(0);

  let last = '';
  for (let i = 0; i < 3; i++) {
    await expect.poll(async () => (await shown(page))?.id ?? last, { timeout: 20_000 }).not.toBe(last);
    const q = (await shown(page))!;
    last = q.id;
    expect(['1', '3', '4', '5', '7']).toContain(q.item);
    expect(q.step).toBe(1);
    const stable = page.getByRole('button', { name: 'Stable', exact: true });
    await expect(stable).toBeEnabled({ timeout: 20_000 });
    await page.getByRole('button', { name: ['1', '3', '5'].includes(q.item) ? 'Stable' : 'Unstable', exact: true }).click();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('lesson-step')).toHaveText('Three in a row. Now every note but 6.', { timeout: 20_000 });
  await expect.poll(async () => (await shown(page))?.step, { timeout: 20_000 }).toBe(2);
  expect(['1', '2', '3', '4', '5', '7']).toContain((await shown(page))!.item);
  const steps = await page.evaluate(() => (window as unknown as { __fifthsEvents: { event: string; level_id: string; from: number; to: number }[] }).__fifthsEvents
    .filter((e) => e.event === 'lesson_step').map((e) => [e.level_id, e.from, e.to]));
  expect(steps).toEqual([['ton_stable_unstable_all', 1, 2]]);
});

test('All Seven Notes plays home an octave clear of the chord, and a miss plays 7 leaning onto it', async ({ page }) => {
  // Math.random pinned: the key is C and the first note asked is 1.
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page, '/?start=ton_stable_unstable_all');
  await pastIntro(page);

  const unstable = page.getByRole('button', { name: 'Unstable', exact: true });
  await expect(unstable).toBeEnabled({ timeout: 20_000 });
  const q = (await shown(page))!;
  expect([q.keyRoot, q.item]).toEqual(['C', '1']);
  expect(q.played).toEqual(['C5']); // over C3+E3+G3+C4: it used to be C4, the chord's own top note

  await unstable.click();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/That was .+, a note of the home chord, so it rests\./)).toBeVisible();
  const hear = page.getByRole('button', { name: /hear .+ lean onto / });
  await expect(hear).toBeVisible();
  const afterAnswer = await started(page);
  await expect.poll(() => started(page), { timeout: 5_000 }).toBeGreaterThan(afterAnswer + 5); // chord, 7, then 1
});

// Is It the Tonic? sets the key before every note with chords that stop on V.
test('Is It the Tonic? plays chords that stop on V before the note, and a miss walks it home', async ({ page }) => {
  // Math.random pinned high: the key is B and the answer is "Not Tonic" (7).
  await page.addInitScript(() => { Math.random = () => 0.99; });
  await openApp(page, '/?start=ton_is_tonic');
  await pastIntro(page);

  const tonic = page.getByRole('button', { name: /^tonic$/i });
  await expect(tonic).toBeEnabled({ timeout: 20_000 });
  await expect(page.getByText('Is the last note home?')).toBeVisible();
  const q = (await shown(page))!;
  expect(q.keyRoot).toBe('B');
  expect(q.item).toBe('7');
  // I, IV, ii and V, voice-led with the root in the bass (they used to leap from B4 down to
  // E4), then the note: A#4, a semitone under home.
  expect(q.played).toEqual([
    'B2', 'B3', 'D#4', 'F#4', 'E3', 'B3', 'E4', 'G#4', 'C#3', 'C#4', 'E4', 'G#4', 'F#3', 'C#4', 'F#4', 'A#4', 'A#4',
  ]);

  await tonic.click();
  await page.keyboard.press('Enter');
  await expect(page.getByText('That was', { exact: false })).toContainText('not home');
  const hear = page.getByRole('button', { name: /hear the way home/ });
  await expect(hear).toBeVisible();
  const afterAnswer = await started(page);
  await expect.poll(() => started(page), { timeout: 5_000 }).toBeGreaterThan(afterAnswer + 4); // A#4, B4 and the home chord
});

test('Is It the Tonic? asks home itself, and a miss plays V landing on it', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page, '/?start=ton_is_tonic');
  await pastIntro(page);

  const notTonic = page.getByRole('button', { name: /^not tonic$/i });
  await expect(notTonic).toBeEnabled({ timeout: 20_000 });
  expect((await shown(page))!.item).toBe('1');
  await notTonic.click();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/That was .+, home: the chords were waiting for it\./)).toBeVisible();
  await expect(page.getByRole('button', { name: /hear it land/ })).toBeVisible();
});

test('the drone stays silent in Is It the Tonic?, where it would play the answer', async ({ page }) => {
  test.setTimeout(60_000);
  let droneOn = 0;
  page.on('console', (m) => { if (m.text().includes('Drone ON')) droneOn++; });
  await page.addInitScript(() => {
    if (localStorage.getItem('fifths.v1')) return;
    localStorage.setItem('fifths.v1', JSON.stringify({ hasOnboarded: true, hasEverPracticed: true, completedLevels: [], settings: { drone: true } }));
  });
  // The setting works: All Seven Notes holds the drone.
  await openApp(page, '/?start=ton_stable_unstable_all');
  await pastIntro(page);
  await expect(page.getByRole('button', { name: 'Stable', exact: true })).toBeEnabled({ timeout: 20_000 });
  await expect.poll(() => droneOn).toBeGreaterThan(0);

  droneOn = 0;
  await page.goto('/?start=ton_is_tonic');
  await pastIntro(page);
  await expect(page.getByRole('button', { name: /^tonic$/i })).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(droneOn).toBe(0);
  await page.getByLabel('Practice settings').click();
  await expect(page.getByText('off in this lesson: it would play the answer')).toBeVisible();
});

// Harmonic 4ths and 5ths start with the notes one at a time, then together (src/lib/stabilityRamp.ts).
test('harmonic 4ths and 5ths play one note, the other, then both, until three are right', async ({ page }) => {
  test.setTimeout(90_000);
  const asked: string[] = [];
  page.on('console', (m) => {
    const d = /Playing (perfect_4th|perfect_5th|octave) \(ascending, harmonic\)/.exec(m.text());
    if (d) asked.push(d[1]);
  });
  await openApp(page, '/?start=int_harmonic_4ths_5ths', ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance', 'int_harmonic_5ths_octaves']);
  await pastIntro(page);
  const name = { perfect_4th: /^Perfect 4th/, perfect_5th: /^Perfect 5th/, octave: /^Octave/ } as const;

  await expect(page.getByTestId('lesson-step')).toHaveText('Step 1 of 2: one note, then the other, then both', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: /^Octave/ })).toBeEnabled({ timeout: 20_000 });
  // Replay plays four notes: low, high, then both.
  await page.waitForTimeout(2500);
  const before = await started(page);
  await page.getByLabel('Replay').dispatchEvent('click');
  await expect.poll(() => started(page)).toBeGreaterThanOrEqual(before + 4);

  // Replay logs the question again, so wait for each new question by count.
  for (let i = 1; i <= 3; i++) {
    const seen = asked.length;
    const answer = page.getByRole('button', { name: name[asked[seen - 1] as keyof typeof name] });
    await expect(answer).toBeEnabled({ timeout: 20_000 });
    await answer.click();
    await page.keyboard.press('Enter');
    await expect.poll(() => asked.length, { timeout: 20_000 }).toBeGreaterThan(seen);
    if (i < 3) await expect(page.getByTestId('lesson-step')).toHaveText(/Step 1 of 2/);
  }
  await expect(page.getByTestId('lesson-step')).toHaveText('Three in a row. Now both notes together.', { timeout: 20_000 });
});

test('a wrong interval offers the right one and yours, side by side', async ({ page }) => {
  // Every question asks a perfect 5th (Math.random is pinned); answer "Octave".
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page, '/?start=int_harmonic_5ths_octaves', ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance']);
  await pastIntro(page);

  const octave = page.getByRole('button', { name: /^Octave/ });
  await expect(octave).toBeEnabled({ timeout: 20_000 });
  await octave.click();
  await page.keyboard.press('Enter');

  const right = page.getByRole('button', { name: /hear Perfect 5th/ });
  const yours = page.getByRole('button', { name: /hear Octave/ });
  await expect(right).toBeVisible();
  await expect(yours).toBeVisible();

  await page.waitForTimeout(4000); // let the automatic comparison finish
  const before = await started(page);
  await yours.click();
  await expect.poll(() => started(page)).toBeGreaterThan(before);

  // "next" moves on as usual.
  await page.keyboard.press('Enter');
  await expect(right).toBeHidden();
});

// Every other free ear lesson used to play nothing after a miss ("Nothing was played after the
// wrong answer" in learners' traces, Dec 2026). Now each plays the right one, then the one
// picked, from the same note or in the same key. These answer the first question wrong and
// check the notes the trace says played after the answer.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const note = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
const hz = (midi: number) => `${Math.round(440 * 2 ** ((midi - 69) / 12))}Hz`;
const c4 = (root: string) => 60 + NAMES.indexOf(root);
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
type Asked = { item: string; correct: string; root: string; keyRoot: string; acousticSemis: number | null; options: string[] };
type Heard = { phase: string; notes: string[]; instrument: string };

const homeThenNote = (scale: number[]) => (q: Asked, wrong: string) => {
  const t = c4(q.keyRoot);
  const chord = [0, scale[2], 7, 12].map((s) => note(t - 12 + s));
  return [chord, [note(t + scale[Number(q.correct) - 1])], chord, [note(t + scale[Number(wrong) - 1])]];
};

const FEEDBACK_CASES: { id: string; heard: (q: Asked, wrong: string) => string[][] | ((h: string[][]) => void) }[] = [
  { id: 'scale_degree_major_1', heard: homeThenNote(MAJOR) },
  { id: 'scale_degree_minor', heard: homeThenNote(MINOR) },
  {
    id: 'level_4', // Tonic Triads: the right chord, then the one picked, on the question's root
    heard: (q, wrong) => [q.correct, wrong].map((k) => (k === 'major' ? [0, 4, 7] : [0, 3, 7]).map((s) => note(c4(q.root) + s))),
  },
  {
    id: 'ton_cadence_basic', // how each cadence ends: V–I, then IV–I
    heard: (q, wrong) => {
      // The cadence's last two chords, voice-led as the whole cadence is (I IV V I, I V IV I).
      const triad = (deg: number) => [0, 4, 7].map((s) => (NAMES.indexOf(q.keyRoot) + deg + s) % 12);
      const ending = (k: string) => voiceLead((k === 'authentic' ? [0, 5, 7, 0] : [0, 7, 5, 0]).map(triad))
        .slice(-2).map((chord) => chord.map(note));
      return [...ending(q.correct), ...ending(wrong)];
    },
  },
  {
    id: 'ton_major_minor_key', // each scale going up over its low home note
    heard: (q, wrong) => [q.correct, wrong].flatMap((k) => [[note(c4(q.root) - 12)], ...[...(k === 'ionian' ? MAJOR : MINOR), 12].map((s) => [note(c4(q.root) + s)])]),
  },
  {
    id: 'found_consonance', // the pair note by note, then together, then the other kind on the same note
    heard: (q, wrong) => {
      const s = q.acousticSemis!;
      const other = ({ 3: 2, 4: 2, 7: 6, 9: 11, 12: 11, 1: 4, 2: 4, 6: 7, 11: 12 } as Record<number, number>)[s];
      expect(wrong === 'rough' ? [1, 2, 6, 11] : [3, 4, 7, 9, 12]).toContain(other);
      const r = c4(q.root);
      return [[note(r)], [note(r + s)], [note(r), note(r + s)], [note(r)], [note(r + other)]];
    },
  },
  {
    id: 'found_higher_lower', // the second note as it went, then the other way
    heard: (q) => {
      const r = c4(q.root);
      const s = q.acousticSemis!;
      return [[hz(r)], [hz(r + s)], [hz(r)], [hz(r - s)]];
    },
  },
  {
    id: 'found_same_diff',
    heard: (q, wrong) => {
      // "Different" as the question played it (the gap narrows through the lesson), or a
      // semitone when the notes were the same.
      const r = c4(q.root);
      const diff = q.acousticSemis || 1;
      return [q.correct, wrong].flatMap((k) => [[hz(r)], [hz(k === 'same' ? r : r + diff)]]);
    },
  },
  {
    id: 'found_beating', // two notes together: in tune, then beating (or the other way round)
    heard: (q) => (h: string[][]) => {
      expect(h.length).toBe(4);
      const steady = (pair: string[][]) => pair[0][0] === pair[1][0];
      expect([steady(h.slice(0, 2)), steady(h.slice(2))]).toEqual(q.correct === 'in_tune' ? [true, false] : [false, true]);
      expect(h[0][0]).toBe(hz(c4(q.root)));
    },
  },
];

for (const c of FEEDBACK_CASES) {
  test(`a miss in ${c.id} plays the right one, then the one picked`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
    await openApp(page, `/?start=${c.id}`);
    await pastIntro(page);
    await expect(page.getByLabel('Replay')).toBeEnabled({ timeout: 30_000 });
    const q = (await shown(page)) as unknown as Asked & { id: string };
    const wrong = q.options.find((o) => o !== q.correct)!;
    await page.keyboard.press(String(q.options.indexOf(wrong) + 1));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('button', { name: /right$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /yours$/ })).toBeVisible();
    const want = c.heard(q, wrong);
    const afterAnswer = await started(page);
    await expect.poll(() => started(page), { timeout: 5_000 }).toBeGreaterThan(afterAnswer + 2);
    // Every plan lasts under about 5 s, starting 0.6 s after the answer.
    await page.waitForTimeout(6500);
    await page.keyboard.press('Enter'); // next: the trace goes when the next question starts

    type Ev = { event: string; level_id: string; text: string; trace: { heard: Heard[]; check: { problems: string[] } } };
    const traceOf = async () => (await page.evaluate(() => (window as unknown as { __fifthsEvents: Ev[] }).__fifthsEvents))
      .find((e) => e.event === 'question_trace' && e.level_id === c.id);
    await expect.poll(async () => !!(await traceOf()), { timeout: 30_000 }).toBe(true);
    const sent = (await traceOf())!;
    const after = sent.trace.heard.filter((h) => h.phase === 'feedback' && h.instrument !== 'chime').map((h) => h.notes);
    if (typeof want === 'function') want(after);
    else expect(after).toEqual(want);
    expect(sent.text).toContain('After answering, heard:');
    expect(sent.text).not.toContain('Nothing was played after the wrong answer');
    expect(sent.trace.check.problems).toEqual([]);
  });
}

// "Next", or a tap on a "hear" button, stops the comparison playing: the notes sounding fade
// and the ones queued never start (AudioEngine.cutPlayback). Until 2026-12-18 they couldn't be
// stopped once handed to the engine, so a tap waited for the sound playing and "next" waited
// up to 2.5 s for the next question.
const INTERVAL_LESSON = ['/?start=int_melodic_4ths_5ths_asc', ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance', 'int_harmonic_5ths_octaves', 'int_harmonic_4ths_5ths']] as const;

/**
 * Misses the first question, then runs `act` in the page the moment the right interval's first
 * note starts (its second follows 0.5 s later; from the test's side a click can take longer).
 * Returns the question, how many sounds had started just before `act`, and when (page clock).
 */
async function missThenAtFirstNote(page: Page, act: 'tap yours' | 'next'): Promise<{ q: Asked & { id: string }; before: number; at: number }> {
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, INTERVAL_LESSON[0], [...INTERVAL_LESSON[1]]);
  await pastIntro(page);
  await expect(page.getByLabel('Replay')).toBeEnabled({ timeout: 30_000 });
  const q = (await shown(page)) as unknown as Asked & { id: string };
  const wrong = q.options.find((o) => o !== q.correct)!;
  await page.keyboard.press(String(q.options.indexOf(wrong) + 1));
  // Answer from inside the page, then watch for the first sound due 0.5 s or more after it:
  // the comparison (the wrong-answer sound comes first). A synth note is handed over about
  // 0.1 s before it sounds, so this acts well before the second note is.
  const { before, at } = await page.evaluate((act) => new Promise<{ before: number; at: number }>((resolve) => {
    const w = window as unknown as { __sounds: { synth: number; sample: number }; __soundTimes: number[] };
    const from = w.__soundTimes.length;
    const answeredAt = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const id = window.setInterval(() => {
      if (!w.__soundTimes.slice(from).some((t) => t >= answeredAt + 500)) return;
      window.clearInterval(id);
      const now = w.__sounds.synth + w.__sounds.sample;
      if (act === 'next') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      else [...document.querySelectorAll('button')].find((b) => /yours$/.test((b.getAttribute('aria-label') ?? b.textContent ?? '').trim()))!.click();
      resolve({ before: now, at: performance.now() });
    }, 2);
  }), act);
  return { q, before, at };
}

test('a sound tapped during the comparison plays at once, and the rest of the one playing never does', async ({ page }) => {
  test.setTimeout(60_000);
  const { before } = await missThenAtFirstNote(page, 'tap yours');
  await page.waitForTimeout(2000);
  const after = await sounds(page);
  // Yours, both notes, straight away (the cut itself is tested in audio.spec.ts).
  expect(after.synth + after.sample - before).toBe(2);
  expect(after.sample).toBeGreaterThan(0);
});

test('"next" after a miss starts the next question straight away, and the trace keeps only what was heard', async ({ page }) => {
  test.setTimeout(60_000);
  const { q, at } = await missThenAtFirstNote(page, 'next');
  await expect.poll(async () => ((await shown(page)) as unknown as { id: string } | null)?.id ?? q.id, { intervals: [20], timeout: 5_000 }).not.toBe(q.id);
  const waited = (await page.evaluate(() => performance.now())) - at;
  expect(waited).toBeLessThan(1200); // it waited 2–3 s for the right interval to finish

  type Ev = { event: string; trace: { heard: (Heard & { t: number; dur: number })[] } };
  const traceOf = async () => (await page.evaluate(() => (window as unknown as { __fifthsEvents: Ev[] }).__fifthsEvents))
    .find((e) => e.event === 'question_trace');
  await expect.poll(async () => !!(await traceOf()), { timeout: 30_000 }).toBe(true);
  const heard = (await traceOf())!.trace.heard.filter((h) => h.phase === 'feedback' && h.instrument !== 'chime');
  // At most the right interval's first note, cut short (or not at all, if the cut came before
  // it sounded); never its second.
  expect(heard.length).toBeLessThanOrEqual(1);
  for (const h of heard) expect(h.dur).toBeLessThan(0.6);
});

// The last question used to end the lesson the moment it was answered: a last miss showed and
// played nothing, and the Enter meant as "next" landed on the results screen (Dec 2026).
test('a missed last question shows and plays its feedback, and "next" then opens the results', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page, '/?start=int_harmonic_5ths_octaves', ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance']);
  await pastIntro(page);

  const counter = page.getByText(/^\d+\/\d+$/);
  await expect(counter).toBeVisible({ timeout: 20_000 });
  const total = Number((await counter.textContent())!.split('/')[1]);
  const idNow = async () => ((await shown(page)) as unknown as { id: string } | null)?.id ?? null;
  let lastId: string | null = null;
  const nextQuestion = async () => {
    await expect.poll(idNow, { timeout: 30_000 }).not.toBe(lastId);
    await expect(page.getByLabel('Replay')).toBeEnabled({ timeout: 30_000 });
    lastId = await idNow();
    return (await shown(page)) as unknown as Asked;
  };
  for (let n = 1; n < total; n++) {
    const q = await nextQuestion();
    await page.keyboard.press(String(q.options.indexOf(q.correct) + 1));
    await page.keyboard.press('Enter');
    await expect(counter).toHaveText(`${n}/${total}`);
  }

  const q = await nextQuestion();
  const before = await started(page);
  await page.keyboard.press(String(q.options.indexOf(q.options.find((o) => o !== q.correct)!) + 1));
  await page.keyboard.press('Enter');
  await expect(counter).toHaveText(`${total}/${total}`);
  await expect(page.getByRole('button', { name: /hear Perfect 5th/ })).toBeVisible();
  await expect.poll(() => started(page)).toBeGreaterThan(before + 1); // the buzz, then the comparison
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/practice/);

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/results/);
});
