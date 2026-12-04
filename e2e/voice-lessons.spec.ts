import { test, expect, fakeMic, fakeVoice, openApp, singer } from './fixtures';

type Page = import('@playwright/test').Page;

// The voice studio's tools inside the ear-training path: the pitch stage in the singing
// lessons that were already there, and the lessons made of studio rounds (Siren, Hold It
// Steady, Clean Start, Eyes Closed, the two tunes). A test sings through `fakeVoice`;
// headless WebKit refuses a made-up mic stream, so those run in Chromium only.

const BASICS = ['found_higher_lower', 'found_same_diff', 'found_beating', 'found_consonance'];
const stage = (page: Page) => page.getByRole('img', { name: /Your voice drawn as a line/ });
const round = (page: Page) => page.locator('[data-voice-session="lesson"]');
const phase = (page: Page, name: string) => expect(round(page)).toHaveAttribute('data-phase', name, { timeout: 30_000 });
const savedVoice = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fifths.voice.v1') ?? 'null'));

async function seed(page: Page, completedLevels: string[], settings: object = {}) {
  await page.addInitScript(({ completedLevels, settings }) => {
    if (localStorage.getItem('fifths.v1')) return;
    localStorage.setItem('fifths.v1', JSON.stringify({ hasOnboarded: true, hasEverPracticed: true, completedLevels, settings }));
  }, { completedLevels, settings });
}

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible();
  while (await next.isVisible()) await next.click();
  await go.click();
}

test('Match the Pitch draws the voice against the note, with the note’s band on show', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'D4' });
  await openApp(page, '/?start=voice_match_pitch');
  await pastIntro(page);
  await expect(page.getByText('sing D', { exact: true })).toBeVisible();
  await expect(stage(page)).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-bands', '1');
});

test('Find Home draws the voice but keeps the answer’s band off the picture', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, [...BASICS, 'voice_match_pitch'], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_resting_tone');
  await pastIntro(page);
  await expect(page.getByText('sing home', { exact: true })).toBeVisible();
  await expect(stage(page)).toBeVisible();
  // Where the band sits would be the answer.
  await expect(stage(page)).toHaveAttribute('data-bands', '0');
});

test('a pattern lesson shows each note as a band, and no longer a debug readout', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, [...BASICS, 'voice_match_pitch', 'voice_resting_tone'], { voiceCheckedAt: 1 });
  await openApp(page, '/?start=voice_step_up');
  await pastIntro(page);
  await expect(stage(page)).toBeVisible({ timeout: 15_000 });
  await expect(stage(page)).toHaveAttribute('data-bands', '1');
  await expect(page.getByText(/Hz/)).toHaveCount(0);
  await expect(page.getByText('no lock')).toHaveCount(0);
});

test('the first singing lesson on the path is the Siren, a round from the studio', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, BASICS, { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/path');
  // "Continue" goes to the Siren once the listening basics are done.
  await page.getByRole('button', { name: /continue/i }).first().click();
  await expect(page.getByText('Before any notes: one long “oo”, sliding like a siren.')).toBeVisible();
  await pastIntro(page);
  await expect(round(page)).toHaveAttribute('data-kind', 'slide');
  await expect(stage(page)).toBeVisible();
  // No replay button and no answer buttons: the round is the whole question.
  await expect(page.getByRole('button', { name: 'Replay' })).toHaveCount(0);
});

