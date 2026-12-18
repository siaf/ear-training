import { test, expect, openApp } from './fixtures';
import type { Page } from '@playwright/test';

// Every question sends a trace (src/lib/questionTrace.ts): what played, as sent to the
// instruments, what was asked and answered, and a check that the sound matches the answer.

type Ev = { event: string; [k: string]: unknown };
const events = (page: Page) => page.evaluate(() => (window as unknown as { __fifthsEvents: Ev[] }).__fifthsEvents);

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible({ timeout: 20_000 });
  if (await next.isVisible()) await next.click();
  await go.click();
}

test('each question sends a trace of what played, what was asked and what was answered', async ({ page }) => {
  const degrees: string[] = [];
  page.on('console', (m) => {
    const d = /Playing scale degree (\d)/.exec(m.text());
    if (d) degrees.push(d[1]);
  });
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=ton_stable_unstable');
  await pastIntro(page);

  const finished = page.getByRole('button', { name: 'Finished', exact: true });
  await expect(finished).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(3500);
  await page.getByLabel('Replay').dispatchEvent('click');
  await page.waitForTimeout(500);
  const degree = degrees[degrees.length - 1];
  await page.getByRole('button', { name: degree === '1' ? 'Finished' : 'Not finished', exact: true }).click();
  await page.keyboard.press('Enter');

  // Sent once the next question starts.
  await expect.poll(async () => (await events(page)).filter((e) => e.event === 'question_trace').length, { timeout: 20_000 }).toBe(1);
  const first = (await events(page)).find((e) => e.event === 'question_trace')!;
  const t = first.trace as {
    lesson: { id: string }; key: { tonic: string; scale: string }; step: { at: number; of: number };
    asked: { item: string; options: string[]; correct: string }; answer: { given: string; right: boolean; replays: number };
    heard: { phase: string; notes: string[] }[]; check: { checked: boolean; problems: string[] };
  };
  expect(t.lesson.id).toBe('ton_stable_unstable');
  expect(t.key.scale).toBe('major');
  expect(t.step).toEqual({ at: 1, of: 3 });
  expect(t.asked.item).toBe(degree);
  expect(t.asked.options).toEqual(['Finished', 'Not finished']);
  expect(t.answer).toMatchObject({ right: true, replays: 1 });
  // The key's primer, the question's tune (the chord, then three notes) and the replay.
  expect(t.heard.some((h) => h.phase === 'primer')).toBe(true);
  expect(t.heard.filter((h) => h.phase === 'question').length).toBe(4);
  expect(t.heard.filter((h) => h.phase === 'replay').length).toBe(4);
  expect(t.heard.every((h) => h.dur !== null)).toBe(true); // each note once, with its length
  expect(t.check).toEqual({ checked: true, problems: [] });
  expect(first.check_ok).toBe(true);
  expect(first.text).toMatch(new RegExp(`^\\[[0-9-]+ [0-9:]+ UTC, session [a-z0-9]+\\] Stable or Unstable \\(ton_stable_unstable, ear course, lesson\\), question 1, step 1 of 3\\. Key: ${t.key.tonic.replace('#', '\\#')} major\\..*Right answer: [A-Za-z ]+ \\(it was degree ${degree} of `));

  // Leaving mid-question sends that question too, unanswered.
  await expect(finished).toBeEnabled({ timeout: 20_000 });
  await page.getByRole('button', { name: /back|exit|close/i }).first().click();
  await expect.poll(async () => (await events(page)).filter((e) => e.event === 'question_trace').length, { timeout: 10_000 }).toBe(2);
  const second = (await events(page)).filter((e) => e.event === 'question_trace')[1];
  expect(second.answered).toBe(false);
  expect(second.text).toContain('The learner left without answering.');
});

// Tonic and Dominant Major vs Minor Thirds set no key: after a major scale the minor 3rd's
// top note was the one outside it, which gave the answer away. A key the learner never hears
// isn't shown or recorded either.
test('the major-or-minor-third lessons play no key first and show none', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=level_1');
  await pastIntro(page);

  await expect(page.getByRole('button', { name: /major 3rd/i }).first()).toBeEnabled({ timeout: 20_000 });
  await expect(page.getByText(/^in [A-G]#? (major|minor)$/)).toHaveCount(0);
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  if (await page.getByText(/That was|actually/).first().isVisible().catch(() => false)) await page.keyboard.press('Enter');
  // The second question, left unanswered so its trace is sent too. It waits for a sound
  // still playing after a wrong answer, so it can take a moment to come.
  await expect.poll(async () => (await events(page)).filter((e) => e.event === 'question_trace').length, { timeout: 20_000 }).toBe(1);
  await expect(page.getByRole('button', { name: /major 3rd/i }).first()).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /back|exit|close/i }).first().click();
  await expect.poll(async () => (await events(page)).filter((e) => e.event === 'question_trace').length, { timeout: 20_000 }).toBe(2);
  for (const e of (await events(page)).filter((e) => e.event === 'question_trace')) {
    const t = e.trace as { key: unknown; heard: { phase: string }[]; check: { problems: string[] } };
    expect(t.key).toBeNull();
    expect(t.heard.some((h) => h.phase === 'primer')).toBe(false);
    expect(t.check.problems).toEqual([]);
    expect(e.text).toMatch(/No key\./);
  }
});

