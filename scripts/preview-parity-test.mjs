#!/usr/bin/env node
/* Preview parity (preview exact job, docs/PREVIEW-EXACT-DECISIONS.md): Rob's preview of a client's app is exactly what she sees.
 * Sharon's account (the Sharon walk's shape: Legacy Therapy, the home, and her trucking business linked under it) is rebuilt in a
 * fake database and served by the REAL handlers (a copy of api/ with scripts/fake-mongo.js), with what this job added on top:
 * an ask, a sent form she partly answered (a draft), her tasks and tasks Rob shared, a project with his own stage line
 * (stageNotes) on a Projects block, a Steps block with a line per step, and a delivered project for the review ask.
 *
 * For Main, the Legacy business and the trucking business, on every tab, at 390 (phone), 768 (tablet) and 1440 (computer):
 *   her app    signed in as her through the real code door (scripts/client-signin.mjs), /app...
 *   preview    Rob's bare route, the same path under /admin/preview/portal/<home> with ?bare=1 (what the frame's iframe loads),
 *              reading the admin route GET /api/admin/client-app the way the browser would, behind his cookie
 * and asserts, tab by tab:
 *   text       the same visible text (dates and times masked)
 *   controls   the same set of controls, by role and accessible name (the aria snapshot of the app's root)
 *   blocks     the same [data-block] order
 *   where      both ended on the same place in the app (an old path such as /tasks lands on Needs you for both)
 *   pixels     a full page screenshot of each, dates masked, under 1% of pixels apart
 *   writes     no POST, PATCH, PUT or DELETE leaves the preview page, it never calls her door (/api/portal, /api/app), and the
 *              fake database takes no write while the preview is open (the store is snapshot before and after)
 * then taps the preview's write controls (Message Rob and Send, a task's box, Add task, typing in an ask) and asserts each shows
 * "Preview: Sharon would <verb> here. Nothing was sent or saved.", puts its state back and sends nothing; and that the new pieces
 * reach a custom layout: each project on the Projects block opens its stages with Rob's line, the Steps block carries the line
 * of the step she is on, and Main counts the form she started ("1 of n answered").
 *
 * One line per portal x device with its counts, then the total; exit 1 on any failure.
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/preview-parity-test.mjs
 *   PARITY_PORTALS=main,legacy,trucking and PARITY_DEVICES=phone,tablet,computer narrow the run (the guard proof does);
 *   PARITY_SHOTS=<dir> saves both screenshots of every tab that is more than 0.1% apart. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { chromium } from 'playwright-core';
import { clientSignIn } from './client-signin.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const HOST = new URL(BASE).hostname;
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.PARITY_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const PIXEL_LIMIT = 0.01; // under 1% of pixels apart
const CHANNEL = 40; // a pixel differs when a channel moves by more than this (antialiasing stays under it)
const SETTLE = 1400;
const pick = (env, all) => { const want = String(process.env[env] || '').split(',').map(s => s.trim()).filter(Boolean); return want.length ? all.filter(x => want.includes(x.id)) : all; };

let passes = 0; let fails = 0;
let browser = null;
let scope = []; // the FAIL lines of the portal x device being walked
const ok = (c, m) => { if (c) passes++; else { fails++; scope.push(m); console.log(`  FAIL ${m}`); } return !!c; };

/* The real handlers over a fake database (the Sharon walk's harness). */
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'parity-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__pushes ||= []).push({ to: 'rob', ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__pushes ||= []).push({ to: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { (globalThis.__emails ||= []).push(1); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'parity-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _log } = await load('_lib/mongo.js');
const showcase = (await load('showcase.js')).default;
const adminIndex = (await load('admin/index.js')).default;
const { signSession } = await load('_lib/auth.js');
const adminCookie = `vz_admin=${signSession()}`;
const signIn = clientSignIn({ load, stores: _stores });
const fakeRes = () => ({ _status: 200, _json: null, _body: '', _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = b; this.headersSent = true; return this; }, end(b) { if (b) this._body = b; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; return this; }, getHeader(k) { return this._headers[k]; } });
const admin = async (method, query, body) => { const res = fakeRes(); await adminIndex({ method, query: { r: 'forms', ...query }, body, headers: { cookie: adminCookie }, url: '/api/admin/index?r=forms', socket: {} }, res); return res; };
let ipN = 1;
const ip = () => `198.51.100.${(ipN++ % 250) + 1}`; // a fresh address per request, so the shared limiter never bites the walk itself
const door = async (cookie, body, query = {}) => { const res = fakeRes(); await showcase({ method: 'POST', query: { r: 'portal', ...query }, body, headers: { cookie, 'x-forwarded-for': ip(), 'user-agent': 'parity' }, url: '/api/portal', socket: {} }, res); return res; };

