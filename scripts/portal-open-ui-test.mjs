#!/usr/bin/env node
/* Opening the client's app, in a browser on the REAL handlers (portal next, docs/portal-approved/SPEC.md section 8;
 * docs/PORTAL-NEXT-PLAN-OPENING.md section 7). scripts/portal-serve.mjs serves the built app and the real api/ over the sample
 * accounts with the clock at Monday, December 28 2026, 5:30 PM New York, so the part of the day never depends on today.
 *
 *   hello    the welcome: its words, at least 700ms, gone by itself whatever the read does (up at 1200ms, 320 to leave), a tap, a key
 *            and a scroll end it, once for each part of the day, never on a push, a form link, another page, Back, a reload or under
 *            Reduce motion, heard once; the page's own part of the day against partKey for all 24 hours
 *   first    Set your code goes straight to the first welcome, which waits for a tap and never comes back
 *   door     Sign in on Home plays the hello once; a door never shows the last person's name
 *   reads    who they are, the portal, forms and tasks: each once at the most, the portal without waiting to hear who they are
 *   waits    nothing new at 300ms, the page's shape at 900ms and for 300ms at least, the line at 5s, what to do at 15s, a failed
 *            read and Try again (once is enough after an open with no signal), one card failing alone, a tap waiting for its page
 *   files    the app's own files slow or gone: the page says so itself, on the same clock, with Try again
 *   frame    exactly what this device keeps, nothing private in it, nothing read or drawn before the door has said yes, gone after
 *            Sign out, a 401 and a reset code, in the page's own markup too, and never put back by another tab; storage that is off
 *            or full of rubbish; Rob's preview reads and writes none of it
 *
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-open-ui-test.mjs      about a minute and a half; needs a built dist/
 *   OPEN_DIST=<dir>    another build        OPEN_ONLY=hello,frame    only those parts (the guard proof uses it)
 *   OPEN_SHOTS=<dir>   saves a picture of the welcome, the first welcome, the shapes, the slow line and both failures */
process.env.TZ = 'America/New_York';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';
import { CLIENT_COPY } from '../src/shared/clientCopy.js';
import { partKey } from '../src/lib/portalApp.js';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const dist = process.env.OPEN_DIST || process.env.AUDIT_DIST || 'dist';
const SHOTS = process.env.OPEN_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.OPEN_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const doing = (n) => !ONLY.length || ONLY.includes(n);
const W = CLIENT_COPY.clientApp.waits; const C = CLIENT_COPY.clientApp;
const D = ACCOUNTS.damian; const S = ACCOUNTS.sharon; const CODE = '4831'; // the code scripts/client-signin.mjs sets
const READ = /^\/api\/portal(\?(?!view=)|$)/; const ME = /^\/api\/app\/me/;
let passes = 0; let fails = 0;
const ok = (c, m, why = '') => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}${why === '' ? '' : ` (${typeof why === 'string' ? why : JSON.stringify(why)})`}`); } };
const part = (t) => console.log(`\n${t}`);

/* What the page looked like, frame by frame, from its first one: the welcome, a skeleton, and each screen by its first and last time. */
const watch = () => {
  const W = window.__see = { wel: null, up: null, gone: null, skel: null, skelEnd: null, first: null, doorEnd: null, gap: 0, words: '' };
  const seen = (e) => !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  const look = () => {
    const t = performance.now(); const wel = document.querySelector('.vz-wel');
    if (wel && document.documentElement.dataset.vzWel) { const top = wel.getBoundingClientRect().top; W.wel ??= t; W.words = wel.innerText; if (top < -2) W.up ??= t; if (top <= 1 - innerHeight) W.gone ??= t; } else if (W.wel !== null) W.gone ??= t;
    const boot = document.querySelector('.vz-app');
    if (document.querySelector('[data-skeleton]') || (seen(boot) && seen(boot.querySelector('.vz-app-wait')))) { W.skel ??= t; W.skelEnd = t; }
    const door = !!document.querySelector('.ca-door'); const ft = !!document.querySelector('[data-first-time]');
    if (ft) W.first ??= t; if (door) W.doorEnd = t; else if (W.doorEnd !== null && !ft && W.first === null) W.gap++;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
let server = await startPortalServer({ dist });
const later = (ms) => new Promise(r => setTimeout(r, ms));

async function device(who, { width = 390, reduce = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 1000 ? 900 : 844 }, isMobile: width < 1000, hasTouch: width < 1000, serviceWorkers: 'block', timezoneId: 'America/New_York', locale: 'en-US', reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(clockInit); /* The server's own clock script runs again in every page, so the hours asked for sit on top of whatever it sets. */
  await ctx.addInitScript(() => { const p = globalThis.__vzPin; let base = p.off; let h = 0; try { h = Number(localStorage.getItem('__hours') || 0); } catch { /* an empty page keeps nothing */ } p.extra = h * 3600000; Object.defineProperty(p, 'off', { get: () => base + p.extra, set: (v) => { base = v; } }); });
  await ctx.addInitScript(watch);
  if (who) await ctx.addCookies([server.cookieFor(who)]);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const at = (p) => `${server.base}/app${p === '/' ? '' : p}`;
  return { ctx, page, errors, go: (p, o) => page.goto(at(p), o), see: () => page.evaluate(() => window.__see), text: () => page.evaluate(() => document.body.innerText), kept: () => page.evaluate(() => localStorage.getItem('vz_app_frame')), forget: () => page.evaluate(() => localStorage.removeItem('vz_app_part')), path: () => new URL(page.url()).pathname.replace(/^\/app/, '') || '/', shot: (n) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${n}.png` }) : null) };
}
const home = (d) => d.page.waitForSelector('.hm [data-section], .hm .nx, .pa-grid .v-card', { timeout: 15000 });
/** A device that has been here before: opened once, so it keeps its few words. The first open plays no welcome, it knows no name. */
async function known(who, o) { const d = await device(who, o); await d.go('/'); await home(d); await d.page.waitForFunction(() => localStorage.getItem('vz_app_frame')); return d; }
const reset = () => { server.reset(); server.setDelay(0); };
const gets = (re) => server.requests().filter(r => re.test(r.url));

