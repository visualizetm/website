#!/usr/bin/env node
/* Posts inside the client's portal, in a browser on the REAL handlers (portal next, milestone 3; docs/portal-approved/SPEC.md
 * section 2). scripts/portal-serve.mjs serves the built app and the real api/ over the approved accounts (Damian, Sharon) with the
 * clock at Monday, December 28 2026, 5:30 PM New York, so a month's edge is always in it and nothing depends on today.
 *
 *   frame      every Posts screen at 320, 390, 768, 1024 and 1440: one top bar and one menu, the portal's, never the planner's own;
 *              one filled button; no sideways scroll; the pill's five pages with 44px targets and no cut or touching name, at the
 *              largest text too; a bar's names whole and, on a computer, under the 640px column
 *   links      every address the planner ever had, signed in and signed out, for the person and for a business on the account; a
 *              push opened signed out lands on its post after the code
 *   review     approve, ask for a change with a reason, Next post, the carousel by its arrows and by a swipe, the menu's count
 *              following, a post taken back while it is open, one filled answer at the end, Back to Home
 *   post       Post it in 4 taps on its day and not before, Tell me it's up, a post from another month by its link, one that is gone
 *   ideas      an idea sent, and where it stands
 *   moves      Back from everything, the edge swipe and never on a carousel, Escape once, a message over the menu and over a bar,
 *              nothing moves under reduced motion
 *   trouble    a read that failed and Try again, a send that failed and Try again, a send that fails after Back, one bad read and then
 *              good ones, a pull that reads the posts again, the planner turned off while they are in it
 *   hurry      a double tap on Next post never says yes to the post behind it, a double click on Approve is one yes, a post answered on
 *              another phone is passed over
 *   people     Sign out with a read on its way, then another client on the same page; a session that ends in the middle of a review
 *   reader     390 and 1440 by keyboard: focus and its words after Review, Approve, Next post, Send and Back to Home; arrows in the
 *              reasons
 *   business   a business on Sharon's account shows its own posts and an approve lands on it (read from the database)
 *   preview    Rob's preview writes nothing
 *   alone      a client with a planner and no portal keeps the planner's own page
 *
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-posts-ui-test.mjs        about two and a half minutes; needs a built dist/
 *   POSTS_DIST=<dir>    another build          POSTS_ONLY=frame,links   only those parts (the guard proof uses it)
 *   POSTS_SHOTS=<dir>   saves a picture of every screen in the frame part */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';
import { COPY } from '../src/shared/copy.js';
import { oldPickOf } from '../src/clientapp/oldLinks.js';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.POSTS_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.POSTS_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const P = COPY.planner; const R = P.review; const K = COPY.carousel;
let passes = 0; let fails = 0;
const ok = (c, m, why = '') => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}${why ? ` (${typeof why === 'string' ? why : JSON.stringify(why)})` : ''}`); } };

const D = ACCOUNTS.damian; const S = ACCOUNTS.sharon;
const CODE = '4831'; // the code scripts/client-signin.mjs sets on every sample account
const PLAN = `plnr${D.token.slice(4)}`;
const pid = (n, tag = 'da') => tag + (0xa0 + n).toString(16).padStart(22, '0');
/* The accounts' posts: 1 to 3 wait (Dec 30, Jan 1 a carousel of four, Jan 3), 4 goes up today, 5 on Dec 31, 6 on Jan 2, 8 is the live ad. */
const WAIT = [pid(1), pid(2), pid(3)]; const TODAY = pid(4); const LATER = pid(6);
const s = await startPortalServer({ dist: process.env.POSTS_DIST || 'dist', api: 'api', account: 'all' });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
const leadOf = (id) => s.stores.call_leads.find(l => String(l._id) === id);
const postOf = (id) => s.stores.posts.find(p => String(p._id) === id);
const wrote = () => s.requests().filter(r => r.method === 'POST' && r.path === '/api/planner').length;

async function open(as, width = 390, { init, ...opts } = {}) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: width >= 1024 ? 900 : phone ? 844 : 1024 }, hasTouch: width < 1024, isMobile: phone, timezoneId: 'America/New_York', locale: 'en-US', serviceWorkers: 'block', ...opts });
  await ctx.addInitScript(clockInit);
  await ctx.addInitScript(() => { try { localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  if (init) await ctx.addInitScript(init);
  if (as) await ctx.addCookies([s.cookieFor(as)]);
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  return Object.assign(page, { errors, done: () => ctx.close() });
}
const go = (p, path) => p.goto(s.base + path, { waitUntil: 'domcontentloaded' });
const at = (p) => p.url().replace(s.base, '');
const sees = (p, sel, t = 7000) => p.locator(sel).first().waitFor({ timeout: t }).then(() => true).catch(() => false);
const lands = (p, path, t = 7000) => p.waitForURL(u => (u.pathname + u.search) === path, { timeout: t }).then(() => true).catch(() => false);
const text = (p, sel) => p.locator(sel).first().innerText({ timeout: 3000 }).then(t => t.replace(/\s+/g, ' ').trim()).catch(() => '');
const count = (p, sel) => p.locator(sel).count();
const tap = (p, sel) => p.locator(sel).first().click();
const wait = (p, ms) => p.waitForTimeout(ms);
const box = (p, sel) => p.locator(sel).first().boundingBox();
const ready = (p, screen) => sees(p, `.pa-root[data-screen="${screen}"] .pl[data-page="posts"][data-state="ready"]`);
/* The number in the menu: the pill's button, or the side menu's row. */
const menuSays = (p) => p.evaluate(() => { const b = [...document.querySelectorAll('.sh-tab, .pa-side button, .pa-side a')].find(x => /^Posts/.test(x.getAttribute('aria-label') || x.textContent.trim())); return b ? b.getAttribute('aria-label') || b.textContent.replace(/\s+/g, ' ').trim() : ''; });
const until = async (fn, want, t = 5000) => { const end = Date.now() + t; let v; do { v = await fn(); if (want(v)) return v; await new Promise(r => setTimeout(r, 80)); } while (Date.now() < end); return v; };
const part = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; s.reset(); console.log(`# ${name}`); try { await fn(); } catch (e) { ok(false, `${name}: the walk stopped`, String(e?.message || e).split('\n')[0]); } };
/* The phone's largest text, forced the way src/clientapp/textSize.js writes it. */
const LARGEST = () => { const put = () => { const r = document.documentElement; if (r && r.style.getPropertyValue('--v-text-scale') !== '1.35') r.style.setProperty('--v-text-scale', '1.35'); }; new MutationObserver(put).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] }); put(); };