/* Her account. */
const HOME = '6b0ef2f24a5bc2f1c4a203e3'; const TRUCK = '6b24accf511b676de9da78f2';
const MEET = 'https://meet.google.com/abc-defg-hij';
const FLEET_LINE = 'I am drawing the fleet pages around your truck photos.';
const STEP_LINE = 'Your insurance card goes to the broker this week.';
/* She finished the walkthrough: the first welcome and its steps are hers alone, and his preview plays them only from its Welcome control. */
_stores.call_leads = [
  { _id: HOME, business: 'Legacy Therapy', askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-09-01T12:00:00.000Z', portal: { token: 'ptokPARITYhomeaaaaaaaaaa', businesses: [TRUCK], tour: { v: 1, done: ['code'], startedAt: '2026-12-10T12:00:00.000Z', finishedAt: '2026-12-10T12:05:00.000Z', how: 'done' }, look: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site' } } },
  { _id: TRUCK, business: "Sharon's trucking business", askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-12-10T12:00:00.000Z',
    meeting: { date: '2026-12-23', time: '19:30', type: 'call', gcal: { meetUrl: MEET } },
    portal: { homeId: HOME, shown: true, look: { short: 'Thomas Trucking', initials: 'TT', color: '#047857', status: 'Getting started' } } },
];
_stores.forms = []; _stores.form_responses = []; _stores.settings = []; _stores.projects = [];
/* Rob's side through his own route: a testimonials form on the trucking business, sent, shared by link, hers to manage. */
const testi = (await admin('POST', {}, { leadId: TRUCK, templateId: 'testimonials' }))._json?.form;
await admin('PATCH', {}, { id: testi?.id, set: { title: 'What drivers say' } });
await admin('POST', { a: 'sent' }, { id: testi?.id, via: 'sms' });
await admin('PATCH', { a: 'share' }, { id: testi?.id, op: 'on' });
await admin('PATCH', { a: 'share' }, { id: testi?.id, op: 'manage', value: true });
/* The trucking portal is a layout Rob built: Steps with a line per step, his words, the next call, the form, her tasks and the
   projects; a Money tab. */
_stores.call_leads[1].portal.layout = { tabs: [
  { id: 'home', name: 'Home', icon: 'home', blocks: [
    { id: 'p0', type: 'steps', title: 'Your trucking setup', text: '', label: '', action: '', url: '', ref: '', steps: ['Paperwork', 'Insurance', 'Trucks on the road'], lines: ['Your DOT number and the LLC papers.', STEP_LINE, 'The first loads go out.'], current: 1 },
    { id: 'p1', type: 'text', title: '', text: 'Here is where the trucking side stands.', label: '', action: '', url: '', ref: '' },
    { id: 'p2', type: 'card', title: 'Our next call', text: '', label: '', action: '', url: '', ref: 'meetings' },
    { id: 'p3', type: 'projects', title: 'Your projects', text: '', label: '', action: '', url: '', ref: '' },
    { id: 'p4', type: 'tasks', title: 'Your tasks', text: '', label: '', action: '', url: '', ref: '' },
    { id: 'p5', type: 'form', title: 'What drivers say', text: '', label: '', action: '', url: '', ref: String(testi?.id || '') },
  ] },
  { id: 'money', name: 'Money', icon: 'money', blocks: [{ id: 'p6', type: 'card', title: '', text: '', label: '', action: '', url: '', ref: 'invoices' }] },
] };
/* Her tasks and the ones Rob shared, on both businesses. What Rob gave her waits in the list on Needs you and opens on its own screen;
   what she wrote down herself (the list From Sharon) is a box under it. */
_stores.call_leads[0].checklists = [{ id: 'pl', name: 'Getting started', items: [
  { id: 'pt1', text: 'Upload your license card', client: true }, { id: 'pt2', text: 'Send the insurance card', client: true },
  { id: 'pr1', text: 'Set up the supervision page', share: true }] },
  { id: 'fromclient', name: 'From Sharon', items: [{ id: 'pm1', text: 'Buy a tripod', client: true, addedBy: 'client' }] }];
