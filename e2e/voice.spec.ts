import { test, expect, ACCOUNTS_APP, fakeMic, fakeVoice, openApp, singer } from './fixtures';

type Page = import('@playwright/test').Page;

// The voice studio (src/routes/Voice.tsx, src/voice/). A test sings through `fakeVoice`, a
// stand-in microphone whose pitch the test sets as a MIDI note number. Headless WebKit
// refuses a made-up mic stream, so tests that need to be heard run in Chromium only; the
// measuring itself is unit-tested in src/voice/*.test.ts.

/** A learner whose range has been measured: A2–E4, humming on E3. */
const PROFILE = {
  v: 1,
  range: { low: 45, high: 64, home: 52, at: 1 },
  firstRange: { low: 45, high: 64 },
  days: [],
  lane: 0,
  close: 0,
  misses: 0,
  tuneUps: [],
  song: { id: 'ode_to_joy', phrase: 0 },
  songs: {},
};

async function seedVoice(page: Page, profile: object = PROFILE) {
  await page.addInitScript((p) => {
    if (!localStorage.getItem('fifths.voice.v1')) localStorage.setItem('fifths.voice.v1', JSON.stringify(p));
  }, profile);
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fifths.voice.v1') ?? 'null'));
const session = (page: Page) => page.locator('[data-voice-session]');
const phase = (page: Page, name: string) => expect(session(page)).toHaveAttribute('data-phase', name, { timeout: 30_000 });
/** The note the round in play asks for. */
const target = async (page: Page) => Number(await session(page).getAttribute('data-notes'));
const title = (page: Page) => page.getByRole('heading', { level: 1 });

test('learners don’t see the voice studio until it’s released', async ({ page }) => {
  // The accounts server shows the app as learners get it (previews off).
  await openApp(page, `${ACCOUNTS_APP}/voice`);
  await expect(page).toHaveURL(/\/path$/);
  await expect(page.getByRole('button', { name: /^path$/i }).first()).toBeVisible();
  await expect(page.locator('[data-voice-entry]')).toHaveCount(0);
});

test('the studio opens from its card on the path, not from a tab, and starts by finding the voice', async ({ page }) => {
  await fakeMic(page, 'denied');
  await openApp(page, '/path');
  // It is a room off the path: no tab of its own.
  await expect(page.getByRole('button', { name: /^sing$/i })).toHaveCount(0);
  const entry = page.locator('[data-voice-entry]:visible');
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute('data-voice-entry', 'new');
  await expect(entry).toContainText('Sing in tune');
  await entry.click();
  await expect(page).toHaveURL(/\/voice$/);
  await expect(page.getByRole('heading', { name: 'Your voice', exact: true })).toBeVisible();
  // No range yet: nothing to practise until it's measured.
  await expect(page.locator('[data-voice-card="tuneup"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'find my voice' }).click();
  await expect(page.getByRole('heading', { name: 'Hum any comfortable note.' })).toBeVisible();
  // The mic was refused: the range finder says so instead of waiting for ever.
  await expect(page.getByText(/microphone/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'find my voice' })).toBeVisible();

  // And back to the path, where the card is.
  await page.getByRole('button', { name: 'your path' }).click();
  await expect(page).toHaveURL(/\/path$/);
  await expect(page.locator('[data-voice-entry]:visible')).toHaveCount(1);
});

test('the card on the path says what the studio has today, and only beside ear training', async ({ page }) => {
  await seedVoice(page);
  await openApp(page, '/path');
  const entry = page.locator('[data-voice-entry]:visible');
  await expect(entry).toHaveAttribute('data-voice-entry', 'tuneup');
  await expect(entry).toContainText('Finding the note');
  await expect(entry).toContainText('Ode to Joy');

  // Another course's path has no voice card.
  await page.getByRole('tab', { name: /rhythm/i }).click();
  await expect(page.locator('[data-voice-entry]')).toHaveCount(0);
});

test('a free learner gets the tune-up, Echo and the first songs; the rest lead to the plans', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seedVoice(page);
  // Local dev opens everything (debug mode). Turn that off to see the studio as a free learner does.
  await page.addInitScript(() => {
    localStorage.setItem('fifths.v1', JSON.stringify({ hasOnboarded: true, hasEverPracticed: true, completedLevels: [], debugMode: false }));
    (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = [];
  });
  await openApp(page, '/voice');
  await expect(page.locator('[data-voice-card="tuneup"]').getByRole('button', { name: 'start' })).toBeVisible();
  await expect(page.locator('[data-voice-card="print"]')).toBeVisible();

  // Echo and the first two songs are open; the other five drills and four songs say Pro.
  await expect(page.locator('[data-voice-drill="echo"] [data-voice-pro]')).toHaveCount(0);
  await expect(page.locator('[data-voice-drill] [data-voice-pro]')).toHaveCount(5);
  await expect(page.locator('[data-voice-song="ode_to_joy"] [data-voice-pro]')).toHaveCount(0);
  await expect(page.locator('[data-voice-song="twinkle"] [data-voice-pro]')).toHaveCount(0);
  await expect(page.locator('[data-voice-song] [data-voice-pro]')).toHaveCount(4);

  // A free drill starts.
  await page.locator('[data-voice-drill="echo"]').click();
  await expect(session(page)).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // A Pro song shows the plans instead.
  await page.locator('[data-voice-song="amazing_grace"]').click();
  await expect(page).toHaveURL(/paywall/);
  const sent = await page.evaluate(() => JSON.stringify((window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents));
  expect(sent).toContain('voice_pro_tapped');
  expect(sent).toContain('amazing_grace');
});

test('with a range measured, the studio shows the tune-up, the voice print, the practice room and the songbook', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seedVoice(page, {
    ...PROFILE,
    days: [{ day: '2026-11-20', rounds: 6, m: { accuracy: [480, 6], bias: [-150, 6] } }, { day: '2026-11-30', rounds: 6, m: { accuracy: [180, 6], bias: [-90, 6] } }],
    songs: { twinkle: { best: 0.86, plays: 1 } },
  });
  await openApp(page, '/voice');
  await expect(page.locator('[data-voice-card="tuneup"]')).toContainText('Ode to Joy');
  const print = page.locator('[data-voice-card="print"]');
  await expect(print).toContainText('A2 to E4: 20 notes');
  // Progress in the learner's own numbers: where they are, and where they started.
  await expect(print.locator('[data-skill="pitch"]')).toContainText('within 30¢ · was within 80¢');
  await expect(print).toContainText('leans a touch flat (15¢)');
  await expect(print.locator('[data-skill="steady"]')).toContainText('not measured yet');
  await expect(page.locator('[data-voice-drill]')).toHaveCount(6);
  await expect(page.locator('[data-voice-song]')).toHaveCount(6);
  await expect(page.locator('[data-voice-song="twinkle"]')).toContainText('best 86%');

  // A round draws its stage and, with the mic refused, says how to fix it.
  await page.locator('[data-voice-drill="echo"]').click();
  await page.getByRole('button', { name: 'start' }).click();
  await expect(page.getByRole('img', { name: /Your voice drawn as a line/ })).toBeVisible();
  await expect(page.getByText(/microphone/i).first()).toBeVisible();
});

test('a hum and two slides measure the range', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  await page.getByRole('button', { name: 'find my voice' }).click();
  const step = (name: string) => expect(page.locator('[data-voice-range]')).toHaveAttribute('data-voice-range', name, { timeout: 15_000 });

  await step('hum');
  await voice.sing(52); // E3
  await step('down');
  for (const m of [50, 48, 45]) { await voice.sing(m); await page.waitForTimeout(450); }
  await page.waitForTimeout(400);
  await voice.quiet();
  await step('up');
  for (const m of [55, 59, 62]) { await voice.sing(m); await page.waitForTimeout(450); }
  await page.waitForTimeout(400);
  await voice.quiet();
  await step('done');

  await expect(page.getByText(/from A2 up to D4: 18 notes/)).toBeVisible();
  await page.getByRole('button', { name: 'sounds right' }).click();
  await expect(page.locator('[data-voice-card="tuneup"]')).toBeVisible();
  expect((await saved(page)).range).toMatchObject({ low: 45, high: 62, home: 52 });
});

test('echo: sliding onto the note matches it, and the voice print fills in', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.slow();
  await fakeVoice(page);
  await seedVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  await page.locator('[data-voice-drill="echo"]').click();
  await expect(page.getByText('Listen, then sing the note back')).toBeVisible();
  await page.getByRole('button', { name: 'start' }).click();

  // The first note is the learner's own home note.
  await phase(page, 'sing');
  expect(await target(page)).toBe(52);
  await voice.sing(50); // two semitones low
  await expect(page.getByText('about 2 semitones low — slide up')).toBeVisible();
  await page.waitForTimeout(700); // a learner hunting for the note, not a blip
  await voice.sing(52.1);
  await phase(page, 'result');
  await expect(title(page)).toHaveText(/^In tune/);
  await expect(page.getByText(/You came in about 2 semitones low and slid up/)).toBeVisible();

  // Four more, each inside the range and near home, none repeating the last.
  let previous = 52;
  for (let round = 2; round <= 5; round++) {
    await voice.quiet();
    await page.getByRole('button', { name: 'next' }).click();
    await phase(page, 'sing');
    const note = await target(page);
    expect(note).not.toBe(previous);
    expect(Math.abs(note - 52)).toBeLessThanOrEqual(2);
    previous = note;
    await voice.sing(note);
    await phase(page, 'result');
    await expect(title(page)).toHaveText(/^In tune/);
  }
  await page.getByRole('button', { name: 'finish' }).click();
  await expect(page.locator('[data-voice-summary="drill"]')).toContainText('5 of 5 rounds landed.');
  await expect(page.locator('[data-skill="pitch"]')).toContainText(/within \d+¢/);
  await page.getByRole('button', { name: 'done' }).click();

  const profile = await saved(page);
  expect(profile.days[0].rounds).toBe(5);
  expect(profile.days[0].m.accuracy[1]).toBe(5);
  // Three close matches narrowed the band from 100¢ to 80¢.
  expect(profile.lane).toBe(1);
});