const SCREENS = [['posts', '/app/posts'], ['posts-review', '/app/posts/review'], ['post', `/app/posts/${TODAY}`], ['posts-ideas', '/app/posts/ideas']];
/* What is on the screen, read once: the frames, the filled buttons, what runs off, the pill's pages, the bar. */
const look = (p) => p.evaluate(() => {
  const shown = (el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && !el.closest('.is-hidden, [aria-hidden="true"]'); };
  const all = (q) => [...document.querySelectorAll(q)].filter(shown);
  const names = (els) => els.map(e => String(e.className).split(' ')[0]);
  const pill = all('.sh-tab').map((b) => { const r = b.getBoundingClientRect(); const l = b.querySelector('.sh-tab-label'); const q = l.getBoundingClientRect(); return { name: l.textContent, w: r.width, h: r.height, left: q.left, right: q.right, cut: l.scrollWidth > l.clientWidth + 1 }; });
  const col = document.querySelector('.pa-main')?.getBoundingClientRect(); const bar = all('.pa-bar')[0]?.getBoundingClientRect();
  return {
    tops: names(all('.pa-phone-top, .pa-top, .pa-desk-top')), menus: names(all('.sh-tabs-glass, .pa-side')), own: names([...document.querySelectorAll('.pl-tabs, .pl-top, .pl-gear, .pl-fab, .pl-actionbar, .pl-toast')]),
    filled: all(':is(.pa-col, .pa-bar-slot) :is(.v-btn--primary:not(.pa-msg), .pl-btn:not(.pl-btn--secondary))').map(b => b.textContent.trim()),
    off: document.documentElement.scrollWidth - window.innerWidth,
    out: all('.pa-root .pl *').filter(e => { const r = e.getBoundingClientRect(); return (r.right > window.innerWidth + 1 || r.left < -1) && !e.closest('.pl-car-track'); }).slice(0, 3).map(e => String(e.className)),
    pill, bar: bar && { left: bar.left, right: bar.right, bottom: bar.bottom }, col: col && { left: col.left, right: col.right },
    cut: all('.pa-bar button').filter((b) => { const g = document.createRange(); g.selectNodeContents(b); const t = g.getBoundingClientRect(); const r = b.getBoundingClientRect(); return t.left < r.left + 4 || t.right > r.right - 4 || t.height > r.height; }).map(b => b.textContent.trim()),
  };
});

await part('frame', async () => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const p = await open('damian', width); const wide = width >= 1024;
    const seen = [];
    for (const [screen, path] of SCREENS) {
      await go(p, path); const here = await ready(p, screen); await wait(p, 350);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${screen}-${width}.png` });
      seen.push({ screen, here, ...(await look(p)) });
    }
    const bad = (f) => seen.filter(x => !f(x)).map(x => ({ screen: x.screen, tops: x.tops, menus: x.menus, own: x.own, filled: x.filled, off: x.off, out: x.out, cut: x.cut }));
    let b = bad(x => x.here && x.tops.length === 1 && x.menus.length === (wide || x.screen === 'posts' ? 1 : 0));
    ok(!b.length, `${width}: one top bar and one menu on every Posts screen, and no menu over a focused one on a phone`, b);
    b = bad(x => x.here && x.own.length === 0);
    ok(!b.length, `${width}: the planner's own bar, tabs, gear and + are never inside the portal`, b);
    b = bad(x => x.off <= 0 && !x.out.length && x.filled.length <= 1 && !x.cut.length);
    ok(!b.length, `${width}: nothing runs off the screen, one filled button at most, and a bar's names are whole`, b);
    const review = seen[1];
    if (wide) ok(review.bar && Math.abs(review.bar.left - review.col.left) <= 1 && Math.abs(review.bar.right - review.col.right) <= 1 && review.col.right - review.col.left <= 640 && Math.abs(review.bar.bottom - 900) <= 1, `${width}: the bar is stuck under the review's own 640px column`, review);
    else ok(review.bar && Math.abs(review.bar.bottom - (width < 768 ? 844 : 1024)) <= 1, `${width}: the bar is at the bottom of the screen`, review.bar);
    ok(!p.errors.length, `${width}: no script error`, p.errors);
    await p.done();
  }
  for (const [width, big] of [[320, false], [320, true], [390, true]]) {
    const p = await open('damian', width, { init: big ? LARGEST : undefined });
    await go(p, '/app/posts'); await ready(p, 'posts'); await wait(p, 300);
    const { pill, off, out } = await look(p); const what = `${width}${big ? ' with the largest text' : ''}`;
    ok(pill.map(t => t.name).join() === 'Home,Posts,Project,Money,Files' && pill.every(t => t.w >= 44 && t.h >= 44), `${what}: five pages in the pill, each 44px or more`, pill);
    ok(pill.every(t => !t.cut) && pill.every((t, i) => !i || t.left - pill[i - 1].right >= 4), `${what}: no name is cut and none touches the next`, pill);
    if (big) {
      ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.pl-review-now')).fontSize)) > 20 && off <= 0 && !out.length, `${what}: the words grew and nothing runs off`, { off, out });
      await go(p, '/app/posts/review'); await ready(p, 'posts-review'); await wait(p, 300);
      const x = await look(p); ok(!x.cut.length && x.off <= 0, `${what}: Ask for a change and Approve are whole`, x.cut);
    }
    await p.done();
  }
});

