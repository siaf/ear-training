import type { Page } from '@playwright/test';
import { test, expect, openApp } from './fixtures';
import { LETTERS, noteAtPosition, type ClefId } from '../src/notation/theory';

/** The letter of the note on the staff (a Read Music question). */
async function readAnswer(page: Page) {
  await expect(page.getByRole('heading', { name: 'Name this note' })).toBeVisible();
  const staff = page.locator('svg g[data-clef]').filter({ has: page.locator('[data-note]') }).first();
  const clef = (await staff.getAttribute('data-clef')) as ClefId;
  const p = Number(await staff.locator('[data-note]').first().getAttribute('data-note'));
  return LETTERS[noteAtPosition(p, clef).letter];
}

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible();
  while (await next.isVisible()) await next.click();
  // Under load a click can land while the intro is still sliding in.
  await expect(async () => {
    if (await go.isVisible()) await go.click();
    await expect(go).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}

async function startReadLesson(page: Page) {
  await openApp(page, '/?start=rd_tr_lines');
  await pastIntro(page);
}

/** When Pulse moved (Mascot logs each beat it moves on), and when each sound started. */
const timings = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __mascotTicks: number[]; __soundTimes: number[] };
    return { ticks: [...w.__mascotTicks], sounds: [...w.__soundTimes] };
  });

// The mascots are animated drawings (src/components/Mascot.tsx), not pictures.

test('a lesson intro shows its mascot, which greets and plays a move when tapped', async ({ page }, info) => {
  await openApp(page, '/?start=int_harmonic_4ths_5ths');
  await expect(page).toHaveURL(/practice/);
  const mascot = page.locator('[data-mascot] svg');
  await expect(mascot).toBeVisible();
  await page.waitForTimeout(700); // the circle scales in (fx-mascot-enter, 520 ms)
  const box = await mascot.boundingBox();
  // 92% of the 160 or 220 px circle, give or take the idle breathing.
  expect(box!.width).toBeGreaterThan(144);
  expect(Math.abs(box!.width - box!.height)).toBeLessThan(4);
  // It greets once the entrance has finished. (Counted, not caught mid-move: a busy
  // machine can be slower than the greeting.)
  const host = page.locator('[data-mascot]');
  await expect(host).toHaveAttribute('data-plays', '1', { timeout: 10_000 });
  await page.screenshot({ path: info.outputPath('intro.png') });
  await expect(mascot).not.toHaveClass(/anim-/, { timeout: 5000 });
  // A tap in the moment after a move ends is ignored on purpose (the mascot is still busy for
  // 150 ms), and under load the test can land there: tap again, as a person would.
  await expect(async () => {
    await host.click();
    await expect(host).toHaveAttribute('data-plays', '2', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
});

test('the path screen draws the small mascots at their size', async ({ page }, info) => {
  await openApp(page);
  // Today's panel: Pulse's bust (the path's guides are full-body).
  const pulse = page.locator('[data-mascot="pulse"] svg[data-view="bust"]');
  await expect(pulse).toBeVisible();
  const box = await pulse.boundingBox();
  expect(box!.width).toBeGreaterThan(50);
  expect(box!.width).toBeLessThan(90);
  await expect(pulse).toHaveAttribute('data-view', 'bust');
  await page.screenshot({ path: info.outputPath('path.png'), fullPage: true });
});

test('mascots keep still for people who ask for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '/?start=int_harmonic_4ths_5ths');
  await expect(page).toHaveURL(/practice/);
  const mascot = page.locator('[data-mascot] svg');
  await expect(mascot).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(mascot).not.toHaveClass(/anim-/);
  await expect(page.locator('[data-mascot]')).not.toHaveAttribute('data-plays', /.+/);
});

test('stats has Major, who keeps track, even before the first session', async ({ page }) => {
  await openApp(page, '/stats');
  const major = page.locator('[data-mascot="major"] svg');
  await expect(major).toBeVisible();
  await expect(page.locator('[data-mascot="major"]')).toHaveAttribute('data-plays', /^[1-9]/, { timeout: 10_000 });
});

test('in a lesson the mascot only shows after an answer, and one at a time with the medal', async ({ page }) => {
  test.setTimeout(120_000);
  await startReadLesson(page);
  for (let q = 1; q <= 10; q++) {
    const right = await readAnswer(page);
    // Before answering there's no mascot to read a hint from.
    await expect(page.locator('[data-mascot]')).toHaveCount(0);
    await page.getByRole('button', { name: right, exact: true }).click();
    if (q === 10) break;
    await expect(page.locator('[data-mascot] svg')).toBeVisible();
    await expect(page.getByText('nice!')).toBeHidden();
  }
  // The medal has its mascot; the results screen's waits behind it.
  const medal = page.getByRole('dialog', { name: 'Mastery unlocked' });
  await expect(medal.locator('[data-mascot] svg')).toBeVisible();
  await expect(page.locator('[data-mascot]')).toHaveCount(1);
  await page.getByText(/see results/i).click();
  await expect(page.locator('[data-mascot="major"] svg')).toBeVisible();
  await expect(page.locator('[data-mascot]')).toHaveCount(1);
});

// Rhythm lessons: Pulse keeps time on the clicks the app plays, at the lesson's tempo.
// "Tap Quarters and Halves" is 72 bpm, with four count-in clicks and the clicks going on
// through the bar. The rhythm is never played first, and Pulse never shows it.
test('in a rhythm lesson Pulse moves on each click, at the lesson\'s tempo, and only then', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __mascotTicks: number[] }).__mascotTicks = []; });
  await openApp(page, '/?start=ry_tap_quarters');
  await pastIntro(page);
  const pulse = page.locator('[data-mascot="pulse"] svg');
  await expect(pulse).toBeVisible();
  // Nothing plays yet, so Pulse rests. Its moves are set to the lesson's tempo: a beat at 72 bpm.
  await page.waitForTimeout(1500);
  expect((await timings(page)).ticks).toHaveLength(0);
  expect(await pulse.evaluate((el) => getComputedStyle(el).getPropertyValue('--beat').trim())).toBe(`${60 / 72}s`);

  await page.evaluate(() => { (window as unknown as { __soundTimes: number[] }).__soundTimes = []; });
  await page.getByRole('button', { name: 'Start' }).dispatchEvent('pointerdown');
  // Count-in and bar: 8 clicks, a beat apart (60/72 s), and one move on each.
  await expect.poll(async () => (await timings(page)).ticks.length, { timeout: 15_000 }).toBe(8);
  const { ticks, sounds } = await timings(page);
  const beatMs = 60000 / 72;
  for (let i = 1; i < ticks.length; i++) expect(Math.abs(ticks[i] - ticks[i - 1] - beatMs), `beat ${i}`).toBeLessThan(80);
  // Each move lands on a click heard (the browser may also start a silent sound to wake audio).
  for (const [i, t] of ticks.entries()) {
    expect(Math.min(...sounds.map((s) => Math.abs(s - t))), `click ${i}`).toBeLessThan(80);
  }
});

