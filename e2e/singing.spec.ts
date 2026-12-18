import { test, expect, fakeMic, fakeSinger, openApp, sounds } from './fixtures';

const BASICS = ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance'];

async function pastIntro(page: import('@playwright/test').Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible();
  while (await next.isVisible()) await next.click();
  await go.click();
}

const saved = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('fifths.v1') ?? '{}').settings ?? {});

/** A returning learner with these lessons done, and saved settings. */
async function seed(page: import('@playwright/test').Page, completedLevels: string[], settings: object = {}) {
  await page.addInitScript(({ completedLevels, settings }) => {
    if (localStorage.getItem('fifths.v1')) return;
    localStorage.setItem('fifths.v1', JSON.stringify({ hasOnboarded: true, hasEverPracticed: true, completedLevels, settings }));
  }, { completedLevels, settings });
}

test('before the first singing lesson, a steady hum sets the voice range', async ({ page, browserName }) => {
  // Headless WebKit won't take a made-up stream as microphone input. The hum logic is the
  // same in every browser and has unit tests (src/lib/voiceCheck.test.ts); check Safari on
  // a real iPhone.
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeMic(page, 110); // A2: a low hum
  await seed(page, BASICS);
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByRole('heading', { name: 'Hum any comfortable note.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Got it.' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/a lower voice/)).toBeVisible();
  await page.getByRole('button', { name: 'start the lesson' }).click();

  // Match the Pitch starts on the note they hummed.
  await expect(page.getByText('sing A', { exact: true })).toBeVisible();
  const settings = await saved(page);
  expect(settings.voiceRange).toBe('lower');
  expect(settings.voiceNote).toBe('A2');
  expect(settings.voiceCheckedAt).toBeGreaterThan(0);
});

test('a skipped voice check is not asked again, and Settings can bring it back', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, BASICS);
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText(/microphone|mic/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'skip for now' }).click();
  await expect(page.getByText(/^sing [A-G]/)).toBeVisible();
  expect((await saved(page)).voiceCheckedAt).toBeGreaterThan(0);

  await page.goto('/settings');
  await page.getByRole('button', { name: /fine tune/ }).click();
  await page.getByRole('button', { name: 'check again' }).click();
  await expect(page.getByRole('button', { name: 'before next singing lesson' })).toBeDisabled();
  expect((await saved(page)).voiceCheckedAt).toBeUndefined();
});

test('Find Home plays chords that stop short of home, and never names the note', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, [...BASICS, 'voice_match_pitch'], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_resting_tone');
  await pastIntro(page);

  await expect(page.getByText('sing home', { exact: true })).toBeVisible();
  await expect(page.getByText(/^sing [A-G]/)).toHaveCount(0);
  // Four chords of three notes, from samples or the synth. It used to play just the answer.
  const total = async () => { const s = await sounds(page); return s.synth + s.sample; };
  await expect.poll(total, { timeout: 10_000 }).toBeGreaterThanOrEqual(12);
});

type Sent = { event: string; [k: string]: unknown };
const sent = (page: import('@playwright/test').Page, name: string) =>
  page.evaluate((n) => ((window as unknown as { __fifthsEvents: Sent[] }).__fifthsEvents ?? []).filter((e) => e.event === n), name);

