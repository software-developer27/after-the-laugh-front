// Run from the site folder with: node --test   (Node 22; no packages needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { APP_ADDRESS } from '../worker/go.js';
import { parseName, tally } from '../worker/stats.js';

function fakeKV(names = []) {
  const store = new Map(names.map((n) => [n, '']));
  const puts = [];
  return {
    puts, store,
    gets: 0,
    async put(key, value, opts) { puts.push({ key, value, opts }); store.set(key, value); },
    async get() { this.gets++; return null; },
    async list({ prefix, cursor }) {
      const all = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = all.slice(start, start + 2); // small pages, to test paging
      const next = start + 2;
      return { keys: page.map((name) => ({ name })), list_complete: next >= all.length, cursor: next >= all.length ? undefined : String(next) };
    },
  };
}
const assets = { fetch: async (r) => new Response(`asset ${new URL(r.url).pathname}`) };
const call = (url, init, env) => worker.fetch(new Request(`https://site.test${url}`, init), env);
const browser = { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' };

test('/api/go?to=app counts the tap and opens the app with a 302', async () => {
  const kv = fakeKV();
  const r = await call('/api/go?to=app', { headers: browser }, { COUNTS: kv, ASSETS: assets });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('Location'), APP_ADDRESS);
  assert.equal(kv.puts.length, 1);
  assert.match(kv.puts[0].key, /^click:app:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z:[a-z0-9]{4}$/);
  assert.equal(kv.puts[0].value, '');
  assert.equal(kv.puts[0].opts.expirationTtl, 400 * 86400);
});

test('/api/go skips bots and prefetching, but still opens the app; unknown targets go home', async () => {
  const kv = fakeKV();
  const env = { COUNTS: kv, ASSETS: assets };
  for (const headers of [{ 'User-Agent': 'WhatsApp/2.23' }, { 'User-Agent': 'Googlebot/2.1' }, { ...browser, 'Sec-Purpose': 'prefetch;prerender' }, { ...browser, Purpose: 'prefetch' }]) {
    const r = await call('/api/go?to=app', { headers }, env);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('Location'), APP_ADDRESS);
  }
  assert.equal(kv.puts.length, 0);
  const r = await call('/api/go?to=https://evil.example', { headers: browser }, env);
  assert.equal(r.headers.get('Location'), 'https://site.test/');
  assert.equal(kv.puts.length, 0);
  // Without a KV list the app still opens.
  assert.equal((await call('/api/go?to=app', { headers: browser }, { ASSETS: assets })).status, 302);
});

function form(fields) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return { method: 'POST', body: f };
}

test('/api/feedback stores the answers once, with no name or email, and goes to /thanks/ (303)', async () => {
  const kv = fakeKV();
  const r = await call('/api/feedback', form({ helped: 'alittle', reached: 'firstaid', better: '  More cards\u0007 please  ', consent: 'yes', website: '' }), { COUNTS: kv, ASSETS: assets });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('Location'), '/thanks/');
  assert.equal(kv.puts.length, 1);
  assert.match(kv.puts[0].key, /^feedback:\d{4}-\d\d-\d\dT[\d:.]+Z:[a-z0-9]{4}$/);
  assert.deepEqual(JSON.parse(kv.puts[0].value), { helped: 'alittle', reached: 'firstaid', better: 'More cards please', source: 'site' });
  assert.equal(kv.puts[0].opts.expirationTtl, 400 * 86400);
});

test('/api/feedback: honeypot stores nothing; missing answer, missing consent or a made-up value is refused; text is capped', async () => {
  const kv = fakeKV();
  const env = { COUNTS: kv, ASSETS: assets };
  const hp = await call('/api/feedback', form({ helped: 'yes', consent: 'yes', website: 'http://spam' }), env);
  assert.equal(hp.status, 303);
  assert.equal(kv.puts.length, 0);
  assert.equal((await call('/api/feedback', form({ consent: 'yes' }), env)).status, 400);
  assert.equal((await call('/api/feedback', form({ helped: 'yes' }), env)).status, 400);
  assert.equal((await call('/api/feedback', form({ helped: 'hacked', consent: 'yes' }), env)).status, 400);
  assert.equal((await call('/api/feedback', form({ helped: 'yes', reached: 'moon', consent: 'yes' }), env)).status, 400);
  assert.equal(kv.puts.length, 0);
  await call('/api/feedback', form({ helped: 'yes', consent: 'yes', better: 'x'.repeat(2000) }), env);
  assert.equal(JSON.parse(kv.puts[0].value).better.length, 500);
  assert.equal((await call('/api/feedback', { method: 'GET' }, env)).status, 405);
});

