#!/usr/bin/env node
/* The portal builder in a browser (portal builder job, milestone 5), at 390 and 1280, both sides, over the audit fixtures'
 * account (scripts/audit-fixtures.mjs: Sharon's home L40 Legacy Therapy & Supervision, her linked L41 Thomas Trucking, and
 * Harbor Bakery L42 to link; one fixture copy shared by every page in this process, the builder's ops and her door write it):
 *   Rob     /clients/L40/portal: the portals list (Main, both businesses, Showing), + Tab adding a third tab and its sheet,
 *           Add a block's grid putting a heading on the tab, its sheet's Title they see autosaving as one save op, a row moved
 *           down (its Up and Down labelled, dimmed at the ends), Business details' switch hiding Thomas Trucking (one shown op),
 *           and the computer's preview frame following the portal on screen.
 *   Sharon  /app: the Main portal with both cards, Needs you's Pay $150 opening the pay sheet (the amount, card or Apple Pay,
 *           Zelle, Cash App, Venmo, the mark it paid line, no I paid); Thomas Trucking's next thing, Send me your DOT number,
 *           ticked on its own screen through task_done, then Rob's record showing it done; once Rob hides it, Main is gone and its card with it.
 *   Preview /admin/preview/portal/L40 and its /b/L41 (the bare route, ?bare=1, docs/PREVIEW-EXACT-DECISIONS.md): the same screens
 *           with every control she has, Message Rob, Pay $150 opening its sheet and Pay with card, I did this on her task, each
 *           write the toast "Preview: Sharon would ... here. Nothing was sent or saved.", the task as it was, nothing posted.
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-builder-ui-test.mjs
 *   PB_SHOTS=<dir> also saves the screens at deviceScaleFactor 2. */