_stores.call_leads[1].checklists = [{ id: 'tl', name: 'Trucking', items: [
  { id: 'tt1', text: 'Send me your DOT number', client: true }, { id: 'tr1', text: 'Order the trailer wrap', share: true }] },
{ id: 'fromclient', name: 'From Sharon', items: [{ id: 'tm1', text: 'Wash the truck', client: true, addedBy: 'client' }] }];
/* A delivered website (the review ask on Legacy and on Main) and the trucking project with Rob's own stage line. */
_stores.call_leads[0].reviews = { visualize: { token: 'rvwPARITYlegacyaaaaaaaaa' } };
_stores.projects.push({ _id: 'parityp1', leadId: HOME, name: 'Supervision site', kind: 'website', stage: 'delivered', createdAt: '2026-09-02T12:00:00.000Z', deliveredAt: '2026-12-12T17:00:00.000Z', invoices: [] });
_stores.projects.push({ _id: 'parityp2', leadId: TRUCK, name: 'Fleet website', kind: 'website', stage: 'design', stageNotes: { design: FLEET_LINE }, createdAt: '2026-12-11T15:00:00.000Z', invoices: [] });
_stores.projects.push({ _id: 'parityp3', leadId: TRUCK, name: 'Trailer wrap', kind: 'website', stage: 'kickoff', createdAt: '2026-12-09T15:00:00.000Z', invoices: [] }); // two, so the block is a list of projects to open
/* An ask (kind ask, stored sent at once) and a sent form she partly answered. */
const ASK_Q = 'What hours does the front desk answer the phone?';
const askForm = (await admin('POST', { a: 'ask' }, { leadId: HOME, question: ASK_Q }))._json?.form;
const intake = (await admin('POST', {}, { leadId: HOME, templateId: 'brand-intake' }))._json?.form;
await admin('POST', { a: 'sent' }, { id: intake?.id, via: 'sms' });
const sharonCookie = await signIn(_stores.call_leads[0].portal.token);
const firstField = (intake?.fields || []).find(f => f.type !== 'heading');
const saved = firstField ? await door(sharonCookie, { action: 'form_save', id: String(intake.id), groups: [{ [firstField.id]: 'Legacy Therapy and Supervision' }] }, { biz: HOME }) : null;
const setupOk = ok(!!testi?.id && askForm?.kind === 'ask' && askForm?.status === 'sent' && !!intake?.id && /^vz_client=/.test(sharonCookie) && saved?._status === 200
  && (_stores.form_responses || []).some(r => r.draft && String(r.formId) === String(intake?.id)), `setup: the shared form, the ask (sent), the intake form sent and partly answered as a draft, her session (${saved?._status})`);
if (!setupOk) { console.log('setup failed, nothing to compare'); finish(); }

/* The portals and their tabs. Her paths sit under /app; the preview's under /admin/preview/portal/<home>, bare. */
const PORTALS = pick('PARITY_PORTALS', [
  { id: 'main', her: '/app', pv: `/admin/preview/portal/${HOME}`, tabs: ['', '/needs', '/you'] },
  { id: 'legacy', her: `/app/b/${HOME}`, pv: `/admin/preview/portal/${HOME}/b/${HOME}`, tabs: ['', '/project', '/money', '/files', '/tasks', '/updates', '/you', '/alerts', '/settings', '/review', `/ask/${askForm?.id}`, `/forms/${intake?.id}`, `/forms/${askForm?.id}`] },
  { id: 'trucking', her: `/app/b/${TRUCK}`, pv: `/admin/preview/portal/${HOME}/b/${TRUCK}`, tabs: ['', '/t/money', '/tasks', '/you'] },
]);
const DEVICES = pick('PARITY_DEVICES', [
  { id: 'phone', width: 390, height: 844, touch: true },
  { id: 'tablet', width: 768, height: 1024, touch: false },
  { id: 'computer', width: 1440, height: 900, touch: false },
]);
const bare = (p) => `${p}?bare=1`;
const TOAST = (verb) => `Preview: Sharon would ${verb} here. Nothing was sent or saved.`;

/* What is masked: dates and times (a weekday, a month and day, a clock time, a relative time), so two reads seconds apart compare. */
const DATE_SRC = String.raw`\b(?:(?:Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)(?:day)?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?(?:\s+\d{1,2}(?:st|nd|rd|th)?)?(?:,?\s+\d{4})?|\d{1,2}:\d{2}(?:\s?[AaPp]\.?[Mm]\.?)?|\d{1,2}\s?[AaPp]\.?[Mm]\.?|\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d+\s+(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago|in\s+\d+\s+(?:minutes?|mins?|hours?|days?|weeks?)|just now|today|tomorrow|yesterday|Today|Tomorrow|Yesterday)\b`;
const DATE_RE = new RegExp(DATE_SRC, 'g');
const maskText = (s) => String(s || '').replace(DATE_RE, '#').replace(/[ \t]+/g, ' ').split('\n').map(l => l.trim()).filter(Boolean).join('\n');
const CONTROL_ROLES = 'button|link|checkbox|radio|switch|textbox|searchbox|combobox|listbox|option|tab|menuitem|menuitemcheckbox|menuitemradio|slider|spinbutton';
const CONTROL_RE = new RegExp(`^\\s*- (${CONTROL_ROLES})(?: "((?:[^"\\\\]|\\\\.)*)")?`);
const controlsOf = (aria) => String(aria || '').split('\n').map(l => CONTROL_RE.exec(l)).filter(Boolean).map(m => `${m[1]} "${maskText(m[2] || '').replace(/\n/g, ' ')}"`).sort();
const diffList = (a, b) => { const left = [...a]; const extra = []; for (const x of b) { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); else extra.push(x); } return { onlyHers: left, onlyPreview: extra }; };
const firstDiff = (a, b) => { const x = a.split('\n'); const y = b.split('\n'); for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) return `line ${i + 1}: hers "${(x[i] ?? '').slice(0, 90)}" / preview "${(y[i] ?? '').slice(0, 90)}"`; return ''; };

