/* The Sharon walk (portal fixes, M5): her account as it stands on Dec 17, rebuilt in a fake database and served by the REAL
 * handlers (a copy of api/ with scripts/fake-mongo.js), walked in a browser at 390 and 1440. Nothing here reads or writes live
 * data; the ids, the names and the meeting are shaped like hers, the codes and tokens are made up here.
 *
 *   the account    Legacy Therapy (a client, the home, holds the code) and "Sharon's trucking business" linked with
 *                  portal.homeId and shown true; the trucking meeting is { date 2026-12-23, time 19:30, type call, gcal.meetUrl }
 *                  with no email on the record
 *   Main           her next call (the trucking call, 7:30 PM, with Join) and, on a computer, the sidebar
 *   trucking Home  the Steps bar, Collected and Let your team add some (a testimonials form Rob shared and lets her manage)
 *   a team member  the share page: the PIN, a send, Sent. Thank you., I'm done; then Collected counts one more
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
  if (desk) ok(await count(p.locator('.pa-side')) === 1 && /Thomas Trucking/.test(await text(p.locator('.pa-side'))), 'the sidebar with both businesses');
  await shot(p, 'main', width);

  await go(p, `/app/b/${TRUCK}`);
  await p.locator('.pa-root[data-portal="business"]').waitFor({ timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const steps = p.locator('.pa-steps-bar .pa-step');
  ok(await count(steps) === 3 && /Step 2 of 3/.test(await text(p.locator('.pa-root'))) && /Insurance/.test(await text(p.locator('.pa-steps-now'))), 'trucking Home: the Steps bar, Step 2 of 3, Insurance');
  const col = p.locator('[data-collect="true"]');
  ok(await count(col) === 1 && /What drivers say/.test(await text(col)), 'Collected on her trucking business');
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
  ok(errors.length === 0 && !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `no page errors and no sideways scroll (${errors.join('; ').slice(0, 120)})`);
  await ctx.close();
}
const pushes = globalThis.__pushes || [];
ok(pushes.some(m => /New testimonial for /.test(m.title || '')) && pushes.every(m => !/Loads went out|Driver/.test(JSON.stringify(m))), `Rob's push says a testimonial came in, with no name and no answer text (${pushes.length} pushes)`);
ok(!JSON.stringify(pushes).includes(TOKEN) && !JSON.stringify(pushes).includes('ptokWALK'), 'no push carries a share or portal token');

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
