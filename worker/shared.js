// Small helpers shared by the site's routes.
export const TTL = 400 * 24 * 60 * 60; // 400 days, then Cloudflare deletes the entry

export function rand4() {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(b, (x) => (x % 36).toString(36)).join('');
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A plain page in the site's look, for messages the worker writes itself (errors, the stats page). */
export function page(title, body, status = 200, extraHeaders = {}) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · After the Laugh</title><link rel="stylesheet" href="/styles.css"><link rel="icon" href="/favicon.svg"></head>
<body><main class="page" id="main"><h1>${esc(title)}</h1>${body}<p><a href="/">Back to the start</a></p></main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders } });
}
