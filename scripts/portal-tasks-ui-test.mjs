#!/usr/bin/env node
/* Portal tasks in a browser (inline forms job, spec section 4; src/pages/AdminPortalTasks.jsx over src/lib/portalTasks.js), at 390
 * and 1440, both sides. Rob's admin boots on the audit fixtures (scripts/audit-fixtures.mjs through mockRoutes), but the records
 * this page reads and writes are served by the REAL handlers over a fake database (a copy of api/ with scripts/fake-mongo.js, the
 * way sharon-walk stands them up): GET and PATCH /api/admin/call-leads and /api/admin/projects. Her app (/api/app, /api/portal)
 * is the real showcase handler on the same database, signed in through scripts/client-signin.mjs, so what Rob turns on is what
 * she reads. Nothing here reads or writes live data; ids are shaped like hers, the codes and tokens are made up here.
 *
 *   the account   Legacy Therapy (the home, Sharon, holds the code) and Thomas Trucking (linked, shown), so the Filter has a
 *                 Business group and the composer a Business field. Open tasks: on their portal 3 (Upload your DOT card hers,
 *                 Set up the supervision page mine, Send me your MC number hers on Trucking), not shown 3, from them 2 (one hers,
 *                 one shared to Rob), and one done task. Meta: Sharon sees 5: 3 hers, 2 yours.
 *   walked        the entry on the record and Back to it (and Back from a cold open); the meta line; the three views and their
 *                 counts; groups by checklist; the Filter sheet (Business, Whose, Show done); a search across every view and one
 *                 with no results naming it; From them (hers read only, Rob's own tickable); a switch on through the Who sheet as
 *                 Sharon (client true, share false) and as Me (client false, share true), then her app showing the first on the list
 *                 of what needs her, its own screen with I did this (portal next, decision 23: what Rob gives her waits there, not
 *                 as a box in her own list), and once she did it a ticked box in Your tasks, and the second read only under what
 *                 Rob is on; off with no confirm and Undo putting it back; the
 *                 composer (one Portal checklist with the stable id portal, the task first in On their portal, the right
 *                 business); the mini preview moving on a computer; the HoldMenu on a long press and its visible twin, the row's
 *                 own menu; See what they see; the empty, no results and error (Retry) states.
 *   Data hooks: [data-portal-tasks="page"|"meta"|"preview"], [data-task-row][data-key][data-view][data-who], .ptk-bar [data-seg],
 *   [data-who="theirs"|"mine"] on the Who sheet, [data-row="portal-tasks"] on the record, [data-action="add-portal-task"].
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-tasks-ui-test.mjs
 *   PTK_SHOTS=<dir> also saves the screens. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';
import { clientSignIn } from './client-signin.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const SHOTS = process.env.PTK_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const until = (p, sel, t = 8000) => p.waitForSelector(sel, { timeout: t, state: 'attached' }).then(() => true).catch(() => false);
const text = (loc) => loc.first().innerText({ timeout: 1500 }).catch(() => '');
const count = (loc) => loc.count().catch(() => 0);
const click = (loc, t = 3000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const shot = async (p, name, width) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/ptk-${name}-${width}.png` }).catch(() => {}); };
const go = (p, rel) => p.goto(BASE + rel, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const rel = (p) => { const u = new URL(p.url()); return u.pathname.replace(/^\/admin/, '') || '/'; };

/* ---- The real handlers over a fake database ---- */
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'ptk-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__pushes ||= []).push({ to: 'rob', ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__pushes ||= []).push({ to: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { (globalThis.__emails ||= []).push(1); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'ptk-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
const load = async (r) => import(pathToFileURL(path.join(apiDst, r)).href);
const { _stores } = await load('_lib/mongo.js');
const showcase = (await load('showcase.js')).default;
const adminIndex = (await load('admin/index.js')).default;
const { signSession } = await load('_lib/auth.js');
const adminCookie = `vz_admin=${signSession()}`;
const signIn = clientSignIn({ load, stores: _stores });
const fakeRes = () => ({ _status: 200, _json: null, _body: '', _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = b; this.headersSent = true; return this; }, end(b) { if (b) this._body = b; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; return this; }, getHeader(k) { return this._headers[k]; } });
const cleanup = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* left for the next run */ } };