test('a missed note is taught, not just asked again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeVoice(page);
  await seedVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  await page.locator('[data-voice-drill="echo"]').click();
  await page.getByRole('button', { name: 'start' }).click();
  await phase(page, 'sing');
  await voice.sing(49); // three semitones under E3, and staying there
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'skip' }).click();
  await expect(title(page)).toHaveText('You were about 3 semitones low');
  await expect(page.getByText(/Slide up slowly, like a siren/)).toBeVisible();

  // The same note comes back once, with a wider band and coaching to slide to it.
  await page.getByRole('button', { name: 'try it with help' }).click();
  await expect(page.getByText(/Same note again\. Start anywhere, then slide slowly/)).toBeVisible();
  expect(await target(page)).toBe(52);
  await page.getByRole('button', { name: 'start' }).click();
  await phase(page, 'sing');
  await voice.sing(50.5);
  await page.waitForTimeout(400);
  await voice.sing(52);
  await phase(page, 'result');
  await expect(title(page)).toHaveText(/^In tune/);
  // Then the set carries on with a different note.
  await voice.quiet();
  await page.getByRole('button', { name: 'next' }).click();
  await phase(page, 'sing');
  expect(await target(page)).not.toBe(52);
});

test('eyes closed: the learner says where they were before the line is shown', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeVoice(page);
  await seedVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  await page.locator('[data-voice-drill="blind"]').click();
  await page.getByRole('button', { name: 'start' }).click();
  await phase(page, 'sing');
  await voice.sing((await target(page)) - 1.3); // outside even a new singer's band of a semitone
  await phase(page, 'judge');
  await expect(title(page)).toHaveText('Where were you?');
  await page.getByRole('button', { name: 'below' }).click();
  await expect(title(page)).toHaveText('You were about a semitone low');
  await expect(page.getByText(/You said “below”, and you were/)).toBeVisible();
  expect((await saved(page)).days[0].m.self).toEqual([1, 1]);
});

