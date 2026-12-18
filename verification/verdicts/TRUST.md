Verdict: PASS
Task: TRUST
Run: 20261218T020357Z
Commit: 01cd9cd1915034935eda81c2a9c84e550d8b7a10
Independent: yes

| Criterion | Result | Evidence |
|---|---|---|
| D1 | MET | verdict.json shows task TRUST, the same full commit, dirty false, mode full, verdict PASS, all five steps ok (rules, typecheck, unit, mutate, e2e) and corrections ok (20 checked, 0 problems). unit.log and unit-results.json show 759 passed, 0 failed and 0 skipped, including "each criterion requires its own row and exact evidence token", "missing or duplicate registered criteria fail even when all supplied rows say MET (C01)", "registered evidence types must be cited in criterion rows and backed by passing steps (D1/D7)", "a green rules stage cannot prove a nonexistent correction check" and "Checkpoint 3a signed happy path closes and rejects missing criterion…". The BLOCKED lines in unit.log are the expected rejections from that passing negative test. |
| D2 | MET | rules.log reports 595 files, 0 new violations, 5 baselined and 0 stale, so the baseline did not grow. rule-results.json covers docs-placement and agents-pointer. unit.log passes "pure core rejects bare and prefixed Node builtins including literal import aliases", "pure core rejects Date calls with any arguments…", "computed clock calls and nonliteral import paths cannot bypass the core boundary", "computed destructuring and mutable aliases cannot hide a clock", "AST rules catch indirect I/O and impure imports in js/lib… (C06)" and "AST rules catch provider aliases, concatenated endpoints and prototype imports (C06)". |
| D3 | MET | unit.log passes "minute-level seeded fuzz (400 cases)… (C07)", "seeded fuzzing is deterministic across identical seeds (C07)", "recurrence expansion respects exceptions… across 100 seeds (C07)", "differential exact check… agree with independent reference (C08)", "independent reference detects moved pins, midnight overflow and bad recurrence…" and "independent reference rejects generated pair overlap…". unit-results.json has every entry passed. |
| D4 | MET | unit.log passes "two OS processes writing concurrently to a shared temp store lose zero updates (C11)", "two concurrent CAS writers… exactly one success and one CONFLICT (C11)", "paused live owner outlasts staleMs; three writers retain every acknowledged record (D4)", "SIGKILL before rename releases ownership for two racing recovery writers (D4)", "crash before rename preserves prior committed data… (C12)", "interrupted replaceAll keeps pre-replace snapshot intact… (C12)" and the two bounded-model tests (C10). |
| D5 | MET | playwright.json counts 21 expected, 0 unexpected, 0 skipped and 0 flaky. e2e.log shows 21 passed. In J17/checks.json, a 390x844 calendar is contained while a seeded 1200px overflow fails. J7/checks.json shows a 390px title staying inside its hour in both tabs. J1/checks.json shows the post-restart DOM id and slot equal to items.json on disk. J10b/checks.json covers 1280, 1024 and 390 widths. I opened J7/two-tabs-390.png, J17/03-month-narrow.png and J17/04-day-narrow.png, and they show contained layouts. |
| D6 | MET | typecheck.log says "ok (typecheck)". unit.log passes "project tsconfig passes no-emit checkJs without emitting files (C04/C05)", "a minute/date mismatch fails checkJs type checking (C04)", "checked constructors validate minutes, durations and dates at runtime (C04)", "docError rejects malformed item, availability and recurrence payloads at the persistence boundary (C05)" and "nested stored shapes reject every malformed field (D6)". |
| D7 | MET | mutate.log reports 15 of 15 mutants killed (9 scheduling, 6 gate), including corrections-skipped-reject and greedy-generated-overlap. unit.log passes "verifyCorrections rejects skipped or failed unit tests (C02)", "repository correction-checks registry matches verification/corrections.md one to one (C02)", "every declared mutant matches live source and alters it cleanly (C09)" and "an unrelated exit, crash or skipped control cannot kill a mutant". verdict.json corrections checked 20, matching rows C1–C20 in corrections.md. |
| J0 | MET | J0/checks.json has 5 checks, all ok: stored at 14:00, dragged to 16:00, deferred to 2026-12-19 with "Low energy", left today's view, no console errors. |
| J1 | MET | J1/checks.json has 7 checks, all ok: items.json has the task before and after the restart, post-restart DOM id and slot equal the file, daily snapshot exists. I opened J1/02-after-restart.png, and the task shows at 10:00. |
| J2 | MET | J2/checks.json has 15 checks, all ok: 3 pursuits, URLs verbatim, edit saved, review traced, discard records "discarded". |
| J3 | MET | J3/checks.json has 18 checks, all ok, and matches verdict.json. |
| J4 | MET | J4/checks.json has 16 checks, all ok, and matches verdict.json. |
| J5 | MET | J5/checks.json has 19 checks, all ok, and matches verdict.json. |
| J6 | MET | J6/checks.json has 33 checks, all ok: KPIs and every filter combination equal the files, and at 390px there is no sideways page scroll. I opened J6/01-overview.png and J6/04-narrow.png. |
| J7 | MET | J7/checks.json has 24 checks, all ok: one record per period, two-tab single claim, 390px containment, check-in Apply/Undo, D7 interrupted Apply recovery, no note text in any brief trace. I opened J7/03-evening.png and J7/two-tabs-390.png. |
| J8 | MET | J8/checks.json has 7 checks, all ok, and matches verdict.json. |
| J9 | MET | J9/checks.json has 13 checks, all ok: defaults and switches persisted, note consent opt-in and opt-out work, mobile page fits, typed deletions are separate. I opened J9/01-defaults.png and J9/02-mobile.png. |
| J10 | MET | J10/checks.json has 12 checks, all ok: the red check is marked as coming from the user's edit, the override is stored in availability.json, the moved block is stored pinned, and the trace has edited true. |
| J10b | MET | J10b/checks.json has 10 checks, all ok: the ✕ removes a block at 1280, 1024 and 390, the keyboard works, and an Inbox drop or a past hour changes nothing. I opened J10b/01-add-mode-1280.png and J10b/03-add-mode-390.png. |
| J11 | MET | J11/checks.json has 11 checks, all ok, and matches verdict.json. |
| J12 | MET | J12/checks.json has 14 checks, all ok, and matches verdict.json. |
| J12b | MET | J12b/checks.json has 16 checks, all ok. The nested validator ok false is the expected first-answer detail. |
| J13 | MET | J13/checks.json has 13 checks, all ok: preview counts match the file, round trip is equal, re-import adds 0, REPLACE leaves a snapshot, malformed prerequisites show a named error, the prerequisite chain stays on disk (C20). I opened J13/02-preview.png, J13/04-invalid-prerequisites.png and J13/05-prerequisites-merged.png. |
| J14 | MET | J14/checks.json has 8 checks, all ok, and matches verdict.json. |
| J15 | MET | J15/checks.json has 10 checks, all ok, and matches verdict.json. |
| J16 | MET | J16/checks.json has 17 checks, all ok, and matches verdict.json. |
| J17 | MET | J17/checks.json has 4 checks, all ok: the edited record keeps date 2026-12-16 and slot 10 on disk, the mobile calendar is contained while the seeded overflow fails, Day opens the same saved id. I opened J17/01-edit-calendar-task.png, J17/02-month.png, J17/03-month-narrow.png and J17/04-day-narrow.png. |
| J18 | MET | J18/checks.json has 6 checks, all ok, and matches verdict.json. |

Defects and limitations (none blocks this grade):
- In J6/04-narrow.png, the Goals table's Pace column is cut off at its right edge inside its panel ("behind", "on trac"). The page itself does not scroll sideways, and J6/checks.json passes, but the column is not fully readable at 390px without scrolling inside the table.
- J17/checks.json "calendar edit kept the date and time on disk" asserts only date and slot. The renamed title is proven another way: the spec looks the record up by its new title and checks it is visible after reload. No check states the title outright.
- In J7/two-tabs-390.png, the brief text for the unbroken test title wraps inside its card, and the Day block truncates the title with an ellipsis. Both are acceptable containment.
- verification/runs/ is untracked in the working tree. verdict.json records dirty false for the verified commit, and the run directory is the evidence output itself.
- This grades local readiness only. Hosted CI checks, publication and human approval have not happened yet and are not claimed.

<!-- daybook-ed25519: Qgd4e7rFFQJZTezzjzzAAjMxI48js4HiR0CXx80rCbQnG2xUCo1t2o2K60xVtKW3/An++hmQsSbq5frzgUsmDA== -->