test('a minor-key lesson names its key minor', async ({ page }) => {
  await openApp(page, '/?start=scale_degree_minor');
  await pastIntro(page);
  await expect(page.getByText(/^in [A-G]#? minor$/)).toBeVisible({ timeout: 20_000 });
});

// Smooth or Rough played two sine tones until Dec 2026. A sine has no harmonics, so a tritone
// sounded smooth and a minor 3rd rough-ish, and learners were marked wrong for hearing it right.
// Its trace names the two notes and an instrument with harmonics, and checks their distance.
test('Smooth or Rough plays two named notes on an instrument with harmonics', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=found_consonance');
  await pastIntro(page);

  await expect(page.getByRole('button', { name: 'Smooth', exact: true })).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Smooth', exact: true }).click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  if (await page.getByText(/That was|actually/).first().isVisible().catch(() => false)) await page.keyboard.press('Enter');
  await expect.poll(async () => (await events(page)).filter((e) => e.event === 'question_trace').length, { timeout: 20_000 }).toBe(1);
  const e = (await events(page)).find((x) => x.event === 'question_trace')!;
  const t = e.trace as { asked: { item: string }; heard: { phase: string; notes: string[]; instrument: string }[]; check: { checked: boolean; problems: string[] } };
  const q = t.heard.filter((h) => h.phase === 'question');
  expect(q).toHaveLength(2);
  expect(q.flatMap((h) => h.notes).every((n) => /^[A-G]#?\d$/.test(n))).toBe(true);
  expect(['piano', 'harmonic synth (smooth or rough)']).toContain(q[0].instrument);
  expect(t.check).toEqual({ checked: true, problems: [] });
  expect(e.text).toContain(`(on ${q[0].instrument})`);
  expect(e.text).toMatch(/two notes \d+ semitones apart, together/);
});

// Higher or Lower and Same or Different played one wide or fixed gap from one note all lesson,
// so everyone passed and they measured nothing. The gap now narrows question by question
// (src/lib/foundations.ts), from a new starting note each time, and traces record it.
test('Higher or Lower narrows its gap through the lesson, from a new note each question', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
  await openApp(page, '/?start=found_higher_lower');
  await pastIntro(page);
  const traces = async () => (await events(page)).filter((e) => e.event === 'question_trace')
    .map((e) => e.trace as { asked: { root: string; detail: { acoustic: { semis: number } } } });
  const higher = page.getByRole('button', { name: /^higher/i });
  const missed = page.getByText('not quite');
  // Eight questions; the last one's trace goes when the lesson ends.
  for (let n = 0; n < 8 && !/results/.test(page.url()); n++) {
    await expect(higher).toBeEnabled({ timeout: 20_000 });
    await higher.click();
    await page.keyboard.press('Enter'); // submit
    // A right answer moves on by itself; a miss waits for "next".
    await expect.poll(async () => /results/.test(page.url()) || (await traces()).length > n || await missed.isVisible(), { timeout: 20_000 }).toBe(true);
    if (await missed.isVisible()) await page.keyboard.press('Enter');
    await expect.poll(async () => /results/.test(page.url()) || (await traces()).length > n, { timeout: 20_000 }).toBe(true);
  }
  const t = await traces();
  expect(t.length).toBe(8);
  // By thirds of the lesson: 4–7 semitones, then 2–3, then 1–2.
  const gaps = t.map((x) => Math.abs(x.asked.detail.acoustic.semis));
  expect(gaps.slice(0, 3).every((g) => g >= 4 && g <= 7)).toBe(true);
  expect(gaps.slice(3, 6).every((g) => g === 2 || g === 3)).toBe(true);
  expect(gaps.slice(6).every((g) => g === 1 || g === 2)).toBe(true);
  expect(new Set(t.map((x) => x.asked.root)).size).toBeGreaterThan(1);
});
