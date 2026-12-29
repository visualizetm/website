#!/usr/bin/env node
/* The walkthrough and its practice, in a browser on the REAL handlers (portal next, docs/portal-approved/SPEC.md section 9;
 * docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md section 8). scripts/portal-serve.mjs serves the built app and the real api/ over the approved
 * accounts, the clock at Mon, Dec 28, 2026, 5:30 PM in New York, everybody a first timer. It is written from the design: every word
 * it looks for is in docs/portal-approved/code, every control is found by the name a person reads.
 *
 * On every screen of the walkthrough: the step and its one line, the design's words, at most two lines, in a polite status; the ring
 * on the thing the line names, once, in sight, and the bar never over it, the menu or a button at the bottom; at most one filled
 * button, the one the design draws; no tip, nothing sideways, no count moved. Around every practice action: not one request to the
 * server except `tour`, nothing to any other host, nothing pushed, and the whole database byte for byte as it was outside portal.tour.
 *
 *   noplanner  a client with no planner: five steps, 390 x 844 and 1440 x 900, start to finish
 *   pages      one business, the four pages Rob arranged himself, named as the app names them: seven steps
 *   handy      one business, four pages of his own with his own names (payments and files are "Paying" and "Downloads")
 *   two        two businesses: six steps, the switcher first
 *   plain      one business as the app draws it, the design's own pictures, and 375 x 667
 *   large      320 wide with the largest text: every shape's bar, its button and the thing it asks for all fit
 *   real       a real post approved, a real task and a real message halfway through: stored, sent, and the walkthrough goes on
 *   leave      the X, a reload and a second phone at every step: the same step; finished on one phone, gone on the other
 *   elsewhere  finished on another phone while it runs on this one: what is stored stays as it was
 *   back       Back at every step, the browser's, the screen's own and Escape: never lost, never a practice screen with nothing behind it
 *   sheets     a sheet closed without doing it asks again, and is still practice
 *   hurry      a double tap on everything it asks for moves one step, never two, and never skips the reason
 *   lost       the answer to `tour` slow, lost, failing, and every one of them failing
 *   skip       Skip and its one confirm: kept, failing, slow, done
 *   over       finished, signed out and in: gone, and no `tour` key; Show me around again from You: all practice, nothing written;
 *              Rob's preview, a client who never began: the whole of it, and not one byte
 *   reader     keyboard and screen reader: focus is never lost, each step is said, each control is reached and pressed
 *   motion     Reduce motion moves nothing; without it the bar moves with opacity and transform only
 *   typing     a text field on the page: the bar stands back while they type, and comes back
 *   welcome    the first time screen's own Show me around. It is on another branch: SKIPPED, and says so, until the app has the screen
 *
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-tour-ui-test.mjs    needs a built dist/; a minute or two a part
 *   TOUR_DIST=<dir>   another build     TOUR_ONLY=pages,back   only those parts     TOUR_SHOTS=<dir>   a picture of every screen
 *   TOUR_API=<dir>    another api/ (scripts/portal-tour-guard-proof.mjs puts its faults in one) */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.TOUR_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.TOUR_ONLY || '').split(',').map(x => x.trim()).filter(Boolean);