await part('links', async () => {
  const p = await open('damian');
  const olds = [['/app/planner', '/app/posts', 'posts'], ['/app/planner?review=1', '/app/posts/review', 'posts-review'], [`/app/planner?post=${LATER}`, `/app/posts/${LATER}`, 'post'], ['/app/planner?post=../x', '/app/posts', 'posts'], ['/app/planner?tab=ideas', '/app/posts/ideas', 'posts-ideas'], ['/app/planner?ideas=1', '/app/posts/ideas', 'posts-ideas'], ['/app/planner?tab=calendar', '/app/posts', 'posts'],
    [`/app/planner/${PLAN}`, '/app/posts', 'posts'], [`/app/planner/${PLAN}?post=${LATER}`, `/app/posts/${LATER}`, 'post']];
  for (const [from, to, screen] of olds) { await go(p, from); const where = await lands(p, to); ok(where && await ready(p, screen), `signed in, ${from.replace(PLAN, ':token')} lands on ${to.replace('/app', '')}`, at(p)); }
  await go(p, '/app/planner?tab=ads');
  ok(await lands(p, '/app/posts') && await sees(p, '.po-cal .pl-seg-opt.is-on[data-seg="ads"]') && oldPickOf('?tab=home&day=soon&at=x') === null, 'signed in, /planner?tab=ads lands on Posts with Ads picked');
  await tap(p, '.pl-seg-opt[data-seg="posts"]'); await tap(p, '[data-row="ideas"]'); await ready(p, 'posts-ideas'); await p.goBack(); await ready(p, 'posts');
  ok(await sees(p, '.pl-seg-opt.is-on[data-seg="posts"]', 1500), 'and what they pick after that stays when they come back');
  await go(p, '/app/planner?tab=calendar&day=2027-01-03'); ok(await lands(p, '/app/posts') && await until(() => text(p, '.po-cal'), v => /January/.test(v)).then(v => /January/.test(v)), 'signed in, /planner?day= opens the calendar on that month', await text(p, '.po-cal'));
  await go(p, `/app/planner?review=1&at=${WAIT[1]}`); ok(await lands(p, '/app/posts/review') && await sees(p, '.pl-review .pl-car'), 'signed in, a review link that names a post starts on that post', at(p));
  await p.done();
  /* Signed out: the code first, then the same place. */
  const enter = async (page, who) => { await sees(page, 'input[name="password"]'); if (who) await page.fill('input[name="username"]', who); await page.fill('input[name="password"]', CODE); await tap(page, 'button[type="submit"]'); };
  const outs = [['/app/planner', '/app/posts', 'an old bookmark'], ['/app/planner?review=1', '/app/posts/review', 'an old review push, its query read before the code'], [`/app/planner?post=${LATER}`, `/app/posts/${LATER}`, 'an old push for one post, its query read before the code'], ['/app/planner?tab=ideas', '/app/posts/ideas', 'an old idea push'],
    [`/app/posts/${LATER}`, `/app/posts/${LATER}`, 'a push for a post']];
  for (const [from, to, what] of outs) { const q = await open(null); await go(q, from); await enter(q, 'damian@example.com'); ok(await lands(q, to) && await sees(q, '.pl[data-page="posts"][data-state="ready"]'), `signed out, ${what} (${from.replace('/app', '').replace(LATER, '<id>')}) opens on ${to.replace('/app', '').replace(LATER, '<id>')}`, at(q)); await q.done(); }
  const t = await open(null); await go(t, `/app/planner/${PLAN}?review=1`); await enter(t, ''); ok(await lands(t, '/app/posts/review'), "signed out, the planner's old link with its query opens on its screen after the code", at(t)); await t.done();
  /* A post that waits, its page and its picture, from the push Rob's Send makes. */
  const w = await open(null); await go(w, `/app/posts/${WAIT[1]}`); await enter(w, 'damian@example.com'); await ready(w, 'post');
  ok(/Fri, Jan 1/.test(await text(w, '.pl-ph-when')) && await count(w, '.pl-review-this') === 1, "a push for a waiting post opens that post, with one button into the review", await text(w, '.pl-ph')); await w.done();
});

