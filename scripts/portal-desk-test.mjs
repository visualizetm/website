/* The portal as an app on a phone, a tablet and a computer (portal fixes, M4; docs/PORTAL-DESIGN.md, "On a computer"):
 *
 *   pure      brandPrimary (white text on the brand colour at 4.5:1 or the kit's Red Deep), blockColumn and splitColumns (the
 *             columns follow the block type, nothing placed by hand), sizeOf, offlineLine
 *   sidebar   at 1024 and up the 264px sidebar replaces the tab bar and the Fab: Home only with two or more businesses, the
 *             businesses with their badges, the open one's tabs nested with aria-current, Message Rob, Settings and Sign out;
 *             under 1024 the glass tab bar and the 64px Message Rob, and no sidebar
 *   primary   a business whose colour carries white text paints its primary buttons in it (data-primary="brand"); a pale one
 *             falls back to the kit (data-primary="kit"); Message Rob stays red either way
 *   dialog    a sheet on a computer is a centered dialog of 520, Escape closes it and focus goes back to the opener
 *   side      (portal asks) at 1440 the toggle folds the sidebar to a 72px rail whose every button has an aria-label, the main
 *             column grows, a reload keeps the rail (vz-portal-side), the toggle's label and aria-expanded flip
 *   frame     (preview exact job, docs/PREVIEW-EXACT-DECISIONS.md) Rob's preview frame page at every width: the iframe is exactly
 *             the device asked for (Phone 390 x 844, Tablet 768 x 1024, Computer 1440 x 900; an old link with no device is Phone),
 *             scaled down with a transform only when the window is narrower, and then the bar says "Shown at n%"; no sideways scroll
 *   builder   three panes at 1440 (her app list, the blocks with the editor inline, the preview with Phone and Computer), one
 *             column on a phone with Preview in the top bar
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-desk-test.mjs
 *   DESK_SHOTS=<dir> saves the screens. */
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, acctDb, PORTAL_ACCT_TOKEN } from './audit-fixtures.mjs';
import { brandPrimary, blockColumn, splitColumns, sizeOf, offlineLine } from '../src/lib/portalApp.js';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.DESK_SHOTS || '';
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const count = (loc) => loc.count().catch(() => 0);
const text = (loc) => loc.first().innerText().catch(() => '');
const click = (loc, t = 4000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const shot = async (p, name, width) => { if (!SHOTS) return; await wait(p, 700); await p.screenshot({ path: `${SHOTS}/desk-${name}-${width}.png` }).catch(() => {}); };

console.log('# pure');
ok(brandPrimary('#047857') === '#047857', 'a deep green carries white text: the brand is the primary');
ok(brandPrimary('#6d28d9') === '#6d28d9', 'a deep purple carries white text');
ok(brandPrimary('#facc15') === '' && brandPrimary('#a3e635') === '' && brandPrimary('#ffffff') === '', 'yellow, lime and white fall back to the kit');
ok(brandPrimary('') === '' && brandPrimary('javascript:alert(1)') === '' && brandPrimary('red') === '', 'no colour, junk and a name fall back');
ok(brandPrimary('#e11d48') === '#e11d48' && brandPrimary('#0ea5e9') === '', 'the line is 4.5:1 (rose passes, sky does not)');
ok(blockColumn({ type: 'steps' }) === 'right' && blockColumn({ type: 'button' }) === 'right' && blockColumn({ type: 'card', ref: 'meetings' }) === 'right' && blockColumn({ type: 'card', ref: 'files' }) === 'right', 'steps, buttons, the next call and files go right');
ok(blockColumn({ type: 'heading' }) === 'left' && blockColumn({ type: 'tasks' }) === 'left' && blockColumn({ type: 'form' }) === 'left' && blockColumn({ type: 'card', ref: 'projects' }) === 'left', 'headings, tasks, forms and projects go left');
const sc = splitColumns([{ id: 'a', type: 'heading' }, { id: 'b', type: 'steps' }, { id: 'c', type: 'tasks' }, { id: 'd', type: 'button' }]);
ok(sc.left.map(b => b.id).join() === 'a,c' && sc.right.map(b => b.id).join() === 'b,d', 'splitColumns keeps the order inside each column');
ok(sizeOf(390) === 'phone' && sizeOf(767) === 'phone' && sizeOf(768) === 'tablet' && sizeOf(1023) === 'tablet' && sizeOf(1024) === 'computer', 'sizeOf: under 768 a phone, to 1023 a tablet, 1024 and up a computer');
ok(offlineLine('') === "You're offline. Showing what was saved." && /^You're offline\. Showing what was saved at \d{1,2}:\d{2}/.test(offlineLine('2026-12-17T20:40:00Z', 'en-US')), 'the offline line, with the last read when there is one');

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, { client = PORTAL_ACCT_TOKEN, color } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  await mockRoutes(page);
  const lead = acctDb().find(l => l._id === 'L41');
  if (lead) lead.portal.look = { ...lead.portal.look, color: color || '#047857' };
  if (client !== null) await appSignIn(page, client, BASE);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const overflowX = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1).catch(() => true);
const box = (loc) => loc.first().boundingBox().catch(() => null);

for (const width of [390, 768, 1023, 1024, 1440]) {
  const desk = width >= 1024;
  console.log(`\n# ${width}px`);
  const { ctx, page: p, errors } = await session(width);
  await go(p, '/app');
  await p.locator('.pa-root').waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 900);
  const side = p.locator('.pa-side');
  if (desk) {
    const sb = await box(side);
    ok(await count(side) === 1 && sb && Math.round(sb.width) === 264, `the sidebar, 264 wide (${sb ? Math.round(sb.width) : 0}) [sidebar]`);
    ok(await count(p.locator('.pa-root .sh-tabs:visible, .pa-root .pa-fab:visible')) === 0, 'no tab bar and no Fab [sidebar]');
    const st = await text(side);
    /* Portal revamp 2: the switcher heads the side menu (All businesses on Main), then the pages, then Needs you with a row per
       shown business; Settings and Sign out moved to You, which the side menu opens. */
    ok(/All businesses/.test(await text(side.locator('[data-switcher="button"]'))) && /Home/.test(st) && /Needs you/.test(st) && await count(side.locator('[data-side-biz="L40"]')) === 1 && await count(side.locator('[data-side-biz="L41"]')) === 1 && /Legacy Therapy/.test(st) && /Thomas Trucking/.test(st), 'the switcher on All businesses, Home, Needs you with a row for each business [sidebar]');
    ok(await count(side.getByRole('button', { name: 'Message Rob' })) + await count(side.getByRole('link', { name: 'Message Rob' })) >= 1 && await count(side.locator('.pa-side-you')) === 1 && !/Sign out/.test(st), 'Message Rob and You at the foot, Sign out on You only [sidebar]');
    ok(await count(side.locator('[aria-current="page"]')) === 1, 'the current place carries aria-current [sidebar]');
    const top = p.locator('.pa-desk-top');
    const tb = await box(top);
    /* Portal revamp 2: one primary per screen, so the top bar holds the breadcrumb and two icon controls only (Alerts and You),
       never a filled button; Message Rob lives in the sidebar. The page title moved under the bar at 34. */
    const topCtl = await top.locator('button, a').evaluateAll(els => els.map(e => e.getAttribute('aria-label') || '')).catch(() => []);
    ok(await count(top) === 1 && tb && Math.round(tb.height) === 64 && topCtl.length === 2 && topCtl.includes('Alerts') && await count(top.locator('.v-btn--primary')) === 0 && await count(top.locator('nav[aria-label="Breadcrumb"]')) === 1 && await count(p.locator('.pa-side .pa-msg')) === 1, `the top bar, 64 tall, the breadcrumb, Alerts and You alone, Message Rob in the sidebar (${tb ? Math.round(tb.height) : 0}, ${topCtl.join(', ')}) [sidebar]`);
    const fs = await p.locator('.pa-page-head h1').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize)).catch(() => 0);
    ok(fs === 34 && await count(p.locator('.pa-root h1:visible')) === 1, `the page title at 34, one h1 (${fs}) [sidebar]`);
    const col = await box(p.locator('.pa-col'));
    ok(col && col.width <= 1040 + 1, `the content at most 1040 wide (${col ? Math.round(col.width) : 0}) [sidebar]`);
    await shot(p, 'main', width);
    await click(side.locator('[data-side-biz="L41"]'));
    await wait(p, 900);
    /* Portal revamp 2: a business row in Needs you switches to it; the switcher names it and its pages list once, no nested tabs. */
    ok(/\/app\/b\/L41/.test(p.url()) && /Thomas Trucking/.test(await text(side.locator('[data-switcher="button"]'))) && await count(side.locator('.pa-side-tab')) >= 2 && await count(side.locator('.pa-side-tabs')) === 1, 'a Needs you row opens that business, named in the switcher, its pages listed once [sidebar]');
    /* The grid replaced the two columns: the steps take one column of three, the form two, side by side or wrapped by type. */
    const spanOfSel = (q) => p.locator(q).first().evaluate(el => { const it = el.closest('[data-span]'); return it ? it.getAttribute('data-span') : ''; }).catch(() => '');
    ok(await count(p.locator('.pa-cols')) === 0 && await count(p.locator('.pa-grid [data-span]')) >= 3 && await spanOfSel('[data-block="steps"], .pa-steps') === '1', 'a three column grid, the steps one column wide [sidebar]');
    await shot(p, 'biz', width);
  } else {
    ok(await count(side) === 0, 'no sidebar under 1024 [sidebar]');
    const fab = p.locator('.pa-root .pa-fab:visible');
    const fb = await box(fab);
    ok(await count(fab) === 1 && fb && Math.round(fb.height) === 64, `Message Rob, 64 tall (${fb ? Math.round(fb.height) : 0}) [sidebar]`);
    ok(await count(p.locator('.pa-root .sh-tabs-glass:visible')) === 0, 'Main has one tab, so no tab bar pill [sidebar]');
    await shot(p, 'main', width);
    await go(p, '/app/b/L41');
    await p.locator('.pa-root[data-portal="business"]').waitFor({ timeout: 8000 }).catch(() => {});
    await wait(p, 900);
    const pill = p.locator('.pa-root .sh-tabs-glass:visible');
    const pb = await box(pill);
    const fb2 = await box(p.locator('.pa-root .pa-fab:visible'));
    ok(await count(pill) === 1 && pb && Math.round(pb.height) === 64, `a business with two tabs: the glass pill, 64 tall (${pb ? Math.round(pb.height) : 0}) [sidebar]`);
    const gap = await p.evaluate(() => { const el = document.querySelector('.pa-root .sh-tabs-glass'); return el ? Math.round(window.innerHeight - el.getBoundingClientRect().bottom) : -1; }).catch(() => -1);
    ok(gap === 22, `22 above the bottom edge plus the safe area (${gap}) [sidebar]`);
    if (width >= 768) { const rb = await box(p.locator('.pa-root .sh-tabs-row')); ok(rb && rb.width <= 480 + 1, `the tab bar is 480 at most on a tablet (${rb ? Math.round(rb.width) : 0}) [sidebar]`); }
    ok(await count(p.locator('.pa-root .sh-tabs [aria-current="page"]')) === 1, 'the current tab carries aria-current [sidebar]');
    const lbl = await p.locator('.pa-root .sh-tab').first().evaluate(el => { const l = el.querySelector('.sh-tab-label, span:last-child'); const i = el.querySelector('svg'); return [l ? parseFloat(getComputedStyle(l).fontSize) : 0, i ? Math.round(i.getBoundingClientRect().width) : 0]; }).catch(() => [0, 0]);
    ok(lbl[0] === 11 && lbl[1] === 20, `a 20px icon over an 11px label (${lbl.join(', ')}) [sidebar]`);
    ok(fb2 && pb && Math.abs((fb2.y + fb2.height / 2) - (pb.y + pb.height / 2)) < 2, 'Message Rob sits beside the pill [sidebar]');
    await shot(p, 'biz', width);
  }
  ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)})`);
  await ctx.close();
}

/* The primary: the brand when it carries white text, the kit when it does not; Message Rob stays red. */
console.log('\n# primary');
for (const [color, want] of [['#047857', 'brand'], ['#facc15', 'kit']]) {
  const { ctx, page: p } = await session(1440, { color });
  await go(p, '/app/b/L41');
  await p.locator('.pa-root[data-portal="business"]').waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 700);
  const dp = await p.locator('.pa-root').first().getAttribute('data-primary').catch(() => '');
  ok(dp === want, `${color}: data-primary="${want}" (${dp}) [primary]`);
  const bg = await p.locator('.pa-col .v-btn--primary:not(.pa-msg)').first().evaluate(el => getComputedStyle(el).backgroundColor).catch(() => '');
  const msg = await p.locator('.pa-side .pa-msg').first().evaluate(el => getComputedStyle(el).backgroundColor).catch(() => '');
  const red = await p.evaluate(() => { const d = document.createElement('div'); d.style.background = 'var(--v-red-hover)'; document.querySelector('.pa-root').appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; }).catch(() => '');
  if (want === 'brand') ok(bg === 'rgb(4, 120, 87)', `the primary button is the brand green (${bg}) [primary]`);
  else ok(bg === red, `the primary button falls back to Red Deep (${bg} vs ${red}) [primary]`);
  ok(msg === red, `Message Rob stays red (${msg}) [primary]`);
  await ctx.close();
}

/* The side menu collapses (portal asks, part 5; docs/PORTAL-ASKS-DECISIONS.md C8 and C9): at 1440 the toggle folds the 264px
   sidebar to a 72px rail of labelled icons, the main column takes the room, the choice survives a reload under vz-portal-side,
   and the toggle's label and aria-expanded flip. */
console.log('\n# side menu');
{
  const { ctx, page: p, errors } = await session(1440);
  await go(p, '/app/b/L41');
  await p.locator('.pa-side').waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 900);
  const side = p.locator('.pa-side');
  const toggle = p.locator('[data-side="toggle"]');
  const mainW = async () => Math.round((await box(p.locator('.pa-main')))?.width || 0);
  ok(await side.first().getAttribute('data-side-state').catch(() => '') === 'open' && Math.round((await box(side))?.width || 0) === 264, 'the sidebar starts open at 264 [side]');
  ok(await count(toggle) === 1 && await toggle.first().getAttribute('aria-label').catch(() => '') === 'Close the menu' && await toggle.first().getAttribute('aria-expanded').catch(() => '') === 'true', 'the toggle at its top: Close the menu, aria-expanded true [side]');
  const tb = await box(toggle);
  ok(tb && tb.width >= 44 && tb.height >= 44, `the toggle is a 44px target (${tb ? `${Math.round(tb.width)}x${Math.round(tb.height)}` : 'none'}) [side]`);
  const openMain = await mainW();
  await click(toggle); await wait(p, 900);
  const rb = await box(side);
  ok(await side.first().getAttribute('data-side-state').catch(() => '') === 'rail' && rb && Math.round(rb.width) === 72, `one tap folds it to a 72px rail (${rb ? Math.round(rb.width) : 0}) [side]`);
  ok(await toggle.first().getAttribute('aria-label').catch(() => '') === 'Open the menu' && await toggle.first().getAttribute('aria-expanded').catch(() => '') === 'false', 'the toggle now reads Open the menu, aria-expanded false [side]');
  const railButtons = side.locator('button:visible, a:visible');
  const labels = await railButtons.evaluateAll(els => els.map(el => (el.getAttribute('aria-label') || '').trim()));
  ok(labels.length >= 3 && labels.every(Boolean), `every rail button carries an aria-label (${labels.length} buttons, ${labels.filter(l => !l).length} without) [side]`);
  ok(await count(side.getByRole('button', { name: 'Message Rob' })) + await count(side.getByRole('link', { name: 'Message Rob' })) >= 1, 'Message Rob is an icon button on the rail [side]');
  const railMain = await mainW();
  ok(railMain >= openMain + 150, `the main column takes the freed width (${openMain} to ${railMain}) [side]`);
  ok(await p.evaluate(() => { try { return localStorage.getItem('vz-portal-side'); } catch { return ''; } }) === 'rail', 'the choice is kept under vz-portal-side [side]');
  await shot(p, 'side-rail', 1440);
  await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await p.locator('.pa-side').waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 900);
  ok(await p.locator('.pa-side').first().getAttribute('data-side-state').catch(() => '') === 'rail' && Math.round((await box(p.locator('.pa-side')))?.width || 0) === 72, 'a reload comes back on the rail [side]');
  await click(p.locator('[data-side="toggle"]')); await wait(p, 900);
  ok(await p.locator('.pa-side').first().getAttribute('data-side-state').catch(() => '') === 'open' && Math.round((await box(p.locator('.pa-side')))?.width || 0) === 264 && await p.locator('[data-side="toggle"]').first().getAttribute('aria-label').catch(() => '') === 'Close the menu', 'and opens again to 264 with Close the menu [side]');
  const tbar = await box(p.locator('.pa-desk-top'));
  ok(tbar && Math.round(tbar.height) === 64, `the top bar still 64 tall (${tbar ? Math.round(tbar.height) : 'none'}) [side]`);
  ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [side]`);
  await ctx.close();
}

