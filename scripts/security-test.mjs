#!/usr/bin/env node
/* The guard that stays (docs/SECURITY-AUDIT.md, Part 8). Runs the real
 * handlers under api/ against an in memory MongoDB fake (the same trick
 * scripts/planner-endpoint-test.mjs uses: api/ is copied into a temp dir
 * inside the repo with _lib/mongo.js swapped) and asserts the things an
 * attacker with the public bundle would try:
 *
 *   - operator injection: { "$gt": "INJECT" } as slug, token, month, postId,
 *     id, ids, leadId, status, type, q, days, kind, eventId, and the login
 *     password, on every public and admin query, is refused or cast. The
 *     fake records every filter and update it is handed and the sentinel
 *     must appear in none of them; a fake that meets an operator it does not
 *     know throws, which the route wrapper turns into a 500, which fails.
 *   - a javascript: URL, a data: URL, a protocol relative URL and a URL with
 *     a newline in every image and link field store as '', while https://
 *     and a root relative path store unchanged
 *   - a <script> tag in every text field that reaches a public page is
 *     stored verbatim and comes back out of the public endpoints as a JSON
 *     string, never as HTML
 *   - the planner: a malformed token, a disabled planner's token, an unknown
 *     token and no token answer identical bytes; a cross client postId is
 *     that same answer; a revoked token stops on the next call
 *   - the admin guard: no cookie, a cookie signed with the wrong secret, and
 *     an expired cookie are 401; the login limiter locks the eleventh wrong
 *     password out and a right one after the window gets in
 *   - the form limiter and the field normaliser: the eleventh contact in an
 *     hour is 429, nested fields flatten to strings, and a reserved Web3Forms
 *     key in the fields never reaches the notification request
 *
 *   node scripts/security-test.mjs
 */
import { clientSignIn } from './client-signin.mjs';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpBase = path.join(repoRoot, '.tmp-verify');
fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'security-'));
const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });

let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };
const section = (t) => console.log(`\n${t}`);

/* ── The in-memory MongoDB fake ──────────────────────────────────────── */
const FAKE = fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8');
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), FAKE);

process.env.SESSION_SECRET = 'test-secret-not-real';
const TEST_PASSWORD = crypto.randomBytes(12).toString('hex'); // made up on each run: no file holds a password (docs/SECURITY-AUDIT.md, 15)
process.env.ADMIN_PASSWORD = TEST_PASSWORD;
process.env.WEB3FORMS_NOTIFY_KEY = 'w3f-test-key';
delete process.env.VERCEL;
delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY;

const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _log, _reset } = await load('_lib/mongo.js');
const showcase = (await load('showcase.js')).default;
const planner = (await load('planner.js')).default;
const appDoor = (await load('_routes/app-public.js')).handler;
const clientAppRoute = (await load('_routes/client-app.js')).handler;
const portalDoor = (await load('_routes/portal-public.js')).handler;
const clientSession = await load('_lib/clientSession.js');
const submissions = (await load('submissions.js')).default;
const login = (await load('admin/login.js')).default;
const adminIndex = (await load('admin/index.js')).default;
const routes = {};
for (const n of ['call-leads', 'submissions', 'posts', 'projects', 'concept-packs', 'concept-sets', 'orders', 'export', 'stripe-reconcile', 'settings', 'suggestions']) routes[n] = (await load(`_routes/${n}.js`)).handler;
const { signSession } = await load('_lib/auth.js');
const { rateKey } = await load('_lib/limit.js');

/* Capture every outbound fetch (the Web3Forms notification). */
const sent = [];
globalThis.fetch = async (url, init) => { sent.push({ url: String(url), body: JSON.parse(init?.body || '{}') }); return { ok: true, status: 200, json: async () => ({}) }; };

const fakeRes = () => ({ _status: 200, _json: null, _body: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = b; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; } });
/* The client app (client app job): the planner reads the client from the vz_client cookie, so a planner call with a token
 * signs that client in first (scripts/client-signin.mjs, through the real code door) and sends the cookie; { bare: true }
 * sends the token alone. The helper's own reads and writes are taken back out of the log, so every check below still sees
 * only what the planner itself did. */