await part('review', async () => {
  const p = await open('damian'); await go(p, '/app/posts'); await ready(p, 'posts');
  ok(await menuSays(p) === COPY.clientApp.side.postsNeed(4) && await text(p, '.pa-page-line') === P.posts.needLine(3) && await text(p, '.pl-review-now') === P.home.reviewN(3), 'three wait and one goes up today: the menu says four, the line and the button say three', [await menuSays(p), await text(p, '.pa-page-line')]);
  await tap(p, '.pl-review-now'); await ready(p, 'posts-review');
  ok(await text(p, '.pa-top-title') === '1 of 3' && at(p) === '/app/posts/review' && await count(p, '.sh-tabs:not(.is-hidden)') === 0, 'Review opens on 1 of 3 with no menu', await text(p, '.pa-top-title'));
  const first = postOf(WAIT[0]); const cap = await box(p, '.pl-rcaption .pl-words'); const pic = await box(p, '.pl-review .pl-rpost-media'); const bar = await box(p, '.pa-bar .pa-bar-note'); const yes = await box(p, '.pa-bar .pl-approve');
  ok(await text(p, '.pl-rcaption .pl-words') === first.caption && !/#\w/.test(await text(p, '.pl-review')) && pic && cap && cap.y >= pic.y + pic.height - 1, 'the whole caption is under the picture, and no hashtag', await text(p, '.pl-rcaption'));
  ok(await text(p, '.pa-bar .pa-bar-note') === 'Check every name, number and spelling before you say yes.' && bar && yes && bar.y + bar.height <= yes.y, 'over the two answers, what to check before a yes', [await text(p, '.pa-bar .pa-bar-note'), bar, yes]);
  await tap(p, '.pl-ask'); await sees(p, '.po-sheet .pl-reason');
  ok(await p.locator('.pl-send-change').isDisabled(), 'Send to Rob waits for a reason or a line');
  await p.locator('.pl-reason').filter({ hasText: P.change.rows.words }).click(); await p.fill('.po-sheet textarea', 'Say wash, not clean.'); await tap(p, '.pl-send-change');
  await sees(p, '.pl-approved[data-sent-back]');
  const asked = postOf(WAIT[0]);
  ok(asked.status === 'making' && asked.changeReason === 'words' && asked.clientNote === 'Say wash, not clean.' && !!asked.decidedAt, 'a change asked is on the post, with its reason and their words', { status: asked.status, reason: asked.changeReason, note: asked.clientNote });
  ok(await text(p, '.pl-approved-title') === P.approved.sentTitle && await text(p, '.pl-next') === P.approved.next(2) && await count(p, '.po-sheet') === 0, 'it says it was sent, and Next post, 2 left', await text(p, '.pl-next'));
  await tap(p, '.pl-next');
  ok(await until(() => text(p, '.pa-top-title'), v => v === '2 of 3') === '2 of 3' && await text(p, '.pl-car-count') === K.counter(1, 4), 'Next post is the carousel, 2 of 3, picture 1 of 4', await text(p, '.pl-car-count'));
  await tap(p, '.pl-car-next');
  ok(await until(() => text(p, '.pl-car-count'), v => v === K.counter(2, 4)) === K.counter(2, 4), "the carousel's arrow goes to picture 2", await text(p, '.pl-car-count'));
  await until(() => p.locator('.pl-car-track').evaluate(e => Math.abs(e.scrollLeft - e.clientWidth)), v => v <= 1); // at rest on picture 2 before the finger comes down
  const cdp = await p.context().newCDPSession(p); const b = await box(p, '.pl-car-track');
  await swipe(cdp, p, b.x + b.width - 60, b.y + 200, b.x + 40, b.y + 205);
  ok(await until(() => text(p, '.pl-car-count'), v => v === K.counter(3, 4)) === K.counter(3, 4) && at(p) === '/app/posts/review', 'a swipe goes to picture 3 and leaves the review where it is', await text(p, '.pl-car-count'));
  await tap(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]');
  ok(postOf(WAIT[1]).status === 'approved' && !!postOf(WAIT[1]).approvedAt && await text(p, '.pl-approved-title') === P.approved.setFor('Fri, Jan 1 at 5:30 PM'), 'Approve is on the post, and it says when it goes out', await text(p, '.pl-approved-title'));
  ok(s.pushes().every(x => !/wash|clean|paint/i.test(`${x.title} ${x.body}`)), 'no push carries a caption or their words', s.pushes());
  await p.goBack(); await ready(p, 'posts');
  ok(await until(() => menuSays(p), v => v === COPY.clientApp.side.postsNeed(2)) === COPY.clientApp.side.postsNeed(2) && await text(p, '.pl-review-now') === P.home.reviewN(1), 'Back is Posts, the button says 1, and the menu 2 with the one to put up today', await menuSays(p));
  await tap(p, '.pl-review-now'); await ready(p, 'posts-review'); await tap(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]');
  ok(await text(p, '.pl-next') === P.approved.done, 'the last one says Finish'); await tap(p, '.pl-next'); await sees(p, '[data-done]');
  ok(await text(p, '[data-done] h2') === R.doneTitle && await text(p, '[data-done] .lead') === R.doneLine(1, 0) && (await look(p)).filled.length === 1 && await count(p, '.pl-review-done') === 0, "then the portal's own Done screen: how this review went, one way on", await text(p, '[data-done]'));
  await tap(p, '[data-action="home"]');
  ok(await lands(p, '/app') && await until(() => menuSays(p), v => v === COPY.clientApp.side.postsNeed(1)) === COPY.clientApp.side.postsNeed(1), "Back to Home, and the menu is left with the one to put up today", [at(p), await menuSays(p)]);
  await go(p, '/app/posts/review');
  ok(await lands(p, '/app/posts') && await until(() => text(p, '.pa-page-line'), v => v === P.posts.todayLine(1)) === P.posts.todayLine(1) && await count(p, '.pl-review-now') === 0, 'a review link with nothing waiting is Posts, and it says so', [at(p), await text(p, '.pa-page-line')]);
  await p.done();
  /* A post Rob took back while it was open. */
  s.reset(); const q = await open('damian'); await go(q, '/app/posts/review'); await ready(q, 'posts-review');
  postOf(WAIT[0]).status = 'making'; await tap(q, '.pl-approve');
  ok(await sees(q, `.v-toast:has-text("${P.toast.stale}")`) && postOf(WAIT[0]).status === 'making' && !postOf(WAIT[0]).approvedAt, 'a post taken back meanwhile says so, and nothing is approved', await text(q, '.v-toasts'));
  ok(await until(() => text(q, '.pl-rpost-kind'), v => /Carousel/.test(v)) !== '' && await count(q, '.pl-approve') === 1, 'and the next one shows');
  await q.done();
});

await part('post', async () => {
  const p = await open('damian'); await go(p, `/app/posts/${LATER}`); await ready(p, 'post');
  ok(await count(p, '.pl-postit') === 0 && await text(p, '.pl-onday') === P.post.onDay('Sat, Jan 2') && await count(p, '.pa-bar .pl-btn') === 0, 'before its day there is no Post it, and it says which day', await text(p, '.pl-onday'));
  await go(p, '/app/posts'); await ready(p, 'posts');
  ok((await p.locator('.pl-frow').first().innerText()).includes('Today 6:00 PM') && await p.locator('.pl-week .pl-day-n, .pl-week button').count() >= 7, 'Ready to post starts with today');
  const rows = await p.locator('.po-l .pl-frow').allInnerTexts();
  ok(rows.length === 3 && /Sat 12:00 PM/.test(rows[2]), 'on December 28 the list crosses into January', rows);
  ok((await p.locator('.pl-week button').evaluateAll(els => els.map(e => e.getAttribute('aria-label') || e.textContent))).filter(t => /Jan|Friday 1|Fri 1|\b1\b/.test(t)).length > 0 && await count(p, '.pl-week .pl-sdot, .pl-week [class*="dot"]') >= 6, "this week has January's days with their dots");
  await p.locator('.po-l .pl-frow').first().locator('button, a').first().click();
  ok(await lands(p, `/app/posts/${TODAY}`) && await count(p, '.pl-step-btn') === 4, 'on its day the post opens on its 4 taps', at(p));
  await p.locator('.pl-step-btn').nth(3).click();
  ok(await until(async () => postOf(TODAY).status, v => v === 'posted') === 'posted' && postOf(TODAY).postedBy === 'client', "Tell me it's up marks it posted, by them", postOf(TODAY).status);
  ok(await sees(p, '.pl-step.is-done') && await count(p, '.pl-postit') === 1, 'and the four taps stay on screen, ticked', await text(p, '.pl-postpage'));
  /* Another month, by its link; one that is gone; one that is not theirs. */
  s.stores.posts.push({ ...postOf(LATER), _id: pid(0x20), date: '2027-03-09', month: '2027-03', caption: 'Spring opens soon.' }, { ...postOf(LATER), _id: pid(1, '5a'), leadId: S.lead, caption: 'Not his.' });
  const q = await open('damian'); await go(q, `/app/posts/${pid(0x20)}`); await ready(q, 'post');
  ok(/Tue, Mar 9/.test(await text(q, '.pl-ph-when')) && /Spring opens soon/.test(await text(q, '.pl-ph-title')), 'a post from another month opens by its link', await text(q, '.pl-ph'));
  for (const [id, what] of [[pid(0x77), 'a post that is gone'], [pid(1, '5a'), "another client's post"]]) { await go(q, `/app/posts/${id}`); ok(await sees(q, '.pl-error') && /plan/.test(await text(q, '.pl-error')) && !/Not his/.test(await text(q, '.pa-root')), `${what} says it is off the plan, with a way back`, await text(q, '.pa-col')); }
  await tap(q, '.pl-error .pl-btn'); ok(await lands(q, '/app/posts'), 'and that button is Posts', at(q));
  await q.done(); await p.done();
});

await part('ideas', async () => {
  const p = await open('damian'); await go(p, '/app/posts'); await ready(p, 'posts'); const had = s.stores.suggestions.length;
  await tap(p, '.pl-suggest'); await sees(p, '.pl-idea-text'); ok(await p.locator('.pl-send-idea').isDisabled(), 'an idea with no words can not be sent');
  await p.fill('.pl-idea-text', 'A post about the pickup special\nThis weekend only'); await p.locator('.po-sheet .pl-chip').filter({ hasText: P.ideaSheet.kinds.video }).click(); await tap(p, '.pl-send-idea');
  ok(await sees(p, `.v-toast:has-text("${P.toast.ideaSent}")`), 'it says it was sent and where the answer shows');
  const t = await box(p, '.v-toast'); const m = await box(p, '.sh-tabs-row');
  ok(t && m && t.y + t.height <= m.y, 'the message is above the menu, not on it', { t, m });
  const idea = s.stores.suggestions[had];
  ok(idea?.subject === 'A post about the pickup special' && idea.kind === 'video' && String(idea.leadId) === D.lead && idea.status === 'new', 'the idea is in, as a video, for them', idea);
  ok(await text(p, '[data-row="ideas"] .pa-row-line') === P.posts.ideasSent(2), 'Your ideas counts it', await text(p, '[data-row="ideas"]'));
  await tap(p, '[data-row="ideas"]'); await ready(p, 'posts-ideas');
  ok(await count(p, '.pl-idea') === 2 && /pickup special/.test(await text(p, '.pl-idea')), 'and it is first in the list', await text(p, '.pl-ideas'));
  await p.done();
});

/* A finger: down, along, up, the way scripts/gesture-test.mjs drives one. */
async function swipe(cdp, p, x0, y0, x1, y1, { hold = false } = {}) {
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await t('touchStart', x0, y0); for (let i = 1; i <= 10; i++) { await t('touchMove', x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10); await wait(p, 16); }
  if (!hold) { await t('touchEnd'); await wait(p, 350); }
  return () => t('touchEnd');
}
await part('moves', async () => {
  const p = await open('damian'); await go(p, '/app/posts'); await ready(p, 'posts'); const cdp = await p.context().newCDPSession(p);
  await tap(p, '.pl-review-now'); await ready(p, 'posts-review'); await tap(p, '.pl-approve'); await sees(p, '.pl-approved'); await tap(p, '.pl-next'); await sees(p, '.pl-car');
  const c = await box(p, '.pl-car-track');
  await swipe(cdp, p, Math.max(c.x + 1, 6), c.y + 220, 330, c.y + 222); await wait(p, 500);
  ok(at(p) === '/app/posts/review' && await count(p, '.pl-car') === 1, 'a drag from the edge that starts on a carousel is the carousel, never Back', at(p));
  const up = await swipe(cdp, p, 6, 120, 200, 122, { hold: true });
  const moved = await p.evaluate(() => [document.querySelector('.pa-col'), document.querySelector('.pa-bar-slot')].map(e => new DOMMatrixReadOnly(getComputedStyle(e).transform).m41));
  ok(moved[0] > 100 && Math.abs(moved[0] - moved[1]) <= 2, 'the page and its bar both follow the finger', moved);
  await up(); ok(await lands(p, '/app/posts') && await ready(p, 'posts'), 'and letting go past the line is Back, to Posts', at(p));
  /* Back from everything: one level, then the page it belongs to when nothing led there. */
  for (const [screen, path] of SCREENS.slice(1)) { const q = await open('damian'); await go(q, path); await ready(q, screen); await tap(q, '.pa-back'); ok(await lands(q, '/app/posts') && await ready(q, 'posts'), `Back from ${path.replace('/app', '').replace(TODAY, '<id>')} opened cold is Posts`, at(q)); await q.done(); }
  await tap(p, '[data-row="ideas"]'); await ready(p, 'posts-ideas'); await tap(p, '.pa-back'); await lands(p, '/app/posts');
  await tap(p, '.sh-tab >> nth=0'); await lands(p, '/app'); await p.evaluate(() => { history.pushState({ usr: { pa: true }, key: 'fromhome', idx: (history.state?.idx || 0) + 1 }, '', '/app/posts/ideas'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); });
  await ready(p, 'posts-ideas'); await tap(p, '.pa-back'); ok(await lands(p, '/app'), 'Back from a screen opened from Home is Home', at(p));
  await p.done();
  /* Escape on a computer: the sheet first, then Back, one each. A message sits over the bar. */
  const d = await open('damian', 1440); await go(d, '/app/posts'); await ready(d, 'posts'); await tap(d, '.pl-review-now'); await ready(d, 'posts-review');
  /* What it says is read before a yes: on arrival the caption is on the screen over the answers, at a laptop's sizes too. */
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
    await d.setViewportSize(size); await wait(d, 300);
    const words = await box(d, '.pl-rcaption .pl-words'); const over = await box(d, '.pa-bar'); const pic = await box(d, '.pl-review .pl-rpost-media');
    ok(words && over && pic && words.y > 0 && words.y + words.height <= over.y && pic.width >= 280 && (words.x >= pic.x + pic.width || words.y >= pic.y + pic.height), `${size.width} by ${size.height}: the caption shows whole before the answers, clear of the picture`, [words, over, pic]);
  }
  await d.setViewportSize({ width: 1440, height: 900 }); await wait(d, 300);
  await tap(d, '.pl-ask'); await sees(d, '.po-sheet'); await wait(d, 300); await d.keyboard.press('Escape'); await wait(d, 500);
  ok(await count(d, '.po-sheet') === 0 && at(d) === '/app/posts/review', 'Escape closes the sheet and nothing else', at(d));
  await d.keyboard.press('Escape'); ok(await lands(d, '/app/posts'), 'a second Escape is Back', at(d)); await wait(d, 400); await d.keyboard.press('Escape'); await wait(d, 300); ok(at(d) === '/app/posts', 'and on a page it does nothing', at(d));
  await d.done();
  for (const width of [390, 1440]) {
    s.reset(); const q = await open('damian', width, { permissions: ['clipboard-read', 'clipboard-write'] }); await go(q, '/app/posts/review'); await ready(q, 'posts-review'); await tap(q, '.pl-approve'); await sees(q, '.pl-approved'); await tap(q, '.pl-copy-caption'); await sees(q, '.v-toast'); await wait(q, 350);
    const t = await box(q, '.v-toast'); const b = await box(q, '.pa-bar .pl-btn'); ok(t && b && (t.y + t.height <= b.y || t.y >= b.y + b.height || t.x >= b.x + b.width * 2 + 40), `${width}: a message is clear of the bar's buttons`, { t, b }); await q.done();
  }
  /* Reduced motion: nothing on a Posts screen moves. */
  const r = await open('damian', 390, { reducedMotion: 'reduce' });
  for (const [screen, path] of SCREENS) { await go(r, path); await ready(r, screen); const n = await r.evaluate(() => document.getAnimations().filter(a => a.effect?.getComputedTiming().duration > 20 && a.playState === 'running').map(a => a.animationName || a.transitionProperty)); ok(!n.length, `reduced motion: nothing moves on ${screen}`, n); }
  await r.done();
});

