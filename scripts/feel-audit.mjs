/* Feel audit (Prompt 14). Walks every admin screen and state the layout audit
 * knows and records, per state and width:
 *
 *   skeleton  a forced loading state (?loading=1) renders a skeleton in the region
 *   fit       the skeleton's outermost blocks sit where the loaded blocks sit:
 *             blocks are grouped into rows by top edge; every row above the fold
 *             must start within 4px of its loaded row (top and left), and blocks
 *             200px or wider must also match in width. Text line skeletons under
 *             40px tall are not blocks (loaded text is not measured either), and
 *             chip widths are data driven, so narrow controls compare position only.
 *   entrance  the loaded state arrives through Stagger, Reveal, or a row entrance
 *   empty     an EmptyState renders when the screen's resource is empty
 *   error     an ErrorState renders when the screen's resource answers 500
 *   cls       cumulative layout shift while real data lands over the skeleton
 *
 * Same Playwright setup and fixtures as the layout audit (scripts/audit-fixtures.mjs).
 *
 *   npx vite build && npx vite preview --port 4330 &
 *   node scripts/feel-audit.mjs
 *   AUDIT_WIDTHS=390,1280 AUDIT_THEME=both AUDIT_MOTION=both node scripts/feel-audit.mjs
 *   AUDIT_ONLY=calendar node scripts/feel-audit.mjs          # one screen group
 *   AUDIT_OUT=/tmp/feel.json node scripts/feel-audit.mjs     # save the tables as JSON
 *   node scripts/feel-audit.mjs --boot                       # time to first shell paint, throttled
 *   AUDIT_CLOCK=real node scripts/feel-audit.mjs             # the real clock (default: today at 15:00 UTC, scripts/audit-clock.mjs)
 *
 * Exits 1 when any expected check is missing, so it can gate a build.
 */
import { CLOCK_LABEL, clockInit } from './audit-clock.mjs'; // first: the fixtures date everything from the pinned clock
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { mockRoutes, appSignIn } from './audit-fixtures.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const WIDTHS = process.env.AUDIT_WIDTHS ? process.env.AUDIT_WIDTHS.split(',').map(Number) : [390, 1280];
const THEMES = process.env.AUDIT_THEME === 'both' ? ['dark', 'light'] : [process.env.AUDIT_THEME || 'dark'];
const MOTIONS = process.env.AUDIT_MOTION === 'both' ? ['normal', 'reduce'] : [process.env.AUDIT_MOTION || 'normal'];
const ONLY = process.env.AUDIT_ONLY || '';
const OUT = process.env.AUDIT_OUT || '';
const BOOT = process.argv.includes('--boot');
console.log(`feel audit on ${CLOCK_LABEL}`);
const BOXES = !!process.env.AUDIT_BOXES; // print the skeleton and loaded block lists per state, for tuning skeletons
const FIT_PX = 4;
const VIEW_H = 844;

import { SCREENS } from './audit-screens.mjs';

/* Outermost blocks in a region: what a skeleton has to line up with. */
const BLOCKS = '.v-card, .lc, .v-lrow, .v-table-wrap, .v-section-head, .ld-col, .cal-strip, .cal-week, .cal-month, .cc-head, .v-tabs, .v-seg, .v-chip, .v-skel, .v-btn, .v-field, .v-empty, .v-error, .rc-head, .rc-next, .rc-facts, .cc-preview, .sh-side-label, .v-toggle, .ds-sec, .ds-hero, .pn-opt, .pn-summary, .cl-tile, .cl-card, .cl-lk-head, .v-fbar-box, .ps-pics, .hm-recent-row, .nh-brief-late, .tr-row, .nh-skel-row, .an-hero, .an-six';
const ENTRANCE = '.v-stagger, .v-reveal, [data-v-enter]';

