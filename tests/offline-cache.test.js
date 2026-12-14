// REQ WB-1 (the web twin works offline once installed). Found missing by the 2026-12-14 review: nothing checked that the
// service worker's file list covers every file the page loads, so a new module or word list would work online and break offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const sw = read('sw.js');
const cached = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]);
const list = (dir, ext) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith(ext)).map((f) => dir + f);

test('every cached file exists', () => {
  const missing = cached.filter((f) => f !== './' && !existsSync(new URL(f, root)));
  assert.deepEqual(missing, []);
});

test('every module, translation file and word list the page loads is in the offline cache', () => {
  const loaded = [...list('src/', '.js'), ...list('i18n/', '.json'), ...[...read('src/app.js').matchAll(/'(vocab\/[\w-]+\.json)'/g)].map((m) => m[1]),
    'index.html', 'style.css', 'manifest.webmanifest'];
  assert.ok(loaded.includes('vocab/fsp_cases.json'), 'the vocab list is read from app.js');
  assert.deepEqual(loaded.filter((f) => !cached.includes(f)), []);
});

test('the cache name carries a version that can be bumped', () => {
  assert.match(sw, /const VERSION = 'v\d+';/);
  assert.match(sw, /const CACHE = `german-quiz-\$\{VERSION\}`;/);
});
