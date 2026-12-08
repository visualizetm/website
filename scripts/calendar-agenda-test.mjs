#!/usr/bin/env node
/* The Calendar on a phone (Less Clutter; it was prompt 3 of 3's agenda): two views and no more, Agenda and Month. Agenda is the week strip
 * of seven day buttons over the chosen day's list; each row is the time with a dot in its kind's colour, the title, the kind and the business;
 * nothing on the page is under 13px; a strip tap shows that day; the kinds are a Filter sheet behind the top bar's Filter, never a chip wall;
 * the view is remembered. A computer still opens on Week, offers Agenda, and its kinds are the same sheet behind a Filter button.
 *   AUDIT_BASE=http://127.0.0.1:4331 PW_CHROME=/opt/pw-browsers/chromium node scripts/calendar-agenda-test.mjs */
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
async function session(width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page, {});
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const tiny = (page) => page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('.cal-page *')) {
    if (el.closest('.v-stretch, .v-sr-only')) continue;
    if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 13) out.push(`${el.className || el.tagName}:${fs}`);
  }
  return out;
});
{
  console.log('── 390px ──');
  const S = await session(390); const p = S.page;
  await p.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.cal-ag-day, .cal-page .v-empty, .cal-strip', { timeout: 8000 });
  ok(await p.getByRole('radio', { name: 'Agenda', exact: true }).getAttribute('aria-checked') === 'true', 'a phone opens on the Agenda');
  const opts = await p.$$eval('[aria-label="View"] [role="radio"]', els => els.map(e => e.textContent.trim()));
  ok(opts.join() === 'Agenda,Month', `the views are Agenda and Month and nothing else (${opts.join(', ')})`);
  ok(await p.locator('.cal-strip-day').count() === 7, 'the week strip of seven day buttons is there');
  ok(await p.locator('.cal-page .v-chip').count() === 0 && await p.locator('.cal-filters').count() === 0, 'no chip wall: the kinds are not on the page');
  /* The strip's day: pick the first day of the week that has something, so the list is not empty whatever today is. */
  const busy = await p.$$eval('.cal-strip-day', els => els.findIndex(e => e.querySelector('.cal-dot')));
  if (busy >= 0) { await p.locator('.cal-strip-day').nth(busy).click(); await p.waitForTimeout(300); }
  ok(busy >= 0 && await p.locator('.cal-strip-day').nth(busy).getAttribute('aria-pressed') === 'true', 'a strip tap selects that day');
  const days = await p.$$eval('.cal-ag-day:not(.cal-ag-day--late)', els => els.map(e => e.querySelector('.cal-ag-h').textContent));
  ok(days.length === 1, `the agenda is that one day (${days.join(' | ').slice(0, 80)})`);
  const row = p.locator('.cal-ag-day:not(.cal-ag-day--late) .cal-row--agenda').first();
  ok(await row.count() === 1 && /\d{1,2}:\d{2}|All day/.test(await row.locator('.cal-ag-time').textContent()), `a row starts with its time (${(await row.locator('.cal-ag-time').textContent()).trim()})`);
  const sub = (await row.textContent()) || '';
  ok(/Meeting|Callback|Calendly|New leads|Bill|Final payment|Post|Ad/.test(sub), `and names its kind (${sub.slice(0, 80)})`);
  const dot = await row.locator('.cal-ag-dot').evaluate(e => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: r.width, bg: cs.backgroundColor, radius: cs.borderRadius }; });
  ok(dot.w >= 6 && dot.bg !== 'rgba(0, 0, 0, 0)' && await row.evaluate(e => getComputedStyle(e).borderLeftWidth) === '0px', `a row carries its kind as a coloured dot, not an edge (${dot.w}px ${dot.bg})`);
  ok(await row.evaluate(e => { const cs = getComputedStyle(e); return cs.borderTopLeftRadius === '0px' && (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent'); }), 'the rows are flat (no card)');
  const small = await tiny(p);
  ok(small.length === 0, `every word on the page is 13px or more (${small.slice(0, 4).join(', ') || 'none under'})`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
  ok(await p.$$eval('.cal-ag-day .cal-row--agenda', els => els.every(e => e.getBoundingClientRect().height >= 44)), 'every row is a 44px target');
  /* The kinds: one Filter sheet behind the top bar's Filter. */
  const all = await p.locator('.cal-ag-day:not(.cal-ag-day--late) .cal-row--agenda').count();
  const kind = await row.getAttribute('data-kind');
  await p.locator('.sh-top [data-action="filter"]').click(); await p.waitForTimeout(450);
  ok(await p.locator('.v-fsheet [data-opt^="kind:"]').count() >= 6, 'the Filter sheet lists the kinds');
  const other = await p.$$eval('.v-fsheet [data-opt^="kind:"]', (els, k) => els.map(e => e.getAttribute('data-opt').slice(5)).find(x => x !== k && !(k === 'planfinal' && x === 'bill')), kind);
  await p.locator(`[data-opt="kind:${other}"]`).click(); await p.waitForTimeout(200);
  await p.locator('.v-fsheet-show').click(); await p.waitForTimeout(450);
  ok(await p.locator(`.cal-ag-day:not(.cal-ag-day--late) .cal-row--agenda[data-kind="${kind}"]`).count() === 0 && /1 on/.test(await p.locator('.sh-top [data-action="filter"]').getAttribute('aria-label')), `choosing ${other} hides the ${kind} rows and the Filter button says one is on`);
  await p.locator('.sh-top [data-action="filter"]').click(); await p.waitForTimeout(450);
  await p.locator('.v-fsheet-clear').click(); await p.waitForTimeout(200); await p.locator('.v-fsheet-show').click(); await p.waitForTimeout(450);
  ok(await p.locator('.cal-ag-day:not(.cal-ag-day--late) .cal-row--agenda').count() === all, 'Clear brings the day back');
  /* Month, remembered; a day in it opens its agenda. */
  await p.getByRole('radio', { name: 'Month', exact: true }).click(); await p.waitForSelector('.cal-month');
  ok(await p.evaluate(() => localStorage.getItem('vz_cal_view')) === '"month"', 'Month shows and the choice is remembered');
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('.cal-month');
  ok(!!(await p.$('.cal-month')), 'and kept after a reload');
  await p.locator('.cal-month-day:not(.is-other)').first().click(); await p.waitForTimeout(400);
  ok(await p.locator('.cal-strip').count() === 1 && await p.getByRole('radio', { name: 'Agenda', exact: true }).getAttribute('aria-checked') === 'true', 'a day in the month opens its agenda');
  const before = (await p.locator('.cal-nav-title').textContent()).trim();
  await p.locator('[aria-label="Next"]').click(); await p.waitForTimeout(200);
  ok((await p.locator('.cal-nav-title').textContent()).trim() !== before, 'Next moves a week');
  ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 80)})`);
  await S.ctx.close();
}
{
  console.log('── 1280px ──');
  const S = await session(1280); const p = S.page;
  await p.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.cal-week', { timeout: 8000 });
  ok(await p.getByRole('radio', { name: 'Week', exact: true }).getAttribute('aria-checked') === 'true', 'a computer still opens on Week');
  await p.getByRole('radio', { name: 'Agenda', exact: true }).click(); await p.waitForTimeout(300);
  ok(await p.locator('.cal-ag-day, .cal-page .v-empty').count() >= 1, 'and offers the Agenda');
  ok(await p.locator('.cal-page .v-chip').count() === 0 && await p.locator('.cal-filter').count() === 1, 'no chip wall on a computer either: one Filter button');
  await p.locator('.cal-filter').click(); await p.waitForTimeout(450);
  ok(await p.locator('.v-fsheet [data-opt^="kind:"]').count() >= 6, 'which opens the same Filter sheet');
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);
  const small = await tiny(p);
  ok(small.length === 0, `every word is 13px or more (${small.slice(0, 4).join(', ') || 'none under'})`);
  ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 80)})`);
  await S.ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nAll agenda checks pass.');
process.exit(fails ? 1 : 0);
