/* Screenshots for a build report at 390 (planner dashboard and task system):
 * the admin Tasks screen (the overview and a checklist step), Next up, the
 * planner editor's ideas inbox and its ad editor, and the client's app
 * (Home, Posts, its review, a post, a video post, the ads, an ad, the ideas,
 * the idea sheet). Mocked APIs through audit-fixtures, so it runs anywhere.
 *
 *   npx vite preview --port 4330 &
 *   SHOTS_OUT=/tmp/shots node scripts/report-shots.mjs
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn } from './audit-fixtures.mjs';
import { SCREENS } from './audit-screens.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const OUT = process.env.SHOTS_OUT || 'report-shots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: 'dark' });
const page = await ctx.newPage();
await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_leads_view', JSON.stringify('list')); } catch {} });
await mockRoutes(page, {});
const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: join(OUT, `${name}.png`) }); console.log(`  ${name}.png`); };
const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(900); };
const click = async (sel) => { await page.locator(sel).first().click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(500); };

await go('/admin/clients/L11/tasks'); await shot('admin-tasks');
await click('.tk-body .v-stretch'); await shot('admin-tasks-checklist');
await click('.tk-add'); await shot('admin-tasks-quick-add');
await go('/admin'); await shot('admin-next-up');
await go('/admin/clients/L11/planner?ideas=1'); await shot('admin-ideas-inbox');
await go('/admin/clients/L11/planner');
await page.locator('.pb-card').filter({ hasText: 'October interior offer' }).first().locator('.v-stretch').click({ timeout: 4000 }).catch(() => {});
await page.waitForTimeout(700); await shot('admin-planner-ad-sheet');
await page.locator('.v-sheet').evaluate(el => { const b = el.querySelector('.v-sheet-body, .v-sheet-scroll') || el; b.scrollTop = 900; }).catch(() => {});
await shot('admin-planner-ad-section');

/* The client's side: each picture is one of the audits' own states (scripts/audit-screens.mjs), so its path, its taps and the proof that
 * it got there are kept in one place. Posts, its review, a post, the ads and the ideas are pages of their portal; the planner's old
 * links (/planner/<token>, ?tab=ads) land on them. */
const CLIENT = [['client-home', 'mkt-portal'], ['client-posts', 'mkt-portal-posts'], ['client-review', 'mkt-portal-posts-review'], ['client-post-detail', 'mkt-portal-post'], ['client-post-detail-video', 'mkt-portal-post-later'],
  ['client-ads', 'mkt-portal-posts-ads'], ['client-ad-detail-image', 'mkt-portal-post-ad'], ['client-ideas', 'mkt-portal-posts-ideas'], ['client-suggest-sheet', 'mkt-portal-posts-suggest']];
let missed = 0;
for (const [name, id] of CLIENT) {
  const s = SCREENS.find(x => x.id === id); if (!s) { missed++; console.log(`  ${name}: no state called ${id}`); continue; }
  await appSignIn(page, s.client, BASE); await go(s.path);
  const miss = s.act ? await s.act(page, 390).then(() => '', (e) => String(e?.message || e).split('\n')[0]) : '';
  if (miss) { missed++; console.log(`  ${miss}`); }
  await shot(name);
}

await browser.close();
console.log(`report shots in ${OUT}`);
process.exit(missed ? 1 : 0);