test('a song line is sung in the learner’s key, and the jump that slipped gets its own round', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.slow();
  await fakeVoice(page);
  await seedVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  await page.locator('[data-voice-song="twinkle"]').click();
  await expect(title(page)).toHaveText('Song line');
  await page.getByRole('button', { name: 'start' }).click();
  // Twinkle spans a sixth; in the middle of A2–E4 (less its end notes) that puts it in D.
  // This singer stays on the first note, D3, all the way through.
  await voice.sing(50);
  await phase(page, 'count');
  await phase(page, 'sing');
  await expect(title(page)).toHaveText('Twinkle, twinkle, little star');
  await phase(page, 'result');
  await expect(title(page)).toHaveText('2 of 7 notes in tune');
  await expect(page.getByText('“twin” was about 7 semitones low. It’s a fifth up from the note before.')).toBeVisible();

  await page.getByRole('button', { name: 'practise that jump' }).click();
  await expect(session(page)).toHaveAttribute('data-kind', 'steps');
  await expect(page.getByText(/The jump that slipped in “twin”/)).toBeVisible();
  await expect(session(page)).toHaveAttribute('data-notes', '50,57');
  // Quiet until the round is listening, so the first note is seen waiting before it is sung.
  await voice.quiet();
  await page.getByRole('button', { name: 'start' }).click();
  await phase(page, 'sing');
  await expect(title(page)).toHaveText('Sing note 1 of 2');
  await voice.sing(50);
  await expect(title(page)).toHaveText('Sing note 2 of 2');
  await voice.sing(57);
  await phase(page, 'result');
  await expect(title(page)).toHaveText('Both notes in tune');
  await expect(page.getByText(/That jump is a fifth up/)).toBeVisible();

  // Then the line again.
  await voice.quiet();
  await page.getByRole('button', { name: 'next' }).click();
  await expect(session(page)).toHaveAttribute('data-kind', 'phrase');
});

