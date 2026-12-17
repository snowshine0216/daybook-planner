# Spec Delta: Minute-Level Scheduling, Free Time Settings, Recurring Habits & Task Copy/Repeat

Status: **IMPLEMENTED** (Approved 2026-12-16; Independent Grade PASS `verification/verdicts/V2.md` @ `1b8d510`, verify `20261216T122427Z`) · Date: 2026-12-16 · Base spec: `docs/SPEC.md` (APPROVED v2) · Tasks: `tasks/plan-scheduling-v2.md`

## 1. Objective

Fix four real-world usability gaps discovered when using Daybook on an actual week:
1. **Minute-level time slots:** tasks, timelines, free time, intake, scheduling and Coach support minutes instead of whole hours only.
2. **Visible Free Time settings:** users can view and edit their weekly free time and daily cap directly in **Settings** and on **Plan** *before* clicking **Arrange my week**, rather than discovering a hidden grid mode afterwards.
3. **Recurring / daily pursuits:** "Every day read 30 min" or "每日百词斩" is understood as a recurring habit and scheduled on **every matching day** in the 7-day horizon instead of once for the whole year.
4. **Task copy/paste & recurrence:** users can duplicate or `Cmd/Ctrl+C` → `Cmd/Ctrl+V` tasks across Day/Week and set repeat rules on any task with "This only" vs "This & future" editing/deletion.

**Success:** Snow sets her weekly free time once, pastes a mix of deadline videos and "Every day ... 30 min" habits, sees minute-level blocks placed on every matching day within her free time, can adjust times to exact minutes, copy/paste or repeat any task, and every existing test, journey and eval suite stays green.

## 2. Capability Map & Build Order

| Module id | Responsibility | Depends on |
|---|---|---|
| `minute-slots` | Pure minute helpers (`startMin`, `durationMin`), quick-add minute parsing, Edit dialog exact-minute + 5-min pickers, Day 15-min snap drag/resize & minute layout, Week/Month/Card labels, Coach proposal minute support | — |
| `free-time-ui` | `"HH:MM"` availability windows (backward-compatible with `[fromHour, toHour]`), date-range free-time schedules (`ranges[]`), configurable visible timeline hours (`dayStartHour`–`dayEndHour`), **Settings → Free time & daily cap** editor, **Plan** pre-arrange Free Time summary & editor, proposal grid save prompt | `minute-slots` |
| `recurring-pursuits` | Recurring pursuit model (`scheduleType`, `recurrence`, optional `deadline`), Intake `intake@2`, 15-min + recurring Scheduler (`schedule@3`, validator, greedy fallback, Plan grid), Progress/Briefs/Coach/Plan-IO integration, new eval cases + re-locked `evals/gold.lock` | `minute-slots`, `free-time-ui` |
| `task-copy-repeat` | Task Duplicate button (card & Edit dialog), `Cmd/Ctrl+C` & `Cmd/Ctrl+V` on Day/Week, `recurrences` collection + rolling materialized instances (`seriesId`, `occurrenceDate`), "This only" vs "This & future" edit/delete, Settings wipe integration, refreshed `verification/feature-map.md` & journeys | `minute-slots` |

Build order: `minute-slots` → `free-time-ui` → `recurring-pursuits` (and `task-copy-repeat`, which can run in parallel after `minute-slots`) → evals + `verification/feature-map.md` + full verification.

## 3. Current Behavior vs New Behavior

### 3.1 `minute-slots` (Base: `docs/SPEC.md` §2.4, `CLAUDE.md` Code rules)
- **Current:** `item.slot` is integer `0–23`, `item.hours` is integer `1–12`; quick-add only accepts `@14` / `@9-12`; Day timeline rows are 1 hour; resize snaps to 1 hour.
- **New:**
  - **Additive item fields:** `startMin` (`0..1439`, exact integer minute) and `durationMin` (`5..720`, clamped so `startMin + durationMin <= 1440`).
  - **Backward compatibility:**
    - Reading legacy `{ slot: 14, hours: 2 }` yields `startMin = 840`, `durationMin = 120`.
    - Writing a timed item also keeps `slot: Math.floor(startMin / 60)` (integer `0–23`) and `hours: round(durationMin / 60, 2)` (e.g. `0.5` for 30m, `0.25` for 15m) so hour summaries (`progress.js`, `overview.js`, `stats.js`) sum accurately.
  - **Quick-add (`js/lib/quickadd.js`):** supports `@14`, `@9:30`, `@9:30-10:00`, `@9:30-11`, `@14:15 45m`, `@14 30m`, `@9:30 1.5h`, `@9:30 1h30m`. Omitting duration defaults to `60m` (preserves `@14` → 1h).
  - **Edit task dialog (`index.html`, `js/app/dialogs.js`):** start time uses `<input type="time" step="60">` with a 5-min quick-pick list (plus "Any time" clear); duration offers 5-min preset options (`15m`, `20m`, `25m`, `30m`, `45m`, `1h`, `1h 15m`, `1h 30m`, …) plus an exact-minutes input (`5..720`, clamped to midnight).
  - **Day timeline (`js/views/day.js`, `js/lib/timeline.js`, `js/io/drag.js`, `js/io/resize.js`):**
    - Each hour spans 4 × 15-min drop/snap zones (`00`, `15`, `30`, `45`); exact-minute items render proportionally at their true start/end and display exact `HH:MM–HH:MM` labels.
    - Drag-and-drop onto the Day timeline snaps to **15-minute slots**; bottom-edge resize snaps in **15-minute increments** (min 15m).
    - Short blocks (`< 45m`) use a compact single-line layout so titles and buttons never clip.
  - **Week / Month / Cards / Coach:**
    - Cards and chips display `HH:MM` (or `HH:MM–HH:MM` when spanning).
    - Coach proposals (`js/lib/proposals.js`) accept optional `startMin` / `time` (`"HH:MM"`) and `durationMin` (or `hours`) while remaining backward-compatible with legacy integer `slot`/`hours`.

