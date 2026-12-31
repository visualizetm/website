#!/usr/bin/env node
/* The work and money pages on a computer (desktop job, Part 5), in a browser at 1440 with a look at 1100 and 390, over the made up book
 * in desk-fixtures.mjs (deals, triage, overview, money, projects) and the base fixtures (docs, drafts, orders, reviews):
 *   deals     an empty column is a slim strip with its name and 0, the full ones share the room, a name is whole, a card says place, package,
 *             next step and how long it has sat, red past 30 days in words; the one action is the write it was
 *   triage    the list with whole names, the lead beside it, Keep, Later and Decline as buttons and as K, L and D making the same one
 *             write, and the next lead opening; Back and Escape
 *   overview  the Triage card's name on a line of its own
 *   money     Invoices and Quotes: each total filters and clears, the amounts end on one edge, one action a row; Mark paid's two bodies
 *   projects  the stage columns, what is owed, the Table view, the retainers as a table
 *   panes     Docs, Drafts, Print orders, Reviews: the first one is beside the list by itself (no history entry, the focus where it was),
 *             another one is picked, Back and Escape go back, and under 1024 there is no pane
 *   npx vite preview --port 4330 &  AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/desk-work-test.mjs
 *   WORK_ONLY=deals,money   some parts only; AUDIT_VERBOSE=1 prints every line */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes } from './audit-fixtures.mjs';
import { deskRoutes, deskLeads } from './desk-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const only = (process.env.WORK_ONLY || '').split(',').filter(Boolean);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
/* The second deal waits on its intro, so the board has two full columns to share the room. */
const book = () => deskLeads().map(l => ({ ...l, ...(l._id === 'D21' ? { deal: { ...l.deal, checkpoints: { ...l.deal.checkpoints, introSent: null, callDone: null } } } : {}) }));
const rel = (page) => page.url().replace(BASE, '').replace(/^\/admin/, '') || '/';