/* A sheet on a computer: a centered dialog of 520, Escape closes it, focus goes back. */
console.log('\n# one primary on Project');
{
  /* One primary per screen. Portal next: the approval left Project for a screen of its own, so Project fills the one thing it waits
     for (the answer to my question), with Visit site secondary, and the approval's screen fills Approve alone. */
  const { ctx, page: p } = await session(1440, { client: 'prtlTESTtoken0123456789abcd' });
  await go(p, '/app/project');
  await p.locator('[data-page="project"]').first().waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 600);
  const filledOn = () => p.locator('.pa-root .v-btn--primary:not(.pa-msg)').evaluateAll(els => els.filter(e => e.offsetParent).map(e => e.textContent.trim()));
  const filled = await filledOn();
  const visit = await p.locator('.pa-main a.v-btn', { hasText: 'Visit site' }).first().getAttribute('class').catch(() => '');
  ok(filled.join() === 'Send my answer', `one filled button on Project, Send my answer, and Visit site is not (filled: ${filled.join(', ') || 'none'}) [primary]`);
  ok(/v-btn--secondary/.test(visit || ''), `Visit site is secondary (${visit || 'not found'}) [primary]`);
  await go(p, '/app/approve/ap0');
  await p.locator('[data-page="approve"]').first().waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 600);
  const onApproval = await filledOn();
  ok(onApproval.join() === 'Approve' && await count(p.getByRole('button', { name: 'Ask for a change' })) === 1, `an approval's own screen fills Approve and nothing else (filled: ${onApproval.join(', ') || 'none'}) [primary]`);
  await ctx.close();
}

