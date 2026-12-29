/* The Sharon walk (portal fixes, M5): her account as it stands on Dec 17, rebuilt in a fake database and served by the REAL
 * handlers (a copy of api/ with scripts/fake-mongo.js), walked in a browser at 390 and 1440. Nothing here reads or writes live
 * data; the ids, the names and the meeting are shaped like hers, the codes and tokens are made up here.
 *
 *   the account    Legacy Therapy (a client, the home, holds the code) and "Sharon's trucking business" linked with
 *                  portal.homeId and shown true; the trucking meeting is { date 2026-12-23, time 19:30, type call, gcal.meetUrl }
 *                  with no email on the record
 *   Main           her next call (the trucking call, 7:30 PM, with Join) and, on a computer, the sidebar; Rob's preview of it
 *                  (preview exact job: the bare route, ?bare=1, reading his admin route on the same handlers) says the same call
 *   trucking Home  the Steps bar, Collected and Let your team add some (a testimonials form Rob shared and lets her manage)
 *   a team member  the share page: the PIN, a send, Sent. Thank you., I'm done; then Collected counts one more
 *   portal asks    (docs/PORTAL-ASKS-DECISIONS.md) on Legacy Therapy: her Tasks screen, a tick on her own task (task_done
 *                  through the real door), Add task for Rob through the sheet (task_add, Rob's push with no task text, the
 *                  task under What Rob is on), an ask Rob sent autosaved as she types (Saving, then Saved) and still there
 *                  when she comes back after Done for now, and the review ask on Home once the website project is delivered
 *   inline forms   (docs/INLINE-FORMS-DECISIONS.md) a draft Business questions placed on the trucking Home (never sent, no push):
 *                  Main's Needs you counts it and a tap opens it in view; the tips (role note, 13px, the X at 44px hides one on
 *                  this device, kept after a reload, no request); the form inline in four sections, three answers saved by
 *                  themselves, 3 of 12 after she leaves and comes back, Send to Rob then Send changes; Legacy Home as Rob built
 *                  it with Testimonials inline (Add yours with the consent, Collected counting hers, the team card); Rob's
 *                  preview of both Homes draws the same blocks in the same order, takes typing and saves nothing
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/sharon-walk.mjs
 *   WALK_SHOTS=reports/portal-fixes-shots saves the screens at 390 and 1440. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { chromium } from 'playwright-core';
import { clientSignIn } from './client-signin.mjs';

/* The clock: Dec 17, 2026 at 10:00 AM in New York, the day her account is rebuilt from, six days before her call. The same shift runs
   here, so the real handlers and the seeds read it, and in every page (session() below), so the two agree. Time keeps running.
   setClock moves both on: a page reads the new offset at its next load. */
const PIN = Date.parse('2026-12-17T15:00:00.000Z');
const DAY = 864e5;
const shift = (off) => {
  const R = Date; const clock = { off };
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + clock.off); } static now() { return R.now() + clock.off; } static [Symbol.hasInstance](x) { return x instanceof R; } }
  globalThis.Date = D;
  return clock;
};
const realNow = Date.now.bind(Date);
const clock = shift(PIN - realNow());
const clockInit = { content: `(${shift.toString()})((() => { try { return Number(localStorage.getItem('walk-clock')) || ${clock.off}; } catch { return ${clock.off}; } })());` };
const setClock = async (page, at) => { clock.off = at - realNow(); await page.evaluate((v) => localStorage.setItem('walk-clock', v), String(clock.off)); };

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.WALK_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };

/* The real handlers over a fake database. */
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'sharon-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__pushes ||= []).push({ to: 'rob', ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__pushes ||= []).push({ to: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { (globalThis.__emails ||= []).push(1); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'walk-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores } = await load('_lib/mongo.js');
const showcase = (await load('showcase.js')).default;
const adminIndex = (await load('admin/index.js')).default;
const { signSession } = await load('_lib/auth.js');
const adminCookie = `vz_admin=${signSession()}`;
const signIn = clientSignIn({ load, stores: _stores });
const fakeRes = () => ({ _status: 200, _json: null, _body: '', _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = b; this.headersSent = true; return this; }, end(b) { if (b) this._body = b; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; return this; }, getHeader(k) { return this._headers[k]; } });
const admin = async (method, query, body) => { const res = fakeRes(); await adminIndex({ method, query: { r: 'forms', ...query }, body, headers: { cookie: adminCookie }, url: '/api/admin/index?r=forms', socket: {} }, res); return res; };

const HOME = '6b0ef2f24a5bc2f1c4a203e3'; const TRUCK = '6b24accf511b676de9da78f2';
const MEET = 'https://meet.google.com/abc-defg-hij';
/* She was shown around months ago (tips wait for the walkthrough to finish, so an account that is new has none). */
_stores.call_leads = [
  { _id: HOME, business: 'Legacy Therapy', askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-09-01T12:00:00.000Z', portal: { token: 'ptokWALKhomeaaaaaaaaaaaa', businesses: [TRUCK], tour: { v: 1, done: ['code', 'switch', 'needs', 'task', 'approve', 'idea', 'find', 'message'], startedAt: '2026-10-01T12:00:00.000Z', finishedAt: '2026-10-01T12:05:00.000Z', how: 'done' }, look: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site' } } },
  { _id: TRUCK, business: "Sharon's trucking business", askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-12-10T12:00:00.000Z',
    meeting: { date: '2026-12-23', time: '19:30', type: 'call', gcal: { meetUrl: MEET } },
    portal: { homeId: HOME, shown: true, look: { short: 'Thomas Trucking', initials: 'TT', color: '#047857', status: 'Getting started' } } },
];
_stores.forms = []; _stores.form_responses = []; _stores.settings = []; _stores.projects = [];
/* Rob's side, through his own route: a testimonials form on the trucking business, sent, shared by link, Sharon may manage it. */
const testi = (await admin('POST', {}, { leadId: TRUCK, templateId: 'testimonials' }))._json.form;
await admin('PATCH', {}, { id: testi.id, set: { title: 'What drivers say' } });
await admin('POST', { a: 'sent' }, { id: testi.id, via: 'sms' }); // the way LinkSend's onSent marks it, after Rob's tap
const on = await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'on' });
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'manage', value: true });
const LINK = on._json?.share?.link || ''; const TEAM_PIN = on._json?.share?.pin || '';
const TOKEN = LINK.split('/f/')[1] || '';
ok(/^[A-Za-z0-9_-]{22}$/.test(TOKEN) && /^\d{4}$/.test(TEAM_PIN), 'Rob shares the form through his own route: a 22 character link and a four digit PIN');
_stores.call_leads[1].portal.layout = { tabs: [
  { id: 'home', name: 'Home', icon: 'home', blocks: [
    { id: 'w0', type: 'steps', title: 'Your trucking setup', text: '', label: '', action: '', url: '', ref: '', steps: ['Paperwork', 'Insurance', 'Trucks on the road'], current: 1 },
    { id: 'w1', type: 'text', title: '', text: 'Here is where the trucking side stands.', label: '', action: '', url: '', ref: '' },
    { id: 'w2', type: 'card', title: 'Our next call', text: '', label: '', action: '', url: '', ref: 'meetings' },
    { id: 'w3', type: 'form', title: 'What drivers say', text: '', label: '', action: '', url: '', ref: String(testi.id) },
  ] },
  { id: 'money', name: 'Money', icon: 'money', blocks: [{ id: 'w4', type: 'card', title: '', text: '', label: '', action: '', url: '', ref: 'invoices' }] },
] };
/* Portal asks: two tasks Rob marked for her (one ticked at each width), a delivered website project with a review link for
   the review ask, and an ask Rob sent through his own route. */
