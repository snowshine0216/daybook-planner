Verdict: PASS
Task: TRUST
Run: 20261218T012946Z
Commit: 434bf964ea77f1aa561cbf4c07ee3e2c0baf4321
Independent: yes

| Criterion | Result | Evidence |
|---|---|---|
| D1 | MET | verdict.json and unit.log confirm it. verdict.json shows mode full, dirty false, the matching commit, all 5 steps ok, corrections ok with 20 checked and 0 problems, and all 21 required journeys ok. unit.log (759 pass, 0 fail, 0 skipped) runs "each criterion requires its own row and exact evidence token", "missing or duplicate registered criteria fail even when all supplied rows say MET (C01)", "verifyCorrections rejects skipped or failed unit tests (C02)" and "repository correction-checks registry matches verification/corrections.md one to one (C02)". |
| D2 | MET | rules.log and unit.log confirm it. rules.log reports 595 files, 0 new violations, 5 baselined and 0 stale, so the baseline did not grow. unit.log runs "AST rules catch indirect I/O and impure imports in js/lib (C06)", "computed clock calls and nonliteral import paths cannot bypass the core boundary", "pure core rejects bare and prefixed Node builtins including literal import aliases" and "provider calls are only allowed inside the gateway". |
| D3 | MET | unit.log and unit-results.json confirm it. They run "minute-level seeded fuzz (400 cases) … (C07)", "seeded fuzzing is deterministic across identical seeds (C07)", "differential exact check … agree with independent reference (C08)", "independent reference rejects generated pair overlap" and "greedy never introduces its own violations (500 random inputs)". All passed. |
| D4 | MET | unit.log confirms it. It runs "two OS processes writing concurrently to a shared temp store lose zero updates (C11)", "paused live owner outlasts staleMs; three writers retain every acknowledged record (D4)", "SIGKILL before rename releases ownership for two racing recovery writers (D4)", "crash before rename preserves prior committed data (C12)" and "bounded model finds lost-update counterexample unlocked and proves locked … safe (C10)". All passed. |
| D5 | MET | playwright.json (21 expected, 0 unexpected, 0 skipped, 0 flaky) and e2e.log (21 passed) confirm it. J17/checks.json contains "390x844 mobile calendar fits viewport and seeded 1200px overflow fails (C15)". J7/checks.json shows the long title staying inside its hour at 390px in both tabs. J1/checks.json shows the post-restart DOM id and slot matching items.json on disk. I visually inspected J17 03-month-narrow.png, J17 04-day-narrow.png and J7 two-tabs-390.png, and the calendar and titles are contained in all three. |
| D6 | MET | typecheck.log and unit.log confirm it. typecheck.log reports "ok (typecheck)". unit.log runs "project tsconfig passes no-emit checkJs without emitting files (C04/C05)", "a minute/date mismatch fails checkJs type checking (C04)", "checked constructors validate minutes, durations and dates at runtime (C04)" and "nested stored shapes reject every malformed field (D6)". |
| D7 | MET | mutate.log and unit.log confirm it. mutate.log reports 15 of 15 mutants killed, covering the scheduling and gate targets. unit.log runs "an unrelated exit, crash or skipped control cannot kill a mutant", "every declared mutant matches live source and alters it cleanly (C09)" and "verifyCorrections rejects unlinked ledger rows, failing rules and failed journeys (C02)". |
| J0 | MET | J0/checks.json has 5 checks, all ok. Slot 14 moved to 16 on disk, and the defer reason "Low energy" was recorded. |
| J1 | MET | J1/checks.json has 7 checks, all ok. items.json kept the task across the restart, the post-restart DOM id matches disk, and a snapshot exists. 02-after-restart.png shows the task still at 10:00. |
| J2 | MET | J2/checks.json has 15 checks, all ok. It covers 3 pursuits with verbatim URLs, the saved edit, the review trace and span, and discard. |
| J3 | MET | J3/checks.json has 18 checks, all ok. They cover arrange, accept, undo and keep. |
| J4 | MET | J4/checks.json has 16 checks, all ok. They cover notebook kinds and links shown in Notebook, Goals and Overview. |
| J5 | MET | J5/checks.json has 19 checks, all ok. They cover coach apply and undo, the refused delete and interrupted-undo recovery. |
| J6 | MET | J6/checks.json has 33 checks, all ok. KPIs and filters equal the data files. I inspected 04-narrow.png at 390px; see limitations. |
| J7 | MET | J7/checks.json has 24 checks, all ok. They cover one brief per period, the two-tab claim, 390px containment, check-in apply and undo, and the interrupted apply. I inspected the 04-sunday-checkin.png and two-tabs-390.png screenshots. |
| J8 | MET | J8/checks.json has 7 checks, all ok. "behind 2h" appears consistently, with numbers taken from the files. |
| J9 | MET | J9/checks.json has 13 checks, all ok. I inspected 02-mobile.png: Settings is legible at 390px and the typed-confirmation deletions are separate. |
| J10 | MET | J10/checks.json has 12 checks, all ok. It covers the busy-slot violation, the return to green, free time and accept. |
| J10b | MET | J10b/checks.json has 10 checks, all ok. The ✕ control works at 1280, 1024 and 390px, keyboard moves keep focus, and dropping on Inbox or a past hour changes nothing. I inspected 01-add-mode-1280.png and 03-add-mode-390.png. |
| J11 | MET | J11/checks.json has 11 checks, all ok. The pinned block is kept through regenerate. |
| J12 | MET | J12/checks.json has 14 checks, all ok. It covers the roadmap, the flagged month, the fix that turns it green and the next 7 days. |
| J12b | MET | J12b/checks.json has 16 checks, all ok. It covers the repair guard, options, user edits and the milestone tick. The single nested ok false is the rejected repair's validator detail, which is expected. |
| J13 | MET | J13/checks.json has 13 checks, all ok. It covers the round trip, the preview counts, re-import adding 0, the REPLACE snapshot, the invalid-prerequisites error and prerequisite chain merges (C20). I inspected 02-preview.png and 04-invalid-prerequisites.png. |
| J14 | MET | J14/checks.json has 8 checks, all ok. Trace totals equal the script's count, and the label is on disk. |
| J15 | MET | J15/checks.json has 10 checks, all ok. It covers minute slots, the 15-minute snap, copy and paste, and recurrence exceptions. |
| J16 | MET | J16/checks.json has 17 checks, all ok. It covers HH:MM free time, editing a saved range in place, and recurring daily blocks. |
| J17 | MET | J17/checks.json has 4 checks, all ok. The calendar edit persisted on disk, the 390px viewport containment check passes with its negative control, and Day opens the same record. I inspected the 02-month.png, 03-month-narrow.png and 04-day-narrow.png screenshots. |
| J18 | MET | J18/checks.json has 6 checks, all ok. Day, Week and Month reviews persist, and Recall opens the matching day. |

Defects and limitations:
- In J6 04-narrow.png (390px), the Goals table's Pace column is cut off at the right edge ("behind", "on trac"). This matches the intended behaviour where summary tables scroll inside their panel. The checks pass and the content can be reached, but it is a visual rough edge.
- In J10b 03-add-mode-390.png, block titles in the 7-column week grid wrap onto many short lines and are hard to read. They stay inside their blocks, and the ✕ controls stay on top.
- J7 shows the deliberately unbroken long title wrapping and truncating correctly. The brief text that failed its checks is shown as "left out", which is the intended behaviour.
- The unit.log lines marked "BLOCKED …" are the expected negative-case output of the Checkpoint 3a gate test, which passed. They are not failures.
- The existing verification/verdicts/TRUST.md is for an older run (20261217T115954Z, commit 5709be3) and was not reused.
- This grade covers local readiness only. Hosted CI checks, signing or publication of this verdict, and human approval have not happened yet and are not claimed here.

<!-- daybook-ed25519: RZUFdsIoLonFgxiObq3T2ExWVhy7qzJBJaHTYKehbbIerAC5W2LZVwvjx2wk66AIKcGPw3chhUrMhYou6EaADg== -->
