// E2E journeys (Rule 2: use it like a user). Real server, temp data dir, the installed Chrome.
// LLM calls replay recorded answers (verification/journeys/replay) through the real gateway, so traces are real.
import { defineConfig } from '@playwright/test';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Keys for E2E_LIVE=1 come from your gitignored .env when present; a variable set in the shell wins.
if (existsSync(join(import.meta.dirname, '.env'))) process.loadEnvFile(join(import.meta.dirname, '.env'));
const PORT = Number(process.env.E2E_PORT ?? 4318);
const DATA_DIR = process.env.DAYBOOK_DATA_DIR ?? mkdtempSync(join(tmpdir(), 'daybook-e2e-'));
process.env.DAYBOOK_DATA_DIR = DATA_DIR;
// E2E_LIVE=1 (keys loaded): journeys call the live models instead of the recordings.
const REPLAY = process.env.E2E_LIVE === '1' ? {} : { DAYBOOK_LLM_REPLAY: join(import.meta.dirname, 'verification/journeys/replay') };

export default defineConfig({
  testDir: 'verification/journeys',
  testMatch: '*.spec.mjs',
  workers: 1,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: `${process.env.RUN_DIR ?? 'test-results'}/playwright.json` }]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'chrome', headless: true, viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Shanghai' },
  webServer: { command: 'node server/main.mjs', url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false, env: { DAYBOOK_PORT: String(PORT), DAYBOOK_DATA_DIR: DATA_DIR, DAYBOOK_CASES_DIR: join(DATA_DIR, 'cases'), ...REPLAY } },
});