_stores.call_leads[0].checklists = [{ id: 'wl', name: 'Getting started', items: [
  { id: 'wt390', text: 'Upload your DOT card', client: true }, { id: 'wt1440', text: 'Send the insurance card', client: true },
  { id: 'wo390', text: 'Call the insurance office', client: true, addedBy: 'client' }, { id: 'wo1440', text: 'Order new business cards', client: true, addedBy: 'client' },
  { id: 'wr1', text: 'Set up the supervision page', share: true }] }];
_stores.call_leads[0].reviews = { visualize: { token: 'rvwWALKlegacyaaaaaaaaaaa' } };
_stores.projects.push({ _id: 'walkp1', leadId: HOME, name: 'Supervision site', kind: 'website', stage: 'delivered', createdAt: '2026-09-02T12:00:00.000Z', deliveredAt: '2026-12-12T17:00:00.000Z', invoices: [] });
const ASK_Q = 'What hours does dispatch answer the phone?';
const askForm = (await admin('POST', { a: 'ask' }, { leadId: HOME, question: ASK_Q }))._json?.form;
/* Reviewer E: an ask on a business whose portal is a layout Rob built still leads that business's first tab. */
const TRUCK_Q = 'How many trucks run on a normal week?';
const truckAsk = (await admin('POST', { a: 'ask' }, { leadId: TRUCK, question: TRUCK_Q }))._json?.form;
ok(!!askForm?.id && askForm.kind === 'ask', 'Rob asks her one thing through his own route (POST ?a=ask)');
const leadOf = (id) => _stores.call_leads.find(l => String(l._id) === id);
const itemsOf = (id) => (leadOf(id).checklists || []).flatMap(l => l.items || []);
/* Inline forms job, placed forms (her account's real shape): the trucking Home holds a form block on Business questions, a draft
   Rob never sent (the twelve questions in four sections from the business-questions-trucking template, made through his own
   route); placing it is what opens it to her. Each width gets a fresh copy in the same block (w5), so the walk at 1440 starts
   from nothing answered too, and the copy it replaces is no longer placed. Legacy Therapy's Home holds Testimonials, a collect
   form Rob shared by link and lets her manage, never sent either; that layout is put on her Legacy lead only for the inline step
   below (her classic Legacy Home, with the review ask and the Your tasks row, is walked first) and taken off again after it. */
const BQ_BLOCK = 'w5';
const pushCount = () => (globalThis.__pushes || []).length;
async function placeBq() {
  const f = (await admin('POST', {}, { leadId: TRUCK, templateId: 'business-questions-trucking' }))._json?.form;
  const tab = leadOf(TRUCK).portal.layout.tabs[0];
  const blocks = tab.blocks.filter(b => b.id !== BQ_BLOCK);
  blocks.splice(blocks.findIndex(b => b.id === 'w3'), 0, { id: BQ_BLOCK, type: 'form', title: '', text: '', label: '', action: '', url: '', ref: String(f?.id) });
  tab.blocks = blocks;
  return f;
}
const legTesti = (await admin('POST', {}, { leadId: HOME, templateId: 'testimonials' }))._json?.form;
const legOn = await admin('PATCH', { a: 'share' }, { id: legTesti?.id, op: 'on' });
await admin('PATCH', { a: 'share' }, { id: legTesti?.id, op: 'manage', value: true });
ok(!!legTesti?.id && legTesti.title === 'Testimonials' && /\/f\//.test(legOn._json?.share?.link || ''), 'Legacy Therapy has Testimonials, shared by link through Rob\'s route and never sent');
const LEG_LAYOUT = () => ({ tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks: [
  { id: 'l1', type: 'text', title: '', text: 'Your supervision site, and what I need from you.', label: '', action: '', url: '', ref: '' },
  { id: 'l2', type: 'form', title: '', text: '', label: '', action: '', url: '', ref: String(legTesti?.id) },
] }] });
const formDoc = (id) => (_stores.forms || []).find(x => String(x._id) === String(id));
const responsesOf = (id) => (_stores.form_responses || []).filter(x => x.formId === String(id));
/* The top level blocks of a page, in order (a block inside a card block is part of it). */
const blockOrder = (pg) => pg.locator('.pa-root [data-block]').evaluateAll(els => els.filter(e => !e.parentElement?.closest('[data-block]')).map(e => [e.getAttribute('data-block'), e.getAttribute('data-ref'), e.getAttribute('data-entry') ? 'entry' : '', e.getAttribute('data-collect') ? 'collect' : ''].filter(Boolean).join(':')));
const sharonCookie = await signIn(_stores.call_leads[0].portal.token);
ok(/^vz_client=/.test(sharonCookie), 'Sharon signs in with her code (a test code set here, never a real one)');

