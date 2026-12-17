// POST /api/feedback: three short answers, no name, no email. Stored as feedback:<time>:<4 characters>.
import { TTL, page, rand4 } from './shared.js';

export const HELPED = ['yes', 'alittle', 'notreally', 'unsure'];
export const REACHED = ['stoppedearly', 'firstaid', 'checkins', 'followups'];
export const MAX_TEXT = 500;

const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, MAX_TEXT);

export async function feedback(request, env) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  let form;
  try { form = await request.formData(); } catch { return page('That did not work', '<p>The form could not be read. Please go back and try again.</p>', 400); }
  const thanks = new Response(null, { status: 303, headers: { Location: '/thanks/', 'Cache-Control': 'no-store' } });
  // Honeypot: people never see this field; programs that fill every field get a normal-looking answer and nothing is stored.
  if (clean(form.get('website'))) return thanks;
  const helped = String(form.get('helped') ?? '');
  const reached = String(form.get('reached') ?? '');
  const better = clean(form.get('better'));
  if (!HELPED.includes(helped)) return page('One answer is missing', '<p>Please go back and answer "Did the workbook help you?".</p>', 400);
  if (reached && !REACHED.includes(reached)) return page('That did not work', '<p>Please go back and pick one of the answers.</p>', 400);
  if (form.get('consent') !== 'yes') return page('Please tick the box', '<p>Your answers are only stored if you agree. Please go back and tick the box under the questions.</p>', 400);
  if (!env.COUNTS) return page('Not saved', '<p>Feedback cannot be saved right now, because the site\'s storage is not connected. Nothing was stored. Please try again later.</p>', 503);
  const value = JSON.stringify({ helped, reached: reached || null, better: better || null, source: 'site' });
  await env.COUNTS.put(`feedback:${new Date().toISOString()}:${rand4()}`, value, { expirationTtl: TTL });
  return thanks;
}
