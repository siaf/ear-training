import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The simulated learner (e2e/sim/): one long run in Chromium against the same local servers
// as the browser tests, so nothing reaches production. Not part of npm run test:e2e.
export default defineConfig({
  ...base,
  testDir: './e2e/sim',
  testMatch: '**/*.sim.ts',
  fullyParallel: true,
  workers: Number(process.env.SIM_WORKERS ?? 4),
  projects: [base.projects![0]],
});