async function measure(page, region) {
  return page.evaluate(([region, BLOCKS, VIEW_H]) => {
    const root = document.querySelector(region);
    if (!root) return null;
    const all = [...root.querySelectorAll(BLOCKS)].filter(el => !el.parentElement?.closest(BLOCKS) || !root.contains(el.parentElement.closest(BLOCKS)));
    const boxes = all.filter(el => !(el.classList.contains('v-skel') && el.getBoundingClientRect().height < 40)).map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0 && r.top < VIEW_H && r.bottom > 0)
      .map(r => ({ l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }))
      .sort((a, b) => (a.t - b.t) || (a.l - b.l));
    return boxes;
  }, [region, BLOCKS, VIEW_H]);
}
async function count(page, region, sel) {
  return page.evaluate(([region, sel]) => { const root = document.querySelector(region); return root ? root.querySelectorAll(sel).length + (root.matches(sel) ? 1 : 0) : -1; }, [region, sel]);
}
const rowsOf = (boxes) => { const rows = []; for (const b of boxes) { const r = rows[rows.length - 1]; if (r && Math.abs(r.t - b.t) <= FIT_PX) r.items.push(b); else rows.push({ t: b.t, l: b.l, items: [b] }); } return rows; };
function fit(skel, loaded) {
  if (!skel?.length || !loaded?.length) return { ok: false, text: skel ? 'no blocks' : 'no region' };
  const a = rowsOf(skel); const b = rowsOf(loaded);
  const n = Math.min(a.length, b.length);
  let worst = 0; let at = -1;
  for (let i = 0; i < n; i++) {
    let d = Math.max(Math.abs(a[i].t - b[i].t), Math.abs(a[i].l - b[i].l));
    const wide = (r) => r.items.filter(x => x.w >= 200);
    const wa = wide(a[i]); const wb = wide(b[i]);
    for (let j = 0; j < Math.min(wa.length, wb.length); j++) d = Math.max(d, Math.abs(wa[j].w - wb[j].w));
    if (d > worst) { worst = d; at = i; }
  }
  const ok = worst <= FIT_PX;
  return { ok, text: ok ? `ok (${n} rows)` : `off ${worst}px at row ${at + 1} of ${n}` + (a.length !== b.length ? `, ${a.length} vs ${b.length} rows` : '') };
}
const url = (s, extra = '') => `${BASE}${s.path}${s.path.includes('?') ? '&' : '?'}${[s.open ? `open=${s.open}` : '', extra].filter(Boolean).join('&')}`.replace(/\?$/, '');

