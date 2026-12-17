// J12 recording source: the 2-goal roadmap the journey pastes, and the exact "Break it down" request the app sends for it
// (fresh data: default free time, cap 3, fixed clock 2026-12-16). Re-record (live, needs keys): node scripts/record-replay.mjs j12-breakdown
// The match is the first goal line, so the repair request (which repeats the roadmap) gets the same answer in replay.
import { buildBreakdownMessages, BREAKDOWN_VERSION } from '../../../js/lib/roadmap-prompt.js';
import { roadmapCtx } from '../../../js/app/roadmap-actions.js';
import { TODAY } from './j3-arrange.source.mjs';

export const ROADMAP = `## Goal 1 (J12): Ship a RAG demo by 2027-02-28 (~5h/week)
- Dec: read "Designing Data-Intensive Applications" ch.1-3 (8h)
- Jan: build the retrieval pipeline (16h)
- Feb: evaluation + write-up (14h)

## 目标 2 (J12): 跑步 10 公里 by 2027-01-31 (~3h/week)
- 12 月: 每周跑 3 次，每次 40 分钟
- 1 月: 加长到 10 公里`;

export const ctx = roadmapCtx({ today: TODAY, availability: [], planCap: 3 });
export const job = 'roadmap.breakdown';
export const model = 'deepseek-flash';
export const promptVersion = BREAKDOWN_VERSION;
export const messages = buildBreakdownMessages(ROADMAP, ctx);
export const match = 'Goal 1 (J12): Ship a RAG demo';
