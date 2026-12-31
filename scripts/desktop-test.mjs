#!/usr/bin/env node
/* The computer uses its room (desktop job, Part 5): at 1440 and 1280, on every list, board and dashboard page, over the made up book of
 * clients in desk-fixtures.mjs:
 *   width     what the page draws is at least 85 percent of the main column wide
 *   names     no client's name is cut while its row has room: a name that is cut must already be on two lines with nothing free beside it
 *   sideways  the window never scrolls sideways, and nothing on the page threw
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/desktop-test.mjs
 *   DESKTOP_ONLY=clients,deals   some pages only; DESKTOP_WIDTHS=1440   one width; AUDIT_VERBOSE=1 prints every line */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes } from './audit-fixtures.mjs';
import { deskRoutes, deskLeads } from './desk-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHARE = 0.85;
const PAGES = { home: '/', today: '/tasks', clients: '/clients', table: '/clients', overview: '/calls', leads: '/calls?section=leads', triage: '/calls?section=triage', lists: '/calls?section=lists', deals: '/deals', calendar: '/calendar', projects: '/projects', docs: '/docs', invoices: '/invoices', quotes: '/quotes', drafts: '/drafts', orders: '/orders', concepts: '/concepts', reviews: '/reviews', requests: '/requests', submissions: '/submissions', analytics: '/analytics', stickies: '/stickies' };
const only = (process.env.DESKTOP_ONLY || '').split(',').filter(Boolean);
const widths = (process.env.DESKTOP_WIDTHS || '1440,1280').split(',').map(Number);
const names = deskLeads().map(l => l.business);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };

const measure = (known) => {
  const main = document.querySelector('.sh-content'); const box = main.getBoundingClientRect();
  const seen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  let l = Infinity; let r = -Infinity;
  /* Inside the page's own content (or its split) when it has one, so a row of tabs over a narrow page does not count as using the room. */
  const own = main.querySelectorAll('.lay-content *, .v-split *');
  for (const e of own.length ? own : main.querySelectorAll('*')) {
    if (!seen(e) || (!e.children.length ? !e.textContent.trim() && !['IMG', 'INPUT', 'svg'].includes(e.tagName) : getComputedStyle(e).borderTopWidth === '0px' && getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)')) continue;
    const b = e.getBoundingClientRect(); if (b.width > box.width - 2) continue; l = Math.min(l, Math.max(b.left, box.left)); r = Math.max(r, Math.min(b.right, box.right));
  }
  const cut = [];
  for (const e of main.querySelectorAll('*')) {
    const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!own || !known.includes(own) || !seen(e)) continue;
    /* The element that does the cutting: this one, or the nearest parent that hides what runs over. */
    let c = e; while (c && c !== main && getComputedStyle(c).overflowX === 'visible') c = c.parentElement;
    const range = document.createRange(); range.selectNodeContents(e); const text = range.getBoundingClientRect(); const lines = new Set([...range.getClientRects()].map(x => Math.round(x.top))).size;
    /* A name under the fold of the page's own scroller is not cut: it is scrolled to. What cuts sideways still counts there. */
    const scrolls = c && c !== e && /auto|scroll/.test(getComputedStyle(c).overflowY);
    const isCut = c && c !== main && (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 2) && (text.right > c.getBoundingClientRect().right + 1 || (!scrolls && text.bottom > c.getBoundingClientRect().bottom + 2) || e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2);
    if (!isCut) continue;
    const row = e.closest('tr, li, article, [role="row"], [role="listitem"], .v-card, .v-list-row') || e.parentElement; const rb = row.getBoundingClientRect(); const nb = (c.contains(row) ? e : c).getBoundingClientRect();
    const next = [...row.querySelectorAll('*')].filter(x => !x.contains(e) && !e.contains(x) && seen(x) && x.children.length === 0).map(x => x.getBoundingClientRect()).filter(b => b.left >= nb.right - 1 && b.top < nb.bottom && b.bottom > nb.top).map(b => b.left);
    const room = Math.round(Math.min(rb.right, ...next) - nb.right);
    if (lines < 2 || room > 24) cut.push(`"${own.slice(0, 28)}" on ${lines} line${lines === 1 ? '' : 's'} with ${room}px free`);
  }
  return { share: (r - l) / box.width, cut: [...new Set(cut)], sideways: document.documentElement.scrollWidth > innerWidth };
};

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const jobs = widths.flatMap(w => Object.entries(PAGES).filter(([id]) => !only.length || only.includes(id)).map(([id, path]) => ({ w, id, path })));
await Promise.all([0, 1, 2].map(async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const { w, id, path } = j; const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });
    await ctx.addInitScript(clockInit); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
    await mockRoutes(page, { session: true }); await deskRoutes(page);
    await page.goto(`${BASE}/admin${path}`); await page.waitForSelector('.sh-content', { timeout: 15000 });
    if (id === 'table') await page.getByRole('main').getByText('Table', { exact: true }).first().click().catch(() => {});
    await page.waitForFunction(() => !document.querySelector('.sh-content .v-skel, .sh-content [aria-busy="true"]'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(700);
    const m = await page.evaluate(measure, names);
    ok(m.share >= SHARE, `${w} ${id}: the page uses ${Math.round(m.share * 100)}% of the main column`);
    ok(!m.cut.length, `${w} ${id}: no name is cut while its row has room${m.cut.length ? `: ${m.cut.slice(0, 4).join('; ')}` : ''}`);
    ok(!m.sideways && !errs.length, `${w} ${id}: nothing scrolls sideways and nothing threw${errs.length ? `: ${errs[0]}` : ''}`);
    await ctx.close();
  }
}));
await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
