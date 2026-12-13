import { writeFileSync, mkdirSync } from 'node:fs';
import { expect, openApp, test } from '../fixtures';
import type { Page } from '@playwright/test';
import { PERSONAS, rng, type SimContext, type SimQuestion } from './learner';

// Plays pretend learners (e2e/sim/learner.ts) through lessons in the local app, with analytics
// off, and saves every question trace each one produced to SIM_OUT/<persona>/ (default
// test-results/sim). Then a model reads traces.txt for a learner report.
//   npx playwright test -c playwright.sim.config.ts                  (all, in parallel)
//   SIM_PERSONAS=targeted,improver npx playwright test -c playwright.sim.config.ts

const OUT = process.env.SIM_OUT ?? 'test-results/sim';
const ONLY = process.env.SIM_PERSONAS?.split(',');

type Ev = { event: string; [k: string]: unknown };

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible({ timeout: 20_000 });
  for (let i = 0; i < 4 && (await next.isVisible()); i++) await next.click();
  await go.click();
}

const current = (page: Page) => page.evaluate(() => (window as unknown as { __fifthsQuestion: SimQuestion | null }).__fifthsQuestion);
const events = (page: Page) => page.evaluate(() => (window as unknown as { __fifthsEvents: Ev[] }).__fifthsEvents);

for (const persona of PERSONAS.filter((p) => !ONLY || ONLY.includes(p.id))) {
  test(`${persona.id}: plays through lessons and leaves a trace of every question`, async ({ page }) => {
    test.setTimeout(30 * 60_000);
    const r = rng(Number(process.env.SIM_SEED ?? 7) + persona.id.length);
    const traces: Ev[] = [];
    const seen: Record<string, number> = {};
    const attempts: Record<string, number> = {};
    await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });

    for (const [n, levelId] of persona.lessons.entries()) {
      attempts[levelId] = (attempts[levelId] ?? 0) + 1;
      await openApp(page, `/?start=${levelId}`);
      await pastIntro(page);
      const done = page.getByRole('button', { name: /done for today/ }); // the results screen
      let lastId = '';
      let wrongInLesson = 0;
      let left = false;
      for (let guard = 0; guard < 40; guard++) {
        await expect.poll(async () => (await done.isVisible()) || ((await current(page))?.id ?? lastId) !== lastId, { timeout: 30_000 }).toBe(true);
        if (await done.isVisible()) break;
        const q = await current(page);
        if (!q) break;
        lastId = q.id;
        const ctx: SimContext = { seen, wrongInLesson, attempt: attempts[levelId] };
        const a = persona.answer(q, ctx, r);
        seen[`${q.levelId}:${q.item}`] = (seen[`${q.levelId}:${q.item}`] ?? 0) + 1;
        if (a.pick === null) {
          // Leave mid-lesson, as people do.
          await page.waitForTimeout(a.thinkMs);
          await page.getByRole('button', { name: /back|exit|close/i }).first().click();
          left = true;
          break;
        }
        for (let i = 0; i < a.replays; i++) {
          await page.waitForTimeout(1500);
          await page.getByLabel('Replay').dispatchEvent('click');
        }
        await page.waitForTimeout(a.thinkMs);
        await page.keyboard.press(String(q.options.indexOf(a.pick) + 1)); // pick
        await page.keyboard.press('Enter'); // submit
        if (a.pick !== q.correct) {
          wrongInLesson += 1;
          const explained = page.getByText(/That was|actually/);
          await expect(explained.or(done).first()).toBeVisible({ timeout: 10_000 });
          await page.waitForTimeout(2000); // listen to what it plays
          if (!(await done.isVisible())) await page.keyboard.press('Enter');
        }
      }
      if (!left) await expect(done).toBeVisible({ timeout: 30_000 });
      else await page.waitForTimeout(500);
      const mine = (await events(page)).filter((e) => e.event === 'question_trace');
      traces.push(...mine);
      console.log(`${persona.id} lesson ${n + 1}/${persona.lessons.length} ${levelId}: ${mine.length} traces${left ? ' (left)' : ''}`);
    }

    const dir = `${OUT}/${persona.id}`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/traces.json`, JSON.stringify(traces.map((t) => t.trace), null, 1));
    writeFileSync(`${dir}/traces.txt`, traces.map((t) => String(t.text)).join('\n\n'));
    writeFileSync(`${dir}/ground-truth.json`, JSON.stringify({ who: persona.who, truth: persona.truth }, null, 1));
    expect(traces.length).toBeGreaterThanOrEqual(persona.lessons.length * 5);
    expect(traces.every((t) => t.check_ok === true)).toBe(true);
  });
}
