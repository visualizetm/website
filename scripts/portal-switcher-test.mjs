/* The business switcher and the dashboard grid (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md), at 390 and 1440:
 *
 *   pure      blockSpan (the grid span is the block's type, never placed by hand; an unknown type spans one), splitMoney,
 *             homeLine, crumbOf, needsCountOf
 *   switcher  the button opens a menu (a sheet under 1024) of role menu with menuitemradio items: All businesses first, then
 *             only the shown businesses, the current one checked; arrow keys move; Escape closes it and focus goes back to the
 *             button; a tap outside closes it; picking a business goes to /b/:id and the button then names it; All businesses
 *             goes back to the root
 *   one       with one shown business there is no Main portal: the switcher is plain text (no button, no chevron), no All
 *             businesses anywhere, and a business that is not shown never appears
 *   rail      (1440) folded to the 72px rail the switcher is the tile alone, named by its aria-label and title
 *   grid      (1440) Main's blocks sit in a three column grid, each spanning what its type sets (Needs you two, the businesses
 *             three); at 390 one column in the same order
 *   polish    no sideways scroll, every visible button label on one line (a row's name and the line under it at most two, as the
 *             approved pictures draw "Tell me about the trucks"), the page title an h1 with one line under it
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-switcher-test.mjs
 *   SWITCH_SHOTS=<dir> saves the screens. */
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, acctDb, acctRead, PORTAL_ACCT_TOKEN } from './audit-fixtures.mjs';
import { needsLine } from '../src/shared/portalNeeds.js';
import { blockSpan, splitMoney, homeLine, crumbOf, needsCountOf } from '../src/lib/portalApp.js';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.SWITCH_SHOTS || '';
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const count = (loc) => loc.count().catch(() => 0);
const text = (loc) => loc.first().innerText().catch(() => '');
const click = (loc, t = 4000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const box = (loc) => loc.first().boundingBox().catch(() => null);
const shot = async (p, name, width) => { if (!SHOTS) return; await wait(p, 700); await p.screenshot({ path: `${SHOTS}/switch-${name}-${width}.png` }).catch(() => {}); };
const overflowX = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1).catch(() => true);
/** Every visible button's label on one line: each run of text in it lays out on one line (a tile or a count beside the
 * label sits at its own top and is not a wrap; a label whose own text breaks onto a second line is). A row is a name, a line and
 * its verb in one control: the verb is the label and keeps to one line, the name and the line may take two and never three. So may a
 * business name in the switcher: a name wraps now, where it was cut with three dots before. */
const wrappedLabels = (p) => p.evaluate(() => [...document.querySelectorAll('.pa-root button, .pa-root a.v-btn, .v-sheet button, .v-pop button')].filter(b => b.offsetParent !== null && (b.innerText || '').trim()).filter((b) => {
  const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent.trim()) continue;
    const host = n.parentElement.getBoundingClientRect(); if (host.width <= 2 || host.height <= 2) continue; // screen reader only text has no lines to read
    const r = document.createRange(); r.selectNodeContents(n);
    const rects = [...r.getClientRects()].filter(x => x.width > 1 && x.height > 1);
    const tops = new Set(rects.map(x => Math.round(x.top)));
    if (tops.size > (n.parentElement.closest('.pa-row-title, .pa-row-line, .pa-switch-name') ? 2 : 1)) return true;
  }
  return false;
}).map(b => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40))).catch(() => ['(could not read)']);

console.log('# pure');
ok(blockSpan({ type: 'needs' }) === 2 && blockSpan({ type: 'businesses' }) === 3 && blockSpan({ type: 'heading' }) === 3 && blockSpan({ type: 'form' }) === 2, 'Needs you spans two, the businesses and a heading three, a form two');
ok(blockSpan({ type: 'card', ref: 'meetings' }) === 1 && blockSpan({ type: 'card', ref: 'needs_you' }) === 2 && blockSpan({ type: 'steps' }) === 1 && blockSpan({ type: 'tasks' }) === 1, 'the next call, steps and tasks one; the needs_you card two');
ok(blockSpan({ type: 'something-new' }) === 1 && blockSpan({ type: 'card', ref: 'nope' }) === 1 && blockSpan(null) === 1 && blockSpan(undefined) === 1, 'a type the grid does not know spans one column');
const sm = splitMoney('$1,250.5'); const sw = splitMoney('$150'); const sj = splitMoney('n/a');
ok(sm.whole === '$1,250' && sm.cents === '.50' && sw.whole === '$150' && sw.cents === '.00' && sj.whole === 'n/a' && sj.cents === '', 'splitMoney: dollars and cents, .00 for a whole amount, other text whole');
ok(homeLine(0) === "You're all caught up." && homeLine(3) === "Here's what needs you." && crumbOf('Legacy Therapy', 'Home') === 'Legacy Therapy / Home', 'the Home line and the breadcrumb');
ok(needsCountOf({ account: { needs: [1, 2, 3] } }, {}) === 3 && needsCountOf({}, { pay: { amountText: '$5' } }) === 1 && needsCountOf({}, {}) === 0, 'needsCountOf: Main pools its needs, a business counts its Next up');

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
/* A Main page Rob changed: the start (the next thing and the businesses) and a call card he added himself, so all three widths are on
   the page. The start alone has no call card since portal next. */
