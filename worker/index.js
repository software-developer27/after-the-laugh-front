// Cloudflare Worker for the site: the pages are static files in public/ (ASSETS); three small routes write to or read the KV list (COUNTS).
import { go } from './go.js';
import { feedback } from './feedback.js';
import { stats } from './stats.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/go') return go(request, env);
    if (pathname === '/api/feedback') return feedback(request, env);
    if (pathname === '/api/stats') return stats(request, env);
    if (pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