await part('trouble', async () => {
  const p = await open('damian'); s.failNext(/^\/api\/planner/, 500); await go(p, '/app/posts');
  ok(await sees(p, '.pa-root[data-screen="posts"] .pa-error') && await text(p, '.pa-error h2, .pa-error h3, .pa-error [class*="title"]') === P.fail.title && await count(p, '.sh-tab') === 5, 'a read that failed says so in the page, with the menu still there', await text(p, '.pa-col'));
  await p.locator('.pa-error button').first().click(); ok(await ready(p, 'posts') && await text(p, '.pl-review-now') === P.home.reviewN(3), 'Try again brings the posts');
  await tap(p, '.pl-review-now'); await ready(p, 'posts-review'); s.failNext(/^\/api\/planner/, 500); await tap(p, '.pl-approve');
  ok(await sees(p, '.pl-review [role="alert"]') && postOf(WAIT[0]).status === 'review' && await count(p, '.pl-approve') === 1, 'an approve that did not land says so and leaves the post there', await text(p, '.pl-review [role="alert"]'));
  await p.locator('.pl-review [role="alert"] button').first().click().catch(() => {}); ok(await sees(p, '.pl-approved[data-approved]') && postOf(WAIT[0]).status === 'approved', 'and Try again sends it once', postOf(WAIT[0]).status);
  /* Back while it is on its way, and it fails: Posts says so. */
  await tap(p, '.pl-next'); await sees(p, '.pl-ask'); await tap(p, '.pl-ask'); await sees(p, '.po-sheet textarea'); await p.fill('.po-sheet textarea', 'Brighter');
  s.setDelay(900, /^\/api\/planner/); s.failNext(/^\/api\/planner/, 500); await tap(p, '.pl-send-change'); await wait(p, 120); await p.goBack(); await ready(p, 'posts');
  ok(await sees(p, `.v-toast:has-text("${P.toast.failed}")`) && postOf(WAIT[1]).status === 'review' && await count(p, '[role="dialog"]') === 0, 'a change that fails after they went Back says so on Posts', [at(p), postOf(WAIT[1]).status]); s.setDelay(0, /^\/api\/planner/);
  /* One bad read a while later, then good ones: what they see catches up by itself. */
  const later = async () => { await tap(p, '.sh-tab >> nth=2'); await lands(p, '/app/project'); await p.evaluate(() => { window.__vzPin.off += 120000; }); await tap(p, '.sh-tab >> nth=1'); await ready(p, 'posts'); await wait(p, 300); };
  s.failNext(/^\/api\/planner/, 500); await later(); const kept = await text(p, '.pl-review-now'); postOf(WAIT[1]).status = 'approved'; await later();
  ok(kept === P.home.reviewN(2) && await until(() => text(p, '.pl-review-now'), v => v === P.home.reviewN(1)) === P.home.reviewN(1), 'a read that failed keeps what was there, and the next visit reads again', [kept, await text(p, '.pl-review-now')]);
  /* A pull reads the posts, not only the portal around them. */
  postOf(WAIT[2]).status = 'approved'; const cdp = await p.context().newCDPSession(p); await p.evaluate(() => window.scrollTo(0, 0)); await swipe(cdp, p, 200, 100, 202, 340);
  ok(await until(() => text(p, '.pa-page-line'), v => v === P.posts.todayLine(1)) === P.posts.todayLine(1) && await count(p, '.pl-review-now') === 0, 'a pull on Posts reads the posts again', await text(p, '.pa-page-line'));
  /* Rob turns the planner off while they are in it: no page that only fails. */
  leadOf(D.lead).planner.enabled = false; await later(); await until(() => count(p, '.pl[data-page="posts"]'), v => v === 0);
  ok(await count(p, '.pl[data-page="posts"]') === 0 && await menuSays(p) === '' && await count(p, '.pa-error') === 0, 'the planner turned off meanwhile: Posts leaves the menu and Home is there', await text(p, '.pa-col'));
  await p.done();
});

