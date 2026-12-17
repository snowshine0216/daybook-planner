# Writer and document-boundary audit repair

Scope: Phase 3 audit D4, D6 and C08, against `0a8ca3d`. The approved repair preserves collection schemas and JSON storage, uses Node 24 built-ins only, and exercises temporary synthetic stores offline.

## Writer ownership (D4 / C10–C12)

The directory lock expired after 15 seconds even when its owner was alive. A paused writer could therefore overwrite another writer's acknowledged record; release could also remove a replacement owner's lock. Time and PID checks cannot safely arbitrate this protocol.

`server/fs-lock.mjs` now holds a SQLite `BEGIN IMMEDIATE` transaction in `.data-lock.sqlite` throughout the JSON read/change/rename operation. The connection has zero synchronous busy timeout; bounded asynchronous retries keep same-process writers progressing. SQLite's local OS lock remains held during pauses and is released on connection close or process death. There is no reclaim/delete step. A wait timeout reports `LOCK_TIMEOUT` without entering the task or changing ownership. `staleMs` is retained as an ignored compatibility option.

The persistent SQLite file contains no planner documents. Never delete or replace it while clients are running. All cooperating writers must use the repaired implementation and a local filesystem: stop the old server and CLI writers before upgrading. Old directory metadata is no longer consulted. Mixed old/new clients and network filesystems are outside this guarantee.

`tests/server/store-ownership.test.mjs` uses real subprocesses, an IPC-observed pause before rename, and a 20ms injected legacy expiry. The owner stays blocked longer than expiry while two contenders start. Every acknowledged ID survives. A separate test kills the owner with SIGKILL before rename, races two recovery writers, and preserves their records plus the prior committed record. Timeout and task-exception controls verify connection cleanup. Existing concurrent CAS, disjoint writes, snapshot and interrupted-replace tests remain in place. Multi-collection replace is still sequential, with a pre-replace recovery snapshot; this repair does not make it an all-or-nothing transaction.

## Nested document shapes (D6)

`server/document-shapes.mjs` checks weekday window lists, date overrides, ranges, recurrence rules, weekday lists, end dates and exceptions. Recurrence timing uses the same checked item boundary. Both HTTP PUT and direct file-store PUT validate before changing a collection. Invalid documents are rejected explicitly; existing malformed on-disk records are not silently rewritten or discarded.

`tests/server/document-shapes.test.mjs` provides known-good records consumed by the real readers and a malformed-field matrix, plus byte-for-byte persistence checks. `tests/server/api.test.mjs` checks HTTP 400 and unchanged disk contents for the two original audit examples.

## Feasible scheduler controls (C08)

The independent exact enumerator now requires zero unscheduled work on its small feasible controls, and checks placed plus remaining minutes per pursuit in every case. These controls do not claim optimality for arbitrary greedy inputs. A disposable always-unscheduled stub passed the original reference tests and fails the repaired tests at `feasible control must place every minute`; the real scheduler passes.

## Verification

Focused checks: `node --test tests/server/store-ownership.test.mjs tests/server/store-concurrency.test.mjs tests/server/store-recovery.test.mjs tests/server/document-shapes.test.mjs tests/server/collections.test.mjs tests/server/api.test.mjs tests/lib/schedule-reference.test.mjs`.

Full deterministic stages and independent grading remain separate. See the coordinator's final integrated run for closure evidence.