const mainBlock = (id, type, ref = '') => ({ id, type, title: '', text: '', label: '', action: '', url: '', ref });
const ROBS_MAIN = { tabs: [{ id: 'main', name: 'Home', icon: 'home', blocks: [mainBlock('m-needs', 'needs'), mainBlock('m-businesses', 'businesses'), mainBlock('rob-call', 'card', 'meetings')] }] };
async function session(width, { shownL41 = true, side, mainLayout = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  await page.addInitScript((s) => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_app_a2hs', 'seen'); if (s) localStorage.setItem('vz-portal-side', s); } catch { /* none */ } }, side || '');
  await mockRoutes(page); // resets Sharon's account fresh for the page, so the shown switch goes after it
  const l41 = acctDb().find(l => l._id === 'L41');
  if (l41) l41.portal.shown = shownL41;
  if (mainLayout) acctDb().find(l => l._id === 'L40').portal.main.layout = JSON.parse(JSON.stringify(mainLayout));
  await appSignIn(page, PORTAL_ACCT_TOKEN, BASE);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const ready = async (p, which = 'main') => { await p.locator(`.pa-root[data-portal="${which}"]`).waitFor({ timeout: 10000 }).catch(() => {}); await wait(p, 900); };
const sel = { button: '[data-switcher="button"]', menu: '[data-switcher="menu"]' };

for (const width of [390, 1440]) {
  const desk = width >= 1024;
  console.log(`\n# ${width}px`);
  const { ctx, page: p, errors } = await session(width, { mainLayout: ROBS_MAIN });
  await go(p, '/app');
  await ready(p, 'main');
  const btn = p.locator(`${sel.button}:visible`);
  ok(await count(btn) === 1, `one switcher button on the page (${await count(btn)}) [switcher]`);
  ok(/All businesses/.test(await text(btn)) && await btn.first().getAttribute('aria-haspopup').catch(() => '') === (desk ? 'menu' : 'dialog') && await btn.first().getAttribute('aria-expanded').catch(() => '') === 'false', `on Main it names All businesses, aria-haspopup ${desk ? 'menu' : 'dialog (the sheet)'}, closed [switcher]`);
  const bb = await box(btn);
  ok(bb && bb.height >= 44, `the switcher is a 44px target (${bb ? Math.round(bb.height) : 0}) [switcher]`);
  if (desk) {
    const sb = await box(p.locator('.pa-side'));
    ok(bb && sb && bb.x >= sb.x && bb.x + bb.width <= sb.x + sb.width + 1 && bb.y - sb.y < 80, 'on a computer it sits at the top left, in the side menu [switcher]');
    const tg = await box(p.locator('[data-side="toggle"]'));
    ok(tg && bb && Math.abs((tg.y + tg.height / 2) - (bb.y + bb.height / 2)) < 4 && tg.x > bb.x, 'the panel toggle sits on the right of the same row [switcher]');
  } else {
    const tb = await box(p.locator('.pa-root header').first());
    ok(bb && tb && bb.y - tb.y < 20 && bb.x < width / 2, 'on a phone it is the top bar\'s left side [switcher]');
  }
  await click(btn); await wait(p, 600);
  const menu = p.locator(`${sel.menu}:visible`);
  ok(await count(menu) === 1 && await menu.first().getAttribute('role').catch(() => '') === 'menu', `it opens one role="menu" list (${await count(menu)}) [switcher]`);
  ok(await btn.first().getAttribute('aria-expanded').catch(() => '') === 'true', 'and the button says aria-expanded true [switcher]');
  if (!desk) ok(await count(p.locator('.v-sheet:visible').filter({ has: p.locator(sel.menu) })) === 1, 'on a phone the list is in a bottom sheet [switcher]');
  const items = menu.locator('[role="menuitemradio"]');
  const names = (await items.allInnerTexts().catch(() => [])).map(t => t.replace(/\s+/g, ' ').trim());
  ok(names.length === 3 && /^All businesses/.test(names[0]) && /Legacy Therapy/.test(names[1]) && /Thomas Trucking/.test(names[2]), `All businesses first, then the two shown businesses (${names.join(' | ')}) [switcher]`);
  ok(!names.some(n => /Harbor Bakery/.test(n)), 'a business that is not on her account never appears [switcher]');
  const checked = await items.evaluateAll(els => els.map(e => e.getAttribute('aria-checked')));
  ok(checked.join() === 'true,false,false', `only All businesses is checked on Main (${checked.join()}) [switcher]`);
  const waiting = (await items.allInnerTexts().catch(() => [])).slice(1).reduce((n, t) => n + (Number((/(\d+)\s*$/.exec(t.trim()) || [])[1]) || 0), 0);
  const counts = (await acctRead('')).account.businesses.map(b => b.needsCount); const said = (await Promise.all([1, 2].map(i => text(items.nth(i))))).map(t => Number((/(\d+)\s*$/.exec(t.trim()) || [])[1]));
  ok(counts.join() === '4,3' && said.join() === counts.join(), `each business shows its own Needs you count (${said.join(' and ')}) [switcher]`);
  await shot(p, 'open', width);
  /* Keyboard: ArrowDown moves focus through the items. */
  await items.first().focus().catch(() => {});
  await p.keyboard.press('ArrowDown'); await wait(p, 150);
  const f1 = await p.evaluate(() => document.activeElement?.getAttribute('data-biz') || '').catch(() => '');
  await p.keyboard.press('ArrowDown'); await wait(p, 150);
  const f2 = await p.evaluate(() => document.activeElement?.getAttribute('data-biz') || '').catch(() => '');
  ok(f1 === 'L40' && f2 === 'L41', `ArrowDown moves through the items (${f1}, ${f2}) [switcher]`);
  await p.keyboard.press('Escape'); await wait(p, 600);
  ok(await count(p.locator(`${sel.menu}:visible`)) === 0, 'Escape closes it [switcher]');
  ok(await btn.first().evaluate(el => el === document.activeElement).catch(() => false), 'and focus goes back to the switcher button [switcher]');
  ok(await btn.first().getAttribute('aria-expanded').catch(() => '') === 'false', 'aria-expanded false again [switcher]');
  /* A tap outside closes it (on a computer the menu; on a phone the sheet's scrim). */
  await click(btn); await wait(p, 600);
  if (desk) await p.mouse.click(width - 40, 860); else await p.mouse.click(width / 2, 60);
  await wait(p, 700);
  ok(await count(p.locator(`${sel.menu}:visible`)) === 0, 'a tap outside closes it [switcher]');
  /* Switch to Thomas Trucking. */
  await click(btn); await wait(p, 600);
  await click(p.locator(`${sel.menu}:visible [data-biz="L41"]`));
  await ready(p, 'business');
  ok(/\/app\/b\/L41/.test(p.url()) && /Thomas Trucking/.test(await text(p.locator(`${sel.button}:visible`))), `picking Thomas Trucking opens /b/L41 and the button names it (${p.url().replace(BASE, '')}) [switcher]`);
  await click(p.locator(`${sel.button}:visible`)); await wait(p, 600);
  const checked2 = await p.locator(`${sel.menu}:visible [role="menuitemradio"]`).evaluateAll(els => els.map(e => `${e.getAttribute('data-biz')}:${e.getAttribute('aria-checked')}`));
  ok(checked2.join() === 'all:false,L40:false,L41:true', `there the check is on Thomas Trucking (${checked2.join()}) [switcher]`);
  await shot(p, 'biz-open', width);
  await click(p.locator(`${sel.menu}:visible [data-biz="all"]`));
  await ready(p, 'main');
  ok(/\/app\/?$/.test(p.url()) && /All businesses/.test(await text(p.locator(`${sel.button}:visible`))), `All businesses goes back to the root (${p.url().replace(BASE, '')}) [switcher]`);
  /* The frame: one h1, the greeting with one line under it: Rob's own line for the account while he has one (docs/PORTAL-DESIGN.md),
     else how many things wait, the switcher's counts added up (checked at the end, with his line taken away). */
  const intro = acctDb().find(l => l._id === 'L40').portal.main.intro;
  ok(await count(p.locator('.pa-root h1:visible')) === 1 && /Hi Sharon/.test(await text(p.locator('.pa-root h1:visible'))) && intro && (await text(p.locator('.pa-root .pa-status'))).trim() === intro, `one h1, the greeting, and Rob's own line for the account under it (${(await text(p.locator('.pa-root .pa-status'))).trim()}) [frame]`);
  const h1 = await p.locator('.pa-root h1:visible').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize)).catch(() => 0);
  ok(h1 === (desk ? 34 : 30), `the page title at ${desk ? 34 : 30} (${h1}) [frame]`);
  if (desk) {
    const crumb = (await text(p.locator('.pa-desk-top nav[aria-label="Breadcrumb"]'))).replace(/\s+/g, ' ').trim();
    ok(/^All businesses ?\/ ?Home$/.test(crumb), `the breadcrumb reads All businesses / Home ("${crumb}") [frame]`);
  }
  /* The grid: Main's blocks in three columns on a computer, each spanning what its type sets; one column on a phone. */
  const needs = p.locator('[data-block="needs"]').first();
  const spanOf = (loc) => loc.evaluate(el => { const it = el.closest('[data-span]'); return it ? [it.getAttribute('data-span'), Math.round(it.getBoundingClientRect().width)] : ['', 0]; }).catch(() => ['', 0]);
  const [nSpan, nW] = await spanOf(needs);
  const [bSpan, bW] = await spanOf(p.locator('[data-block="businesses"]').first());
  const [mSpan, mW] = await spanOf(p.locator('[data-block="card"][data-ref="meetings"]').first());
  ok(nSpan === '2' && bSpan === '3' && mSpan === '1', `the spans follow the types: Needs you 2, the businesses 3, the next call 1 (${nSpan}, ${bSpan}, ${mSpan}) [grid]`);
  if (desk) {
    ok(mW > 0 && Math.abs(nW - (2 * mW + 16)) <= 3 && Math.abs(bW - (3 * mW + 32)) <= 3, `on a computer the widths are one, two and three columns with 16px gaps (${mW}, ${nW}, ${bW}) [grid]`);
    const itemBox = (loc) => loc.first().evaluate(el => { const r = el.closest('[data-span]').getBoundingClientRect(); return { x: r.x, y: r.y }; }).catch(() => null);
    const nb = await itemBox(needs); const mb = await itemBox(p.locator('[data-block="card"][data-ref="meetings"]'));
    ok(nb && mb && Math.abs(nb.y - mb.y) < 2 && mb.x > nb.x, 'Needs you and the next call share the first row (their grid items start level) [grid]');
  } else {
    ok(nW > 0 && Math.abs(nW - mW) <= 2 && Math.abs(nW - bW) <= 2, `on a phone every block is one full column (${nW}, ${mW}, ${bW}) [grid]`);
  }
  await shot(p, 'main', width);
  const wraps = await wrappedLabels(p);
  ok(wraps.length === 0, `every button label on one line (${wraps.join(' | ')}) [polish]`);
  ok(!(await overflowX(p)), 'no sideways scroll on Main [polish]');
  acctDb().find(l => l._id === 'L40').portal.main.intro = '';
  await go(p, '/app'); await ready(p, 'main');
  ok(waiting > 0 && (await text(p.locator('.pa-root .pa-status'))).trim() === needsLine(waiting), `with no line of his, "${needsLine(waiting)}" is under the greeting (${(await text(p.locator('.pa-root .pa-status'))).trim()}) [frame]`);
  await go(p, '/app/b/L41');
  await ready(p, 'business');
  const wraps2 = await wrappedLabels(p);
  ok(wraps2.length === 0 && !(await overflowX(p)), `the business page: labels on one line, no sideways scroll (${wraps2.join(' | ')}) [polish]`);
  ok(errors.length === 0, `no page errors (${errors.join('; ').slice(0, 160)})`);
  await ctx.close();
}

/* One shown business: no Main portal, so no All businesses and no switching. */
for (const width of [390, 1440]) {
  console.log(`\n# one business, ${width}px`);
  const { ctx, page: p, errors } = await session(width, { shownL41: false });
  await go(p, '/app');
  await p.locator('.pa-root').waitFor({ timeout: 10000 }).catch(() => {});
  await wait(p, 1200);
  ok(await p.locator('.pa-root').first().getAttribute('data-portal').catch(() => '') !== 'main', 'Thomas Trucking hidden: no Main portal [one]');
  ok(await count(p.locator(`${sel.button}:visible`)) === 0 && await count(p.locator('.pa-root [role="menu"]')) === 0, 'the switcher is plain text: no button, no menu [one]');
  const plain = p.locator('[data-switcher="plain"]:visible');
  ok(await count(plain) === 1 && /Legacy Therapy/.test(await text(plain)), `it names the one business (${(await text(plain)).replace(/\s+/g, ' ').trim()}) [one]`);
  const body = await text(p.locator('.pa-root'));
  ok(!/All businesses/.test(body) && !/Thomas Trucking/.test(body), 'no All businesses and the hidden business nowhere on the page [one]');
  ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [one]`);
  await shot(p, 'one', width);
  await ctx.close();
}

/* The rail: the switcher is the tile alone, named. */
console.log('\n# rail, 1440px');
{
  const { ctx, page: p, errors } = await session(1440, { side: 'rail' });
  await go(p, '/app/b/L41');
  await ready(p, 'business');
  const side = p.locator('.pa-side');
  ok(await side.first().getAttribute('data-side-state').catch(() => '') === 'rail' && Math.round((await box(side))?.width || 0) === 72, 'the side menu comes back as the 72px rail [rail]');
  const btn = p.locator(`.pa-side ${sel.button}`);
  ok(await count(btn) === 1 && await btn.first().getAttribute('aria-label').catch(() => '') === 'Thomas Trucking' && await btn.first().getAttribute('title').catch(() => '') === 'Thomas Trucking', 'the switcher is named Thomas Trucking by its aria-label and title [rail]');
  const words = (await btn.first().innerText().catch(() => 'x')).trim();
  const bw = await box(btn);
  ok(words === '' && bw && bw.width <= 56, `the tile alone, no words (${JSON.stringify(words)}, ${bw ? Math.round(bw.width) : 0}px) [rail]`);
  await click(btn); await wait(p, 600);
  ok(await count(p.locator(`${sel.menu}:visible [role="menuitemradio"]`)) === 3, 'it still opens the menu from the rail [rail]');
  await p.keyboard.press('Escape'); await wait(p, 500);
  ok(await btn.first().evaluate(el => el === document.activeElement).catch(() => false), 'Escape gives focus back to the tile [rail]');
  ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [rail]`);
  await shot(p, 'rail', 1440);
  await ctx.close();
}