/* ── The welcome ── */
if (doing('hello')) {
  part('hello');
  const d = await known('damian'); const { page } = d;
  ok((await d.see()).wel === null, 'a device that keeps nothing has no welcome: it has no name to say');
  reset(); await d.go('/'); await page.waitForFunction(() => window.__see.gone, null, { timeout: 5000 }).catch(() => {});
  let s = await d.see();
  ok(s.wel !== null && /Good evening, Damian/.test(s.words) && /6 things need you\./.test(s.words), 'the welcome says the hello and what needs them', s.words);
  ok(s.up !== null && s.up - s.wel >= 690, 'a fast read never takes it away before 700ms', s);
  ok(s.gone !== null && s.gone - s.wel <= 1800, 'and it is gone by itself', s);
  /* Held still at each width: every word of it on the screen, none of it under the edge. */
  for (const w of [320, 390, 768, 1280]) {
    await d.forget(); reset(); await page.setViewportSize({ width: w, height: 844 }); await d.go('/', { waitUntil: 'commit' });
    const held = await page.evaluate(async () => { for (let i = 0; i < 80; i++) { const a = document.getAnimations().find(x => x.animationName === 'vz-up'); if (a) { a.pause(); break; } await new Promise(r => setTimeout(r, 16)); } await new Promise(r => setTimeout(r, 900)); const el = document.querySelector('.vz-wel'); const r = el.getBoundingClientRect(); const out = [...el.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1 && e.clientWidth); }).map(e => e.className || e.tagName); return { full: r.top === 0 && r.width === innerWidth && r.height === innerHeight, words: el.innerText, out }; });
    ok(held.full && /Good evening, Damian/.test(held.words) && /6 things need you/.test(held.words) && !held.out.length, `at ${w} the welcome fills the screen and its words fit`, held);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await d.forget(); reset(); await d.go('/'); await home(d);
  ok(await page.getByRole('heading', { name: 'Good evening, Damian' }).count() === 1 && await page.locator('.vz-wel').getAttribute('aria-hidden') === 'true', 'the hello is heard once');
  await page.reload(); await home(d); ok((await d.see()).wel === null, 'a reload has none');
  await d.go('/'); await home(d); ok((await d.see()).wel === null, 'the same part of the day has it once');

  await d.forget(); reset(); server.setDelay(4000, READ); await d.go('/', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__see?.gone, null, { timeout: 3500 }).catch(() => {});
  s = await d.see();
  ok(s.gone !== null && s.gone - s.wel <= 1200 + 320 + 200, 'a slow read still slides by 1200ms', s);
  ok(/Good evening, Damian/.test(s.words) && !/caught up|need you/.test(s.words), 'and with nothing known it says the hello alone', s.words);
  reset();
  for (const [how, act] of [['a tap', () => page.touchscreen.tap(200, 700)], ['a key', () => page.keyboard.press('Shift')], ['a scroll', () => page.mouse.wheel(0, 80)]]) {
    await d.forget(); server.setDelay(3000, READ); await d.go('/', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__see?.wel); await later(120); await d.shot(`welcome-${how.slice(2)}`); const t = await page.evaluate(() => performance.now()); await act();
    await page.waitForFunction(() => window.__see.gone, null, { timeout: 3000 }).catch(() => {}); s = await d.see(); ok(s.gone !== null && s.gone - t < 700 && s.up - s.wel < 1100, `${how} skips it`, { ...s, t }); server.setDelay(0);
  }
  ok(d.path() === '/' && await page.locator('[role="dialog"]').count() === 0, 'and the tap reaches nothing under it');

  for (const [what, p] of [['a push', '/?from=push'], ['a form link', `/forms/${D.form}`], ['another page', '/posts'], ['a link with something after it', '/?x=1'], ['a business page', `/b/${S.linked}`]]) {
    const o = what === 'a business page' ? await known('sharon') : d; await o.page.evaluate(() => localStorage.removeItem('vz_app_part')); await o.go(p); await later(250); s = await o.see(); ok(s.wel === null, `never on ${what}`, s);
    if (what === 'a push') ok(new URL(o.page.url()).search === '', 'and the mark of the push leaves the address');
    if (o !== d) await o.ctx.close();
  }
  await d.go('/posts'); await d.forget(); await page.locator('.v-tabbar, nav').getByText('Home', { exact: true }).first().click(); await home(d); ok((await d.see()).wel === null, 'never between pages');
  await page.goto('about:blank'); await page.goBack(); await home(d); ok((await d.see()).wel === null, 'never on Back');
  /* The clock: from one part of the day to the next, in the page and at the next open. */
  await page.evaluate(() => localStorage.setItem('__hours', String(18.5 - 0.02))); await d.go('/'); await home(d); await page.waitForFunction(() => window.__see.gone, null, { timeout: 4000 }).catch(() => {}); ok(/Good morning, Damian/.test((await d.see()).words), 'a minute before noon the next day it says good morning', (await d.see()).words);
  await page.evaluate(() => { globalThis.__vzPin.extra += 2 * 60000; document.dispatchEvent(new Event('visibilitychange')); }); await later(150);
  ok(await page.getByRole('heading', { name: 'Good afternoon, Damian' }).count() === 1, 'and at 12:01 the hello on the page says good afternoon when they come back', await page.locator('h1').allInnerTexts());
  await page.evaluate(() => localStorage.setItem('__hours', '24')); await d.go('/'); await home(d); await later(100); ok((await d.see()).wel !== null, 'the next evening has its own');
  const wrong = []; const parts = []; // four: this evening until five in the morning, then tomorrow's three
  for (let h = 0; h < 24; h++) { await page.evaluate((x) => { localStorage.setItem('__hours', String(x)); localStorage.removeItem('vz_app_part'); }, h + 1); await d.go('/', { waitUntil: 'commit' }); const r = await page.evaluate(() => [localStorage.getItem('vz_app_part'), Date.now()]); parts.push(r[0]); if (r[0] !== partKey(r[1])) wrong.push([h, r[0], partKey(r[1])]); }
  ok(!wrong.length && new Set(parts).size === 4, "the page's own part of the day is partKey's, all 24 hours", wrong.slice(0, 3));
  ok(!d.errors.length, 'no error in the page', d.errors[0]); await d.ctx.close();

  const r = await known('damian', { reduce: true }); await r.go('/'); await home(r); ok((await r.see()).wel === null, 'none under Reduce motion'); await r.ctx.close();
  /* A call today, with nothing else waiting. */
  reset(); const c = await known('damian');
  await c.page.route(u => READ.test(u.pathname + u.search), async (route) => { const a = await route.fetch(); const j = await a.json(); j.needs = []; const m = j.cards.find(x => x.id === 'meetings'); m.at = '2026-12-29T00:30:00.000Z'; route.fulfill({ response: a, json: j }); });
  await c.go('/'); await c.page.waitForFunction(() => window.__see.gone); ok(/Your call with me is today at 7:30 PM\./.test((await c.see()).words), 'with nothing waiting and a call today it says the call', (await c.see()).words); await c.ctx.close();
}