await part('hurry', async () => {
  const states = () => WAIT.map(id => postOf(id).status).join();
  const p = await open('damian'); await go(p, '/app/posts/review'); await ready(p, 'posts-review'); await tap(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]'); await wait(p, 300);
  const b = await box(p, '.pl-next'); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await p.touchscreen.tap(x, y); await wait(p, 120); await p.touchscreen.tap(x, y); await wait(p, 700);
  ok(states() === 'approved,review,review' && await text(p, '.pa-top-title') === '2 of 3' && await count(p, '.pl-approve') === 1, 'a double tap on Next post shows the next one and approves nothing', [states(), await text(p, '.pa-top-title')]);
  await tap(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]'); ok(states() === 'approved,approved,review', 'and Approve there works as ever', states()); await p.done();
  s.reset(); const d = await open('damian', 1440); await go(d, '/app/posts/review'); await ready(d, 'posts-review'); s.setDelay(250, /^\/api\/planner/); await d.locator('.pl-approve').dblclick(); await sees(d, '.pl-approved[data-approved]'); await wait(d, 400); s.setDelay(0, /^\/api\/planner/);
  ok(states() === 'approved,review,review' && wrote() === 1, 'a double click on Approve is one yes, on one post', [states(), wrote()]); await d.done();
  /* Answered on another phone: the memory here is old, the read on its way knows. */
  s.reset(); const o = await open('damian'); await go(o, '/app/posts'); await ready(o, 'posts'); await wait(o, 300);
  Object.assign(postOf(WAIT[0]), { status: 'approved', approvedAt: new Date().toISOString() }); await o.evaluate(() => { window.__vzPin.off += 120000; }); await tap(o, '.pl-review-now'); await ready(o, 'posts-review');
  ok(await sees(o, '.pl-review .pl-car') && await sees(o, `.v-toast:has-text("${P.toast.stale}")`) && wrote() === 0, 'a post answered on another phone is passed over in the review, and it says so', [await text(o, '.pa-top-title'), await text(o, '.pl-rpost-kind')]);
  await o.done();
});

