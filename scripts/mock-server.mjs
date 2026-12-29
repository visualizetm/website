/* Fixture backed HTTP server (Prompt 15). Serves a built dist/ directory with
 * the SPA fallback and answers every admin API from scripts/audit-fixtures.mjs,
 * signed in, so tools that cannot use Playwright route mocks (Lighthouse) see
 * the same screens the audits see. Never touches a database.
 *
 *   DIST=dist PORT=4350 node scripts/mock-server.mjs
 *   MOCK_DELAY=300 node scripts/mock-server.mjs        # slow every admin GET
 *   MOCK_HOST=admin node scripts/mock-server.mjs       # also send the admin host headers (CSP) from vercel.json
 */
import http from 'node:http';
import { computeAnalytics } from '../src/lib/analytics.js';
import { REVIEW_TOKEN, REVIEW_RESOLVE, PORTAL_TOKEN, PORTAL_RESOLVE } from './audit-fixtures.mjs';
import { reviewQueue, whenOf } from '../src/lib/plannerView.js';
import { newYorkDay, weekOf } from '../src/shared/portalNeeds.js';
import { gzipSync } from 'node:zlib';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { emailHandler, unsubscribeHandler } from './audit-fixtures.mjs';
import { PAYLOADS, docsStore, docsHandler, leads, orders, sets, lists, publicConceptSet, projects, posts, suggestions, plannerPayload, plannerPublic, plannerPublicSuggestion, SHOWCASE_CLIENTS, SHOWCASE_PAYLOAD } from './audit-fixtures.mjs';

const DIST = resolve(process.env.DIST || 'dist');
const PORT = Number(process.env.PORT || 4350);
const DELAY = Number(process.env.MOCK_DELAY || 0);
// Site Prompt 4, Part 5: forces /api/showcase to answer as if no client has
// ever published, for the "empty landing" Lighthouse and layout pass on Home.
const SHOWCASE_EMPTY = !!process.env.MOCK_SHOWCASE_EMPTY;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json' };

/* Production (Vercel) compresses text and serves /assets immutable; the server does the same so
 * Lighthouse measures the app, not the lack of a CDN. Admin host headers from vercel.json apply too. */
const VERCEL = JSON.parse(readFileSync(resolve('vercel.json'), 'utf8'));
const adminHeaders = (VERCEL.headers || []).filter(h => (h.has || []).some(c => c.type === 'host')).flatMap(h => h.headers).reduce((o, h) => ({ ...o, [h.key]: h.value }), {});
const commonHeaders = (VERCEL.headers || []).filter(h => !(h.has || []).length && !(h.missing || []).length).flatMap(h => h.headers).reduce((o, h) => ({ ...o, [h.key]: h.value }), {});
let currentReq = null;
const send = (res, status, body, type = 'application/json; charset=utf-8', extra = {}) => {
  const text = /^(text\/|application\/(json|javascript|manifest))/.test(type);
  const gzip = text && /gzip/.test(currentReq?.headers['accept-encoding'] || '');
  const out = gzip ? gzipSync(Buffer.from(body)) : body;
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': type.startsWith('application/json') ? 'no-store' : 'public, max-age=3600', ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}), ...commonHeaders, ...(process.env.MOCK_HOST === 'admin' ? adminHeaders : {}), ...extra });
  res.end(out);
};
const json = (res, data, status = 200) => send(res, status, JSON.stringify(data));