const HOME = '6b0ef2f24a5bc2f1c4a203e3'; const TRUCK = '6b24accf511b676de9da78f2'; const OTHER = '6b0ef2f24a5bc2f1c4a20999';
const item = (id, t, extra = {}) => ({ id, text: t, done: false, ...extra });
/* The account as each scenario starts it. mode: 'rows' (the walk), 'none' (nothing on her portal), 'all' (every open task on it). */
function seed(mode = 'rows') {
  const on = mode === 'all'; const none = mode === 'none';
  _stores.call_leads = [
    { _id: HOME, business: 'Legacy Therapy', askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-09-01T12:00:00.000Z', createdAt: new Date('2026-08-01T12:00:00Z'),
      portal: { token: 'ptokPTKhomeaaaaaaaaaaaaa', businesses: [TRUCK], look: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site' } },
      checklists: [
        { id: 'gs', name: 'Getting started', templateId: '', items: [
          item('t1', 'Upload your DOT card', none ? {} : { client: true }),
          item('t2', 'Set up the supervision page', none ? {} : { share: true }),
          item('t3', 'Order business cards', on ? { share: true } : {}),
          item('t4', 'Write the about page copy', on ? { client: true } : {}),
          item('t5', 'Pick the logo colours', { done: true, doneAt: '2026-12-01T12:00:00.000Z', client: !none }),
        ] },
        ...(none ? [] : [{ id: 'fromclient', name: 'From Sharon', templateId: '', items: [
          item('t6', 'Call the insurance agent', { client: true, addedBy: 'client' }),
          item('t7', 'Add the fleet photo to the about page', { share: true, addedBy: 'client' }),
        ] }]),
      ] },
    { _id: TRUCK, business: "Sharon's trucking business", askFor: 'Sharon Thomas', stage: 'client', clientSince: '2026-12-10T12:00:00.000Z', createdAt: new Date('2026-12-10T12:00:00Z'),
      portal: { homeId: HOME, shown: true, look: { short: 'Thomas Trucking', initials: 'TT', color: '#047857', status: 'Getting started' } },
      checklists: [{ id: 'tl', name: 'Trucking setup', templateId: '', items: [
        item('k1', 'Send me your MC number', none ? {} : { client: true }),
        item('k2', 'Pick the truck wrap colours', on ? { share: true } : {}),
      ] }] },
    /* Another client with his own portal: never on Sharon's page. */
    { _id: OTHER, business: 'Harbor Bakery', askFor: 'Dana Ruiz', stage: 'client', clientSince: '2026-10-01T12:00:00.000Z', createdAt: new Date('2026-10-01T12:00:00Z'),
      portal: { token: 'ptokPTKothraaaaaaaaaaaaa' }, checklists: [{ id: 'ob', name: 'Bakery', templateId: '', items: [item('b1', 'Send the bakery menu', { client: true })] }] },
  ];
  _stores.projects = []; _stores.forms = []; _stores.form_responses = []; _stores.settings = [];
}
const leadOf = (id) => _stores.call_leads.find(l => String(l._id) === id);
const taskOf = (leadId, taskId) => (leadOf(leadId)?.checklists || []).flatMap(l => l.items || []).find(t => t.id === taskId) || null;
const flags = (t) => (t ? `client ${!!t.client}, share ${!!t.share}` : 'missing');

/* Rob's records on the real admin route; her app on the real showcase handler. */
const realAdmin = (state) => async (r) => {
  const u = new URL(r.request().url()); const name = u.pathname.replace(/^\/api\/admin\/?/, '').split('/')[0] || '';
  if (name === 'call-leads' && r.request().method() === 'GET' && state.failLeads > 0) { state.failLeads--; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }); }
  let body; try { body = JSON.parse(r.request().postData() || 'null') ?? undefined; } catch { body = undefined; }
  const res = fakeRes();
  await adminIndex({ method: r.request().method(), query: { ...Object.fromEntries(u.searchParams.entries()), r: name }, body, headers: { cookie: adminCookie }, url: `/api/admin/index?r=${name}`, socket: {} }, res);
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};
const serveApp = (ctx) => async (r) => {
  const u = new URL(r.request().url()); const h = await r.request().allHeaders();
  let body; try { body = JSON.parse(r.request().postData() || 'null') ?? undefined; } catch { body = undefined; }
  const query = Object.fromEntries(u.searchParams.entries());
  if (u.pathname.startsWith('/api/app/')) Object.assign(query, { r: 'app', a: u.pathname.split('/').pop() }); else Object.assign(query, { r: 'portal' });
  const res = fakeRes();
  await showcase({ method: r.request().method(), query, body, headers: { cookie: h.cookie || '', 'x-forwarded-for': '198.51.100.9', 'user-agent': 'ptk' }, url: u.pathname + u.search, socket: {} }, res);
  for (const c of [].concat(res._headers['Set-Cookie'] || [])) { const m = /^([^=]+)=([^;]*)/.exec(c); const pp = /Path=([^;]+)/.exec(c); const gone = /Max-Age=0/.test(c); if (m) await ctx.addCookies([{ name: m[1], value: gone ? '' : m[2], domain: new URL(BASE).hostname, path: pp ? pp[1].trim() : '/', expires: gone ? 1 : -1 }]).catch(() => {}); }
  return r.fulfill({ status: res._status, contentType: 'application/json', body: res._json !== null ? JSON.stringify(res._json) : String(res._body || '') });
};

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, { failLeads = 0 } = {}) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/New_York', locale: 'en-US' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(2500);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page);
  const state = { failLeads };
  await page.route('**/api/admin/call-leads**', realAdmin(state));
  await page.route('**/api/admin/projects**', realAdmin(state));
  const writes = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\//.test(r.url())) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch { b = {}; } writes.push({ url: r.url(), method: r.method(), body: b }); } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, writes, errors, state };
}
/* Her app, signed in with her code through the real door. */
async function herSession(width) {
  const cookie = await signIn(leadOf(HOME).portal.token);
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', timezoneId: 'America/New_York', locale: 'en-US' });
  if (cookie) { const [n, v] = cookie.split('='); await ctx.addCookies([{ name: n, value: v, domain: new URL(BASE).hostname, path: '/' }]); }
  const page = await ctx.newPage();
  page.setDefaultTimeout(2500);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  await page.route('**/api/app/**', serveApp(ctx));
  await page.route('**/api/portal**', serveApp(ctx));
  await page.route('**/api/push-key**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"key":""}' }));
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors, cookie };
}