const signIn = clientSignIn({ load, stores: _stores });
async function call(fn, method, { query = {}, body, headers = {}, url = '/api/x', bare = false } = {}) {
  let cookie = '';
  if (!bare && fn === planner && typeof query?.token === 'string') { const mark = _log.length; cookie = await signIn(query.token); _log.length = mark; }
  const req = { method, query, body, headers: { 'x-forwarded-for': headers.ip || '203.0.113.9', ...(cookie ? { cookie } : {}), ...headers }, url, socket: {} };
  const res = fakeRes();
  try { await fn(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; }
  return res;
}
const bytes = (res) => `${res._status} ${JSON.stringify(res._json ?? res._body)}`;

const SENTINEL = 'INJECT';
/* The sentinel may legitimately survive as a STRING (a note that says
 * "INJECT", a field stringified to '{"$gt":"INJECT"}'); what must never
 * happen is an object whose key starts with $ carrying it into a filter or
 * an update, because that is the operator MongoDB would run. */
const hasSentinel = (v) => {
  if (!v || typeof v !== 'object') return false;
  if (v instanceof RegExp) return v.source.includes(SENTINEL);
  if (Array.isArray(v)) return v.some(hasSentinel);
  for (const [k, x] of Object.entries(v)) {
    if (k.startsWith('$') && JSON.stringify(x, (kk, y) => (y instanceof RegExp ? y.source : y)).includes(SENTINEL)) return true;
    if (hasSentinel(x)) return true;
  }
  return false;
};
const injectionReached = () => _log.some(e => hasSentinel(e.filter) || hasSentinel(e.update));

const THIS_MONTH = `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, '0')}`;
const ON = 'plnr_on_token_abcdefghijklmno';
const OFF = 'plnr_off_token_abcdefghijklmn';
const LEAD_ON = '507f1f77bcf86cd799439031';
const LEAD_OFF = '507f1f77bcf86cd799439032';
const POST_MINE = '607f1f77bcf86cd799439001';
const POST_THEIRS = '607f1f77bcf86cd799439006';
const CN_ON = 'cncp_live_token_abcdefghijklmn';
const CN_DRAFT = 'cncp_draft_token_abcdefghijkl';
const CN_OTHER = 'cncp_other_token_abcdefghijklm';
/* The public concepts endpoint rides on the showcase function with r=concepts (the vercel.json rewrite). */
const concepts = (req, res) => showcase({ ...req, query: { r: 'concepts', ...(req.query || {}) } }, res);
function seed() {
  _reset();
  _stores.call_leads = [
    { _id: LEAD_ON, business: 'Kims Cafe', phone: '555-0100', email: 'owner@kims.example', stage: 'client',
      showcase: { published: true, slug: 'kims-cafe', displayName: 'Kims Cafe', blurb: 'b', cover: 'https://res.cloudinary.com/x/image/upload/v1/a.jpg', brand: { enabled: true, logo: { light: '', dark: '' }, images: [], notes: '' }, website: { enabled: true, url: 'https://kims.example', screenshots: [], notes: '' }, cards: { enabled: true, front: '', back: '', notes: '' }, print: { enabled: true, items: [], notes: '' }, instagram: { enabled: false, handle: '', url: '', profileImage: '', posts: [], highlights: [], notes: '' }, featured: { landing: false, logoStrip: false, work: false, order: 0 } },
      reviews: { googleLink: 'https://g.page/r/x', testimonials: [{ id: 't1', quote: 'Great', author: 'A', role: '', rating: 5, source: 'text', published: true, featured: false, order: 0, at: '' }] },
      planner: { enabled: true, token: ON, tokenCreatedAt: '2026-08-01T10:00:00Z', lastViewedAt: '', postsPerMonth: 8, welcome: 'Hi' } },
    { _id: LEAD_OFF, business: 'Off Co', phone: '555-0200', email: 'x@off.example',
      planner: { enabled: false, token: OFF, tokenCreatedAt: '', lastViewedAt: '', postsPerMonth: 8, welcome: '' } },
  ];
  _stores.posts = [
    { _id: POST_MINE, leadId: LEAD_ON, month: THIS_MONTH, date: `${THIS_MONTH}-24`, time: '09:00', platforms: ['instagram'], platform: 'instagram', format: 'portrait', hashtags: '#a', imageUrl: 'https://img.example/a.jpg', caption: 'Peach', status: 'review', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false },
    { _id: POST_THEIRS, leadId: LEAD_OFF, month: THIS_MONTH, date: `${THIS_MONTH}-15`, time: '', platforms: ['instagram'], platform: 'instagram', format: 'portrait', hashtags: '', imageUrl: '', caption: 'Not yours', status: 'review', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false },
  ];
  _stores.submissions = [{ _id: '707f1f77bcf86cd799439001', type: 'contact', name: 'N', email: 'n@x.example', fields: { Message: 'hi' }, status: 'new', read: false, notes: '', createdAt: new Date() }];
  _stores.projects = [{ _id: '807f1f77bcf86cd799439001', leadId: LEAD_ON, name: 'Site', kind: 'web', stage: 'kickoff', schedule: [], deliverables: [], monthly: [], archived: false, createdAt: new Date() }];
  _stores.concept_packs = [{ _id: '907f1f77bcf86cd799439001', title: 'Pack', leadId: '', industryKey: '', kind: 'logo', prompts: [], images: [], tags: [], notes: '', usedFor: [], archived: false }];
  _stores.orders = [{ _id: 'a07f1f77bcf86cd799439001', source: 'walk-in', status: 'new', items: [], subtotal: 0, archived: false, createdAt: new Date() }];
  _stores.stripe_events = [{ _id: 'b07f1f77bcf86cd799439001', id: 'evt_1', type: 'charge.succeeded', amount: 10, at: '2026-09-01T00:00:00Z', description: 'x', matchedLeadId: '', ledgerId: '' }];
  _stores.concept_sets = [
    { _id: 'c07f1f77bcf86cd799439001', token: CN_ON, leadId: LEAD_ON, title: 'Three ways', round: 1, intro: '', status: 'sent', directions: [{ id: 'dA', name: 'A', rationale: '', order: 0, items: [{ id: 'iA1', kind: 'logo', image: 'https://img.example/a.png', caption: '', order: 0 }] }], feedback: [{ at: '2026-09-01T10:00:00Z', directionId: 'dA', action: 'note', name: 'Kim', note: 'private words' }], approvedDirectionId: '', approvedAt: '', projectId: '', archived: false, tokenCreatedAt: '2026-09-01T00:00:00Z', sentAt: '2026-09-01T00:00:00Z', lastViewedAt: '', createdAt: new Date(), updatedAt: new Date() },
    { _id: 'c07f1f77bcf86cd799439002', token: CN_DRAFT, leadId: LEAD_ON, title: 'Draft', round: 1, intro: '', status: 'draft', directions: [{ id: 'dD', name: 'D', rationale: '', order: 0, items: [] }], feedback: [], approvedDirectionId: '', approvedAt: '', projectId: '', archived: false, tokenCreatedAt: '', sentAt: '', lastViewedAt: '', createdAt: new Date(), updatedAt: new Date() },
    { _id: 'c07f1f77bcf86cd799439003', token: CN_OTHER, leadId: LEAD_OFF, title: 'Theirs', round: 1, intro: '', status: 'viewed', directions: [{ id: 'dZ', name: 'Z', rationale: '', order: 0, items: [{ id: 'iZ1', kind: 'logo', image: 'https://img.example/z.png', caption: '', order: 0 }] }], feedback: [], approvedDirectionId: '', approvedAt: '', projectId: '', archived: false, tokenCreatedAt: '', sentAt: '2026-09-01T00:00:00Z', lastViewedAt: '', createdAt: new Date(), updatedAt: new Date() },
  ];
  _stores.settings = [];
}

/* ── 1. Operator injection ─────────────────────────────────────────── */
section('1. operator injection: the sentinel must reach no filter and no update');
const OP = { $gt: SENTINEL };
const OPS = [{ $gt: SENTINEL }, { $ne: SENTINEL }, { $regex: SENTINEL }];
async function injection(name, fn, method, opts, allowed) {
  for (const op of OPS) {
    seed(); _log.length = 0;
    const patched = JSON.parse(JSON.stringify(opts).replaceAll('"__OP__"', JSON.stringify(op)));
    const res = await call(fn, method, patched);
    const reached = injectionReached();
    const status = res._status;
    ok(!reached, `${name}: ${JSON.stringify(op)} reached a query: ${JSON.stringify(_log.filter(e => hasSentinel(e.filter) || hasSentinel(e.update)).slice(0, 2))}`);
    ok(status !== 599 && status !== 500, `${name}: ${JSON.stringify(op)} threw or answered 500 (${bytes(res)})`);
    ok(allowed.includes(status), `${name}: ${JSON.stringify(op)} answered ${status}, expected one of ${allowed.join('/')} (${bytes(res).slice(0, 120)})`);
  }
}
await injection('showcase ?slug', showcase, 'GET', { query: { slug: '__OP__' } }, [200, 404]);
{ seed(); const res = await call(showcase, 'GET', { query: { slug: OP } }); ok(!(res._json && res._json.slug), 'showcase ?slug operator does not return a client'); }
await injection('planner ?token', planner, 'GET', { query: { token: '__OP__' } }, [401]);
await injection('planner ?month', planner, 'GET', { query: { token: ON, month: '__OP__' } }, [200]);
await injection('planner POST postId', planner, 'POST', { query: { token: ON }, body: { postId: '__OP__', action: 'approve' } }, [404]);
await injection('planner POST action', planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: '__OP__' } }, [400]);
await injection('planner POST note', planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'request-change', note: '__OP__' } }, [200, 400]);
await injection('concepts ?token', concepts, 'GET', { query: { token: '__OP__' } }, [404]);
await injection('concepts POST directionId', concepts, 'POST', { query: { token: CN_ON }, body: { action: 'approve', directionId: '__OP__' } }, [404]);
await injection('concepts POST action', concepts, 'POST', { query: { token: CN_ON }, body: { action: '__OP__', directionId: 'dA' } }, [400]);
await injection('concepts POST note', concepts, 'POST', { query: { token: CN_ON }, body: { action: 'change', directionId: 'dA', note: '__OP__' } }, [200, 400]);
await injection('concepts POST name', concepts, 'POST', { query: { token: CN_ON }, body: { action: 'note', directionId: '', note: 'hi', name: '__OP__' } }, [200]);
await injection('concept-sets GET leadId', routes['concept-sets'], 'GET', { query: { leadId: '__OP__' } }, [200]);
await injection('concept-sets PATCH id', routes['concept-sets'], 'PATCH', { body: { id: '__OP__', set: { title: 'x' } } }, [400, 404]);
await injection('login password', login, 'POST', { body: { password: '__OP__' } }, [401]);
await injection('submissions POST fields', submissions, 'POST', { body: { type: 'contact', name: 'A', email: 'a@b.co', fields: { k: '__OP__' } } }, [200]);
await injection('submissions POST type', submissions, 'POST', { body: { type: '__OP__', name: 'A', email: 'a@b.co' } }, [200]);
await injection('admin call-leads GET ?deleted', routes['call-leads'], 'GET', { query: { deleted: '__OP__' } }, [200]);
await injection('admin call-leads PATCH id', routes['call-leads'], 'PATCH', { body: { id: '__OP__', set: { business: 'x' } } }, [400]);
await injection('admin call-leads PATCH set key', routes['call-leads'], 'PATCH', { body: { id: LEAD_ON, set: { business: '__OP__' } } }, [200]);
await injection('admin call-leads PATCH restore ids', routes['call-leads'], 'PATCH', { body: { action: 'restore', ids: ['__OP__'] } }, [400]);
await injection('admin call-leads DELETE ids', routes['call-leads'], 'DELETE', { query: { ids: '__OP__' } }, [400]);
await injection('admin submissions GET ?id', routes.submissions, 'GET', { query: { id: '__OP__' } }, [400]);
await injection('admin submissions GET ?status', routes.submissions, 'GET', { query: { status: '__OP__' } }, [200]);
await injection('admin submissions GET ?type', routes.submissions, 'GET', { query: { type: '__OP__' } }, [200]);
await injection('admin submissions GET ?q', routes.submissions, 'GET', { query: { q: '__OP__' } }, [200]);
await injection('admin submissions GET ?days', routes.submissions, 'GET', { query: { days: '__OP__' } }, [200]);
await injection('admin submissions PATCH id', routes.submissions, 'PATCH', { body: { id: '__OP__', set: { read: true } } }, [400]);
await injection('admin submissions PATCH set.status', routes.submissions, 'PATCH', { body: { id: '707f1f77bcf86cd799439001', set: { status: '__OP__' } } }, [400]);
await injection('admin submissions DELETE ids', routes.submissions, 'DELETE', { query: { ids: '__OP__' } }, [400]);
await injection('admin posts GET ?leadId', routes.posts, 'GET', { query: { leadId: '__OP__' } }, [200]);
await injection('admin posts GET ?month', routes.posts, 'GET', { query: { leadId: LEAD_ON, month: '__OP__' } }, [200]);
await injection('admin posts PATCH id', routes.posts, 'PATCH', { body: { id: '__OP__', set: { caption: 'x' } } }, [400]);
await injection('admin posts DELETE id', routes.posts, 'DELETE', { body: { id: '__OP__' } }, [400]);
await injection('admin projects GET ?leadId', routes.projects, 'GET', { query: { leadId: '__OP__' } }, [200]);
await injection('admin projects PATCH id', routes.projects, 'PATCH', { body: { id: '__OP__', set: { name: 'x' } } }, [400]);
await injection('admin concept-packs GET ?leadId', routes['concept-packs'], 'GET', { query: { leadId: '__OP__' } }, [200]);
await injection('admin concept-packs GET ?kind', routes['concept-packs'], 'GET', { query: { kind: '__OP__' } }, [200]);
await injection('admin concept-packs PATCH id', routes['concept-packs'], 'PATCH', { body: { id: '__OP__', set: { title: 'x' } } }, [400]);
await injection('admin orders GET ?status', routes.orders, 'GET', { query: { status: '__OP__' } }, [200]);
await injection('admin orders PATCH id', routes.orders, 'PATCH', { body: { id: '__OP__', set: { notes: 'x' } } }, [400]);
await injection('admin export ?status', routes.export, 'GET', { query: { status: '__OP__' } }, [200]);
await injection('admin export ?q', routes.export, 'GET', { query: { q: '__OP__' } }, [200]);
await injection('admin export ?days', routes.export, 'GET', { query: { days: '__OP__' } }, [200]);
await injection('admin stripe-reconcile eventId', routes['stripe-reconcile'], 'POST', { body: { eventId: '__OP__', leadId: LEAD_ON } }, [404]);
await injection('admin stripe-reconcile leadId', routes['stripe-reconcile'], 'POST', { body: { eventId: 'evt_1', leadId: '__OP__' } }, [400]);
await injection('admin settings PATCH profile', routes.settings, 'PATCH', { body: { set: { profile: { name: '__OP__' } } } }, [200]);