async function settle(page, region, ms = 900) {
  // Screens are lazy chunks (Prompt 15): the region appears once the chunk has rendered, then the skeleton leaves.
  await page.waitForSelector(region, { timeout: 8000 }).catch(() => {});
  await page.waitForFunction((r) => { const el = document.querySelector(r); return !!el && !el.querySelector('.v-skel'); }, region, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(ms);
}
const waitRegion = (page, region) => page.waitForSelector(region, { timeout: 6000 }).catch(() => {});

/* An overlay (a sheet, a modal, a dialog, a menu) holds what the screen under it already loaded: it has no request of its own, so a forced loading
   state has nothing to draw. Its region is the dialog (or the menu), which carries its label; what is checked is that it enters (data-v-enter) and fits. */
const isOverlay = (region) => typeof region === 'string' && /\.v-sheet|\.v-modal|\[role="dialog"\]|\[role="menu"\]/.test(region);
async function runState(ctx, s0, width, theme, motion) {
  const region0 = typeof s0.region === 'function' ? s0.region(width) : (s0.region || '.sh-content');
  const s = isOverlay(region0) ? { ...s0, static: true } : s0;
  const region = region0;
  const row = { id: s.id, screen: s.screen, state: s.label, width, theme, motion, skeleton: 'n/a', fit: 'n/a', entrance: 'n/a', empty: 'n/a', error: 'n/a', cls: 'n/a', gaps: [] };
  const page = await ctx.newPage();
  await page.addInitScript(([theme, motion]) => {
    try { localStorage.setItem('vz_theme', theme); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); else localStorage.removeItem('vz_motion'); } catch {}
    window.__cls = 0;
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  }, [theme, motion]);
  const goto = (u) => page.goto(u, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});

  /* Boot: what paints before the bundle answers. */
  if (s.boot) {
    await mockRoutes(page, { session: 'hang' });
    await page.addInitScript((hint) => { try { if (hint === 'authed') localStorage.setItem('vz_boot', '1'); else localStorage.removeItem('vz_boot'); } catch {} }, s.boot);
    await goto(url(s));
    await page.waitForTimeout(400);
    const frame = await page.evaluate(() => ({ frame: !!document.querySelector('.vz-boot, .sh-root'), skel: document.querySelectorAll('.v-skel, .vz-skel').length, blank: !document.querySelector('#root')?.children.length, login: !!document.querySelector('.vz-boot--login, .aa-login') }));
    row.skeleton = frame.frame && frame.skel ? `yes (${frame.skel} blocks)` : frame.blank ? 'BLANK GROUND' : 'no';
    row.entrance = s.boot === 'fresh' ? (frame.login ? 'login frame' : 'no login frame') : 'n/a';
    if (!(frame.frame && frame.skel)) row.gaps.push('skeleton');
    await page.close();
    return row;
  }

  /* Static screens: no forced loading, no resource. */
  if (!s.static) {
    // A. forced loading
    await mockRoutes(page, { delay: 0 });
    if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
    await goto(url(s, 'loading=1'));
    await waitRegion(page, region);
    await page.waitForTimeout(700);
    if (s.act && !s.open) await s.act(page, width).catch(() => {});
    if (s.act && !s.open) await page.waitForTimeout(500);
    const skelCount = await count(page, region, '.v-skel');
    row.skeleton = skelCount > 0 ? `yes (${skelCount})` : skelCount === -1 ? 'no region' : 'no';
    if (skelCount <= 0) row.gaps.push('skeleton');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }

  // B. real load with a 400ms server, measures CLS and entrance
  await mockRoutes(page, { delay: s.static ? 0 : 400, session: s.session === false ? false : true });
  if (s.client !== undefined) await appSignIn(page, s.client, BASE); // the client app: signed in as the entry's fixture client, or out
  if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
  await page.evaluate(() => { window.__cls = 0; });
  await goto(url(s));
  if (s.act) { await page.waitForSelector('.sh-content .v-card, .sh-content .lc, .sh-content .v-lrow, .sh-content .v-tr, .sh-content .v-empty, .sh-content .v-error', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(s.open ? 900 : 700); await s.act(page, width).catch(() => {}); }
  await settle(page, region);
  const entrance = await count(page, region, ENTRANCE);
  const cls = await page.evaluate(() => Math.round((window.__cls || 0) * 1000) / 1000);
  row.entrance = entrance > 0 ? `yes (${entrance})` : entrance === -1 ? 'no region' : 'no';
  if (entrance <= 0) row.gaps.push('entrance');
  row.cls = String(cls);
  if (cls > 0.1) row.gaps.push('cls');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  if (!s.static && s.resource) {
    // C. empty resource
    if (!s.noEmpty && !s.detail) {
      await mockRoutes(page, { empty: [s.resource, ...(s.resource === 'leads' ? ['calendly', 'projects'] : []), ...(s.emptyAlso || [])] });
      if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
      await goto(url(s));
      if (s.act) { await page.waitForTimeout(700); await s.act(page, width).catch(() => {}); }
      await settle(page, region, 500);
      const n = await count(page, region, '.v-empty');
      row.empty = n > 0 ? 'yes' : n === -1 ? 'no region' : 'no';
      if (n <= 0) row.gaps.push('empty');
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
    // D. failing resource
    if (!s.noError && !s.detail) {
      await mockRoutes(page, { fail: [s.resource] });
      if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
      await goto(url(s));
      if (s.act) { await page.waitForTimeout(700); await s.act(page, width).catch(() => {}); }
      await settle(page, region, 500);
      const n = await count(page, region, '.v-error');
      row.error = n > 0 ? 'yes' : n === -1 ? 'no region' : 'no';
      if (n <= 0) row.gaps.push('error');
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
  await page.close();
  return row;
}

/* The fit check needs the skeleton boxes and the loaded boxes from two clean
 * loads, so it wraps runState with its own two passes. */
async function runStateWithFit(ctx, s0, width, theme, motion) {
  const region = typeof s0.region === 'function' ? s0.region(width) : (s0.region || '.sh-content');
  const s = isOverlay(region) ? { ...s0, static: true } : s0;
  let skelBlocks = null;
  if (!s.static && !s.boot) {
    const page = await ctx.newPage();
    await page.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); else localStorage.removeItem('vz_motion'); } catch {} }, [theme, motion]);
    await mockRoutes(page);
    const goto = (u) => page.goto(u, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
    await goto(url(s, 'loading=1'));
    await waitRegion(page, region);
    await page.waitForTimeout(700);
    if (s.act && !s.open) { await s.act(page, width).catch(() => {}); await page.waitForTimeout(500); }
    skelBlocks = (await count(page, region, '.v-skel')) > 0 ? await measure(page, region) : null;
    await page.close();
  }
  const row = await runState(ctx, s, width, theme, motion);
  if (!s.static && !s.boot) {
    const page = await ctx.newPage();
    await page.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); else localStorage.removeItem('vz_motion'); } catch {} }, [theme, motion]);
    await mockRoutes(page);
    const goto = (u) => page.goto(u, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, width); }
    await goto(url(s));
    if (s.act) { await page.waitForTimeout(s.open ? 900 : 700); await s.act(page, width).catch(() => {}); }
    await settle(page, region);
    const loaded = await measure(page, region);
    if (BOXES) { const fmt = (b) => (b || []).map(x => `${x.l},${x.t} ${x.w}x${x.h}`).join(' | '); console.log(`    boxes ${s.id}@${width} skeleton: ${fmt(skelBlocks)}\n    boxes ${s.id}@${width} loaded:   ${fmt(loaded)}`); }
    const f = fit(skelBlocks, loaded);
    // noFit: the loaded state scrolls into a tab/section past what the
    // generic list/detail skeleton (rendered before any such navigation is
    // possible) can represent, so a position mismatch there is expected,
    // not a real gap.
    row.fit = skelBlocks ? (s.noFit ? 'n/a (scrolled state)' : f.text) : 'n/a';
    if (skelBlocks && !f.ok && !s.noFit) row.gaps.push('fit');
    await page.close();
  }
  return row;
}