/* PNG decode: pngjs (already in node_modules through qrcode); without it the browser decodes both on a canvas. */
let PNG = null;
try { PNG = (await import('pngjs')).default?.PNG || (await import('pngjs')).PNG || null; } catch { PNG = null; }
async function pixelDiff(a, b, helper) {
  if (PNG) {
    const A = PNG.sync.read(a); const B = PNG.sync.read(b);
    const w = Math.min(A.width, B.width); const h = Math.min(A.height, B.height);
    let diff = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (A.width * y + x) * 4; const j = (B.width * y + x) * 4;
      if (Math.abs(A.data[i] - B.data[j]) > CHANNEL || Math.abs(A.data[i + 1] - B.data[j + 1]) > CHANNEL || Math.abs(A.data[i + 2] - B.data[j + 2]) > CHANNEL) diff++;
    }
    const total = Math.max(A.width * A.height, B.width * B.height);
    diff += total - w * h; // the part one has and the other does not
    return { ratio: total ? diff / total : 1, size: `${A.width}x${A.height} / ${B.width}x${B.height}` };
  }
  return helper.evaluate(async ({ a, b, ch }) => {
    const img = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `data:image/png;base64,${src}`; });
    const [A, B] = await Promise.all([img(a), img(b)]);
    const read = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
    const da = read(A); const db = read(B);
    const w = Math.min(A.width, B.width); const h = Math.min(A.height, B.height);
    let diff = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (A.width * y + x) * 4; const j = (B.width * y + x) * 4; if (Math.abs(da[i] - db[j]) > ch || Math.abs(da[i + 1] - db[j + 1]) > ch || Math.abs(da[i + 2] - db[j + 2]) > ch) diff++; }
    const total = Math.max(A.width * A.height, B.width * B.height);
    return { ratio: total ? (diff + total - w * h) / total : 1, size: `${A.width}x${A.height} / ${B.width}x${B.height}` };
  }, { a: a.toString('base64'), b: b.toString('base64'), ch: CHANNEL });
}