test('each Match the Pitch question reports what the microphone heard', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 220); // a steady A
  await seed(page, BASICS, { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  const prompt = page.getByText(/^sing [A-G]/);
  await expect(prompt).toBeVisible();
  const target = (await prompt.innerText()).replace(/^sing /, '').trim();
  // The mic is muted while the app plays the note and lets it ring out, then hears the tone.
  await page.waitForTimeout(5000);
  if (target !== 'A') await page.getByRole('button', { name: 'skip question' }).click();

  await expect.poll(async () => (await sent(page, 'sing_attempt')).length).toBeGreaterThan(0);
  const [attempt] = await sent(page, 'sing_attempt');
  expect(attempt).toMatchObject({ kind: 'prompt', level_id: 'voice_match_pitch', target_pitch_class: target, mic_problem: null });
  expect(attempt.outcome).toBe(target === 'A' ? 'matched' : 'skipped');
  expect(attempt.ms_to_mic).not.toBeNull();
  expect(attempt.muted_ms as number).toBeGreaterThan(1000);
  expect(attempt.first_sound_ms as number).toBeGreaterThan(1000);
  expect(attempt.voice_ms as number).toBeGreaterThan(500);
  expect(attempt.pitch_ms as number).toBeGreaterThan(500);
  if (target === 'A') expect(attempt.best_hold_ms as number).toBeGreaterThanOrEqual(900);
  else expect(attempt.in_tune_ms).toBe(0);
});

test('leaving a singing question with the mic blocked reports why', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 'denied');
  await seed(page, BASICS, { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('microphone blocked')).toBeVisible();
  await page.getByRole('button', { name: 'Exit session' }).click();
  await expect.poll(async () => (await sent(page, 'sing_attempt')).length).toBe(1);
  const [attempt] = await sent(page, 'sing_attempt');
  expect(attempt).toMatchObject({ outcome: 'left', mic_problem: 'denied', voice_ms: 0, ms_to_mic: null });
});

// In a browser, a refused mic stays refused until the page reloads (Safari, Firefox) or for
// good (Chrome's block), so "try again" on the same page never asks. People tapped it up to
// 13 times. Instead the learner gets the same lesson on a fresh page, which asks again.
test('with the mic refused, "ask again" reopens the same lesson on a fresh page', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, BASICS, { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('The microphone wasn’t allowed.')).toBeVisible();
  await expect(page.getByText(/choose Allow when your browser asks/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'try again' })).toHaveCount(0);
  const reopened = page.waitForRequest((r) => r.isNavigationRequest() && r.url().includes('?start=voice_match_pitch'));
  await page.getByRole('button', { name: 'ask again' }).click();
  await reopened;
  await pastIntro(page);
  await expect(page.getByText(/^sing [A-G]/)).toBeVisible();
});

test('with the mic blocked for the site, the voice check says how to unblock it', async ({ page }) => {
  await fakeMic(page, 'denied');
  await page.addInitScript(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (d: PermissionDescriptor) =>
      d.name === ('microphone' as PermissionName) ? Promise.resolve({ state: 'denied' } as PermissionStatus) : query(d);
  });
  await seed(page, BASICS);
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('Your browser has blocked the microphone for this site.')).toBeVisible();
  await expect(page.getByText(/Microphone.*Then tap below\./)).toBeVisible();
  const reopened = page.waitForRequest((r) => r.isNavigationRequest() && r.url().includes('?start=voice_match_pitch'));
  await page.getByRole('button', { name: 'I’ve allowed it' }).click();
  await reopened;
  await expect(page.getByRole('heading', { name: 'Hum any comfortable note.' }).or(page.getByRole('button', { name: /^next|let's go/i }).first())).toBeVisible();
});

// Coaching (src/lib/singCoach.ts). People who left Match the Pitch were heard fine but sang
// 2–3 semitones off, and the screen only said "way off".
test('Match the Pitch starts on the note from the voice check, or the range\'s own', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'D4' });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);
  await expect(page.getByText('sing D', { exact: true })).toBeVisible();
});

test('a singer who is off hears how far, which way to slide, and the note again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeMic(page, 246.94); // B3: two semitones above the A3 asked for
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('sing A', { exact: true })).toBeVisible();
  await expect(page.getByText('about 2 semitones high — slide down')).toBeVisible({ timeout: 8_000 });
  const before = await sounds(page);
  // After four seconds of singing without finding it, the note plays again.
  await expect(page.getByText(/here’s the note again/)).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => (await sounds(page)).synth + (await sounds(page)).sample).toBeGreaterThan(before.synth + before.sample);

  await page.getByRole('button', { name: 'skip question' }).click();
  await expect(page.getByText('you were about 2 semitones high')).toBeVisible();
  expect((await saved(page)).singLadder).toMatchObject({ step: 0, misses: 1 });
});

