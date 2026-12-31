#!/usr/bin/env node
/* Client logo tiles in a browser (docs/CLIENT-LOGO-TILES-PROMPT.md, part 2): every tile the same, only the logo changes.
 * Nine clients carry files shaped like the real ones: a round badge to the edges, one with empty space round it, a mark to the
 * edges, a mark on its own #121212, a wide wordmark, a tall mark, an SVG (its only link is brand.logoLink), one that fails, and
 * none. Cloudinary is answered here: a trimmed link gets the file without its empty space, the plain one gets it whole, and one
 * trimmed link fails, so its original is used.
 *   the grid (320, 390, 430) and the Table view (1280)
 *     one tile        the same width, height, ground, border and radius for all nine, with a logo or without
 *     whole           every logo sits inside its tile, centered, with space on all four sides, at its own proportions
 *     one weight      every logo covers the same area, within 10%, unless it stops at a cap (76% wide, 66% high)
 *     no movement     nothing on the page moves when the logos land
 *     the way down    the trimmed file, then the original, then the initials with "Add a logo"
 *   everywhere else (390 and 1280): Home's Recent row, the record's header, profile card and Showcase card, the Landing screen's
 *     logo strip: the same ground, whole, with space
 *   both themes: one ground for all nine in each
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/logo-tile-test.mjs
 *   LOGO_SHOT=<file.png> saves the grid at 390. */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes } from './audit-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const CLOUD = 'https://res.cloudinary.com/demo/image/upload/';
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };

/* id, name, the file's own size, what is left of it once trimmed (x, y, width, height), its drawing. */
const badge = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e8e2d6"/><circle cx="${cx}" cy="${cy}" r="${r * 0.86}" fill="none" stroke="#1f4d3a" stroke-width="${r * 0.05}"/><path d="M${cx} ${cy - r * 0.5} L${cx + r * 0.42} ${cy + r * 0.3} L${cx - r * 0.42} ${cy + r * 0.3} Z" fill="#1f4d3a"/>`;
const FILES = [
  { id: 'badge', name: 'Badge to the edges', file: 'badge.png', size: [500, 500], trim: [0, 0, 500, 500], art: badge(250, 250, 250) },
  { id: 'badge-space', name: 'Badge with space', file: 'badge-space.png', size: [900, 900], trim: [225, 225, 450, 450], art: badge(450, 450, 225) },
  { id: 'edges', name: 'Mark to the edges', file: 'edges.png', size: [620, 480], trim: [0, 0, 620, 480], art: '<path d="M0 480 L170 0 H300 L470 480 H340 L235 170 L130 480 Z" fill="#f4c04d"/><path d="M420 0 H620 V120 H540 V480 H430 Z" fill="#fafafa"/>', trimFails: true },
  { id: 'own-ground', name: 'Mark on its own dark', file: 'own-ground.png', size: [1000, 800], trim: [220, 116, 560, 568], art: '<rect width="1000" height="800" fill="#121212"/><path d="M220 116 H780 V300 H420 V684 H220 Z" fill="#fafafa"/><rect x="480" y="384" width="300" height="300" fill="#c96f2c"/>' },
  { id: 'wide', name: 'Wide wordmark', file: 'wide.png', size: [1200, 240], trim: [0, 0, 1200, 240], art: '<text x="600" y="196" font-family="Inter, sans-serif" font-weight="800" font-size="236" fill="#fafafa" text-anchor="middle" textLength="1190" lengthAdjust="spacingAndGlyphs">WORDMARK</text>' },
  { id: 'tall', name: 'Tall mark', file: 'tall.png', size: [300, 720], trim: [0, 0, 300, 720], art: '<path d="M150 0 L300 220 H200 V720 H100 V220 H0 Z" fill="#7fb2ff"/>' },
  { id: 'svg', name: 'An SVG', file: 'svg.svg', size: [320, 220], trim: [20, 10, 280, 200], art: '<rect x="20" y="10" width="280" height="200" rx="40" fill="#d44c43"/><circle cx="160" cy="110" r="56" fill="#fafafa"/>', onlyLink: true },
  { id: 'fails', name: 'One that fails', file: 'fails.png' },
  { id: 'none', name: 'No logo' },
];
const LEADS = FILES.map((f, i) => ({
  _id: `LT${i}`, business: f.name, stage: 'client', clientStatus: 'active', phone: '3025550100', email: '', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: `2026-10-0${i + 1}T10:00:00.000Z`,
  clientSince: `2026-09-${20 - i}T10:00:00.000Z`,
  showcase: { featured: { logoStrip: true, order: i }, ...(f.file && !f.onlyLink ? { logoUrl: `${CLOUD}v1/${f.file}` } : {}) },
  brand: f.onlyLink ? { logoLink: `${CLOUD}v1/${f.file}` } : {},
}));
/* A job open for each, so on a phone all nine are the logo grid (Working on now is the grid; a client with no job is a row). */
const PROJECTS = LEADS.map((l, i) => ({ _id: `LTP${i}`, leadId: l._id, name: 'A job', kind: 'web', stage: 'design', stages: ['kickoff', 'design', 'revisions', 'build', 'delivery', 'delivered'], invoices: [], archived: false, createdAt: l.createdAt, updatedAt: l.updatedAt }));
const svg = (f, [x, y, w, h]) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${f.art}</svg>`;

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function fresh(w, theme = 'dark') {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(clockInit);
  const page = await ctx.newPage();
  await page.addInitScript((t) => { try { localStorage.setItem('vz_theme', t); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_clients_view', '"table"'); } catch { /* private mode */ } }, theme);
  await mockRoutes(page, { session: true });
  await page.route('**/api/admin/projects**', r => (r.request().method() === 'GET' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: PROJECTS }) }) : r.fallback()));
  await page.route('**/api/admin/call-leads**', r => (r.request().method() === 'GET' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: LEADS }) }) : r.fallback()));
  const asked = []; const gate = { open: null }; gate.wait = new Promise(res => { gate.open = res; });
  await page.route('https://res.cloudinary.com/**', async (r) => {
    const url = r.request().url(); asked.push(url.slice(CLOUD.length));
    await gate.wait;
    const f = FILES.find(x => x.file && url.endsWith(`/${x.file}`)); const trimmed = url.includes('/e_trim/');
    if (!f?.art || (trimmed && f.trimFails)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(f, trimmed ? f.trim : [0, 0, ...f.size]) });
  });
  return { ctx, page, asked, gate, phone };
}
const go = async (page, path) => { await page.goto(`${BASE}/admin${path}`, { waitUntil: 'load' }).catch(() => {}); await page.waitForSelector('.v-logo-tile', { timeout: 15000 }).catch(() => {}); };
/* Every tile on screen: its own box and look, the logo's box inside it, and whether the picture is drawn whole. */
const tiles = (page, within = '') => page.evaluate((sel) => [...document.querySelectorAll(`${sel} .v-logo-tile`)].filter(t => t.getClientRects().length).map((t) => {
  const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const img = t.querySelector('img'); const i = img?.getBoundingClientRect(); const is = img && getComputedStyle(img);
  return { w: r.width, h: r.height, x: r.x, y: r.y + scrollY, ground: s.backgroundColor, border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`, radius: s.borderTopLeftRadius,
    text: t.innerText.replace(/\s+/g, ' ').trim(), alt: img?.alt || '', loaded: !!img && img.complete && img.naturalWidth > 0, natural: img ? [img.naturalWidth, img.naturalHeight] : null, src: img?.currentSrc || '',
    logo: img ? { w: i.width, h: i.height, l: i.left - r.left, t: i.top - r.top, r: r.right - i.right, b: r.bottom - i.bottom, fit: is.objectFit, seen: is.opacity } : null };
}), within);
const settle = async (page) => { await page.waitForFunction(() => [...document.querySelectorAll('.v-logo-tile img')].every(i => i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'), null, { timeout: 10000 }).catch(() => {}); };
const same = (list, key) => new Set(list.map(key)).size === 1;
const px = (n) => Math.round(n * 10) / 10;

/** The rules every tile with a logo keeps, wherever it is drawn. */
function whole(at, list) {
  for (const t of list.filter(x => x.logo)) {
    const who = `${at}: ${t.alt}`; const g = t.logo; const gaps = [g.l, g.t, g.r, g.b];
    ok(t.loaded && g.seen === '1', `${who} is on screen (loaded ${t.loaded}, opacity ${g.seen})`);
    ok(Math.min(...gaps) >= Math.min(t.w, t.h) * 0.1, `${who} has space on all four sides (${gaps.map(px).join(', ')} in ${px(t.w)} by ${px(t.h)})`);
    ok(Math.abs(g.l - g.r) < 1.5 && Math.abs(g.t - g.b) < 1.5, `${who} is centered (${gaps.map(px).join(', ')})`);
    const shape = g.w / g.h; const own = t.natural[0] / t.natural[1];
    ok(g.fit !== 'cover' && Math.abs(shape / own - 1) < 0.03, `${who} is whole, at its own proportions (${shape.toFixed(2)} drawn, ${own.toFixed(2)} its own, object-fit ${g.fit})`);
  }
}

for (const w of [320, 390, 430, 1280]) {
  const { ctx, page, asked, gate, phone } = await fresh(w);
  await go(page, '/clients');
  await page.waitForFunction(() => document.querySelectorAll('.v-logo-tile').length >= 9, null, { timeout: 15000 }).catch(() => {});
  /* The page's own entrance is over (the same places twice in a row) before the first look, with every logo still held back. */
  const places = async () => (await tiles(page)).map(t => [t.x, t.y, t.w, t.h].map(px).join(' ')).join('|');
  for (let i = 0, last = ''; i < 30; i++) { await page.waitForTimeout(300); const now = await places(); if (now === last) break; last = now; }
  const at = `${w} ${phone ? 'grid' : 'table'}`;
  const names = () => page.evaluate(() => [...document.querySelectorAll('.cl-tile-name, .cl-tile-status, .cl-cell-biz')].map(n => { const r = n.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round).join(' '); }).join('|'));
  const before = { tiles: await places(), names: await names(), held: (await tiles(page)).every(t => !t.loaded) };
  await page.evaluate(() => { window.__shift = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__shift += e.value; }).observe({ type: 'layout-shift' }); });
  gate.open(); await page.waitForTimeout(300); await settle(page); await page.waitForTimeout(500);
  const list = await tiles(page);
  ok(list.length === 9, `${at}: nine tiles (${list.length})`);
  ok(before.held && before.tiles === await places() && before.names === await names() && (await page.evaluate(() => window.__shift)) === 0, `${at}: nothing moves when the logos land`);
  ok(same(list, t => `${px(t.w)} ${px(t.h)}`), `${at}: every tile is the same size (${[...new Set(list.map(t => `${px(t.w)} by ${px(t.h)}`))].join(', ')})`);
  ok(same(list, t => t.ground) && list[0].ground === 'rgb(18, 18, 18)', `${at}: one ground, #121212 (${[...new Set(list.map(t => t.ground))].join(', ')})`);
  ok(same(list, t => `${t.border} ${t.radius}`) && / solid /.test(list[0].border), `${at}: one border and one radius, no dashes (${[...new Set(list.map(t => `${t.border}, ${t.radius}`))].join('; ')})`);
  const logos = list.filter(t => t.logo);
  ok(logos.length === 7, `${at}: seven logos, brand.logoLink's included (${logos.length}: ${logos.map(t => t.alt).join(', ')})`);
  whole(at, list);
  const ratio = list[0] ? list[0].w / list[0].h : 1; const full = list[0] ? 0.36 * list[0].h * list[0].h : 1;
  for (const t of logos) {
    const area = t.logo.w * t.logo.h; const capped = t.logo.w / t.w > 0.72 || t.logo.h / t.h > 0.625;
    ok(capped ? area < full * 1.05 && t.logo.w / t.w < 0.77 && t.logo.h / t.h < 0.67 : Math.abs(area / full - 1) < 0.1, `${at}: ${t.alt} carries the same weight${capped ? ', up to its cap' : ''} (${Math.round((area / full) * 100)}% of a square logo's area, ${Math.round((t.logo.w / t.w) * 100)}% wide, ${Math.round((t.logo.h / t.h) * 100)}% high, tile ${ratio.toFixed(2)})`);
  }
  const bare = list.filter(t => !t.logo);
  ok(bare.length === 2 && bare.every(t => (phone ? / Add a logo$/ : /^[A-Z]{1,2}$/).test(t.text)), `${at}: the one that fails and the one with none show their initials${phone ? ' and Add a logo' : ''} (${bare.map(t => t.text).join('; ')})`);
  const tried = (file) => asked.filter(u => u.endsWith(`/${file}`)).map(u => u.replace(`/v1/${file}`, ''));
  ok(tried('badge-space.png').join() === 'e_trim/c_limit,w_480/f_auto,q_auto', `${at}: a logo is asked for trimmed, once (${tried('badge-space.png').join(' then ')})`);
  ok(tried('svg.svg').join() === 'e_trim/c_limit,w_480/f_png', `${at}: the SVG is asked for as a PNG (${tried('svg.svg').join(' then ')})`);
  ok(asked.filter(u => u.endsWith('/edges.png')).join(' then ') === 'e_trim/c_limit,w_480/f_auto,q_auto/v1/edges.png then v1/edges.png', `${at}: when the trimmed file fails the original is used`);
  ok(asked.filter(u => u.endsWith('/fails.png')).length === 2, `${at}: a file that fails is asked for twice, trimmed and plain, and no more`);
  if (w === 390 && process.env.LOGO_SHOT) { await page.setViewportSize({ width: 390, height: 1560 }); await page.waitForTimeout(500); await page.locator('.cl-grid').screenshot({ path: process.env.LOGO_SHOT }); }
  await ctx.close();
}