/* The database's writes: any insert, update or delete the fake took, and the store itself. */
const WRITE_OPS = new Set(['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'bulkWrite']);
/* The browser: her door and Rob's admin route go to the real handlers; nothing else is served from here. */
const setCookies = async (ctx, res) => {
  for (const c of [].concat(res._headers['Set-Cookie'] || [])) {
    const m = /^([^=]+)=([^;]*)/.exec(c); const p = /Path=([^;]+)/.exec(c); const gone = /Max-Age=0/.test(c);
    if (m) await ctx.addCookies([{ name: m[1], value: gone ? '' : m[2], domain: HOST, path: p ? p[1].trim() : '/', expires: gone ? 1 : -1 }]).catch(() => {});
  }
};
const bodyOf = (r) => { try { return JSON.parse(r.request().postData() || 'null') ?? undefined; } catch { return undefined; } };
const serveDoor = (ctx) => async (r) => {
  const u = new URL(r.request().url()); const h = await r.request().allHeaders();
  const query = Object.fromEntries(u.searchParams.entries());
  if (u.pathname.startsWith('/api/app/')) Object.assign(query, { r: 'app', a: u.pathname.split('/').pop() }); else Object.assign(query, { r: 'portal' });
  const res = fakeRes();
  await showcase({ method: r.request().method(), query, body: bodyOf(r), headers: { cookie: h.cookie || '', 'x-forwarded-for': ip(), 'user-agent': 'parity' }, url: u.pathname + u.search, socket: {} }, res);
  await setCookies(ctx, res);
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};
const adminWrites = []; // which admin request wrote to the database, for the failure line
const serveAdmin = async (r) => {
  const u = new URL(r.request().url());
  const name = u.pathname.replace(/^\/api\/admin\/?/, '').split('/')[0] || '';
  const res = fakeRes();
  const at = _log.length;
  await adminIndex({ method: r.request().method(), query: { ...Object.fromEntries(u.searchParams.entries()), r: name }, body: bodyOf(r), headers: { cookie: adminCookie, 'x-forwarded-for': '203.0.113.9' }, url: `/api/admin/index?r=${name}`, socket: {} }, res);
  for (const e of _log.slice(at)) if (WRITE_OPS.has(e.op)) adminWrites.push(`${e.op} ${e.collection} by ${r.request().method()} /api/admin/${name}${u.search}`);
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};
browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(dev, { her }) {
  const ctx = await browser.newContext({ viewport: { width: dev.width, height: dev.height }, hasTouch: dev.touch, serviceWorkers: 'block', deviceScaleFactor: 1, timezoneId: 'America/New_York', locale: 'en-US', reducedMotion: 'no-preference' });
  if (her) await ctx.addCookies([{ name: 'vz_client', value: sharonCookie.split('=').slice(1).join('='), domain: HOST, path: '/' }]);
  const page = await ctx.newPage();
  /* Both on a device opening her app for the first time (the preview draws the Home Screen card as on her phone the first time);
     Rob's browser as it is on the admin host (vz_boot set). */
  /* A new tip a day is hers alone (tipRule.js: nothing is new to him), so each page of hers opens as on a day of its own and both
   * sides show the page's tip, in the same words. */
  await page.addInitScript((rob) => { try { localStorage.setItem('vz_theme', 'dark'); if (rob) localStorage.setItem('vz_boot', '1'); else localStorage.removeItem('vz-tip-day'); } catch { /* none */ } }, !her);
  const writes = []; const doorHits = []; const errors = [];
  page.on('request', (q) => {
    const u = new URL(q.url());
    if (!u.pathname.startsWith('/api/')) return;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method())) writes.push(`${q.method()} ${u.pathname}${u.search} ${(q.postData() || '').slice(0, 80)}`);
    if (u.pathname.startsWith('/api/portal') || u.pathname.startsWith('/api/app/')) doorHits.push(`${q.method()} ${u.pathname}`);
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/api/app/**', serveDoor(ctx));
  await page.route('**/api/portal**', serveDoor(ctx));
  await page.route('**/api/admin/**', serveAdmin);
  await page.route('**/api/push-key**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"key":""}' }));
  return { ctx, page, writes, doorHits, errors };
}
const go = (p, rel) => p.goto(BASE + rel, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
const count = (loc) => loc.count().catch(() => 0);
const text = (loc) => loc.first().innerText({ timeout: 3000 }).catch(() => '');
const ROOT = '.pa-root';

const dbMark = () => ({ at: _log.length, snap: JSON.stringify(_stores), by: adminWrites.length });
const dbSince = (m) => { const by = adminWrites.slice(m.by); const ops = by.length ? [...new Set(by)] : _log.slice(m.at).filter(e => WRITE_OPS.has(e.op)).map(e => `${e.op} ${e.collection}`); return { ops, changed: JSON.stringify(_stores) !== m.snap }; };

/** A screen once it has settled: the root drawn, no skeleton, the reads done. */
async function settle(p) {
  await p.locator(ROOT).first().waitFor({ timeout: 12000 }).catch(() => {});
  await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await p.waitForFunction((root) => { const r = document.querySelector(root); return !!r && !r.querySelector('.v-skel, [data-state="loading"]'); }, ROOT, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(SETTLE);
}
/** What a screen is: its text, its controls, its blocks, and a screenshot with the dates masked in the page itself. */
async function capture(p) {
  await settle(p);
  const raw = await p.locator(ROOT).first().innerText({ timeout: 4000 }).catch(() => '');
  const blocks = await p.locator(`${ROOT} [data-block]`).evaluateAll(els => els.map(e => e.getAttribute('data-block'))).catch(() => []);
  const aria = await p.locator(ROOT).first().ariaSnapshot({ timeout: 6000 }).catch(() => '');
  await p.evaluate((src) => {
    const re = new RegExp(src, 'g');
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (re.test(n.nodeValue)) { re.lastIndex = 0; n.nodeValue = n.nodeValue.replace(re, '#'); }
    const s = document.createElement('style'); s.textContent = '*,*::before,*::after{caret-color:transparent!important}'; document.head.appendChild(s);
    document.activeElement?.blur?.();
  }, DATE_SRC).catch(() => {});
  await p.waitForTimeout(150);
  const png = await p.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', timeout: 20000 }).catch(() => null);
  return { text: maskText(raw), blocks, controls: controlsOf(aria), png, root: raw.length > 0 };
}
/** The preview toast for this verb, on screen within a few seconds. */
const toastFor = (p, verb) => p.getByText(TOAST(verb), { exact: false }).first().waitFor({ timeout: 4000 }).then(() => true).catch(() => false);
/** Where in the app a page ended up, whoever is looking: /tasks lands on /needs for both. */
const placeOf = (p, base) => new URL(p.url()).pathname.replace(base, '') || '/';
const sheetOf = (p) => p.locator('[role="dialog"], .v-sheet, .pa-sheet').last();

const summary = [];
for (const portal of PORTALS) {
  for (const dev of DEVICES) {
    scope = [];
    const tag = `${portal.id} ${dev.id}`;
    console.log(`\n# ${tag} (${dev.width}x${dev.height})`);
    const H = await session(dev, { her: true });
    const P = await session(dev, { her: false });
    const stats = { tabs: 0, controls: 0, blocks: 0, maxPx: 0, writes: 0, taps: 0 };

    /* 1. Every tab: her screen, then the preview's, compared. */
    for (const tab of portal.tabs) {
      const where = `${tag} ${tab || '/'}`;
      await go(H.page, portal.her + tab);
      const her = await capture(H.page); const herAt = placeOf(H.page, portal.her);
      await H.page.goto('about:blank').catch(() => {}); // her page quiet while the preview is open, so any write is the preview's
      const mark = dbMark();
      await go(P.page, bare(portal.pv + tab));
      const pv = await capture(P.page); const pvAt = placeOf(P.page, portal.pv);
      const db = dbSince(mark);
      stats.tabs++;
      ok(her.root && pv.root, `${where}: both screens drew her app (hers ${her.root}, preview ${pv.root})`);
      ok(herAt === pvAt, `${where}: ended on different screens, hers ${herAt} / preview ${pvAt}`);
      ok(her.text === pv.text, `${where}: text differs, ${firstDiff(her.text, pv.text)}`);
      const cd = diffList(her.controls, pv.controls);
      ok(!cd.onlyHers.length && !cd.onlyPreview.length, `${where}: controls differ, only hers [${cd.onlyHers.slice(0, 5).join(', ')}] only the preview's [${cd.onlyPreview.slice(0, 5).join(', ')}]`);
      ok(her.blocks.join(',') === pv.blocks.join(','), `${where}: block order differs, hers ${her.blocks.join(',')} / preview ${pv.blocks.join(',')}`);
      stats.controls = Math.max(stats.controls, pv.controls.length); stats.blocks = Math.max(stats.blocks, pv.blocks.length);
      if (her.png && pv.png) {
        const px = await pixelDiff(her.png, pv.png, P.page);
        stats.maxPx = Math.max(stats.maxPx, px.ratio);
        ok(px.ratio < PIXEL_LIMIT, `${where}: screenshots ${(px.ratio * 100).toFixed(2)}% apart (${px.size}), the limit is 1%`);
        if (SHOTS && px.ratio > 0.001) { const n = `${portal.id}-${dev.id}-${(tab || 'home').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}`; fs.writeFileSync(path.join(SHOTS, `${n}-her.png`), her.png); fs.writeFileSync(path.join(SHOTS, `${n}-preview.png`), pv.png); }
      } else ok(false, `${where}: a screenshot failed (hers ${!!her.png}, preview ${!!pv.png})`);
      ok(!db.ops.length && !db.changed, `${where}: the preview wrote to the database (${db.ops.join(', ') || 'the store changed'})`);
    }

    /* 2. The new pieces reach what she sees: Main counts the form she started; Legacy's Home lists the ask and the form; the
          trucking layout's Projects block opens each project's stages with Rob's line, and its Steps block carries the line. */
    if (portal.id === 'main') {
      await go(P.page, bare(`${portal.pv}/needs`)); await settle(P.page); // Home draws the one next thing; everything waiting is on Needs you
      const t = await text(P.page.locator(ROOT));
      ok(/\b1 of \d+ answered\b/.test(t), `${tag}: Needs you on Main counts the form she started (1 of n answered)`);
    }
    if (portal.id === 'legacy') {
      await go(P.page, bare(`${portal.pv}/needs`)); await settle(P.page); // Home draws the one next thing; everything waiting is on Needs you
      const t = await text(P.page.locator(ROOT));
      ok(t.includes(ASK_Q) && t.toLowerCase().includes((intake?.title || 'Brand intake').toLowerCase()) && /\b1 of \d+ answered\b/.test(t), `${tag}: the preview lists her forms: the ask, ${intake?.title} and 1 of n answered`);
    }
    if (portal.id === 'trucking') {
      for (const [who, S, url] of [['hers', H, portal.her], ['the preview', P, bare(portal.pv)]]) {
        await go(S.page, url); await settle(S.page);
        const steps = S.page.locator('[data-block="steps"]').first();
        if (!(await text(steps)).includes(STEP_LINE)) await steps.locator('[aria-current="step"]').first().click({ timeout: 2000 }).catch(() => {});
        await S.page.waitForTimeout(300);
        ok((await text(S.page.locator(ROOT))).includes(STEP_LINE), `${tag}: ${who}: the Steps block carries the line of the step she is on`);
        /* A project opens (a control named by it), its stages are controls, and the stage she is on says Rob's own line. */
        const proj = S.page.locator('[data-block="projects"]').first();
        const open = proj.getByRole('button', { name: /Fleet website/ }).or(proj.getByRole('link', { name: /Fleet website/ }));
        const n = await count(open);
        const before = (await text(S.page.locator('body'))).includes(FLEET_LINE);
        if (n) await open.first().click({ timeout: 3000 }).catch(() => {});
        await S.page.waitForTimeout(500);
        const stages = await count(proj.locator('[data-stage], [aria-current="step"]'));
        if (!(await text(S.page.locator('body'))).includes(FLEET_LINE)) await proj.locator('[aria-current="step"]').first().click({ timeout: 3000 }).catch(() => {});
        await S.page.waitForTimeout(500);
        const after = (await text(S.page.locator('body'))).includes(FLEET_LINE);
        ok(n >= 1 && stages >= 2 && after, `${tag}: ${who}: the projects block opens each project's stages with Rob's line (${n} project control, ${stages} stages, the line ${before ? 'already shown' : 'not shown'} before, ${after ? 'shown' : 'not shown'} after the taps)`);
        await S.page.keyboard.press('Escape').catch(() => {});
      }
    }

    /* 3. The preview's write controls: each draws, each tap is the toast naming her, its state is put back, nothing is sent. */
    const mark = dbMark();
    const w0 = P.writes.length; const d0 = P.doorHits.length;
    {
      await go(P.page, bare(portal.pv)); await settle(P.page);
      const msg = P.page.getByRole('button', { name: 'Message Rob' });
      if (ok(await count(msg) >= 1, `${tag}: the preview draws Message Rob`)) {
        await msg.first().click({ timeout: 3000 }).catch(() => {});
        const sh = sheetOf(P.page);
        await sh.locator('textarea').first().fill('Is the trucking page next?', { timeout: 3000 }).catch(() => {});
        await sh.getByRole('button', { name: /^Send$/ }).first().click({ timeout: 3000 }).catch(() => {});
        ok(await toastFor(P.page, 'send this'), `${tag}: Send in Message Rob shows "${TOAST('send this')}"`);
        stats.taps++;
        await P.page.keyboard.press('Escape').catch(() => {});
      }
    }
    if (portal.id !== 'main') {
      /* A task Rob gave her: its row on Needs you opens its own screen, and I did this there is the tick. */
      const [taskId, taskText] = portal.id === 'legacy' ? ['pt1', 'Upload your license card'] : ['tt1', 'Send me your DOT number'];
      await go(P.page, bare(portal.pv + '/tasks')); await settle(P.page);
      await P.page.locator('[data-section="needs"]').getByRole('button', { name: new RegExp(taskText) }).first().click({ timeout: 3000 }).catch(() => {});
      const did = P.page.locator(`[data-page="task"][data-task="${taskId}"] [data-action="did-this"]`);
      await did.first().waitFor({ timeout: 5000 }).catch(() => {});
      if (ok(await count(did) === 1, `${tag}: the preview's list opens the task Rob gave her, with I did this`)) {
        await did.click({ timeout: 3000 }).catch(() => {});
        ok(await toastFor(P.page, 'tick this task'), `${tag}: I did this shows "${TOAST('tick this task')}"`);
        await P.page.waitForTimeout(600);
        ok(await count(did) === 1, `${tag}: the task is still there after the toast`);
        stats.taps++;
      }
      await go(P.page, bare(portal.pv + '/tasks')); await settle(P.page);
      const box = P.page.locator('[data-portal="tasks"]').getByRole('checkbox').first();
      if (ok(await count(box) >= 1, `${tag}: the preview's Tasks screen draws her boxes`)) {
        const was = await box.getAttribute('aria-checked').catch(() => '');
        await box.click({ timeout: 3000 }).catch(() => {});
        ok(await toastFor(P.page, 'tick this task'), `${tag}: a tick shows "${TOAST('tick this task')}"`);
        await P.page.waitForTimeout(1200);
        ok(await box.getAttribute('aria-checked').catch(() => '') === was, `${tag}: the box is put back (${was})`);
        stats.taps++;
      }
      const add = P.page.locator('[data-portal="tasks"]').getByRole('button', { name: /^Add/ }).first();
      if (ok(await count(add) >= 1, `${tag}: the preview's Tasks screen draws Add`)) {
        await add.click({ timeout: 3000 }).catch(() => {});
        const sh = P.page.locator('[data-sheet="task-add"]').first();
        await sh.locator('textarea, input[type="text"]').first().fill('Find the old logo files', { timeout: 3000 }).catch(() => {});
        await sh.getByRole('button', { name: 'Add task' }).first().click({ timeout: 3000 }).catch(() => {});
        ok(await toastFor(P.page, 'add this task'), `${tag}: Add task shows "${TOAST('add this task')}"`);
        stats.taps++;
        await P.page.keyboard.press('Escape').catch(() => {});
      }
    }
    if (portal.id === 'trucking') {
      await go(P.page, bare(portal.pv)); await settle(P.page);
      const box = P.page.locator('[data-block="tasks"]').getByRole('checkbox').first();
      if (ok(await count(box) >= 1, `${tag}: the tasks block draws her box`)) {
        await box.click({ timeout: 3000 }).catch(() => {});
        ok(await toastFor(P.page, 'tick this task'), `${tag}: the tasks block's tick shows the toast`);
        stats.taps++;
      }
    }
    if (portal.id === 'legacy') {
      await go(P.page, bare(`${portal.pv}/forms/${askForm?.id}`)); await settle(P.page);
      const field = P.page.locator(`${ROOT} textarea`).first();
      if (ok(await count(field) >= 1, `${tag}: the ask draws its answer field`)) {
        await field.fill('Eight to six on weekdays.', { timeout: 3000 }).catch(() => {});
        await P.page.waitForTimeout(3200); // past the autosave's second and a half, and its first retry
        ok(await field.inputValue().catch(() => '') === 'Eight to six on weekdays.', `${tag}: typing works in the preview`);
        ok(!(await P.page.getByText(/^Preview: Sharon would/).count().catch(() => 0)), `${tag}: typing shows no toast (the autosave is off in the preview)`);
      }
    }
    {
      /* Sign out and Settings draw on her You; in the preview a tap there signs no one out and leaves nothing. */
      await go(P.page, bare(`${portal.pv}/you`)); await settle(P.page);
      const out = P.page.getByRole('button', { name: 'Sign out' }).or(P.page.getByRole('link', { name: 'Sign out' }));
      if (await count(out)) { await out.first().click({ timeout: 3000 }).catch(() => {}); await P.page.waitForTimeout(800); }
      ok(/\/admin\/preview\/portal\//.test(new URL(P.page.url()).pathname), `${tag}: Sign out in the preview stays in the preview (${new URL(P.page.url()).pathname})`);
    }
    const db = dbSince(mark);
    const sent = P.writes.slice(w0); const hits = P.doorHits.slice(d0);
    ok(!sent.length, `${tag}: a POST, PATCH or DELETE left the preview (${sent.slice(0, 3).join(' | ')})`);
    ok(!P.writes.length, `${tag}: no POST, PATCH or DELETE left the preview page at all (${P.writes.length})`);
    ok(!P.doorHits.length && !hits.length, `${tag}: the preview never called her door (${P.doorHits.slice(0, 3).join(' | ')})`);
    ok(!db.ops.length && !db.changed, `${tag}: the taps wrote nothing to the database (${db.ops.join(', ') || (db.changed ? 'the store changed' : '')})`);
    ok(!P.errors.length && !H.errors.length, `${tag}: no page errors (${[...H.errors, ...P.errors].slice(0, 2).join(' | ').slice(0, 200)})`);
    stats.writes = P.writes.length;
    await H.ctx.close(); await P.ctx.close();
    const pass = scope.length === 0;
    const line = `${pass ? 'ok  ' : 'FAIL'} ${tag}: ${stats.tabs} tabs, ${stats.controls} controls, ${stats.blocks} blocks, pixels at most ${(stats.maxPx * 100).toFixed(2)}% apart, ${stats.taps} taps, ${stats.writes} writes${pass ? '' : `, ${scope.length} failed`}`;
    summary.push(line); console.log(line);
  }
}
/* Preview frame fix: the frame page fails loudly. The bare page posts preview-ready, so a good load never shows the line; a bare
   page that never answers (what a header that blocks framing looks like from inside) shows it within eight seconds, with a link
   to the same ?bare=1 URL. */
{
  const tag = 'frame ready line';
  const dev = DEVICES.find(d => d.id === 'computer') || DEVICES[0];
  const good = await session(dev, { her: false });
  await go(good.page, `/admin/preview/portal/${HOME}`);
  await good.page.locator('[data-preview-iframe]').first().waitFor({ timeout: 15000 }).catch(() => {});
  await good.page.waitForTimeout(9500);
  ok(await count(good.page.locator('[data-preview-iframe]')) === 1 && await count(good.page.locator('[data-preview-stuck]')) === 0, `${tag}: a load that posts preview-ready shows no fallback line after nine and a half seconds`);
  await good.ctx.close();
  const dead = await session(dev, { her: false });
  await dead.page.route(/\/admin\/preview\/portal\/.*[?&]bare=1/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>blocked</title>' }));
  await go(dead.page, `/admin/preview/portal/${HOME}`);
  const src = await dead.page.locator('[data-preview-iframe]').first().getAttribute('src', { timeout: 15000 }).catch(() => '');
  const early = await count(dead.page.locator('[data-preview-stuck]'));
  await dead.page.locator('[data-preview-stuck]').first().waitFor({ timeout: 10000 }).catch(() => {});
  const line = await text(dead.page.locator('[data-preview-stuck]'));
  const href = await dead.page.locator('[data-preview-stuck] a').first().getAttribute('href').catch(() => '');
  ok(early === 0 && line.trim() === 'The preview could not load. Open it in a new tab' && !!src && href === src && /[?&]bare=1$/.test(href), `${tag}: a bare page that never answers shows "${line.trim()}" linking ${href} (the iframe's ${src}; shown at once ${early})`);
  await dead.ctx.close();
}
finish();

function finish() {
  console.log('\n# summary');
  for (const l of summary) console.log(l);
  const good = summary.filter(l => l.startsWith('ok')).length;
  console.log(`\n${good} of ${summary.length} portal x device passed; ${passes} checks passed, ${fails} failed`);
  if (browser) browser.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fails ? 1 : 0);
}