test('a close match says how close, and narrows the allowance after three', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 220); // A3, exactly
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3', singLadder: { step: 0, close: 2, misses: 0 } });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('in tune — right on the note')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Closer now — in tune means within 80¢ from here.')).toBeVisible();
  expect((await saved(page)).singLadder).toMatchObject({ step: 1, close: 0 });
  await expect.poll(async () => (await sent(page, 'sing_allowance_changed')).length).toBe(1);
});

test('headphones mode turns itself off when the mic hears the note through a speaker', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  // The fake mic plays the A3 being asked for, as a speaker would feed the held note back.
  await fakeMic(page, 220);
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3', singHeadphones: true });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);

  await expect(page.getByText('sing A', { exact: true })).toBeVisible();
  await expect.poll(async () => (await sent(page, 'sing_headphones')).length, { timeout: 10_000 }).toBe(1);
  expect((await sent(page, 'sing_headphones'))[0]).toMatchObject({ on: false, why: 'speaker' });
  expect((await saved(page)).singHeadphones).toBe(false);
});

test('Find Home never replays its answer, and has no headphones switch', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeMic(page, 300); // singing, but nowhere near any home note
  await seed(page, [...BASICS, 'voice_match_pitch'], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_resting_tone');
  await pastIntro(page);

  await expect(page.getByText('sing home', { exact: true })).toBeVisible();
  await page.waitForTimeout(9000);
  await expect(page.getByText(/here’s the note again/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /headphones/ })).toHaveCount(0);
});

// The microphone needs Safari's "play-and-record" session; Safari can leave it there, and
// that session obeys the silent switch again, so the app puts "playback" back afterwards.
test('the microphone switches Safari to play-and-record only while it listens', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await page.addInitScript(() => {
    const w = window as unknown as { __sessionTypes: string[] };
    w.__sessionTypes = [];
    let type = 'auto';
    Object.defineProperty(navigator, 'audioSession', {
      configurable: true,
      value: { get type() { return type; }, set type(t: string) { type = t; w.__sessionTypes.push(t); } },
    });
  });
  await fakeMic(page, 246.94); // never the A3 asked for
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);
  const current = () => page.evaluate(() => (navigator as unknown as { audioSession: { type: string } }).audioSession.type);
  await expect.poll(current, { timeout: 8_000 }).toBe('play-and-record');
  // The replayed note (4 s of singing off) must not take the session away from the mic.
  await expect(page.getByText(/here’s the note again/)).toBeVisible({ timeout: 12_000 });
  expect(await current()).toBe('play-and-record');
  await page.getByRole('button', { name: 'skip question' }).click();
  await expect.poll(current).toBe('playback');
});