/* Boot timing on a throttled network: when does the shell frame first paint? */
async function bootTiming(browser) {
  const results = [];
  for (const hint of ['authed', 'fresh']) {
    for (const throttle of [true, false]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: VIEW_H }, hasTouch: true, serviceWorkers: 'block' }); await ctx.addInitScript(clockInit);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      if (throttle) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
      await page.addInitScript((hint) => {
        try { if (hint === 'authed') localStorage.setItem('vz_boot', '1'); else localStorage.removeItem('vz_boot'); } catch {}
        window.__frameAt = null; window.__shellAt = null;
        const mo = new MutationObserver(() => {
          if (window.__frameAt == null && document.querySelector('.vz-boot')) window.__frameAt = performance.now();
          if (window.__shellAt == null && document.querySelector('.sh-root, .aa-login')) window.__shellAt = performance.now();
        });
        mo.observe(document, { childList: true, subtree: true });
      }, hint);
      await mockRoutes(page, { delay: 300 });
      await page.goto(`${BASE}/admin`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(2500);
      const t = await page.evaluate(() => {
        const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
        const fp = performance.getEntriesByName('first-paint')[0]?.startTime;
        const nav = performance.getEntriesByType('navigation')[0];
        return { frameAt: window.__frameAt, shellAt: window.__shellAt, fcp, fp, domContentLoaded: nav?.domContentLoadedEventStart, load: nav?.loadEventStart };
      });
      const r = (v) => (v == null ? 'never' : `${Math.round(v)}ms`);
      results.push({ hint, throttle, ...t });
      console.log(`  boot ${hint.padEnd(6)} ${throttle ? 'throttled (1.6Mbps, 150ms)' : 'unthrottled            '}  frame ${r(t.frameAt)}  first paint ${r(t.fp)}  FCP ${r(t.fcp)}  React shell ${r(t.shellAt)}  DCL ${r(t.domContentLoaded)}  load ${r(t.load)}`);
      await ctx.close();
    }
  }
  return results;
}

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
if (BOOT) {
  console.log('Boot timing');
  const r = await bootTiming(browser);
  if (OUT) writeFileSync(OUT, JSON.stringify(r, null, 2));
  await browser.close();
  process.exit(0);
}

const rows = [];
for (const theme of THEMES) for (const motion of MOTIONS) for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: VIEW_H }, hasTouch: width < 500, reducedMotion: motion === 'reduce' ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  await ctx.addInitScript(clockInit);
  for (const s of SCREENS) {
    if (ONLY && !s.id.startsWith(ONLY)) continue;
    if (s.marketing && !s.feel) continue; // its own layout-audit.mjs walk covers it (see audit-screens.mjs); the client app's own screens (feel: true) are walked here too
    if (s.minWidth && width < s.minWidth) continue;
    if (s.maxWidth && width > s.maxWidth) continue;
    const row = await runStateWithFit(ctx, s, width, theme, motion);
    rows.push(row);
    const flag = row.gaps.length ? `GAP ${row.gaps.join(',')}` : 'ok ';
    console.log(`  ${flag.padEnd(22)} [${width}px ${theme} ${motion}] ${s.screen}: ${s.label}  skeleton=${row.skeleton} fit=${row.fit} entrance=${row.entrance} empty=${row.empty} error=${row.error} cls=${row.cls}`);
  }
  await ctx.close();
}
await browser.close();

/* One table per screen. */
const screens = [...new Set(rows.map(r => r.screen))];
let md = '';
for (const sc of screens) {
  md += `\n### ${sc}\n\n| State | Width | Theme | Motion | Skeleton | Fit | Entrance | Empty | Error | CLS |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const r of rows.filter(r => r.screen === sc)) md += `| ${r.state} | ${r.width} | ${r.theme} | ${r.motion} | ${r.skeleton} | ${r.fit} | ${r.entrance} | ${r.empty} | ${r.error} | ${r.cls} |\n`;
}
const gaps = rows.reduce((n, r) => n + r.gaps.length, 0);
const byKind = {};
for (const r of rows) for (const g of r.gaps) byKind[g] = (byKind[g] || 0) + 1;
md += `\nRows: ${rows.length}. Gaps: ${gaps}${gaps ? ` (${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}.\n`;
console.log(md);
if (OUT) writeFileSync(OUT, JSON.stringify({ rows, md }, null, 2));
process.exit(gaps ? 1 : 0);