/* ── 2. URL fields ─────────────────────────────────────────────────── */
section('2. every image and link field: javascript:, data:, //host and a newline store as empty');
const BAD_URLS = ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', '//evil.example/x', 'https://ok.example/x\nhttps://evil', ' javascript:alert(1)', 'JAVASCRIPT:alert(1)'];
const GOOD_URLS = ['https://res.cloudinary.com/x/image/upload/v1/a.jpg', '/showcase/fixtures/square.svg', 'http://kims.example/menu'];
async function urlField(name, fn, method, mk, read) {
  for (const u of BAD_URLS) {
    seed();
    const res = await call(fn, method, mk(u));
    const stored = read();
    ok(res._status === 200, `${name}: ${JSON.stringify(u).slice(0, 40)} answered ${res._status} (${bytes(res).slice(0, 100)})`);
    ok(stored === '', `${name}: ${JSON.stringify(u).slice(0, 40)} stored as ${JSON.stringify(stored)}, expected ''`);
  }
  for (const u of GOOD_URLS) {
    seed();
    await call(fn, method, mk(u));
    ok(read() === u, `${name}: ${u} should store unchanged, got ${JSON.stringify(read())}`);
  }
}
const lead = () => _stores.call_leads.find(l => String(l._id) === LEAD_ON);
const patchLead = (set) => ({ body: { id: LEAD_ON, set } });
const SC = (over) => ({ showcase: { ...lead().showcase, ...over } });
await urlField('showcase.cover', routes['call-leads'], 'PATCH', u => patchLead(SC({ cover: u })), () => lead().showcase.cover);
await urlField('showcase.logoUrl', routes['call-leads'], 'PATCH', u => patchLead(SC({ logoUrl: u })), () => lead().showcase.logoUrl);
await urlField('showcase.brand.logo.dark', routes['call-leads'], 'PATCH', u => patchLead(SC({ brand: { logo: { dark: u } } })), () => lead().showcase.brand.logo.dark);
await urlField('showcase.brand.images[].link', routes['call-leads'], 'PATCH', u => patchLead(SC({ brand: { images: [{ link: u, caption: 'c' }] } })), () => lead().showcase.brand.images[0].link);
await urlField('showcase.website.url', routes['call-leads'], 'PATCH', u => patchLead(SC({ website: { url: u } })), () => lead().showcase.website.url);
await urlField('showcase.website.screenshots[].link', routes['call-leads'], 'PATCH', u => patchLead(SC({ website: { screenshots: [{ link: u }] } })), () => lead().showcase.website.screenshots[0].link);
await urlField('showcase.cards.front', routes['call-leads'], 'PATCH', u => patchLead(SC({ cards: { front: u } })), () => lead().showcase.cards.front);
await urlField('showcase.cards.back', routes['call-leads'], 'PATCH', u => patchLead(SC({ cards: { back: u } })), () => lead().showcase.cards.back);
await urlField('showcase.print.items[].image', routes['call-leads'], 'PATCH', u => patchLead(SC({ print: { items: [{ label: 'l', image: u }] } })), () => lead().showcase.print.items[0].image);
await urlField('showcase.instagram.url', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { url: u } })), () => lead().showcase.instagram.url);
await urlField('showcase.instagram.profileImage', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { profileImage: u } })), () => lead().showcase.instagram.profileImage);
await urlField('showcase.instagram.posts[].link', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { posts: [{ link: u, image: '' }] } })), () => lead().showcase.instagram.posts[0].link);
await urlField('showcase.instagram.posts[].image', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { posts: [{ link: '', image: u }] } })), () => lead().showcase.instagram.posts[0].image);
await urlField('showcase.instagram.highlights[].image', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { highlights: [{ id: 'h', label: 'x', image: u, link: '' }] } })), () => lead().showcase.instagram.highlights[0].image);
await urlField('showcase.instagram.highlights[].link', routes['call-leads'], 'PATCH', u => patchLead(SC({ instagram: { highlights: [{ id: 'h', label: 'x', image: '', link: u }] } })), () => lead().showcase.instagram.highlights[0].link);
await urlField('concepts[].link', routes['call-leads'], 'PATCH', u => patchLead({ concepts: [{ id: 'c', label: 'L', status: 'ready', link: u }] }), () => lead().concepts[0].link);
await urlField('conceptsTracker.demoUrl', routes['call-leads'], 'PATCH', u => patchLead({ conceptsTracker: { items: [], demoUrl: u, driveUrl: '' } }), () => lead().conceptsTracker.demoUrl);
await urlField('conceptsTracker.driveUrl', routes['call-leads'], 'PATCH', u => patchLead({ conceptsTracker: { items: [], demoUrl: '', driveUrl: u } }), () => lead().conceptsTracker.driveUrl);
for (const k of ['website', 'drive', 'instagram']) await urlField(`links.${k}`, routes['call-leads'], 'PATCH', u => patchLead({ links: { [k]: u } }), () => lead().links[k]);
await urlField('brand.logoLink', routes['call-leads'], 'PATCH', u => patchLead({ brand: { logoLink: u } }), () => lead().brand.logoLink);
await urlField('reviews.googleLink', routes['call-leads'], 'PATCH', u => patchLead({ reviews: { ...lead().reviews, googleLink: u } }), () => lead().reviews.googleLink);
await urlField('posts.imageUrl', routes.posts, 'PATCH', u => ({ body: { id: POST_MINE, set: { imageUrl: u } } }), () => _stores.posts[0].imageUrl);
await urlField('concept-packs.images[].link', routes['concept-packs'], 'PATCH', u => ({ body: { id: '907f1f77bcf86cd799439001', set: { images: [{ id: 'i', label: 'l', link: u }] } } }), () => _stores.concept_packs[0].images[0].link);
await urlField('projects.links.drive', routes.projects, 'PATCH', u => ({ body: { id: '807f1f77bcf86cd799439001', set: { links: { drive: u } } } }), () => _stores.projects[0].links.drive);
await urlField('projects.deliverables[].link', routes.projects, 'PATCH', u => ({ body: { id: '807f1f77bcf86cd799439001', set: { deliverables: [{ id: 'd', group: 'a', label: 'L', done: false, link: u }] } } }), () => _stores.projects[0].deliverables[0].link);
await urlField('orders.items[].artworkLink', routes.orders, 'PATCH', u => ({ body: { id: 'a07f1f77bcf86cd799439001', set: { items: [{ id: 'i', name: 'n', qty: 1, artworkLink: u }] } } }), () => _stores.orders[0].items[0].artworkLink);