const PAGE = '[data-portal-tasks="page"]';
const rowSel = (key) => `${PAGE} [data-task-row][data-key="${key}"]`;
const keysOn = (p) => p.locator(`${PAGE} [data-task-row]`).evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.getAttribute('data-key')));
const idsOn = async (p) => (await keysOn(p)).map(k => k.split(':').pop());
const segCount = async (p, id) => { const t = await text(p.locator(`${PAGE} .ptk-bar [data-seg="${id}"]`)); const m = /(\d+)\s*$/.exec(t.trim()); return m ? Number(m[1]) : -1; };
const pickView = async (p, id) => { await click(p.locator(`${PAGE} .ptk-bar [data-seg="${id}"]`)); await wait(p, 600); };
const sw = (p, t) => p.getByRole('switch', { name: `Show on their portal: ${t}` });
const openPage = async (p) => { await go(p, `/admin/clients/${HOME}/portal-tasks`); await until(p, `${PAGE} [data-task-row]`, 10000); await wait(p, 700); };
const toastUndo = (p) => p.locator('.v-toast-action', { hasText: 'Undo' }).or(p.getByRole('button', { name: /^Undo$/ }));
const whoSheet = (p) => p.locator('.ptk-who');
const patchesOf = (writes) => writes.filter(w => /\/api\/admin\/call-leads/.test(w.url) && w.method === 'PATCH');

