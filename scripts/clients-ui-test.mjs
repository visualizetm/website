#!/usr/bin/env node
/* The Clients page and the quick look in a browser (desktop job, Part 4), at 390 and 1440 over the made up book in desk-fixtures.mjs:
 *   boxes     each box's number and note, what a tap leaves, a second tap clears it, a box with nobody in it says so
 *   sections  their order and what is in them, no name cut while its row has room, the search across all of them and its no results
 *   look      beside the list at 1440 with nothing covered, a drawer at 1100, a sheet at 390; Escape and Back close it, the focus goes
 *             back to the row, a reload with ?look= keeps it, Open the full page then Back
 *   writes    the two switches, the plans, Other amount, the bill day and I talked to them: one PATCH each with the exact body, and its
 *             Undo; the line about Stripe; Draft a text copies or opens Messages and sends nothing; a save that fails says so
 *   table     the same clients in the same order, and Cards or Table is remembered
 *   record    the client's page on a computer: the large logo, the same buttons, three columns with nothing said twice
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/clients-ui-test.mjs
 *   CLIENTS_ONLY=390 or 1440 for one width; AUDIT_VERBOSE=1 prints every check */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes } from './audit-fixtures.mjs';
import { deskRoutes, deskLeads } from './desk-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const widths = process.env.CLIENTS_ONLY ? process.env.CLIENTS_ONLY.split(',').map(Number) : [390, 1440];
let passes = 0; let fails = 0;
const ok = (c, m, got) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m, got === undefined ? '' : `: ${JSON.stringify(got)}`); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, a);

