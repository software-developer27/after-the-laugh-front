// /api/stats?key=<STATS_KEY>: your numbers. Reads entry names only, never values, so no feedback text is shown here.
import { esc, page } from './shared.js';

export const TIME_ZONE = 'Europe/Ljubljana'; // whose "today" the page shows
export const APP_WORDS = ['started', 'firstaid', 'checkin1', 'checkin2', 'followup1', 'followup2', 'closed', 'daily', 'card', 'steps'];
const LABEL = {
  'click:app': 'Tapped "Open the workbook" on this site',
  'app:started': 'Started (ticked the three boxes)', 'app:firstaid': 'Finished first aid', 'app:checkin1': 'Finished check-in 1',
  'app:checkin2': 'Finished check-in 2', 'app:followup1': 'Finished follow-up 1', 'app:followup2': 'Finished follow-up 2',
  'app:closed': 'Closed the course', 'app:daily': 'Finished a first daily writing', 'app:card': 'Finished a first short card',
  'app:steps': 'Planned a first step (Getting back to things)', feedback: 'Sent feedback',
};

/** Names look like app:firstaid:2026-12-17T21:10:00.000Z:ab12; the time holds colons, so the parts are taken from both ends. */
export function parseName(name) {
  const parts = name.split(':');
  if (parts[0] === 'feedback' && parts.length >= 3) return { group: 'feedback', time: parts.slice(1, -1).join(':') };
  if ((parts[0] === 'app' || parts[0] === 'click') && parts.length >= 4) return { group: `${parts[0]}:${parts[1]}`, time: parts.slice(2, -1).join(':') };
  return null;
}

async function names(kv, prefix) {
  const out = [];
  let cursor;
  do {
    const r = await kv.list({ prefix, cursor });
    for (const k of r.keys) out.push(k.name);
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return out;
}

const dayIn = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function tally(allNames, now = new Date()) {
  const today = dayIn(now);
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  const rows = {};
  for (const n of allNames) {
    const p = parseName(n);
    if (!p) continue;
    const t = Date.parse(p.time);
    if (Number.isNaN(t)) continue;
    const r = (rows[p.group] ??= { all: 0, week: 0, today: 0 });
    r.all++;
    if (t >= weekAgo) r.week++;
    if (dayIn(new Date(t)) === today) r.today++;
  }
  return rows;
}

const pct = (a, b) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');

function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function stats(request, env, now = new Date()) {
  if (!env.STATS_KEY) return page('Stats are off', '<p>Add a secret called <code>STATS_KEY</code> in Cloudflare (this site\'s project, Settings, Variables and secrets), then open this page again with <code>?key=</code> and your key.</p>', 503);
  const key = new URL(request.url).searchParams.get('key') ?? '';
  if (!same(key, env.STATS_KEY)) return page('Not found', '<p>This page needs the right key.</p>', 403);
  if (!env.COUNTS) return page('No storage', '<p>The KV list is not connected to this site, so there is nothing to count. Check Settings, Bindings: it should show COUNTS.</p>', 503);
  const all = [...(await names(env.COUNTS, 'click:')), ...(await names(env.COUNTS, 'app:')), ...(await names(env.COUNTS, 'feedback:'))];
  const rows = tally(all, now);
  const z = { all: 0, week: 0, today: 0 };
  const opened = rows['click:app'] ?? z;
  const started = rows['app:started'] ?? z;
  const order = ['click:app', ...APP_WORDS.map((w) => `app:${w}`), 'feedback'];
  const tr = (g) => {
    const r = rows[g] ?? z;
    const share = g === 'click:app' ? '' : g === 'app:started' ? pct(r.all, opened.all) : g === 'feedback' ? '' : pct(r.all, started.all);
    return `<tr><th scope="row">${esc(LABEL[g] ?? g)}</th><td>${r.all}</td><td>${r.week}</td><td>${r.today}</td><td>${share}</td></tr>`;
  };
  const body = `<p class="muted">Counts of steps, not people: nobody can be followed from one step to the next. Each person sends each step word once. Today is ${esc(dayIn(now))} (${esc(TIME_ZONE)}).</p>
<div class="table-wrap"><table class="stats"><thead><tr><th scope="col">What happened</th><th scope="col">All time</th><th scope="col">Last 7 days</th><th scope="col">Today</th><th scope="col">Share</th></tr></thead>
<tbody>${order.map(tr).join('')}</tbody></table></div>
<p class="muted">Share: "Started" is shown as a share of taps on "Open the workbook" (people can also open the app without the site, so it can go over 100%). Every later step is shown as a share of "Started".</p>
<p class="muted">Feedback answers are not shown here. Read them in Cloudflare: Storage &amp; Databases, KV, <code>afterlaugh-counts</code>, KV Pairs, search <code>feedback:</code>.</p>`;
  return page('Your numbers', body, 200, { 'X-Robots-Tag': 'noindex' });
}