await part('people', async () => {
  /* Two people, one phone: a read the first one started comes back after they signed out. */
  for (const x of s.stores.posts) if (String(x._id).startsWith('ee')) x.caption = `Second shop. ${x.caption}`;
  const p = await open('damian'); await go(p, '/app'); await sees(p, '.sh-tab'); s.setDelay(5000, /^\/api\/planner/);
  await tap(p, '.sh-tab >> nth=1'); await lands(p, '/app/posts'); await tap(p, '.sh-tab >> nth=0'); await lands(p, '/app'); await tap(p, '.pa-you-btn'); await p.getByText('Sign out', { exact: true }).last().click();
  const sure = p.locator('[role="dialog"] button', { hasText: 'Sign out' }); if (await sure.count()) await sure.first().click();
  await sees(p, 'input[name="password"]'); await p.fill('input[name="username"]', 'everything@example.com'); await p.fill('input[name="password"]', CODE); await tap(p, 'button[type="submit"]'); await sees(p, '.sh-tab'); await wait(p, 5200); s.setDelay(0, /^\/api\/planner/);
  if (await count(p, '.pa-back')) await tap(p, '.pa-back'); await tap(p, '.sh-tab >> nth=1'); await ready(p, 'posts'); const mine = await text(p, '.po-grid');
  ok(/Second shop/.test(mine) && await p.locator('.po-l .pl-frow').evaluateAll(els => els.every(e => /Second shop/.test(e.innerText))), "a read still on its way at Sign out never fills the next client's Posts", mine.slice(0, 200)); await p.done();
  /* The session ends in the middle of a review: the code, then the review again. */
  s.reset(); const q = await open('damian'); await go(q, '/app/posts'); await ready(q, 'posts'); await tap(q, '.pl-review-now'); await ready(q, 'posts-review'); await q.context().clearCookies(); await tap(q, '.pl-approve');
  ok(await sees(q, 'input[name="password"]') && await count(q, '.pl') === 0 && postOf(WAIT[0]).status === 'review', 'a session that ended asks for the code and shows none of their posts', at(q));
  if (await count(q, 'input[name="username"]')) await q.fill('input[name="username"]', 'damian@example.com'); await q.fill('input[name="password"]', CODE); await tap(q, 'button[type="submit"]');
  ok(await lands(q, '/app/posts/review') && await ready(q, 'posts-review') && await text(q, '.pa-top-title') === '1 of 3', 'and the review is there again after it, with nothing said for them', at(q)); await q.done();
});

await part('reader', async () => {
  const on = (p) => p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? `${a.getAttribute('role') || a.tagName.toLowerCase()} ${a.getAttribute('aria-label') || a.textContent.replace(/\s+/g, ' ').trim()}` : 'nothing'; });
  const press = async (p, sel, key = 'Enter') => { await p.locator(sel).first().focus(); await p.keyboard.press(key); };
  for (const width of [390, 1440]) {
    s.reset(); const p = await open('damian', width); await go(p, '/app/posts'); await ready(p, 'posts'); await press(p, '.pl-review-now'); await ready(p, 'posts-review');
    const heard = [await until(() => on(p), v => /1 of 3/.test(v))];
    await wait(p, 450); await press(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]'); heard.push(await until(() => on(p), v => /Approved/.test(v)));
    await press(p, '.pl-next'); heard.push(await until(() => on(p), v => /2 of 3/.test(v))); await press(p, '.pl-ask'); await sees(p, '.po-sheet'); await wait(p, 350);
    const inside = await p.evaluate(() => !!document.activeElement.closest('[role="dialog"]')); await p.locator('.pl-reason').first().focus(); await p.keyboard.press('ArrowDown'); const down = await on(p); await p.keyboard.press('Space');
    const picked = await p.locator('.pl-reason').nth(1).getAttribute('aria-checked'); await press(p, '.pl-send-change'); await sees(p, '.pl-approved[data-sent-back]'); heard.push(await until(() => on(p), v => /Sent/.test(v)));
    ok(/^group 1 of 3/.test(heard[0]) && heard[1] === `group ${P.approved.approved}, 1 of 3` && /^group 2 of 3/.test(heard[2]) && heard[3] === `group ${P.approved.sent}, 2 of 3`, `${width}: the focus and its words follow the review: the place, Approved, the next one, Sent`, heard);
    ok(inside && down === 'radio The words' && picked === 'true', `${width}: the sheet takes the focus, the arrows move in its reasons and Space picks`, [inside, down, picked]);
    await press(p, '.pl-next'); await wait(p, 450); await press(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]'); await press(p, '.pl-next'); await sees(p, '[data-done]'); const end = await until(() => on(p), v => v.includes(R.doneTitle));
    await press(p, '[data-action="home"]'); await lands(p, '/app'); const home = await until(() => on(p), v => v !== 'nothing');
    ok(end.includes(R.doneTitle) && /^main /.test(home), `${width}: the end is said, and Back to Home puts the focus on Home, not nowhere`, [end, home]); await p.done();
  }
});