const CODE = '4831'; // the code scripts/client-signin.mjs sets on every sample account
const D = ACCOUNTS.damian; const S = ACCOUNTS.sharon;
let passes = 0; let fails = 0;
const flat = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const ok = (c, m, why = '') => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}${why || why === 0 ? ` (${flat(typeof why === 'string' ? why : JSON.stringify(why)).slice(0, 700)})` : ''}`); } return !!c; };

/* ── The design's words (docs/portal-approved/code/logic.js, screens.mjs). Checked below against those very files. ── */
const W = {
  card: 'Complete these steps', about: 'Takes about 3 minutes. Everything you do here is practice.', skip: 'Skip the walkthrough',
  steps: { code: 'Set your code', switch: 'Switch between businesses', needs: 'See what needs you', task: 'Add a task and tick it', approve: 'Approve a post', idea: 'Suggest an idea', find: 'Find payments and files', message: 'Message me' },
  switch: 'Tap the name at the top left, then pick a business.', switchWhy: 'Each business has its own pages. All businesses shows everything together.',
  needs: 'Anything I need from you shows up here. Open the practice one.', item: 'This is what one looks like. Read it, then tap Got it.', needsWhy: 'Anything I need from you shows up here first.',
  task: 'Add a task for yourself. Try: Send Rob my logo.', tick: 'Now tick it off.', taskWhy: 'To come back, tap your initials and Needs you. Your list is at the end.', // on a page Rob built; on the app's own Home it names the row there (wayBack)
  approve: 'I made this for you. Look it over, then tap Approve.', next: 'That is all it takes. Now the next one.', ask: "Pretend this one isn't right. Tap Ask for a change.", approveWhy: 'Nothing goes out without your yes, and I redo what you want changed.',
  idea: 'Got an idea for a post? Tap Suggest an idea and type anything.', ideaWhy: "That's how you ask for a post. I answer it right here.",
  find: 'This is where you pay. Now open Files.', findWhy: 'Finished files land here, and they are yours to keep.',
  message: 'Tap the round red button and write me anything.', messageWide: 'Tap Message Rob and write me anything.', messageWhy: "That's the fastest way to reach me.",
  wont: "Practice, this won't be sent.", itemTitle: 'A practice item from me', itemLine: 'Open it to see how these work', page: 'A practice item', pageLine: 'When I need something from you, it opens like this: what I need, and why. One button does it.',
  set: 'A real one would be set to go out', redo: "I'll redo it and send it back here", logo: 'Send Rob my logo',
  end: "You're all set.", endLine: "That's everything. Two things you can do now, or later: tap your initials at the top.", alerts: 'Turn on alerts', home: 'Add to your Home Screen',
  skipTitle: 'Skip the walkthrough?', skipLine: "You won't see this again. You can always message me.",
};
{
  const said = ['logic.js', 'screens.mjs'].map(f => fs.readFileSync(new URL(`../docs/portal-approved/code/${f}`, import.meta.url), 'utf8')).join('\n').replace(/\\'/g, "'");
  const missing = Object.values(W).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v))).filter(t => !said.includes(t));
  const since = [W.taskWhy, W.message, W.endLine]; // decisions 127 and 156: three lines people stopped at, and nothing else
  ok(missing.length === since.length && missing.every(t => since.includes(t)), 'every word this test looks for is the design\'s own, but the three that changed since', missing);
}

/* ── The clients: who, what is changed before they open the app, their steps, and what is different on their screens ── */
const block = (id, type, x = {}) => ({ id, type, title: '', text: '', label: '', action: '', url: '', ref: '', ...x });
const card = (id, ref, x) => block(id, 'card', { ref, ...x });
/* Four pages Rob arranged and kept the names of. */
const PAGES = { tabs: [
  { id: 'home', name: 'Home', icon: 'home', blocks: [block('a1', 'text', { text: 'Everything for the shop is in here.' }), card('a2', 'progress'), card('a3', 'meetings'), block('a4', 'tasks', { title: 'Your list' })] },
  { id: 'project', name: 'Project', icon: 'project', blocks: [card('b1', 'progress'), card('b2', 'website')] },
  { id: 'money', name: 'Money', icon: 'money', blocks: [card('c1', 'pay'), card('c2', 'plan'), card('c3', 'invoices')] },
  { id: 'files', name: 'Files', icon: 'files', blocks: [card('d1', 'files'), card('d2', 'brand_kit')] }] };
/* All four his own: his names, his ids, a button that messages him, a form already open on the first page. */
const HANDY = { tabs: [
  { id: 'start', name: 'Start here', icon: 'star', blocks: [block('a1', 'heading', { title: 'Start here' }), block('a2', 'button', { label: 'Message Rob', action: 'message' }), block('a3', 'form', { ref: D.form, startOpen: true }), block('a4', 'tasks', { title: 'Your list' })] },
  { id: 'job', name: 'The job', icon: 'project', blocks: [card('b1', 'progress'), card('b2', 'meetings')] },
  { id: 'paying', name: 'Paying', icon: 'money', blocks: [card('c1', 'pay'), card('c2', 'invoices')] },
  { id: 'gets', name: 'Downloads', icon: 'files', blocks: [card('d1', 'files'), card('d2', 'brand_kit')] }] };
const built = (layout) => (st) => { leadIn(st, D.lead).portal.layout = structuredClone(layout); };
const leadIn = (st, id) => st.call_leads.find(l => String(l._id) === id);
const SEVEN = ['code', 'needs', 'task', 'approve', 'idea', 'find', 'message'];
const CLIENTS = {
  plain: { as: 'damian', back: '4 more things', steps: SEVEN, pay: 'Pay $200', files: 'Files', money: '/money', filesAt: '/files' },
  pages: { as: 'damian', change: built(PAGES), steps: SEVEN, pay: 'Pay $200', files: 'Files', money: '/money', filesAt: '/t/files' },
  handy: { as: 'damian', change: built(HANDY), steps: SEVEN, pay: 'Pay $200', files: 'Downloads', money: '/t/paying', filesAt: '/t/gets' },
  noplanner: { as: 'damian', change: (st) => { leadIn(st, D.lead).planner.enabled = false; }, back: '3 more things', steps: ['code', 'needs', 'task', 'find', 'message'], pay: 'Pay $200', files: 'Files', money: '/money', filesAt: '/files' },
  two: { as: 'sharon', back: '1 more thing', steps: ['code', 'switch', 'needs', 'task', 'find', 'message'], pay: 'Pay $150', files: 'Files', place: `/b/${S.lead}`, money: `/b/${S.lead}/money`, filesAt: `/b/${S.lead}/files` },
};
/** What it says once their task is ticked: the way back to their list, by the very row their Home has. */
const wayBack = (v) => (v.c.back ? W.taskWhy.replace('your initials and Needs you', `"${v.c.back}" on Home`) : W.taskWhy);

const s = await startPortalServer({ dist: process.env.TOUR_DIST || 'dist', api: process.env.TOUR_API || 'api', account: 'all', tour: false });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });

/* ── The database, looked at from outside ── */
const homeLead = (c) => leadIn(s.stores, ACCOUNTS[c.as].lead);
const tourOf = (c) => homeLead(c).portal.tour || null;
/** Everything stored, but the walkthrough's own memory and its limiter's row. The same text, the same database. */
const outside = () => JSON.stringify(Object.keys(s.stores).sort().map(k => [k, s.stores[k].filter(d => !/^rate:ptour:/.test(String(d._id))).map((d) => { if (k !== 'call_leads' || !d.portal) return d; const { tour: _tour, ...portal } = d.portal; return { ...d, portal }; })]));
/** Where two of those differ, as paths a person can read: collection/document/field. */
const differs = (was, now) => {
  const walk = (a, b, at) => { if (a === b) return []; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return [at]; return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => walk(a[k], b[k], `${at}/${k}`)); };
  const byId = (list) => Object.fromEntries(list.map(([k, docs]) => [k, Object.fromEntries(docs.map(d => [String(d._id), d]))]));
  return walk(byId(JSON.parse(was)), byId(JSON.parse(now)), '');
};
/* What a plain visit stamps (their views), with or without a walkthrough. */
const VISIT = /\/(portal\/(views|lastViewedAt|activity)|planner\/(lastViewedAt|views|seenAt))$|^\/settings\/rate:(?!ptour)/;
const asked = (from = 0) => s.requests().slice(from).filter(r => r.api && !['HEAD', 'OPTIONS'].includes(r.method));
const wrote = (from = 0) => asked(from).filter(r => r.method !== 'GET' && !['form_get'].includes(r.action));
const word = (r) => `${r.method} ${r.path}${r.query ? `?${typeof r.query === "string" ? r.query : new URLSearchParams(r.query)}` : ""}${r.action ? `:${r.action}` : ""}`;

/* ── One phone or computer with the app open ── */
const visits = new Set();
async function open(c, { width = 390, height = width >= 1024 ? 900 : 844, path = '/app', motion = 'reduce', init, as = c.as, keep = false, tour, large = false, welcome = false } = {}) {
  if (!keep) { s.reset(); c.change?.(s.stores); if (tour) homeLead(c).portal.tour = { v: 1, startedAt: '2026-12-27T15:00:00.000Z', ...tour }; }
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone, reducedMotion: motion, colorScheme: 'dark', timezoneId: 'America/New_York', locale: 'en-US', serviceWorkers: 'block' });
  await ctx.addInitScript(clockInit);
  if (init) await ctx.addInitScript(init);
  if (large) await ctx.addInitScript(LARGEST);
  if (as) await ctx.addCookies([s.cookieFor(as)]);
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  const v = { c, p, ctx, width, wide: width >= 1024, tag: `${width}`, busy: 0, out: [], errors: [], taps: 0, n: 0, base: {} };
  visits.add(v);
  /* On its way until it is answered: an answer the app has no use for any more is never read, and is then never `finished`. */
  const way = new Set(); p.on('request', (r) => { way.add(r); v.busy = way.size; if (!r.url().startsWith(s.base) && /^(https?|wss?):/.test(r.url())) v.out.push(r.url()); });
  const came = (r) => { way.delete(r); v.busy = way.size; }; p.on('response', (r) => came(r.request())); for (const e of ['requestfinished', 'requestfailed']) p.on(e, came);
  p.on('pageerror', e => v.errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) v.errors.push(m.text().slice(0, 200)); });
  v.done = async () => { visits.delete(v); await ctx.close(); };
  await p.goto(s.base + path, { waitUntil: 'load' });
  await calm(v);
  /* The first time screen, once the app has it, stands over Home for a new client. What is walked here starts under it. */
  const look = p.getByRole('button', { name: "I'll look around first" });
  if (!welcome && await look.count()) { await look.first().click(); await calm(v); }
  v.start = s.requests().length; v.stored = outside(); v.pushed = s.pushes().length;
  return v;
}
/* The phone's largest text, forced the way src/clientapp/textSize.js writes it. */
const LARGEST = () => { const put = () => { const r = document.documentElement; if (r && r.style.getPropertyValue('--v-text-scale') !== '1.35') r.style.setProperty('--v-text-scale', '1.35'); }; new MutationObserver(put).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] }); put(); };
/** Nothing on its way and nothing moving: the same words in the same places for a while. */
async function calm(v, ms = 8000) {
  const end = performance.now() + ms; let was = ''; let same = 0;
  while (same < 4 && performance.now() < end) {
    await v.p.waitForTimeout(80);
    const now = await v.p.evaluate(() => { const b = document.querySelector('[data-tour="bar"]')?.getBoundingClientRect(); return JSON.stringify([location.pathname, document.body.innerText, Math.round(scrollY), b ? [Math.round(b.top), Math.round(b.height)] : 0, document.querySelectorAll('[aria-busy="true"]').length, document.querySelectorAll('.v-sheet-back, .v-modal-back').length]); }).catch(() => '');
    same = now && now === was && v.busy <= 0 ? same + 1 : 0; was = now;
  }
}
const at = (v) => { const p = new URL(v.p.url()).pathname; return (v.root && p.startsWith(v.root) ? p.slice(v.root.length) : p.replace(/^\/app/, '')) || '/'; };

/** The screen as a person has it: what it says, what is ringed, what is filled, what covers what. */
const read = (v) => v.p.evaluate(() => {
  const flat_ = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const shown = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && !e.closest('[aria-hidden="true"], [inert], .is-hidden'); };
  const named = (e) => flat_(e.getAttribute('aria-label') || e.innerText);
  const groupOf = (e) => { const g = e.closest('.sh-tabbar, .sh-tabs, .sh-tabs-glass, .pa-bar, .pa-side'); return g ? String(g.className).split(' ')[0] : ''; }; // one bar's own buttons never cover each other
  const rgb = (c) => { const n = (c.match(/[\d.]+/g) || []).map(Number); return c.startsWith('color(srgb') ? n.map((v, i) => (i < 3 ? v * 255 : v)) : n; }; // a button under the pointer is a mixed color (decision 139), which the browser says from 0 to 1
  const dialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(shown); const dialog = dialogs[dialogs.length - 1] || null;
  const bar = document.querySelector('[data-tour="bar"]'); const status = [...document.querySelectorAll('[role="status"][aria-live="polite"]')].map(e => flat_(e.textContent)).filter(Boolean);
  const [step, line] = bar ? [...bar.querySelectorAll('p')].map(e => e.firstChild) : []; let lines = 0;
  if (line) { const g = document.createRange(); g.selectNodeContents(line); lines = new Set([...g.getClientRects()].map(r => Math.round(r.top / 4))).size; }
  /* The ring: a steady 3px line around one thing, in the text's own white. */
  const rings = [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e); return c.outlineStyle === 'solid' && parseFloat(c.outlineWidth) === 3 && Math.min(...rgb(c.outlineColor).slice(0, 3)) > 225 && e.getClientRects().length && c.visibility !== 'hidden'; })
    .map(e => ({ name: named(e.closest('button, a, [role="button"], [role="checkbox"]') || e), group: groupOf(e), ...box(e) }));
  /* Filled: a button painted in a color, not a tint. Message Rob is the app's own round button (the side menu's on a computer), always there. */
  const filled = [...(dialog || document).querySelectorAll('button, a')].filter(shown).filter((e) => { const m = rgb(getComputedStyle(e).backgroundColor); const r = e.getBoundingClientRect(); return m.length && (m[3] ?? 1) > 0.7 && Math.max(...m.slice(0, 3)) - Math.min(...m.slice(0, 3)) > 90 && r.width > 40 && r.height > 30 && !e.matches('.pa-fab, .pa-side-msg'); }).map(named);
  const mine = bar && shown(bar) && !dialog ? box(bar) : null;
  /* What stays put at the bottom of the screen: the menu, the round button, a screen's own bar. */
  const fixed = [...document.querySelectorAll('button, a')].filter(e => shown(e) && !bar?.contains(e) && e.closest('.sh-tabbar, .sh-tabs, .sh-tabs-glass, .pa-bar, .pa-side') || (e.matches('.pa-fab') && shown(e))).map(e => ({ name: named(e), group: groupOf(e), ...box(e) }));
  const x = bar && [...bar.querySelectorAll('button')].find(b => /Leave the walkthrough/.test(named(b)));
  return {
    dialog: dialog ? flat_(document.getElementById(dialog.getAttribute('aria-labelledby'))?.innerText || dialog.getAttribute('aria-label') || '') : '', dialogText: dialog ? flat_(dialog.innerText) : '',
    bar: mine, exists: !!bar, step: flat_(step?.nodeValue), line: flat_(line?.nodeValue), lines, status, x: x ? { ...box(x) } : null,
    barButtons: bar ? [...bar.querySelectorAll('button')].filter(b => b !== x).map(b => ({ name: named(b), ...box(b), cut: b.scrollWidth > b.clientWidth + 1 })) : [],
    card: !!document.querySelector('[data-tour="card"]'), now: flat_(document.querySelector('[data-tour="card"] [aria-current="step"]')?.innerText), count: flat_(document.querySelector('[data-tour="card"] .tw-n')?.innerText),
    rings, filled, fixed, tips: [...document.querySelectorAll('.pa-tip')].filter(shown).length, tags: [...document.querySelectorAll('.tw-tag')].filter(shown).map(e => flat_(e.innerText)),
    side: document.documentElement.scrollWidth - innerWidth, h: innerHeight, w: innerWidth, title: flat_(document.querySelector('main h1, .pa-top h1, .pa-top-title')?.innerText), text: flat_(document.body.innerText),
    counts: { menu: [...document.querySelectorAll('.sh-tab, .pa-side-tab')].filter(e => e.getClientRects().length).map(named).join(', '), line: flat_(document.querySelector('.pa-status')?.innerText), left: flat_(document.querySelector('[data-portal="my-tasks"] .pa-num')?.innerText) },
  };
});
const over = (a, b, room = 0) => !!a && !!b && a.left < b.right + room && b.left - room < a.right && a.top < b.bottom + room && b.top - room < a.bottom;
const shot = async (v, name) => { if (SHOTS) await v.p.screenshot({ path: `${SHOTS}/${v.name || 'x'}-${v.tag}-${String(++v.n).padStart(2, '0')}-${name}.png` }); };
const like = (want, got) => (want instanceof RegExp ? want.test(got) : got === want);

/** One screen of the walkthrough against the design.
 *   step, line   what the bar says       ring   the name of the thing it asks for, or '' for none
 *   filled       the one filled button the design draws; null none; undefined at most one
 *   sheet        the title of the sheet that is open, over everything */
async function screen(v, name, want) {
  await calm(v); await shot(v, name);
  const r = await read(v); const bad = []; const is = (c, what, got) => { if (!c) bad.push(got === undefined ? what : `${what}: ${JSON.stringify(got)}`); };
  if (want.sheet) {
    is(r.dialog === want.sheet, `the sheet is "${want.sheet}"`, r.dialog);
    is(!r.bar, 'the bar stands back while a sheet is open'); is(r.dialogText.includes(W.wont) === (want.practice !== false), want.practice === false ? 'a real sheet says nothing of practice' : `the sheet says "${W.wont}"`, r.dialogText);
    is(!r.rings.length, 'no ring under a sheet', r.rings.map(x => x.name));
  } else if (want.step) {
    is(!!r.bar, 'the bar is there'); is(r.step === want.step, `the bar says ${want.step}`, r.step); is(r.line === want.line, `the bar says "${want.line}"`, r.line);
    if (!v.large) is(r.lines <= 2, 'at most two lines', r.lines);
    is(r.status.includes(`${want.step}. ${want.line}`), 'a polite status says the step and the line', r.status);
    is(r.x && r.x.width >= 44 && r.x.height >= 44, 'the X is 44px and named', r.x);
    is(r.bar && r.bar.left >= 0 && r.bar.right <= r.w && r.bar.top >= 0 && r.bar.bottom <= r.h, 'the whole bar is on the screen', r.bar);
    is(!r.fixed.some(x => over(r.bar, x)), 'the bar is clear of the menu and of a screen\'s own buttons', r.fixed.filter(x => over(r.bar, x)).map(x => x.name));
    if (want.ring) {
      is(r.rings.length === 1 && like(want.ring, r.rings[0].name), `one ring, on ${want.ring}`, r.rings.map(x => x.name));
      const q = r.rings[0]; if (q) { is(!over(r.bar, q, 3), 'the bar is clear of the thing it asks for', { bar: r.bar, it: q }); is(q.top >= 0 && q.bottom <= r.h && q.left >= 0 && q.right <= r.w, 'the thing it asks for is in sight', q);
        const on = r.fixed.filter(x => over(x, q) && (Math.abs(x.left - q.left) > 1 || Math.abs(x.top - q.top) > 1) && !(x.group && x.group === q.group)); is(!on.length, 'the menu and the buttons at the bottom are clear of it', on.map(x => x.name)); }
    } else is(!r.rings.length, 'no ring once it is done', r.rings.map(x => x.name));
    is(r.barButtons.length === (want.button ? 1 : 0) && (!want.button || (r.barButtons[0].name === want.button && r.barButtons[0].height >= 44 && !r.barButtons[0].cut)), want.button ? `the bar's one button is ${want.button}` : 'the bar has no button yet', r.barButtons);
    is(!r.tips, 'tips stay hidden'); is(r.tags.every(t => t === 'Practice') && (!want.tag || r.tags.length > 0), 'a practice thing carries the Practice tag', r.tags);
  }
  if (want.filled === undefined) is(r.filled.length <= 1, 'one filled button at most', r.filled);
  else is(r.filled.length === (want.filled ? 1 : 0) && (!want.filled || like(want.filled, r.filled[0])), want.filled ? `one filled button, ${want.filled}` : 'no filled button', r.filled);
  if (want.path) is(at(v) === want.path, `at ${want.path}`, at(v));
  if (want.title) is(r.title === want.title, `titled ${want.title}`, r.title);
  for (const t of want.says || []) is(r.text.includes(t), `it says "${t}"`, r.text.slice(0, 200));
  is(r.side <= 0, 'nothing runs off the side', r.side);
  /* Nothing practice is counted: the menu, Home's line and "n left" are what they were the first time each was on screen. */
  for (const [k, x] of Object.entries(r.counts)) if (x && (k !== 'menu' || !r.dialog)) { const key = k === 'menu' ? `menu ${(/^\/b\/[^/]+/.exec(at(v)) || ['/'])[0]}` : k === 'line' ? `line ${at(v)}` : `left ${at(v)}`; if (v.base[key] === undefined) v.base[key] = x; else is(v.base[key] === x, `the count is as it was (${v.base[key]})`, x); }
  ok(!bad.length, `${v.tag} ${name}: ${want.sheet ? `the sheet ${want.sheet}` : want.step ? `${want.step}, "${want.line}"` : want.what || 'as drawn'}`, bad.join('; '));
  return r;
}
/** The control with this name on the screen (in the open sheet, when there is one), as a person would press it. */
async function find(v, name, role = 'button') {
  const inSheet = v.p.locator('[role="dialog"]:visible, [role="alertdialog"]:visible').last(); const where = (await inSheet.count()) ? inSheet : v.p;
  const all = where.getByRole(role, { name: typeof name === 'string' ? name : name, exact: typeof name === 'string' });
  for (let i = 0, n = await all.count(); i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
  throw new Error(`no ${role} "${name}" on ${at(v)}`);
}
/* The switcher's name is a menu's own; it is found where the design puts it, at the top left. */
const theName = (v) => v.p.locator('button.pa-top-switch:visible, button.pa-side-switch:visible').first();
async function tap(v, name, role) { const e = await find(v, name, role); v.taps++; await e.click(); await calm(v); }
async function write(v, label, text) { await v.p.getByLabel(label).last().fill(text); await calm(v); }

/** A practice action. Nothing may leave the browser but `tour`, nothing may be stored but portal.tour, nothing may be pushed.
 *  On the page it is made on there is not one other request. An action that opens a page lets the portal read itself again, as every
 *  page change in the app does today: those two reads and no other door's. */
const OWN_READ = /^GET (\/api\/portal(\?(biz=[0-9a-f]{24}&?)?(view=tasks)?)?|\/api\/admin\/client-app\?view=(portal|tasks)&id=[0-9a-f]{24}(&(part|view)=tasks)?)$/; // the last is Rob's preview of it
async function practice(v, what, fn) {
  await calm(v); const from = s.requests().length; const was = outside(); const pushes = s.pushes().length; const host = v.out.length; const here = at(v);
  await fn(); await calm(v);
  const other = asked(from).filter(r => !(r.method === 'POST' && r.path === '/api/portal' && r.action === 'tour') && !(at(v) !== here && OWN_READ.test(word(r)))); const now = outside();
  ok(!other.length && v.out.length === host, `${v.tag} practice, ${what}: only tour reaches the server`, [...other.map(word), ...v.out.slice(host)]);
  ok(now === was && s.pushes().length === pushes, `${v.tag} practice, ${what}: the database is as it was, and nothing is pushed`, now === was ? s.pushes().slice(pushes) : differs(was, now).slice(0, 6));
}

/* ── The steps, each from its first screen to the reason it was for ── */
const nth = (v, id) => `Step ${v.c.steps.indexOf(id) + 1} of ${v.c.steps.length}`;
const after = (v, id) => (id === v.c.steps[v.c.steps.length - 1] ? 'Finish' : 'Next step');
const why = (v, id, line, more = {}) => screen(v, `${id}-why`, { step: nth(v, id), line, ring: '', button: after(v, id), filled: after(v, id), ...more });
const place = (v, path) => (v.c.place ? `${v.c.place}${path === '/' ? '' : path}` : path);
const three = (v, id) => { ok(v.taps <= 3, `${v.tag} ${id}: three taps or fewer for what it asks`, v.taps); v.taps = 0; };
const FIRST = {
  switch: (v) => screen(v, 'switch', { step: nth(v, 'switch'), line: W.switch, ring: /^All businesses/, path: '/', filled: v.c.pay }),
  needs: (v) => screen(v, 'needs', { step: nth(v, 'needs'), line: W.needs, ring: 'Open it', filled: 'Open it', path: '/', tag: true, says: [W.itemTitle, W.itemLine, 'Next for you'] }),
  task: (v) => screen(v, 'task', { step: nth(v, 'task'), line: W.task, ring: 'Add a task', path: place(v, '/needs'), filled: v.c.change && v.c.change !== CLIENTS.noplanner.change ? undefined : null }),
  approve: (v) => screen(v, 'approve', { step: nth(v, 'approve'), line: W.approve, ring: 'Approve', filled: 'Approve', path: '/posts/practice', title: 'Practice', tag: true, says: ['Practice post', 'Is this one good to go?'] }),
  idea: (v) => screen(v, 'idea', { step: nth(v, 'idea'), line: W.idea, ring: 'Suggest an idea', filled: v.reviewed ? /^Review 2 posts/ : /^Review 3 posts/, path: '/posts' }),
  find: (v) => screen(v, 'find', { step: nth(v, 'find'), line: W.find.replace('Files', v.c.files), ring: v.c.files, filled: v.c.pay, path: v.c.money }),
  message: (v) => screen(v, 'message', { step: nth(v, 'message'), line: v.wide ? W.messageWide : W.message, ring: 'Message Rob', filled: v.c.pay, path: '/' }),
};
const DO = {
  async switch(v) {
    v.taps = 1; await theName(v).click(); await calm(v);
    await practice(v, 'picking a business opens it', async () => {}); // nothing yet: the switcher is only open
    const pick = v.p.locator('[role="menuitem"], [role="menuitemradio"], [role="option"], [role="dialog"] button, .pa-menu button').filter({ hasText: 'Thomas Trucking' }).last();
    v.taps++; await pick.click(); await calm(v); three(v, 'switch');
    await why(v, 'switch', W.switchWhy, { path: `/b/${S.linked}` });
  },
  async needs(v) {
    await practice(v, 'opening the practice item', () => tap(v, 'Open it'));
    await screen(v, 'item', { step: nth(v, 'needs'), line: W.item, ring: 'Got it', filled: 'Got it', path: '/task/practice-item', title: 'Practice', says: [W.page, W.pageLine] });
    await practice(v, 'Got it', () => tap(v, 'Got it')); three(v, 'needs');
    const r = await why(v, 'needs', W.needsWhy, { path: '/' }); ok(!r.text.includes(W.itemTitle), `${v.tag} needs: the practice item is gone from Home`);
  },
  async task(v, { who = 'me' } = {}) {
    await practice(v, 'adding a task', async () => {
      await tap(v, 'Add a task'); const box = v.p.getByLabel('What needs doing?'); ok(await box.getAttribute('placeholder') === W.logo, `${v.tag} task: the box suggests "${W.logo}"`);
      await write(v, 'What needs doing?', W.logo); if (who === 'rob') { v.taps--; await tap(v, 'Rob', 'radio').catch(() => tap(v, 'Rob')); }
      await screen(v, 'task-sheet', { sheet: 'Add a task', filled: 'Add task' }); await tap(v, 'Add task');
    }); three(v, 'task, adding');
    const r = await screen(v, 'tick', { step: nth(v, 'task'), line: W.tick, ring: W.logo, tag: true, path: place(v, '/needs') }); if (who === 'rob') ok(r.text.includes('For Rob'), `${v.tag} task: picked for Rob, it says so`);
    await practice(v, 'ticking it', () => tap(v, W.logo, 'checkbox')); three(v, 'task, ticking');
    await why(v, 'task', wayBack(v), { tag: true }); ok(await (await find(v, W.logo, 'checkbox')).getAttribute('aria-checked') === 'true', `${v.tag} task: it is ticked`);
  },
  async approve(v) {
    await practice(v, 'approving a post', () => tap(v, 'Approve')); three(v, 'approve, yes');
    await screen(v, 'approved', { step: nth(v, 'approve'), line: W.next, ring: /^Next post, 1 left$/, filled: 'Next post, 1 left', path: '/posts/practice', says: ['Approved', W.set] });
    await practice(v, 'the next post', () => tap(v, 'Next post, 1 left')); three(v, 'approve, next');
    await screen(v, 'ask', { step: nth(v, 'approve'), line: W.ask, ring: 'Ask for a change', filled: 'Approve', path: '/posts/practice', tag: true, says: ['Pretend something is off here.'] });
    await practice(v, 'asking for a change', async () => { await tap(v, 'Ask for a change'); await pickReason(v); await screen(v, 'change-sheet', { sheet: 'What should change?', filled: 'Send to Rob' }); await tap(v, 'Send to Rob'); }); three(v, 'approve, a change');
    await why(v, 'approve', W.approveWhy, { path: '/posts/practice', says: [W.redo, 'The words'] });
  },
  async idea(v) {
    await practice(v, 'sending an idea', async () => { await tap(v, 'Suggest an idea'); await write(v, /your idea/i, 'A before and after'); await screen(v, 'idea-sheet', { sheet: 'Your idea', filled: 'Send to Rob' }); await tap(v, 'Send to Rob'); }); three(v, 'idea');
    const r = await why(v, 'idea', W.ideaWhy, { path: '/posts' }); ok(!r.text.includes('A before and after'), `${v.tag} idea: the practice idea is not among theirs`);
  },
  async find(v) {
    const tab = v.p.locator('.sh-tab:visible, .pa-side-tab:visible').filter({ hasText: v.c.files }).first(); v.taps++; await tab.click(); await calm(v); three(v, 'find');
    await why(v, 'find', W.findWhy, { path: v.c.filesAt });
  },
  async message(v) {
    await practice(v, 'sending a message', async () => { await theRed(v).click(); v.taps++; await calm(v); await write(v, 'Your message', 'Hi Rob'); await screen(v, 'message-sheet', { sheet: 'Message Rob', filled: 'Send' }); await tap(v, 'Send'); }); three(v, 'message');
    await why(v, 'message', W.messageWhy, { path: '/' });
  },
};
const theRed = (v) => v.p.locator('.pa-fab:visible, .pa-side-msg:visible').first();
const pickReason = async (v, t = 'The words') => { v.taps++; await v.p.locator('[role="dialog"]:visible').last().getByText(t, { exact: true }).click(); await calm(v); };
/** Home with the card: which step is next, how many are done. */
async function onHome(v, id, name = 'card') {
  const n = v.c.steps.indexOf(id); const started = n > 1;
  const r = await screen(v, name, { path: '/', filled: `${started ? 'Continue' : 'Start'}: ${W.steps[id]}`, what: `Home, ${W.steps[id]} is next, ${n} of ${v.c.steps.length}`, says: [W.card, W.about, W.skip, `${n} of ${v.c.steps.length}`, ...v.c.steps.map(x => W.steps[x])] });
  ok(r.card && r.now.startsWith(W.steps[id]) && !r.bar && !r.tips, `${v.tag} ${name}: the card stands on Home at "${W.steps[id]}", with no bar and no tip`, { card: r.card, now: r.now, bar: !!r.bar, tips: r.tips });
  return r;
}
const begin = async (v, id) => { const n = v.c.steps.indexOf(id); await tap(v, `${n > 1 ? 'Continue' : 'Start'}: ${W.steps[id]}`); v.taps = 0; await FIRST[id](v); };
/** Every step from this one to the last, then You're all set. */
async function walk(v, from = v.c.steps[1], o = {}) {
  const list = v.c.steps.slice(v.c.steps.indexOf(from));
  for (const [i, id] of list.entries()) { if (i) { await tap(v, 'Next step'); v.taps = 0; await FIRST[id](v); } await DO[id](v, o); if (o.after) await o.after(id); }
}
async function finish(v) {
  await tap(v, 'Finish');
  const r = await screen(v, 'all-set', { path: '/all-set', filled: 'Done', what: "You're all set.", says: [W.end, W.endLine, W.alerts, W.home] }); ok(!r.exists && !r.tips, `${v.tag} all-set: no bar and no tip on it`);
  await tap(v, 'Done');
}
/** A walk from the card to Home again, everything checked on the way: what it all left behind. */
async function whole(name, sizes, o = {}) {
  const c = CLIENTS[name];
  for (const [width, height, x = {}] of sizes) {
    const v = await open(c, { width, height, ...x }); v.name = name; v.large = !!x.large; v.tag = `${width}${x.large ? ' large' : ''}`;
    await onHome(v, c.steps[1]); await begin(v, c.steps[1]);
    await walk(v, c.steps[1], { who: width >= 1024 ? 'rob' : 'me', ...o }); await finish(v);
    const r = await read(v); ok(at(v) === '/' && !r.card && !r.exists && !r.rings.length, `${v.tag} after Done: Home, and nothing of it is left`, [at(v), r.card, r.exists]);
    if (c.back && !c.place) { await tap(v, c.back); ok(at(v) === '/needs' && (await read(v)).text.includes('Your tasks'), `${v.tag} the way it named, "${c.back}", is on Home and leads to their list`, at(v)); await v.p.goBack(); await calm(v); }
    const sent = wrote(v.start); const steps = c.steps.length - 1;
    ok(sent.length === steps + 1 && sent.every(q => q.action === 'tour' && q.status === 200), `${v.tag} the whole walkthrough: ${steps} steps and one finish are all it ever sent`, sent.map(word));
    const t = tourOf(c); ok(t?.v === 1 && t.finishedAt && t.how === 'done' && JSON.stringify(t.done.filter(d => d !== 'code')) === JSON.stringify(c.steps.slice(1)), `${v.tag} portal.tour: every step they have, finished`, t);
    const left = differs(v.stored, outside()).filter(d => !VISIT.test(d)); ok(!left.length && s.pushes().length === v.pushed && !v.out.length, `${v.tag} nothing else in the database, no push, no other host`, [...left, ...s.pushes().slice(v.pushed), ...v.out]);
    const kept = await v.p.evaluate(() => Object.entries({ ...localStorage, ...sessionStorage }).filter(([k, x2]) => /tour|walk|practice/i.test(`${k} ${x2}`)).map(([k]) => k)); ok(!kept.length, `${v.tag} the phone keeps nothing of it`, kept);
    ok(!v.errors.length, `${v.tag} no script error`, v.errors); await v.done();
  }
}

const PARTS = [];
const part = (name, fn) => PARTS.push([name, fn]);
part('noplanner', () => whole('noplanner', [[390], [1440]]));
part('pages', () => whole('pages', [[390], [1440]]));
part('handy', () => whole('handy', [[390], [1440]]));
part('two', () => whole('two', [[390], [1440]]));
part('plain', () => whole('plain', [[390], [1440], [375, 667]]));

part('large', async () => { for (const n of ['plain', 'two', 'handy']) await whole(n, [[320, 640, { large: true }]]); });

/* ── A real thing they do meanwhile still goes through ── */
part('real', async () => {
  const v = await open(CLIENTS.plain); const c = v.c; await onHome(v, 'needs'); await begin(v, 'needs');
  await DO.needs(v); await tap(v, 'Next step'); v.taps = 0; await FIRST.task(v); await DO.task(v);
  /* The step is done; the same button now is their own list again. */
  let from = s.requests().length; await tap(v, 'Add a task'); await write(v, 'What needs doing?', 'Order more towels');
  await screen(v, 'real-task-sheet', { sheet: 'Add a task', practice: false, filled: 'Add task' }); await tap(v, 'Add task');
  ok(wrote(from).length === 1 && wrote(from)[0].action === 'task_add' && outside().includes('Order more towels'), 'a real task added once the step is done is sent and stored', wrote(from).map(word)); ok(!outside().includes(W.logo), 'the practice one is not');
  await tap(v, 'Next step'); v.taps = 0; await FIRST.approve(v); await DO.approve(v); v.base = {}; v.reviewed = true; // the real counts move now
  await tap(v, 'Next step'); await calm(v); from = s.requests().length; const posts = () => s.stores.posts.filter(x => String(x.leadId) === D.lead && x.status === 'approved').length; const had = posts();
  await tap(v, /^Review 3 posts/); let r = await read(v);
  ok(!r.exists && !r.tags.length && !r.text.includes(W.wont) && at(v) === '/posts/review', 'Review 3 posts half way through opens the real posts, with no bar and no Practice on them', [at(v), r.exists, r.tags]); await shot(v, 'real-review');
  await tap(v, 'Approve'); const sent = wrote(from);
  ok(sent.length === 1 && sent[0].path === '/api/planner' && sent[0].action === 'approve' && sent[0].status === 200 && posts() === had + 1, 'a real post approved half way through is sent and stored', [sent.map(word), had, posts()]);
  await v.p.goBack(); await calm(v); v.taps = 0; await FIRST.idea(v); // two posts wait now, the step is where it was
  const pushes = s.pushes().length; from = s.requests().length; await theRed(v).click(); await calm(v); await write(v, 'Your message', 'The van is back on Friday');
  await screen(v, 'real-message-sheet', { sheet: 'Message Rob', practice: false, filled: 'Send' }); await tap(v, 'Send');
  ok(wrote(from).length === 1 && wrote(from)[0].action === 'message' && outside().includes('The van is back on Friday') && s.pushes().length === pushes + 1, 'a real message from the red button half way through is sent, stored and pushed once', [wrote(from).map(word), s.pushes().length - pushes]);
  v.taps = 0; await FIRST.idea(v); await DO.idea(v);
  for (const id of ['find', 'message']) { await tap(v, 'Next step'); v.taps = 0; await FIRST[id](v); await DO[id](v); }
  await finish(v); ok(tourOf(c)?.how === 'done' && !JSON.stringify(s.stores).includes('A before and after') && !JSON.stringify(s.stores).includes('Hi Rob'), 'the walkthrough went on to its end, and nothing practice was stored beside the real things', tourOf(c));
  ok(!v.errors.length, 'no script error', v.errors);
});

/* ── Leaving, coming back, another phone ── */
part('leave', async () => {
  const v = await open(CLIENTS.plain); const c = v.c; const steps = c.steps.slice(1); let sent = s.requests().length;
  for (const id of steps) {
    v.tag = `390 ${id}`; await begin(v, id); await tap(v, 'Leave the walkthrough for now'); ok(!wrote(sent).length, `${v.tag}: the X asks the server for nothing`, wrote(sent).map(word)); await onHome(v, id, 'left');
    await begin(v, id); await v.p.reload({ waitUntil: 'load' }); await calm(v); let r = await read(v);
    ok(at(v) === FIRST_AT[id] && !r.exists && !/practice/.test(at(v)) && !r.tags.length, `${v.tag}: a reload on its page is that page, or Home for a practice one, and nothing practice is left on it`, [at(v), r.exists, r.tags]);
    if (at(v) !== '/') { await v.p.goto(s.base + '/app', { waitUntil: 'load' }); await calm(v); } await onHome(v, id, 'reloaded');
    const w = await open(c, { keep: true }); w.tag = `${v.tag}, a second phone`; await onHome(w, id); if (id === 'message') { await begin(w, id); await DO.message(w); await finish(w); }
    await w.done(); if (id === 'message') break;
    await begin(v, id); await DO[id](v); r = await read(v); await tap(v, 'Leave the walkthrough for now'); const next = steps[steps.indexOf(id) + 1]; await onHome(v, next, 'done-left'); sent = s.requests().length;
  }
  v.tag = '390'; await v.p.reload({ waitUntil: 'load' }); await calm(v); const r = await read(v);
  ok(!r.card && !r.exists && tourOf(c).how === 'done', 'finished on the second phone: the first opens without it', [r.card, r.exists, tourOf(c)]); ok(!v.errors.length, 'no script error', v.errors);
});
const FIRST_AT = { switch: '/', needs: '/', task: '/needs', approve: '/', idea: '/posts', find: '/money', message: '/' };

/* It can be over on another phone while they are in the middle of it on this one. */
part('elsewhere', async () => {
  const c = CLIENTS.plain;
  const a = await open(c, { tour: { done: ['code', 'needs', 'task', 'approve', 'idea', 'find'] } }); a.tag = '390, over elsewhere'; await begin(a, 'message'); homeLead(c).portal.tour = { ...tourOf(c), finishedAt: '2026-12-28T22:31:00.000Z', how: 'done' }; const kept = JSON.stringify(tourOf(c));
  await DO.message(a); await tap(a, 'Finish'); await tap(a, 'Done'); await a.p.reload({ waitUntil: 'load' }); await calm(a); ok(!(await read(a)).card && JSON.stringify(tourOf(c)) === kept, 'finished elsewhere while it runs here: they get to the end, and what was stored does not change', tourOf(c));
});

/* ── Back at every step: never lost, never a practice screen with nothing behind it ── */
const landed = async (v, id, how) => {
  const r = await read(v); const bar = !!r.bar; const ghost = /practice|all-set/.test(at(v)) && !bar; const count = `Step ${v.c.steps.indexOf(id) + 1} of ${v.c.steps.length}`;
  return ok(!ghost && !r.dialog && (bar ? v.c.steps.some((x, i) => r.step === `Step ${i + 1} of ${v.c.steps.length}`) : !r.rings.length && !r.tags.length), `${v.tag} ${id}: ${how} lands on a whole screen (${at(v)}${bar ? `, ${r.step}` : ''})`, { at: at(v), bar: r.step, count, rings: r.rings.map(x => x.name), tags: r.tags });
};
part('back', async () => {
  for (const [width, how] of [[390, 'the browser\'s Back'], [390, 'its own Back'], [1440, 'Escape']]) {
    const v = await open(CLIENTS.plain, { width }); const c = v.c; const steps = c.steps.slice(1);
    const back = async () => { if (how === 'Escape') { await v.p.keyboard.press('Escape'); await calm(v); return; } const own = v.p.getByRole('button', { name: /^Back/ }).first(); if (how === 'its own Back' && await own.count()) { await own.click(); await calm(v); return; } await v.p.goBack(); await calm(v); };
    for (const id of steps) {
      v.tag = `${width}, ${how},`; const from = s.requests().length; await begin(v, id);
      const focused = ['task', 'approve'].includes(id); if (how !== 'the browser\'s Back' && !focused) { await tap(v, 'Leave the walkthrough for now'); }
      else { await back(); await landed(v, id, how); if (at(v) !== '/') { await v.p.goto(s.base + '/app', { waitUntil: 'load' }); await calm(v); } else if (!(await read(v)).card) { const x = await read(v); if (x.bar) await tap(v, 'Leave the walkthrough for now'); } }
      ok(!wrote(from).length, `${v.tag} ${id}: going back finishes nothing`, wrote(from).map(word)); await onHome(v, id, 'back-home');
      if (id === 'needs') { await begin(v, id); await tap(v, 'Open it'); await back(); await landed(v, id, `${how} from the practice item`); const x = await read(v); if (x.bar) { ok(x.line === W.needs && x.rings.length === 1, `${v.tag} needs: back from the practice item asks for it again`, [x.line, x.rings.length]); await tap(v, 'Leave the walkthrough for now'); } await onHome(v, id, 'back-item'); }
      if (id === 'approve') { await begin(v, id); await tap(v, 'Approve'); await back(); await landed(v, id, `${how} half way through the two posts`); if (at(v) !== '/') { await v.p.goto(s.base + '/app', { waitUntil: 'load' }); await calm(v); } await onHome(v, id, 'back-half'); }
      await begin(v, id); await DO[id](v); if (id !== 'message') { await back(); await landed(v, id, `${how} once it is done`); if (at(v) !== '/' || !(await read(v)).card) { await v.p.goto(s.base + '/app', { waitUntil: 'load' }); await calm(v); } await onHome(v, steps[steps.indexOf(id) + 1], 'back-done'); }
    }
    await finish(v); await v.p.goBack(); await calm(v); const r = await read(v); ok(!r.exists && !r.card && !r.tags.length && !/practice|all-set/.test(at(v)), `${v.tag} Back after the end never brings any of it back`, [at(v), r.exists, r.card, r.tags]);
    ok(!v.errors.length, `${v.tag} no script error`, v.errors); await v.done();
  }
});

/* ── A sheet closed without doing it ── */
part('sheets', async () => {
  for (const width of [390, 1440]) {
    const v = await open(CLIENTS.plain, { width }); await begin(v, 'needs'); await DO.needs(v);
    const shut = { x: () => tap(v, /^Close/), escape: async () => { await v.p.keyboard.press('Escape'); await calm(v); } };
    const around = async (id, openIt, sheet, first, fill) => {
      for (const [how, close] of Object.entries(shut)) {
        const from = s.requests().length; await openIt(); await fill(); await close(); await first(v); ok(!asked(from).filter(q => !OWN_READ.test(word(q))).length, `${v.tag} ${id}: closed (${how}), nothing was asked of the server`, asked(from).map(word));
      }
      await openIt(); const r = await read(v); ok(r.dialog === sheet && r.dialogText.includes(W.wont) && !r.dialogText.includes('half typed'), `${v.tag} ${id}: opened again it is still practice, and empty`, r.dialogText); await shut.x(); await calm(v);
      /* Back with the sheet open: they are on the page before, with no sheet over it, and the step waits. */
      if (width < 1024) { await openIt(); await v.p.goBack(); await calm(v); await landed(v, id, 'Back with the sheet open'); if (at(v) !== '/' || !(await read(v)).card) { await v.p.goto(s.base + '/app', { waitUntil: 'load' }); await calm(v); } await onHome(v, id, 'back-sheet'); await begin(v, id); if (id === 'approve') { await tap(v, 'Approve'); await tap(v, 'Next post, 1 left'); } }
      v.taps = 0;
    };
    await tap(v, 'Next step'); await FIRST.task(v); await around('task', () => tap(v, 'Add a task'), 'Add a task', FIRST.task, () => write(v, 'What needs doing?', 'half typed')); await DO.task(v);
    await tap(v, 'Next step'); await FIRST.approve(v); await tap(v, 'Approve'); await tap(v, 'Next post, 1 left');
    const ask = (x) => screen(x, 'ask-again', { step: nth(x, 'approve'), line: W.ask, ring: 'Ask for a change', filled: 'Approve', path: '/posts/practice', tag: true });
    await around('approve', () => tap(v, 'Ask for a change'), 'What should change?', ask, () => pickReason(v)); await tap(v, 'Ask for a change'); await pickReason(v); await tap(v, 'Send to Rob'); await why(v, 'approve', W.approveWhy);
    await tap(v, 'Next step'); await FIRST.idea(v); await around('idea', () => tap(v, 'Suggest an idea'), 'Your idea', FIRST.idea, () => write(v, /your idea/i, 'half typed')); await DO.idea(v);
    await tap(v, 'Next step'); await DO.find(v); await tap(v, 'Next step'); await FIRST.message(v); await around('message', async () => { await theRed(v).click(); await calm(v); }, 'Message Rob', FIRST.message, () => write(v, 'Your message', 'half typed')); await DO.message(v); await finish(v);
    /* Over: the red button is a real message again, with nothing of the practice in it. */
    await theRed(v).click(); await calm(v); const r = await read(v); ok(!r.dialogText.includes(W.wont) && !/half typed|Hi Rob/.test(await v.p.getByLabel('Your message').inputValue()), `${v.tag} once it is over the message is real, and empty`, r.dialogText); await v.done();
  }
});

/* ── A hurried thumb ── */
part('hurry', async () => {
  const v = await open(CLIENTS.plain, { motion: 'no-preference' });
  /* Two taps on the same spot of glass, 90ms apart, whatever is under the second one. */
  const twice = async (name, role, gap = 90) => { await calm(v); const e = typeof name === 'string' || name instanceof RegExp ? await find(v, name, role) : name; const b = await e.boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2; await v.p.touchscreen.tap(x, y); await v.p.waitForTimeout(gap); await v.p.touchscreen.tap(x, y); await calm(v); };
  const is = async (what, step, line) => { const r = await read(v); ok(r.step === step && r.line === line, `a double tap on ${what} moves one step`, [r.step, r.line, r.dialog]); };
  const S2 = (n) => `Step ${n} of 7`;
  await twice(/^Start: /); await is('Start', S2(2), W.needs);
  await twice('Open it'); await is('Open it', S2(2), W.item);
  await twice('Got it'); await is('Got it', S2(2), W.needsWhy);
  await twice('Next step'); await is('Next step', S2(3), W.task);
  await twice('Add a task'); ok((await read(v)).dialog === 'Add a task', 'a double tap on Add a task opens its sheet once'); await write(v, 'What needs doing?', W.logo);
  await twice('Add task'); await is('Add task', S2(3), W.tick); ok(await v.p.getByRole('checkbox', { name: W.logo }).count() === 1, 'one practice task, not two');
  await twice(W.logo, 'checkbox'); await is('the box', S2(3), wayBack(v)); ok(await (await find(v, W.logo, 'checkbox')).getAttribute('aria-checked') === 'true', 'and it stays ticked');
  await twice('Next step'); await is('Next step', S2(4), W.approve);
  await twice('Approve'); await is('Approve', S2(4), W.next);
  await twice('Next post, 1 left'); await is('Next post', S2(4), W.ask);
  /* The sheet slides up under the thumb, so where the second tap lands is a matter of milliseconds: a few of them. */
  for (const gap of [60, 90, 40, 75]) { await twice('Ask for a change', undefined, gap); const on = await v.p.locator('[role="radio"][aria-checked="true"]').count(); ok(on === 0 && (await read(v)).dialog === 'What should change?', `a double tap on Ask for a change picks nothing (${gap}ms)`, on); await tap(v, 'Close'); }
  await twice('Ask for a change'); await pickReason(v); await twice('Send to Rob'); await is('Send to Rob', S2(4), W.approveWhy);
  await twice('Next step'); await is('Next step', S2(5), W.idea);
  await twice('Suggest an idea'); await write(v, /your idea/i, 'A before and after'); await twice('Send to Rob'); await is('Send to Rob', S2(5), W.ideaWhy);
  await twice('Next step'); await is('Next step', S2(6), W.find);
  await twice(v.p.locator('.sh-tab:visible').filter({ hasText: 'Files' }).first()); await is('Files', S2(6), W.findWhy);
  await twice('Next step'); await is('Next step', S2(7), W.message);
  await twice(theRed(v)); await write(v, 'Your message', 'Hi Rob'); await twice('Send'); await is('Send', S2(7), W.messageWhy);
  await twice('Finish'); ok(at(v) === '/all-set', 'a double tap on Finish stops at the end, not past it', at(v)); await twice('Done'); ok(at(v) === '/' && !(await read(v)).card, 'and Done is Home', at(v));
  ok(wrote(v.start).length === 7 && wrote(v.start).every(q => q.action === 'tour'), 'each step and the finish were told to the server once', wrote(v.start).map(word)); ok(!v.errors.length, 'no script error', v.errors);
});

/* ── The answer to `tour` slow, lost or failing: they never wait for it and never see it ── */
part('lost', async () => {
  const c = CLIENTS.plain; const isTour = (r) => r.method() === 'POST' && /\/api\/portal/.test(r.url()) && (r.postData() || '').includes('"tour"');
  const net = async (v, on) => { await v.p.unroute('**/api/portal*').catch(() => {}); if (on) await v.p.route('**/api/portal*', (route) => (isTour(route.request()) ? on(route) : route.continue())); };
  const quick = async (v, from = 'needs') => { const list = c.steps.slice(c.steps.indexOf(from)); for (const [i, id] of list.entries()) { if (i) await tap(v, 'Next step'); await DO[id](v); } };
  /* Slow: four seconds for every answer. */
  let v = await open(c); v.tag = 'slow'; await net(v, async (route) => { await new Promise(r => setTimeout(r, 4000)); await route.continue().catch(() => {}); }); await begin(v, 'needs'); await tap(v, 'Open it'); await v.p.getByRole('button', { name: 'Got it' }).click();
  const t0 = performance.now(); await v.p.getByRole('button', { name: 'Next step' }).waitFor(); const waited = Math.round(performance.now() - t0); ok(waited < 1000, 'slow: Got it is answered at once, not when the server is', waited); await calm(v, 1500);
  await v.p.getByRole('button', { name: 'Next step' }).click(); await v.p.waitForTimeout(700); const r1 = await read(v); ok(r1.line === W.task && r1.bar, 'slow: Next step does not wait either', r1.line); await v.p.waitForTimeout(4200); ok(tourOf(c)?.done.includes('needs'), 'slow: the step is stored when it lands', tourOf(c)); await net(v); await v.done();
  /* Lost: the answer to one step never comes. */
  v = await open(c); v.tag = 'lost'; let drop = 1; await net(v, (route) => (drop-- > 0 ? route.abort() : route.continue())); await begin(v, 'needs'); await DO.needs(v); ok(drop < 0 || (drop === 0 && !tourOf(c)?.done?.includes('needs')), 'lost: the first answer never came', [drop, tourOf(c)]); await tap(v, 'Next step'); await DO.task(v); await calm(v);
  ok(['needs', 'task'].every(x => tourOf(c)?.done.includes(x)), 'lost: the step that was lost is stored all the same', tourOf(c)); await v.done();
  /* A 500 on the finish alone. */
  v = await open(c, { tour: { done: c.steps.filter(x => x !== 'message') } }); v.tag = 'finish fails'; await begin(v, 'message'); await net(v, (route) => ((route.request().postData() || '').includes('finish') ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.continue()));
  await DO.message(v); await finish(v); let r = await read(v); ok(!r.card && !tourOf(c).finishedAt && !r.text.includes("didn't"), 'finish fails: they are not told, and it does not show again in this visit', [r.card, tourOf(c)]);
  await v.p.locator('.sh-tab:visible').filter({ hasText: 'Money' }).click(); await calm(v); await v.p.locator('.sh-tab:visible').filter({ hasText: 'Home' }).click(); await calm(v); ok(!(await read(v)).card, 'finish fails: nor when they come back to Home'); await v.done();
  v = await open(c, { keep: true }); v.tag = 'finish fails'; r = await read(v); ok(!r.card && !r.exists && tourOf(c).how === 'done', 'finish fails: the next open sends it again, quietly, and does not show it', [r.card, tourOf(c)]); await v.done();
  /* Every one of them fails, all the way. */
  v = await open(c); v.tag = 'nothing lands'; await net(v, (route) => route.abort()); await begin(v, 'needs'); await quick(v); await finish(v); r = await read(v); ok(!r.card && !tourOf(c)?.done?.includes('needs'), 'nothing lands: the whole walkthrough still works, and is over for this visit', [r.card, tourOf(c)]);
  await net(v); await v.p.locator('.sh-tab:visible').filter({ hasText: 'Money' }).click(); await calm(v); await v.p.locator('.sh-tab:visible').filter({ hasText: 'Home' }).click(); await calm(v);
  ok(tourOf(c)?.how === 'done' && !(await read(v)).card, 'nothing lands: the net back, it is all stored before they leave', tourOf(c)); ok(!v.errors.length, 'no script error', v.errors);
});

/* ── Skip, asked once ── */
part('skip', async () => {
  for (const width of [390, 1440]) {
    const v = await open(CLIENTS.plain, { width, tour: { done: ['code', 'needs'] } }); const c = v.c; await onHome(v, 'task'); await v.p.waitForTimeout(1800); /* the app's own quiet read of the tasks, once Home has been still */ const from = s.requests().length;
    const ask = async (n) => { await tap(v, W.skip); const r = await screen(v, n, { filled: 'Skip it', what: 'the one confirm' }); ok(r.dialog === W.skipTitle && r.dialogText === `${W.skipTitle} ${W.skipLine} Keep it Skip it`, `${v.tag} ${n}: it says "${W.skipLine}"`, r.dialogText); };
    await ask('skip-confirm'); await tap(v, 'Keep it'); await onHome(v, 'task', 'kept'); await ask('skip-escape'); await v.p.keyboard.press('Escape'); await calm(v); await onHome(v, 'task', 'kept-escape'); ok(!asked(from).length, `${v.tag} keeping it asks the server for nothing`, asked(from).map(word));
    let how = 'fail'; let held = 0; await v.p.route('**/api/portal*', async (route) => { if (route.request().method() !== 'POST') return route.continue(); held++; if (how === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); await new Promise(r => setTimeout(r, 1500)); return route.continue(); });
    await ask('skip-fails'); await tap(v, 'Skip it'); let r = await read(v); ok(!tourOf(c).finishedAt && (r.card || r.dialog), `${v.tag} a skip that did not go through keeps the walkthrough`, [r.card, r.dialog]); ok(await v.p.locator('.v-toast, [data-sonner-toast], [role="alert"], [role="status"]').filter({ hasText: /\w/ }).count() > 0, `${v.tag} and says so`); await shot(v, 'skip-failed'); if (r.dialog) await tap(v, 'Keep it'); await onHome(v, 'task', 'after-a-failed-skip');
    how = 'slow'; held = 0; await tap(v, W.skip); const yes = await find(v, 'Skip it'); const b = await yes.boundingBox(); await v.p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await v.p.waitForTimeout(120); await v.p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await v.p.waitForTimeout(2200); await calm(v);
    r = await read(v); ok(!r.card && !r.exists && !r.dialog && at(v) === '/' && held === 1 && tourOf(c).how === 'skipped', `${v.tag} skipped: gone, told to the server once whatever they tapped`, [r.card, r.dialog, held, tourOf(c)]); ok(r.filled.length === 1 && r.filled[0] === c.pay, `${v.tag} Home is their own again: ${c.pay} is the filled button`, r.filled);
    await v.p.unroute('**/api/portal*'); await v.p.reload({ waitUntil: 'load' }); await calm(v); ok(!(await read(v)).card, `${v.tag} and after a reload`); const w = await open(c, { keep: true, width }); ok(!(await read(w)).card, `${v.tag} and on another device`); await w.done();
    await v.p.goto(s.base + '/app/you', { waitUntil: 'load' }); await calm(v); ok(await v.p.getByRole('button', { name: /^Show me around again/ }).count() === 1, `${v.tag} You still offers Show me around again`); ok(!v.errors.length, `${v.tag} no script error`, v.errors); await v.done();
  }
});

/* ── Alerts the phone is blocking: the steps to unblock them stay on the page ── */
part('blocked', async () => {
  const c = CLIENTS.plain; const no = () => { window.Notification = Object.assign(function Notification() {}, { permission: 'denied', requestPermission: async () => 'denied' }); };
  const v = await open(c, { tour: { done: c.steps.filter(x => x !== 'message') }, init: no }); v.tag = '390 blocked'; await begin(v, 'message'); await DO.message(v); await tap(v, 'Finish');
  const said = () => v.p.locator('[data-section="alerts"] [role="status"]').innerText().then(t => t.trim()).catch(() => ''); ok(await said() === '', 'nothing about it before they tap');
  await tap(v, /^Turn on alerts/); const first = await said(); await v.p.waitForTimeout(5000); const later = await said();
  ok(/^Your phone is blocking alerts from this app\. Open its Settings/.test(first) && later === first, 'with alerts blocked, how to allow them is under the row, and still there five seconds later', [first, later]); await shot(v, 'blocked');
  ok(await v.p.locator('.v-toast').count() === 0, 'and no message over the button'); ok(!v.errors.length, 'no script error', v.errors); await v.done();
});

/* ── Over means over; again is all practice; Rob's preview is not theirs ── */
part('over', async () => {
  const c = CLIENTS.plain; const v = await open(c, { tour: { done: c.steps.filter(x => x !== 'message') } }); await begin(v, 'message'); await DO.message(v); await finish(v); const kept = JSON.stringify(tourOf(c));
  const key = () => v.p.evaluate(() => fetch('/api/portal').then(r => r.json()).then(d => ('tour' in d ? d.tour : 'no key')));
  ok(await key() === 'no key', 'finished: the door sends no tour key at all', await key());
  await v.p.goto(s.base + '/app/settings', { waitUntil: 'load' }); await calm(v); await v.p.getByRole('button', { name: /Sign out/ }).first().click(); await calm(v); const sure = v.p.getByRole('button', { name: 'Sign out', exact: true }); if (await v.p.locator('[role="dialog"], [role="alertdialog"]').count()) { await sure.last().click(); await calm(v); }
  ok(await v.p.getByLabel('Your code').count() === 1, 'signed out'); if (await v.p.getByLabel('Phone or email').count()) await v.p.getByLabel('Phone or email').fill(homeLead(c).email || homeLead(c).phone); await v.p.getByLabel('Your code').fill(CODE); await calm(v, 3000); const go = v.p.getByRole('button', { name: 'Sign in' }); if (await go.count()) { await go.click(); await calm(v); } await calm(v);
  let r = await read(v); ok(at(v) === '/' && r.text.includes('Good evening') && !r.card && !r.exists, 'signed in again: Home, and it never comes back', [at(v), r.text.slice(0, 120)]); await shot(v, 'after-sign-in');
  /* Show me around again. */
  await v.p.goto(s.base + '/app/you', { waitUntil: 'load' }); await calm(v); const from = s.requests().length; const was = outside(); const pushes = s.pushes().length; await tap(v, /^Show me around again/); v.tag = '390 again'; await onHome(v, 'needs'); await begin(v, 'needs'); await walk(v); await finish(v); r = await read(v);
  ok(!wrote(from).length && JSON.stringify(tourOf(c)) === kept && s.pushes().length === pushes, 'again: from the first step to the last, not one write and nothing finished twice', [wrote(from).map(word), tourOf(c)]); const left = differs(was, outside()).filter(d => !VISIT.test(d)); ok(!left.length && !r.card && at(v) === '/', 'again: nothing stored, and it ends on Home', [...left, at(v)]);
  await v.p.goto(s.base + '/app/you', { waitUntil: 'load' }); await calm(v); await tap(v, /^Show me around again/); await begin(v, 'needs'); await tap(v, 'Leave the walkthrough for now'); await onHome(v, 'needs', 'again-left'); await tap(v, W.skip); await tap(v, 'Skip it'); r = await read(v); ok(!r.card && !wrote(from).length && JSON.stringify(tourOf(c)) === kept, 'again: left and skipped, still not one write', wrote(from).map(word)); ok(!v.errors.length, 'no script error', v.errors); await v.done();
});
part('preview', async () => {
  for (const [name, width] of [['plain', 390], ['two', 1440]]) {
    const c = CLIENTS[name]; s.reset(); c.change?.(s.stores); const hash = s.hash(); const from = s.requests().length; const id = ACCOUNTS[c.as].lead;
    const v = await open(c, { as: 'rob', width, keep: true, path: `/admin/preview/portal/${id}` }); const src = await v.p.locator('iframe').first().getAttribute('src'); await v.p.goto(new URL(src, s.base).href, { waitUntil: 'load' }); await calm(v);
    v.root = new URL(v.p.url()).pathname.replace(/\/$/, ''); v.name = `preview-${name}`; v.tag = `${width} preview of ${c.as}`; const look = v.p.getByRole('button', { name: "I'll look around first" }); if (await look.count()) { await look.first().click(); await calm(v); }
    await onHome(v, c.steps[1]); await tap(v, W.skip); await tap(v, 'Keep it'); await begin(v, c.steps[1]); await walk(v); await finish(v); const r = await read(v);
    ok(!wrote(from).length && s.hash() === hash && !s.pushes().length, `${v.tag}: the whole walkthrough writes nothing, not one byte`, [wrote(from).map(word), s.hash() === hash]); ok(!r.card && at(v) === '/', `${v.tag}: and it ends on Home`, at(v)); ok(tourOf(c) === null, `${v.tag}: the client has still not begun`, tourOf(c)); ok(!v.errors.length, `${v.tag}: no script error`, v.errors); await v.done();
  }
});

/* ── By keyboard, and what a screen reader is told ── */
/* What a screen reader says: the words of a live region that was on the page before they changed. One that arrives with its words in
   it is not said, so it is not counted. */
const LISTEN = () => {
  window.__said = []; const known = new WeakSet(); const LIVE = '[role="status"], [role="alert"], [aria-live="polite"], [aria-live="assertive"]';
  new MutationObserver((list) => { const hit = new Set(); for (const m of list) { const r = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest?.(LIVE); if (r && known.has(r)) hit.add(r); } for (const r of hit) { const t = r.textContent.replace(/\s+/g, ' ').trim(); if (t) window.__said.push(t); } for (const r of document.querySelectorAll(LIVE)) known.add(r); }).observe(document, { childList: true, subtree: true, characterData: true });
};
/** Where the focus is. */
const focusOf = (v) => v.p.evaluate(() => {
  const e = document.activeElement; const flat_ = (t) => String(t || '').replace(/\s+/g, ' ').trim(); const c = e && getComputedStyle(e); const near = e && [e, ...document.querySelectorAll(`label[for="${e.id || '-'}"]`), e.closest('label'), e.parentElement].filter(Boolean); const box = e !== document.body && e?.querySelector('.pa-task-box'); // a tick shows it on its box
  return { name: flat_(e?.getAttribute('aria-label') || e?.labels?.[0]?.innerText || e?.innerText).slice(0, 90), tag: e?.tagName, field: /^(INPUT|TEXTAREA)$/.test(e?.tagName || '') && !/^(radio|checkbox)$/.test(e?.type || ''), lost: !e || e === document.body, ring: !!c && (near.some(x => { const y = getComputedStyle(x); return y.outlineStyle !== 'none' || y.boxShadow !== 'none'; }) || (!!box && getComputedStyle(box).outlineStyle !== 'none')) };
});
part('reader', async () => {
  for (const [name, width] of [['plain', 390], ['two', 1440]]) {
    const v = await open(CLIENTS[name], { width, init: LISTEN }); v.tag = `${width}`;
    const reach = async (want) => { for (let i = 0; i < 90; i++) { const n = await focusOf(v); if (!n.lost && (want === 'field' ? n.field : want instanceof RegExp ? want.test(n.name) : n.name === want)) return n; await v.p.keyboard.press('Tab'); } return null; };
    const press = async (want, key = 'Enter') => { const n = await reach(want); ok(n && n.ring, `${v.tag} keyboard: ${want instanceof RegExp ? String(want).replace(/[/^$]/g, '') : want} is reached with Tab, and shows it`, n || await focusOf(v)); await v.p.evaluate(() => { window.__said = []; }); await v.p.keyboard.press(key); await calm(v); };
    const type = async (words) => { await reach('field'); await v.p.keyboard.type(words); };
    const told = async (what, line) => { const f = await focusOf(v); const said = await v.p.evaluate(() => window.__said); ok(!f.lost && said.some(x => x.endsWith(`. ${line}`) && /^Step \d of \d\. /.test(x)), `${v.tag} reader: after ${what} the focus is somewhere and it says "${line}"`, { f, said }); };
    await press(/^Start: /);
    for (const id of v.c.steps.slice(1)) {
      if (id === 'switch') { await told('Start', W.switch); await press(/^All businesses/); await press(/^(TT )?Thomas Trucking/); await told('picking a business', W.switchWhy); }
      if (id === 'needs') { await told(v.c.steps[1] === 'needs' ? 'Start' : 'Next step', W.needs); await press('Open it'); await told('Open it', W.item); await press('Got it'); await told('Got it', W.needsWhy); }
      if (id === 'task') { await told('Next step', W.task); await press('Add a task'); await type(W.logo); await press('Add task'); await told('Add task', W.tick); await press(W.logo, 'Space'); await told('ticking it', wayBack(v)); }
      if (id === 'approve') { await told('Next step', W.approve); await press('Approve'); await told('Approve', W.next); await press('Next post, 1 left'); await told('Next post', W.ask); await press('Ask for a change'); await press(/^The (picture|words)/, 'Space'); await press('Send to Rob'); await told('Send to Rob', W.approveWhy); }
      if (id === 'idea') { await told('Next step', W.idea); await press('Suggest an idea'); await type('A before and after'); await press('Send to Rob'); await told('Send to Rob', W.ideaWhy); }
      if (id === 'find') { await told('Next step', W.find.replace('Files', v.c.files)); await press(new RegExp(`^${v.c.files}`)); await told('opening Files', W.findWhy); }
      if (id === 'message') { await told('Next step', width >= 1024 ? W.messageWide : W.message); await press('Message Rob'); await type('Hi Rob'); await press('Send'); await told('Send', W.messageWhy); }
      await press(after(v, id));
    }
    const f = await focusOf(v); ok(at(v) === '/all-set' && !f.lost, `${v.tag} reader: the end has the focus`, f); await press('Done'); ok(at(v) === '/' && !(await focusOf(v)).lost, `${v.tag} reader: Done, and Home has it`, await focusOf(v)); ok(tourOf(v.c)?.how === 'done', `${v.tag} keyboard: all of it, with no pointer`, tourOf(v.c)); await v.done();
  }
});

/* ── Motion ── */
part('motion', async () => {
  const c = CLIENTS.plain;
  for (const motion of ['reduce', 'no-preference']) {
    /* Every animation and transition that runs anywhere, and every place the bar has been, from the first frame. */
    const v = await open(c, { motion, init: () => { window.__ran = []; const see = () => { for (const a of document.getAnimations()) { const t = a.effect?.getTiming?.() || {}; const end = Number(t.duration) || 0; if (end <= 1) continue; const el = a.effect?.target; const props = a.transitionProperty ? [a.transitionProperty] : [...new Set((a.effect?.getKeyframes?.() || []).flatMap(k => Object.keys(k).filter(x => !['offset', 'computedOffset', 'easing', 'composite'].includes(x))))]; const w = { el: String(el?.className?.baseVal ?? el?.className ?? '').split(' ')[0] || el?.tagName, tour: !!el?.closest?.('[data-tour]'), props: props.join() }; if (!window.__ran.some(x => x.el === w.el && x.props === w.props)) window.__ran.push(w); } requestAnimationFrame(see); }; requestAnimationFrame(see); } });
    const clear = () => v.p.evaluate(() => { window.__ran = []; }); const ran = () => v.p.evaluate(() => window.__ran); await clear();
    const slid = async (go) => { await v.p.evaluate(() => { window.__at = []; const end = performance.now() + 900; const f = () => { const b = document.querySelector('[data-tour="bar"]'); if (b) { const m = new DOMMatrixReadOnly(getComputedStyle(b).transform); window.__at.push(Math.round(m.m42)); } if (performance.now() < end) requestAnimationFrame(f); }; requestAnimationFrame(f); }); await go(); await v.p.waitForTimeout(950); return v.p.evaluate(() => [...new Set(window.__at)]); };
    const first = await slid(() => v.p.getByRole('button', { name: /^Start: / }).click()); if (motion === 'reduce') ok(first.length <= 1 && (first[0] || 0) === 0, 'Reduce motion: the bar is where it stays from its first frame', first);
    await DO.needs(v); await tap(v, 'Next step'); await DO.task(v); await tap(v, 'Next step'); await DO.approve(v); await tap(v, 'Next step'); await DO.idea(v); await tap(v, 'Next step'); await DO.find(v); await tap(v, 'Next step'); await DO.message(v); await finish(v); const all = await ran();
    if (motion === 'reduce') ok(!all.filter(x => x.tour || !/^(opacity|color|background-color|border-color|box-shadow)$/.test(x.props)).length, 'Reduce motion: nothing moves from the first step to the last', all);
    else ok(!all.filter(x => x.tour && x.props.split(',').some(k => !/^(opacity|transform|color|background-color|backgroundColor|border-color|borderColor|box-shadow|boxShadow)$/.test(k))).length, 'the walkthrough moves with opacity and transform only', all.filter(x => x.tour));
    await v.done();
  }
});

/* ── A field on the page: the keyboard is up, so the bar stands back ── */
part('typing', async () => {
  for (const [width, height] of [[390, 844], [375, 667]]) {
    const v = await open(CLIENTS.handy, { width, height }); await begin(v, 'needs'); const field = v.p.locator('main textarea:visible, main input[type="text"]:visible').first(); ok(await field.count() === 1, `${v.tag} a question is open on the page`);
    await field.focus(); await v.p.waitForTimeout(250); let r = await read(v); ok(!r.bar && r.exists, `${v.tag} typing in a field of the page: the bar stands back`, r.bar); await shot(v, 'typing'); await field.blur(); await v.p.waitForTimeout(250); await v.p.evaluate(() => window.scrollTo(0, 0)); await FIRST.needs(v); await v.done();
  }
});

/* ── WELCOME: the first time screen (docs/portal-approved/phone/1a-Main.png) is built on another branch. This part waits for it: it is
   skipped, out loud, while the app has no such screen, and runs by itself the day it does. ── */
part('welcome', async () => {
  const has = async (v) => v.p.getByRole('button', { name: 'Show me around', exact: true }).count();
  let v = await open(CLIENTS.plain, { welcome: true }); if (!(await has(v))) { console.log('  SKIPPED welcome: the first time screen is not in this build (it arrives with the opening branch), so its own Show me around is not checked'); return; }
  await shot(v, 'welcome'); await tap(v, 'Show me around'); v.taps = 0; await FIRST.needs(v); await v.done();
  v = await open(CLIENTS.two, { welcome: true, width: 1440 }); await tap(v, 'Show me around'); v.taps = 0; await FIRST.switch(v); await v.done();
  v = await open(CLIENTS.plain, { welcome: true }); await tap(v, "I'll look around first"); await onHome(v, 'needs'); await v.p.reload({ waitUntil: 'load' }); await calm(v); ok(!(await has(v)), 'the first time screen is there once, whatever they tapped'); await onHome(v, 'needs', 'after-looking');
});

export { s, browser }; // for a scratch probe
for (const [name, fn] of PARTS) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const t0 = performance.now(); console.log(`# ${name}`);
  try { await fn(); } catch (e) { ok(false, `${name}: the walk stopped`, String(e?.message || e).split('\n')[0]); const v = [...visits].pop(); if (v && SHOTS) await v.p.screenshot({ path: `${SHOTS}/stopped-${name}.png` }).catch(() => {}); }
  for (const v of [...visits]) await v.done().catch(() => {});
  console.log(`  (${name}: ${Math.round((performance.now() - t0) / 1000)} seconds)`);
}
await browser.close(); await s.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
