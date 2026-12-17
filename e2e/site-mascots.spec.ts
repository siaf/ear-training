import type { Page } from '@playwright/test';
import { test, expect, SITE } from './fixtures';

// The animated mascots on fifths.io (site/mascots/, built by `npm run build:site-mascots`).
// Lesson pages are built by `npm run build:lessons`; run it before these tests.

const PAGES = [
  { name: 'the home page', path: '/', mascot: 'fable', view: 'full' },
  { name: 'the tools index', path: '/tools/', mascot: 'fable', view: 'full' },
  { name: 'a listening tool', path: '/tools/interval-ear-trainer/', mascot: 'noir', view: 'bust' },
  { name: 'a reading tool', path: '/tools/treble-clef-notes/', mascot: 'fable', view: 'bust' },
  // The same mascot as the lesson's preview picture (mascotForPalette).
  // A first lesson: each lesson's mascot follows its place in the curriculum, so a lesson added
  // earlier on the path changes the mascots of those after it.
  { name: 'a lesson page', path: '/lessons/higher-or-lower/', mascot: 'fable', view: 'full' },
];

/** Scroll the mascot into view (it loads as it nears the screen) and return its drawing. */
async function mascotOn(page: Page, path: string) {
  await page.goto(`${SITE}${path}`);
  const holder = page.locator('.fifths-mascot');
  await expect(holder).toHaveCount(1); // one mascot per screen, per the brand kit
  await holder.scrollIntoViewIfNeeded();
  return { holder, svg: holder.locator('svg') };
}

for (const p of PAGES) {
  test(`${p.name} has an animated ${p.mascot} that greets and plays a move when tapped`, async ({ page }) => {
    const { holder, svg } = await mascotOn(page, p.path);
    await expect(holder).toHaveAttribute('data-mascot', p.mascot);
    // The span holds the space from the first paint, so nothing moves when the drawing arrives.
    const before = await holder.boundingBox();
    expect(before!.width).toBeGreaterThan(50);
    expect(Math.abs(before!.width - before!.height)).toBeLessThan(1);
    await expect(svg).toBeVisible({ timeout: 10_000 });
    await expect(svg).toHaveAttribute('data-view', p.view);
    const after = await holder.boundingBox();
    expect(after!.width).toBeCloseTo(before!.width, 0);
    await expect(svg).toHaveClass(/\bidle\b/);
    // It says hello once (data-plays counts the moves it has played).
    await expect(holder).toHaveAttribute('data-plays', '1', { timeout: 5000 });
    await expect(svg).not.toHaveClass(/anim-/, { timeout: 6000 });
    await page.waitForTimeout(300); // a move ends 150 ms after its animation
    // A tap plays one of its music moves.
    await holder.click();
    await expect(holder).toHaveAttribute('data-plays', '2');
    await expect(svg).toHaveClass(/anim-/);
  });
}

test('the site mascots keep still for people who ask for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { svg } = await mascotOn(page, '/tools/interval-ear-trainer/');
  await expect(svg).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(svg).not.toHaveClass(/anim-|\bidle\b/);
});

test('a mascot loads only as it nears the screen', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/mascots/') && r.url().endsWith('.json')) asked.push(r.url()); });
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto(`${SITE}/lessons/harmonic-fourths-fifths-and-octaves/`);
  await page.waitForTimeout(800);
  expect(asked).toEqual([]); // the lesson's mascot is far down the page
  await page.locator('.fifths-mascot').scrollIntoViewIfNeeded();
  await expect.poll(() => asked.length).toBe(1);
});
