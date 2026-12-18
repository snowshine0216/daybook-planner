// IPC-controlled real writer; only the fixture's own process is ever paused/killed.
import { createFsStore } from '../../server/store-fs.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, id, hold] = process.argv.slice(2);
const store = createFsStore({
  dir, today: () => '2026-12-17',
  lockOpts: { staleMs: 20, timeoutMs: 3000, retryMs: 2 },
  onWriteStage: (stage) => {
    if (stage !== 'before-rename' || hold !== 'hold') return;
    process.send({ stage: 'held' });
    // A synchronous pause models a stopped/blocked owner with no heartbeats.
    const gate = `${dir}/resume-${id}`;
    while (true) {
      try { if (readFileSync(gate, 'utf8') === 'go') break; } catch {}
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  },
});
process.send({ stage: 'attempting' });
await store.put('items', { id });
writeFileSync(`${dir}/ack-${id}`, 'ack');
process.send({ stage: 'ack' });
process.disconnect();