test('/api/feedback says clearly when the KV list is not connected, and stores nothing', async () => {
  const r = await call('/api/feedback', form({ helped: 'yes', consent: 'yes' }), { ASSETS: assets });
  assert.equal(r.status, 503);
  assert.match(await r.text(), /storage is not connected\. Nothing was stored/);
});

test('stats: entry names with colons in the time are read correctly', () => {
  assert.deepEqual(parseName('app:firstaid:2026-12-17T21:10:00.000Z:ab12'), { group: 'app:firstaid', time: '2026-12-17T21:10:00.000Z' });
  assert.deepEqual(parseName('click:app:2026-12-17T21:10:00.000Z:zz99'), { group: 'click:app', time: '2026-12-17T21:10:00.000Z' });
  assert.deepEqual(parseName('feedback:2026-12-17T21:10:00.000Z:a1b2'), { group: 'feedback', time: '2026-12-17T21:10:00.000Z' });
  assert.equal(parseName('email:someone@example.com'), null);
  const now = new Date('2026-12-17T20:00:00Z'); // 21:00 in Ljubljana
  const r = tally([
    'app:started:2026-12-17T08:00:00.000Z:aaaa', 'app:started:2026-12-16T23:30:00.000Z:bbbb', // 00:30 on 17 Dec in Ljubljana: today there, not in UTC
    'app:started:2026-12-12T10:00:00.000Z:cccc', 'app:started:2026-11-01T10:00:00.000Z:dddd',
  ], now);
  assert.deepEqual(r['app:started'], { all: 4, week: 3, today: 2 });
});

test('/api/stats: needs STATS_KEY, refuses a wrong key, and reads names only (never values)', async () => {
  const kv = fakeKV([
    'click:app:2026-12-17T08:00:00.000Z:a001', 'click:app:2026-12-17T09:00:00.000Z:a002', 'click:app:2026-12-17T09:30:00.000Z:a003', 'click:app:2026-12-17T10:00:00.000Z:a004',
    'app:started:2026-12-17T08:01:00.000Z:b001', 'app:started:2026-12-17T09:01:00.000Z:b002',
    'app:firstaid:2026-12-17T08:20:00.000Z:c001',
    'feedback:2026-12-17T08:30:00.000Z:d001',
  ]);
  assert.equal((await call('/api/stats?key=x', {}, { COUNTS: kv, ASSETS: assets })).status, 503);
  const env = { COUNTS: kv, ASSETS: assets, STATS_KEY: 'correct horse' };
  assert.equal((await call('/api/stats?key=wrong', {}, env)).status, 403);
  assert.equal((await call('/api/stats', {}, env)).status, 403);
  const r = await call(`/api/stats?key=${encodeURIComponent('correct horse')}`, {}, env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  const html = await r.text();
  assert.match(html, /Tapped &quot;Open the workbook&quot; on this site<\/th><td>4<\/td>/);
  assert.match(html, /Started \(ticked the three boxes\)<\/th><td>2<\/td><td>\d<\/td><td>\d<\/td><td>50%<\/td>/);
  assert.match(html, /Finished first aid<\/th><td>1<\/td><td>\d<\/td><td>\d<\/td><td>50%<\/td>/);
  assert.match(html, /Sent feedback<\/th><td>1<\/td>/);
  assert.equal(kv.gets, 0, 'no values read');
});

test('other /api/ addresses are 404; pages come from the static files', async () => {
  const env = { COUNTS: fakeKV(), ASSETS: assets };
  assert.equal((await call('/api/count?e=started', { method: 'POST' }, env)).status, 404);
  assert.equal(await (await call('/privacy/', {}, env)).text(), 'asset /privacy/');
});