/* ── 3. Script tags in text ─────────────────────────────────────────── */
section('3. a <script> in every public text field is stored verbatim and served as a JSON string');
const XSS = '<script>alert(1)</script><img src=x onerror=alert(2)>';
{
  seed();
  await call(routes['call-leads'], 'PATCH', patchLead(SC({ blurb: XSS, displayName: XSS, brand: { notes: XSS, images: [{ link: GOOD_URLS[0], caption: XSS }] }, website: { notes: XSS }, instagram: { notes: XSS }, cards: { notes: XSS }, print: { notes: XSS, items: [{ label: XSS, image: '', caption: XSS }] } })));
  await call(routes['call-leads'], 'PATCH', patchLead({ planner: { enabled: true, postsPerMonth: 8, welcome: XSS }, reviews: { ...lead().reviews, testimonials: [{ id: 't', quote: XSS, author: XSS, role: XSS, rating: 5, source: 'text', published: true, featured: true, order: 0 }] } }));
  const sh = lead().showcase;
  for (const [k, v] of [['blurb', sh.blurb], ['displayName', sh.displayName], ['brand.notes', sh.brand.notes], ['brand image caption', sh.brand.images[0].caption], ['website.notes', sh.website.notes], ['instagram.notes', sh.instagram.notes], ['cards.notes', sh.cards.notes], ['print.notes', sh.print.notes], ['print item label', sh.print.items[0].label], ['planner.welcome', lead().planner.welcome], ['testimonial quote', lead().reviews.testimonials[0].quote]]) ok(v === XSS, `${k} stored verbatim (got ${JSON.stringify(v).slice(0, 60)})`);
  ok(lead().planner.token === ON, 'a planner PATCH from the admin carries the token forward, it cannot set or wipe it');
  const pub = await call(showcase, 'GET', { query: { slug: 'kims-cafe' } });
  ok(pub._status === 200 && pub._json.blurb === XSS && pub._json.brand.notes === XSS && pub._json.testimonials[0].quote === XSS, 'the public showcase serves the strings as JSON values');
  ok(!pub._headers['Content-Type'] || /json/.test(pub._headers['Content-Type']), 'the public showcase never sets an HTML content type');
  await call(routes.posts, 'PATCH', { body: { id: POST_MINE, set: { caption: XSS, hashtags: XSS, note: XSS } } });
  ok(_stores.posts[0].caption === XSS && _stores.posts[0].note === XSS, 'post caption and note stored verbatim');
  ok(_stores.posts[0].hashtags.startsWith('#<script>'), `hashtags normalised to tokens, never HTML (got ${JSON.stringify(_stores.posts[0].hashtags).slice(0, 50)})`);
  const pl = await call(planner, 'GET', { query: { token: ON } });
  ok(pl._status === 200 && pl._json.client.welcome === XSS && pl._json.posts[0].caption === XSS, 'the planner serves welcome and caption as JSON values');
  ok(pl._headers['Cache-Control'] === 'no-store', 'the planner answers with Cache-Control: no-store');
  const cr = await call(planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'request-change', note: XSS } });
  ok(cr._status === 200 && _stores.posts[0].clientNote === XSS, 'a change request note is stored verbatim');
  const rv = await call(submissions, 'POST', { body: { type: 'review', name: XSS, business: XSS, rating: 5, text: XSS, slug: 'kims-cafe' } });
  ok(rv._status === 200 && _stores.submissions.at(-1).fields.text === XSS && _stores.submissions.at(-1).name === XSS, 'a review submission is stored verbatim');
}

/* ── 4. The planner token ───────────────────────────────────────────── */
section('4. the planner token');
{
  seed();
  const noToken = await call(planner, 'GET', {});
  const malformed = await call(planner, 'GET', { query: { token: 'short' } });
  const malformed2 = await call(planner, 'GET', { query: { token: 'has spaces and $ signs in it!' } });
  const unknown = await call(planner, 'GET', { query: { token: 'plnr_unknown_abcdefghijklmnop' } });
  const disabled = await call(planner, 'GET', { query: { token: OFF } });
  const arr = await call(planner, 'GET', { query: { token: [ON, ON] } });
  /* The client app: with no session the token is nothing (401 sign in, before any lookup); a signed in client whose planner is off is the 404. */
  const all = [noToken, malformed, malformed2, unknown, arr].map(bytes);
  ok(all.every(b => b === all[0]) && all[0] === '401 {"error":"sign in"}' && bytes(disabled) === '404 {"error":"not found"}', `no token, malformed, unknown and an array all answer the same 401 bytes, a signed in client with the planner off the 404 (${[...new Set(all)].join(' | ')} | ${bytes(disabled)})`);
  const nf = bytes(disabled);
  ok(_log.filter(e => e.op === 'findOne' && e.collection === 'call_leads').length === 1, `only the one request with a session reaches the database, the empty, short, spaced, unknown and array ones never do (${_log.filter(e => e.collection === 'call_leads').length} lookups for 6 requests)`);
  ok(!_log.some(e => e.op === 'updateOne'), 'a miss writes nothing (no limiter, no lastViewedAt)');
  const cross = await call(planner, 'POST', { query: { token: ON }, body: { postId: POST_THEIRS, action: 'approve' } });
  ok(bytes(cross) === nf, `another client's post is the same 404 (${bytes(cross)})`);
  ok(_stores.posts[1].status === 'review', 'and it was not changed');
  const filter = _log.find(e => e.op === 'findOne' && e.collection === 'posts')?.filter;
  ok(filter && String(filter.leadId) === LEAD_ON, `the ownership check is inside the query (${JSON.stringify(filter)})`);
  const mine = await call(planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'approve' } });
  ok(mine._status === 200 && _stores.posts[0].status === 'approved', 'their own post approves');
  // revoke: the admin regenerates the link, which then opens no code door; Reset code ends the session on the very next call
  const session = await call(planner, 'GET', { query: { token: ON } });
  const kept = session._status === 200 ? await signIn(ON) : '';
  lead().planner.token = 'plnr_new_token_abcdefghijklmnop';
  const oldLink = await call(appDoor, 'GET', { query: { a: 'token', token: ON } });
  await call(clientAppRoute, 'POST', { body: { action: 'reset-code', id: LEAD_ON } });
  const revoked = await call(planner, 'GET', { headers: { cookie: kept } });
  ok(oldLink._status === 404 && bytes(revoked) === all[0], 'a regenerated link opens nothing, and after Reset code the old session is the same 401 on the very next call');
  const off = await call(routes['call-leads'], 'PATCH', patchLead({ planner: { enabled: false, postsPerMonth: 8, welcome: '' } }));
  const afterOff = await call(planner, 'GET', { query: { token: 'plnr_new_token_abcdefghijklmnop' } });
  ok(off._status === 200 && bytes(afterOff) === nf, 'switching the planner off is the same 404 on the next call');
  // the action limiter: 30 in an hour, the 31st is 429, and the key is a hash
  seed();
  for (let i = 0; i < 30; i++) await call(planner, 'POST', { query: { token: ON }, body: { postId: 'nope', action: 'approve' } });
  const thirtyFirst = await call(planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'approve' } });
  ok(thirtyFirst._status === 429 && thirtyFirst._headers['Retry-After'], `the 31st action in an hour is 429 with Retry-After (${thirtyFirst._status})`);
  ok(_stores.settings.every(s => !String(s._id).includes(ON)), `the limiter key never carries the token (${_stores.settings.map(s => s._id).join(', ')})`);
}