async function open(w, path, { desk = true, wait } = {}) {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.addInitScript(clockInit); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page, { session: true });
  const db = desk ? await deskRoutes(page, { leads: book() }) : { writes: [] };
  if (!desk) await page.route('**/api/admin/**', (r) => { const q = r.request(); if (q.method() !== 'GET') { let body = {}; try { body = JSON.parse(q.postData() || '{}'); } catch { /* none */ } db.writes.push({ url: new URL(q.url()).pathname, method: q.method(), body }); } return r.fallback(); });
  await page.goto(`${BASE}/admin${path}`);
  await page.waitForSelector(wait || '.sh-content', { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector('.sh-content .v-skel, .sh-content [aria-busy="true"]'), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  db.writes.length = 0; // the app may repair a next step or a deal that drifted as it loads; what he does starts here
  const done = async (what) => { ok(!errs.length, `${w} ${what}: nothing threw${errs.length ? ` (${errs[0]})` : ''}`); await ctx.close(); };
  return { page, db, done };
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
/* The text of an element is whole: nothing it says runs over what draws it. */
const whole = (loc) => loc.evaluateAll(els => els.every(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 2 && getComputedStyle(e).textOverflow !== 'ellipsis'));
const leadWrites = (db) => db.writes.filter(x => /call-leads/.test(x.url));

const words = (t) => t.replace(/\s+/g, ' ').trim();

const PARTS = {
  async deals() {
    const { page, db, done } = await open(1440, '/deals', { wait: '.wb-card' });
    const cols = await page.locator('.dl-col').evaluateAll(els => els.map(e => ({ empty: e.classList.contains('is-empty'), w: Math.round(e.getBoundingClientRect().width), text: e.innerText.replace(/\s+/g, ' ').trim(), label: e.getAttribute('aria-label') })));
    const full = cols.filter(c => !c.empty); const strips = cols.filter(c => c.empty);
    ok(cols.length === 7 && full.length === 2, `seven columns in their order, two with cards (${full.length})`);
    ok(strips.every(c => c.w <= 48 && /^0 \S/.test(c.text) && /no deals/.test(c.label)), `an empty column is a slim strip with 0 and its name (${strips.map(c => c.w).join(', ')})`);
    ok(full.every(c => Math.abs(c.w - full[0].w) <= 1 && c.w > 300), `the full columns share the room (${full.map(c => c.w).join(', ')})`);
    const board = await page.locator('.dl-board').evaluate(e => ({ over: e.scrollWidth > e.clientWidth + 1 }));
    ok(!board.over && !(await sideways(page)), 'the whole board is on the screen');
    ok(await whole(page.locator('.wb-name')), 'a long name is whole on its card');
    const sat = await page.locator('.wb-card[data-row-id="D20"]').innerText(); const fresh = await page.locator('.wb-card[data-row-id="D21"]').innerText();
    ok(/Wilmington DE/.test(sat) && /Launch Plan/i.test(sat) && /Here \d+ days/.test(sat), `a card says the place, the package and how long it has sat (${sat.replace(/\n/g, ' | ')})`);
    ok(Number((/Here (\d+) days/.exec(sat) || [])[1]) > 30 && await page.locator('.wb-card[data-row-id="D20"] .wb-sat.is-late').count() === 1, 'past 30 days it is red, with the days in words');
    ok(/(Here \d+ days?|Moved today)/.test(fresh) && await page.locator('.wb-card[data-row-id="D21"] .wb-sat.is-late').count() === 0, 'and a fresh one is not');
    ok(await page.locator('.wb-card').evaluateAll(els => els.every(e => e.querySelectorAll('.v-stretch').length === 1 && e.querySelectorAll('.wb-act button').length <= 1)), 'one button opens a card and it has at most one action');
    { const act = page.locator('.wb-card[data-row-id="D21"] .wb-act button').first(); await act.click(); await page.waitForTimeout(400); const w = leadWrites(db); ok(w.length === 1 && w.every(x => x.body.id === 'D21' && x.body.set?.deal), `its action writes that deal once and nothing else (${w.length})`); }
    await page.keyboard.press('Escape'); await done('deals');
    const small = await open(1100, '/deals', { wait: '.wb-card' });
    ok(await whole(small.page.locator('.wb-name')) && !(await sideways(small.page)), '1100: whole names, no sideways scroll'); await small.done('deals');
    const phone = await open(390, '/deals'); ok(await phone.page.locator('.dl-board').count() === 0 && !(await sideways(phone.page)), '390: a phone has its own list, no board'); await phone.done('deals');
  },
  async triage() {
    const { page, db, done } = await open(1440, '/calls?section=triage', { wait: '.tr-list .wp-row' });
    const rows = page.locator('.tr-list .wp-row'); const pane = page.locator('.v-quick--pane');
    ok(await rows.count() === 3 && await whole(rows.locator('.wp-name')), 'the pile on the left with whole names');
    const first = await rows.first().locator('.wp-name').innerText();
    ok(await pane.locator('.wp-title').innerText() === first && !/look=/.test(rel(page)), `the first lead is beside it by itself (${first})`);
    ok(await page.evaluate(() => !document.activeElement?.closest('.v-quick')), 'and the focus did not move');
    ok((await pane.locator('.tr-answers button').allInnerTexts()).map(words).join() === 'KeepK,LaterL,DeclineD', 'Keep, Later and Decline under it, each with its key');
    /* The keys are for the pile, never for what he types. */
    const field = page.locator('.sh-top-center input[aria-label="Search"]'); await field.click(); await page.keyboard.type('kld'); await page.waitForTimeout(400);
    ok(await field.inputValue() === 'kld' && await page.locator('.v-sheet, .v-modal').count() === 0 && leadWrites(db).length === 0 && await rows.count() === 3, 'K, L and D typed in a field are letters: no sheet, no write');
    await field.fill(''); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.evaluate(() => document.activeElement?.blur());
    /* A key and its button make the same one write. */
    const shape = (x) => ({ ids: x.body.id, keys: Object.keys(x.body.set || {}).sort().join() });
    await rows.nth(1).locator('.v-stretch').click(); await page.waitForTimeout(250);
    ok(/look=D31/.test(rel(page)) && await rows.nth(1).evaluate(e => e.classList.contains('is-picked')), 'a click picks another, in the address');
    await pane.getByRole('button', { name: 'Open the full page' }).click(); await page.waitForTimeout(600);
    const full = await page.locator('.rc-head').count(); await page.locator('.sh-top-back').click(); await page.waitForTimeout(600);
    ok(full === 1 && await page.locator('.rc-head').count() === 0 && /look=D31/.test(rel(page)) && await rows.nth(1).evaluate(e => e.classList.contains('is-picked')), 'Open the full page is the record, and Back returns to that lead beside the pile');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok(!/look=/.test(rel(page)) && await pane.locator('.wp-title').innerText() === first, 'Escape goes back to the first');
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
    ok(await pane.locator('.wp-title').innerText() === 'Pike Creek Upholstery' && !/look=/.test(rel(page)), 'Down moves through the pile');
    await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
    await pane.locator('.tr-later').click(); await page.waitForTimeout(500);
    const byButton = leadWrites(db); const left = await pane.locator('.wp-title').innerText();
    ok(byButton.length === 1 && byButton[0].body.id === 'D30', `Later writes once, on that lead (${byButton.length})`);
    ok(left === 'Pike Creek Upholstery' && await rows.count() === 2, `and the next one opens (${left})`);
    await page.keyboard.press('l'); await page.waitForTimeout(500);
    const byKey = leadWrites(db).slice(1);
    ok(byKey.length === 1 && byKey[0].body.id === 'D31' && shape(byKey[0]).keys === shape(byButton[0]).keys, `L makes the same write (${shape(byKey[0] || { body: {} }).keys})`);
    /* Keep asks its two questions in the sheet it had; Decline asks why in the one it had. */
    await page.keyboard.press('k'); await page.waitForTimeout(400);
    const keep = await page.locator('.v-sheet').count(); await page.keyboard.press('Escape'); await page.waitForTimeout(350);
    await pane.locator('.tr-keep').click(); await page.waitForTimeout(400);
    ok(keep === 1 && await page.locator('.v-sheet').count() === 1, 'K and Keep open the same sheet'); await page.keyboard.press('Escape'); await page.waitForTimeout(350);
    await page.keyboard.press('d'); await page.waitForTimeout(400);
    const decline = await page.locator('.v-sheet, .v-modal').count(); await page.keyboard.press('Escape'); await page.waitForTimeout(350);
    await pane.locator('.tr-decline').click(); await page.waitForTimeout(400);
    ok(decline === 1 && await page.locator('.v-sheet, .v-modal').count() === 1 && leadWrites(db).length === 2, 'D and Decline open the same sheet, and nothing is written before it is answered');
    await page.keyboard.press('Escape'); await done('triage');
    const small = await open(1100, '/calls?section=triage', { wait: '.tr-list .wp-row' });
    ok(await whole(small.page.locator('.tr-list .wp-name')) && await small.page.locator('.v-quick--pane').isVisible() && !(await sideways(small.page)), '1100: the list, the lead and no sideways scroll'); await small.done('triage');
    const phone = await open(390, '/calls?section=triage'); ok(await phone.page.locator('.v-quick--pane').count() === 0 && !(await sideways(phone.page)), '390: a phone keeps its cards'); await phone.done('triage');
  },
  async overview() {
    for (const w of [1440, 1100, 390]) {
      const { page, done } = await open(w, '/pipeline', { wait: '.pd-triage-row' });
      const m = await page.locator('.pd-triage-row').evaluateAll(els => els.map(e => { const n = e.querySelector('.pd-triage-name').getBoundingClientRect(); return { alone: [...e.querySelectorAll('button:not(.v-stretch)')].every(b => b.getBoundingClientRect().top >= n.bottom - 1), wide: n.width >= e.clientWidth - 2 }; }));
      ok(m.length > 0 && m.every(x => x.alone && x.wide) && await whole(page.locator('.pd-triage-name')), `${w} the name in the Triage card has a line of its own, whole`);
      await done('overview');
    }
  },
  async money() {
    const { page, db, done } = await open(1440, '/invoices', { wait: '.iv-tr' });
    const boxes = page.locator('.v-fbar-box'); const on = () => page.locator('.v-fbar-box[aria-pressed="true"]').getAttribute('data-box').catch(() => null);
    ok(await boxes.count() === 3 && await page.locator('.iv-page [data-seg]').count() === 0, 'three totals and no second row of the same');
    const sum = async () => (await page.locator('.iv-tr .wt-amt').allInnerTexts()).reduce((n, x) => n + Number(x.replace(/[^\d.]/g, '')), 0);
    for (const id of ['past-due', 'paid30', 'unpaid']) {
      if (await on() !== id) await page.locator(`[data-box="${id}"]`).click(); await page.waitForTimeout(250);
      const said = Number((/\$([\d,.]+)/.exec(await page.locator(`[data-box="${id}"]`).innerText()) || [])[1]?.replace(/,/g, ''));
      ok(await on() === id && said > 0 && Math.abs(await sum() - said) < 0.01, `${id}: the rows add up to its total (${said})`);
    }
    const n = await page.locator('.iv-tr').count(); await page.locator('[data-box="unpaid"]').click(); await page.waitForTimeout(250);
    ok(await page.locator('.v-fbar-box[aria-pressed="true"]').count() === 0 && await page.locator('.iv-tr').count() > n, 'pressing the one that is on shows every bill');
    await page.locator('[data-box="unpaid"]').click(); await page.waitForTimeout(250);
    const edges = async (sel) => page.locator(sel).evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().right)));
    const right = await edges('.iv-tr .wt-amt'); ok(new Set(right).size === 1, `the amounts end on one edge (${[...new Set(right)].join()})`);
    ok(await page.locator('.iv-tr').evaluateAll(els => els.every(e => e.querySelectorAll('.iv-pay, .iv-open').length === 1)), 'one action a row');
    ok(await page.locator('.iv-tr .v-logo-tile, .iv-tr .wt-who > :first-child').count() >= n && await whole(page.locator('.iv-tr .wt-name')), 'the logo and the whole name on every row');
    /* Mark paid: the two writes the webhook makes, as money-ui-test holds them. */
    const before = db.writes.length; const row = page.locator('.iv-tr.is-project').first(); const amount = Number((await row.locator('.wt-amt').innerText()).replace(/[^\d.]/g, ''));
    await row.locator('.iv-pay').click(); await page.waitForTimeout(700);
    const w = db.writes.slice(before); const pw = w.find(x => /projects/.test(x.url)); const lw = w.find(x => /call-leads/.test(x.url));
    const line = (pw?.body.set?.invoices || []).find(i => i.status === 'paid' && i.ledgerId && i.id !== 'i1'); const entry = (lw?.body.set?.purchases || []).find(p => p.id === line?.ledgerId);
    ok(w.length === 2 && !!line?.paidAt && entry?.amount === amount && Object.keys(entry).every(k => ['id', 'label', 'amount', 'at', 'notes', 'source', 'projectId'].includes(k)), `Mark paid writes the line and one ledger entry (${w.map(x => x.url).join(', ')})`);
    ok(!w.some(x => /email/.test(x.url)), 'and sends nothing'); await done('invoices');
    const q = await open(1440, '/quotes', { wait: '.v-fbar-box' });
    ok(await q.page.locator('.v-fbar-box').count() === 3 && await q.page.locator('.qs-page [data-seg]').count() === 0, 'Quotes: three totals in place of the segment');
    for (const id of ['draft', 'sent', 'accepted']) { const b = q.page.locator(`[data-box="${id}"]`); if (await b.getAttribute('aria-pressed') !== 'true') await b.click(); await q.page.waitForTimeout(250); const c = await q.page.locator('.qs-tr').count(); ok(c > 0 && await q.page.locator(`.qs-tr.is-${id}`).count() === c, `Quotes: ${id} shows those alone (${c})`); }
    await q.page.locator('[data-box="accepted"]').click(); await q.page.waitForTimeout(250);
    const qr = await q.page.locator('.qs-tr .wt-amt').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().right)));
    ok(qr.length > 1 && new Set(qr).size === 1 && await q.page.locator('.qs-tr').evaluateAll(els => els.every(e => e.querySelectorAll('.wt-acts button').length === 1)), 'Quotes: pressed again it shows all of them, the totals on one edge, one action a row'); await q.done('quotes');
    for (const [path, tr, rowSel] of [['/invoices', '.iv-tr', '.iv-row'], ['/quotes', '.qs-tr', '.qs-row']]) {
      const s = await open(1100, path, { wait: tr }); ok(await whole(s.page.locator('.wt-name')) && !(await sideways(s.page)), `1100 ${path}: whole names, no sideways scroll`); await s.done(path);
      const p = await open(390, path, { wait: rowSel }); ok(await p.page.locator(`${tr}, .v-fbar-box`).count() === 0, `390 ${path}: a phone keeps its rows`); await p.done(path);
    }
  },
  async projects() {
    const { page, done } = await open(1440, '/projects', { wait: '.pj-bcard' });
    const cols = await page.locator('.dl-col').evaluateAll(els => els.map(e => `${e.innerText.trim().split('\n').find(x => /[a-z]/i.test(x))}${e.classList.contains('is-empty') ? '' : ` ${e.querySelectorAll('.wb-card').length}`}`));
    ok(cols.join() === 'Kickoff 1,Design 1,Revisions 1,Build 1,Delivery', `a column a stage, in order (${cols.join()})`);
    const card = await page.locator('.pj-bcard[data-row-id="DP5"], .pj-bcard:has-text("Riverbend")').first().innerText();
    ok(/Website/.test(card) && /Send the first design/.test(card) && /Owes \$600, late/.test(card), `a card says the job, the next step and what is owed (${card.replace(/\n/g, ' | ')})`);
    ok(/Owes nothing/.test(await page.locator('.pj-bcard:has-text("Oak Street")').innerText()) && await whole(page.locator('.wb-name')) && await page.locator('.pj-bcard .wb-top > :first-child').count() === 4, 'paid up says so, the logo and the whole name are on every card');
    await page.locator('.pj-view [role="radio"]', { hasText: 'Table' }).click(); await page.waitForTimeout(300);
    ok(await page.locator('.pj-bcard').count() === 0 && await page.locator('.v-table tbody tr').count() === 4, 'Table is the second view');
    await page.locator('.pj-view [role="radio"]', { hasText: 'Board' }).click(); await page.waitForTimeout(200);
    await page.locator('[data-seg="done"]').click(); await page.waitForTimeout(300);
    ok(await page.locator('.v-table tbody tr').count() === 3 && await page.locator('.dl-board').count() === 0, 'Done stays a table');
    await page.locator('[data-seg="open"]').click(); await page.waitForTimeout(300); await page.locator('.pj-bcard:has-text("Sunroom") .v-stretch').click(); await page.waitForTimeout(500);
    ok(/^\/clients\/D8/.test(rel(page)), `a card opens what a row opened (${rel(page)})`); await done('projects');
    const small = await open(1100, '/projects', { wait: '.pj-bcard' }); ok(await whole(small.page.locator('.wb-name')) && !(await sideways(small.page)), '1100: whole names, no sideways scroll'); await small.done('projects');
    const phone = await open(390, '/projects', { wait: '.pj-card' }); ok(await phone.page.locator('.dl-board, .pj-view').count() === 0, '390: a phone keeps its rows'); await phone.done('projects');
  },
  async panes() {
    const PAGES = [
      { id: 'docs', path: '/docs', title: '.dr-title', extra: async (page) => { ok(await page.locator('.v-quick--pane .dr-article').count() === 1 && await page.locator('.v-quick--pane .dl-edit').count() === 1, 'docs: the reading view of the doc page, with Edit'); } },
      { id: 'drafts', path: '/drafts', title: '.wp-title', extra: async (page) => {
        const pane = page.locator('.v-quick--pane'); const t = (await pane.innerText()).replace(/\s+/g, ' ');
        ok(/To \S+@/.test(t) && /Subject \S/.test(t) && (await pane.locator('.dl-draft-text').innerText()).length > 40, 'drafts: To, Subject and the words');
        await pane.locator('.dl-draft-send').click(); await page.waitForSelector('.ss-sheet', { timeout: 5000 }); ok(await page.locator('.ss-sheet .ss-send').count() === 1, 'drafts: Send opens the send sheet'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      } },
      { id: 'orders', path: '/orders', title: '.po-cust-name', extra: async (page) => { ok(await page.locator('.v-quick--pane .cw-stepper').count() === 1 && await page.locator('.v-quick--pane .po-rush').count() === 1, 'orders: the panel the order had'); } },
      { id: 'reviews', path: '/reviews', title: '.wp-title', extra: async (page) => {
        ok(await page.locator('.v-quick--pane .rv-nfc').count() === 1 && await page.locator('.v-quick--pane [data-card="review-submissions"]').count() === 1, 'reviews: what the sheet had is in the pane');
        await page.locator('.rv-bar [data-seg="left"]').click(); await page.waitForTimeout(400); const first = page.locator('.v-quick--pane .rv-pane-body [data-card], .v-quick--pane .rv-pane-body .rv-half').first();
        ok(await first.getAttribute('data-card') === 'review-submissions' && await page.locator('.v-quick--pane .rv-sub-text').count() > 0 && await page.locator('.v-quick--pane .rv-sub-acts button').count() > 0, 'reviews: what they wrote is first, with its switches');
      } },
    ];
    for (const p of PAGES) {
      const { page, db, done } = await open(1440, p.path, { desk: false, wait: '.wp-row' });
      const rows = page.locator('.wp-row'); const title = page.locator(`.v-quick--pane ${p.title}`).first(); const picked = page.locator('.wp-row.is-picked');
      await title.waitFor({ timeout: 5000 });
      const one = await title.innerText();
      ok(await picked.count() === 1 && await rows.first().evaluate(e => e.classList.contains('is-picked')) && !/look=/.test(rel(page)), `${p.id}: the first one is beside the list by itself (${one})`);
      ok(await page.evaluate(() => !document.activeElement?.closest('.v-quick')) && await picked.locator('.v-stretch').getAttribute('aria-current') === 'true', `${p.id}: the focus stays where it was and the row says it is the one`);
      ok(await whole(rows.locator('.wp-name')), `${p.id}: the names are whole`);
      await rows.nth(1).locator('.v-stretch').click(); await page.waitForTimeout(500); const two = await title.innerText();
      ok(/look=/.test(rel(page)) && await rows.nth(1).evaluate(e => e.classList.contains('is-picked')), `${p.id}: a click puts another one there (${two})`);
      await page.goBack(); await page.waitForTimeout(400);
      ok(!/look=/.test(rel(page)) && await rows.first().evaluate(e => e.classList.contains('is-picked')) && rel(page).startsWith(p.path), `${p.id}: Back goes to the first, on this page`);
      await rows.nth(1).locator('.v-stretch').click(); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      ok(!/look=/.test(rel(page)) && rel(page).startsWith(p.path), `${p.id}: so does Escape`);
      await page.keyboard.press('Tab'); await rows.nth(1).locator('.v-stretch').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
      ok(await rows.nth(1).evaluate(e => e.classList.contains('is-picked')) && await rows.nth(1).locator('.v-stretch').evaluate(e => e === document.activeElement), `${p.id}: Enter picks from the keyboard and keeps its place`);
      ok(!db.writes.length, `${p.id}: looking writes nothing (${db.writes.map(x => x.url).join()})`);
      await page.reload(); await page.waitForSelector('.wp-row'); await page.waitForTimeout(700);
      ok(await rows.nth(1).evaluate(e => e.classList.contains('is-picked')), `${p.id}: a reload keeps it`);
      await p.extra(page); await done(p.id);
      const small = await open(1100, p.path, { desk: false, wait: '.wp-row' }); ok(await small.page.locator('.v-quick--pane').isVisible() && !(await sideways(small.page)), `1100 ${p.id}: beside the list, no sideways scroll`); await small.done(p.id);
      for (const w of [1000, 390]) { const s = await open(w, `${p.path}?look=x`, { desk: false }); ok(await s.page.locator('.v-quick--pane, .wp-row').count() === 0 && !(await sideways(s.page)), `${w} ${p.id}: no pane, the list as it was`); await s.done(p.id); }
    }
    /* A tick in the doc beside the list is the write the doc page makes; an order moved to another view stays under his hand. */
    const d = await open(1440, '/docs', { desk: false, wait: '.dr-article' }); const tick = d.page.locator('.v-quick--pane .dc-tick').first();
    await tick.click(); await d.page.waitForTimeout(1600); const dw = d.db.writes.filter(x => /docs/.test(x.url));
    ok(dw.length === 1 && dw[0].method === 'PATCH' && Object.keys(dw[0].body.set || dw[0].body).every(k => ['id', 'title', 'type', 'blocks'].includes(k)), `docs: a tick saves once, the doc page's own write (${dw.map(x => Object.keys(x.body.set || x.body)).join(' | ')})`); await d.done('docs tick');
    const o = await open(1440, '/orders', { desk: false, wait: '.wp-row' }); await o.page.locator('.wp-row').nth(1).locator('.v-stretch').click(); await o.page.waitForTimeout(400);
    const name = await o.page.locator('.po-cust-name').innerText(); for (let i = 0; i < 3 && await o.page.locator('.po-advance').count(); i++) { await o.page.locator('.po-advance').click(); await o.page.waitForTimeout(400); }
    ok(await o.page.locator('.po-cust-name').innerText() === name && await o.page.locator('.wp-row').count() === 1 && await o.page.locator('.po-advance').count() === 0, `orders: one that is delivered leaves the list and stays beside it (${name})`);
    await o.page.locator('.po-bar [data-seg="done"]').click(); await o.page.waitForTimeout(400); ok(await o.page.locator('.wp-row.is-picked').count() === 1, 'orders: and another view starts on its own row'); await o.done('orders hold');
  },
};
for (const [id, run] of Object.entries(PARTS)) if (!only.length || only.includes(id)) { try { await run(); } catch (e) { ok(false, `${id}: ${String(e.message || e).split('\n')[0]}`); } }
await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
