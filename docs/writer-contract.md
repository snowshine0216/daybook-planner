# Daybook Writer Contract (D4 / C10–C12)

## Supported multi-writer topology

Daybook supports concurrent local writers sharing one `DAYBOOK_DATA_DIR` (the HTTP server `server/main.mjs` and local CLI commands such as `scripts/brief.mjs`).

## Contract guarantees

1. **Cross-process exclusion (`server/fs-lock.mjs`)**: Every mutating operation (`put`, `remove`, `clear`, `replaceAll`, `clearAll`, `snapshot`) acquires an atomic directory lock (`<dir>/.data.lock`) before reading state and releases it only after the atomic rename completes (or fails).
2. **Stale lock recovery**: Each lock records `{ pid, at }` in `.data.lock/owner.json`. If a process crashes while holding the lock, the next writer detects that `pid` is no longer alive (via `process.kill(pid, 0) === ESRCH`) or that the lock has exceeded `staleMs`, reclaims the lock safely, and retries. If a live writer holds the lock past `timeoutMs`, the caller fails explicitly with `code: 'LOCK_TIMEOUT'`.
3. **Visible conflicts (optimistic CAS)**: Concurrent updates to the same document with `{ ifUpdated }` serialize through the lock. The first writer commits; the second reads the new stamp and receives `code: 'CONFLICT'` (HTTP 409) instead of silently overwriting.
4. **Atomic durable writes**: Every collection file is written to `<file>.<uuid>.tmp` with `wx`, flushed via `fh.sync()`, closed, and atomically replaced with `rename()`. A crash before `rename()` leaves the prior committed file intact and retry is safe.
5. **No silent wipe**: Corrupt JSON or non-array collection files fail loudly instead of returning `[]`.

## Explored bounds and residual risks

- **Bounded model (`tests/server/writer-model.test.mjs`)**: Exhaustively explores 2 concurrent writers across read, disjoint write, same-doc CAS write, `replaceAll`, crash-before-rename, and crash-while-holding-lock up to 6 steps. Reproduces the exact lost-update counterexample on the unlocked model (`W1.read -> W2.read -> W1.write -> W2.write`) and verifies zero lost acknowledged disjoint writes, visible CAS conflict, and intact recovery on the locked model.
- **Integration & recovery (`tests/server/store-concurrency.test.mjs`, `tests/server/store-recovery.test.mjs`)**: Verifies two live OS processes writing concurrently, synchronized CAS conflicts, crash before `sync`/`rename`, dead-PID stale lock reclamation, and interrupted `replaceAll` snapshots — exclusively in disposable temp directories.
- **Residual risks**: Blind writes without `ifUpdated` to the *same* document ID remain last-writer-wins by design. Directory-level `fsync` after `rename` is not guaranteed across all filesystems on sudden power loss. Manual external edits to `data/*.json` outside `createFsStore` bypass `.data.lock`.