/* ── 4a. The planner dashboard: ideas and ads ──────────────── */
section('4a. the planner dashboard: ideas and ads');
await injection('planner suggest subject', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: '__OP__' } }, [200, 400]);
await injection('planner suggest kind', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: '__OP__', subject: 'x' } }, [200]);
await injection('planner suggest goal', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'x', goal: '__OP__' } }, [200]);
await injection('planner suggest link', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'x', link: '__OP__' } }, [200]);
await injection('planner suggest photos', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'x', photos: ['__OP__'] } }, [200]);
await injection('planner suggest preferredDate', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'x', preferredDate: '__OP__' } }, [200]);
await injection('suggestions ?leadId', routes.suggestions, 'GET', { query: { leadId: '__OP__' } }, [200]);
await injection('suggestions ?status', routes.suggestions, 'GET', { query: { status: '__OP__' } }, [200]);
await injection('suggestions PATCH id', routes.suggestions, 'PATCH', { body: { id: '__OP__', set: { status: 'planned' } } }, [400]);
await injection('suggestions PATCH status', routes.suggestions, 'PATCH', { body: { id: 'c07f1f77bcf86cd799439009', set: { status: '__OP__' } } }, [200]);
await urlField('post ad.link', routes.posts, 'PATCH', u => ({ body: { id: POST_MINE, set: { kind: 'ad', ad: { name: 'A', link: u } } } }), () => _stores.posts[0].ad.link);
/* Carousel posts (carousel job): a slide's url is a stored image link like imageUrl; an unsafe one drops its slide, so the post keeps no picture from it. */
await urlField('post slides[].url', routes.posts, 'PATCH', u => ({ body: { id: POST_MINE, set: { slides: [{ url: u, alt: 'a' }] } } }), () => (_stores.posts[0].slides || [])[0]?.url ?? '');
await urlField('post video.url', routes.posts, 'PATCH', u => ({ body: { id: POST_MINE, set: { format: 'video', video: { url: u, durationSec: 10 } } } }), () => _stores.posts[0].video.url);
await urlField('post video.poster', routes.posts, 'PATCH', u => ({ body: { id: POST_MINE, set: { format: 'video', video: { poster: u } } } }), () => _stores.posts[0].video.poster);
await urlField('suggestion link', planner, 'POST', u => ({ query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'link check', link: u } }), () => (_stores.suggestions || []).slice(-1)[0]?.link ?? '');
{
  seed();
  await call(planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: XSS, details: XSS } });
  const sg = (_stores.suggestions || []).slice(-1)[0];
  ok(!!sg && sg.subject === XSS && sg.details === XSS, 'an idea stores its subject and details verbatim');
  const mine = await call(planner, 'GET', { query: { token: ON } });
  ok(mine._json.suggestions[0].subject === XSS && !JSON.stringify(mine._json.suggestions).includes('details'), 'the planner serves the subject as a JSON value and never the details');
  ok(_stores.settings.every(s => !String(s._id).includes(ON)), `the suggest limiter keys never carry the token (${_stores.settings.map(s => s._id).join(', ')})`);
  const photos = await call(planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'p', photos: ['https://evil.example/a.jpg', 'javascript:alert(1)', 'https://res.cloudinary.com/x/image/upload/v1/ok.jpg'] } });
  ok(photos._status === 429 || (_stores.suggestions || []).slice(-1)[0].photos.join(',') === 'https://res.cloudinary.com/x/image/upload/v1/ok.jpg', 'a photo off our Cloudinary host is dropped');
  // The hidden budget never reaches the client, in any form.
  seed();
  await call(routes.posts, 'PATCH', { body: { id: POST_MINE, set: { kind: 'ad', ad: { name: 'Budget check', budget: 98765, showBudget: false, results: { reach: 0 } } } } });
  const pl = await call(planner, 'GET', { query: { token: ON } });
  ok(pl._status === 200 && !JSON.stringify(pl._json).includes('98765') && !JSON.stringify(pl._json).includes('showBudget') && !JSON.stringify(pl._json).includes('"results"'), 'a hidden budget and empty results are stripped on the server');
  await call(routes.posts, 'PATCH', { body: { id: POST_MINE, set: { ad: { name: 'Budget check', budget: 98765, showBudget: true } } } });
  const pl2 = await call(planner, 'GET', { query: { token: ON } });
  ok(JSON.stringify(pl2._json).includes('98765'), 'a shown budget reaches the client');
  const bad = await call(routes.posts, 'PATCH', { body: { id: POST_MINE, set: { kind: 'post', status: 'live' } } });
  ok(bad._status === 400 && _stores.posts[0].status !== 'live', 'live is refused on a post');
}

/* ── 4b. The concepts token ─────────────────────────────────────────── */
section('4b. the concepts token');
{
  seed(); _log.length = 0;
  const dead = [
    await call(concepts, 'GET', {}),
    await call(concepts, 'GET', { query: { token: 'short' } }),
    await call(concepts, 'GET', { query: { token: 'has spaces and $ signs in it!' } }),
    await call(concepts, 'GET', { query: { token: 'cncp_unknown_abcdefghijklmnop' } }),
    await call(concepts, 'GET', { query: { token: CN_DRAFT } }),
    await call(concepts, 'GET', { query: { token: [CN_ON, CN_ON] } }),
  ].map(bytes);
  ok(dead.every(b => b === dead[0]) && dead[0].startsWith('404'), `no token, malformed, unknown, a draft and an array all answer the same bytes (${[...new Set(dead)].join(' | ')})`);
  ok(!_log.some(e => e.op === 'updateOne'), 'a miss writes nothing');
  const live = await call(concepts, 'GET', { query: { token: CN_ON } });
  ok(live._status === 200 && live._headers['Cache-Control'] === 'no-store', 'a live token answers 200 with no-store');
  const dump = JSON.stringify(live._json);
  ok(!dump.includes('private words') && !dump.includes('"note":') && !dump.includes(CN_ON) && !dump.includes('555-0100') && !dump.includes('leadId'), `the answer carries no note, no token, no lead field (${dump.slice(0, 400)})`);
  const cross = await call(concepts, 'POST', { query: { token: CN_ON }, body: { action: 'approve', directionId: 'dZ' } });
  ok(bytes(cross) === dead[0], `a directionId from another set is the same 404 (${bytes(cross)})`);
  ok(_stores.concept_sets[0].status === 'viewed' && _stores.concept_sets[2].status === 'viewed' && !_stores.concept_sets[0].approvedDirectionId, 'and neither set changed');
  const upd = _log.find(e => e.op === 'updateOne' && e.collection === 'concept_sets' && e.filter?.['directions.id']);
  ok(upd && String(upd.filter._id) === 'c07f1f77bcf86cd799439001' && upd.filter['directions.id'] === 'dZ', `the direction check is inside the update's own filter (${JSON.stringify(upd?.filter)})`);
  const mine = await call(concepts, 'POST', { query: { token: CN_ON }, body: { action: 'approve', directionId: 'dA', name: 'Kim' } });
  ok(mine._status === 200 && _stores.concept_sets[0].status === 'approved' && _stores.concept_sets[0].approvedDirectionId === 'dA', 'their own direction approves');
  const again = await call(concepts, 'POST', { query: { token: CN_ON }, body: { action: 'change', directionId: 'dA', note: 'wait' } });
  ok(again._status === 409, `a change after approval is a 409 (${again._status})`);
  // the admin side: the token is minted, never accepted; a javascript: image is stored empty
  const made = await call(routes['concept-sets'], 'POST', { body: { leadId: LEAD_ON, title: 'New', token: 'cncp_mine_now_abcdefghijklmnop', status: 'approved', directions: [{ id: 'd1', name: 'x', rationale: '', order: 0, items: [{ id: 'i1', kind: 'logo', image: 'javascript:alert(1)', caption: 'x', order: 0 }] }] } });
  const item = made._json?.item;
  ok(made._status === 200 && item && item.token !== 'cncp_mine_now_abcdefghijklmnop' && /^[A-Za-z0-9_-]{32}$/.test(item.token) && item.status === 'draft', `a new set gets a minted token and is a draft (${item?.token}, ${item?.status})`);
  ok(item.directions[0].items[0].image === '', 'a javascript: image is stored empty');
  ok(bytes(await call(concepts, 'GET', { query: { token: item.token } })) === dead[0], 'a draft never resolves publicly');
  const patched = await call(routes['concept-sets'], 'PATCH', { body: { id: item._id, set: { token: 'cncp_mine_now_abcdefghijklmnop', lastViewedAt: '2030-01-01', sentAt: '2030-01-01', feedback: [{ at: 'x', action: 'approve', directionId: 'd1', name: 'Rob', note: 'fake' }] } } });
  const doc = _stores.concept_sets.find(x => String(x._id) === String(item._id));
  ok(patched._status === 200 && doc.token === item.token && !doc.lastViewedAt && !doc.sentAt, 'a PATCH cannot set the token, lastViewedAt or sentAt');
  // the limiter: 30 in an hour, the 31st is 429, reads never limited, the key a hash
  seed();
  for (let i = 0; i < 30; i++) await call(concepts, 'POST', { query: { token: CN_ON }, body: { action: 'note', directionId: '', note: 'n' } });
  const thirtyFirst = await call(concepts, 'POST', { query: { token: CN_ON }, body: { action: 'note', directionId: '', note: 'n' } });
  ok(thirtyFirst._status === 429 && thirtyFirst._headers['Retry-After'], `the 31st action in an hour is 429 with Retry-After (${thirtyFirst._status})`);
  ok((await call(concepts, 'GET', { query: { token: CN_ON } }))._status === 200, 'reads are never limited');
  ok(_stores.settings.every(s => !String(s._id).includes(CN_ON)), 'the limiter key never carries the token');
}