/* ── One wait, asked once ── */
if (doing('reads')) {
  part('reads');
  const FORMS = /^\/api\/portal.*form_get/;
  const count = () => { const rs = server.requests().filter(r => r.api); const n = (f) => rs.filter(f).length; return { me: n(r => ME.test(r.url)), portal: n(r => READ.test(r.url) && !/view=tasks/.test(r.url)), forms: n(r => r.action === 'form_get' || FORMS.test(r.url)), tasks: n(r => /view=tasks/.test(r.url)) }; };
  for (const [name, who, p, first] of [['a first open of Home', 'damian', '/', true], ['Home', 'damian', '/', false], ['All businesses', 'sharon', '/', false], ['the page I built for a business', 'sharon', `/b/${S.linked}`, false]]) {
    const d = first ? await device(who) : await known(who); await d.page.goto('about:blank'); await later(100); reset(); await d.go(p); await home(d); await later(2500); const n = count();
    ok(n.me === 1 && n.portal === 1 && n.forms <= 1 && n.tasks <= 1, `${name}: who they are 1, the portal 1, forms and tasks 1 at the most`, n); await d.ctx.close();
  }
  /* What speaks a toast stands in the app from the first draw, with the app's own look, not on the bare page until the first one. */
  { const t = await device('damian'); await t.go('/'); await home(t); ok(await t.page.evaluate(() => !!document.querySelector('.lay-root .v-toasts')), 'the toast region stands inside the app from the start'); await t.ctx.close(); }
  const d = await known('damian'); await d.page.goto('about:blank'); reset(); server.setDelay(700, ME); await d.go('/money'); await d.page.waitForSelector('[data-page], .pa-sec'); const me = gets(ME)[0]; const portal = gets(READ)[0];
  ok(me && portal && portal.at - me.at < 400, 'on a device that keeps its words the portal does not wait to hear who they are', { me: me?.at, portal: portal?.at }); await d.ctx.close();
  reset(); const n = await device(null); await n.go('/'); await n.page.waitForSelector('.ca-door form'); await later(300); ok(gets(READ).length === 0, 'signed out, the portal is never asked for'); await n.ctx.close();
}