/* The browser's /api/app and /api/portal go to the real showcase handler; nothing else is served from here. */
const asReq = async (r) => {
  const u = new URL(r.request().url()); const h = await r.request().allHeaders();
  let body; try { body = JSON.parse(r.request().postData() || 'null') ?? undefined; } catch { body = undefined; }
  const query = Object.fromEntries(u.searchParams.entries());
  if (u.pathname.startsWith('/api/app/')) Object.assign(query, { r: 'app', a: u.pathname.split('/').pop() });
  else Object.assign(query, { r: 'portal' });
  return { method: r.request().method(), query, body, headers: { cookie: h.cookie || '', 'x-forwarded-for': '198.51.100.7', 'user-agent': 'walk' }, url: u.pathname + u.search, socket: {} };
};
const serve = (ctx) => async (r) => {
  const req = await asReq(r); const res = fakeRes();
  await showcase(req, res);
  const sc = [].concat(res._headers['Set-Cookie'] || []);
  for (const c of sc) { const m = /^([^=]+)=([^;]*)/.exec(c); const p = /Path=([^;]+)/.exec(c); const gone = /Max-Age=0/.test(c); if (m) await ctx.addCookies([{ name: m[1], value: gone ? '' : m[2], domain: '127.0.0.1', path: p ? p[1].trim() : '/', expires: gone ? 1 : -1 }]).catch(() => {}); }
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};
/* Rob's admin route (his preview's reads), on the real handlers behind his cookie. */
const serveAdmin = async (r) => {
  const u = new URL(r.request().url()); const name = u.pathname.replace(/^\/api\/admin\/?/, '').split('/')[0] || '';
  let body; try { body = JSON.parse(r.request().postData() || 'null') ?? undefined; } catch { body = undefined; }
  const res = fakeRes();
  await adminIndex({ method: r.request().method(), query: { ...Object.fromEntries(u.searchParams.entries()), r: name }, body, headers: { cookie: adminCookie }, url: `/api/admin/index?r=${name}`, socket: {} }, res);
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, cookie) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/New_York', locale: 'en-US' });
  if (cookie) { const [n, v] = cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: '127.0.0.1', path: '/' }]); }
  await ctx.addInitScript(clockInit);
  const page = await ctx.newPage();
  page.setDefaultTimeout(3000); // a part that is not there is a FAIL line, not half a minute
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  await page.route('**/api/app/**', serve(ctx));
  await page.route('**/api/portal**', serve(ctx));
  await page.route('**/api/push-key**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"key":""}' }));
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const go = (p, rel) => p.goto(BASE + rel, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const shot = async (p, name, width) => { if (!SHOTS) return; await p.waitForTimeout(900); await p.screenshot({ path: path.join(SHOTS, `${name}-${width}.png`) }).catch(() => {}); };
const text = (loc) => loc.first().innerText().catch(() => '');
const count = (loc) => loc.count().catch(() => 0);

for (const width of [390, 1440]) {
  const desk = width >= 1024;
  console.log(`\n# ${width}px`);
  const pushesBefore = pushCount();
  const bq = await placeBq();
  ok(!!bq?.id && formDoc(bq.id)?.status === 'draft' && !formDoc(bq.id)?.sentAt && (bq.fields || []).filter(f => f.type !== 'heading').length === 12 && (bq.fields || []).filter(f => f.type === 'heading').length === 4 && pushCount() === pushesBefore,
    'Rob places a draft Business questions (12 questions, 4 headings) on the trucking Home: still a draft, no sentAt, no push');
  const { ctx, page: p, errors } = await session(width, sharonCookie);
  await go(p, '/app');
  await p.locator('.pa-root[data-portal="main"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const body = await text(p.locator('.pa-root'));
  ok(/Legacy Therapy/.test(body) && /Thomas Trucking/.test(body), 'Main lists both businesses');
  /* Portal next: the one thing that needs her first leads All businesses with the screen's one filled button, and a call days out takes
     no place there (it leads from ten minutes before; the end of this walk moves the clock there). Our call says when it is. */
  ok(await count(p.locator('[data-section="next"]')) === 1 && await p.locator('[data-section="next"]').getAttribute('data-kind').catch(() => 'call') !== 'call' && await count(p.locator('.pa-col .v-btn--primary:not(.pa-msg)')) === 1, `Main leads with the one next thing and one filled button, the call days out not in its place (${(await text(p.locator('[data-section="next"]'))).replace(/\s+/g, ' ').slice(0, 90)})`);
  await shot(p, 'main', width);
  if (desk) ok(await count(p.locator('.pa-side')) === 1 && await count(p.locator(`.pa-side [data-side-biz="${HOME}"]`)) === 1 && await count(p.locator(`.pa-side [data-side-biz="${TRUCK}"]`)) === 1 && /Thomas Trucking/.test(await text(p.locator('.pa-side'))), 'the sidebar with both businesses (a Needs you row each)');
  /* Her next call, the soonest across her businesses, on Main's Our call: the day and time in New York, which business, Add to calendar,
     and no Join before it opens, only the line that says when it does. */
  const callOf = async (pg) => {
    const c = pg.locator('.pa-call').first();
    return { when: (await text(c.locator('[data-call-when]'))).trim(), biz: await c.locator('.pa-meet-biz').getAttribute('data-biz').catch(() => ''), phase: await c.locator('[data-call-phase]').first().getAttribute('data-call-phase').catch(() => ''), ics: await count(c.locator('[data-action="ics"]')), join: await count(c.locator('[data-action="join"]')), words: (await text(c)).replace(/\s+/g, ' ') };
  };
  await go(p, '/app/call');
  await p.locator('[data-call-when]').first().waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(600);
  const hers = await callOf(p);
  ok(hers.when === 'Wed, Dec 23 at 7:30 PM' && hers.biz === TRUCK && /Thomas Trucking/.test(hers.words), `Main shows her next call, the trucking one, Wed, Dec 23 at 7:30 PM in New York (${hers.when})`);
  ok(hers.phase === 'early' && hers.ics === 1 && hers.join === 0 && /The Join button shows up here 10 minutes before/.test(hers.words) && /Google Meet · 30 min/.test(hers.words), `the call is days out: Google Meet · 30 min, Add to calendar, no Join yet and the line that says when it opens (${hers.words.slice(0, 140)})`);
  await shot(p, 'call', width);
  {
    /* Rob's preview of her Main: the same next call, the same Add to calendar, and nothing posted. */
    const R = await session(width, '');
    await R.page.route('**/api/admin/**', serveAdmin);
    const rposts = []; R.page.on('request', (q) => { if (!['GET', 'HEAD'].includes(q.method()) && /\/api\//.test(q.url())) rposts.push(`${q.method()} ${new URL(q.url()).pathname}`); });
    await go(R.page, `/admin/preview/portal/${HOME}?bare=1`);
    await R.page.locator('.pa-root[data-portal="main"]').waitFor({ timeout: 10000 }).catch(() => {});
    await R.page.waitForTimeout(1200);
    ok(await count(R.page.locator('.pa-biz[data-biz]')) === 2 && await count(R.page.locator('[data-section="next"]')) === 1, "Rob's preview of her Main draws both businesses and the next thing");
    await go(R.page, `/admin/preview/portal/${HOME}/call?bare=1`);
    await R.page.locator('[data-call-when]').first().waitFor({ timeout: 10000 }).catch(() => {});
    await R.page.waitForTimeout(600);
    const his = await callOf(R.page);
    ok(his.when === hers.when && his.when === 'Wed, Dec 23 at 7:30 PM', `Rob's preview of her Main says the same next call (${his.when})`);
    ok(his.phase === 'early' && his.ics === 1 && his.join === 0 && his.words === hers.words, 'and the same card, word for word: Add to calendar, and when Join opens');
    ok(rposts.length === 0 && R.errors.length === 0, `the preview posted nothing and threw nothing (${[...rposts, ...R.errors].join(' | ').slice(0, 160)})`);
    await R.ctx.close();
  }
  /* The Business questions placed on the trucking Home is on Main's Needs you, with its business, and a tap opens the form on its own
     screen inside that business; Back is the list she came from. */
  const needRow = (pg) => pg.locator(`[data-page="needs"] [data-need="form"][data-biz="${TRUCK}"]`).filter({ hasText: 'Business questions' });
  {
    await go(p, '/app/needs');
    await p.locator('[data-page="needs"]').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const needText = (await text(needRow(p))).replace(/\s+/g, ' ');
    ok(await count(needRow(p)) === 1 && /Thomas Trucking/.test(needText) && /12 questions/.test(needText) && !/answered/.test(needText), `Main's Needs you lists the placed Business questions, its 12 questions not started (${needText.slice(0, 110)})`);
    await needRow(p).click().catch(() => {});
    const full = p.locator(`[data-forms="form"][data-form-id="${bq?.id}"]`);
    await full.waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const box = await full.first().boundingBox().catch(() => null);
    const vh = await p.evaluate(() => window.innerHeight);
    const named = await full.getByLabel(/^Business name/).first().inputValue().catch(() => '');
    ok(new URL(p.url()).pathname === `/app/b/${TRUCK}/forms/${bq?.id}` && !!box && box.y >= -2 && box.y < vh * 0.6 && /1 of 12 answered/.test(await text(full.locator('.fm-head'))) && named === "Sharon's trucking business", `a tap opens the form in her trucking business, from its top, 1 of 12 answered: its first box holds the name on file, ${named} (${new URL(p.url()).pathname}, top at ${box ? Math.round(box.y) : 'none'} of ${vh}; ${(await text(full.locator('.fm-head'))).replace(/\s+/g, ' ')})`);
    ok((await text(full.locator('#fm-title'))) === 'Business questions', 'and its title is Business questions');
    await p.getByRole('button', { name: 'Back', exact: true }).first().click().catch(() => {});
    await p.locator('[data-page="needs"]').waitFor({ timeout: 6000 }).catch(() => {});
    ok(new URL(p.url()).pathname === '/app/needs', `Back is the list she came from (${new URL(p.url()).pathname})`);
  }

  /* Portal revamp 2: she gets to her trucking business through the switcher (a menu on a computer, a sheet on a phone), the way
     she would, not by URL: All businesses first, then her two shown businesses, and a pick opens it. */
  await go(p, '/app');
  await p.locator('.pa-root[data-portal="main"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(900);
  await p.locator('[data-switcher="button"]:visible').first().click().catch(() => {});
  await p.locator('[data-switcher="menu"]:visible').first().waitFor({ timeout: 4000 }).catch(() => {});
  const picks = await p.locator('[data-switcher="menu"]:visible [role="menuitemradio"]').evaluateAll(els => els.map(e => e.getAttribute('data-biz'))).catch(() => []);
  ok(picks.join(',') === `all,${HOME},${TRUCK}`, `the switcher lists All businesses and her two businesses (${picks.join(',')})`);
  await p.locator(`[data-switcher="menu"]:visible [data-biz="${TRUCK}"]`).first().click().catch(() => {});
  await p.locator('.pa-root[data-portal="business"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1200);
  ok(new URL(p.url()).pathname === `/app/b/${TRUCK}` && /Thomas Trucking/.test(await text(p.locator('[data-switcher="button"]:visible'))), `a pick opens her trucking business, named in the switcher (${new URL(p.url()).pathname})`);
  const steps = p.locator('.pa-steps-bar .pa-step');
  ok(await count(steps) === 3 && /Step 2 of 3/.test(await text(p.locator('.pa-root'))) && /Insurance/.test(await text(p.locator('.pa-steps-now'))), 'trucking Home: the Steps bar, Step 2 of 3, Insurance');
  /* Our next call on the page Rob built: the same call as Main's. */
  const bcall = await callOf(p);
  ok(bcall.when === 'Wed, Dec 23 at 7:30 PM' && bcall.ics === 1 && bcall.join === 0 && /Our next call/.test(bcall.words), `Rob's card on it says the same call, Add to calendar and no Join yet (${bcall.words.slice(0, 120)})`);
  /* An ask is one of the things that need her now, on every portal: the next thing leads the first tab Rob built, the ask is in its
     list, and a tap opens the question on its own screen. */
  ok(await p.locator('.pa-grid > .pa-gi').first().locator('[data-section="next"]').count() === 1, 'the next thing leads her first tab, though its portal is a layout Rob built');
  await go(p, `/app/b/${TRUCK}/needs`);
  const askRow = p.locator('[data-page="needs"] [data-need="ask"]').filter({ hasText: TRUCK_Q });
  await askRow.waitFor({ timeout: 10000 }).catch(() => {});
  ok(!!truckAsk?.id && await count(askRow) === 1, 'the ask Rob sent the trucking business is in the list of what needs her');
  await askRow.click().catch(() => {});
  const truckAskCard = p.locator(`[data-forms="ask"][data-form-id="${truckAsk?.id}"]`);
  await truckAskCard.waitFor({ timeout: 6000 }).catch(() => {});
  ok(await count(truckAskCard) === 1 && (await text(truckAskCard)).includes(TRUCK_Q) && await count(truckAskCard.locator('textarea')) === 1, 'and opens on its own screen: the question and one box');
  await go(p, `/app/b/${TRUCK}`);
  await p.locator('[data-blocks="true"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(900);
  /* A form Rob placed starts as one closed row and opens in its place: What drivers say opens on Add yours, then what is collected,
     then the team link. */
  const openRow = async (pg, id) => { const r = pg.locator(`[data-form-block="${id}"] [data-forms="open-row"]`); await r.waitFor({ timeout: 8000 }).catch(() => {}); const words = (await text(r)).replace(/\s+/g, ' '); await r.click().catch(() => {}); await pg.locator(`[data-form-block="${id}"] [data-inline="true"]`).waitFor({ timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(500); return words; };
  const col = p.locator('[data-collect="true"]');
  ok(await count(p.locator(`[data-form-block="${testi.id}"] [data-inline="closed"]`)) === 1 && !(await col.first().isVisible().catch(() => false)), 'What drivers say starts as one closed row');
  const drow = await openRow(p, testi.id);
  ok(/What drivers say/.test(drow) && await count(col) === 1 && /What drivers say/.test(await text(col)), `a tap opens it in place, Collected with it (${drow})`);
  const before = Number(await col.locator('.pa-cnum').first().getAttribute('data-count').catch(() => -1));
  const team = p.locator('[data-block="team-link"]');
  ok(await count(team) === 1 && (await text(team.locator('[data-link="true"]'))).endsWith(TOKEN.slice(-4)) && !(await text(team.locator('[data-link="true"]'))).includes(TOKEN), 'Let your team add some, with the team link (middle truncated, never raw)');
  await shot(p, 'trucking', width);
  await team.scrollIntoViewIfNeeded().catch(() => {});
  await team.getByRole('button', { name: 'Show' }).click().catch(() => {});
  await p.waitForTimeout(400);
  ok((await text(team.locator('.pa-team-pin'))).includes(TEAM_PIN), 'Show reveals the PIN Rob made (share_view_pin through the real door)');
  const href = decodeURIComponent(await team.locator('[data-action="text-team"]').first().getAttribute('href').catch(() => '') || '');
  ok(/^sms:/.test(href) && href.includes(TOKEN) && href.includes(TEAM_PIN), 'Text it to my team is an sms: link carrying the link and the PIN');
  await shot(p, 'collected', width);

  /* A team member on another device, no session. */
  const T = await session(width, '');
  await go(T.page, `/app/f/${TOKEN}`);
  await T.page.locator('#sh-pin-input').waitFor({ timeout: 10000 }).catch(() => {});
  ok(/Sharon at Thomas Trucking is collecting [^.]+\./.test(await text(T.page.locator('.sh-root'))) && /Enter the PIN Sharon sent you\./.test(await text(T.page.locator('.sh-root'))), 'the share page: Sharon at Thomas Trucking is collecting, Enter the PIN Sharon sent you');
  await shot(T.page, 'share-pin', width);
  await T.page.locator('#sh-pin-input').fill(TEAM_PIN).catch(() => {});
  const send = T.page.getByRole('button', { name: /^Send to Sharon$/ });
  await send.waitFor({ timeout: 8000 }).catch(() => {});
  ok(await count(send) === 1, 'the PIN opens the form (the real vz_form cookie)');
  await T.page.getByLabel('Your name').fill(`Driver ${width}`).catch(() => {});
  await T.page.getByLabel(/Name or initials/).fill(`D${width}`).catch(() => {});
  await T.page.getByLabel(/What changed/).fill('Loads went out on time all month.').catch(() => {});
  await T.page.getByLabel(/Yes, okay to post/).check().catch(() => {});
  await send.click().catch(() => {});
  await T.page.waitForTimeout(900);
  ok(/Sent\. Thank you\./.test(await text(T.page.locator('.sh-root'))), 'Sent. Thank you.');
  await T.page.getByRole('button', { name: "I'm done" }).click().catch(() => {});
  await T.page.waitForTimeout(400);
  await shot(T.page, 'share-done', width);
  ok(!(await T.ctx.cookies()).some(c => c.name === 'vz_client') && T.errors.length === 0, 'no client cookie on the team member\'s device and no page errors');
  await T.ctx.close();

  await go(p, `/app/b/${TRUCK}`);
  await p.waitForTimeout(900);
  const rowAfter = await openRow(p, testi.id);
  const after = Number(await p.locator('[data-collect="true"] .pa-cnum').first().getAttribute('data-count').catch(() => -1));
  ok(after === before + 1 && /from Driver/.test(await text(p.locator('[data-collect="true"]'))) && rowAfter.includes(`${after} collected`), `Collected counts the new one, from the sender, and so does its row (${before} to ${after}; ${rowAfter})`);

  /* Tips (portal next): one line above the block it is about, in Rob's I, role note, with an X labelled Hide this tip. One on a screen,
     one new one a day, so the days are walked: each day the next one shows by itself, in the page's order, its stock line word for
     word, and what she hides stays hidden. The team line shows with the team card, once What drivers say is open. */
  {
    const S = { steps: 'Tap a step to see what happens there.', call: 'The Join button shows up 10 minutes before.', form: 'Answer what you can. It saves as you type', team: 'Text this link and PIN to your team.' };
    const tips = p.locator('.pa-root .pa-tip[role="note"]');
    const shown = () => tips.evaluateAll(els => els.map(e => `${e.getAttribute('data-tip-id')}=${e.getAttribute('data-tip')}`)).catch(() => []);
    const openAt = async (day) => { await setClock(p, PIN + day * DAY); await go(p, `/app/b/${TRUCK}`); await p.locator('[data-blocks="true"]').waitFor({ timeout: 10000 }).catch(() => {}); await p.waitForTimeout(900); };
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^vz-(tip|did)/.test(k)) localStorage.removeItem(k); });
    const seen = []; const words = {};
    for (const [day, id, kind] of [[0, 'w0', 'steps'], [1, 'w2', 'call'], [2, BQ_BLOCK, 'form']]) {
      await openAt(day);
      seen.push((await shown()).join('+'));
      const tip = p.locator(`.pa-tip[data-tip-id="${id}"]`);
      words[kind] = await text(tip);
      if (kind === 'form') {
        const x = tip.getByRole('button', { name: 'Hide this tip' });
        const xb = await x.first().boundingBox().catch(() => null);
        const fs13 = await tip.locator('.pa-tip-t').first().evaluate(e => getComputedStyle(e).fontSize).catch(() => '');
        ok(await count(x) === 1 && xb && xb.width >= 44 && xb.height >= 44 && fs13 === '13px', `its X is labelled Hide this tip at 44px or more (${xb ? `${Math.round(xb.width)}x${Math.round(xb.height)}` : 'none'}), the line 13px (${fs13})`);
        const nextBlock = await tip.evaluate(e => e.nextElementSibling?.getAttribute('data-form-block') || '').catch(() => '');
        ok(nextBlock === String(bq?.id), `the form tip sits right above the Business questions (${nextBlock})`);
      }
      const tipReqs = []; const onTipReq = (q) => { if (/\/api\//.test(q.url())) tipReqs.push(`${q.method()} ${new URL(q.url()).pathname}`); };
      p.on('request', onTipReq);
      await tip.getByRole('button', { name: 'Hide this tip' }).first().click().catch(() => {});
      await p.waitForTimeout(500);
      p.off('request', onTipReq);
      if (kind === 'form') {
        const key = await p.evaluate((k) => Object.keys(localStorage).find(x => x.startsWith('vz-tip:') && x.endsWith(`:${k}`) && !x.includes('preview:') && localStorage.getItem(x) === '1') || '', id);
        ok(await count(tip) === 0 && !!key && tipReqs.length === 0, `her X hides that tip: one key on this device (${key}), no request to the server (${tipReqs.join(' | ') || 'none'})`);
      }
    }
    ok(seen.join(' then ') === `w0=steps then w2=call then ${BQ_BLOCK}=form`, `the trucking Home shows one tip at a time, one new one a day, in the page's order (${seen.join(' then ')})`);
    await openAt(2);
    ok((await shown()).length === 0, `opened again the same day: the hidden one stays hidden and no second new one comes (${(await shown()).join(', ') || 'none'})`);
    await openAt(3);
    await openRow(p, testi.id);
    ok((await shown()).join() === `team-${testi.id}=team`, `the team line shows with the team card (${(await shown()).join(', ')})`);
    words.team = await text(p.locator(`.pa-tip[data-tip-id="team-${testi.id}"]`));
    ok(Object.entries(S).every(([k, w]) => (words[k] || '').startsWith(w)), `each in Rob's words, the stock line for its kind (${Object.values(words).map(w => w.slice(0, 30)).join(' | ')})`);
    await shot(p, 'tips', width);
    await setClock(p, PIN);
    await go(p, `/app/b/${TRUCK}`);
    await p.locator('[data-blocks="true"]').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
  }

  /* The Business questions answered right on the page (inline forms job): four sections, the first with a question unanswered
     open, one open at a time; three answers save by themselves, she leaves and comes back to 3 of 12, then sends. */
  {
    const inl = p.locator(`[data-block="form"][data-inline="true"][data-form-id="${bq?.id}"]`);
    const rowsSec = inl.locator('button[data-forms="section"]');
    const closedRow = await openRow(p, bq?.id);
    ok(/Business questions/.test(closedRow) && /12 questions/.test(closedRow) && /Start/.test(closedRow), `the Business questions start as one closed row: how many, and Start (${closedRow})`);
    const secTitles = await rowsSec.locator('.fm-sec-title').allInnerTexts().catch(() => []);
    ok(await count(inl) === 1 && /Business questions/.test(await text(inl.locator('h2'))) && await inl.first().getAttribute('data-sections').catch(() => '') === '4' && secTitles.join('|') === 'The business|What you haul|Customers|The website',
      `the trucking Home draws the Business questions inline: four sections (${secTitles.join(', ')})`);
    const exp = async () => rowsSec.evaluateAll(els => els.map(e => e.getAttribute('aria-expanded')));
    ok((await exp()).join(',') === 'true,false,false,false' && /^\d+ of 12 answered$/.test(await text(inl.locator('[data-forms="answered"]'))) && /^0 of 4$|^1 of 4$/.test(await text(rowsSec.nth(0).locator('.fm-sec-n'))),
      `the first section starts open, the rest closed, with n of 12 answered on top (${await text(inl.locator('[data-forms="answered"]'))})`);
    const sb = await rowsSec.first().boundingBox().catch(() => null);
    ok(sb && sb.height >= 44 && await rowsSec.first().getAttribute('aria-controls').catch(() => '') !== '', `each section is a 44px button row with aria-controls (${sb ? Math.round(sb.height) : 'none'})`);
    if (width >= 1024) {
      const qw = await inl.locator('.fm-sec-body:not([hidden]) input, .fm-sec-body:not([hidden]) textarea').first().boundingBox().catch(() => null);
      /* Portal revamp 2: the grid replaced the two columns; a form spans two of the three (the main share), its questions still one column. */
      const inMain = await inl.first().evaluate(e => e.closest('[data-span]')?.getAttribute('data-span') || '').catch(() => '');
      ok(inMain === '2' && qw && qw.width <= 640, `on a computer the form takes two of the grid's three columns, its questions one column 640px at most (span ${inMain}, ${qw ? Math.round(qw.width) : 'none'}px)`);
    }
    const A1 = `Thomas Trucking LLC ${width}`; const A2 = 'Since 2014'; const A3 = '4 trucks, 6 trailers';
    await inl.getByLabel(/^Business name, exactly/).first().fill(A1).catch(() => {});
    await inl.getByLabel(/^How long have you been running/).first().fill(A2).catch(() => {});
    await rowsSec.nth(1).click().catch(() => {});
    await p.waitForTimeout(300);
    ok((await exp()).join(',') === 'false,true,false,false', 'tapping What you haul opens it and closes The business: one open at a time');
    await inl.getByLabel(/^How many trucks and trailers/).first().fill(A3).catch(() => {});
    const chip = inl.locator('[data-forms="save-chip"]');
    await p.waitForTimeout(2800);
    const draft = responsesOf(bq?.id).find(x => x.draft);
    const dv = Object.values(draft?.answers?.[0] || {});
    ok(/Saved/.test(await text(chip)) && dv.includes(A1) && dv.includes(A2) && dv.includes(A3) && dv.length === 3, `she types and it saves by itself: Saved, the draft holds her three answers (${await text(chip)}, ${dv.length})`);
    ok(/^3 of 12 answered$/.test(await text(inl.locator('[data-forms="answered"]'))), `the top says 3 of 12 answered (${await text(inl.locator('[data-forms="answered"]'))})`);
    await shot(p, 'inline-form', width);
    /* She leaves for Main's Needs you, which counts it too, and comes back. */
    await go(p, '/app/needs');
    await p.locator('[data-page="needs"]').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const needLine = (await text(needRow(p))).replace(/\s+/g, ' ');
    ok(/Finish your business questions.{0,80}3 of 12 answered/.test(needLine), `Main's Needs you now says 3 of 12 answered (${needLine})`);
    await go(p, `/app/b/${TRUCK}`);
    const backRow = await openRow(p, bq?.id);
    ok(/3 of 12 answered/.test(backRow) && /Continue/.test(backRow), `its row says so too, with Continue (${backRow})`);
    ok(/^3 of 12 answered$/.test(await text(inl.locator('[data-forms="answered"]'))) && (await exp()).join(',') === 'true,false,false,false' && await text(rowsSec.nth(0).locator('.fm-sec-n')) === '2 of 4' && await text(rowsSec.nth(1).locator('.fm-sec-n')) === '1 of 2',
      `she comes back to 3 of 12, The business open (2 of 4), What you haul 1 of 2 (${await text(inl.locator('[data-forms="answered"]'))})`);
    ok(await inl.getByLabel(/^Business name, exactly/).first().inputValue().catch(() => '') === A1 && await inl.getByLabel(/^How long have you been running/).first().inputValue().catch(() => '') === A2, 'her answers are in their boxes');
    const open = inl.locator('[data-forms="open-full"]');
    ok(await count(open) === 1 && /Open full screen/.test(await text(open)), 'a quiet Open full screen under the form');

    /* Rob's preview of the trucking Home: the same blocks in the same order, the form inline with her answers, nothing saved. */
    {
      const herOrder = await blockOrder(p);
      const R = await session(width, '');
      await R.page.route('**/api/admin/**', serveAdmin);
      const rposts = []; R.page.on('request', (q) => { if (!['GET', 'HEAD'].includes(q.method()) && /\/api\//.test(q.url())) rposts.push(`${q.method()} ${new URL(q.url()).pathname}`); });
      const storeBefore = JSON.stringify(_stores.form_responses);
      await go(R.page, `/admin/preview/portal/${HOME}/b/${TRUCK}?bare=1`);
      const rin = R.page.locator(`[data-block="form"][data-inline="true"][data-form-id="${bq?.id}"]`);
      const pvTip = await R.page.locator('[data-blocks="true"]').waitFor({ timeout: 10000 }).then(() => R.page.waitForTimeout(900)).then(() => R.page.locator('.pa-tip').first().getAttribute('data-tip-id')).catch(() => '');
      await openRow(R.page, bq?.id);
      const pvOrder = await blockOrder(R.page);
      ok(pvOrder.join(',') === herOrder.join(',') && pvOrder.length > 3, `Rob's preview shows the same blocks in the same order (${pvOrder.join(',')})`);
      ok(await rin.first().getAttribute('data-sections').catch(() => '') === '4' && /^3 of 12 answered$/.test(await text(rin.locator('[data-forms="answered"]'))) && pvTip === 'w0',
        `and the Business questions inline with her 3 of 12, the first tip she hid still there (Rob's hides are his own) (${await text(rin.locator('[data-forms="answered"]'))})`);
      const rbox = rin.locator('.fm-sec-body:not([hidden]) input[type="text"], .fm-sec-body:not([hidden]) input:not([type]), .fm-sec-body:not([hidden]) textarea').nth(2);
      await rbox.fill('Rob typing in the preview').catch(() => {});
      const typed = await rbox.inputValue().catch(() => '');
      await rin.locator('[data-forms="send"]').first().click().catch(() => {});
      await R.page.waitForTimeout(800);
      ok(typed === 'Rob typing in the preview' && /Preview: Sharon would [^.]+ here\. Nothing was sent or saved\./.test(await text(R.page.locator('body'))), 'in the preview the fields take typing and Send shows the preview toast');
      await R.page.waitForTimeout(2200);
      ok(rposts.length === 0 && JSON.stringify(_stores.form_responses) === storeBefore && R.errors.length === 0, `and nothing saved: no write left the preview, the store unchanged (${[...rposts, ...R.errors].join(' | ').slice(0, 160)})`);
      await shot(R.page, 'preview-inline', width);
      await R.ctx.close();
    }

    const sendBtn = inl.locator('[data-forms="send"]');
    ok(/^Send to Rob$/.test((await text(sendBtn)).trim()), `the foot says Send to Rob (${(await text(sendBtn)).trim()})`);
    await sendBtn.first().click().catch(() => {});
    await p.waitForTimeout(1500);
    const sent = responsesOf(bq?.id).find(x => !x.draft);
    const sv = Object.values(sent?.answers?.[0] || {});
    ok(!!sent && sv.includes(A1) && sv.includes(A3) && !responsesOf(bq?.id).some(x => x.draft), 'Send to Rob sends her answers through the real door (form_submit), the draft gone');
    const sentRow = await openRow(p, bq?.id);
    ok(/Sent\. I have your answers\./.test(sentRow), `the row closes and says it is in (${sentRow})`);
    ok(/^Send changes$/.test((await text(inl.locator('[data-forms="send"]'))).trim()), `opened again, the foot now says Send changes (${(await text(inl.locator('[data-forms="send"]'))).trim()})`);
    ok(!JSON.stringify(globalThis.__pushes || []).includes('Thomas Trucking LLC'), 'no push carries her answers');
  }
  /* Portal asks, on Legacy Therapy: her tasks, a tick, a task for Rob, the ask autosaving, the review ask. */
  await go(p, `/app/b/${HOME}`);
  await p.locator('.pa-root').first().waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1200);
  /* Needs you, over Home: everything that needs her, one row each, then her own list and what Rob is on. */
  ok(await count(p.locator('[data-section="next"]')) === 1 && !/Mark project done/.test(await text(p.locator('.pa-root'))), 'her Legacy Home leads with the next thing, and no Mark project done anywhere');
  await p.locator('[data-section="next"] [data-action="more"]').first().click().catch(() => {});
  const needsPage = p.locator('[data-page="needs"]');
  await needsPage.waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900);
  ok(new URL(p.url()).pathname === `/app/b/${HOME}/needs` && await needsPage.getAttribute('data-portal').catch(() => '') === 'tasks', `the more things row opens Needs you, her tasks with it (${new URL(p.url()).pathname})`);
  await shot(p, 'tasks', width);
  /* The review ask, once the site is delivered: a row, then its own screen. */
  const reviewRow = needsPage.locator('[data-need="review"]');
  ok(await count(reviewRow) === 1 && /How did I do\?/.test(await text(reviewRow)) && /Your site is live/.test(await text(reviewRow)), 'the review ask is on it once the site is delivered: How did I do?, Your site is live');
  await reviewRow.first().click().catch(() => {});
  const review = p.locator('[data-page="review"]');
  await review.waitFor({ timeout: 6000 }).catch(() => {});
  ok(await count(review.getByRole('radio')) === 5 && await count(review.getByRole('button', { name: 'Send my review' })) === 1, 'its screen: five stars and Send my review');
  await shot(p, 'review-ask', width);
  await go(p, `/app/b/${HOME}/tasks`);
  await needsPage.waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900);
  ok(new URL(p.url()).pathname === `/app/b/${HOME}/needs`, `the old Tasks address lands on it too (${new URL(p.url()).pathname})`);
  /* A task of Rob's that waits on her is one of the things that need her: a row, its own screen, I did this. */
  const mineText = width < 768 ? 'Upload your DOT card' : 'Send the insurance card';
  const taskRow = needsPage.locator('[data-need="task"]').filter({ hasText: mineText });
  ok(await count(taskRow) === 1 && await count(needsPage.getByRole('checkbox', { name: new RegExp(mineText) })) === 0, `Rob's task ${mineText} is a row in it, and not in her own list as well`);
  /* Her own list: real checkboxes, ticked right there. */
  const ownText = width < 768 ? 'Call the insurance office' : 'Order new business cards';
  const box = p.locator('[data-portal="my-tasks"]').getByRole('checkbox', { name: new RegExp(ownText) });
  ok(await count(box) === 1 && await box.first().getAttribute('aria-checked').catch(() => '') === 'false', `her own task ${ownText} is a real checkbox, not ticked`);
  const bb = await box.first().boundingBox().catch(() => null);
  ok(bb && bb.width >= 44 && bb.height >= 44, `its target is 44px or more (${bb ? `${Math.round(bb.width)}x${Math.round(bb.height)}` : 'none'})`);
  await box.first().click().catch(() => {});
  await p.waitForTimeout(900);
  ok(await box.first().getAttribute('aria-checked').catch(() => '') === 'true' && itemsOf(HOME).find(t => t.id === `wo${width}`)?.done === true, 'a tick goes through task_done and the box reads ticked');
  await taskRow.first().click().catch(() => {});
  await p.locator('[data-page="task"]').waitFor({ timeout: 6000 }).catch(() => {});
  ok((await text(p.locator('[data-page="task"] h2'))).includes(mineText), "Rob's task opens on its own screen");
  await p.locator('[data-action="did-this"]').first().click().catch(() => {});
  await p.waitForTimeout(1200);
  ok(itemsOf(HOME).find(t => t.id === `wt${width}`)?.done === true && await count(p.locator('[data-done="true"]')) === 1, 'I did this goes through task_done, then Done');
  await go(p, `/app/b/${HOME}/needs`);
  await needsPage.waitFor({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900);
  ok(await count(taskRow) === 0, 'and it is off the list');
  const tasksScreen = needsPage;
  const robList = p.locator('[data-portal="rob-tasks"]');
  ok(/Set up the supervision page/.test(await text(robList)) && await count(robList.getByRole('checkbox')) === 0, 'What Rob is on lists his shared task, read only (no checkbox)');
  await tasksScreen.locator('[data-action="task-add"]').first().click().catch(() => {});
  const sheet = p.locator('[data-sheet="task-add"]');
  await sheet.waitFor({ timeout: 5000 }).catch(() => {});
  ok(await count(sheet) === 1 && await count(sheet.getByRole('radio')) === 2 && await count(sheet.getByRole('radiogroup')) === 1, 'Add opens the sheet: what needs doing, and who (Me or Rob) as a radio group');
  const ROB_TASK = `Add the fleet photo to the about page ${width}`;
  await sheet.locator('textarea, input[type="text"]').first().fill(ROB_TASK).catch(() => {});
  await sheet.getByRole('radio', { name: /Rob/ }).first().check({ force: true }).catch(() => sheet.getByRole('radio', { name: /Rob/ }).first().click().catch(() => {}));
  await shot(p, 'task-add', width);
  await sheet.getByRole('button', { name: 'Add task' }).first().click().catch(() => {});
  await p.waitForTimeout(1000);
  const added = itemsOf(HOME).find(t => t.text === ROB_TASK);
  ok(added && added.share === true && !added.client && added.addedBy === 'client', 'Add task for Rob lands on her From list, shared and not hers to tick (task_add through the real door)');
  ok(/Add the fleet photo/.test(await text(p.locator('[data-portal="rob-tasks"]'))), 'and shows under What Rob is on');
  ok((globalThis.__pushes || []).some(m => m.title === 'Sharon added a task for you') && !(globalThis.__pushes || []).some(m => JSON.stringify(m).includes('fleet photo')), 'Rob gets Sharon added a task for you, with no task text');
  /* the ask: typed, saved by itself, still there after Done for now */
  await go(p, `/app/forms/${askForm?.id}`);
  const field = p.locator('textarea').first();
  await field.waitFor({ timeout: 10000 }).catch(() => {});
  const ANSWER = `Dispatch answers 5 AM to 7 PM (${width})`;
  await field.fill(ANSWER).catch(() => {});
  const chip = p.locator('[data-forms="save-chip"]');
  await p.waitForTimeout(300);
  ok(await count(chip) === 1 && await chip.first().getAttribute('aria-live').catch(() => '') === 'polite', 'the save chip is there, a polite live region');
  await p.waitForTimeout(2600);
  const draft = () => (_stores.form_responses || []).find(x => x.draft && x.formId === String(askForm?.id));
  ok(/Saved/.test(await text(chip)) && draft()?.answers?.[0]?.a1 === ANSWER, `she typed and it saved by itself: Saved, the draft holds her words (${await text(chip)})`);
  await p.getByRole('button', { name: 'Done for now' }).first().click().catch(() => {});
  await p.waitForTimeout(900);
  ok(!/\/forms\//.test(new URL(p.url()).pathname), 'Done for now leaves the form');
  /* The ask's own screen holds the same words, and its question. */
  await go(p, `/app/b/${HOME}/ask/${askForm?.id}`);
  await p.locator('[data-forms="ask"] textarea').first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(await p.locator('[data-forms="ask"] textarea').first().inputValue().catch(() => '') === ANSWER && (await text(p.locator('[data-forms="ask"]'))).includes(ASK_Q), "the ask's own screen has her words under the question");
  await go(p, `/app/forms/${askForm?.id}`);
  await p.locator('textarea').first().waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(600);
  ok(await p.locator('textarea').first().inputValue().catch(() => '') === ANSWER, 'she comes back and her answer is there');
  await shot(p, 'ask-back', width);

  /* Legacy Home as Rob built it: Testimonials inline (inline forms job). Her own entry first, Add yours with the consent box and
     Send to Rob, then Collected, then the team link card; she adds hers and Collected counts it. */
  leadOf(HOME).portal.layout = LEG_LAYOUT();
  {
    await go(p, `/app/b/${HOME}`);
    const entry = p.locator(`[data-block="form"][data-inline="true"][data-entry="true"][data-form-id="${legTesti?.id}"]`);
    const tipOf = async () => (await p.locator('.pa-tip').evaluateAll(els => els.map(e => e.getAttribute('data-tip-id'))).catch(() => [])).join();
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^vz-(tip|did)/.test(k)) localStorage.removeItem(k); });
    await go(p, `/app/b/${HOME}`);
    const entryRow = await openRow(p, legTesti?.id);
    ok(/Testimonials/.test(entryRow) && /Add yours|collected/.test(entryRow), `Testimonials is one closed row on it, and a tap opens it (${entryRow})`);
    await p.waitForTimeout(500);
    const firstTip = await tipOf();
    const order = await blockOrder(p);
    const iE = order.indexOf('form:entry'); const iC = order.indexOf('form:collect'); const iT = order.indexOf('team-link');
    ok(iE > -1 && iC === iE + 1 && iT === iC + 1, `Legacy Home draws Testimonials inline: Add yours, then Collected, then the team link card (${order.join(',')})`);
    ok((await text(entry.locator('h2'))).trim() === 'Add yours' && await count(entry.getByRole('checkbox', { name: /Yes, okay to post/ })) === 1 && /^Send to Rob$/.test((await text(entry.locator('[data-forms="send"]'))).trim()),
      'Add yours, with the consent box and Send to Rob');
    /* One tip a screen: the form's line today (never once something is collected: she knows how), the team's line another day. */
    const n00 = Number(await p.locator('[data-collect="true"] .pa-cnum').first().getAttribute('data-count').catch(() => -1));
    ok(n00 > 0 ? firstTip === `team-${legTesti?.id}` : firstTip === 'l2', `one tip on it: ${n00 > 0 ? 'the team line above the team card, the form line gone once one is collected' : 'the form line above the form'} (${firstTip})`);
    const col = p.locator('[data-collect="true"]');
    const n0 = Number(await col.locator('.pa-cnum').first().getAttribute('data-count').catch(() => -1));
    const QUOTE = `Sharon's own words on the supervision site (${width})`;
    await entry.getByLabel(/^Name or initials to show/).first().fill(`ST ${width}`).catch(() => {});
    await entry.getByLabel(/^What changed for you/).first().fill(QUOTE).catch(() => {});
    await entry.getByRole('checkbox', { name: /Yes, okay to post/ }).first().check().catch(() => {});
    await shot(p, 'legacy-add-yours', width);
    await entry.locator('[data-forms="send"]').first().click().catch(() => {});
    await p.waitForTimeout(1600);
    const n1 = Number(await col.locator('.pa-cnum').first().getAttribute('data-count').catch(() => -1));
    const mine = responsesOf(legTesti?.id).filter(x => !x.draft && JSON.stringify(x.answers || []).includes(QUOTE));
    ok(n1 === n0 + 1 && (await text(col)).includes(QUOTE) && /from you/.test(await text(col)) && mine.length === 1, `she adds hers with the consent and Collected counts it, from you (${n0} to ${n1})`);
    ok(await entry.getByLabel(/^What changed for you/).first().inputValue().catch(() => 'x') === '' && formDoc(legTesti?.id)?.status !== 'sent' && !formDoc(legTesti?.id)?.sentAt, 'Add yours starts again empty for the next one, and the form was never marked sent');
    await shot(p, 'legacy-collected', width);
    /* Rob's preview of the Legacy Home: the same blocks, Add yours with the consent box. */
    const herOrder = await blockOrder(p);
    const R = await session(width, '');
    await R.page.route('**/api/admin/**', serveAdmin);
    const rposts = []; R.page.on('request', (q) => { if (!['GET', 'HEAD'].includes(q.method()) && /\/api\//.test(q.url())) rposts.push(`${q.method()} ${new URL(q.url()).pathname}`); });
    await go(R.page, `/admin/preview/portal/${HOME}/b/${HOME}?bare=1`);
    await openRow(R.page, legTesti?.id);
    await R.page.waitForTimeout(600);
    const pvOrder = await blockOrder(R.page);
    ok(pvOrder.join(',') === herOrder.join(',') && (await text(R.page.locator('[data-entry="true"] h2'))).trim() === 'Add yours' && await count(R.page.getByRole('checkbox', { name: /Yes, okay to post/ })) === 1 && rposts.length === 0 && R.errors.length === 0,
      `Rob's preview of Legacy Home shows the same blocks (${pvOrder.join(',')}), Add yours with the consent box, and posts nothing`);
    await R.ctx.close();
  }
  delete leadOf(HOME).portal.layout;

  /* Five minutes before the call (both clocks at 7:25 PM on Dec 23 in New York): it takes the next thing's place on All businesses, and
     Join opens the Meet link. */
  {
    await setClock(p, Date.parse('2026-12-24T00:25:00.000Z'));
    await go(p, '/app');
    const lead = p.locator('[data-section="next"][data-kind="call"]');
    await lead.waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(600);
    const join = lead.locator('[data-action="join"]');
    ok(await count(lead) === 1 && await lead.getAttribute('data-biz').catch(() => '') === TRUCK && /Our call is at 7:30 PM/.test(await text(lead)) && await join.getAttribute('href').catch(() => '') === MEET && await count(p.locator('.pa-col .v-btn--primary:not(.pa-msg)')) === 1, `five minutes before, the call leads All businesses and Join opens it (${(await text(lead)).replace(/\s+/g, ' ').slice(0, 120)})`);
    await shot(p, 'call-live', width);
    await setClock(p, PIN);
  }
  ok(errors.length === 0 && !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `no page errors and no sideways scroll (${errors.join('; ').slice(0, 120)})`);
  await ctx.close();
}
const pushes = globalThis.__pushes || [];
ok(pushes.some(m => /New testimonial for /.test(m.title || '')) && pushes.every(m => !/Loads went out|Driver/.test(JSON.stringify(m))), `Rob's push says a testimonial came in, with no name and no answer text (${pushes.length} pushes)`);
ok(!JSON.stringify(pushes).includes(TOKEN) && !JSON.stringify(pushes).includes('ptokWALK'), 'no push carries a share or portal token');
ok(!JSON.stringify(pushes).includes('Dispatch answers') && !JSON.stringify(pushes).includes('What hours does dispatch'), 'no push carries the ask or her answer (portal asks)');
{
  /* Her answers ride in no push; the form's name shows only in Rob's own "answered" push after she sent it, never one to her. */
  const leak = pushes.filter(m => /Thomas Trucking LLC|Since 2014|4 trucks, 6 trailers|Sharon's own words/.test(JSON.stringify(m)) || (/Business questions/.test(JSON.stringify(m)) && !(m.to === 'rob' && /answered Business questions$/.test(m.title || ''))));
  ok(!leak.length && pushes.filter(m => /answered Business questions$/.test(m.title || '')).length === 2, `no push carries her answers, and Business questions shows only in Rob's answered push, one per send (${JSON.stringify(leak).slice(0, 200)})`);
}

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