/* A business on Sharon's account with a planner of its own: Rob's board writes a planner and its posts on that business's record. */
const seedBusiness = () => {
  const home = structuredClone(leadOf(D.lead).planner); const biz = leadOf(S.linked);
  biz.planner = { ...home, token: 'plnrSAMPLEtrucks0000000001' }; leadOf(S.lead).planner = { ...home, token: 'plnrSAMPLElegacy0000000001' };
  const from = (n, id, leadId, x) => ({ ...structuredClone(postOf(pid(n))), _id: id, leadId, ...x });
  s.stores.posts.push(from(1, pid(1, '5a'), S.lead, { caption: 'New hours at the office.' }), from(3, pid(2, '5a'), S.linked, { caption: 'Two trucks on the road.' }), from(4, pid(3, '5a'), S.linked, { caption: 'Hiring one driver.' }));
};
await part('business', async () => {
  seedBusiness(); const base = `/app/b/${S.linked}`;
  const p = await open('sharon'); await go(p, `${base}/posts`); await ready(p, 'posts');
  const words = await text(p, '.pa-root'); ok(/Hiring one driver/.test(words) && !/New hours/.test(words) && await text(p, '.pl-review-now') === P.home.reviewN(1), "a business shows its own posts, never the other one's", words.slice(0, 200));
  await tap(p, '.pl-review-now'); ok(await lands(p, `${base}/posts/review`), 'its review is under its own address', at(p)); await ready(p, 'posts-review'); await tap(p, '.pl-approve'); await sees(p, '.pl-approved[data-approved]');
  ok(postOf(pid(2, '5a')).status === 'approved' && postOf(pid(1, '5a')).status === 'review', "the approve is on that business's post and no other", s.stores.posts.filter(x => String(x._id).startsWith('5a')).map(x => [x._id, x.status]));
  await tap(p, '.pl-next'); await sees(p, '[data-done]'); await tap(p, '[data-action="home"]'); ok(await lands(p, base), "Back to Home is that business's Home", at(p));
  await go(p, `/app/b/${S.lead}/posts`); await ready(p, 'posts'); ok(/Review 1 post/.test(await text(p, '.pl-review-now')) && !/Hiring/.test(await text(p, '.pa-root')), "the other business has its own");
  for (const [from, screen] of [['/posts', 'posts'], ['/posts/review', 'posts-review'], [`/posts/${pid(1, '5a')}`, 'post']]) { await go(p, `/app${from}`); ok(await lands(p, `/app/b/${S.lead}${from}`) && await ready(p, screen), `All businesses has no Posts of its own: ${from.replace(/[a-f0-9]{24}/, '<id>')} opens the person's own business`, at(p)); }
  await p.done();
  for (const [path, what] of [[`${base}/posts/${pid(2, '5a')}`, 'a push for a business'], [`/app/b/${S.lead}/posts/review`, "a push for the person's own business"]]) {
    const q = await open(null); await go(q, path); await sees(q, 'input[name="password"]'); await q.fill('input[name="username"]', 'sharon@example.com'); await q.fill('input[name="password"]', CODE); await tap(q, 'button[type="submit"]');
    ok(await lands(q, path) && await sees(q, '.pl[data-page="posts"][data-state="ready"]'), `signed out, ${what} opens on its own post after the code`, at(q)); await q.done();
  }
  /* The planner's old link for the business opens that business. */
  const o = await open('sharon'); await go(o, '/app/planner/plnrSAMPLEtrucks0000000001'); ok(await sees(o, '.ca-door:has-text("This link expired")') && await count(o, '.pl') === 0, "a business's old planner link opens nothing by itself: its posts open through the account", await text(o, 'body')); await o.done();
});

await part('preview', async () => {
  for (const width of [390, 1440]) {
    s.reset(); const p = await open('rob', width); await go(p, `/admin/preview/portal/${D.lead}/posts?bare=1`); await ready(p, 'posts'); const was = s.hash();
    const first = await text(p, '.pl-review-now');
    await tap(p, '.pl-suggest'); await sees(p, '.pl-idea-text'); await p.fill('.pl-idea-text', 'Rob is only looking'); await tap(p, '.pl-send-idea'); const said = await sees(p, '.v-toast'); await wait(p, 200); await p.keyboard.press('Escape'); await wait(p, 500);
    await tap(p, '.pl-review-now'); await ready(p, 'posts-review'); await tap(p, '.pl-approve'); await wait(p, 400);
    ok(first === P.home.reviewN(3) && said && await count(p, '.pl-approve') === 1 && !wrote() && !s.requests().some(r => r.method !== 'GET' && r.api) && s.hash() === was && s.writes().length === 0, `${width}: Rob's preview shows it all, says it is a preview, and writes nothing`, { first, said, posts: s.requests().filter(r => r.method !== 'GET').map(r => r.path), writes: s.writes().length });
    await p.done();
  }
  const q = await open('rob', 1440); await go(q, `/admin/preview/planner/${D.lead}?bare=1`); ok(await lands(q, `/admin/preview/portal/${D.lead}/posts?bare=1`) && await ready(q, 'posts'), "the board's old preview link is the portal's preview on Posts", at(q)); await q.done();
});

await part('alone', async () => {
  leadOf(D.lead).portal.token = ''; leadOf(D.lead).portal.enabled = false; // a planner and no portal
  const p = await open('damian'); await go(p, '/app/planner'); ok(await sees(p, '.pl-review-now') && at(p) === '/app/planner' && await count(p, '.pl-tabs') === 1 && await count(p, '.pa-root') === 0, "a client with a planner and no portal keeps the planner's own page", at(p));
  await go(p, '/app/planner?review=1'); await sees(p, '.pl-approve'); await tap(p, '.pl-approve'); ok(await until(async () => postOf(WAIT[0]).status, v => v === 'approved') === 'approved', 'and an approve there lands the same way', postOf(WAIT[0]).status);
  await go(p, '/app/posts'); ok(await lands(p, '/app/planner'), 'and /posts is that page for them', at(p)); await p.done();
});

await browser.close(); await s.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
