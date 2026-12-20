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
_stores.call_leads = [
  { _id: HOME, business: 'Legacy Therapy', askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-09-01T12:00:00.000Z', portal: { token: 'ptokWALKhomeaaaaaaaaaaaa', businesses: [TRUCK], look: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site' } } },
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
const LINK = on._json?.share?.link || ''; const PIN = on._json?.share?.pin || '';
const TOKEN = LINK.split('/f/')[1] || '';
ok(/^[A-Za-z0-9_-]{22}$/.test(TOKEN) && /^\d{4}$/.test(PIN), 'Rob shares the form through his own route: a 22 character link and a four digit PIN');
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
  const page = await ctx.newPage();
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
  const when = (/(?:Your next call|Next call)[\s\S]{0,80}?Thomas Trucking\s+([A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ at \d+:\d{2}\s?[AP]M)/.exec(body) || [])[1] || '';
  ok(when === 'Wed, Dec 23 at 7:30 PM', `Main shows her next call, the trucking one, Wed, Dec 23 at 7:30 PM in New York (${when})`);
  /* Portal UX fixes: the card follows the clock. Days out, Add to calendar leads the card and Join waits, disabled, with
     "Opens 10 min before"; Google Meet · 30 min says what kind of call it is. On Main, Needs you comes first and owns the
     screen's one filled primary (decision 6), so Add to calendar draws secondary there. */
  const callCard = p.locator('[data-call-phase]').first();
  ok(await callCard.getAttribute('data-call-phase').catch(() => '') === 'early' && await count(callCard.locator('[data-action="ics"]')) === 1 && await count(callCard.locator('.v-btn--primary')) === 0 && await callCard.locator('[data-action="join"]').first().isDisabled().catch(() => false) && /Opens 10 min before/.test(await text(callCard)) && /Google Meet · 30 min/.test(body) && await count(p.locator('.pa-col .v-btn--primary:not(.pa-msg)')) === 1, 'the call is days out: Add to calendar, Join waiting with Opens 10 min before, Google Meet · 30 min, and Needs you holds the one primary');
  if (desk) ok(await count(p.locator('.pa-side')) === 1 && await count(p.locator(`.pa-side [data-side-biz="${HOME}"]`)) === 1 && await count(p.locator(`.pa-side [data-side-biz="${TRUCK}"]`)) === 1 && /Thomas Trucking/.test(await text(p.locator('.pa-side'))), 'the sidebar with both businesses (a Needs you row each)');
  await shot(p, 'main', width);
  {
    /* Rob's preview of her Main: the same next call, the same Add to calendar, and nothing posted. */
    const R = await session(width, '');
    await R.page.route('**/api/admin/**', serveAdmin);
    const rposts = []; R.page.on('request', (q) => { if (!['GET', 'HEAD'].includes(q.method()) && /\/api\//.test(q.url())) rposts.push(`${q.method()} ${new URL(q.url()).pathname}`); });
    await go(R.page, `/admin/preview/portal/${HOME}?bare=1`);
    await R.page.locator('.pa-root[data-portal="main"]').waitFor({ timeout: 10000 }).catch(() => {});
    await R.page.waitForTimeout(1200);
    const rb = await text(R.page.locator('.pa-root'));
    const rwhen = (/(?:Your next call|Next call)[\s\S]{0,80}?Thomas Trucking\s+([A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ at \d+:\d{2}\s?[AP]M)/.exec(rb) || [])[1] || '';
    ok(rwhen === when && rwhen === 'Wed, Dec 23 at 7:30 PM', `Rob's preview of her Main says the same next call (${rwhen})`);
    ok(await count(R.page.locator('[data-call-phase="early"] [data-action="ics"]')) === 1 && /Opens 10 min before/.test(rb), "and the same card: Add to calendar, Join waiting with Opens 10 min before");
    ok(rposts.length === 0 && R.errors.length === 0, `the preview posted nothing and threw nothing (${[...rposts, ...R.errors].join(' | ').slice(0, 160)})`);
    await R.ctx.close();
  }
  /* Inline forms job: the Business questions placed on the trucking Home shows in Main's Needs you with how far she is, and a
     tap opens the trucking Home with the form scrolled into view (its title takes the focus). */
  {
    const needs = p.locator('[data-block="needs"]');
    const top = needs.locator('.pa-need-top').filter({ hasText: 'Business questions' });
    const row = needs.locator('button.pa-row').filter({ hasText: 'Business questions' });
    const needText = await count(top) ? await text(top) : await text(row);
    ok(/Business questions/.test(needText) && /0 of 12 answered/.test(needText), `Main's Needs you lists the placed Business questions, 0 of 12 answered (${needText.replace(/\s+/g, ' ').slice(0, 90)})`);
    if (await count(top)) await top.getByRole('button').first().click().catch(() => {}); else await row.first().click().catch(() => {});
    const inl = p.locator(`[data-block="form"][data-inline="true"][data-form-id="${bq?.id}"]`);
    await inl.waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(1200);
    const box = await inl.first().boundingBox().catch(() => null);
    const vh = await p.evaluate(() => window.innerHeight);
    const focused = await p.evaluate(() => document.activeElement?.id || '');
    ok(new URL(p.url()).pathname.startsWith(`/app/b/${TRUCK}`) && !!box && box.y >= -2 && box.y < vh * 0.6, `a tap opens the trucking Home with the form scrolled into view (${new URL(p.url()).pathname}, top at ${box ? Math.round(box.y) : 'none'} of ${vh})`);
    ok(/-h$/.test(focused) && (await text(inl.locator(`#${focused}`))) === 'Business questions', `and its title takes the focus (${focused})`);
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
  const col = p.locator('[data-collect="true"]');
  ok(await count(col) === 1 && /What drivers say/.test(await text(col)), 'Collected on her trucking business');
  const truckAskCard = p.locator(`[data-forms="ask"][data-form-id="${truckAsk?.id}"]`);
  ok(!!truckAsk?.id && await count(truckAskCard) === 1 && (await text(truckAskCard)).includes(TRUCK_Q), 'an ask Rob sent the trucking business leads its first tab, though its portal is a layout he built');
  const before = Number(await col.locator('.pa-cnum').first().getAttribute('data-count').catch(() => -1));
  const team = p.locator('[data-block="team-link"]');
  ok(await count(team) === 1 && (await text(team.locator('[data-link="true"]'))).endsWith(TOKEN.slice(-4)) && !(await text(team.locator('[data-link="true"]'))).includes(TOKEN), 'Let your team add some, with the team link (middle truncated, never raw)');
  await shot(p, 'trucking', width);
  await team.scrollIntoViewIfNeeded().catch(() => {});
  await team.getByRole('button', { name: 'Show' }).click().catch(() => {});
  await p.waitForTimeout(400);
  ok((await text(team.locator('.pa-team-pin'))).includes(PIN), 'Show reveals the PIN Rob made (share_view_pin through the real door)');
  const href = decodeURIComponent(await team.locator('[data-action="text-team"]').first().getAttribute('href').catch(() => '') || '');
  ok(/^sms:/.test(href) && href.includes(TOKEN) && href.includes(PIN), 'Text it to my team is an sms: link carrying the link and the PIN');
  await shot(p, 'collected', width);

  /* A team member on another device, no session. */
  const T = await session(width, '');
  await go(T.page, `/app/f/${TOKEN}`);
  await T.page.locator('#sh-pin-input').waitFor({ timeout: 10000 }).catch(() => {});
  ok(/Sharon at Thomas Trucking is collecting [^.]+\./.test(await text(T.page.locator('.sh-root'))) && /Enter the PIN Sharon sent you\./.test(await text(T.page.locator('.sh-root'))), 'the share page: Sharon at Thomas Trucking is collecting, Enter the PIN Sharon sent you');
  await shot(T.page, 'share-pin', width);
  await T.page.locator('#sh-pin-input').fill(PIN).catch(() => {});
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
  await p.locator('[data-collect="true"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(900);
  const after = Number(await p.locator('[data-collect="true"] .pa-cnum').first().getAttribute('data-count').catch(() => -1));
  ok(after === before + 1 && /from Driver/.test(await text(p.locator('[data-collect="true"]'))), `Collected counts the new one, from the sender (${before} to ${after})`);

  /* Tips (inline forms job): one short line above a block, in Rob's I, role note, with an X labelled Hide this tip. */
  {
    const S = { welcome: 'This is your app for working with me.', form: 'Answer what you can. It saves as you type', steps: 'Tap a step to see what happens there.', call: 'Join opens 10 minutes before.', team: 'Text this link and PIN to your team.' };
    const tips = p.locator('.pa-root .pa-tip[role="note"]');
    const seen = await tips.evaluateAll(els => els.map(e => `${e.getAttribute('data-tip-id')}=${e.getAttribute('data-tip')}`)).catch(() => []);
    const want = ['welcome=welcome', 'w0=steps', 'w2=call', `${BQ_BLOCK}=form`, `team-${testi.id}=team`];
    ok(want.every(w => seen.includes(w)), `the trucking Home shows its tips: welcome, steps, call, form, team (${seen.join(', ')})`);
    const words = {};
    for (const [k, id] of [['welcome', 'welcome'], ['steps', 'w0'], ['call', 'w2'], ['form', BQ_BLOCK], ['team', `team-${testi.id}`]]) words[k] = await text(p.locator(`.pa-tip[data-tip-id="${id}"]`));
    ok(Object.entries(S).every(([k, w]) => words[k].startsWith(w)), 'each in Rob\'s words, the stock line for its kind');
    const formTip = p.locator(`.pa-tip[data-tip-id="${BQ_BLOCK}"]`);
    const x = formTip.getByRole('button', { name: 'Hide this tip' });
    const xb = await x.first().boundingBox().catch(() => null);
    const fs13 = await formTip.locator('.pa-tip-t').first().evaluate(e => getComputedStyle(e).fontSize).catch(() => '');
    ok(await count(x) === 1 && xb && xb.width >= 44 && xb.height >= 44 && fs13 === '13px', `its X is labelled Hide this tip at 44px or more (${xb ? `${Math.round(xb.width)}x${Math.round(xb.height)}` : 'none'}), the line 13px (${fs13})`);
    const nextBlock = await formTip.evaluate(e => { const n = e.nextElementSibling; return n ? `${n.getAttribute('data-block')}:${n.getAttribute('data-form-id') || ''}` : ''; }).catch(() => '');
    ok(nextBlock === `form:${bq?.id}`, `the form tip sits right above the Business questions (${nextBlock})`);
    const tipReqs = []; const onTipReq = (q) => { if (/\/api\//.test(q.url())) tipReqs.push(`${q.method()} ${new URL(q.url()).pathname}`); };
    p.on('request', onTipReq);
    await x.first().click().catch(() => {});
    await p.waitForTimeout(600);
    p.off('request', onTipReq);
    const key = await p.evaluate((id) => Object.keys(localStorage).find(k => k.startsWith('vz-tip:') && k.endsWith(`:${id}`) && !k.includes('preview:') && localStorage.getItem(k) === '1') || '', BQ_BLOCK);
    ok(await count(formTip) === 0 && !!key && tipReqs.length === 0, `her X hides that tip: one key on this device (${key}), no request to the server (${tipReqs.join(' | ') || 'none'})`);
    await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await p.locator(`[data-block="form"][data-inline="true"][data-form-id="${bq?.id}"]`).waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(800);
    ok(await count(p.locator(`.pa-tip[data-tip-id="${BQ_BLOCK}"]`)) === 0 && await count(p.locator('.pa-tip[data-tip-id="welcome"]')) === 1 && await count(p.locator('.pa-tip[data-tip-id="w2"]')) === 1, 'after a reload it stays hidden, and the other tips still show');
    await shot(p, 'tips', width);
  }

  /* The Business questions answered right on the page (inline forms job): four sections, the first with a question unanswered
     open, one open at a time; three answers save by themselves, she leaves and comes back to 3 of 12, then sends. */
  {
    const inl = p.locator(`[data-block="form"][data-inline="true"][data-form-id="${bq?.id}"]`);
    const rowsSec = inl.locator('button[data-forms="section"]');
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
    /* She leaves for Main, which counts it too, and comes back. */
    await go(p, '/app');
    await p.locator('[data-block="needs"]').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const needLine = await text(p.locator('[data-block="needs"]'));
    ok(/Business questions[\s\S]{0,80}3 of 12 answered/.test(needLine), 'Main\'s Needs you now says 3 of 12 answered');
    await go(p, `/app/b/${TRUCK}`);
    await inl.waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(1000);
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
      await rin.waitFor({ timeout: 10000 }).catch(() => {});
      await R.page.waitForTimeout(1200);
      const pvOrder = await blockOrder(R.page);
      ok(pvOrder.join(',') === herOrder.join(',') && pvOrder.length > 3, `Rob's preview shows the same blocks in the same order (${pvOrder.join(',')})`);
      ok(await rin.first().getAttribute('data-sections').catch(() => '') === '4' && /^3 of 12 answered$/.test(await text(rin.locator('[data-forms="answered"]'))) && await count(R.page.locator(`.pa-tip[data-tip-id="${BQ_BLOCK}"]`)) === 1,
        `and the Business questions inline with her 3 of 12, its tip there (Rob's hides are his own) (${await text(rin.locator('[data-forms="answered"]'))})`);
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
    ok(/^Send changes$/.test((await text(inl.locator('[data-forms="send"]'))).trim()), `the foot now says Send changes (${(await text(inl.locator('[data-forms="send"]'))).trim()})`);
    ok(!JSON.stringify(globalThis.__pushes || []).includes('Thomas Trucking LLC'), 'no push carries her answers');
  }
  /* Portal asks, on Legacy Therapy: her tasks, a tick, a task for Rob, the ask autosaving, the review ask. */
  await go(p, `/app/b/${HOME}`);
  await p.locator('.pa-root').first().waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const review = p.locator('[data-portal="review-ask"]');
  ok(await count(review) === 1 && /Your site is live/.test(await text(review)) && /How did I do\?/.test(await text(review)) && await count(review.getByRole('radio')) === 5, 'the review ask leads her Home once the site is delivered: Your site is live, How did I do?, five stars');
  ok(await count(review.getByRole('button', { name: 'Send review' })) === 1 && !/Mark project done/.test(await text(p.locator('.pa-root'))), 'Send review on it, and no Mark project done anywhere');
  await shot(p, 'review-ask', width);
  const tasksRow = p.locator('[data-portal="tasks-row"]');
  ok(await count(tasksRow) === 1, 'Home has the Your tasks row');
  await tasksRow.first().click().catch(() => {});
  await p.locator('[data-portal="tasks"]').waitFor({ timeout: 8000 }).catch(() => {});
  const tasksScreen = p.locator('[data-portal="tasks"]');
  ok(await count(tasksScreen) === 1, 'the row opens her Tasks screen');
  const mineText = width < 768 ? 'Upload your DOT card' : 'Send the insurance card';
  const box = tasksScreen.getByRole('checkbox', { name: new RegExp(mineText) });
  ok(await count(box) === 1 && await box.first().getAttribute('aria-checked').catch(() => '') === 'false', `her task ${mineText} is a real checkbox, not ticked`);
  const bb = await box.first().boundingBox().catch(() => null);
  ok(bb && bb.width >= 44 && bb.height >= 44, `its target is 44px or more (${bb ? `${Math.round(bb.width)}x${Math.round(bb.height)}` : 'none'})`);
  await box.first().click().catch(() => {});
  await p.waitForTimeout(900);
  ok(await box.first().getAttribute('aria-checked').catch(() => '') === 'true' && itemsOf(HOME).find(t => t.id === `wt${width}`)?.done === true, 'a tick goes through task_done and the box reads ticked');
  const robList = p.locator('[data-portal="rob-tasks"]');
  ok(/Set up the supervision page/.test(await text(robList)) && await count(robList.getByRole('checkbox')) === 0, 'What Rob is on lists his shared task, read only (no checkbox)');
  await shot(p, 'tasks', width);
  await tasksScreen.getByRole('button', { name: /^Add/ }).first().click().catch(() => {});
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
    await entry.waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(1000);
    const order = await blockOrder(p);
    const iE = order.indexOf('form:entry'); const iC = order.indexOf('form:collect'); const iT = order.indexOf('team-link');
    ok(iE > -1 && iC === iE + 1 && iT === iC + 1, `Legacy Home draws Testimonials inline: Add yours, then Collected, then the team link card (${order.join(',')})`);
    ok((await text(entry.locator('h2'))).trim() === 'Add yours' && await count(entry.getByRole('checkbox', { name: /Yes, okay to post/ })) === 1 && /^Send to Rob$/.test((await text(entry.locator('[data-forms="send"]'))).trim()),
      'Add yours, with the consent box and Send to Rob');
    ok(await count(p.locator(`.pa-tip[data-tip-id="team-${legTesti?.id}"]`)) === 1 && await count(p.locator('.pa-tip[data-tip-id="l2"]')) === 1, 'its tips show: the form line above it and the team line above the team card');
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
    await R.page.locator('[data-entry="true"]').waitFor({ timeout: 10000 }).catch(() => {});
    await R.page.waitForTimeout(1200);
    const pvOrder = await blockOrder(R.page);
    ok(pvOrder.join(',') === herOrder.join(',') && (await text(R.page.locator('[data-entry="true"] h2'))).trim() === 'Add yours' && await count(R.page.getByRole('checkbox', { name: /Yes, okay to post/ })) === 1 && rposts.length === 0 && R.errors.length === 0,
      `Rob's preview of Legacy Home shows the same blocks (${pvOrder.join(',')}), Add yours with the consent box, and posts nothing`);
    await R.ctx.close();
  }
  delete leadOf(HOME).portal.layout;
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
