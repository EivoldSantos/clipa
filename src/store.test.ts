// Run: node src/store.test.ts   (uses Node's built-in SQLite)
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createStore, HISTORY_MAX_AGE_MS } from './store.ts';

const raw = new DatabaseSync(':memory:');
let clock = 1_000_000_000_000;
const store = createStore(
  {
    exec: (sql) => raw.exec(sql),
    run: (sql, params) => void raw.prepare(sql).run(...params),
    get: (sql, params) => (raw.prepare(sql).get(...params) as any) ?? null,
  },
  () => clock,
);

const link = 'https://vt.tiktok.com/ZSG6xqewH/';
assert.equal(store.wasDownloaded(link), false);
store.markDownloaded(link, '7710808766446456078');
assert.equal(store.wasDownloaded(link), true);
assert.equal(store.wasDownloaded('https://vt.tiktok.com/other/'), false);

// Re-downloading refreshes the timestamp instead of failing on the primary key.
clock += HISTORY_MAX_AGE_MS - 1000;
store.markDownloaded(link, '7710808766446456078');
clock += 2000;
assert.equal(store.wasDownloaded(link), true);

// Expired: invisible immediately, removed by purgeOld.
clock += HISTORY_MAX_AGE_MS;
assert.equal(store.wasDownloaded(link), false);
store.purgeOld();
assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM downloads').get() as any).n, 0);

assert.equal(store.getSetting('theme'), null);
store.setSetting('theme', 'dark');
store.setSetting('theme', 'light');
assert.equal(store.getSetting('theme'), 'light');

console.log('ok');