// Sung tunes (sing_sequence) start on the home note in the early lessons. The later "Up the
// Scale" lessons start on home in each key, then climb a note a question. The question builder
// used to read a stale question count, so tunes moved only when the key changed: a tune on the
// 4th straight after a new key's scale, where learners gave up.
test('sung tunes start on home early on, and climb a note a question in the later lessons', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(120_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 1000); // a tone no tune asks for, so nothing matches
  const voice = ['voice_match_pitch', 'voice_resting_tone', 'voice_step_up', 'voice_step_down', 'voice_skip_third'];
  await seed(page, [...BASICS, ...voice], { voiceCheckedAt: 1 });

  const PC: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  type Trace = { lesson: { id: string }; key: { tonic: string }; asked: { correct: string } };
  // The scale degree (1–7) each question's tune starts on, in its key.
  const startDegrees = async (n: number) => {
    const traces = () => sent(page, 'question_trace');
    while ((await traces()).length < n) {
      const skip = page.getByRole('button', { name: 'skip', exact: true });
      await expect(skip).toBeVisible({ timeout: 20_000 });
      const before = (await traces()).length;
      await skip.click();
      await page.getByRole('button', { name: 'next', exact: true }).click();
      // Sent once the next question starts.
      await expect.poll(async () => (await traces()).length, { timeout: 20_000 }).toBeGreaterThan(before);
    }
    return (await traces()).slice(0, n).map((e) => {
      const t = e.trace as Trace;
      const first = t.asked.correct.split(',')[0].replace(/-?\d+$/, '');
      return MAJOR.indexOf((PC[first] - PC[t.key.tonic] + 12) % 12) + 1;
    });
  };

  await openApp(page, '/?start=voice_step_up');
  await pastIntro(page);
  expect(await startDegrees(4)).toEqual([1, 1, 1, 1]); // across a key change, too (3 a key)

  await openApp(page, '/?start=voice_thirds_moving'); // a fresh page: no traces yet
  await pastIntro(page);
  expect(await startDegrees(6)).toEqual([1, 2, 3, 4, 5, 1]); // five a key, then home in the next
});

// The 6 seconds a sung tune gives each note count only while the mic can hear: not while
// the tune plays (the mic is muted for it and its ring-out), nor during a replay. Until
// 2026-12-18 the clock started with the question, so a learner who sang every note right
// but started a moment late failed, and a 15-note scale couldn't be passed at all.
const VOICE_BEFORE_PENTACHORD = [
  'voice_match_pitch', 'voice_resting_tone', 'voice_step_up', 'voice_step_down', 'voice_skip_third',
];

/** Waits for the first sung tune's attempt and trace, and returns them. */
async function firstSungTune(page: import('@playwright/test').Page) {
  await expect.poll(async () => (await sent(page, 'sing_attempt')).length, { timeout: 45_000 }).toBeGreaterThan(0);
  const [attempt] = await sent(page, 'sing_attempt');
  return attempt;
}

test('a sung tune passes when the singer starts a moment after the mic opens', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  // The 9-note tune and its ring-out keep the mic muted for about 5.6 s; this singer comes in
  // at 7 s, as learners who wait for the tune to finish do.
  await fakeSinger(page, 7000);
  await seed(page, [...BASICS, ...VOICE_BEFORE_PENTACHORD], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_pentachord_major');
  await pastIntro(page);
  const attempt = await firstSungTune(page);
  expect(attempt).toMatchObject({ kind: 'sequence', level_id: 'voice_pentachord_major', notes: 9, outcome: 'matched' });
});

test('a whole sung scale can be passed', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeSinger(page, 0); // sings from the start; heard as soon as the mic opens
  await seed(page, [...BASICS, ...VOICE_BEFORE_PENTACHORD], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_scale_major');
  await pastIntro(page);
  const attempt = await firstSungTune(page);
  expect(attempt).toMatchObject({ kind: 'sequence', level_id: 'voice_scale_major', notes: 15, outcome: 'matched' });
});

test('a sung tune with a note missed is traced as sung, not skipped', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  // Comes in after note 1's 6 s of listening are up, then sings the rest.
  await fakeSinger(page, 12_000);
  await seed(page, [...BASICS, ...VOICE_BEFORE_PENTACHORD], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_step_up');
  await pastIntro(page);
  const attempt = await firstSungTune(page);
  expect(attempt).toMatchObject({ kind: 'sequence', outcome: 'missed', hits: 2 });
  await page.getByRole('button', { name: 'next', exact: true }).click();
  await expect.poll(async () => (await sent(page, 'question_trace')).length, { timeout: 20_000 }).toBeGreaterThan(0);
  const [trace] = await sent(page, 'question_trace');
  expect((trace.trace as { answer: { given: string } }).answer.given).toBe('Sang 2 of 3 notes, missed note 1');
});

