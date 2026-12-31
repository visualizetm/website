#!/usr/bin/env node
/* Less on every screen (portal next, docs/PORTAL-NEXT-BRIEF.md, the scoreboard): the client portal in a browser, on the real handlers
 * and the sample accounts (scripts/portal-serve.mjs, Mon, Dec 28, 2026, 5:30 PM New York). Four parts, each check named by its part:
 *
 *   score   the scoreboard's rows as checks. home: Home with everything on is at most 1.3 screens, 15 controls and 85 words, and
 *           the most urgent thing is visible without scrolling on every account. screens: one filled button and one tip at most on
 *           every client screen. taps: 1 to pay and to message Rob, 2 to the first post and to the logo file. Every number is what
 *           scripts/portal-score.mjs prints: this file runs it and reads its table, and counts nothing by itself.
 *   back    everything opened over Home (the next thing of every kind, Needs you, Our call, Latest from me, You) comes Back to Home
 *           with the scroll where it was, by the bar's Back, by the device's own and by Escape on a computer; what they are told
 *           as they leave comes along to All businesses, and a payment they went to make says what happens next.
 *   map     what the old Home had and where it lives now, row by row: docs/PORTAL-NEXT-DECISIONS.md, the map, H1 to H35.
 *   tight   320 px wide with the phone's text at its largest (a scale of 1.35, src/clientapp/textSize.js): no word cut, no two words
 *           or controls touching, nothing sideways, and every control still 44 px, on every page, screen and sheet.
 *
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-less-ui-test.mjs            ./dist and ./api, all of it
 *   AUDIT_DIST=<dist> AUDIT_API=<api>          another build or another copy of api/
 *   LESS_ONLY=back,map,tight                   some of it: home, screens, taps, back, map, tight (screens opens every screen a tap leads
 *                                              to, about a quarter of an hour; the others are a few minutes each)
 *   LESS_SHOTS=<dir>                           the screens of tight, and of a check that failed */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = process.env.AUDIT_DIST || 'dist'; const API = process.env.AUDIT_API || 'api';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium'; const SHOTS = process.env.LESS_SHOTS || '';
const ONLY = (process.env.LESS_ONLY || '').split(',').map(s => s.trim()).filter(Boolean); const doing = (k) => !ONLY.length || ONLY.includes(k);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log(`${c ? 'ok   ' : 'FAIL '}${m}`); };
const { damian, sharon } = ACCOUNTS;

/* ── The scoreboard's rows ── */
const SCORE = { home: 'home', screens: 'crawl,sweep', taps: 'taps' }; const parts = Object.keys(SCORE).filter(doing);
if (parts.length) {
  console.log(`\n# score: the scoreboard's rows, ${parts.join(', ')} (scripts/portal-score.mjs)`);
  const run = spawnSync(process.execPath, [path.join(REPO, 'scripts/portal-score.mjs')], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, AUDIT_DIST: DIST, AUDIT_API: API, SCORE_ONLY: parts.map(k => SCORE[k]).join(), SCORE_BASE: '', SCORE_LABEL: 'This build' } });
  const rows = new Map((run.stdout || '').split('\n').map(l => /^\| (.+?) \| (.+) \|$/.exec(l)).filter(Boolean).map(m => [m[1], m[2]]));
  ok(run.status === 0 && rows.size > parts.length, `the scoreboard ran (${rows.size} rows${run.status ? `, ${(run.stderr || '').split('\n').slice(-3).join(' ').slice(0, 200)}` : ''}) [score]`);
  if (doing('home')) {
    const home = /^([\d.]+) screens, (\d+) controls, (\d+) words$/.exec(rows.get('Home: everything') || '') || [];
    ok(Number(home[1]) <= 1.3, `Home with everything on is at most 1.3 screens (${home[1]}) [score]`);
    ok(Number(home[2]) <= 15, `and at most 15 controls (${home[2]}) [score]`);
    ok(Number(home[3]) <= 85, `and at most 85 words (${home[3]}) [score]`);
    for (const who of ['everything', 'damian', 'sharon']) ok(/^Yes\b/.test(rows.get(`Needs them, no scrolling: ${who}`) || ''), `what needs them first is visible without scrolling: ${who} (${rows.get(`Needs them, no scrolling: ${who}`)}) [score]`);
  }
  if (doing('screens')) {
    const most = (k) => Number(/^\d+/.exec(rows.get(k) || '')?.[0] ?? NaN);
    ok(most('Filled buttons, the most on a screen') === 1, `one filled button at most on every client screen (${rows.get('Filled buttons, the most on a screen')}) [score]`);
    ok(most('Tips, the most on a screen') <= 1, `one tip at most on every client screen (${rows.get('Tips, the most on a screen')}) [score]`);
  }
  if (doing('taps')) for (const [k, n] of [['The pay sheet', 1], ['A message to Rob', 1], ['The first post to review', 2], ['Their logo file', 2]]) { const v = rows.get(`Taps to: ${k}`) || 'no row'; ok(Number(/^\d+/.exec(v)?.[0] ?? NaN) <= n && !/after a scroll/.test(v), `${k}: ${n} tap${n > 1 ? 's' : ''} at most, no scroll (${v}) [score]`); }
}

if (!doing('back') && !doing('map') && !doing('tight')) done();