for (const width of [390, 1440]) {
  const phone = width < 768; const desk = width >= 1024;
  console.log(`\n# ${width}px`);

  /* 1. The way in from the record, and Back to it; a cold open backs to the record too. */
  {
    seed();
    const S = await session(width); const p = S.page;
    await go(p, `/admin/clients/${HOME}`); await until(p, '.rc-head', 10000); await wait(p, 900);
    let entry = p.locator('[data-row="portal-tasks"]');
    if (!(await entry.first().isVisible().catch(() => false))) { await click(p.getByRole('button', { name: /^Tasks\b/ }).or(p.getByRole('tab', { name: /^Tasks\b/ }))); await wait(p, 800); entry = p.locator('[data-row="portal-tasks"]'); }
    const entryText = await text(entry);
    ok(await count(entry) >= 1 && /On (their )?portal 4\b/.test(entryText), `the record carries the way in with the count of this record's open tasks on her portal, hers, mine and from her (t1, t2, t6, t7) (${entryText.replace(/\s+/g, ' ').trim()}) [entry]`);
    await click(entry.filter({ visible: true })); await until(p, `${PAGE} [data-task-row]`, 8000); await wait(p, 600);
    ok(rel(p) === `/clients/${HOME}/portal-tasks`, `it opens /clients/:id/portal-tasks (${rel(p)}) [entry]`);
    await click(p.getByRole('button', { name: /^Back$/ })); await wait(p, 900);
    ok(rel(p) === `/clients/${HOME}`, `Back from Portal tasks lands on the record (${rel(p)}) [back]`);
    await openPage(p);
    await click(p.getByRole('button', { name: /^Back$/ })); await wait(p, 900);
    ok(rel(p) === `/clients/${HOME}`, `Back from a cold open lands on the record too (${rel(p)}) [back]`);
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 120)}) [entry]`);
    await S.ctx.close();
  }

  /* 2. The list: the meta line, the three views and their counts, groups, rows, Filter, search, From them. */
  {
    seed();
    const S = await session(width); const p = S.page;
    await openPage(p);
    const meta = await text(p.locator('[data-portal-tasks="meta"]'));
    ok(/^Sharon sees 5: 3 (hers|theirs), 2 yours$/.test(meta.trim()), `the meta line names her and counts what she sees (${meta.trim()}) [list]`);
    ok(await count(p.getByRole('button', { name: 'See what they see' })) === 1 && await count(p.getByRole('button', { name: 'New portal task' })) === 1, 'the top bar: See what they see and New portal task [list]');
    const counts = [await segCount(p, 'on'), await segCount(p, 'off'), await segCount(p, 'from')];
    ok(counts.join(',') === '3,3,2', `the views and their counts: On their portal 3, Not shown 3, From them 2 (${counts.join(', ')}) [list]`);
    ok(await p.locator(`${PAGE} .ptk-bar [data-seg="on"]`).getAttribute('aria-checked').catch(() => '') === 'true', 'On their portal is the view it opens on [list]');
    const on = await idsOn(p);
    ok(on.join(',') === 't1,t2,k1', `On their portal: the three open tasks marked for her or shared, grouped by list (${on.join(',')}) [list]`);
    const heads = await p.locator(`${PAGE} .ptk-group-h`).allInnerTexts().catch(() => []);
    ok(heads.length === 2 && /Getting started/.test(heads[0]) && /Trucking setup/.test(heads[1]), `group headers are the checklists (${heads.join(' | ')}) [list]`);
    ok(/Sharon/.test(await text(p.locator(rowSel(`l:${HOME}:t1`)).locator('[data-pill]'))) && /Mine/.test(await text(p.locator(rowSel(`l:${HOME}:t2`)).locator('[data-pill]'))), 'a row\'s pill says whose: Sharon or Mine [list]');
    ok(await count(sw(p, 'Upload your DOT card')) === 1 && await sw(p, 'Upload your DOT card').isChecked().catch(() => false), 'each row\'s one control is its switch, Show on their portal, on here [list]');
    const rb = await p.locator(rowSel(`l:${HOME}:t1`)).boundingBox().catch(() => null);
    const lb = await p.locator(rowSel(`l:${HOME}:t1`)).locator('label.v-toggle').boundingBox().catch(() => null);
    ok(rb && rb.height >= 44 && lb && lb.height >= 44 && lb.width >= rb.width * 0.6, `the row is a 44px target and its label is the switch's (${rb ? Math.round(rb.height) : 0}px, label ${lb ? Math.round(lb.width) : 0} of ${rb ? Math.round(rb.width) : 0}) [list]`);
    await shot(p, 'list', width);
    await pickView(p, 'off');
    ok((await idsOn(p)).join(',') === 't3,t4,k2', `Not shown: every other open task (${(await idsOn(p)).join(',')}) [list]`);
    await pickView(p, 'from');
    ok((await idsOn(p)).join(',') === 't6,t7', `From them: the two she added (${(await idsOn(p)).join(',')}) [from]`);
    const hers = p.locator(rowSel(`l:${HOME}:t6`)); const robs = p.locator(rowSel(`l:${HOME}:t7`));
    ok(/From Sharon/.test(await text(hers)) && /From Sharon/.test(await text(robs)), 'each carries the From Sharon pill [from]');
    ok(await count(hers.getByRole('checkbox')) === 0 && await count(hers.getByRole('switch')) === 0, 'hers is read only here: no box, no switch [from]');
    const box = robs.getByRole('checkbox');
    ok(await count(box) === 1, 'the one she gave Rob has his box [from]');
    S.writes.length = 0;
    await click(box); await wait(p, 900);
    ok(taskOf(HOME, 't7')?.done === true && !!taskOf(HOME, 't7')?.doneAt && taskOf(HOME, 't6')?.done === false, 'Rob ticks his own: done and stamped on the record, hers untouched [from]');
    ok(patchesOf(S.writes).length === 1, `one PATCH for the tick (${patchesOf(S.writes).length}) [from]`);
    ok(await count(p.locator(rowSel(`l:${HOME}:t7`))) === 1, 'a done task stays where it is until reload [from]');
    await shot(p, 'from', width);
    await pickView(p, 'on');
    ok((await idsOn(p)).join(',') === 't1,t2,k1', `the done task stays in From them, not in On their portal (${(await idsOn(p)).join(',')}) [from]`);

    /* the Filter sheet: Business, Whose, Show done */
    await click(p.locator(`${PAGE} .v-lbar-filter`)); await wait(p, 700);
    const fs1 = p.locator('.v-fsheet').last(); const ft = await text(fs1);
    ok(/Business/.test(ft) && /Whose/.test(ft) && /Show done/.test(ft), 'Filter opens its sheet: Business, Whose, Show done [filter]');
    ok(await count(fs1.locator(`[data-opt="biz:${TRUCK}"]`)) === 1 && await count(fs1.locator(`[data-opt="biz:${HOME}"]`)) === 1, 'Business lists both of her businesses [filter]');
    await shot(p, 'filter', width);
    await click(fs1.locator(`[data-opt="biz:${TRUCK}"]`)); await wait(p, 300);
    await click(fs1.locator('.v-fsheet-show')); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 'k1', `Business Thomas Trucking leaves its one (${(await idsOn(p)).join(',')}) [filter]`);
    ok(/Filter\D*1/.test(`${await p.locator(`${PAGE} .v-lbar-filter`).getAttribute('aria-label').catch(() => '')}`), 'the Filter button counts it [filter]');
    await click(p.locator(`${PAGE} .v-lbar-filter`)); await wait(p, 600);
    await click(p.locator('.v-fsheet').last().locator(`[data-opt="biz:${TRUCK}"]`)); await wait(p, 200);
    await click(p.locator('.v-fsheet').last().locator('[data-opt="whose:mine"]')); await wait(p, 200);
    await click(p.locator('.v-fsheet').last().locator('.v-fsheet-show')); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 't2', `Whose Mine leaves Rob's one (${(await idsOn(p)).join(',')}) [filter]`);
    await click(p.locator(`${PAGE} .v-lbar-filter`)); await wait(p, 600);
    await click(p.locator('.v-fsheet').last().locator('[data-opt="whose:mine"]')); await wait(p, 200);
    await click(p.locator('.v-fsheet').last().locator('[data-opt="done:show"]')); await wait(p, 200);
    await click(p.locator('.v-fsheet').last().locator('.v-fsheet-show')); await wait(p, 700);
    ok((await idsOn(p)).includes('t5'), `Show done brings the done task back (${(await idsOn(p)).join(',')}) [filter]`);
    await click(p.locator(`${PAGE} .v-lbar-filter`)); await wait(p, 600);
    await click(p.locator('.v-fsheet').last().locator('.v-fsheet-clear')); await wait(p, 200);
    await click(p.locator('.v-fsheet').last().locator('.v-fsheet-show')); await wait(p, 700);

    /* search: across every view; nonsense names itself */
    const search = p.locator(`${PAGE} input[inputmode="search"], ${PAGE} input[type="search"]`).first();
    await search.fill('insurance').catch(() => {}); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 't6', `a search looks across every view: insurance finds the From them task from On their portal (${(await idsOn(p)).join(',')}) [search]`);
    await search.fill('wrap').catch(() => {}); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 'k2', `and wrap finds a task that is not shown (${(await idsOn(p)).join(',')}) [search]`);
    await search.fill('zqxv nothing like it').catch(() => {}); await wait(p, 700);
    ok((await idsOn(p)).length === 0 && /zqxv nothing like it/.test(await text(p.locator(PAGE))), 'a search with no results shows none and names the search [search]');
    await shot(p, 'no-results', width);
    await search.fill('').catch(() => {}); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 't1,t2,k1', 'clearing it brings the view back [search]');

    /* See what they see: Rob's preview of her app, on her Tasks screen */
    const popup = S.ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    await click(p.getByRole('button', { name: 'See what they see' }));
    const pop = await popup; const purl = pop ? pop.url() : '';
    ok(pop && new URL(purl).pathname === `/admin/preview/portal/${HOME}` && new URL(purl).searchParams.get('tab') === '/tasks', `See what they see opens the preview on her Tasks (${purl.replace(BASE, '')}) [list]`);
    if (pop) await pop.close().catch(() => {});
    ok(S.errors.length === 0 && !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `no page errors and no sideways scroll (${S.errors.join('; ').slice(0, 120)}) [list]`);
    await S.ctx.close();
  }

  /* 3. On through the Who sheet, as hers and as mine; then her app; off with Undo; the mini preview on a computer. */
  {
    seed();
    const S = await session(width); const p = S.page;
    await openPage(p);
    await pickView(p, 'off');
    S.writes.length = 0;
    await click(sw(p, 'Order business cards'), 3000); await wait(p, 700);
    const sheet = whoSheet(p);
    ok(await count(sheet) === 1 && /Who's doing it\?/.test(await text(sheet)), 'turning a switch on asks Who\'s doing it? [who]');
    ok(await count(sheet.locator('[data-who="theirs"]')) === 1 && /^Sharon$/.test((await text(sheet.locator('[data-who="theirs"]'))).trim()) && /Me \(they see it read only\)/.test(await text(sheet.locator('[data-who="mine"]'))), 'two large choices: Sharon, and Me (they see it read only) [who]');
    const cb = await sheet.locator('[data-who="theirs"]').boundingBox().catch(() => null);
    ok(cb && cb.height >= 44, `the choices are 44px targets or more (${cb ? Math.round(cb.height) : 0}) [who]`);
    if (desk) { const sb = await sheet.boundingBox().catch(() => null); ok(sb && Math.round(sb.width) === 520 && Math.abs((sb.x + sb.width / 2) - width / 2) < 4, `on a computer the sheet is a 520px dialog in the middle (${sb ? `${Math.round(sb.width)} at ${Math.round(sb.x)}` : 'none'}) [who]`); }
    ok(patchesOf(S.writes).length === 0, 'nothing is written before the choice [who]');
    await shot(p, 'who', width);
    await click(sheet.locator('[data-who="theirs"]')); await wait(p, 900);
    ok(flags(taskOf(HOME, 't3')) === 'client true, share false', `Sharon writes client true, share false (${flags(taskOf(HOME, 't3'))}) [who]`);
    ok(await count(whoSheet(p).filter({ visible: true })) === 0, 'the sheet closes [who]');
    ok(await count(p.locator(rowSel(`l:${HOME}:t3`))) === 1 && await sw(p, 'Order business cards').isChecked().catch(() => false), 'the row stays where it is, its switch on [who]');
    if (desk) {
      const mini = p.locator('[data-portal-tasks="preview"]');
      ok(await count(mini) === 1 && /Order business cards/.test(await text(mini)) && /Upload your DOT card/.test(await text(mini)), 'the mini preview beside the list now shows it under hers [preview]');
      ok(await count(mini.locator('[data-block="tasks"]')) === 1, 'it is her own Tasks block [preview]');
    }
    await click(sw(p, 'Write the about page copy'), 3000); await wait(p, 700);
    await click(whoSheet(p).locator('[data-who="mine"]')); await wait(p, 900);
    ok(flags(taskOf(HOME, 't4')) === 'client false, share true', `Me writes client false, share true (${flags(taskOf(HOME, 't4'))}) [who]`);
    ok(patchesOf(S.writes).length === 2 && patchesOf(S.writes).every(w => w.body?.id === HOME && Array.isArray(w.body?.set?.checklists)), `two PATCHes, each the lead's checklists through its patch helper (${patchesOf(S.writes).length}) [who]`);
    const others = (leadOf(HOME).checklists || []).flatMap(l => l.items).filter(t => !['t3', 't4', 't7'].includes(t.id));
    ok(others.every(t => (t.id === 't1' || t.id === 't5' || t.id === 't6' ? t.client === true : true)) && taskOf(HOME, 't2')?.share === true, 'no other task\'s flags moved [who]');
    if (desk) {
      const mini = p.locator('[data-portal-tasks="preview"]');
      ok(/Write the about page copy/.test(await text(mini)), 'and the mini preview shows Rob\'s under what he is on [preview]');
      await shot(p, 'preview', width);
    }

    /* her app: the first needs her and is hers to tick, the second read only */
    {
      const H = await herSession(width); const hp = H.page;
      await go(hp, `/app/b/${HOME}`); await hp.locator('.pa-root').first().waitFor({ timeout: 10000 }).catch(() => {}); await wait(hp, 1000);
      await click(hp.locator('[data-section="next"] [data-action="more"]'));
      await hp.locator('[data-portal="tasks"]').waitFor({ timeout: 8000 }).catch(() => {}); await wait(hp, 800);
      const scr = hp.locator('[data-portal="tasks"]');
      const hers = scr.locator('[data-section="needs"]').getByRole('button', { name: /Order business cards/ });
      const box = scr.locator('[data-portal="my-tasks"]').getByRole('checkbox', { name: /Order business cards/ });
      ok(await count(hers) === 1 && await count(box) === 0, 'in her app the task turned on as Sharon\'s is on the list of what needs her, once [her app]');
      const robList = hp.locator('[data-portal="rob-tasks"]');
      ok(/Write the about page copy/.test(await text(robList)) && await count(robList.getByRole('checkbox')) === 0 && await count(scr.getByRole('checkbox', { name: /Write the about page copy/ })) === 0, 'the one turned on as Rob\'s shows read only under what Rob is on [her app]');
      ok(!/Pick the truck wrap colours|Send the bakery menu/.test(await text(scr)), 'nothing that is not on her portal, and nothing of another client\'s [her app]');
      await shot(hp, 'her-tasks', width);
      await click(hers); await wait(hp, 900);
      const did = hp.locator('[data-page="task"]').getByRole('button', { name: 'I did this' });
      ok(await count(did) === 1 && /Order business cards/.test(await text(hp.locator('[data-page="task"]'))) && taskOf(HOME, 't3')?.done !== true, 'it opens as its own screen, hers to say done [her app]');
      await click(did); await wait(hp, 900);
      ok(taskOf(HOME, 't3')?.done === true, 'and she ticks it through her door [her app]');
      await click(hp.getByRole('button', { name: /^Back$/ })); await wait(hp, 900);
      ok(await box.first().getAttribute('aria-checked').catch(() => '') === 'true' && await count(hers) === 0, 'after that it is a ticked box in Your tasks, and off the list of what needs her [her app]');
      ok(H.errors.length === 0, `no page errors in her app (${H.errors.join('; ').slice(0, 120)}) [her app]`);
      await H.ctx.close();
    }

    /* off: no confirm, the write first, Undo puts it back */
    await pickView(p, 'on');
    S.writes.length = 0;
    await click(sw(p, 'Upload your DOT card'), 3000); await wait(p, 900);
    ok(await count(p.locator('.v-confirm, [role="alertdialog"]')) === 0 && await count(whoSheet(p).filter({ visible: true })) === 0, 'turning off asks nothing [off]');
    ok(flags(taskOf(HOME, 't1')) === 'client false, share false', `off writes both flags false (${flags(taskOf(HOME, 't1'))}) [off]`);
    ok(await count(toastUndo(p)) >= 1 && /Off their portal/.test(await text(p.locator('.v-toast').last())), 'a toast says so, with Undo [off]');
    ok(await count(p.locator(rowSel(`l:${HOME}:t1`))) === 1, 'the row stays in place, switch off [off]');
    await shot(p, 'off', width);
    await click(toastUndo(p)); await wait(p, 900);
    ok(flags(taskOf(HOME, 't1')) === 'client true, share false', `Undo puts hers back (${flags(taskOf(HOME, 't1'))}) [off]`);
    ok(patchesOf(S.writes).length === 2, `one write off, one back (${patchesOf(S.writes).length}) [off]`);
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 120)}) [who]`);
    await S.ctx.close();
  }

  /* 4. The composer: a new task on a business's Portal checklist, first in On their portal. */
  {
    seed();
    const S = await session(width); const p = S.page;
    await openPage(p);
    await click(p.getByRole('button', { name: 'New portal task' })); await wait(p, 800);
    const sh = p.locator('.ptk-composer');
    const radios = (await sh.getByRole('radio').allInnerTexts().catch(() => [])).map(s => s.trim());
    const shText = await text(sh);
    ok(await count(sh) === 1 && /What needs doing/i.test(shText) && radios.join(',') === 'Sharon,Me', `the + opens the composer: What needs doing, Who as Sharon or Me (${await count(sh)} sheet, ${radios.join(', ')}, ${shText.replace(/\s+/g, ' ').slice(0, 60)}) [composer]`);
    ok(await count(sh.locator('select[data-field="biz"], [data-field="biz"] select, select')) >= 1, 'Business, since the account has two [composer]');
    const what = sh.locator('input[data-field="what"], [data-field="what"] input').first();
    ok(Number(await what.getAttribute('maxlength').catch(() => 0)) === 120, 'What needs doing holds 120 characters [composer]');
    const T1 = `Send the truck photos ${width}`;
    await what.fill(T1).catch(() => {});
    await sh.locator('select').first().selectOption(TRUCK).catch(() => {});
    await shot(p, 'composer', width);
    S.writes.length = 0;
    await click(sh.locator('[data-action="add-portal-task"]')); await wait(p, 1100);
    const lists = leadOf(TRUCK).checklists || [];
    const portal = lists.filter(l => l.id === 'portal');
    ok(portal.length === 1 && portal[0].name === 'Portal' && portal[0].items.length === 1 && portal[0].items[0].text === T1, `it lands on Thomas Trucking, on one checklist Portal with the id portal (${lists.map(l => `${l.id}:${l.name}:${(l.items || []).length}`).join(', ')}) [composer]`);
    ok(flags(portal[0]?.items[0]) === 'client true, share false' && !(leadOf(HOME).checklists || []).some(l => l.id === 'portal'), `as hers, and the home lead is untouched (${flags(portal[0]?.items[0])}) [composer]`);
    ok(patchesOf(S.writes).length === 1 && patchesOf(S.writes)[0].body?.id === TRUCK, `one PATCH on that business's lead (${patchesOf(S.writes).map(w => w.body?.id).join(',')}) [composer]`);
    const first = await idsOn(p);
    ok(first[0] === portal[0]?.items[0]?.id && await p.locator(`${PAGE} .ptk-bar [data-seg="on"]`).getAttribute('aria-checked').catch(() => '') === 'true', `it shows at the top of On their portal (${first.slice(0, 3).join(',')}) [composer]`);
    ok(await segCount(p, 'on') === 4, `On their portal counts it (${await segCount(p, 'on')}) [composer]`);
    /* a second one, as mine: the same Portal checklist, found by its id */
    await click(p.getByRole('button', { name: 'New portal task' })); await wait(p, 800);
    const sh2 = p.locator('.ptk-composer');
    const T2 = `Book the wrap shop ${width}`;
    await sh2.locator('input[data-field="what"], [data-field="what"] input').first().fill(T2).catch(() => {});
    await click(sh2.getByRole('radio', { name: 'Me' }));
    await sh2.locator('select').first().selectOption(TRUCK).catch(() => {});
    await click(sh2.locator('[data-action="add-portal-task"]')); await wait(p, 1100);
    const portal2 = (leadOf(TRUCK).checklists || []).filter(l => l.id === 'portal');
    const t2 = portal2[0]?.items.find(i => i.text === T2);
    ok(portal2.length === 1 && portal2[0].items.length === 2 && flags(t2) === 'client false, share true', `a second lands on the same Portal checklist, as mine (${portal2.length} list, ${portal2[0]?.items.length} tasks, ${flags(t2)}) [composer]`);
    ok((await idsOn(p))[0] === t2?.id, 'and leads the list [composer]');
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 120)}) [composer]`);
    await S.ctx.close();
  }

  /* 5. The HoldMenu on a long press (a phone) and its visible twin, the row's own menu. */
  {
    seed();
    const S = await session(width); const p = S.page;
    await openPage(p);
    const row = p.locator(rowSel(`l:${HOME}:t2`));
    if (phone) {
      const cdp = await S.ctx.newCDPSession(p);
      const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const box = await row.boundingBox();
      S.writes.length = 0;
      await t('touchStart', box.x + 40, box.y + box.height / 2); await wait(p, 700); await t('touchEnd'); await wait(p, 600);
      const hold = p.locator('.v-hold[role="dialog"]');
      const items = await p.locator('.v-hold-item').allInnerTexts().catch(() => []);
      ok(await count(hold) === 1 && items.map(s => s.trim()).join(',') === 'Make it theirs,Open in Tasks,Hide from portal', `a long press lifts the row with its actions (${items.map(s => s.trim()).join(', ')}) [hold]`);
      ok(patchesOf(S.writes).length === 0 && flags(taskOf(HOME, 't2')) === 'client false, share true', 'the long press itself writes nothing and does not flip the switch [hold]');
      await shot(p, 'hold', width);
      await click(p.locator('.v-hold-item', { hasText: 'Make it theirs' })); await wait(p, 900);
      ok(flags(taskOf(HOME, 't2')) === 'client true, share false', `Make it theirs from the hold menu (${flags(taskOf(HOME, 't2'))}) [hold]`);
    }
    /* the visible twin */
    const trig = row.getByRole('button', { name: 'Set up the supervision page actions' });
    ok(await count(trig) === 1, 'the row\'s own menu button is the visible twin [menu]');
    const tb = await trig.boundingBox().catch(() => null);
    ok(tb && tb.width >= 44 && tb.height >= 44, `a 44px target (${tb ? `${Math.round(tb.width)}x${Math.round(tb.height)}` : 'none'}) [menu]`);
    await click(trig); await wait(p, 500);
    const menu = p.getByRole('menu', { name: 'Set up the supervision page actions' });
    const mi = (await menu.getByRole('menuitem').allInnerTexts().catch(() => [])).map(s => s.trim());
    const want = phone ? 'Make it mine,Open in Tasks,Hide from portal' : 'Make it theirs,Open in Tasks,Hide from portal';
    ok(mi.join(',') === want, `its items match the hold menu's (${mi.join(', ')}) [menu]`);
    await shot(p, 'menu', width);
    const flip = phone ? 'Make it mine' : 'Make it theirs';
    await click(menu.getByRole('menuitem', { name: flip })); await wait(p, 900);
    ok(flags(taskOf(HOME, 't2')) === (phone ? 'client false, share true' : 'client true, share false'), `${flip} writes the flags (${flags(taskOf(HOME, 't2'))}) [menu]`);
    await click(row.getByRole('button', { name: 'Set up the supervision page actions' })); await wait(p, 500);
    await click(p.getByRole('menu', { name: 'Set up the supervision page actions' }).getByRole('menuitem', { name: 'Hide from portal' })); await wait(p, 900);
    ok(flags(taskOf(HOME, 't2')) === 'client false, share false' && await count(toastUndo(p)) >= 1, `Hide from portal writes both false, with Undo (${flags(taskOf(HOME, 't2'))}) [menu]`);
    await click(row.getByRole('button', { name: 'Set up the supervision page actions' })); await wait(p, 500);
    await click(p.getByRole('menu', { name: 'Set up the supervision page actions' }).getByRole('menuitem', { name: 'Open in Tasks' })); await wait(p, 1000);
    ok(rel(p) === `/clients/${HOME}/tasks`, `Open in Tasks goes to the record's Tasks (${rel(p)}) [menu]`);
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 120)}) [menu]`);
    await S.ctx.close();
  }

  /* 6. The states: first time, every task on, the error with Retry, another client's id. */
  {
    seed('none');
    const S = await session(width); const p = S.page;
    await go(p, `/admin/clients/${HOME}/portal-tasks`); await until(p, `${PAGE} .v-empty, ${PAGE} [data-task-row]`, 10000); await wait(p, 800);
    const t = await text(p.locator(PAGE));
    ok(await count(p.locator(`${PAGE} [data-task-row]`)) === 0 && /Nothing on Sharon's portal yet/.test(t) && await count(p.locator(PAGE).getByRole('button', { name: 'Show a task' })) === 1, 'nothing on her portal: the first time state names her, with Show a task [states]');
    ok(/Sharon sees 0: 0 (hers|theirs), 0 yours/.test(await text(p.locator('[data-portal-tasks="meta"]'))), 'and the meta line says 0 [states]');
    await shot(p, 'empty', width);
    await click(p.locator(PAGE).getByRole('button', { name: 'Show a task' })); await wait(p, 700);
    ok(await p.locator(`${PAGE} .ptk-bar [data-seg="off"]`).getAttribute('aria-checked').catch(() => '') === 'true' && (await idsOn(p)).join(',') === 't1,t2,t3,t4,k1,k2', `Show a task opens Not shown (${(await idsOn(p)).join(',')}) [states]`);
    await S.ctx.close();
  }
  {
    seed('all');
    const S = await session(width); const p = S.page;
    await openPage(p);
    await pickView(p, 'off');
    ok(/Every open task is on the portal/.test(await text(p.locator(PAGE))) && (await idsOn(p)).length === 0, 'Not shown when every open task is on: Every open task is on the portal [states]');
    await S.ctx.close();
  }
  {
    seed();
    const S = await session(width, { failLeads: 1 }); const p = S.page;
    await go(p, `/admin/clients/${HOME}/portal-tasks`); await until(p, `${PAGE} .v-error, ${PAGE} [role="alert"]`, 10000); await wait(p, 900);
    const retry = p.locator(PAGE).getByRole('button', { name: /^(Retry|Try again)$/ });
    ok(await count(retry) === 1 && await count(p.locator(`${PAGE} [data-task-row]`)) === 0 && /Tasks did not load/.test(await text(p.locator(PAGE))), 'a failed read shows the error with Retry [states]');
    await shot(p, 'error', width);
    await click(retry); await until(p, `${PAGE} [data-task-row]`, 8000); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 't1,t2,k1', `Retry reads again and the rows come (${(await idsOn(p)).join(',')}) [states]`);
    await S.ctx.close();
  }
  {
    seed();
    const S = await session(width); const p = S.page;
    await go(p, `/admin/clients/6b0ef2f24a5bc2f1c4a2abcd/portal-tasks`); await until(p, `${PAGE} .v-empty`, 10000); await wait(p, 700);
    ok(/This client is not here/.test(await text(p.locator(PAGE))) && await count(p.locator(`${PAGE} [data-task-row]`)) === 0, 'an id that is not a client here shows not found, no rows [states]');
    await go(p, `/admin/clients/${OTHER}/portal-tasks`); await until(p, `${PAGE} [data-task-row]`, 10000); await wait(p, 700);
    ok((await idsOn(p)).join(',') === 'b1' && !/Sharon/.test(await text(p.locator('[data-portal-tasks="meta"]'))), 'another client\'s page reads only his own tasks [states]');
    await S.ctx.close();
  }
}
await browser.close();
cleanup();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nAll ${passes} Portal tasks checks pass in the browser.`);
process.exit(fails ? 1 : 0);