test('the tune-up runs from the warm-up to a song line and is marked done for the day', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.setTimeout(150_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeVoice(page);
  await seedVoice(page);
  await openApp(page, '/voice');
  const voice = singer(page);
  const card = page.locator('[data-voice-card="tuneup"]');
  await expect(card).toContainText('Finding the note');
  await card.getByRole('button', { name: 'start' }).click();

  // 1. A siren to warm up: hum on the home note while the line moves.
  await expect(session(page)).toHaveAttribute('data-kind', 'slide');
  await page.getByRole('button', { name: 'start' }).click();
  await voice.sing(52);
  await phase(page, 'result');
  await expect(title(page)).toHaveText(/You rode \d+% of the line/);
  await voice.quiet();
  await page.getByRole('button', { name: 'next' }).click();

  // 2–6. A new singer's rounds are all note-matching, near home.
  await page.getByRole('button', { name: 'start' }).click();
  for (let i = 0; i < 5; i++) {
    await expect(session(page)).toHaveAttribute('data-kind', 'echo');
    await phase(page, 'sing');
    await voice.sing(await target(page));
    await phase(page, 'result');
    await voice.quiet();
    await page.getByRole('button', { name: 'next' }).click();
  }

  // 7. Today's line of the songbook. Nobody sings: it isn't counted against the learner.
  await expect(session(page)).toHaveAttribute('data-kind', 'phrase');
  await page.getByRole('button', { name: 'start' }).click();
  await phase(page, 'result');
  await expect(title(page)).toHaveText('We didn’t hear you');
  await page.getByRole('button', { name: 'finish' }).click();

  const summary = page.locator('[data-voice-summary="tuneup"]');
  await expect(summary).toContainText('Tune-up done.');
  await expect(summary).toContainText('Tomorrow: “line 1” from Ode to Joy');
  await page.getByRole('button', { name: 'done' }).click();
  await expect(card).toContainText('done today');
  await expect(card.getByRole('button', { name: 'sing it again' })).toBeVisible();

  const profile = await saved(page);
  expect(profile.tuneUps).toHaveLength(1);
  expect(profile.song).toEqual({ id: 'ode_to_joy', phrase: 0 }); // not sung, so the same line tomorrow

  type Sent = { event: string; mode?: string; kind?: string };
  const events = await page.evaluate(() => (window as unknown as { __fifthsEvents: Sent[] }).__fifthsEvents);
  expect(events.filter((e) => e.event === 'voice_round').map((e) => e.kind)).toEqual(['slide', 'echo', 'echo', 'echo', 'echo', 'echo', 'phrase']);
  expect(events.some((e) => e.event === 'voice_session_completed' && e.mode === 'tuneup')).toBe(true);
});