const NAMES = {
  monthly: ['Northline Tree Care', 'Copper Kettle Cafe', 'Bright Harbor Dental', 'Pine and Pearl Weddings'],
  working: ['Riverbend Auto Detailing', 'The Greater Brandywine Valley Landscaping and Snow Removal Company', 'Oak Street Barbers', 'Sunroom Yoga'],
  none: ['Quiet Pond Kennels', 'First Avenue Tailors', 'Lantern Bookshop', 'Millcreek Movers'],
};
const TODAY = '2026-12-31'; // the audit clock's day (audit-clock.mjs)

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function open(width, path = '/clients', { leads, projects, posts, theme = 'dark', loading = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, isMobile: width < 768, serviceWorkers: 'block', timezoneId: 'America/New_York', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(clockInit);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const sent = []; page.on('request', r => { if (r.method() !== 'GET') sent.push(`${r.method()} ${new URL(r.url()).pathname}`); });
  await page.addInitScript((t) => { try { localStorage.setItem('vz_theme', t); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } }, theme);
  await mockRoutes(page, { session: true });
  const db = await deskRoutes(page, { ...(leads ? { leads } : {}), ...(projects ? { projects } : {}), ...(posts ? { posts } : {}) });
  await page.goto(`${BASE}/admin${path}`); await page.waitForSelector('.cl-page .v-fbar-box, .rc-head', { timeout: 15000 });
  if (loading) { await page.waitForSelector('.cl-list .v-skel', { timeout: 8000 }); await page.waitForTimeout(600); return { ctx, page, db, errs, sent }; }
  await page.waitForFunction(() => !document.querySelector('.sh-content .v-skel, .sh-content [aria-busy="true"]'), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(250);
  /* The app's own repair of a deal's next action on load is not this page's: only what a tap here wrote is counted. */
  db.writes.length = 0; sent.length = 0;
  return { ctx, page, db, errs, sent };
}
const search = (page) => new URL(page.url()).search;
const look = (page) => new URLSearchParams(search(page)).get('look');
const settle = (page) => page.waitForTimeout(320);
const row = (page, name) => page.locator('.cl-page').getByRole('button', { name: `Open ${name}`, exact: true });
const shown = (page) => page.$$eval('.cl-list .v-stretch', (es) => es.map(e => e.textContent.replace(/^Open /, '')));
const secs = (page) => page.$$eval('.cl-list [data-sec]', (es) => es.map(e => [e.dataset.sec, e.querySelector('h2').textContent.trim(), [...e.querySelectorAll('.v-stretch')].map(b => b.textContent.replace(/^Open /, ''))]));
const boxText = (page, id) => page.$eval(`.v-fbar-box[data-box="${id}"]`, (e) => e.innerText.replace(/\s+/g, ' ').trim());
const lastWrite = (db) => db.writes[db.writes.length - 1];
/* One tap, one write: what `go` made, once the page has gone quiet. */
async function writes(db, page, go) { const n = db.writes.length; await go(); await page.waitForTimeout(380); return db.writes.slice(n); }
const undo = (page) => page.locator('.v-toast').getByRole('button', { name: 'Undo' }).last().click();
/* A name that is cut before it has used its two lines (desktop-test.mjs holds the wider rule, on every page). */
const cutNames = (page) => page.$$eval('.cl-list .cl-name, .cl-tablebox .cl-name, .cl-tile-name', (es) => es.filter(e => {
  const range = document.createRange(); range.selectNodeContents(e); const t = range.getBoundingClientRect(); const b = e.getBoundingClientRect();
  const cut = t.right > b.right + 1 || t.bottom > b.bottom + 2 || e.scrollWidth > e.clientWidth + 1;
  return cut && Math.round(b.height / parseFloat(getComputedStyle(e).lineHeight)) < 2;
}).map(e => e.textContent));

for (const W of widths) {
  const phone = W < 768; const at = (m) => `${W}: ${m}`;
  console.log(`\n── ${W}px ──`);

  /* ── The five boxes ── */
  let S = await open(W); let { page, db } = S;
  same(await page.$$eval('.v-fbar-box', es => es.map(e => e.dataset.box)), ['monthly', 'social', 'working', 'quiet', 'owes'], at('the five boxes, in order'));
  const BOX = {
    monthly: ['4', '$1,000 a month', '1 with no amount yet'], social: ['2', '4 posts waiting on them'], working: ['4', 'jobs open'], quiet: ['3', '2 over 3 months or never'], owes: ['$1,900', '3 clients', '1 late'],
  };
  for (const [id, parts] of Object.entries(BOX)) { const t = await boxText(page, id); ok(parts.every(p => t.includes(p)), at(`the ${id} box says ${parts.join(', ')}`), t); }
  const LEFT = {
    monthly: NAMES.monthly, social: ['Northline Tree Care', 'Copper Kettle Cafe'], working: NAMES.working, quiet: ['Pine and Pearl Weddings', 'Quiet Pond Kennels', 'First Avenue Tailors', 'Lantern Bookshop'],
  };
  for (const id of ['monthly', 'social', 'working', 'quiet', 'owes']) {
    const b = page.locator(`.v-fbar-box[data-box="${id}"]`);
    await b.click(); await settle(page);
    const names = await shown(page);
    if (LEFT[id]) { const want = id === 'quiet' ? LEFT.quiet.filter(x => names.includes(x)) : LEFT[id]; same([...names].sort(), [...want].sort(), at(`a tap on ${id} leaves only them`)); if (id === 'quiet') ok(names.length === 3, at('Gone quiet leaves as many as it counts'), names); }
    else ok(names.length === 3 && names.includes('Riverbend Auto Detailing') && names.includes(NAMES.working[1]), at('a tap on Owe me leaves the three who owe'), names);
    ok(await b.getAttribute('aria-pressed') === 'true', at(`${id} says it is on`));
    ok((await page.locator('.cl-count').innerText()) === `12 clients, ${names.length} match`, at(`${id}: the count says how many of the 12`), await page.locator('.cl-count').innerText());
    await b.click(); await settle(page);
    ok((await shown(page)).length === 12 && await b.getAttribute('aria-pressed') === 'false', at(`${id} again shows everyone`));
  }
  ok(!db.writes.length && !S.sent.length, at('a filter writes nothing'), S.sent);

  /* ── The sections and the names ── */
  const s = await secs(page);
  same(s.map(x => x[1]), ['Pay me every month 4', 'Working on now 4', 'No job right now 4'], at('three sections, in order, each with its count'));
  same(s.map(x => [...x[2]].sort()), [NAMES.monthly, NAMES.working, NAMES.none].map(x => [...x].sort()), at('each client is in one section'));
  same(s[2][2], NAMES.none, at('no job: the longest quiet first, never logged on top'));
  same(await cutNames(page), [], at('no client name is cut before its two lines'));
  const text = await page.locator('.cl-list').innerText();
  ok(/Set what they pay/.test(text) && /No next step set/.test(text) && /Quiet \d months/.test(text) && /Never logged/.test(text), at('the yellow lines and how quiet are in words'));
  ok(await page.locator('[data-sec="monthly"] .cl-mcard').count() === 4 && await page.locator('[data-sec="none"] .cl-row').count() === 4, at('monthly are wide cards, no job are rows'));
  if (phone) ok(await page.locator('[data-sec="working"] .cl-grid .cl-tile').count() === 4 && await page.locator('.cl-view').count() === 0, at('working is the logo grid, with no Cards or Table'));
  else {
    const per = await page.evaluate(() => ['monthly', 'working', 'none'].map(id => { const tops = [...document.querySelectorAll(`[data-sec="${id}"] .cl-card`)].map(e => Math.round(e.getBoundingClientRect().top)); return tops.filter(t => t === tops[0]).length; }));
    same(per, [2, 3, 1], at('two across, three across, full width'));
    ok(await page.locator('[data-sec="working"] .cl-wcard').first().locator('.v-sbar, [class*="stage"]').count() > 0 && /step \d of \d/.test(await page.locator('[data-sec="working"]').innerText()), at('a job says its step'));
    const px = await page.$eval('[data-sec="monthly"] .v-logo-tile', e => Math.round(e.getBoundingClientRect().width)); ok(px >= 150 && px <= 170, at('the monthly logo is large'), px);
  }
  const boxW = await page.$$eval('.v-fbar-box', es => { const t = es.map(e => Math.round(e.getBoundingClientRect().top)); return t.filter(x => x === t[0]).length; });
  ok(boxW === (phone ? 2 : 5), at(phone ? 'the boxes are two across' : 'the boxes are one row'), boxW);

  /* ── Search ── */
  const find = page.locator('.cl-search input');
  await page.locator('.v-fbar-box[data-box="monthly"]').click(); await settle(page);
  await find.fill('kennels'); await settle(page);
  same(await shown(page), ['Quiet Pond Kennels'], at('a search looks across every section, whatever box was on'));
  await find.fill('zzzz'); await settle(page);
  ok(await page.locator('.cl-page').getByText('zzzz').count() > 0 && await page.locator('.v-empty, .v-nores').count() > 0, at('no results names the search'));
  await page.locator('.cl-page').getByRole('button', { name: /clear/i }).last().click(); await settle(page);
  ok((await shown(page)).length === 12 && await find.inputValue() === '', at('Clear brings everyone back'));

  /* ── The quick look ── */
  const name = 'Riverbend Auto Detailing';
  await row(page, name).click(); await settle(page);
  ok(look(page) === 'D5' && new URL(page.url()).pathname === '/admin/clients', at('a tap opens the quick look, not the record'), page.url());
  const panel = page.locator('.v-quick, .v-quick-sheet').last();
  ok(await panel.isVisible() && (await panel.innerText()).includes(name), at('it names the client'));
  const order = await panel.evaluate(e => { const t = e.innerText; return ['Pays me every month', 'I run their social', 'Next step', 'Working on', 'Posts', 'Money', 'Open the full page'].map(x => t.indexOf(x)); });
  ok(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), at('the switches, then next step, job, posts, money and the full page'), order);
  ok(await panel.locator('a[href^="sms:"]').count() === 1 && await panel.locator('a[href^="tel:"]').count() === 1 && await panel.getByRole('button', { name: 'Email', exact: true }).count() === 1 && await panel.getByRole('button', { name: 'I talked to them' }).count() === 1, at('Text, Call, Email and I talked to them'));
  if (!phone) {
    const g = await page.evaluate(() => { const l = document.querySelector('.cl-page').getBoundingClientRect(); const q = document.querySelector('.v-quick').getBoundingClientRect(); return { list: Math.round(l.right), quick: Math.round(q.left), w: Math.round(q.width), side: document.documentElement.scrollWidth > innerWidth, sheet: document.querySelectorAll('.v-sheet').length }; });
    ok(g.quick >= g.list && Math.abs(g.w - 384) <= 2 && !g.side && !g.sheet, at('384px beside the list, nothing covered'), g);
    same(await cutNames(page), [], at('no name is cut with the quick look open'));
    ok(await row(page, name).evaluate(e => !!e.closest('[aria-current]')), at('the picked card is marked'));
    await row(page, 'Sunroom Yoga').click(); await settle(page); ok(look(page) === 'D8', at('another card swaps it'));
    await page.goBack(); await settle(page); ok(!look(page) && await page.locator('.v-quick').count() === 0 && (await shown(page)).length === 12, at('Back closes it, once, and lands on the list'), page.url());
    await row(page, name).focus(); await page.keyboard.press('Enter'); await settle(page); ok(look(page) === 'D5', at('Enter opens it'));
    await page.keyboard.press('Escape'); await settle(page);
    ok(!look(page) && await row(page, name).evaluate(e => e === document.activeElement), at('Escape closes it and the focus is on the row again'));
    await row(page, name).click(); await settle(page);
  } else {
    ok(await page.locator('.v-sheet').count() === 1, at('it is a sheet'));
    await page.goBack(); await settle(page); await page.waitForTimeout(300); ok(!look(page) && await page.locator('.v-sheet').count() === 0, at('Back closes the sheet and stays on the list'), page.url());
    await row(page, name).click(); await settle(page); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    ok(!look(page) && await page.locator('.v-sheet').count() === 0, at('Escape closes it too'));
    await row(page, name).click(); await settle(page);
  }
  await page.reload(); await page.waitForSelector('.cl-treat', { timeout: 15000 }); ok(look(page) === 'D5', at('a reload keeps it open'));
  await page.locator('.cl-lk-full').click(); await page.waitForSelector('.rc-head', { timeout: 8000 }); await settle(page);
  ok(new URL(page.url()).pathname === '/admin/clients/D5', at('Open the full page is the record'), page.url());
  await page.goBack(); await page.waitForSelector('.cl-treat', { timeout: 8000 }); ok(look(page) === 'D5', at('Back from the record finds the quick look still open'), page.url());
  ok(!S.errs.length, at('nothing threw'), S.errs); await S.ctx.close();

  /* ── What shows while the clients load is the shape of what comes ── */
  const lines = (sel) => page.$$eval(sel, es => es.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)].join(' '); }));
  const SHAPE = ['.v-fbar-box', '.cl-mcard', '.cl-lk-head', '.cl-reach-row > *', '.cl-treat + .cl-lk-part', '.v-quick-foot > *, .v-sheet-foot > *'];
  const shape = async () => { const out = []; for (const x of SHAPE) out.push((await lines(x)).slice(0, x === '.cl-mcard' ? 1 : 5)); return out; };
  S = await open(W, '/clients?look=D5'); ({ page } = S); await page.waitForSelector('.cl-treat'); await page.waitForTimeout(500); const came = await shape(); await S.ctx.close();
  S = await open(W, '/clients?look=D5&loading=1', { loading: true }); ({ page } = S); const waited = await shape();
  const near = (a, b) => a.length > 0 && a.length === b.length && a.every((x, i) => x.split(' ').every((v, k) => Math.abs(Number(v) - Number(b[i].split(' ')[k])) <= 4));
  SHAPE.forEach((x, i) => ok(near(waited[i], came[i]), at(`the skeleton holds the place of ${x.split(',')[0]}`), [waited[i], came[i]]));
  ok(await page.locator('.cl-page [aria-busy="true"]').count() === 1, at('and the list says it is busy')); await S.ctx.close();

  /* ── The switches, each one write with its Undo ── */
  S = await open(W, '/clients?look=D5'); ({ page, db } = S); await page.waitForSelector('.cl-treat');
  const sw = (id) => page.locator(`[data-treat="${id}"]`).first();
  let w = await writes(db, page, () => sw('social').click());
  same(w.map(x => [x.method, x.url, x.body]), [['PATCH', '/api/admin/call-leads', { id: 'D5', set: { runsSocial: true } }]], at('I run their social is one write'));
  ok(/You run Riverbend Auto Detailing's social/.test(await page.locator('.v-toast').last().innerText()), at('and says so'));
  if (!phone) { const t = await page.locator('.v-toast').last().boundingBox(); const q = await page.locator('.v-quick').boundingBox(); ok(t.x + t.width <= q.x, at('the message stands beside the quick look, never over its switches'), [t, q]); }
  w = await writes(db, page, () => undo(page));
  same(w.map(x => x.body), [{ id: 'D5', set: { runsSocial: false } }], at('Undo turns it back'));
  w = await writes(db, page, () => sw('monthly').click());
  ok(w.length === 1 && w[0].body.id === 'D5' && w[0].body.set.retainer.status === 'active' && w[0].body.set.retainer.amount === 0 && w[0].body.set.retainer.nextBillAt === '' && w[0].body.set.retainer.startedAt === TODAY, at('Pays me every month is one write, with no amount and nothing to bill'), w);
  ok(await page.locator('.cl-treat').getByText('Set what they pay').count() === 1, at('Set what they pay shows'));
  w = await writes(db, page, () => undo(page));
  same(w.map(x => x.body), [{ id: 'D5', set: { retainer: null } }], at('Undo takes the plan away again'));
  await writes(db, page, () => sw('monthly').click());
  const chip = (label) => page.locator('.cl-treat').getByRole('button', { name: label }).or(page.locator('.cl-treat').getByRole('radio', { name: label })).first();
  const plans = await page.locator('.cl-plan').innerText();
  ok(/\$100/.test(plans) && /\$300/.test(plans) && /\$600/.test(plans) && /Other amount/.test(plans), at('the three plans and Other amount'), plans);
  w = await writes(db, page, () => chip(/\$300/).click());
  ok(w.length === 1 && w[0].body.set.retainer.amount === 300 && w[0].body.set.retainer.planId === 'site-social' && w[0].body.set.retainer.nextBillAt >= TODAY, at('a plan is one write with its amount and the next bill day'), w);
  ok(await page.locator('.cl-treat').getByText('Set what they pay').count() === 0, at('Set what they pay is gone'));
  w = await writes(db, page, () => undo(page)); ok(w.length === 1 && w[0].body.set.retainer.amount === 0, at('Undo puts the plan back as it was'), w);
  await chip('Other amount').click(); await settle(page);
  ok(!db.writes.slice(-1)[0].body.set.retainer.amount, at('Other amount alone writes nothing'));
  w = await writes(db, page, async () => { await page.locator('input[data-treat="amount"], [data-treat="amount"] input').first().fill('250'); await page.keyboard.press('Enter'); });
  ok(w.length === 1 && w[0].body.set.retainer.amount === 250 && w[0].body.set.retainer.planId === 'other', at('an amount typed is one write'), w);
  w = await writes(db, page, () => page.locator('select[data-treat="billday"], [data-treat="billday"] select').first().selectOption('10'));
  ok(w.length === 1 && w[0].body.set.retainer.billDay === 10 && w[0].body.set.retainer.nextBillAt === '2027-01-10' && w[0].body.set.retainer.amount === 250, at('the bill day is one write and moves the next bill'), w);
  w = await writes(db, page, () => undo(page)); ok(w.length === 1 && w[0].body.set.retainer.billDay !== 10, at('Undo puts the bill day back'), w);
  const before = lastWrite(db).body.set.retainer;
  w = await writes(db, page, () => sw('monthly').click());
  ok(w.length === 1 && w[0].body.set.retainer.status === 'cancelled' && w[0].body.set.retainer.nextBillAt === '' && w[0].body.set.retainer.amount === 250, at('off is one write, cancelled with nothing left to bill'), w);
  ok(!/Stripe/.test(await page.locator('.v-toast').last().innerText()), at('no word of Stripe when there is no subscription'));
  w = await writes(db, page, () => undo(page)); same(w[0]?.body.set.retainer, before, at('Undo turns monthly on as it was'));

  /* ── I talked to them ── */
  const btn = (n) => page.locator('.v-quick, .v-quick-sheet').last().getByRole('button', { name: n, exact: true });
  w = await writes(db, page, () => btn('I talked to them').click());
  ok(w.length === 1 && w[0].body.id === 'D5' && w[0].body.set.contactLog?.length === 1 && w[0].body.set.contactLog[0].note === 'I talked to them' && w[0].body.set.contactLog[0].at.startsWith(TODAY), at('I talked to them is one entry and one write'), w);
  ok(/Dec 31/.test(await page.locator('.v-quick, .v-quick-sheet').last().innerText()) || /today/i.test(await page.locator('.v-quick, .v-quick-sheet').last().innerText()), at('last talked is today'));
  w = await writes(db, page, () => undo(page)); same(w[0]?.body.set.contactLog, [], at('Undo takes the entry off'));
  ok(S.sent.every(x => x === 'PATCH /api/admin/call-leads'), at('nothing went anywhere else'), S.sent);
  ok(!S.errs.length, at('nothing threw in the switches'), S.errs); await S.ctx.close();

  /* ── Stripe, a save that fails, and a box with nobody in it ── */
  const stripe = deskLeads().map(l => (l._id === 'D2' ? { ...l, retainer: { ...l.retainer, stripeSubscriptionId: 'sub_sample' } } : { ...l, runsSocial: false }));
  S = await open(W, '/clients?look=D2', { leads: stripe }); ({ page, db } = S); await page.waitForSelector('.cl-treat');
  await writes(db, page, () => sw('monthly').click());
  ok(/Cancel it in Stripe too/.test(await page.locator('.v-toast').last().innerText()) && await page.locator('.cl-treat').getByText('Cancel it in Stripe too').count() === 1, at('off with a Stripe subscription says to cancel it there too'));
  await page.route('**/api/admin/call-leads**', (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"no"}' }) : r.fallback()));
  await sw('social').click(); await page.waitForFunction(() => /did not save/.test(document.body.innerText), null, { timeout: 9000 }).catch(() => {});
  ok(/That did not save/.test(await page.locator('body').innerText()), at('a save that fails says so'));
  await S.ctx.close();
  S = await open(W, '/clients', { leads: deskLeads().map(l => ({ ...l, runsSocial: false })) }); ({ page, db } = S);
  await page.locator('.v-fbar-box[data-box="social"]').click(); await settle(page);
  ok(await page.getByText("You run nobody's social yet.").count() === 1, at('a box with nobody in it says so'));
  await page.getByRole('button', { name: 'Show every client' }).click(); await settle(page); ok((await shown(page)).length === 12, at('and gives everyone back'));

  /* ── A double click on a quiet row is one entry, on that client alone ── */
  if (!phone) {
    const D = await open(W, '/clients'); const n0 = D.db.writes.length;
    await D.page.locator('[data-row-id="D11"]').getByRole('button', { name: 'I talked to them' }).dblclick(); await settle(D.page); await D.page.waitForTimeout(400);
    const two = D.db.writes.slice(n0);
    ok(two.length === 1 && two[0].body.id === 'D11' && two[0].body.set.contactLog?.filter(x => x.note === 'I talked to them').length === 1, at('I talked to them pressed twice in a hurry logs one client once'), two); await D.ctx.close();
  }

  /* ── Draft a text ── */
  if (phone) await row(page, 'First Avenue Tailors').click(); else await page.locator('[data-row-id="D11"]').getByRole('button', { name: 'Draft a text' }).click();
  await settle(page); if (phone) { await btn('Draft a text').click(); await settle(page); }
  S.sent.length = 0;
  const area = page.locator('.cl-draft textarea'); const words = await area.inputValue();
  ok(/^Hey Dana, it's Rob\./.test(words) && /our last project/.test(words) && !/Logo/.test(words), at('the words use their name and never the job by its CRM name'), words);
  await area.fill(`${words} Thanks!`);
  const href = await page.locator('.cl-draft a[href^="sms:"]').getAttribute('href');
  ok(/^sms:/.test(href) && decodeURIComponent(href).includes(`${words} Thanks!`), at('Open in Messages carries the words'), href);
  await page.locator('.cl-draft').getByRole('button', { name: 'Copy', exact: true }).click(); await settle(page);
  ok(await page.evaluate(() => navigator.clipboard.readText()).catch(() => '') === `${words} Thanks!`, at('Copy copies them'));
  ok(!S.sent.length && !db.writes.length, at('nothing was sent or saved'), S.sent);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); ok(await page.locator('.cl-draft').count() === 0, at('Escape closes the words'));
  if (phone) ok(look(page) === 'D11', at('and leaves the quick look under it'));
  ok(!S.errs.length, at('nothing threw in Draft a text'), S.errs); await S.ctx.close();

  if (phone) {
    /* ── Long press ── */
    S = await open(W); ({ page, db } = S);
    await row(page, name).scrollIntoViewIfNeeded(); const c = await page.locator('[data-row-id="D5"]').boundingBox(); const cdp = await S.ctx.newCDPSession(page);
    const p = { x: c.x + c.width / 2, y: c.y + c.height / 3 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await page.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(page);
    ok(await page.getByRole('menuitem', { name: 'Open the full page' }).count() === 1 && await page.getByRole('menuitem', { name: 'I talked to them' }).count() === 1 && !look(page), at('a long press still opens the menu'));
    await S.ctx.close();
    /* The record on a phone keeps its own layout. */
    S = await open(W, '/clients/D5'); ({ page } = S); ok(await page.locator('.rc-cols').count() === 0 && await page.locator('.rc-ws').count() === 1, at('the record is as it was on a phone')); await S.ctx.close();
    continue;
  }

  /* ── The drawer, 1024 to 1279 ── */
  S = await open(1100); ({ page } = S);
  await row(page, name).click(); await page.waitForTimeout(500);
  ok(await page.locator('.v-quick-sheet').count() === 1 && await page.locator('.v-split .v-quick').count() === 0, '1100: the quick look is a drawer');
  await page.getByRole('button', { name: 'Close the quick look' }).click(); await page.waitForTimeout(500);
  ok(!look(page) && await page.locator('.v-quick-sheet').count() === 0, '1100: its X closes it'); await S.ctx.close();

  /* ── Table ── */
  S = await open(W); ({ page } = S);
  const cardsOrder = await shown(page);
  await page.locator('.cl-view').getByText('Table', { exact: true }).click(); await settle(page);
  same(await page.$$eval('.cl-tablebox th', es => es.map(e => e.textContent.trim()).filter(Boolean).slice(0, 6)), ['Client', 'Pays monthly', 'Working on', 'Next step', 'Last talked', 'Owes'], at('the table has its six columns'));
  same(await page.$$eval('.cl-tablebox .cl-cell-biz .cl-name', es => es.map(e => e.textContent)), cardsOrder, at('the same clients in the same order'));
  same(await cutNames(page), [], at('no name is cut in the table'));
  await page.locator('.cl-tablebox tbody tr', { hasText: 'Oak Street Barbers' }).click({ position: { x: 90, y: 20 } }); await settle(page);
  ok(look(page) === 'D7' && await page.locator('.v-quick').count() === 1, at('a row opens the quick look'));
  same(await cutNames(page), [], at('nor with the quick look open'));
  for (const wide of [W, 1280]) {
    await page.setViewportSize({ width: wide, height: 900 }); await page.waitForTimeout(400);
    const room = await page.evaluate(() => { const b = document.querySelector('.cl-tablebox'); return { table: Math.round(b.querySelector('table').getBoundingClientRect().width), box: b.clientWidth }; });
    ok(room.table > 0 && room.table <= room.box + 1, `${wide}: the table fits beside the quick look, no column off its edge`, room);
  }
  await page.setViewportSize({ width: W, height: 900 }); await page.waitForTimeout(300);
  await page.reload(); await page.waitForSelector('.cl-tablebox .cl-name', { timeout: 15000 }); ok(true, at('Table is remembered'));
  await S.ctx.close();

  /* ── The record on a computer ── */
  S = await open(W, '/clients/D5'); ({ page, db } = S); await page.waitForSelector('.rc-cols');
  const cols = await page.$$eval('.rc-col', es => es.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right)]; }));
  ok(cols.length === 3 && cols[0][1] === cols[1][1] && cols[1][1] === cols[2][1] && cols[1][0] >= cols[0][2] && cols[2][0] >= cols[1][2], at('the record is three columns side by side'), cols);
  const inCol = (n, sel) => page.locator(`.rc-col >> nth=${n}`).locator(sel).count();
  ok(await inCol(0, '.cl-treat') === 1 && await inCol(1, '[data-col="job"]') === 1 && await inCol(1, '.rc-planner, [data-ws="planner"], .cl-posts, .rc-ws-card') > 0 && await inCol(2, '[data-col="talked"]') === 1 && await inCol(2, '[data-col="money"]') === 1, at('how I treat them left, step, job and posts in the middle, last talked and money right'));
  const logo = await page.$eval('.rc-head .v-logo-tile', e => Math.round(e.getBoundingClientRect().width)); ok(logo === 96, at('the logo is large'), logo);
  ok(await page.locator('.rc-reachbar a[href^="sms:"]').count() === 1 && await page.locator('.rc-reachbar').getByRole('button', { name: 'Email', exact: true }).count() === 1 && await page.locator('.rc-reachbar').getByRole('button', { name: 'I talked to them' }).count() === 1, at('the same buttons as the quick look'));
  ok(await page.locator('.rc-head-actions .v-btn, .rc-head-actions .v-iconbtn, .rc-head-actions button').count() <= 3 && await page.locator('.rc-head .v-pill').count() <= 2, at('at most three controls and two pills in the header'));
  const tabs = (await page.locator('[role="tablist"]').last().innerText()).split(/\n+/).map(x => x.trim());
  ok(['Project', 'Forms', 'Money', 'Files', 'Notes', 'History', 'Tasks'].every(t => tabs.includes(t)), at('every section is still a tab'), tabs);
  w = await writes(db, page, () => page.locator('.rc-cols [data-treat="social"]').first().click());
  same(w.map(x => x.body), [{ id: 'D5', set: { runsSocial: true } }], at('the switch on the record is the same write'));
  await page.setViewportSize({ width: 1100, height: 900 }); await settle(page);
  const two = await page.$$eval('.rc-col', es => es.map(e => Math.round(e.getBoundingClientRect().top)));
  ok(two[0] === two[1] && two[2] > two[1], '1100: the record is two columns, the third under them', two);
  ok(!S.errs.length, at('nothing threw on the record'), S.errs); await S.ctx.close();
}
await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