const server = await startPortalServer({ dist: DIST, api: API });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
/** One visit as a client: data(stores) changes the sample data first; biz opens one business of an account; big is the largest text. */
async function visit(who, at = '/', { width = 390, height = width < 768 ? 844 : 900, data = null, big = false } = {}) {
  server.reset(); if (data) data(server.stores);
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 768, isMobile: width < 768, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'dark' });
  await ctx.addInitScript(clockInit); await ctx.addCookies([server.cookieFor(who)]);
  if (big) await ctx.addInitScript(() => { const put = () => { const s = document.createElement('style'); s.textContent = 'html{--v-text-scale:1.35 !important}'; document.documentElement.appendChild(s); }; if (document.documentElement) put(); else document.addEventListener('readystatechange', put, { once: true }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(3000); const errors = []; const asked = []; page.on('request', r => asked.push(r.url())); page.on('pageerror', e => errors.push(String(e))); page.on('popup', x => x.close().catch(() => {}));
  await page.goto(`${server.base}/app${at === '/' ? '' : at}`, { waitUntil: 'load' }); await calm(page);
  return { page, ctx, errors, asked, close: () => ctx.close() };
}
/** The reads are in and the words have stopped changing. */
async function calm(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  let was = ''; let same = 0; const end = Date.now() + 8000;
  while (same < 2 && Date.now() < end) { const t = await page.evaluate(() => `${location.pathname}|${document.body.innerText}|${document.querySelectorAll('[aria-busy="true"]').length}`).catch(() => ''); if (t && t === was && t.endsWith('|0')) same++; else same = 0; was = t; await page.waitForTimeout(120); }
}
const pathOf = (page) => new URL(page.url()).pathname.replace(/^\/app/, '') || '/';
const words = (page, sel = 'body') => page.locator(sel).first().innerText({ timeout: 2000 }).then(t => t.replace(/\s+/g, ' ').trim()).catch(() => '');
const has = (page, sel) => page.locator(sel).filter({ visible: true }).count().then(n => n > 0).catch(() => false);
const tap = async (page, sel) => { const e = typeof sel === 'string' ? page.locator(sel).filter({ visible: true }).first() : sel.filter({ visible: true }).first(); const did = await e.click().then(() => true).catch(() => false); await calm(page); return did; };
const named = (page, name, role = 'button') => page.getByRole(role, { name });
const fail = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `fail-${name.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 60)}.png`) }).catch(() => {}); };

/* What waits, taken away from the top one at a time, in the shapes the routes write. */
const NOW = '2026-12-28T16:00:00.000Z';
const mine = (l) => (l || []).filter(x => String(x.leadId) === damian.lead); const lead = (s) => s.call_leads.find(l => String(l._id) === damian.lead);
const GONE = {
  pay: (s) => { for (const p of mine(s.projects)) for (const v of p.invoices) if (v.dueAt.slice(0, 10) <= '2026-12-28' && v.status !== 'paid') Object.assign(v, { status: 'paid', paidAt: NOW }); lead(s).portal.lastPaidSeenAt = NOW; },
  putup: (s) => { for (const p of mine(s.posts)) if (p.status === 'approved' && p.date === '2026-12-28') Object.assign(p, { status: 'posted', postedAt: NOW }); },
  form: (s) => { for (const f of mine(s.forms)) if (f.mode === 'collect') f.status = 'answered'; for (const r of mine(s.form_responses)) if (r.draft) Object.assign(r, { draft: false, submittedAt: NOW }); },
  posts: (s) => { for (const p of mine(s.posts)) if (p.status === 'review') Object.assign(p, { status: 'approved', approvedAt: NOW, decidedAt: NOW }); },
  approval: (s) => { for (const a of lead(s).portal.approvals) if (a.status === 'pending') Object.assign(a, { status: 'approved', respondedAt: NOW }); },
  task: (s) => { for (const c of lead(s).checklists) if (c.id === 'photos') for (const t of c.items) Object.assign(t, { done: true, doneAt: NOW }); },
};
const without = (...ids) => (s) => ids.forEach(k => GONE[k](s));
const LEADS = ['pay', 'putup', 'form', 'posts', 'approval', 'task'];