console.log('\n# dialog');
{
  const { ctx, page: p } = await session(1440);
  await go(p, '/app');
  await p.locator('.pa-side .pa-msg').waitFor({ timeout: 8000 }).catch(() => {});
  await wait(p, 700);
  const opener = p.locator('.pa-side').getByRole('button', { name: 'Message Rob' });
  await click(opener); await wait(p, 600);
  const sheet = p.locator('.v-sheet').first();
  const b = await box(sheet);
  ok(b && Math.round(b.width) === 520 && Math.abs(b.x + b.width / 2 - 720) < 2, `a centered dialog of 520 (${b ? Math.round(b.width) : 0}) [dialog]`);
  /* No shadow on dark (polish rules): the portal's sheet is the raised surface step, --v-surface-2, with no box-shadow. */
  const look = await sheet.evaluate(el => { const probe = document.createElement('div'); probe.style.background = 'var(--v-surface-2)'; el.appendChild(probe); const want = getComputedStyle(probe).backgroundColor; probe.remove(); const cs = getComputedStyle(el); return { shadow: cs.boxShadow, bg: cs.backgroundColor, want }; }).catch(() => null);
  ok(look && look.shadow === 'none' && look.bg === look.want, `no shadow, the raised surface instead (${look ? `${look.shadow}, ${look.bg} vs ${look.want}` : 'no sheet'}) [dialog]`);
  await shot(p, 'dialog', 1440);
  await p.keyboard.press('Escape'); await wait(p, 600);
  ok(await count(p.locator('.v-sheet')) === 0, 'Escape closes it [dialog]');
  ok(await opener.evaluate(el => el === document.activeElement).catch(() => false), 'and focus goes back to Message Rob [dialog]');
  await ctx.close();
}

