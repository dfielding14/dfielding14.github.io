import { Buffer } from 'node:buffer';
import { createHash, timingSafeEqual } from 'node:crypto';

const documents = new Map([
  ['DBF_CV.pdf', 'Full CV'],
  ['DBF_CV_nopubs.pdf', 'CV without publications']
]);

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
};

function shouldLog(request) {
  const h = request.headers;
  return request.method === 'GET' && !h.has('Range') &&
    h.get('DNT') !== '1' && h.get('Sec-GPC') !== '1' &&
    !/prefetch|prerender|preview/i.test([h.get('Purpose'), h.get('Sec-Purpose'), h.get('X-Purpose')].join(' ')) &&
    !/bot|crawler|spider|headlesschrome|facebookexternalhit|slack-imgproxy/i.test(h.get('User-Agent') || '');
}

async function record(store, document, cf) {
  const minute = Math.floor(Date.now() / 60000);
  // KV lists keys in ascending order. Reverse the minute so the latest page comes first.
  const key = `cv:${999999999 - minute}:${crypto.randomUUID()}`;
  await store.put(key, '', {
    expirationTtl: 90 * 86400,
    metadata: {
      minute, document,
      city: cf?.city?.slice(0, 60) || '',
      region: (cf?.regionCode || cf?.region || '').slice(0, 50),
      country: cf?.country?.slice(0, 2) || '',
      network: cf?.asOrganization?.slice(0, 110) || ''
    }
  });
}

function authorized(request, hash) {
  const auth = request.headers.get('Authorization');
  if (!auth || !hash || !/^[0-9a-f]{64}$/.test(hash)) return false;
  const digest = createHash('sha256').update(auth).digest();
  return timingSafeEqual(digest, Buffer.from(hash, 'hex'));
}

const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
});

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function row({ metadata: event }) {
  const location = [event.city, event.region, event.country].filter(Boolean).join(', ');
  return `<tr>
    <td>${eastern.format(event.minute * 60000)}</td>
    <td>${escapeText(location || 'Unknown')}</td>
    <td>${escapeText(event.network || 'Unknown')}</td>
    <td>${documents.get(event.document)}</td>
  </tr>`;
}

async function activity(request, env, cursor) {
  if (!authorized(request, env.ACTIVITY_AUTH_SHA256)) {
    return new Response('Sign in to view CV activity.', {
      status: 401, headers: { ...headers, 'WWW-Authenticate': 'Basic realm="CV activity"' }
    });
  }
  const page = await env.ACTIVITY.list({ prefix: 'cv:', limit: 100, cursor: cursor || undefined });
  const older = page.list_complete ? '' : `<a href="?cursor=${encodeURIComponent(page.cursor)}">Older requests →</a>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CV activity · DBF</title>
<style>
  body{font:16px/1.5 system-ui,sans-serif;color:#17212a;background:white;max-width:1120px;margin:0 auto;padding:6vh 5vw}
  header,nav{display:flex;align-items:center;justify-content:space-between;gap:1em}
  header{border-bottom:1px solid #d4dfe5;padding-bottom:1em}
  h1{font-size:clamp(2rem,5vw,3.25rem);letter-spacing:-.045em;margin:1em 0 0}
  a,strong{color:#006699;font-weight:600} a{text-underline-offset:4px}
  p,small,th{color:#475b69} p{margin:.4em 0 2.2em} small{font-size:.9rem}
  table{border-collapse:collapse;text-align:left;width:100%;font-size:.94rem}
  th,td{padding:1em .8em;border-bottom:1px solid #dce4e8;vertical-align:top;overflow-wrap:anywhere}
  th{background:#f2f6f8;font-size:.85rem} td:first-child{font-variant-numeric:tabular-nums}
  nav{margin:1.4em 0} footer{max-width:72ch}
  @media(max-width:720px){
    thead{position:absolute;display:block;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)} tr,td{display:block}
    tr{border-top:1px solid #d4dfe5;padding:.9em 0} td{border:none;padding:.08em 0}
    td:first-child{font-weight:600} td:nth-child(2)::before{content:'Approx. '}
    td:nth-child(3)::before{content:'Network · '} td:last-child{color:#006699}
  }
</style></head>
<body><header><strong>DBF</strong><small>Private activity log</small></header>
<main><h1>CV activity</h1>
<p>Last 90 days · Eastern time · Newest first</p>
<table><thead><tr><th>Requested</th><th>Approximate location</th><th>Network operator</th><th>Document</th></tr></thead>
<tbody>${page.keys.map(row).join('') || '<tr><td colspan="4">No requests to show.</td></tr>'}</tbody></table>
<nav><a href="/activity">${cursor ? 'Latest requests' : 'Refresh'}</a>${older}</nav>
<footer><small>A request can come from a person or an automated preview. The network operator may be a university, internet provider, or VPN. These details cannot identify a reader or confirm that the PDF was saved. New requests can take a minute or more to appear.</small></footer>
</main></body></html>`;
  return new Response(html, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') {
      url.protocol = 'https:';
      return new Response(null, { status: 308, headers: { ...headers, Location: url.href } });
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    if (url.pathname === '/activity') {
      return activity(request, env, url.searchParams.get('cursor'));
    }
    const document = url.pathname.slice('/files/'.length);
    if (!url.pathname.startsWith('/files/') || !documents.has(document)) {
      return new Response('Not found', { status: 404, headers });
    }
    if (shouldLog(request)) {
      // A failed log write must never prevent a download.
      ctx.waitUntil(record(env.ACTIVITY, document, request.cf).catch(() => {}));
    }
    return new Response(null, {
      status: 302,
      headers: { ...headers, Location: 'https://dfielding14.github.io' + url.pathname }
    });
  }
};