/* ── The waits ── */
if (doing('waits')) {
  part('waits');
  const d = await known('damian'); const { page } = d; const btn = () => page.getByRole('button', { name: C.now.tryAgain });
  reset(); server.setDelay(2500, READ); await d.go('/money', { waitUntil: 'commit' }); await page.waitForFunction(() => performance.now() > 300 && document.body); const at = await page.evaluate(() => performance.now()); const early = await d.see();
  ok(at < 480 ? early.skel === null : true, '300ms in, no skeleton', { at, early }); ok(/Money/.test(await d.text()), 'and the page they asked for has its name');
  await page.waitForFunction(() => performance.now() > 900); const s9 = await d.see(); ok(s9.skel !== null && s9.skel >= 480 && s9.skel < 900, '900ms in, the page has its own shape', s9); await d.shot('loading-rows');
  await page.waitForSelector('.pa-sec, .pa-pg'); await later(100); reset();
  server.setDelay(560, READ); await d.go('/money'); await page.waitForSelector('.pa-pg'); const h = await d.see(); ok(h.skel === null || h.skelEnd - h.skel >= 270, 'a skeleton that shows stays 300ms', h);
  for (const [shape, p] of [['home', '/'], ['posts', '/posts']]) { await page.evaluate(() => localStorage.setItem('vz_app_part', 'x')); reset(); server.setDelay(1600, READ); await page.emulateMedia({ reducedMotion: 'reduce' }); await d.go(p, { waitUntil: 'commit' }); await page.waitForSelector(`[data-skeleton="${shape}"]`, { timeout: 3000 }).catch(() => {}); ok(await page.locator(`[data-skeleton="${shape}"]`).count() === 1, `${shape === 'home' ? 'Home' : 'Posts'} waits in its own shape`); await d.shot(`loading-${shape}`); await page.waitForSelector('[data-skeleton]', { state: 'detached' }); }
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  /* No answer at all: the line at five seconds, what to do at fifteen. */
  reset(); server.setDelay(17000, READ); await d.go('/project', { waitUntil: 'commit' }); await page.waitForFunction(() => performance.now() > 4300); ok(!(await d.text()).includes(W.slow), 'no line about the connection before five seconds');
  await page.waitForFunction(() => performance.now() > 5400); ok((await d.text()).includes(W.slow), 'at five seconds it says why'); await d.shot('slow');
  await page.waitForFunction(() => performance.now() > 14000); ok(!(await d.text()).includes(W.failed), 'it does not give up before fifteen');
  await page.waitForFunction((t) => document.body.innerText.includes(t), W.failed, { timeout: 4000 }).catch(() => {}); const lost = await d.text(); ok(lost.includes(W.failed) && lost.includes(W.failedLine), 'at fifteen it says what happened and that nothing was lost');
  ok(await page.getByRole('button', { name: 'Message Rob' }).count() === 1 && await page.locator('.v-tabbar button, nav button').count() > 3, 'the menu stays'); await d.shot('failed');
  reset(); await btn().click(); await page.waitForSelector('[data-section="where"]', { timeout: 6000 }).catch(() => {}); ok(await page.locator('[data-section="where"]').count() === 1, 'and Try again opens the page');

  /* Project has what they asked for in the middle of it: it is drawn once, whole, and nothing on it moves afterwards. */
  reset(); server.setDelay(450); await d.go('/project'); await page.evaluate(() => { window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await page.waitForSelector('[data-section="where"]'); const asked = await page.locator('#fm-reqs-h').count(); await later(900); const moved = await page.evaluate(() => window.__cls);
  ok(asked === 1 && moved < 0.05, 'Project is drawn with what they asked for in it, and nothing on it moves', { asked, moved });

  reset(); for (let i = 0; i < 2; i++) server.failNext(READ, 500); await d.go('/money'); await btn().waitFor(); const w0 = (await btn().boundingBox()).width; server.setDelay(400, READ); reset(); server.failNext(READ, 500); server.setDelay(400, READ);
  await btn().click(); await later(120); const busy = page.locator('[data-page-failed] button'); ok(await busy.count() === 1 && await busy.getAttribute('aria-busy') === 'true' && Math.abs((await busy.boundingBox()).width - w0) < 0.5, 'Try again keeps the card and its width while it asks');
  await later(700); ok(await btn().count() === 1 && await btn().getAttribute('aria-busy') !== 'true', 'and says so again when it fails again'); reset(); await btn().click(); await page.waitForSelector('.pa-pg'); ok(!(await d.text()).includes(W.failed), 'and is gone when it works');

  /* No signal while it opens: both reads fail in the browser itself, so nothing asks again on its own. */
  const noSignal = async () => { reset(); let n = 2; await page.unrouteAll(); await page.route(u => ME.test(u.pathname + u.search) || READ.test(u.pathname + u.search), r => (n-- > 0 ? r.abort() : r.continue())); };
  await noSignal(); await d.go('/money'); await btn().waitFor(); await page.evaluate(() => dispatchEvent(new Event('offline'))); await later(100); ok(await page.locator('.pa-offline').count() === 0, 'nothing to show yet: it never says it is showing what was saved'); await page.evaluate(() => dispatchEvent(new Event('online'))); await btn().click(); await page.waitForSelector('.pa-pg', { timeout: 3000 }).catch(() => {}); ok(await page.locator('.pa-pg').count() === 1, 'opened with no signal, one Try again is enough', await d.text());

  await noSignal(); await d.go('/money'); await btn().waitFor(); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForSelector('.pa-pg', { timeout: 3000 }).catch(() => {}); ok(await page.locator('.pa-pg').count() === 1, 'and coming back to the app tries by itself', await d.text());

  /* One card's own fault: the rest of the page is fine. */
  reset(); let bad = true; await page.route(u => READ.test(u.pathname + u.search), async (route) => { const a = await route.fetch(); const j = await a.json(); if (bad) for (const c of j.cards) if (c.id === 'home') c.feed = [{ text: 'x', at: { toString: null, valueOf: null } }]; /* a day nothing can read: that card throws while it draws */ route.fulfill({ response: a, json: j }); });
  await page.evaluate(() => localStorage.setItem('vz_app_part', 'x')); await d.go('/'); await page.waitForSelector('[data-part-failed]', { timeout: 5000 }).catch(() => {}); await later(1600);
  ok(await page.locator('[data-part-failed]').count() === 1 && (await page.locator('[data-part-failed]').innerText()).includes(C.now.partFailed), 'one failed card says so in its own place'); ok(await page.locator('.nx').count() === 1 && await page.locator('.sts, .st').count() > 0 && await page.locator('[data-page-failed]').count() === 0, 'and everything else is there'); await page.evaluate(() => scrollTo(0, 9999)); await d.shot('one-card-failed');
  bad = false; await page.locator('[data-part-failed] .v-btn').click(); await page.waitForSelector('[data-part-failed]', { state: 'detached', timeout: 5000 }).catch(() => {}); ok(await page.locator('[data-part-failed]').count() === 0, 'its Try again brings it back'); await page.unroute(() => true).catch(() => {});

  /* A tap on a page whose file is not here yet: the page they are on stays, then the next one's shape. */
  const e = await known('damian'); await e.page.goto('about:blank'); reset(); let hold = 1200; await e.page.route(/\/assets\/Money-/, async (r) => { await later(hold); hold = 0; r.continue(); }); await e.page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await e.go('/'); await home(e); await e.page.waitForFunction(() => !document.documentElement.dataset.vzWel); await e.page.locator('nav').getByText('Money', { exact: true }).first().click(); await later(250); ok(e.path() === '/', 'a tap keeps the page they are on while the next one comes'); await later(500); ok(e.path() === '/money' && await e.page.locator('[data-skeleton="rows"]').count() === 1, 'half a second later the next page is there in its shape', e.path()); await e.page.waitForSelector('.pa-pg'); ok(true, 'and then the page'); await e.ctx.close();
  ok(!d.errors.filter(x => !/null|primitive/.test(x)).length, 'no error in the page', d.errors[0]); await d.ctx.close();
}

/* ── The app's own files ── */
if (doing('files')) {
  part('files'); const late = async (re, p, ms) => { reset(); const d = await known('damian'); await d.page.goto('about:blank'); let down = true; await d.page.route(re, async (r) => { if (!down) return r.continue(); if (ms) { await later(ms); return r.continue().catch(() => {}); } return r.abort(); }); await d.go(p, { waitUntil: 'commit' }); return { ...d, up: () => { down = false; } }; };
  /* What an eye sees in the middle of the page: the words are drawn by the style, so they are read from there. */
  const said = (page, sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter(e => getComputedStyle(e).visibility === 'visible' && e.getClientRects().length).map(e => getComputedStyle(e, '::before').content).join(' '), sel);
  const s = await late(/\/assets\/index-[^/]*\.js/, '/', 7000); await s.page.waitForFunction(() => performance.now() > 4300); ok(!(await said(s.page, '.vz-app-slow')).includes(W.slow), 'the app itself on a slow connection: no line before five seconds'); await s.page.waitForFunction(() => performance.now() > 5500); ok((await said(s.page, '.vz-app-slow')).includes(W.slow), 'at five seconds the page says why'); await s.shot('files-slow'); await home(s); ok(await s.page.locator('.vz-app-slow').first().isVisible() === false, 'and it is gone with the app here'); await s.ctx.close();
  for (const [what, re] of [['the page', /\/assets\/index-[^/]*\.js/], ['the app', /\/assets\/ClientApp-/], ['the portal', /\/assets\/PortalApp-/]]) {
    const d = await late(re, '/money', 0); await later(2500); const seen = `${await said(d.page, '.vz-app-late b, .vz-app-late span')} ${await d.text()}`; ok(seen.includes(W.failed) || seen.includes(C.failed.title), `${what}'s file did not come: it says so`, seen.replace(/\s+/g, ' ').slice(0, 160));
    const on = await d.page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!e?.closest('.vz-app-late, .ca-door'); }); ok(on, 'with nothing over it'); await d.shot(`files-${what.slice(4)}`); d.up(); await d.page.locator('.vz-app-late a:visible, .ca-door button').first().click(); await d.page.waitForSelector('.pa-pg', { timeout: 6000 }).catch(() => {}); ok(await d.page.locator('.pa-pg').count() === 1, 'and Try again opens the page they asked for'); await d.ctx.close();
  }
}