test('Pulse never moves to a rhythm: tap-back plays its rhythm with no clicks, and Pulse rests', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { (window as unknown as { __mascotTicks: number[] }).__mascotTicks = []; });
  await openApp(page, '/?start=rhy_tap_back', ['found_higher_lower', 'rhy_same_diff']);
  await pastIntro(page);
  await expect(page.locator('[data-mascot="pulse"] svg')).toBeVisible();
  // The rhythm has played by the time the pad offers to start.
  await expect(page.getByRole('button', { name: 'Start tap-back' })).toBeEnabled({ timeout: 20_000 });
  expect((await timings(page)).sounds.length).toBeGreaterThan(2);
  expect((await timings(page)).ticks).toHaveLength(0);
});

// Higher or Lower: after the answer (never before) the mascot moves the way the sound went,
// whether the answer was right or not.
test('after a higher-or-lower answer the mascot moves the way the sound went', async ({ page }) => {
  test.setTimeout(60_000);
  // Every action any mascot plays, as it starts (the feedback can move on before we look).
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __mascotAnims: string[] }).__mascotAnims = seen;
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as Element;
        if (r.attributeName !== 'class' || !el.closest?.('[data-mascot]')) continue;
        for (const c of el.classList) if (c.startsWith('anim-') && !seen.includes(c)) seen.push(c);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await openApp(page, '/?start=found_higher_lower');
  await pastIntro(page);
  const higher = page.getByRole('button', { name: /^higher/i });
  await expect(higher).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('[data-mascot]')).toHaveCount(0);
  // Forget the intro's greeting: from here, the only move should be the answer's.
  await page.evaluate(() => { (window as unknown as { __mascotAnims: string[] }).__mascotAnims.length = 0; });
  await higher.click();
  // Still nothing: picking isn't answering.
  await expect(page.locator('[data-mascot]')).toHaveCount(0);
  await page.getByRole('button', { name: 'submit' }).click();
  const right = page.getByText('nice!');
  await expect(right.or(page.getByText('not quite'))).toBeVisible();
  const way = (await right.isVisible()) ? 'up' : 'down';
  await expect.poll(() => page.evaluate(() => (window as unknown as { __mascotAnims: string[] }).__mascotAnims)).toEqual([`anim-pitch-${way}`]);
});