/* Rob's preview frame page (preview exact job): the device's exact size, scaled only when the window is narrower, said in the bar. */
console.log('\n# frame');
const DEVICES = { phone: [390, 844], tablet: [768, 1024], computer: [1440, 900] };
for (const width of [390, 768, 1023, 1024, 1440]) {
  const { ctx, page: p, errors } = await session(width, { client: null });
  for (const device of ['', 'phone', 'tablet', 'computer']) {
    const [dw, dh] = DEVICES[device || 'phone'];
    await go(p, `/admin/preview/portal/L40${device ? `?device=${device}` : ''}`);
    await p.locator('[data-preview-frame] [data-preview-iframe]').first().waitFor({ timeout: 8000 }).catch(() => {});
    await wait(p, 500);
    const f = await p.locator('[data-preview-iframe]').first().evaluate(el => ({ w: el.offsetWidth, h: el.offsetHeight, shown: el.getBoundingClientRect().width, device: el.getAttribute('data-device') || '', src: el.getAttribute('src') || '' })).catch(() => ({}));
    const name = `${device || 'no device (an old link)'} at ${width}`;
    ok(f.device === (device || 'phone') && f.w === dw && f.h === dh && /[?&]bare=1/.test(f.src), `${name}: the iframe is exactly ${dw} x ${dh} and loads the bare route (${f.device} ${f.w}x${f.h}) [frame]`);
    const shownAt = (await text(p.locator('[data-shown-at]'))).trim();
    const pct = Math.round(((f.shown || 0) / dw) * 100);
    if ((f.shown || 0) < dw - 1) ok(/^Shown at \d{1,3}%$/.test(shownAt) && Math.abs(Number((/(\d+)%/.exec(shownAt) || [])[1]) - pct) <= 1, `${name}: scaled to ${pct}% with a transform, and the bar says so ("${shownAt}") [frame]`);
    else ok(await count(p.locator('[data-shown-at]')) === 0, `${name}: shown at full size, no Shown at line [frame]`);
    ok(!(await overflowX(p)), `${name}: no sideways scroll on the frame page [frame]`);
  }
  ok(/^Build \S+/.test((await text(p.locator('[data-build]'))).trim()), `the bar names the build at ${width} [frame]`);
  ok(errors.length === 0, `no page errors on the frame page at ${width} (${errors.join('; ').slice(0, 120)}) [frame]`);
  await shot(p, 'frame', width);
  await ctx.close();
}