/* The other places a logo is drawn. */
for (const w of [390, 1280]) {
  for (const [what, path, within, least] of [
    /* On a computer the record's header has the one large logo and the card under it is the links alone, so two tiles there, three on a phone. */
    ['Home, Recent', '/', '[data-card="recent"]', 4], ['the record, a wide wordmark', '/clients/LT4', '.dt', w < 1024 ? 3 : 2], ['the record, a mark on its own dark', '/clients/LT3', '.dt', w < 1024 ? 3 : 2], ['Landing, the logo strip', '/landing', '.sh-content', 9],
  ]) {
    const { ctx, page, gate } = await fresh(w); gate.open();
    await go(page, path); await page.waitForTimeout(1200); await settle(page); await page.waitForTimeout(300);
    const list = await tiles(page, within);
    ok(list.length >= least, `${w} ${what}: at least ${least} logo tiles (${list.length})`);
    ok(same(list, t => t.ground) && list[0]?.ground === 'rgb(18, 18, 18)' && list.every(t => / solid /.test(t.border)), `${w} ${what}: one ground and a plain border`);
    whole(`${w} ${what}`, list);
    await ctx.close();
  }
}

/* The light theme: its own ground, and one for everybody. */
{
  const { ctx, page, gate } = await fresh(390, 'light'); gate.open();
  await go(page, '/clients'); await page.waitForTimeout(900); await settle(page);
  const list = await tiles(page);
  ok(list.length === 9 && same(list, t => `${t.ground} ${t.border} ${t.radius} ${px(t.w)} ${px(t.h)}`), `390 light: nine tiles, one look (${[...new Set(list.map(t => t.ground))].join(', ')})`);
  whole('390 light', list);
  await ctx.close();
}
await browser.close();
console.log(`logo-tile-test: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
