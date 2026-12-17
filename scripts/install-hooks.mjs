import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { git } from './gate-git.mjs';

const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).stdout.trim();
if (current && current !== '.githooks') throw new Error('Existing hooksPath must be integrated manually');
if (!current && existsSync(git('rev-parse', '--git-path', 'hooks/pre-push'))) throw new Error('Existing pre-push hook detected');
git('config', '--local', 'core.hooksPath', '.githooks');
console.log('Installed Daybook pre-push hook');
