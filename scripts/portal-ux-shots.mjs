#!/usr/bin/env node
/* Portal UX fixes: the report's screenshots at 390 and 1440 (reports/portal-ux-shots/): Main, a business Home, Collected, the
 * share page's PIN step and its done page, on the audit fixtures (mock routes, no live data).
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-ux-shots.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn } from './audit-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const OUT = path.resolve(new URL('..', import.meta.url).pathname, 'reports/portal-ux-shots');
const ACCT = 'prtlACCTtoken0123456789abcd';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined });
const settle = async (p) => { await p.waitForTimeout(900); await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 1500))])).catch(() => {}); };
let n = 0;
for (const width of [390, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, deviceScaleFactor: 2, hasTouch: width < 500, serviceWorkers: 'block' });
  const shot = async (p, name, full = true) => { await p.screenshot({ path: path.join(OUT, `${width}-${name}.png`), fullPage: full }); n++; console.log(`  ${width}-${name}.png`); };
  const open = async (token, url) => { const p = await ctx.newPage(); await p.addInitScript(() => { try { localStorage.setItem('vz_boot', '1'); } catch { /* storage off */ } }); await mockRoutes(p); await appSignIn(p, token, BASE); await p.goto(BASE + url, { waitUntil: 'domcontentloaded' }); await settle(p); return p; };
  let p = await open(ACCT, '/app'); await p.waitForSelector('.pa-root [data-block="needs"]', { timeout: 8000 }).catch(() => {}); await settle(p); await shot(p, 'main'); await p.close();
  p = await open(ACCT, '/app/b/L41'); await p.waitForSelector('[data-block="team-link"]', { timeout: 8000 }).catch(() => {}); await settle(p); await shot(p, 'business-home');
  await p.locator('[data-collect="true"]').first().scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(500); await shot(p, 'collected', false); await p.close();
  p = await open('', '/app/f/shrTESTlegacyTestimon1'); await p.waitForSelector('#sh-pin-input', { timeout: 8000 }).catch(() => {}); await settle(p); await shot(p, 'share-pin'); await p.close();
  p = await open('', '/app/f/shrTESTnoPinRequired01');
  await p.getByLabel('Your name').fill('Dana').catch(() => {}); await p.getByLabel(/Name or initials/).fill('Dana').catch(() => {}); await p.getByLabel(/What changed/).fill('My load got there a day early.').catch(() => {}); await p.getByLabel(/Yes, okay to post/).check().catch(() => {});
  await p.getByRole('button', { name: /^Send to/ }).click().catch(() => {}); await p.waitForSelector('[data-action="another"]', { timeout: 8000 }).catch(() => {}); await settle(p); await shot(p, 'share-sent');
  await p.getByRole('button', { name: "I'm done" }).click().catch(() => {}); await settle(p); await shot(p, 'share-done'); await p.close();
  await ctx.close();
}
await browser.close();
console.log(`${n} screenshots in reports/portal-ux-shots/`);
