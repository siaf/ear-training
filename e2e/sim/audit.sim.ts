import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, fakeMic, openApp, test } from '../fixtures';
import type { Page } from '@playwright/test';
import { CURRICULUM, TEACHING_ORDER } from '../../src/curriculum';

// Plays a few questions of every free ear-training lesson in the local app and checks each
// question's trace: the music check (checkTrace), and every note of the question that falls
// outside the key the lesson set. Saves AUDIT_OUT/<lesson>.json (default test-results/audit).
//   npx playwright test -c playwright.sim.config.ts e2e/sim/audit.sim.ts

const OUT = process.env.AUDIT_OUT ?? 'test-results/audit';
const QUESTIONS = Number(process.env.AUDIT_QUESTIONS ?? 7);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 11]; // with the raised 7th of a minor cadence

type Ev = { event: string; [k: string]: unknown };
type Q = { id: string; responseMode: string | null; options: string[] } | null;
type Trace = {
  key: { tonic: string; scale: string } | null;
  asked: { item: string };
  heard: { phase: string; notes: string[]; instrument: string }[];
  check: { checked: boolean; problems: string[] };
};

const lessons = TEACHING_ORDER.map((id) => CURRICULUM.find((l) => l.id === id)!).filter((l) => l && l.tier !== 'pro');

async function pastIntro(page: Page) {
  const next = page.getByRole('button', { name: /^next/i });
  const go = page.getByRole('button', { name: /let's go/i });
  await expect(next.or(go).first()).toBeVisible({ timeout: 20_000 });
  for (let i = 0; i < 4 && (await next.isVisible()); i++) await next.click();
  await go.click();
}

const pcOf = (n: string) => {
  const m = /^([A-G]#?)(-?\d)$/.exec(n);
  return m ? NAMES.indexOf(m[1]) : null;
};

for (const level of lessons) {
  test(`audit ${level.id}`, async ({ page }) => {
    test.setTimeout(4 * 60_000);
    await page.addInitScript(() => { (window as unknown as { __fifthsEvents: unknown[] }).__fifthsEvents = []; });
    // Singing lessons need a microphone; a steady hum lets them run (questions are skipped).
    if (level.type === 'acoustic' && level.acousticKind !== undefined && !['same_diff', 'beating', 'higher_lower', 'consonance'].includes(level.acousticKind)) await fakeMic(page, 196);
    await openApp(page, `/?start=${level.id}`);
    await pastIntro(page);
    const done = page.getByRole('button', { name: /done for today/ });
    const skipVoiceCheck = page.getByRole('button', { name: /skip for now/i });
    const startLesson = page.getByRole('button', { name: /start the lesson/i }); // singing lessons, after the intro
    let lastId = '';
    for (let n = 0; n < QUESTIONS; n++) {
      const moved = await expect
        .poll(async () => {
          if (await skipVoiceCheck.isVisible().catch(() => false)) await skipVoiceCheck.click().catch(() => {});
          if (await startLesson.isVisible().catch(() => false)) await startLesson.click().catch(() => {});
          const q = await page.evaluate(() => (window as unknown as { __fifthsQuestion: Q }).__fifthsQuestion);
          return (await done.isVisible()) || (q?.id ?? lastId) !== lastId;
        }, { timeout: 30_000 })
        .toBe(true)
        .then(() => true, () => false);
      if (process.env.AUDIT_DEBUG) console.log('M', n, moved, await done.isVisible());
      if (!moved || (await done.isVisible())) break;
      const q = (await page.evaluate(() => (window as unknown as { __fifthsQuestion: Q }).__fifthsQuestion))!;
      if (process.env.AUDIT_DEBUG) console.log('Q', n, q.id, q.responseMode, JSON.stringify(await page.getByRole('button').allInnerTexts()));
      lastId = q.id;
      await page.waitForTimeout(1500);
      if (q.responseMode === 'select' || !q.responseMode) {
        await page.keyboard.press('1');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(700);
        if (await page.getByText(/That was|actually/).first().isVisible().catch(() => false)) await page.keyboard.press('Enter');
      } else {
        const skip = page.getByRole('button', { name: /skip question|^skip$/i }).first();
        if (!(await skip.isVisible({ timeout: 8000 }).catch(() => false)) && !(await skip.waitFor({ timeout: 8000 }).then(() => true, () => false))) break;
        await skip.click();
        await page.waitForTimeout(800);
        await page.keyboard.press('Enter'); // past the feedback, as after any wrong answer
      }
    }
    // Leave, so the last question's trace is sent too.
    if (!(await done.isVisible())) await page.getByRole('button', { name: /back|exit|close/i }).first().click().catch(() => {});
    await page.waitForTimeout(800);

    const traces = (await page.evaluate(() => (window as unknown as { __fifthsEvents: Ev[] }).__fifthsEvents))
      .filter((e) => e.event === 'question_trace').map((e) => e.trace as Trace);
    const findings = traces.map((t, i) => {
      const outside: string[] = [];
      if (t.key) {
        const tonic = NAMES.indexOf(t.key.tonic);
        const scale = t.key.scale === 'natural_minor' ? MINOR : MAJOR;
        const inKey = new Set(scale.map((s) => (tonic + s) % 12));
        for (const h of t.heard.filter((x) => x.phase === 'question' && x.instrument !== 'chime' && x.instrument !== 'drone')) {
          for (const note of h.notes) {
            const pc = pcOf(note);
            if (pc !== null && !inKey.has(pc) && !outside.includes(note)) outside.push(note);
          }
        }
      }
      return { q: i + 1, key: t.key ? `${t.key.tonic} ${t.key.scale}` : null, item: t.asked.item, problems: t.check.problems, outsideKey: outside };
    });
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/${level.id}.json`, JSON.stringify({ lesson: level.id, name: level.name, type: level.type, traces: traces.length, findings }, null, 1));
    const flagged = findings.filter((f) => f.problems.length || f.outsideKey.length);
    console.log(`${level.id}: ${traces.length} traces, ${findings.filter((f) => f.problems.length).length} music-check problems, ${findings.filter((f) => f.outsideKey.length).length} with notes outside the key`);
    expect(traces.length, `${level.id} produced no traces`).toBeGreaterThan(0);
    expect(flagged.filter((f) => f.problems.length), JSON.stringify(flagged)).toEqual([]);
  });
}