/* ── 4c. Review each: the guards on the public answers ─────────────── */
section('4c. concepts review: the guards on a client\'s answers');
{
  /* The checks live in scripts/concepts-review-lib.mjs and run against a copy of api/. scripts/concepts-guard-proof.mjs cuts each guard out of
   * that copy, one at a time, and requires its check to fail: a guard that nothing tests, or that the check does not need, is caught there. */
  const { runReview } = await import(pathToFileURL(path.join(repoRoot, 'scripts', 'concepts-review-lib.mjs')).href);
  for (const r of await runReview(path.join(repoRoot, 'api'))) ok(r.pass, `${r.guard ? `[guard ${r.guard}] ` : ''}${r.desc}`);
}

/* ── 4d. Client docs: admin only, the block schema, references on the client ─ */
section('4d. client docs: admin only, the block schema, references on the client');
{
  /* The checks live in scripts/docs-lib.mjs and run against a copy of api/. scripts/docs-guard-proof.mjs cuts each guard out of that copy and
   * requires its check to fail. The last two lines are the render rule: nothing that draws a doc reads a stored string as markup. */
  const { runDocs } = await import(pathToFileURL(path.join(repoRoot, 'scripts', 'docs-lib.mjs')).href);
  for (const r of await runDocs(path.join(repoRoot, 'api'))) ok(r.pass, `${r.guard ? `[guard ${r.guard}] ` : ''}${r.desc}`);
  const SINK = /dangerouslySetInnerHTML|\.innerHTML\s*[+]?=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\(/;
  const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : [];
  const docFiles = [...walk(path.join(repoRoot, 'src', 'components', 'docs')), ...walk(path.join(repoRoot, 'src', 'pages')).filter(f => /AdminDoc/.test(f)), path.join(repoRoot, 'src', 'lib', 'docs.js'), path.join(repoRoot, 'src', 'lib', 'docTemplates.js'), path.join(repoRoot, 'src', 'shared', 'docBlocks.js')].filter(f => fs.existsSync(f));
  ok(SINK.test('<div dangerouslySetInnerHTML={{ __html: b.html }} />') && SINK.test('el.innerHTML = x') && !SINK.test('el.textContent = x'), 'the render rule\'s detector catches an HTML sink and passes plain text');
  const sinks = docFiles.filter(f => SINK.test(fs.readFileSync(f, 'utf8')));
  ok(docFiles.length > 0 && sinks.length === 0, `no file that draws or edits a doc writes HTML (${docFiles.length} files scanned${sinks.length ? `, found in ${sinks.map(f => path.relative(repoRoot, f)).join(', ')}` : ''})`);
}

section('4g. the portal builder: one code, a business per lead, nothing crosses accounts');
{
  seed();
  const PT = 'prtl_acct_token_abcdefghijklmn';
  const BIZ = '507f1f77bcf86cd799439041'; const ACC = '507f1f77bcf86cd799439042'; const THEIRS = '507f1f77bcf86cd799439043';
  lead().portal = { token: PT, businesses: [LEAD_ON, BIZ] };
  _stores.call_leads.push(
    { _id: BIZ, business: 'Kims Trucks', stage: 'client', portal: { homeId: LEAD_ON, shown: true }, checklists: [{ id: 'l1', name: 'L', items: [{ id: 'i1', text: 'Hers', client: true }, { id: 'i2', text: 'Mine' }, { id: 'i3', text: 'Shared', share: true }] }] },
    { _id: ACC, business: 'Another', stage: 'client', portal: { token: 'acct_other_token_abcdefghijk', businesses: [ACC, THEIRS] } },
    { _id: THEIRS, business: 'Theirs', stage: 'client', portal: { homeId: ACC, shown: true }, checklists: [{ id: 'l9', name: 'L', items: [{ id: 'i9', text: 'Theirs', client: true }] }] },
  );
  const L = (id) => _stores.call_leads.find(l => String(l._id) === id);
  const set = await call(appDoor, 'POST', { query: { a: 'set' }, body: { token: PT, code: '4831', again: '4831' }, headers: { ip: '198.18.1.1' } });
  const cookie = String(set._headers['Set-Cookie'] || '').split(';')[0];
  const get = (biz) => call(portalDoor, 'GET', { query: biz === undefined ? {} : { biz }, headers: { cookie } });
  const post = (body) => call(portalDoor, 'POST', { body, headers: { cookie } });
  ok((await get(BIZ))._status === 200, 'her own shown business reads');
  const other = [await get(THEIRS), await get(ACC), await post({ action: 'message', text: 'x', biz: THEIRS }), await post({ action: 'task_done', biz: THEIRS, listId: 'l9', itemId: 'i9', done: true })];
  ok(other.every(r => bytes(r) === bytes(other[0]) && r._status === 404), `another account's business, or its home, is the same 404 on every read and action (${other.map(r => r._status).join(' ')})`);
  ok(!L(THEIRS).checklists[0].items[0].done && !(L(THEIRS).portal.messages || []).length, 'and nothing of theirs moved');
  for (const v of OPS) { const mark = _log.length; const r = await get(v); ok(r._status === 404 && !_log.slice(mark).some(e => hasSentinel(e.filter)), `an operator for biz is cast away: 404 and no filter carries it (${JSON.stringify(v)})`); }
  L(BIZ).portal.shown = false;
  ok((await get(BIZ))._status === 404 && (await post({ action: 'message', text: 'x', biz: BIZ }))._status === 404, 'a hidden business is 404 on a read and an action');
  L(BIZ).portal.shown = true;
  const notHers = [await post({ action: 'task_done', biz: BIZ, listId: 'l1', itemId: 'i2', done: true }), await post({ action: 'task_done', biz: BIZ, listId: 'l1', itemId: 'i3', done: true })];
  ok(notHers.every(r => r._status === 404) && !L(BIZ).checklists[0].items[1].done && !L(BIZ).checklists[0].items[2].done, `a task not marked for her is refused, shared or not (${notHers.map(r => r._status).join(' ')})`);
  const hers = await post({ action: 'task_done', biz: BIZ, listId: 'l1', itemId: 'i1', done: true, text: '<script>x</script>', client: false, share: true });
  const it = L(BIZ).checklists[0].items[0];
  ok(hers._status === 200 && it.done === true && it.text === 'Hers' && it.client === true && !it.share, 'her own tick writes done and doneAt and nothing she sent beside them');
  const bare = await call(portalDoor, 'POST', { query: { token: PT }, body: { action: 'task_done', biz: BIZ, listId: 'l1', itemId: 'i1', done: false }, bare: true });
  ok(bytes(bare) === '401 {"error":"sign in"}', 'the token alone cannot tick a task');
  /* the admin route: a forged homeId through the lead PATCH is dropped */
  await call(routes['call-leads'], 'PATCH', { body: { id: LEAD_OFF, set: { portal: { homeId: LEAD_ON, shown: true, businesses: [LEAD_OFF], main: { greet: 'x' } } } } });
  const off = L(LEAD_OFF).portal || {};
  ok(!off.homeId && !off.shown && !off.businesses && !off.main, `a homeId, shown, a list or a Main portal sent through the lead PATCH is dropped (${JSON.stringify(off).slice(0, 120)})`);
  ok((await get(LEAD_OFF))._status === 404, 'so a forged link opens nothing');
  const link = await call(routes['call-leads'], 'PATCH', { body: { action: 'portal', op: 'link', id: LEAD_ON, leadId: THEIRS } });
  ok(link._status === 409 && L(THEIRS).portal.homeId === ACC, `the builder will not move another account's business (${link._status})`);
  const tok = await call(appDoor, 'GET', { query: { a: 'token', token: 'biz_token_abcdefghijklmnopq' } });
  L(BIZ).portal.token = 'biz_token_abcdefghijklmnopq';
  const tok2 = await call(appDoor, 'POST', { query: { a: 'set' }, body: { token: 'biz_token_abcdefghijklmnopq', code: '5926', again: '5926' }, headers: { ip: '198.18.1.2' } });
  ok(tok._status === 404 && tok2._status === 404 && !L(BIZ).portal.code, `a linked business cannot set a code of its own (${tok2._status})`);
}

/* ── 5. The admin guard and the login limiter ───────────────────────── */
section('4e. the caller (Billy\'s Call Room): the cookie, the role guard, the line, the whitelist');
{
  /* The checks live in scripts/caller-lib.mjs and run against a copy of api/ and public/sw.js. scripts/caller-guard-proof.mjs cuts each wall
   * in turn and requires its check to fail. Among them: an admin cookie is 401 on the caller route and a caller cookie is 401 on every admin route. */
  const { runCaller } = await import(pathToFileURL(path.join(repoRoot, 'scripts', 'caller-lib.mjs')).href);
  const results = await runCaller();
  for (const r of results) ok(r.pass, `${r.guard ? `[wall ${r.guard}] ` : ''}${r.desc}`);
  ok(results.some(r => r.id === 'role-admin-cookie' && r.pass) && results.some(r => r.id === 'admin-refuses-caller' && r.pass), 'both cross cases ran: the admin cookie on the caller route, the caller cookie on every admin route');
}

/* ── 4f. The client app: the code, the cookie, the token alone ───────── */
section('4f. the client app: portal.code never leaves, and a token alone reads and writes nothing');
{
  seed();
  const PT = 'prtl_sec_token_abcdefghijklmnop';
  lead().portal = { token: PT };
  const keysDeep = (v, out = new Set()) => { if (Array.isArray(v)) v.forEach(x => keysDeep(x, out)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); } return out; };
  ok(JSON.stringify(clientSession.CODE_SECRET_KEYS) === JSON.stringify(['hash', 'salt', 'version', 'fails', 'lockedUntil', 'locked']), 'the never-send list is hash, salt, version, fails, lockedUntil and locked');
  const set = await call(appDoor, 'POST', { query: { a: 'set' }, body: { token: PT, code: '4831', again: '4831' }, headers: { ip: '198.18.0.1' } });
  const cookie = String(set._headers['Set-Cookie'] || '').split(';')[0];
  ok(set._status === 200 && /^vz_client=/.test(cookie) && lead().portal.code?.hash && !JSON.stringify(lead().portal.code).includes('4831'), 'the code door sets a code as a hash and signs this device in');
  const out = [set,
    await call(appDoor, 'GET', { query: { a: 'me' }, headers: { cookie } }),
    await call(appDoor, 'GET', { query: { a: 'token', token: PT } }),
    await call(appDoor, 'POST', { query: { a: 'signin' }, body: { token: PT, code: '4831' }, headers: { ip: '198.18.0.2' } }),
    await call(appDoor, 'POST', { query: { a: 'signin' }, body: { identifier: '555-0100', code: '7359' }, headers: { ip: '198.18.0.3' } }),
    await call(planner, 'GET', { headers: { cookie } }),
    await call(portalDoor, 'GET', { headers: { cookie } }),
    await call(portalDoor, 'POST', { body: { action: 'tap', card: 'home' }, headers: { cookie } }),
    await call(planner, 'POST', { body: { action: 'alerts', alerts: { review: true } }, headers: { cookie } }),
  ];
  ok(out.slice(5).every(r => r._status === 200), `with the cookie the planner and the portal read and write (${out.map(r => r._status).join(' ')})`);
  for (const k of clientSession.CODE_SECRET_KEYS) ok(!out.some(r => keysDeep(r._json).has(k)), `no client response carries portal.code's ${k}`);
  ok(!out.some(r => JSON.stringify(r._json || '').includes(lead().portal.code.hash) || JSON.stringify(r._json || '').includes(lead().portal.code.salt)), 'no client response carries the hash or the salt as a value either');
  const admin = await call(routes['call-leads'], 'GET', {});
  const row = (admin._json?.items || []).find(l => String(l._id) === LEAD_ON);
  ok(row?.portal?.code?.set === true && !('hash' in row.portal.code) && !('salt' in row.portal.code) && !('version' in row.portal.code), "the CRM's list read carries the code's status, never its hash, salt or version");
  /* Every data door with the token alone: the same 401, and nothing written. */
  const before = JSON.stringify(_stores.call_leads) + JSON.stringify(_stores.posts) + JSON.stringify(_stores.push_subscriptions || []) + JSON.stringify(_stores.suggestions || []);
  const sub = { endpoint: 'https://push.example/sec-device-abcdefghij', keys: { p256dh: 'p', auth: 'a' } };
  const doors = [
    ['planner GET', planner, 'GET', { query: { token: ON } }],
    ['planner approve', planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'approve' } }],
    ['planner posted', planner, 'POST', { query: { token: ON }, body: { postId: POST_MINE, action: 'posted' } }],
    ['planner suggest', planner, 'POST', { query: { token: ON }, body: { action: 'suggest', kind: 'post', subject: 'x' } }],
    ['planner push_on', planner, 'POST', { query: { token: ON }, body: { action: 'push_on', subscription: sub } }],
    ['planner alerts', planner, 'POST', { query: { token: ON }, body: { action: 'alerts', alerts: { review: false } } }],
    ['portal GET', portalDoor, 'GET', { query: { token: PT } }],
    ['portal approve', portalDoor, 'POST', { query: { token: PT }, body: { action: 'approve', id: 'a1', decision: 'approved' } }],
    ['portal push_on', portalDoor, 'POST', { query: { token: PT }, body: { action: 'push_on', subscription: sub } }],
    ['portal tap', portalDoor, 'POST', { query: { token: PT }, body: { action: 'tap', card: 'home' } }],
    ['portal pin', portalDoor, 'POST', { query: { token: PT }, body: { action: 'pin', pin: '1234' } }],
    ['portal site_change', portalDoor, 'POST', { query: { token: PT }, body: { action: 'site_change', text: 'x' } }],
    ['portal reorder', portalDoor, 'POST', { query: { token: PT }, body: { action: 'reorder', items: [] } }],
  ];
  for (const [name, fn, method, opts] of doors) {
    const r = await call(fn, method, { ...opts, bare: true });
    ok(bytes(r) === '401 {"error":"sign in"}', `${name} with the token alone is 401 { error: 'sign in' } (${bytes(r).slice(0, 80)})`);
  }
  const after = JSON.stringify(_stores.call_leads) + JSON.stringify(_stores.posts) + JSON.stringify(_stores.push_subscriptions || []) + JSON.stringify(_stores.suggestions || []);
  ok(after === before, 'and none of them wrote anything');
  const forged = `vz_client=${LEAD_ON}.1.${Date.now() + 86400000}.forgedsignature`;
  ok(bytes(await call(planner, 'GET', { headers: { cookie: forged } })) === '401 {"error":"sign in"}' && bytes(await call(portalDoor, 'GET', { headers: { cookie: forged } })) === '401 {"error":"sign in"}', 'a forged cookie is the same 401 on both doors');
  const adminCookie = `vz_admin=${signSession()}`;
  ok(bytes(await call(portalDoor, 'GET', { headers: { cookie: adminCookie } })) === '401 {"error":"sign in"}', "the admin's cookie is not a client session");
}

