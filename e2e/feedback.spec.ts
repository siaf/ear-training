import { test, expect, openApp, sounds } from './fixtures';
import type { Page } from '@playwright/test';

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
  await expect(page.getByTestId('stability-step')).toHaveText('Step 1 of 3');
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
  await expect(page.getByText(/That was/)).toBeVisible();
  const hear = page.getByRole('button', { name: degree === '1' ? /hear it rest/ : /hear it resolve/ });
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
  await expect(page.getByTestId('stability-step')).toHaveText('Three in a row. Now just the note, after the chord.', { timeout: 20_000 });
  await expect(page.getByText('Does the note sound finished?')).toBeVisible();
  for (let i = 0; i < 3; i++) asked = await answerStability(page, degrees, asked, true);
  await expect(page.getByTestId('stability-step')).toHaveText('Three in a row. Now the note over the home chord.', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Unstable', exact: true })).toBeVisible();
  for (let i = 0; i < 2; i++) asked = await answerStability(page, degrees, asked, false);
  await expect(page.getByTestId('stability-step')).toHaveText('Back to the note after the chord for a moment.', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Not finished', exact: true })).toBeVisible();

  const steps = await page.evaluate(() => (window as unknown as { __fifthsEvents: { event: string; from: number; to: number }[] }).__fifthsEvents
    .filter((e) => e.event === 'stability_step').map((e) => [e.from, e.to]));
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