### 3.2 `free-time-ui` (Base: `docs/SPEC.md` §4 `scheduler`, §6 Manual editing)
- **Current:** Default availability (`Mon–Fri 07–08, 19–22; Sat–Sun 09–12, 14–18`) is invisible until after clicking **Arrange my week**, editable only in the proposal grid's `Free time` mode, and unsaved edits are lost on Accept if the user doesn't separately click "Save as my weekly template". Visible timeline hours are hardcoded (`06:00–22:00` in Day, `06:00–24:00` in Plan grid).
- **New:**
  - **Window format (backward-compatible):** availability windows accept both legacy hour pairs `[7, 8]` and `"HH:MM"` pairs `["07:30", "09:00"]` (15-min aligned in the UI and scheduler; unambiguous vs integers).
  - **Date-range free-time schedules (additive `ranges[]`):**
    - `availability` (`id: 'availability'`) gains an optional `ranges: [{ id, label, from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', byDay }]` list.
    - Precedence in `windowsFor(input, date)`: (1) exact single-date `overrides[date]`, (2) last matching `ranges` entry where `from <= date <= to`, (3) default weekly `byDay` (or legacy `weekday`/`weekend`).
    - In the Free Time editor (in **Settings** and on **Plan**), an **"Apply to"** selector lets the user target: **Default weekly schedule (all weeks)**, **This week**, or a **Custom date range (`From`–`To`, with optional label)**, and view/edit/remove saved date ranges.
  - **Visible timeline hours (`settings` record `{ id: 'display', dayStartHour, dayEndHour }`):**
    - Configurable start & end hours (default `06:00–22:00`, selectable `00:00–24:00` with `start < end`) in the same **Free time & schedule display** section.
    - Applied to Day view timeline, Plan proposal grid, and Coach hour bounds. Tasks placed outside the visible range still auto-expand the Day view so nothing is hidden.
  - **Settings → Free time & schedule display:** dedicated section in **Settings** (`js/views/settings.js`) with the "Apply to" scope, Mon–Sun `"HH:MM"` windows (add/remove/edit per day, quick "Apply Mon to weekdays" & "Apply Sat to weekend"), **Max hours a day** (`0.5h`–`12h` in 0.25h steps), and **Visible timeline hours**. Saves immediately to `availability` and `settings`.
  - **Plan tab pre-arrange bar:** inside "Next 7 days" *above* **Arrange my week**, show a readable summary of the active free time (noting active date range or `(default)` if never saved) and an **Edit free time** button opening the same editor before arranging.
  - **Proposal grid Free time mode:** continues to support per-date overrides for the 7-day proposal; if unsaved free-time edits exist when clicking Accept, persist the per-week override automatically so edits are never silently dropped.