const DOCS_STORE = docsStore();
let currentBody = '';
function api(req, res, url) {
  const p = url.pathname; const m = req.method;
  const get = (name) => setTimeout(() => json(res, PAYLOADS[name]()), m === 'GET' ? DELAY : 0);
  if (p === '/api/admin/session') return json(res, { authed: true });
  if (p === '/api/admin/login' || p === '/api/admin/logout') return json(res, { ok: true });
  if (p === '/api/admin/log') return json(res, { ok: true, items: [] });
  if (p === '/api/admin/send-email') return json(res, { ok: true, sentAt: new Date().toISOString() });
  if (p === '/api/push-key') return json(res, { key: null });
  if (p.startsWith('/api/admin/submissions')) return m === 'GET' ? (url.searchParams.get('deleted') === '1' ? json(res, { items: [] }) : get('submissions')) : json(res, { ok: true });
  if (p.startsWith('/api/admin/settings')) return m === 'GET' ? get('settings') : json(res, { ok: true });
  if (p.startsWith('/api/admin/email/')) { let b = {}; try { b = JSON.parse(currentBody || '{}'); } catch { /* empty */ } const out = emailHandler(m, p.split('/').pop(), Object.fromEntries(url.searchParams.entries()), b); return json(res, out.body, out.status); }
  if (p === '/api/unsubscribe') { let b = {}; try { b = JSON.parse(currentBody || '{}'); } catch { /* empty */ } const out = unsubscribeHandler(m, Object.fromEntries(url.searchParams.entries()), b); return json(res, out.body, out.status); }
  if (p.startsWith('/api/admin/stripe')) return get('stripe');
  if (p.startsWith('/api/admin/calendly')) return get('calendly');
  if (p.startsWith('/api/admin/call-leads')) return m === 'GET' ? (url.searchParams.get('deleted') === '1' ? json(res, { items: [] }) : get('leads')) : json(res, { ok: true, item: { ...leads[0], _id: 'LNEW' } });
  if (p.startsWith('/api/admin/orders')) return m === 'GET' ? get('orders') : json(res, { ok: true, created: 2, item: { ...orders[0], _id: 'ONEW' } });
  if (p.startsWith('/api/admin/docs')) {
    const q = Object.fromEntries(url.searchParams.entries());
    let b = {}; try { b = JSON.parse(currentBody || '{}'); } catch { /* empty */ }
    const out = docsHandler(DOCS_STORE, m, q, b);
    return setTimeout(() => json(res, out.body, out.status), m === 'GET' ? DELAY : 0);
  }
  if (p.startsWith('/api/admin/suggestions')) return m === 'GET' ? json(res, { items: suggestions }) : json(res, { ok: true });
  if (p.startsWith('/api/admin/concept-packs')) return get('packs');
  if (p.startsWith('/api/admin/concept-sets')) return m === 'GET' ? get('sets') : json(res, { ok: true, item: { ...sets[0], _id: 'SNEW' } });
  if (p === '/api/portal') { const token = url.searchParams.get('token') || ''; if (token !== PORTAL_TOKEN) return json(res, { error: 'not found' }, 404); return json(res, m === 'POST' ? { unlock: '' } : PORTAL_RESOLVE); }
  if (p === '/api/review') { const token = url.searchParams.get('token') || ''; if (token !== REVIEW_TOKEN) return json(res, { error: 'not found' }, 404); return json(res, m === 'POST' ? { ok: true } : REVIEW_RESOLVE); }
  if (p.startsWith('/api/admin/analytics')) return json(res, computeAnalytics(leads, projects, { range: url.searchParams.get('range') || 'month' }));
  if (p.startsWith('/api/admin/lists')) return m === 'GET' ? get('lists') : json(res, { ok: true, item: { ...lists[1], _id: 'LSNEW' } });
  /* The public concepts page (Concepts rebuild), so Lighthouse and the scene
     audit see the fixture set by its token. Reads only; a POST answers ok. */
  if (p === '/api/concepts') {
    const token = url.searchParams.get('token') || '';
    const s = sets.find(x => x.token === token && !x.archived && x.status !== 'draft');
    if (!s) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'not found' })); }
    if (m === 'POST') return json(res, { ok: true, status: s.status });
    res.setHeader('Cache-Control', 'no-store');
    return json(res, publicConceptSet(s));
  }
  if (p.startsWith('/api/admin/projects')) return m === 'GET' ? get('projects') : json(res, { ok: true, item: { ...projects[0], _id: 'PNEW' } });
  if (p === '/api/showcase') {
    if (SHOWCASE_EMPTY) return json(res, { clients: [], landing: { logoStrip: [], work: [], testimonials: [], stats: {} } });
    const slug = url.searchParams.get('slug');
    if (!slug) return json(res, SHOWCASE_PAYLOAD);
    const client = SHOWCASE_CLIENTS.find(c => c.slug === slug);
    return client ? json(res, client) : json(res, { error: 'not found' }, 404);
  }
  /* The client facing planner (planner prompt 3), so Lighthouse measures a
     real month rather than the not-active page. biz (the query, or a write's
     body), ?post= and the two lists past the month's edge answer the way
     api/planner.js does. */
  if (p === '/api/planner') {
    const token = url.searchParams.get('token') || '';
    const home = token ? leads.find(l => l.planner?.token === token || l.portal?.token === token) : null;
    let sent = {}; try { sent = JSON.parse(currentBody || '{}') || {}; } catch { /* empty */ }
    const biz = url.searchParams.get('biz') || (m === 'POST' ? sent.biz : '') || '';
    const lead = !home || !biz || biz === home._id ? home : leads.find(l => l._id === biz && l.portal?.homeId === home._id && l.portal?.shown === true);
    if (!lead?.planner?.enabled || lead.portal?.modules?.planner === 'off') return json(res, { error: 'not found' }, 404);
    if (m === 'POST') return json(res, { ok: true, suggestion: plannerPublicSuggestion({ _id: 'SGmock', leadId: lead._id, kind: 'post', subject: 'An idea', goal: 'other', status: 'new', createdAt: new Date().toISOString() }) });
    const today = newYorkDay(Date.now());
    const mine = posts.filter(x => String(x.leadId) === String(lead._id) && !x.deleted && !x.archived);
    const month = url.searchParams.get('month') || mine.find(x => String(x._id) === url.searchParams.get('post'))?.month || today.slice(0, 7);
    const all = mine.map(plannerPublic); const noon = Date.parse(`${today}T17:00:00Z`); const from = weekOf(newYorkDay(noon - 864e5)).fromKey; const to = newYorkDay(noon + 45 * 864e5);
    return json(res, { ...plannerPayload(lead, month, posts, suggestions), waiting: reviewQueue(all), near: all.filter(x => whenOf(x) >= from && whenOf(x) <= to).sort((a, b) => whenOf(a).localeCompare(whenOf(b))) });
  }
  if (p === '/api/submissions') return json(res, { ok: true, id: 'subMock' });
  return json(res, { error: 'not mocked' }, 404);
}

const server = http.createServer((req, res) => {
  currentReq = req;
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => { currentBody = Buffer.concat(chunks).toString('utf8'); api(req, res, url); });
    return;
  }
  let file = join(DIST, decodeURIComponent(url.pathname));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  const ext = extname(file);
  const type = TYPES[ext] || 'application/octet-stream';
  const headers = ext === '.html' ? { 'Cache-Control': 'no-cache' } : url.pathname.startsWith('/assets/') ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {};
  if (url.pathname === '/sw.js') headers['Service-Worker-Allowed'] = '/';
  try { send(res, 200, readFileSync(file), type, headers); } catch { send(res, 404, 'not found', 'text/plain'); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`mock server: ${DIST} on http://127.0.0.1:${PORT}`));