section('5. the admin guard and the login limiter');
{
  seed();
  const none = await call(adminIndex, 'GET', { query: { r: 'call-leads' } });
  ok(none._status === 401, `no cookie is 401 (${none._status})`);
  const good = await call(adminIndex, 'GET', { query: { r: 'call-leads' }, headers: { cookie: `vz_admin=${signSession()}` } });
  ok(good._status === 200, `a cookie signed with SESSION_SECRET is 200 (${good._status})`);
  const exp = `${Date.now() - 1000}`;
  const expired = await call(adminIndex, 'GET', { query: { r: 'call-leads' }, headers: { cookie: `vz_admin=${exp}.${crypto.createHmac('sha256', process.env.SESSION_SECRET).update(exp).digest('base64url')}` } });
  ok(expired._status === 401, `an expired cookie with a valid signature is 401 (${expired._status})`);
  const fut = `${Date.now() + 86400000}`;
  const forged = await call(adminIndex, 'GET', { query: { r: 'call-leads' }, headers: { cookie: `vz_admin=${fut}.${crypto.createHmac('sha256', 'visualize-admin-session-fallback-2026').update(fut).digest('base64url')}` } });
  ok(forged._status === 401, `a cookie signed with the old fallback constant is 401 (${forged._status})`);
  const garbage = await call(adminIndex, 'GET', { query: { r: 'call-leads' }, headers: { cookie: 'vz_admin=%E0%A4%A' } });
  ok(garbage._status === 401, `a cookie that does not decode is 401, not 500 (${garbage._status})`);
  const unknownRoute = await call(adminIndex, 'GET', { query: { r: '../../etc/passwd' }, headers: { cookie: `vz_admin=${signSession()}` } });
  ok(unknownRoute._status === 404, `an unknown route name is 404 (${unknownRoute._status})`);

  // the login limiter
  seed();
  const attempts = [];
  for (let i = 0; i < 11; i++) attempts.push((await call(login, 'POST', { body: { password: 'wrong' + i }, headers: { ip: '198.51.100.7' } }))._status);
  ok(attempts.slice(0, 10).every(s => s === 401) && attempts[10] === 429, `ten wrong passwords are 401, the eleventh is 429 (${attempts.join(',')})`);
  const otherIp = await call(login, 'POST', { body: { password: 'wrong' }, headers: { ip: '198.51.100.8' } });
  ok(otherIp._status === 401, `another IP is not locked out (${otherIp._status})`);
  const rightButLocked = await call(login, 'POST', { body: { password: TEST_PASSWORD }, headers: { ip: '198.51.100.7' } });
  ok(rightButLocked._status === 429, `the right password is refused while locked (${rightButLocked._status})`);
  ok(_stores.settings.every(s => !String(s._id).includes('198.51.100.7')), 'the limiter key never carries the address');
  // the window passes
  for (const s of _stores.settings) if (String(s._id).startsWith('rate:login:')) s.hits = s.hits.map(t => t - 16 * 60e3);
  const afterWindow = await call(login, 'POST', { body: { password: TEST_PASSWORD }, headers: { ip: '198.51.100.7' } });
  ok(afterWindow._status === 200 && /^vz_admin=\d+\.[A-Za-z0-9_-]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/.test(String(afterWindow._headers['Set-Cookie'])), `after the window the right password signs in with an HttpOnly, Secure, SameSite=Lax cookie (${afterWindow._status} ${afterWindow._headers['Set-Cookie']})`);
  ok(!_stores.settings.some(s => s._id === rateKey('login', '198.51.100.7')), 'a successful sign in clears that address\'s count');
  const big = await call(login, 'POST', { body: { password: 'x' }, headers: { 'content-length': String(5 * 1024) } });
  ok(big._status === 413, `a body over 4KB is 413 (${big._status})`);
  // production refuses to sign without SESSION_SECRET
  process.env.VERCEL = '1'; const saved = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET;
  const noSecret = await call(login, 'POST', { body: { password: TEST_PASSWORD }, headers: { ip: '198.51.100.9' } });
  ok(noSecret._status === 500 && /SESSION_SECRET/.test(noSecret._json?.error || ''), `on Vercel without SESSION_SECRET the right password is a 500 that names the variable, not a cookie (${bytes(noSecret)})`);
  ok(!noSecret._headers['Set-Cookie'], 'and no cookie is set');
  process.env.SESSION_SECRET = saved; delete process.env.VERCEL;
  // no ADMIN_PASSWORD, no way in: not with an empty password, not with any other, and no file holds one to fall back to
  for (const [name, value] of [['missing', undefined], ['empty', ''], ['blank', '   ']]) {
    if (value === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = value;
    const tries = [];
    for (const password of ['', '   ', 'undefined', TEST_PASSWORD]) tries.push(await call(login, 'POST', { body: { password }, headers: { ip: '198.51.100.10' } }));
    ok(tries.every(r => r._status === 500 && r._json?.error === 'ADMIN_PASSWORD is not set' && !r._headers['Set-Cookie']), `with ADMIN_PASSWORD ${name} every sign in is refused and no cookie is set (${tries.map(r => r._status).join(',')})`);
  }
  process.env.ADMIN_PASSWORD = TEST_PASSWORD;
  const holders = spawnSync('git', ['grep', '-lIE', "ADMIN_PASSWORD['\"]?\\s*[:=]\\s*['\"`][^'\"`]+['\"`]"], { cwd: repoRoot, encoding: 'utf8', }).stdout.trim();
  ok(!holders, `no file in the repository sets a password (${holders})`);
}

/* ── 6. The form limiter and the field normaliser ───────────────────── */
section('6. /api/submissions: the limiter and the fields');
{
  seed(); sent.length = 0;
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await call(submissions, 'POST', { body: { type: 'contact', name: 'A', email: 'a@b.example', fields: { Message: 'hi ' + i } }, headers: { ip: '192.0.2.4' } }))._status);
  ok(codes.slice(0, 10).every(c => c === 200) && codes[10] === 429, `ten contact forms in an hour are 200, the eleventh is 429 (${codes.join(',')})`);
  ok(_stores.submissions.length === 1 + 10, `the eleventh was not stored (${_stores.submissions.length - 1} stored)`);
  seed(); sent.length = 0;
  const rv = [];
  for (let i = 0; i < 4; i++) rv.push((await call(submissions, 'POST', { body: { type: 'review', name: 'A', rating: 5, text: 'good', slug: 'kims-cafe' }, headers: { ip: '192.0.2.5' } }))._status);
  ok(rv.join(',') === '200,200,200,429', `three reviews in an hour, the fourth is 429 (${rv.join(',')})`);
  const honey = await call(submissions, 'POST', { body: { type: 'contact', name: 'Bot', email: 'b@b.example', company: 'filled' } });
  ok(honey._status === 200 && honey._json?.ok === true && !('id' in (honey._json || {})), `the honeypot answers like a success and stores nothing (${bytes(honey)})`);

  seed(); sent.length = 0;
  const nested = await call(submissions, 'POST', { body: { type: 'start', name: 'N', email: 'n@n.example', fields: {
    Goal: 'A site', List: ['a', 'b'], Deep: { x: { y: 1 } }, 'bad$key': 'x', '<b>': 'x', access_key: 'stolen', email: 'attacker@evil.example', ccemail: 'victim@evil.example', subject: 'pwned', redirect: 'https://evil.example', _hidden: 'x', Long: 'x'.repeat(5000), Ctrl: 'a bc',
    ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Extra${i}`, String(i)])),
  } }, headers: { ip: '192.0.2.6' } });
  const f = _stores.submissions.at(-1).fields;
  ok(nested._status === 200, `a start form with hostile fields is still accepted (${nested._status})`);
  ok(f.Goal === 'A site' && f.List === 'a, b' && f.Deep === '{"x":{"y":1}}', `arrays and objects flatten to strings (${JSON.stringify({ List: f.List, Deep: f.Deep })})`);
  ok(!('bad$key' in f) && !('<b>' in f), 'keys outside the alphabet are dropped');
  ok('_hidden' in f, 'an underscore key is an ordinary field in the record (only the email drops it)');
  ok(f.Long.length === 3000, `a value is capped at 3000 (${f.Long.length})`);
  ok(f.Ctrl === 'abc', `control characters are stripped (${JSON.stringify(f.Ctrl)})`);
  ok(Object.keys(f).length <= 40, `at most 40 fields are kept (${Object.keys(f).length})`);
  const mail = sent.find(s => /web3forms/.test(s.url));
  ok(mail, 'a notification email was attempted');
  ok(mail && mail.body.access_key === 'w3f-test-key', `the Web3Forms key is Rob's, not the form's (${mail?.body.access_key})`);
  ok(mail && mail.body.email === 'n@n.example', `the reply address is the submitter's own field, not fields.email (${mail?.body.email})`);
  ok(mail && !('ccemail' in mail.body) && !('redirect' in mail.body) && !('_hidden' in mail.body) && mail.body.subject.startsWith('New '), `ccemail, redirect, _hidden and subject from the form never reach the request (${Object.keys(mail?.body || {}).join(',')})`);
  ok(_stores.submissions.at(-1).name === 'N' && _stores.submissions.at(-1).email === 'n@n.example', 'the stored record keeps the real sender');
}

/* ── 7. The backup ──────────────────────────────────────────────────── */
section('7. the backup leaves the plumbing out');
{
  seed();
  _stores.settings.push({ _id: 'rate:planner:abc', hits: [1] }, { _id: 'rate:login:def', hits: [1] }, { _id: 'client-log', items: [{ stack: 'x' }] }, { _id: 'profile', name: 'Rob' });
  _stores.push_subscriptions = [{ _id: 'p1', subscription: { endpoint: 'https://push.example/x' } }];
  _stores.stripe_events[0].raw = '{"secret":"x"}';
  const b = await call((await load('_routes/backup.js')).handler, 'GET', {});
  const out = JSON.parse(b._body);
  ok(!('push_subscriptions' in out.collections), 'push subscriptions are not in the backup');
  ok(out.collections.stripe_events.every(r => !('raw' in r)), 'raw Stripe payloads are not in the backup');
  ok(out.collections.settings.every(s => !/^rate:/.test(s._id) && s._id !== 'client-log') && out.collections.settings.some(s => s._id === 'profile'), `limiter documents and the client log are not in the backup (${out.collections.settings.map(s => s._id).join(',')})`);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} checks passed, ${fails} failed.`);
if (fails) { console.log('Security tests FAILED.'); process.exit(1); }
console.log('All security tests pass.');
