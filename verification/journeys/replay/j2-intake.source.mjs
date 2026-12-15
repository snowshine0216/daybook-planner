// J2 recording source: what the journey types, and the exact request the app sends for it.
// Re-record (live, needs keys): node scripts/record-replay.mjs j2-intake
import { buildIntakeMessages, INTAKE_VERSION } from '../../../js/lib/intake.js';

export const TODAY = '2026-12-16';
export const TEXT = [
  '1. Finish reading Designing Data-Intensive Applications ch.1-3 by next Friday https://dataintensive.net/',
  '2. Karpathy makemore videos 1-2 (https://www.youtube.com/watch?v=PaCmpygFfXo), about 4 hours, before 12/21',
  '3. 学完 backtrader 入门教程 https://www.backtrader.com/docu/quickstart/quickstart/ 月底前',
].join('\n');
export const URLS = ['https://dataintensive.net/', 'https://www.youtube.com/watch?v=PaCmpygFfXo', 'https://www.backtrader.com/docu/quickstart/quickstart/'];

export const job = 'intake.parse';
export const model = 'deepseek-flash';
export const promptVersion = INTAKE_VERSION;
export const messages = buildIntakeMessages(TEXT, TODAY);
export const match = 'Karpathy makemore videos 1-2';