/* The Main read missing: a business page opened cold whose Main read fails still offers All businesses and the place she is on, so
   the switcher is never an empty menu and never a dead end; opening it asks for the read again, and once it lands the list fills. */
for (const width of [390, 1440]) {
  console.log(`\n# Main read missing, ${width}px`);
  const { ctx, page: p, errors } = await session(width);
  let fail = true; let asked = 0;
  await p.route('**/api/portal**', async (r) => { const u = new URL(r.request().url()); if (r.request().method() === 'GET' && !u.searchParams.get('biz') && !u.searchParams.get('view')) { asked++; if (fail) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }); } return r.fallback(); });
  await go(p, '/app/b/L41');
  await ready(p, 'business');
  await wait(p, 600); const before = asked;
  await click(p.locator(`${sel.button}:visible`)); await wait(p, 700);
  const ids = await p.locator(`${sel.menu}:visible [role="menuitemradio"]`).evaluateAll(els => els.map(e => e.getAttribute('data-biz'))).catch(() => []);
  ok(ids.join(',') === 'all,L41', `with the Main read failing the menu still offers All businesses and Thomas Trucking (${ids.join(',')}) [switcher]`);
  /* Portal next: nothing on a phone's page needs the other businesses, so there the read waits for the switcher. A computer's side menu asks once the page is up. */
  ok(before === (width < 1024 ? 0 : 1) && asked > before, `opening it asks for the Main read${width < 1024 ? ', which no phone page asked for before' : ' again'} (${before} before, ${asked} after) [switcher]`);
  fail = false;
  await p.keyboard.press('Escape'); await wait(p, 500);
  await click(p.locator(`${sel.button}:visible`)); await wait(p, 900);
  const ids2 = await p.locator(`${sel.menu}:visible [role="menuitemradio"]`).evaluateAll(els => els.map(e => e.getAttribute('data-biz'))).catch(() => []);
  ok(ids2.join(',') === 'all,L40,L41', `once the read answers the list fills: All businesses, then both businesses (${ids2.join(',')}) [switcher]`);
  await click(p.locator(`${sel.menu}:visible [data-biz="all"]`)); await ready(p, 'main');
  ok(/\/app$/.test(new URL(p.url()).pathname) && errors.length === 0, `All businesses still goes home to Main (${new URL(p.url()).pathname}) [switcher]`);
  await ctx.close();
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