/* ── What this device keeps ── */
if (doing('frame')) {
  part('frame');
  const KEYS = 'v first place initials color light brand main own tabs';
  const d = await known('damian'); const { page } = d; let f = JSON.parse(await d.kept());
  ok(Object.keys(f).join(' ') === KEYS && f.first === 'Damian' && f.tabs.join() === 'Home,Posts,Project,Money,Files', 'the frame holds a first name, a business, its initials and colours and the menu, and nothing else', f);
  /* Everything the door told them, against everything this device wrote down. */
  const answer = await page.evaluate(() => fetch('/api/portal').then(r => r.text())); const data = JSON.parse(answer); const secret = new Set(); const walk = (v, k) => { if (v && typeof v === 'object') for (const [n, x] of Object.entries(v)) walk(x, n); else if (typeof v === 'string' && (/\$\d/.test(v) || /^https?:/.test(v) || v.length > 24 || /id$|token/i.test(k)) && v.length > 3) secret.add(v); }; walk(data, '');
  await d.go('/money'); await page.waitForSelector('.pa-pg'); await d.go('/posts'); await later(400); await d.go(`/forms/${D.form}`); await later(600);
  const stores = await page.evaluate(() => ({ local: JSON.stringify({ ...localStorage }), session: JSON.stringify({ ...sessionStorage }) })); const own = [f.color, f.place]; const leaked = [...secret].filter(x => !own.includes(x) && (stores.local.includes(x) || stores.session.includes(x)));
  ok(secret.size > 20 && !leaked.length && !/\$\s?\d/.test(stores.local), 'the kept frame holds no amount, caption, link, id or token', leaked.slice(0, 3)); ok(!stores.local.includes(D.token) && !stores.local.includes(D.lead), 'nor who they are to the CRM');
  const s = await known('sharon'); f = JSON.parse(await s.kept()); ok(Object.keys(f).join(' ') === KEYS && f.main === true && f.place === 'All businesses', "All businesses keeps no business's name", f); await s.go(`/b/${S.linked}`); await later(900); ok(JSON.parse(await s.kept()).main === true, 'and a business inside the account is never kept'); await s.ctx.close();

  /* Before the door has said yes: their name and the menu, and not a word of the portal. */
  reset(); server.setDelay(2000, ME); await page.evaluate(() => localStorage.setItem('vz_app_part', 'x')); await d.go('/', { waitUntil: 'commit' }); await later(1300); const t = await d.text(); ok(/Good evening, Damian/.test(t) && !/\$|need you|Pay |Revisions/.test(t), 'nothing of the portal is drawn before the door says who this is', t.replace(/\s+/g, ' ').slice(0, 160)); await home(d);
  /* The session is gone. */
  const newCode = () => { for (const l of server.stores.call_leads) if (l._id === D.lead) l.portal.code = { ...l.portal.code, version: (l.portal.code.version || 1) + 1 }; };
  reset(); newCode();
  await d.go('/money'); await page.waitForSelector('.ca-door form', { timeout: 6000 }).catch(() => {}); ok(await page.locator('.ca-door form').count() === 1 && await d.kept() === null, 'a reset code lands on Sign in and the kept frame is gone'); ok(!/Damian|Northside/.test(await d.text()), 'with no name on it'); await d.ctx.close();
  reset(); const x = await known('damian'); await x.go('/money'); await x.page.waitForSelector('.pa-pg'); newCode(); await x.page.evaluate(() => { globalThis.__vzPin.extra += 120000; document.dispatchEvent(new Event('visibilitychange')); }); await x.page.waitForFunction(() => !localStorage.getItem('vz_app_frame'), null, { timeout: 4000 }).catch(() => {}); ok(await x.kept() === null, 'a 401 from a read while the app is open clears it'); await x.ctx.close();
  reset(); const o = await known('damian'); await o.go('/you'); await o.page.getByRole('button', { name: /^Sign out/ }).first().click(); await later(300); const sure = o.page.locator('[role="alertdialog"], [role="dialog"]').getByRole('button', { name: /^Sign out/ }); if (await sure.count()) await sure.first().click();
  await o.page.waitForSelector('.ca-door form', { timeout: 6000 }).catch(() => {}); ok(await o.kept() === null && await o.page.locator('.ca-door form').count() === 1, 'Sign out clears it');
  ok(!/Damian|Northside/.test(await o.page.evaluate(() => document.documentElement.outerHTML)), "and the page's own markup holds no name of theirs either"); await o.ctx.close();
  /* Two tabs. The one left open never puts back what Sign out cleared, and goes to Sign in itself; the next person's page is theirs alone. */
  reset(); const t1 = await known('damian'); const p2 = await t1.ctx.newPage(); await p2.goto(`${server.base}/app/posts`); await p2.waitForSelector('[data-tab="posts"]'); await later(2500); await p2.waitForLoadState('networkidle'); /* nothing of its own still on its way, whose 401 would tell it */
  await t1.page.evaluate(() => fetch('/api/app/signout', { method: 'POST' })); await t1.go('/'); await t1.page.waitForSelector('.ca-door form'); await p2.waitForSelector('.ca-door form', { timeout: 4000 }).catch(() => {}); const heard = await p2.locator('.ca-door form').count() === 1;
  await p2.evaluate(() => { dispatchEvent(new Event('offline')); dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); }); await later(300); ok(heard && await t1.kept() === null && await p2.locator('.ca-door form').count() === 1 && !/Damian|Northside/.test(await p2.evaluate(() => document.documentElement.outerHTML)), 'signed out in one tab, the other one goes to Sign in and puts nothing back', [await t1.kept(), p2.url()]);
  await t1.go(`/c/${S.token}`); await t1.page.getByLabel(C.signIn.code).fill(CODE); await t1.page.getByRole('button', { name: C.signIn.submit }).click(); await home(t1); await p2.waitForSelector('.pa-root', { timeout: 6000 }).catch(() => {}); await later(1200); const theirs = await p2.evaluate(() => document.body.innerText); ok(/Sharon/.test(theirs) && !/Damian|Northside/.test(theirs), "and when another person signs in, it is their page there too", theirs.slice(0, 120)); await t1.ctx.close();
  /* Storage that is not ours, off, or full: the app opens and nothing breaks. */
  for (const [what, js] of [...['{', '[]', '{"v":1}', '{"v":1,"first":{"a":1},"tabs":"xx"}', '{"v":1,"first":"Ann","tabs":{"length":3}}', JSON.stringify({ v: 1, first: 'A'.repeat(4000), place: 'B'.repeat(4000), color: 'red;}', tabs: Array(40).fill('C'.repeat(200)) })].map(v => [`a kept frame that reads ${v.slice(0, 36)}`, `localStorage.setItem('vz_app_frame', ${JSON.stringify(v)}); localStorage.setItem('vz_app_part', '{}')`]), ['storage that is off', "for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { get() { throw new Error('off'); } })"], ['storage that is full', "Storage.prototype.setItem = () => { throw new Error('full'); }"]]) {
    reset(); const q = await device('damian'); await q.ctx.addInitScript(`if (!window.name) { window.name = 'x'; ${js} } else if (/off|full/.test(${JSON.stringify(what)})) { ${js} }`); await q.go('/'); await home(q).catch(() => {}); await later(200);
    ok(/Good evening, Damian/.test(await q.text()) && !q.errors.length && await q.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: Home opens as ever`, [q.errors[0], (await q.text()).slice(0, 60)]); await q.ctx.close();
  }
  /* Rob looking at a client's app is not that client: nothing of theirs is kept on his computer, and no hello plays for him. */
  const rob = await device('rob'); await rob.page.goto(`${server.base}/admin/preview/portal/${D.lead}?bare=1`); await rob.page.waitForSelector('.hm .nx'); await later(400); const his = await rob.page.evaluate(() => Object.keys(localStorage).filter(k => /^vz_app/.test(k))); ok(!his.length && (await rob.see()).wel === null, "Rob's preview keeps nothing and says no hello", his); await rob.ctx.close();
}

/* ── The doors ── */
if (doing('door')) {
  part('door'); reset();
  const d = await device(null); const { page } = d; await d.go('/'); await page.waitForSelector('.ca-door form'); ok((await d.text()).includes(C.signIn.title), 'Sign in');
  await page.getByLabel(C.signIn.who).fill(server.stores.call_leads.find(l => l._id === D.lead).phone || server.stores.call_leads.find(l => l._id === D.lead).email); await page.getByLabel(C.signIn.code).fill(CODE); await page.getByRole('button', { name: C.signIn.submit }).click();
  await page.waitForFunction(() => window.__see.wel, null, { timeout: 6000 }).catch(() => {}); await later(100); let s = await d.see(); ok(s.wel !== null && /Good evening, Damian/.test(s.words), 'after Sign in on Home the hello plays', s); await page.waitForFunction(() => window.__see.gone, null, { timeout: 4000 }).catch(() => {}); await home(d); ok((await d.see()).gone !== null, 'and goes by itself');
  await d.go('/'); await home(d); ok((await d.see()).wel === null, 'once');
  /* A slow door says so, on a device that knows nobody, on a setup link and on the button they tapped. */
  await page.evaluate(() => fetch('/api/app/signout', { method: 'POST' })); await page.evaluate(() => localStorage.clear()); reset(); server.setDelay(6500, ME); await d.go('/', { waitUntil: 'commit' }); await later(4300); ok(!(await d.text()).includes(W.slow), 'who they are on a slow connection: no line before five seconds'); await later(1200); ok((await d.text()).includes(W.slow), 'and the line at five'); await page.waitForSelector('.ca-door form'); ok(!(await d.text()).includes(W.slow), 'gone with the answer');
  reset(); server.setDelay(6500, /\/api\/app\/token/); await d.go(`/c/${D.token}`, { waitUntil: 'commit' }); await later(5700); ok((await d.text()).includes(W.slow), 'a setup link says it too'); await page.waitForSelector('.ca-door form'); await later(5200); /* they take their time over the card */
  const enter = async () => { await page.getByLabel(C.signIn.code).fill(CODE); await page.getByRole('button', { name: C.signIn.submit }).click(); };
  reset(); server.setDelay(6500, /\/api\/app\/signin/); await enter(); await later(4000); ok(!(await d.text()).includes(W.slow), 'Sign in: no line before five seconds of its own'); await later(1500); ok((await d.text()).includes(W.slow), 'and the line at five'); await home(d); await page.evaluate(() => fetch('/api/app/signout', { method: 'POST' })); await d.go(`/c/${D.token}`); await page.waitForSelector('.ca-door form');
  /* The code was right and the door could not say who they are: that is what they read, never Sign in again. */
  reset(); server.failNext(ME, 500); await enter(); await page.locator('[data-state="failed"]').waitFor({ timeout: 5000 }).catch(() => {}); ok(await page.locator('[data-state="failed"]').count() === 1, 'signed in, and the next read failed: it says so', (await d.text()).slice(0, 80)); await page.locator('[data-state="failed"]').click({ timeout: 2000 }).catch(() => {}); await home(d).catch(() => {}); ok(/Good evening, Damian/.test(await d.text()), 'and Try again takes them in');
  /* Another person's link on this device. */
  await d.go(`/c/${S.token}`); await page.waitForSelector('.ca-door form'); ok(!/Damian|Northside/.test(await d.text()), "another person's link never shows the last one's name"); await page.getByLabel(C.signIn.code).fill(CODE); await page.getByRole('button', { name: C.signIn.submit }).click(); await home(d); await later(200); ok(!/Damian|Northside/.test(await d.text()) && /Sharon/.test(await d.kept()), 'nor does their Home, and it keeps their own'); await d.ctx.close();
}

/* ── The very first welcome ── */
if (doing('first')) {
  part('first'); await server.close(); server = await startPortalServer({ dist, tour: false });
  for (const l of server.stores.call_leads) if (l._id === D.lead) delete l.portal.code;
  const d = await device(null); const { page } = d; await d.go(`/c/${D.token}`); await page.getByLabel(C.set.first, { exact: true }).fill('4826'); await page.getByRole('button', { name: C.set.next }).click(); await page.getByLabel(C.set.again, { exact: true }).fill('4826'); server.setDelay(500, READ); await page.getByRole('button', { name: C.set.save }).click();
  await page.waitForSelector('[data-first-time]', { timeout: 8000 }).catch(() => {}); let s = await d.see(); ok(s.first !== null && s.gap === 0, 'Set your code goes straight to the first welcome: no spinner and no empty screen between', s); server.setDelay(0);
  const t = await page.locator('[data-first-time]').innerText().catch(() => ''); ok(t.includes(W.welcome('Damian')) && t.includes('Your posts, payments, files and anything I need from you are all here.') && t.includes(W.showMe) && t.includes(W.look), 'it says who they are, what is here and both ways on', t.replace(/\s+/g, ' ')); await d.shot('first-time');
  ok(s.wel === null, 'and never both welcomes'); await later(5000); ok(await page.locator('[data-first-time]').count() === 1, 'it waits for them: still there after five seconds'); ok(await d.kept() === null, 'and nothing is kept until it is answered');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); ok(await page.evaluate(() => !!document.activeElement.closest('[data-first-time]')), 'the keyboard stays on it');
  const before = server.requests().filter(r => r.action === 'tour').length; await page.getByRole('button', { name: W.look }).click(); await page.waitForSelector('[data-first-time]', { state: 'detached' }); await later(300); ok(server.requests().filter(r => r.action === 'tour').length === before + 1, 'a tap says so once to the server'); await home(d); ok(/Good evening, Damian/.test(await d.text()), 'and Home is behind it');
  /* A read the server answered before it heard: the screen they just left does not come back over what they are doing. */
  await page.route(u => READ.test(u.pathname + u.search), async (route) => { if (route.request().method() !== 'GET') return route.continue(); const a = await route.fetch(); const j = await a.json(); j.tour = { ...j.tour, started: false }; return route.fulfill({ response: a, json: j }); });
  await page.evaluate(() => { globalThis.__vzPin.extra += 120000; document.dispatchEvent(new Event('visibilitychange')); }); await later(900); ok(await page.locator('[data-first-time]').count() === 0, 'and an answer that crossed with it does not bring it back'); await page.unroute(() => true).catch(() => {}); await page.unrouteAll();
  await d.go('/'); await home(d); await later(400); s = await d.see(); ok(s.first === null && s.wel === null, 'it never comes back, and the hello waits for the next part of the day', s); await page.evaluate(() => { localStorage.clear(); }); await d.go('/'); await home(d); await later(300); ok((await d.see()).first === null, 'on any device'); await d.ctx.close();
}

console.log(`\nportal-open-ui-test: ${passes} passed, ${fails} failed`);
await browser.close(); await server.close(); process.exit(fails ? 1 : 0);