### 3.3 `recurring-pursuits` (Base: `docs/SPEC.md` §4 `pursuits`/`scheduler`, §7 Evals)
- **Current:** Pursuits only model one-off total `effortHours` + mandatory `deadline`. Intake maps "Every day read 30 min" to a one-off pursuit with `deadline: null` (blocked until the user adds a fake deadline), and the scheduler places a single 1h block for the entire week.
- **New:**
  - **Additive pursuit fields (`js/lib/pursuits.js`):**
    - `scheduleType`: `'one_off'` (default when omitted) | `'recurring'`.
    - `recurrence` (when `recurring`): `{ cadence: 'daily' | 'weekdays' | 'days' | 'weekly', days?: number[], timesPerWeek?: number, sessionMinutes: number }` (`sessionMinutes` multiple of 15, `15..720`).
    - `deadline`: optional (`null` valid with no warning) for `recurring` pursuits; if provided, acts as the end date.
    - One-off pursuits also accept `effortMinutes` / fractional `effortHours` and `minSessionMinutes` / `maxSessionMinutes` (15-min increments, e.g. `0.5h` = `30m`), while staying backward-compatible with integer hours.
  - **Intake (`js/lib/intake.js`, `intake@2`):**
    - Recognizes daily / weekday / N-times-per-week language (EN & 中文, e.g. "Every day", "每日", "每天", "每周3次") and emits `scheduleType: 'recurring'`, `recurrence`, and `deadline: null` (unless an end date is stated).
    - Maps mentioned durations ("30 min", "半小时") to 15-min `sessionMinutes` (`30`); notes any rounding (e.g. 20 min → 30 min or 15 min) in `assumptions`.
    - Draft review table and Pursuits table (`js/views/plan.js`) display and edit `One-off` vs `Recurring` (cadence + session minutes + optional end date) and show weekly completion (e.g. `2/7 days this week`) for recurring pursuits.
  - **Scheduler (`js/lib/schedule.js`, `js/lib/greedy.js`, `js/lib/plan-flow.js`, `schedule@3`):**
    - Operates on **15-minute slots** internally (`startMin`, `durationMin`; LLM JSON supports `{ pursuitId, date, start: "09:30", minutes: 30 }` AND legacy `{ pursuitId, date, slot: 9, hours: 1 }`).
    - For `daily` / `weekdays` / `days` pursuits: computes required dates in `[start, start+days-1]` (up to optional `deadline`, excluding dates that already have a linked block for that pursuit). `validateSchedule` enforces:
      - at most 1 block per required date, exact `sessionMinutes` duration, inside free time, no overlaps, within daily cap;
      - every required date is either placed or accounted for in `unscheduled` (with date/minutes/reason);
      - `gaveUp` witness catches any skipped day that `greedySchedule` can fit.
    - For `weekly` (`timesPerWeek: N`): places up to `N` blocks on **distinct dates** per week slice (accounting for blocks already placed earlier that week).
    - `greedySchedule` places recurring pursuits across their required dates alongside one-off pursuits in 15-min slots.
  - **Proposal grid (`js/views/plan-grid.js`):** renders 15-min positioned blocks, supports 15-min drag snap and `−`/`+` 15-min resize.
  - **Downstream integration:** `plan-io` (`daybook.plan/v1`) preserves additive fields losslessly; `progress.js`, `context.js` (Coach), `brief-facts.js` and `overview.js` handle fractional hours / recurring pursuits cleanly.

### 3.4 `task-copy-repeat`
- **Current:** No duplicate/copy/paste on tasks; no task recurrence.
- **New:**
  - **Duplicate & Copy/Paste:**
    - **Card quick-action & Edit dialog "Duplicate" button:** creates a fresh open copy (clearing `doneAt`, `defers`, `seriesId`, `occurrenceDate`) with Undo toast.
    - **Keyboard `Cmd/Ctrl+C` & `Cmd/Ctrl+V` on Day/Week:** focusing/selecting a task card and pressing `Cmd/Ctrl+C` stores it in the in-app clipboard (ignored when typing in an input/textarea or when text is selected); `Cmd/Ctrl+V` pastes an open copy onto the active day (and focused/hovered slot if any) with Undo toast.
  - **Task Recurrence (`recurrences` collection):**
    - Add `'recurrences'` to `COLLECTIONS` in `server/collections.mjs` (and include in Settings "Reset the planner" wipe with trash snapshot).
    - Rule shape: `{ id, title, category, notes, startMin, durationMin, rule: { cadence: 'daily' | 'weekdays' | 'weekly' | 'days', days?: number[], endDate?: string|null }, startDate, exceptions: string[], createdAt, updatedAt }`.
    - Materialized instances in `items` carry additive `seriesId` and `occurrenceDate` (`YYYY-MM-DD`). Instances are materialized on rule save and lazily when viewing periods ahead (rolling 60-day window or viewed month, skipping `exceptions` and existing `(seriesId, occurrenceDate)` items).
    - Completing or deferring a single instance touches only that item.
    - Editing or deleting an item with `seriesId` prompts: **"This occurrence only"** vs **"This and future occurrences"** (deleting "This only" records `occurrenceDate` in `series.exceptions`; "This & future" updates the rule / removes open future instances while preserving past & completed items).

## 4. Success Criteria

