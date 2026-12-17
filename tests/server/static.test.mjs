import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStatic, contentType } from '../../server/static.mjs';

const ROOT = '/srv/app';

test('maps / to index.html and plain paths under the root', () => {
  assert.equal(resolveStatic(ROOT, '/'), '/srv/app/index.html');
  assert.equal(resolveStatic(ROOT, '/js/app.js?v=1'), '/srv/app/js/app.js');
  assert.equal(resolveStatic(ROOT, '/css/a%20b.css'), '/srv/app/css/a b.css');
});

test('refuses traversal, private folders and dotfiles', () => {
  ['/../etc/passwd', '/%2e%2e/secret', '/data/items.json', '/.git/config', '/server/main.mjs', '/.env', '/node_modules/x.js', '/tests/a.mjs']
    .forEach((p) => assert.equal(resolveStatic(ROOT, p), null, p));
});

test('content types for the files the app serves', () => {
  assert.equal(contentType('a.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('a.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('a.mjs'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('a.css'), 'text/css; charset=utf-8');
  assert.equal(contentType('a.png'), 'image/png');
  assert.equal(contentType('a.bin'), 'application/octet-stream');
});