test('a held note survives the detector losing the voice for a moment', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  // A3 exactly, but silent for 120 ms in every 400: never 900 ms unbroken, as real voices
  // often aren't (breath, consonants, a phone's noise suppression).
  await fakeMic(page, 220, { everyMs: 400, gapMs: 120 });
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);
  await expect(page.getByText(/^in tune/)).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await sent(page, 'sing_attempt')).length).toBeGreaterThan(0);
  const [attempt] = await sent(page, 'sing_attempt');
  expect(attempt).toMatchObject({ outcome: 'matched' });
  expect(attempt.breaks_dropout as number).toBe(0);
});

// Learners who came to sing (most arrive on Match the Pitch from the sing-in-tune post) were
// sent to Higher or Lower by "continue", and to listening lessons after Find Home; few came back.
test('someone who arrives on a singing lesson is offered singing lessons next', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 'denied');
  await openApp(page, '/?start=voice_match_pitch'); // new: nothing finished yet
  await expect.poll(async () => (await saved(page)).singingFirst).toBe(true);
  expect((await sent(page, 'singing_first'))[0]).toMatchObject({ source: 'link' });

  // Back on the path having passed Match the Pitch, but not Higher or Lower.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fifths.v1') ?? '{}');
    localStorage.setItem('fifths.v1', JSON.stringify({ ...s, completedLevels: ['voice_match_pitch'] }));
  });
  await page.goto('/path');
  await page.getByRole('button', { name: /continue/i }).first().click();
  await expect(page.getByText('Find Home').first()).toBeVisible();

  // Skipping singing turns it off again.
  await page.goto('/settings');
  await page.getByRole('button', { name: /fine tune/ }).click();
  await expect(page.getByRole('button', { name: 'first', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  await expect.poll(async () => saved(page)).toMatchObject({ skipSinging: true, singingFirst: false });
});

test('a learner already on the path is not switched to singing by a link', async ({ page }) => {
  await fakeMic(page, 'denied');
  await openApp(page, '/?start=voice_match_pitch', ['found_higher_lower']);
  await pastIntro(page);
  expect((await saved(page)).singingFirst).toBeUndefined();
});

// Sung tunes used to come from the coarse voice range and drop an octave in keys F# to B, so
// a "lower" voice got tunes from F#2 whatever it hummed. Now they sit around the hummed note.
test('sung tunes sit around the note the learner hummed', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(120_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeMic(page, 1000); // nothing matches, so each question is skipped
  await seed(page, [...BASICS, 'voice_match_pitch', 'voice_resting_tone'], { voiceCheckedAt: 1, voiceRange: 'lower', voiceNote: 'G3' });
  await openApp(page, '/?start=voice_step_up');
  await pastIntro(page);
  const traces = () => sent(page, 'question_trace');
  while ((await traces()).length < 4) {
    const skip = page.getByRole('button', { name: 'skip', exact: true });
    await expect(skip).toBeVisible({ timeout: 20_000 });
    const before = (await traces()).length;
    await skip.click();
    await page.getByRole('button', { name: 'next', exact: true }).click();
    await expect.poll(async () => (await traces()).length, { timeout: 20_000 }).toBeGreaterThan(before);
  }
  const PC: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const midi = (n: string) => { const m = /^([A-G]#?)(-?\d+)$/.exec(n)!; return 12 * (Number(m[2]) + 1) + PC[m[1]]; };
  for (const t of await traces()) {
    const notes = (t.trace as { asked: { correct: string } }).asked.correct.split(',');
    // Around G3 (55), where a hum sits near the bottom of a voice: from a few notes under it
    // to an octave over (a tune's middle goes nearest B3, a 3rd above), never in octave 2.
    for (const n of notes) {
      expect(midi(n)).toBeGreaterThanOrEqual(midi('D3'));
      expect(midi(n)).toBeLessThanOrEqual(midi('G4'));
    }
  }
});