test('a microphone that won’t open doesn’t trap a learner on a studio round', async ({ page }) => {
  await fakeMic(page, 'denied');
  await seed(page, [...BASICS, 'voice_siren', 'voice_match_pitch'], { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_hold_steady');
  await pastIntro(page);
  await expect(page.getByText(/microphone/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'skip question' }).click();
  await expect(page.getByText('We didn’t hear you')).toBeVisible();
  await page.getByRole('button', { name: /^next/i }).click();
  await expect(page.getByText('1/4')).toBeVisible();
});

test('Hold It Steady: a held note passes, says how steady it was, and fills the voice print', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.slow();
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await fakeVoice(page);
  await seed(page, [...BASICS, 'voice_siren', 'voice_match_pitch'], { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_hold_steady');
  await pastIntro(page);

  const voice = singer(page);
  await expect(round(page)).toHaveAttribute('data-kind', 'steady');
  // The first question is on the learner's own note: A3.
  await expect(round(page)).toHaveAttribute('data-notes', '57');
  await phase(page, 'sing');
  await voice.sing(57.05);
  await phase(page, 'result');
  await voice.quiet();

  // The round's own words are the lesson's result, and it waits for "next".
  await expect(page.getByText(/^Steady — \d+% of the time in the band/)).toBeVisible();
  await expect(page.getByText(/It hardly moved/)).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.getByText(/^Steady — /)).toBeVisible();
  const next = page.getByRole('button', { name: /^next/i });
  await next.click();

  // Question 2 is a new round; a note sung a tone flat does not pass.
  await expect(round(page)).toHaveAttribute('data-phase', /listen|sing/, { timeout: 15_000 });
  await phase(page, 'sing');
  const target = Number(await round(page).getAttribute('data-notes'));
  await voice.sing(target - 2);
  await phase(page, 'result');
  await voice.quiet();
  await expect(page.getByText(/^It moved about — 0% of the time in the band/)).toBeVisible();

  // Lesson singing lands in the same voice record the studio shows.
  const record = await savedVoice(page);
  expect(record.days.at(-1).m.wobble).toBeDefined();
  expect(record.days.at(-1).m.accuracy).toBeDefined();
  const events = await page.evaluate(() => (window as unknown as { __fifthsEvents: Array<{ event: string; mode?: string; kind?: string; passed?: boolean }> }).__fifthsEvents);
  const rounds = events.filter((e) => e.event === 'voice_round');
  expect(rounds.map((e) => [e.mode, e.kind, e.passed])).toEqual([['lesson', 'steady', true], ['lesson', 'steady', false]]);
});

test('Eyes Closed: the line is hidden while singing, and judging yourself right is what passes', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  await fakeVoice(page);
  await seed(page, [...BASICS, 'voice_siren', 'voice_match_pitch', 'voice_hold_steady'], { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_eyes_closed');
  await pastIntro(page);

  const voice = singer(page);
  await expect(round(page)).toHaveAttribute('data-kind', 'blind');
  await phase(page, 'sing');
  await voice.sing(57 - 1.4); // well under A3
  await phase(page, 'judge');
  await voice.quiet();
  await page.getByRole('button', { name: 'below' }).click();
  await phase(page, 'result');
  await expect(page.getByText(/^You were /)).toBeVisible();
  await expect(page.getByText(/You said “below”, and you were/)).toBeVisible();
});

test('Sing Ode to Joy asks the tune a line at a time, in the learner’s key', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit refuses a synthetic mic stream');
  test.slow();
  await fakeVoice(page);
  await seed(page, [...BASICS, 'voice_siren', 'voice_match_pitch', 'voice_resting_tone', 'voice_step_up'], { voiceCheckedAt: 1, voiceNote: 'A3' });
  await openApp(page, '/?start=voice_song_ode');
  await pastIntro(page);

  await expect(round(page)).toHaveAttribute('data-kind', 'phrase');
  await expect(page.getByText('0/4')).toBeVisible();
  // The line plays first, then four clicks, then it is the learner's turn.
  await phase(page, 'count');
  await phase(page, 'sing');
  await expect(page.getByRole('heading', { name: 'Line 1, on “la”' })).toBeVisible();
  await singer(page).sing(40); // far below every note of the line
  await phase(page, 'result');
  await singer(page).quiet();
  await expect(page.getByText(/^0 of \d+ notes in tune/)).toBeVisible();
  await page.getByRole('button', { name: /^next/i }).click();
  await expect(page.getByText('1/4')).toBeVisible();
});
