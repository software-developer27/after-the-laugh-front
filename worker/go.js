// /api/go?to=<target>: count the tap, then open the target. Fixed values live here, not in the dashboard.
import { TTL, rand4 } from './shared.js';

// The app's address. If the app ever moves, change it here and push.
export const APP_ADDRESS = 'https://afterlaugh.paulatims.workers.dev/';

const TARGETS = { app: APP_ADDRESS };

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|slack|linkedin|embedly|headless|lighthouse|curl|wget|python|go-http|java\//i;
function isPrefetchOrBot(request) {
  const h = request.headers;
  const purpose = `${h.get('Sec-Purpose') ?? ''} ${h.get('Purpose') ?? ''} ${h.get('X-Purpose') ?? ''} ${h.get('X-Moz') ?? ''}`.toLowerCase();
  return /prefetch|prerender|preview/.test(purpose) || BOT.test(h.get('User-Agent') ?? '');
}

export async function go(request, env) {
  const to = new URL(request.url).searchParams.get('to') ?? '';
  const target = Object.hasOwn(TARGETS, to) ? TARGETS[to] : null;
  if (!target) return Response.redirect(new URL('/', request.url).toString(), 302);
  // Count only real taps; opening the app never waits on or fails because of counting.
  if (request.method === 'GET' && env.COUNTS && !isPrefetchOrBot(request)) {
    try { await env.COUNTS.put(`click:${to}:${new Date().toISOString()}:${rand4()}`, '', { expirationTtl: TTL }); } catch { /* still open the app */ }
  }
  return new Response(null, { status: 302, headers: { Location: target, 'Cache-Control': 'no-store' } });
}