1. **Minute-level tasks:** Adding `Read book @9:30-10:00` via quick-add or setting `09:07` / `25m` in Edit dialog saves exact `startMin`/`durationMin`, renders accurately on Day/Week/Month, and Day drag/resize snaps cleanly to 15-min intervals.
2. **Visible Free Time & time spans:** Opening Settings or Plan (with empty `availability.json`) shows current free time and lets the user edit & save weekly `"HH:MM"` windows, apply them to default / this week / a custom date range (`From`–`To`), set daily cap, and configure visible timeline hours (`dayStartHour`–`dayEndHour`) *before* clicking Arrange; reloading preserves them, Day/Plan grids reflect the visible hours, and Arrange strictly respects date-range and weekly windows.
3. **Daily / recurring pursuits:** Pasting Snow's real input (`2 deadline videos + 4 "Every day ... 30 min" habits`) into Plan Intake produces 2 one-off pursuits and 4 recurring pursuits (no fake deadline warning), and clicking Arrange schedules each daily habit on **every matching free day** of the 7-day horizon in 30-min (or configured 15-min) blocks, passing all validator checks.
4. **Copy/paste & task repeat:** Duplicate button and `Cmd/Ctrl+C` → `Cmd/Ctrl+V` create an independent open copy with Undo; setting a task to repeat Daily/Weekdays/Weekly generates instances across days, checking one off leaves others open, and editing/deleting supports both "This only" and "This & future".
5. **Backward compatibility & quality gates:**
   - All existing `data/*.json` files and `daybook.plan/v1` exports load and round-trip without migration breakage.
   - All 68 existing eval cases pass unchanged; new minute-level and recurring cases are added to `intake` and `schedule` suites and locked in `evals/gold.lock` in a dedicated commit.
   - `npm test`, `npm run check` (0 new rule violations), and `npm run verify` (existing J0–J14 + new J15 & J16 journeys) all pass.
   - `verification/corrections.md` records `C6` with deterministic checks, and `verification/feature-map.md` is updated for `/create-verification-skill`.

## 5. Commands, Structure & Testing Strategy

- **Commands:** `npm test` · `npm run check` · `npm run e2e` · `npm run verify` · `npm run eval -- --suite intake,schedule --models qwen,deepseek --repeats 3` (re-lock: `node evals/make-cases.mjs --lock-only`).
- **Structure:** Pure time/recurrence logic in `js/lib/` (`time.js`, `recurrence.js`, plus updates to existing modules; every module < 200 lines, functions < 20 lines). Server collection addition in `server/collections.mjs`. Tests mirror source under `tests/lib/` and `tests/app/`. New journeys `verification/journeys/j15-minutes-copy-repeat.spec.mjs` and `j16-freetime-recurring-plan.spec.mjs`.
- **Testing:** Strict TDD (failing unit tests first for every validator, greedy, parser, recurrence and copy-paste rule), Playwright E2E journeys checking files on disk, plus fresh-context grading per `CLAUDE.md` Rules 1–5.

## 6. Boundaries

- **Always:** Follow `CLAUDE.md` code rules (<200 lines/module, <20 lines/function, pure `js/lib/`, zero direct LLM calls outside gateway), keep old whole-hour data valid, add `C6` to `verification/corrections.md`, commit `evals/gold.lock` separately from app code.
- **Ask first:** Any new dependency, destructive schema migration, modifying existing 68 eval gold cases, or pushing/merging to `origin`.
- **Never:** Modify or delete user's personal `data/` during tests/journeys (always use temp data dirs), weaken existing tests/rules, or commit secrets.

## 7. Out of Scope (Deferred)

- **Yearly / monthly-on-Nth-weekday RRULE** (e.g. "2nd Tuesday of every month") — deferred to keep recurrence rules simple and reliable.
- **Roadmap breakdown (`roadmap.breakdown`) generating recurring pursuits** — roadmaps remain milestone/project-based; recurring habits live in Plan pursuits (can be linked to a goal manually).
- **Sub-15-minute AI scheduling** (e.g. LLM placing 12-minute blocks at `09:07`) — manual tasks support exact minutes, while AI scheduling stays on clean 15-minute slots.
- **Native OS clipboard (`navigator.clipboard`)** — copy/paste uses an in-app task clipboard so it works reliably offline without browser permission prompts.

## 8. Open Questions / Defaults to Confirm

1. **Daily cap & recurring habits:** By default, recurring pursuit blocks **count toward `Max hours a day`** (so if your cap is 4h and daily habits use 1.5h, one-off pursuits get the remaining 2.5h). Confirm this, or should recurring habits sit outside the daily cap?
2. **Existing `data/pursuits.json`:** Your current local `data/` has the 4 "每日..." pursuits saved as one-off `1h` pursuits. We will NOT touch your `data/` automatically; once shipped, you can either edit those 4 rows to `Recurring → Daily` or re-paste them. Confirm?