/* ── Back lands where they were ── */
if (doing('back')) {
  console.log('\n# back: what opens over Home comes back to Home, with the scroll kept');
  const scrollTo = (page, y) => page.evaluate(async (n) => { window.scrollTo({ top: n, behavior: 'instant' }); await new Promise(r => setTimeout(r, 120)); return Math.round(window.scrollY); }, y);
  const scrollOf = (page) => page.evaluate(() => Math.round(window.scrollY));
  const barBack = (page) => tap(page, named(page, /^Back$/));
  /* open(page) from a Home scrolled to y, then Back by one of the three ways. */
  const there = async (page, name, y, open, back, where) => {
    const from = await scrollTo(page, y); const did = await open(page); const at = pathOf(page);
    ok(did && where.test(at), `${name} opens over Home (${at}) [back]`);
    await back(page); await calm(page);
    const now = pathOf(page); const y2 = await scrollOf(page); const good = now === '/' && Math.abs(y2 - from) <= 2;
    ok(good, `${name}: Back lands on Home where it was (${now}, ${from} then ${y2}) [back]`); if (!good) await fail(page, `back-${name}`);
  };
  const device = (page) => page.goBack().then(() => calm(page)).catch(() => {});
  for (const [i, kind] of LEADS.entries()) {
    if (kind === 'pay') continue; // a payment opens the Pay sheet right on Home, below
    const v = await visit('damian', '/', { data: without(...LEADS.slice(0, i)) });
    const lead0 = await v.page.locator('[data-section="next"]').first().getAttribute('data-kind').catch(() => '');
    ok(lead0 === kind, `with ${LEADS.slice(0, i).join(', ')} done the next thing is ${kind} (${lead0}) [back]`);
    await there(v.page, `the next thing, ${kind}`, 60, (p) => tap(p, `[data-section="next"] [data-action="${kind}"]`), i % 2 ? barBack : device, { putup: /^\/posts\/\w+$/, form: /^\/forms\/\w+$/, posts: /^\/posts\/review$/, approval: /^\/approve\/\w+$/, task: /^\/task\/\w+$/ }[kind]);
    ok(!v.errors.length, `no page errors (${v.errors.join('; ').slice(0, 100)}) [back]`); await v.close();
  }
  const v = await visit('damian'); const p = v.page;
  await there(p, '5 more things', 40, (q) => tap(q, '[data-section="next"] [data-action="more"]'), barBack, /^\/needs$/);
  await there(p, 'Our call', 180, (q) => tap(q, '[data-card="call"]'), barBack, /^\/call$/);
  await there(p, 'See all', 260, (q) => tap(q, '[data-action="see-all"]'), device, /^\/updates$/);
  await there(p, 'You', 0, (q) => tap(q, named(q, /^(DA|You|Damian)\b/)), barBack, /^\/you$/);
  /* Two deep: a thing from the list goes back to the list, then Home. */
  const y0 = await scrollTo(p, 40); await tap(p, '[data-section="next"] [data-action="more"]'); await tap(p, '[data-need="approval"]');
  ok(/^\/approve\/\w+$/.test(pathOf(p)), `a thing opens from Needs you (${pathOf(p)}) [back]`);
  await barBack(p); ok(pathOf(p) === '/needs', `Back goes up one level, to Needs you (${pathOf(p)}) [back]`);
  await barBack(p); ok(pathOf(p) === '/' && Math.abs(await scrollOf(p) - y0) <= 2, `and Back again to Home where it was (${pathOf(p)}, ${y0} then ${await scrollOf(p)}) [back]`);
  /* A sheet closes over the same Home. */
  for (const [name, open] of [['the Pay sheet', (q) => tap(q, '[data-section="next"] [data-action="pay"]')], ['the message sheet', (q) => tap(q, named(q, /^Message Rob$/))]]) {
    const from = await scrollTo(p, 60); await open(p); const up = await has(p, '[role="dialog"]'); await tap(p, p.locator('[role="dialog"]').getByRole('button', { name: /^Close$/ }));
    ok(up && !await has(p, '[role="dialog"]') && pathOf(p) === '/' && Math.abs(await scrollOf(p) - from) <= 2, `${name} opens and closes over Home, which has not moved (${from} then ${await scrollOf(p)}) [back]`);
  }
  ok(!v.errors.length, `no page errors (${v.errors.join('; ').slice(0, 100)}) [back]`); await v.close();
  /* A link with nothing behind it, and Escape on a computer. */
  for (const at of ['/needs', '/call', '/updates', '/approve/card', '/task/x', '/you']) { const c = await visit('damian', at); await barBack(c.page); ok(pathOf(c.page) === '/', `${at} opened cold: Back goes to Home (${pathOf(c.page)}) [back]`); await c.close(); }
  const d = await visit('damian', '/', { width: 1440 }); await tap(d.page, '[data-card="call"]'); const over = pathOf(d.page); await d.page.keyboard.press('Escape'); await calm(d.page);
  ok(over === '/call' && pathOf(d.page) === '/', `on a computer Escape is the same Back (${over} then ${pathOf(d.page)}) [back]`); await d.close();
  /* What they are told as they leave goes along: All businesses is a portal of its own, with messages of its own. */
  const both = await visit('sharon'); const s = both.page; if (!await tap(s, '[data-section="next"] [data-action="form"]')) { await tap(s, '[data-section="next"] [data-action="more"]'); await tap(s, '[data-need="form"]'); }
  const inForm = pathOf(s); await s.locator('textarea, input[type="text"]').filter({ visible: true }).first().fill('Open since 2014').catch(() => {});
  await named(s, /^Done for now$/).click().catch(() => {}); const said = await s.getByText(/^Saved\. Finish it any time from Home\.$/).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
  ok(/\/forms\//.test(inForm) && said && pathOf(s) === '/', `Done for now on a form opened from All businesses comes back there and says it saved (${inForm} then ${pathOf(s)}, ${said ? 'said' : 'not said'}) [back]`); if (!said) await fail(s, 'done-for-now'); await both.close();
  { /* An answer that saved itself while they typed counts as soon as they are back (Back, not Done for now, which reads the portal itself). */
    const v = await visit('damian', '/', { data: without('pay', 'putup') }); const p = v.page; const count = async () => (/\d+ of \d+ answered/.exec(await words(p, '[data-section="next"]')) || [''])[0]; const was = await count();
    await tap(p, '[data-section="next"] [data-action="form"]'); const boxes = p.locator('textarea, input[type="text"]').filter({ visible: true }); let typed = false;
    for (let i = 0, n = await boxes.count(); i < n && !typed; i++) if (!await boxes.nth(i).inputValue()) { await boxes.nth(i).fill('Every day but Sunday'); typed = true; }
    const saved = await p.locator('[data-forms="save-chip"]').filter({ hasText: /^Saved/ }).first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    await barBack(p); const now = await count(); const good = was === '5 of 12 answered' && typed && saved && now === '6 of 12 answered';
    ok(good, `an answer that saved while they typed is counted when they come back (${was} then ${now || 'nothing'}${saved ? '' : ', never saved'}) [back]`); if (!good) await fail(p, 'answered-count'); await v.close();
  }
  { /* What they do inside a business is counted beside its name too. */
    const v = await visit('sharon', `/b/${sharon.lead}`); const p = v.page;
    const beside = async () => { await tap(p, '.pa-top-switch'); const n = await words(p, `[data-switcher="menu"] [data-biz="${sharon.lead}"] .pa-switch-n`); await p.keyboard.press('Escape'); await calm(p); return Number(n) || 0; };
    const was = await beside(); if (!await tap(p, '[data-section="next"] [data-action="approval"]')) { await tap(p, '[data-section="next"] [data-action="more"]'); await tap(p, '[data-need="approval"]'); }
    await tap(p, '[data-action="approve"]'); await tap(p, named(p, /^Yes, approve it$/)); await tap(p, '[data-action="home"]'); const now = await beside(); const good = was === 2 && now === 1 && pathOf(p) === `/b/${sharon.lead}`;
    ok(good, `a thing approved inside a business is gone from its number in the switcher (${was} then ${now}, on ${pathOf(p)}) [back]`); if (!good) await fail(p, 'switcher-count'); await v.close();
  }
  /* A payment they went to make: it says what happens now wherever it waits, and only that payment. */
  const py = await visit('damian'); const q = py.page; await tap(q, '[data-section="next"] [data-action="pay"]'); const before = await has(q, '[data-paying]');
  await tap(q, named(q, /^Open Venmo$/, 'link')); const onSheet = await words(q, '[role="dialog"] [data-paying="true"]'); await tap(q, q.locator('[role="dialog"]').getByRole('button', { name: /^Close$/ }));
  const onHome = await words(q, '[data-section="next"] [data-paying="true"]'); await tap(q, '[data-tab="money"]'); const onMoney = await q.locator('main [data-paying="true"]').count();
  const loud = async () => q.locator('main .v-btn--primary').filter({ hasText: /^Pay \$/ }).count(); const big = [await loud()];
  await tap(q, '[data-tab="files"]'); const onFiles = await q.locator('[data-files-locked] [data-paying="true"]').count(); big.push(await loud()); await tap(q, '[data-files-locked] .v-btn');
  const above = await q.locator('[role="dialog"] [data-paying="true"] ~ *, [role="dialog"] .pa-paid ~ *').filter({ has: q.locator('[data-pay="venmo"]') }).count(); const card = await has(q, '[role="dialog"] [data-pay="card"].v-btn--primary');
  await tap(q, q.locator('[role="dialog"]').getByRole('button', { name: /^Close$/ })); await q.goto(`${server.base}/app/needs`, { waitUntil: 'load' }); await calm(q); const inList = await words(q, '[data-need="pay"] [data-paying="true"]');
  await q.goto(`${server.base}/app`, { waitUntil: 'load' }); await calm(q); const later = await words(q, '[data-section="next"] [data-paying="true"]');
  ok(!before && /^Already paid\?/.test(onSheet) && onHome === onSheet && onMoney === 1 && later === onSheet, `back from Venmo the sheet, Home and Money say what happens next, for that payment only, and so does the app opened again (${onSheet || 'nothing'}; ${onHome === onSheet ? 'the same on Home' : onHome || 'nothing on Home'}; ${onMoney} on Money; ${later === onSheet ? 'the same' : later || 'nothing'} opened again) [back]`); if (!onHome) await fail(q, 'paying');
  big.push(await (async () => { await q.goto(`${server.base}/app`, { waitUntil: 'load' }); await calm(q); return loud(); })());
  ok(onFiles === 1 && inList === onSheet && above > 0 && !card && big.every(n => n === 0), `and on Files and in Needs you too, over the ways to pay in the sheet, with no filled Pay left to press twice (${onFiles} on Files; ${inList === onSheet ? 'the same in the list' : inList || 'nothing in the list'}; ${above ? 'first' : 'not first'} in the sheet; filled Pay on Money, Files, Home: ${big.join(', ')}${card ? ', and the card button' : ''}) [back]`); await py.close();
}

/* ── The map, row by row ── */
if (doing('map')) {
  console.log('\n# map: what the old Home had, where it lives now (docs/PORTAL-NEXT-DECISIONS.md, H1 to H35)');
  const row = async (page, id, good, m) => { ok(good, `${id} ${m} [map]`); if (!good) await fail(page, id); };
  const needs = (page) => page.locator('[data-section="needs"] [data-need]').evaluateAll(l => l.map(e => e.getAttribute('data-need')));
  { /* The account with everything on. */
    const v = await visit('everything'); const p = v.page; const next = await words(p, '[data-section="next"]');
    await row(p, 'H4', await has(p, '[data-section="next"] .v-btn--primary') && /Next for you|Past due/.test(next), `one large thing first, with its own button (${next.slice(0, 60)})`);
    await row(p, 'H7', /^Pay \$/.test(await words(p, '[data-section="next"] [data-action="pay"]')), 'Pay $X is the button of the first thing');
    const more = await words(p, '[data-section="next"] [data-action="more"]'); await tap(p, '[data-section="next"] [data-action="more"]'); const kinds = await needs(p);
    await row(p, 'H5', kinds.length > 1 && more === `${kinds.length - 1} more things`, `the others are behind "${more}", every one a row (${kinds.join(', ')})`);
    await row(p, 'H1', kinds.at(-1) === 'review' || !kinds.includes('review'), `the review ask is never above the work (${kinds.at(-1)} is last)`);
    await row(p, 'H2', kinds.filter(k => k === 'ask').length === 2, `each ask is a row (${kinds.filter(k => k === 'ask').length})`);
    await row(p, 'H3', kinds.filter(k => k === 'form').length === 2, `each form is a row (${kinds.filter(k => k === 'form').length})`);
    await tap(p, '[data-need="ask"]'); await row(p, 'H2', /^\/ask\//.test(pathOf(p)) && await has(p, 'textarea'), `and opens with room to answer (${pathOf(p)})`);
    await v.close();
  }
  { /* Damian: the thing itself, one at a time. */
    const v = await visit('damian'); const p = v.page;
    await row(p, 'H27', /Project Revisions Step 3 of 6 · Website/.test(await words(p, '[data-card="project"]')), 'the project and its step are a small card on Home');
    await row(p, 'H13', /Our call Thu, 3:00 PM Dec 31/.test(await words(p, '[data-card="call"]')), 'a call within seven days is a small card on Home');
    await row(p, 'H33', (await words(p, '[data-section="feed"] .lt-t')).length > 8 && await p.locator('[data-section="feed"] .lt-t').count() === 1, `the newest line from me is on Home, and only that one ("${await words(p, '[data-section="feed"] .lt-t')}")`);
    await row(p, 'H20', /^Your tasks\s*1 on your own list$/.test(await words(p, '[data-portal="tasks-row"]')) && !v.asked.some(u => /view=tasks/.test(u)), `and their own list is a small row under the first thing while something on it is open, without a read of its own ("${await words(p, '[data-portal="tasks-row"]')}")`);
    await row(p, 'H29', /4/.test(await words(p, 'nav')) && /3 going out/.test(await words(p, '[data-card="posts"]')), 'the menu counts the posts that wait and the one to put up today, and the small card says what goes out');
    await tap(p, '[data-card="project"]'); await row(p, 'H28', pathOf(p) === '/project', `that card opens Project (${pathOf(p)})`); await p.goBack(); await calm(p);
    await tap(p, '[data-card="posts"]'); await row(p, 'H30', pathOf(p) === '/posts', `the posts card opens Posts (${pathOf(p)})`); await p.goBack(); await calm(p);
    await tap(p, named(p, /^Files$/).or(named(p, /^Files$/, 'link'))); await row(p, 'H11', pathOf(p) === '/files', `Files is in the menu (${pathOf(p)})`); await p.goBack(); await calm(p);
    await tap(p, named(p, /^Money$/).or(named(p, /^Money$/, 'link'))); await row(p, 'H25', pathOf(p) === '/money', `Money is in the menu (${pathOf(p)})`);
    const money = await words(p, 'main'); await row(p, 'H23', /\$[\d,]+ (paid )?of \$[\d,]+/.test(money), `Money says what is paid of the whole (${(/\$[\d,]+ (paid )?of \$[\d,]+/.exec(money) || ['not there'])[0]})`);
    await row(p, 'H26', await has(p, 'main [data-pay-open], main button:has-text("Pay"), main a:has-text("Pay")'), 'and has its own Pay'); await p.goBack(); await calm(p);
    await tap(p, '[data-action="see-all"]'); const lines = await p.locator('.pa-feed-i').count(); await row(p, 'H34', pathOf(p) === '/updates' && lines === 5 && /^What's new, from Rob\./.test(await words(p, '[data-page="updates"]')), `See all has the older ones (${lines}), under a line that says who they are from`); await p.goBack(); await calm(p);
    await tap(p, '[data-card="call"]'); const call = await words(p, 'main');
    await row(p, 'H15', /The Join button shows up 10 minutes before\./.test(call), 'Our call says when Join opens'); await row(p, 'H16', /Add to calendar/.test(call), 'Add to calendar is under the time');
    await tap(p, named(p, /Need another time\?/).or(named(p, /Need another time\?/, 'link'))); await row(p, 'H17', await has(p, '[role="dialog"]') && /time/i.test(await p.locator('[role="dialog"] textarea').inputValue().catch(() => '')), 'Need another time? opens a message that already says so');
    await v.close();
  }
  { const v = await visit('damian', '/needs'); const p = v.page;
    await row(p, 'H20', /Your tasks/.test(await words(p, '[data-portal="my-tasks"]')) && /1 left/.test(await words(p, '[data-portal="my-tasks"]')), 'their own list is on Needs you, with what is left');
    const box = p.locator('[data-portal="my-tasks"]').getByRole('checkbox', { name: 'Pick a photo for the About page' }); await box.click().catch(() => {}); await calm(p);
    await row(p, 'H21', await box.getAttribute('aria-checked').catch(() => '') === 'true' && lead(server.stores).checklists.some(c => c.items.some(t => t.id === 'm1' && t.done)), 'and a tick there reaches the record');
    await tap(p, '[data-need="approval"]'); await row(p, 'H6', /^\/approve\//.test(pathOf(p)) && await has(p, '[data-action="approve"], main button:has-text("Approve"), .pa-root button:has-text("Approve")'), `an approval opens on its own screen (${pathOf(p)})`);
    await tap(p, '[data-action="ask-change"]'); await row(p, 'H6', await words(p, '[role="dialog"] [data-round]') === 'This starts round 2 of 2. A round is one batch of changes, sent together. This is your last included round.', `asking for a change says which round it starts, what a round is and that it is the last one (${await words(p, '[role="dialog"] [data-round]')})`); await tap(p, p.locator('[role="dialog"]').getByRole('button', { name: /^Close$/ })); await p.goBack(); await calm(p);
    await tap(p, '[data-need="task"]'); await row(p, 'H9', await has(p, '[data-page="task"] [data-action="message-about"]'), 'a task with no link offers a message about it');
    const first = await words(p, '[data-send-files]'); await tap(p, '[data-page="task"] [data-action="message-about"]'); await tap(p, '[data-action="send-message"]');
    await row(p, 'H9', first === 'Photos or files? Tap Message Rob.' && await words(p, '[data-page="task"] [data-send-files]') === 'Sent. When it is all done, tap I did this.' && await has(p, '[data-page="task"] [data-action="did-this"].v-btn--primary') && !await has(p, '[data-page="task"] [data-action="message-about"].v-btn--primary'), `it says how a photo goes, and once they wrote, I did this is the filled one (${first})`); await v.close(); }
  { const v = await visit('damian', '/needs', { data: (s) => { const t = lead(s).checklists.find(c => c.id === 'photos').items[0]; t.link = 'https://drive.example.com/drop'; t.text = 'Send me the photos from the shoot https://drive.example.com/drop'; } }); const p = v.page;
    await tap(p, '[data-need="task"]'); await row(p, 'H8', await has(p, '[data-page="task"] [data-action="open-link"], [data-page="task"] [data-action="message-about"]'), `a task with a link opens it from its own screen (${(await words(p, '[data-page="task"] .stackb')).slice(0, 40)})`); await v.close(); }
  { const v = await visit('damian', '/', { data: without(...LEADS) }); const p = v.page;
    await row(p, 'H10', await has(p, '[data-caught="true"]') && /You're all caught up/.test(await words(p, '[data-section="next"]')), 'with nothing waiting Home says so');
    await row(p, 'H22', await tap(p, '[data-portal="tasks-row"]') && pathOf(p) === '/needs' && await has(p, '[data-portal="my-tasks"]'), `and still leads to their own list (${pathOf(p)})`); await v.close(); }
  { /* Money that is owed and is not the next thing keeps a card, and Money its button. */
    const v = await visit('damian', '/', { data: (s) => { const c = lead(s); const soon = new Date(Date.parse('2026-12-28T22:33:00.000Z')).toISOString(); void soon; Object.assign(c.meeting || {}, { date: '2026-12-28', time: '17:35' }); } }); const p = v.page;
    const kind = await p.locator('[data-section="next"]').first().getAttribute('data-kind').catch(() => '');
    await row(p, 'H14', kind === 'call' && await has(p, '[data-section="next"] [data-action="join"]'), `ten minutes before a call it leads Home, with Join (${kind}: ${(await words(p, '[data-section="next"]')).slice(0, 60)})`);
    await row(p, 'H24', /\$200 due/.test(await words(p, '[data-card="pay"]')), 'and the money owed is a small card meanwhile');
    await tap(p, '[data-card="pay"]'); await row(p, 'H31', pathOf(p) === '/money' && await has(p, 'main button:has-text("Pay"), main a:has-text("Pay")'), `which opens Money and its Pay (${pathOf(p)})`); await v.close(); }
  { const v = await visit('damian', '/you'); const p = v.page; const you = await words(p, '[data-page="you"]');
    await row(p, 'H18', /Our call/.test(you) && !/Book a call/.test(you), 'with a call booked, Our call is a row on You');
    await v.close(); }
  { /* The review ask goes out with the work, so its row is there for the account whose work is delivered. */
    const v = await visit('everything', '/you'); const p = v.page; await row(p, 'H12', await tap(p, named(p, /^Leave a review/)) && pathOf(p) === '/review' && await has(p, '.pa-root button, .pa-root textarea'), `Leave a review is a row on You and opens its own screen (${pathOf(p)})`); await v.close(); }
  { const v = await visit('damian', '/you', { data: (s) => { delete lead(s).meeting; } }); const p = v.page; await tap(p, named(p, /Book a call/)); const at = pathOf(p); await tap(p, '[data-action="book"]');
    await row(p, 'H19', at === '/call' && await has(p, '[data-times], [role="dialog"]'), `with no call booked it opens Our call, and Ask for a time my open times (${at})`); await v.close(); }
  { const v = await visit('damian', '/you', { data: (s) => { delete lead(s).meeting; lead(s).portal.callRequest = { start: '2026-12-30T19:00:00.000Z', at: NOW }; } }); const p = v.page; const you = await words(p, '[data-page="you"]');
    await row(p, 'H18', /asked for/i.test(you), `and says the time they asked for (${(/[^.]*asked for[^.]{0,40}/i.exec(you) || ['not said'])[0]})`); await v.close(); }
  { const v = await visit('damian', '/project'); const p = v.page; await tap(p, named(p, /^Request a change$/)); await row(p, 'H32', await has(p, '[role="dialog"]') && /change/i.test(await words(p, '[role="dialog"]')), 'Request a change is on Project, under their website'); await v.close(); }
  { const v = await visit('damian', '/', { data: (s) => { const c = lead(s); c.portal.approvals = []; for (const p of mine(s.projects)) { delete p.createdAt; p.deliveredAt = ''; p.revisions = { max: 2, used: 0, log: [] }; for (const i of p.invoices) i.paidAt = ''; } } }); const p = v.page;
    await row(p, 'H35', !await has(p, '[data-section="feed"]') && !/Nothing new/.test(await words(p, 'main')), 'with no news yet there is no empty card'); await v.close(); }
}

/* ── 320 wide, the largest text ── */
if (doing('tight')) {
  console.log('\n# tight: 320 px, text at 1.35');
  /* On the page: words cut by their own box or one around it, two pieces of text or two controls over each other, controls under 44. */
  const LOOK = () => {
    const root = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].filter(d => d.getBoundingClientRect().height > 2).pop() || document.body;
    const drawn = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility === 'visible' && s.display !== 'none' && r.width >= 2 && r.height >= 2 && !/rect\(0(px)?,? 0/.test(s.clip) && s.clipPath !== 'inset(50%)'; };
    const fixed = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(n).position)) return n; return null; };
    const say = (t) => `"${t.replace(/\s+/g, ' ').trim().slice(0, 34)}"`; const cut = new Set(); const over = new Set(); const small = new Set();
    /* What is really on screen of some boxes: every scroller and every clipped box around them takes its share. */
    const seen = (e, box) => { let v = box; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const b = n.getBoundingClientRect(); v = v.map(r => ({ left: Math.max(r.left, b.left), right: Math.min(r.right, b.right), top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) })).filter(r => r.right - r.left > 1 && r.bottom - r.top > 1); } return v; };
    const text = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode; const p = n.parentElement; if (!n.data.trim() || !p || /^(STYLE|SCRIPT|TITLE|OPTION)$/.test(p.tagName) || !drawn(p)) continue; const q = document.createRange(); q.selectNodeContents(n); const box = [...q.getClientRects()].filter(r => r.width > 1 && r.height > 1); if (!box.length) continue; text.push({ p, t: n.data, box: seen(p, box), top: fixed(p) });
      for (let e = p; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (/(hidden|clip)/.test(s.overflowX + s.overflowY)) { const b = e.getBoundingClientRect(); for (const r of box) if ((/(hidden|clip)/.test(s.overflowX) && (r.right > b.right + 1.5 || r.left < b.left - 1.5)) || (/(hidden|clip)/.test(s.overflowY) && (r.bottom > b.bottom + 3 || r.top < b.top - 3))) cut.add(say(n.data)); } if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) break; }
      if (getComputedStyle(p).textOverflow === 'ellipsis' && p.scrollWidth > p.clientWidth + 1) cut.add(say(n.data));
      for (const r of box) if ((r.right > innerWidth + 1 || r.left < -1) && getComputedStyle(p).textOverflow !== 'ellipsis') cut.add(`${say(n.data)} off the side`); }
    const hit = (a, b, by) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > by && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > by;
    for (let i = 0; i < text.length; i++) for (let j = i + 1; j < text.length; j++) { const a = text[i]; const b = text[j]; if (a.p === b.p || a.p.contains(b.p) || b.p.contains(a.p) || a.top !== b.top) continue; if (a.box.some(x => b.box.some(y => hit(x, y, 3)))) over.add(`${say(a.t)} and ${say(b.t)}`); }
    const cs = [...root.querySelectorAll('a[href],button,input:not([type="hidden"]),textarea,select,[role="checkbox"],[role="switch"],[role="radio"]')].filter(e => drawn(e) && !e.parentElement.closest('button,a[href]')); const nameOf = (e) => say(e.getAttribute('aria-label') || e.innerText || e.labels?.[0]?.innerText || e.placeholder || e.tagName);
    /* The part of a control that answers a tap, as scripts/layout-audit.mjs reads it: the kit's box around a native input. */
    const target = (e) => (e.matches('input[type="checkbox"]') ? e.closest('.v-check, .v-toggle, label') : e.matches('input,select,textarea') ? e.closest('.v-field-shell') : null) || e;
    for (const e of cs) { const r = target(e).getBoundingClientRect(); const a = getComputedStyle(e, '::after'); const h = Math.max(r.height, a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.height) || 0 : 0); const wd = Math.max(r.width, a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.width) || 0 : 0); if (h < 43.5 || (wd < 43.5 && !e.matches('input,textarea'))) small.add(`${nameOf(e)} ${Math.round(wd)} x ${Math.round(h)}`); }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const a = cs[i]; const b = cs[j]; if (a.contains(b) || b.contains(a) || fixed(a) !== fixed(b)) continue; const s = [a, b].map(e => seen(e.parentElement, [e.getBoundingClientRect()])[0]); if (s[0] && s[1] && hit(s[0], s[1], 6)) over.add(`${nameOf(a)} over ${nameOf(b)}`); }
    /* Words under or over a control that is not theirs. A card's stretched button is the whole card, so it is over its own words. */
    for (const t of text) for (const c of cs) { if (c.contains(t.p) || t.p.contains(c) || c.matches('.v-stretch') || t.top !== fixed(c)) continue; const b = seen(c.parentElement, [c.getBoundingClientRect()])[0]; const lab = c.closest('label'); if (b && !lab?.contains(t.p) && t.box.some(x => hit(x, b, 3))) over.add(`${say(t.t)} over ${nameOf(c)}`); }
    return { scale: getComputedStyle(document.documentElement).getPropertyValue('--v-text-scale').trim(), side: document.documentElement.scrollWidth - innerWidth, inside: root.scrollWidth - root.clientWidth, cut: [...cut], over: [...over], small: [...small], text: text.length };
  };
  /* A line that is a preview by design (the first words of a caption in a list of posts) is cut at the size a phone ships with too:
     `plain` opens the same screen at 390 with plain text, and what is cut there as well is not a line this size cut. */
  const check = async (page, name, plain) => {
    const r = await page.evaluate(LOOK); if (r.cut.length) { const by = await plain(); r.cut = r.cut.filter(t => !by.includes(t)); } const good = r.side <= 0 && r.inside <= 1 && !r.cut.length && !r.over.length && !r.small.length && r.text > 2 && r.scale === '1.35';
    ok(good, `${name}: nothing cut, touching or sideways${good ? '' : ` (${[r.scale !== '1.35' && `scale ${r.scale}`, r.side > 0 && `${r.side}px sideways`, r.inside > 1 && `${r.inside}px sideways inside`, r.cut.length && `cut ${r.cut.join(', ')}`, r.over.length && `touching ${r.over.join('; ')}`, r.small.length && `small ${r.small.join(', ')}`, r.text <= 2 && 'nothing drawn'].filter(Boolean).join(' | ').slice(0, 420)})`} [tight]`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `tight-${name.replace(/[^A-Za-z0-9]+/g, '-')}.png`), fullPage: !/sheet/.test(name) }).catch(() => {});
  };
  const at = async (name, who, rel, { data, then } = {}) => { const v = await visit(who, rel, { width: 320, height: 640, big: true, data }); if (then) for (const s of then) { const did = await tap(v.page, typeof s === 'string' ? s : named(v.page, s)); if (!did) { ok(false, `${name}: ${s} is there to tap [tight]`); await fail(v.page, name); } } await check(v.page, name, async () => { const o = await visit(who, rel, { data }); for (const s of then || []) await tap(o.page, typeof s === 'string' ? s : named(o.page, s)); const c = (await o.page.evaluate(LOOK)).cut; await o.close(); return c; }); if (v.errors.length) ok(false, `${name}: no page errors (${v.errors[0].slice(0, 100)}) [tight]`); await v.close(); };
  await at('Home', 'everything', '/');
  await at('Home, All businesses', 'sharon', '/');
  await at('Home, caught up', 'damian', '/', { data: without(...LEADS) });
  await at('Needs you', 'everything', '/needs');
  await at('Approve', 'damian', '/approve/card');
  await at('Approve, the question sheet', 'damian', '/approve/card', { then: [/^Approve$/] });
  await at('Ask for a change sheet', 'damian', '/approve/card', { then: [/^Ask for a change$/] });
  await at('A task', 'damian', '/needs', { then: ['[data-need="task"]'] });
  await at('Done', 'damian', '/needs', { then: ['[data-need="task"]', /^I did this$/] });
  await at('Our call', 'damian', '/call');
  await at('Open times', 'damian', '/call', { data: (s) => { delete lead(s).meeting; } });
  await at('Latest from me', 'damian', '/updates');
  await at('Pay sheet', 'damian', '/', { then: ['[data-section="next"] [data-action="pay"]'] });
  await at('Message sheet', 'damian', '/', { then: [/^Message Rob$/] });
  await at('Add a task sheet', 'damian', '/needs', { then: ['[data-action="task-add"]'] });
  await at('Nothing to approve', 'damian', '/approve/gone');
  for (const [name, rel] of [['Project', '/project'], ['Money', '/money'], ['Files', '/files'], ['You', '/you'], ['Alerts', '/alerts'], ['Posts', '/posts'], ['Review', '/posts/review'], ['Questions', `/forms/${damian.form}`]]) await at(name, 'damian', rel);
  await at('A page I built', 'sharon', `/b/${sharon.linked}`);
}

await browser.close(); await server.close();
done();
function done() { console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0); }
