// Node --test custom reporter: records each leaf test's relative file, exact name and status as JSON.
import { relative } from 'node:path';

const statusOf = (e) => (e.data.skip ? 'skipped' : e.data.todo ? 'todo' : e.type === 'test:pass' ? 'passed' : 'failed');

const toRel = (file) => (file ? relative(process.cwd(), file).replaceAll('\\', '/') : '');

export default async function* jsonTestReporter(source) {
  const results = [];
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
    if (event.data.details?.type === 'suite') continue;
    results.push({ file: toRel(event.data.file), name: event.data.name, status: statusOf(event),
      ...(event.type === 'test:fail' ? { assertion: event.data.details?.error?.cause?.code === 'ERR_ASSERTION' } : {}) });
  }
  yield `${JSON.stringify(results, null, 2)}\n`;
}