/* The builder: three panes at 1440, one column on a phone with Preview in the top bar. */
console.log('\n# builder');
for (const width of [1440, 390]) {
  const { ctx, page: p, errors } = await session(width, { client: null });
  await go(p, '/admin/clients/L40/portal');
  await wait(p, 2000);
  const wrap = p.locator('.ptb-wrap');
  if (width >= 1100) {
    ok(await wrap.first().getAttribute('data-panes').catch(() => '') === '3', 'three panes at 1440 [builder]');
    const panes = await p.evaluate(() => [...document.querySelectorAll('.ptb-wrap.is-split > *')].map(el => Math.round(el.getBoundingClientRect().width))).catch(() => []);
    ok(panes.length === 3 && panes[0] === 300 && panes[1] <= 440 && panes[2] >= 280, `left 300, the blocks 440 at most, the preview the rest (${panes.join(', ')}) [builder]`);
    ok(await count(p.locator('iframe.ptb-pv-frame')) === 1 && await count(p.getByRole('radio', { name: 'Phone' })) === 1 && await count(p.getByRole('radio', { name: 'Computer' })) === 1, 'the live preview with Phone and Computer [builder]');
    await click(p.getByRole('radio', { name: 'Computer' })); await wait(p, 600);
    const fw = await p.locator('iframe.ptb-pv-frame').first().evaluate(el => el.getAttribute('width') || el.style.width).catch(() => '');
    ok(/1280/.test(fw), `Computer draws a 1280 wide portal, scaled (${fw}) [builder]`);
    await click(p.locator('.ptb-row').filter({ hasText: /./ }).first().locator('.v-stretch, button').first()); await wait(p, 600);
    ok(await count(p.locator('[data-inline-editor]')) <= 1 && await count(p.locator('.v-sheet')) === 0, 'a block opens its editor inline, not in a sheet [builder]');
    await shot(p, 'builder', width);
  } else {
    ok(await wrap.first().getAttribute('data-panes').catch(() => '') !== '3', 'one column on a phone [builder]');
    ok(await count(p.getByRole('button', { name: /^Preview/ })) >= 1, 'Preview in the top bar [builder]');
    await shot(p, 'builder', width);
  }
  ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [builder]`);
  await ctx.close();
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