import fs from 'fs';
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, PORTAL_ACCT_TOKEN, acctDb, acctRead, acctTasks, PORTAL_TIMES } from './audit-fixtures.mjs';
import { formsStore, formsDoorHandler } from './audit-forms-fixtures.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const SHOTS = process.env.PB_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const until = (p, sel, t = 6000) => p.waitForSelector(sel, { timeout: t, state: 'attached' }).then(() => true).catch(() => false);
const count = (loc) => loc.count().catch(() => 0);
const click = (loc, t = 3000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const text = (loc) => loc.first().innerText({ timeout: 1500 }).catch(() => '');
const shot = async (p, name, width) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/pb-${name}-${width}.png` }).catch(() => {}); };
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const sheet = (p) => p.locator('.v-sheet').last();
const closeSheet = async (p) => { await p.keyboard.press('Escape').catch(() => {}); await wait(p, 500); };
/* Portal fixes, M4: on a computer wide enough for three panes a block's editor opens inline under its row (data-inline-editor,
   closed by Done); on a phone it is a sheet. A sheet is portaled to the end of the body, so the last of the two is the open one. */
const editor = (p) => p.locator('.v-sheet, [data-inline-editor]').last();
const closeEditor = async (p) => { const done = p.locator('[data-inline-editor] .ptb-inline-done'); if (await done.count().catch(() => 0) && !(await p.locator('.v-sheet').count().catch(() => 0))) { await done.first().click().catch(() => {}); await wait(p, 500); } else await closeSheet(p); };
const portalOps = (writes, op) => writes.filter(w => /\/api\/admin\/call-leads/.test(w.url) && w.body?.action === 'portal' && w.body?.op === op);
const doorPosts = (writes, action) => writes.filter(w => /\/api\/portal/.test(w.url) && w.body?.action === action);

/* Preview exact job: Rob's preview reads the parts of her app (her forms list, a form, the open times, her tasks) from the admin
   route (part=forms|form|times, view=tasks), not her door; these answer them the way her door's mock does, over the same fixture. */
async function previewParts(page) {
  const store = formsStore();
  await page.route('**/api/admin/client-app**', (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const u = new URL(r.request().url()); const q = (k) => u.searchParams.get(k) || '';
    const reply = (status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (q('view') === 'portal' && q('part') === 'forms') { const out = formsDoorHandler(store, { action: 'form_get' }); return reply(out.status, out.body); }
    if (q('view') === 'portal' && q('part') === 'form') { const out = formsDoorHandler(store, { action: 'form_get', id: q('form') }); return reply(out.status, out.body); }
    if (q('view') === 'portal' && q('part') === 'times') return reply(200, { slots: PORTAL_TIMES() });
    if (q('view') === 'tasks' && q('id') === 'L40') { const t = acctTasks(q('biz')); return t ? reply(200, t) : reply(404, { error: 'not found' }); }
    return r.fallback();
  });
}
const previewToast = (p, verb) => p.getByText(`Preview: Sharon would ${verb} here. Nothing was sent or saved.`).first().waitFor({ timeout: 4000 }).then(() => true).catch(() => false);

async function session(width, { client = '', motion = 'no-preference', init = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1, reducedMotion: motion });
  const page = await ctx.newPage();
  page.setDefaultTimeout(2500);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  if (init) await page.addInitScript(init);
  await mockRoutes(page);
  await previewParts(page);
  if (client) await appSignIn(page, client, BASE);
  const writes = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\//.test(r.url())) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch { b = {}; } writes.push({ url: r.url(), method: r.method(), body: b }); } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, writes, errors };
}

for (const width of [390, 1280]) {
  const phone = width < 768;
  console.log(`\n── ${width}px ──`);
  /* Both pages before any write: each mockRoutes starts the shared fixture copy fresh. */
  const R = await session(width); const S = await session(width, { client: PORTAL_ACCT_TOKEN });
  const rp = R.page; const sp = S.page;

  /* Sharon first: the Main portal, the pay sheet, a tick. */
  await go(sp, '/app'); await until(sp, '[data-block="businesses"]', 8000); await wait(sp, 400);
  ok(await count(sp.locator('.pa-biz[data-biz="L40"]')) === 1 && await count(sp.locator('.pa-biz[data-biz="L41"]')) === 1, 'Main shows a card for each shown business (L40, L41)');
  /* Portal next: the first thing is the card and the rest are behind its one row; the line under the greeting is Rob's own while he has
     one for the account (portal-switcher-test holds the count that stands there without it). */
  const top = sp.locator('[data-block="needs"] [data-section="next"]');
  const main = await acctRead('');
  ok(main.account.intro && (await text(sp.locator('.pa-root .pa-status'))).trim() === main.account.intro, `Rob's own line for the account is under the greeting (${main.account.intro})`);
  ok(await count(top) === 1 && main.account.needs.length === 7 && /6 more things/.test(await text(top)), `Needs you carries its count: 7 things (four in one business, three in the other), the first and 6 more behind it (${(await text(top)).replace(/\s+/g, ' ').slice(0, 90)})`);
  await shot(sp, 'main', width);
  ok(await click(sp.getByRole('button', { name: 'Pay $150' })), 'Needs you\'s top item is one primary verb, Pay $150');
  await wait(sp, 600);
  const pay = sp.locator('.pa-paysheet');
  ok(await until(sp, '.pa-paysheet', 3000), 'Pay $150 opens the pay sheet');
  ok(/\$150/.test(await text(pay.locator('[data-amount]'))), 'the pay sheet leads with the amount');
  ok(await count(pay.locator('[data-pay="card"]')) === 1 && /card or Apple Pay/i.test(await text(pay.locator('[data-pay="card"]'))), 'one primary, Pay with card or Apple Pay');
  ok(await count(pay.locator('.pa-pay[data-pay="zelle"]')) === 1 && await count(pay.locator('.pa-pay[data-pay="cashapp"]')) === 1 && await count(pay.locator('.pa-pay[data-pay="venmo"]')) === 1, 'rows for Zelle, Cash App and Venmo');
  ok(/I mark it paid as soon as it lands/.test(await text(pay)), 'the line: I mark it paid as soon as it lands');
  ok(await count(pay.getByRole('button', { name: /I paid/i })) === 0 && !/\bI paid\b/.test(await text(pay)), 'no I paid control');
  await shot(sp, 'pay', width);
  await closeSheet(sp);

  await go(sp, '/app/b/L41'); await until(sp, '[data-block="tasks"]', 8000); await wait(sp, 400);
  await shot(sp, 'biz', width);
  const box = sp.getByRole('checkbox', { name: 'Send me your DOT number' });
  /* A task of Rob's that waits on her leads the page, and her list does not hold it a second time: its tick is on its own screen. */
  const next = sp.locator('[data-section="next"]');
  ok(/Send me your DOT number/.test(await text(next)) && await count(box) === 0 && !acctDb().find(l => l._id === 'L41').checklists[0].items.find(i => i.id === 'ti1').done, 'Thomas Trucking leads with her task, not ticked, and her list does not hold it twice');
  await click(next.getByRole('button', { name: 'Open it' })); await until(sp, '[data-page="task"] [data-action="did-this"]', 4000);
  await click(sp.locator('[data-page="task"] [data-action="did-this"]')); await wait(sp, 800);
  const ticks = doorPosts(S.writes, 'task_done');
  const bizOf = (w) => (new URL(w.url).searchParams.has('biz') ? new URL(w.url).searchParams.get('biz') : w.body.biz); // the server reads the query first
  ok(ticks.length === 1 && bizOf(ticks[0]) === 'L41' && ticks[0].body.listId === 'tl1' && ticks[0].body.itemId === 'ti1' && ticks[0].body.done === true, `the tick is one task_done for L41's ti1 (${JSON.stringify(ticks.map(t => [bizOf(t), t.body]))})`);
  ok(await count(sp.locator('[data-done="true"]')) === 1, 'then the Done screen');
  await go(sp, '/app/b/L41'); await until(sp, '[data-block="tasks"]', 8000); await wait(sp, 400);
  ok(!/Send me your DOT number/.test(await text(next)) && await count(box) === 1 && await box.first().getAttribute('aria-checked') === 'true', 'back on the business the next thing is another one, and her list shows the box ticked');
  ok(await count(sp.getByRole('checkbox', { name: 'Order the trailer wrap' })) === 0, 'Rob\'s shared task is read only (no box)');

  /* Rob: his record shows the tick. */
  await go(rp, '/admin/clients/L41/tasks'); await until(rp, '.tk-list-bar, .tk-rows, .v-listrow', 8000); await wait(rp, 600);
  ok(/3 of 5 done/.test(await text(rp.locator('main'))), 'Rob\'s Tasks for Thomas Trucking counts her task done (3 of 5 done, it was 2)');
  if (phone) { await click(rp.getByRole('button', { name: /^Tasks/ })); await wait(rp, 600); }
  ok(await count(rp.getByRole('button', { name: /^Done: Send me your DOT number/ })) === 1, 'and its row is ticked');
  ok(!!acctDb().find(l => l._id === 'L41').checklists[0].items.find(i => i.id === 'ti1').doneAt, 'the tick stamped doneAt on the record');

  /* Rob: the builder. */
  await go(rp, '/admin/clients/L40/portal'); await until(rp, '.ptb-prow[data-portal="main"]', 8000); await wait(rp, 500);
  ok(await count(rp.locator('.ptb-prow[data-portal="main"]')) === 1 && await count(rp.locator('.ptb-prow[data-portal="L40"]')) === 1 && await count(rp.locator('.ptb-prow[data-portal="L41"]')) === 1, 'the portals list: Main and both businesses');
  ok(/Showing/.test(await text(rp.locator('.ptb-prow[data-portal="L41"]'))), 'Thomas Trucking reads Showing');
  const icons = rp.locator('.ptb-root .v-ibtn');
  let unlabelled = 0; for (let i = 0; i < await count(icons); i++) { const b = icons.nth(i); if (!(await b.getAttribute('aria-label')) || !(await b.getAttribute('title'))) unlabelled++; }
  ok(unlabelled === 0, `every icon button has a label and a title (${unlabelled} missing)`);
  if (!phone) ok(await until(rp, '.ptb-preview iframe.ptb-frame', 4000) && (await rp.locator('.ptb-frame').getAttribute('src')) === '/admin/preview/portal/L40', 'on a computer the preview frame shows Main beside the builder');
  await shot(rp, 'builder-main', width);

  await click(rp.locator('.ptb-prow[data-portal="L41"]')); await until(rp, '.ptb-row[data-block="b1"]', 4000); await wait(rp, 400);
  ok(await rp.locator('.ptb-prow[data-portal="L41"]').getAttribute('aria-current') === 'true', 'Thomas Trucking is the portal being edited');
  if (!phone) ok(/\/b\/L41/.test(await rp.locator('.ptb-frame').getAttribute('src') || ''), 'the preview follows to Thomas Trucking');
  const chips = rp.locator('.ptb-chips .v-chip');
  const before = await count(chips);
  ok(/Tabs · 2 of 4/.test(await text(rp.locator('.ptb-root'))), 'the Tabs card reads Tabs · 2 of 4');

  /* Add a tab: the dashed + Tab, a third chip, its rename sheet. */
  ok(await click(rp.locator('.ptb-addtab')), '+ Tab');
  await wait(rp, 500);
  ok(await count(chips) === before + 1, `a third tab chip (${await count(chips)})`);
  ok(await count(sheet(rp).locator('.ptb-tabname input, input.ptb-tabname')) === 1, 'the new tab opens its sheet with the name');
  await sheet(rp).locator('.ptb-tabname input, input.ptb-tabname').first().fill('Trucks').catch(() => {});
  await closeSheet(rp);
  ok(/Trucks/.test(await text(rp.locator('.ptb-chips'))), 'the tab is named Trucks');

  /* Add a block: the grid, a heading, its sheet. */
  ok(await click(rp.locator('.ptb-addblock')), 'Add a block (the full width primary)');
  await wait(rp, 500);
  ok(/Your blocks/i.test(await text(sheet(rp))) && /Live blocks/i.test(await text(sheet(rp))), 'the grid in two groups, Your blocks and Live blocks');
  await shot(rp, 'add', width);
  ok(await click(sheet(rp).locator('.ptb-tile[data-add="heading"]')), 'a Heading tile');
  await wait(rp, 500);
  const titleIn = editor(rp).locator('.ptb-title input, input.ptb-title');
  ok(await count(titleIn) === 1 && (phone ? await count(rp.locator('[data-inline-editor]')) === 0 : await count(rp.locator('.v-sheet')) === 0), `the new heading opens its editor with Title they see (${phone ? 'a sheet' : 'inline under its row'})`);
  await titleIn.first().fill('Your trucks').catch(() => {});
  await closeEditor(rp);
  ok(await count(rp.locator('.ptb-row[data-type="heading"]')) === 1 && /Your trucks/.test(await text(rp.locator('.ptb-row[data-type="heading"]'))), 'the row shows the heading and its title');
  await rp.waitForTimeout(2600);
  const saves = portalOps(R.writes, 'save');
  const last = saves[saves.length - 1]?.body;
  ok(saves.length >= 1 && last.id === 'L41' && last.layout?.tabs?.length === 3 && last.layout.tabs[2].name === 'Trucks' && last.layout.tabs[2].blocks.some(b => b.type === 'heading' && b.title === 'Your trucks'), `autosave sent the layout as a save op (${saves.length} save${saves.length === 1 ? '' : 's'})`);
  ok(/sees changes the next time the app opens/.test(await text(rp.locator('.ptb-saved'))), 'the saved line under the builder');
  ok(acctDb().find(l => l._id === 'L41').portal.layout.tabs.length === 3, 'the fixture record holds the three tabs');

  /* Reorder on Home: the first row moves down; Up is dimmed at the top, Down at the bottom. */
  await click(rp.locator('.ptb-chips .v-chip').first()); await wait(rp, 400);
  const order = async () => rp.locator('.ptb-row').evaluateAll(els => els.map(e => e.getAttribute('data-block')));
  const o1 = await order();
  ok(await rp.locator('.ptb-row').first().locator('.ptb-up').isDisabled() && await rp.locator('.ptb-row').last().locator('.ptb-down').isDisabled(), 'Up is off on the first row and Down on the last');
  await click(rp.locator('.ptb-row').first().locator('.ptb-down')); await wait(rp, 300);
  const o2 = await order();
  ok(o1.length > 1 && o2[0] === o1[1] && o2[1] === o1[0], `the first block moved down (${o1.slice(0, 2).join(',')} to ${o2.slice(0, 2).join(',')})`);
  await rp.waitForTimeout(2600);
  const h = acctDb().find(l => l._id === 'L41').portal.layout.tabs[0].blocks.map(b => b.id);
  ok(h[0] === o1[1] && h[1] === o1[0], 'the move saved');

  /* Edit a block: the button's words and When they tap it. */
  await click(rp.locator('.ptb-row[data-block="b4"] .ptb-row-open')); await wait(rp, 500);
  ok(/When they tap it/i.test(await text(editor(rp))), 'a button block\'s editor has When they tap it');
  ok(await count(editor(rp).getByRole('button', { name: /Remove this block/ })) === 1, 'and Remove this block');
  await closeEditor(rp);

  /* Hide Thomas Trucking: Business details, the switch, one shown op. */
  ok(await click(rp.locator('.ptb-details')), 'Business details');
  await wait(rp, 500);
  await shot(rp, 'details', width);
  ok(await click(sheet(rp).locator('.ptb-shown')), 'the show switch');
  await wait(rp, 800);
  const shownOps = portalOps(R.writes, 'shown');
  ok(shownOps.length === 1 && shownOps[0].body.leadId === 'L41' && shownOps[0].body.shown === false, `one shown op hiding L41 (${JSON.stringify(shownOps.map(o => o.body))})`);
  await closeSheet(rp);
  await wait(rp, 600);
  ok(/Hidden/.test(await text(rp.locator('.ptb-prow[data-portal="L41"]'))), 'the row now reads Hidden');
  await shot(rp, 'builder-biz', width);

  /* Sharon: with one business shown, Main is gone, and the card with it; her old link to it is the one 404. */
  await go(sp, '/app'); await wait(sp, 1500);
  ok(await count(sp.locator('[data-block="businesses"]')) === 0 && await count(sp.locator('.pa-biz[data-biz="L41"]')) === 0, 'Thomas Trucking left Main (with one business shown there is no Main)');
  const res = await sp.evaluate(() => fetch('/api/portal?biz=L41', { credentials: 'include' }).then(r => r.status).catch(() => 0));
  ok(res === 404, `the hidden business is the one 404 at her door (${res})`);

  /* Rob's preview (preview exact job): her app as she sees it, bare (?bare=1, what the frame's iframe loads). Every control is
     drawn; a write is the toast naming her and goes nowhere. Show the business again first so its preview has something to draw. */
  await click(rp.locator('.ptb-details')); await wait(rp, 400); await click(sheet(rp).locator('.ptb-shown')); await wait(rp, 600); await closeSheet(rp);
  const P = await session(width); const pp = P.page;
  await go(pp, '/admin/preview/portal/L40?bare=1'); await until(pp, '.pa-root[data-preview="true"]', 8000); await wait(pp, 800);
  ok(await count(pp.locator('[data-block="businesses"]')) === 1, 'the preview draws Main');
  ok(await count(pp.getByRole('button', { name: 'Pay $150' })) === 1 && await count(pp.getByRole('button', { name: 'Message Rob' })) >= 1, 'Main\'s preview draws Pay $150 and Message Rob, as she sees them');
  await click(pp.getByRole('button', { name: 'Pay $150' })); await wait(pp, 600);
  ok(await until(pp, '.pa-paysheet', 3000) && /\$150/.test(await text(pp.locator('.pa-paysheet [data-amount]'))), 'Pay $150 opens the pay sheet in the preview, with the amount');
  const payFrom = pp.url();
  const popup = pp.context().waitForEvent('page', { timeout: 1500 }).then(() => true).catch(() => false);
  await click(pp.locator('.pa-paysheet [data-pay="card"]'));
  ok(await previewToast(pp, 'pay'), 'Pay with card is a write in the preview: "Preview: Sharon would pay here. Nothing was sent or saved."');
  ok(!(await popup) && pp.url() === payFrom, 'and no payment page opens');
  await closeSheet(pp);
  await go(pp, '/admin/preview/portal/L40/b/L41?bare=1'); await until(pp, '[data-block="tasks"]', 8000); await wait(pp, 600);
  ok(/Send me your DOT number/.test(await text(pp.locator('[data-section="next"]'))) && await count(pp.getByRole('button', { name: 'Message Rob' })) >= 1, 'the business preview leads with her task and draws Message Rob');
  await click(pp.locator('[data-section="next"]').getByRole('button', { name: 'Open it' }));
  const did = pp.locator('[data-page="task"] [data-action="did-this"]');
  ok(await until(pp, '[data-page="task"] [data-action="did-this"]', 4000), 'and opens her task, with I did this');
  await click(did);
  ok(await previewToast(pp, 'tick this task'), 'a tick in the preview: "Preview: Sharon would tick this task here. Nothing was sent or saved."');
  await wait(pp, 1200);
  ok(await count(did) === 1 && await count(pp.locator('[data-done="true"]')) === 0, 'the task stays as it was, never Done');
  ok(P.writes.length === 0, `the previews posted nothing (${P.writes.map(w => `${w.method} ${new URL(w.url).pathname}`).join(' | ') || 0})`);
  await P.ctx.close();

  /* Reduce motion: her screen enters as one piece (portal revamp 2: the grid fades its container, the kit's Reveal on .pa-screen,
     never block by block), and under the OS setting (or Rob's in-app switch on his preview) the entrance is 0ms (the kit's reduce
     rule leaves a 0.01ms animation, so moving means longer than 1ms), so every block is whole on the first frame it is drawn. A
     block counts as faded when it or anything above it inside the screen is under full opacity. The same sample with motion on
     must see the screen playing, so this check can fail. The first page after opening the app is simply there (the opening, 89fee64),
     so the page that enters is one opened by a tap from it. */
  const entrance = (p, sel) => p.waitForSelector(sel, { timeout: 8000, state: 'attached' }).then(() => p.evaluate((sel) => {
    const root = document.querySelector(sel); const screen = root?.closest('.pa-screen') || root;
    const items = [...(root?.querySelectorAll(':scope > .pa-gi') || [])].filter(e => e.childElementCount && getComputedStyle(e).display !== 'none');
    const chain = (e) => { const out = []; for (let n = e; n && n !== screen.parentElement; n = n.parentElement) out.push(n); return out; };
    const moves = (e) => { const c = getComputedStyle(e); return parseFloat(c.animationDuration) * 1000 > 1 && c.animationName !== 'none'; };
    return { n: items.length, moving: items.filter(e => chain(e).some(moves)).length, faded: items.filter(e => chain(e).some(n => parseFloat(getComputedStyle(n).opacity) < 1)).length };
  }, sel)).catch(() => ({ n: 0, moving: -1, faded: -1 }));
  const blocksOf = (portal) => `.pa-root[data-portal="${portal}"] .pa-stack[data-blocks]`;
  const toBiz = (p) => click(p.locator('.pa-biz[data-biz="L41"]'));
  const toMain = async (p) => { await click(p.locator('[data-switcher="button"]:visible')); await until(p, '[data-switcher="menu"] [data-biz="all"]', 3000); await click(p.locator('[data-switcher="menu"]:visible [data-biz="all"]')); };
  for (const [from, first, tap, to, name] of [['/app', 'main', toBiz, 'business', 'the business portal'], ['/app/b/L41', 'business', toMain, 'main', 'Main']]) {
    const visit = async (motion) => { const M = await session(width, { client: PORTAL_ACCT_TOKEN, motion }); await go(M.page, from); const there = await entrance(M.page, blocksOf(first)); await tap(M.page); const then = await entrance(M.page, blocksOf(to)); await M.ctx.close(); return { there, then }; };
    const on = await visit('no-preference'); const off = await visit('reduce');
    ok(on.there.n > 0 && on.there.moving === 0 && on.there.faded === 0, `the first page (${first}) is simply there, with motion on (${on.there.moving} moving, ${on.there.faded} faded of ${on.there.n})`);
    ok(on.then.n > 0 && on.then.moving > 0, `${name}, opened by a tap with motion on: the blocks enter (${on.then.moving} of ${on.then.n} moving)`);
    ok([off.there, off.then].every(x => x.n > 0 && x.moving === 0 && x.faded === 0), `${name} under Reduce motion: no entrance, every block whole on the first frame (${off.then.moving} moving, ${off.then.faded} faded of ${off.then.n})`);
  }
  {
    const Q = await session(width, { init: () => { try { localStorage.setItem('vz_motion', 'reduce'); } catch { /* none */ } } });
    await go(Q.page, '/admin/preview/portal/L40/b/L41?bare=1'); const off = await entrance(Q.page, '.pa-root[data-preview="true"] .pa-stack[data-blocks]'); await Q.ctx.close();
    ok(off.n > 0 && off.moving === 0 && off.faded === 0, `Rob's preview with his Reduce motion switch: no entrance (${off.moving} moving, ${off.faded} faded of ${off.n})`);
  }

  /* Portal fixes, M2: the Steps block, the unready hint and its fix, and a preview that is exactly her screen. */
  {
    const M = await session(width, { client: PORTAL_ACCT_TOKEN }); await go(M.page, '/app/b/L41'); await until(M.page, '[data-block="steps"]', 8000); await wait(M.page, 600);
    const st = M.page.locator('[data-block="steps"]');
    ok(await count(st) === 1 && /Step 2 of 3/.test(await text(st)) && /Insurance/.test(await text(st.locator('.pa-steps-now'))), `the Steps block reads Step 2 of 3 and the step they are on (${(await text(st)).replace(/\s+/g, ' ')})`);
    ok(await count(st.locator('.pa-step')) === 3 && await count(st.locator('.pa-step.is-done')) === 2 && await count(st.locator('[aria-current="step"]')) === 1, 'three segments, two filled, one marked current');
    /* Portal UX fixes: the current step's name at 17/600 first, "Step n of m" at 13 under it. */
    const nowSt = await st.locator('.pa-steps-now').evaluate(e => { const c = getComputedStyle(e); return { px: parseFloat(c.fontSize), w: c.fontWeight }; }).catch(() => ({}));
    const ofPx = await st.locator('.pa-steps-of').evaluate(e => parseFloat(getComputedStyle(e).fontSize)).catch(() => 0);
    const nowFirst = await st.evaluate(el => { const a = el.querySelector('.pa-steps-now'); const b = el.querySelector('.pa-steps-of'); return !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); }).catch(() => false);
    ok(nowSt.px === 17 && String(nowSt.w) === '600' && ofPx === 13 && nowFirst, `the current step reads at 17/600, Step n of m at 13 under it (${nowSt.px}/${nowSt.w}, ${ofPx})`);
    await go(M.page, '/app/b/L41/money'); await until(M.page, '[data-block="button"][data-action="message"]', 8000); await wait(M.page, 600);
    ok(await count(M.page.locator('[data-action="review"]')) === 0, 'Leave a review with no review link draws nothing on her side');
    const ghosts = await M.page.locator('.pa-grid > .pa-gi').evaluateAll(els => els.filter(e => !e.children.length && e.getBoundingClientRect().height + parseFloat(getComputedStyle(e).marginTop || '0') > 0 && getComputedStyle(e).display !== 'none').length).catch(() => -1);
    ok(ghosts === 0, `a block that draws nothing leaves no gap (${ghosts} empty wrappers showing)`);
    await M.ctx.close();
    await go(rp, '/admin/clients/L40/portal'); await until(rp, '.ptb-prow[data-portal="L41"]', 8000); await click(rp.locator('.ptb-prow[data-portal="L41"]')); await until(rp, '.ptb-row[data-block="b1"]', 4000); await wait(rp, 400);
    await click(rp.locator('.ptb-chips .v-chip').filter({ hasText: 'Money' })); await until(rp, '.ptb-row[data-block="b10"]', 4000); await wait(rp, 300);
    const row = rp.locator('.ptb-row[data-block="b10"]');
    ok(/Hidden from them until: there is a review link/.test(await text(row)), `the Leave a review row says why it is hidden (${(await text(row)).replace(/\s+/g, ' ')})`);
    ok(await count(row.locator('[data-fix="review"]')) === 1 && /Make the review link/.test(await text(row.locator('[data-fix="review"]'))), 'and offers the one fix, Make the review link');
    await row.locator('.ptb-row-open').click({ position: { x: 8, y: 8 }, timeout: 3000 }).catch(() => {}); await wait(rp, 500); // the row's own tap, beside the fix button
    ok(/Hidden from them until: there is a review link/.test(await text(editor(rp))) && await count(editor(rp).locator('[data-fix="review"]')) === 1, 'the editor says it too, with the same fix');
    await closeEditor(rp);
    const P = await session(width); await go(P.page, '/admin/preview/portal/L40/b/L41?bare=1'); await until(P.page, '.pa-root[data-preview="true"] .pa-stack[data-blocks]', 8000);
    const first = await entrance(P.page, '.pa-root[data-preview="true"] .pa-stack[data-blocks]');
    ok(first.n > 0 && first.moving === 0 && first.faded === 0, `Rob's preview renders settled with motion on, never mid entrance (${first.moving} moving, ${first.faded} faded of ${first.n})`);
    ok(await count(P.page.locator('[data-block="steps"]')) === 1, 'the preview shows the Steps block she sees');
    await P.ctx.close();
  }

  ok(R.errors.length === 0 && S.errors.length === 0, `no page errors (${[...R.errors, ...S.errors].slice(0, 2).join(' | ')})`);
  await R.ctx.close(); await S.ctx.close();
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
