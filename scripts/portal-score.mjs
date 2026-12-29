#!/usr/bin/env node
/* THE SCOREBOARD of the client portal (portal next): one script, the same on today's build and on the finished one.
 *
 *   node scripts/portal-score.mjs                                        ./dist and ./api, to docs/perf/portal-score.json
 *   AUDIT_DIST=<dist> AUDIT_API=<api> SCORE_OUT=<file> SCORE_LABEL=Today node scripts/portal-score.mjs
 *   SCORE_BASE=docs/perf/portal-score-today.json node scripts/portal-score.mjs      prints both columns side by side
 *   SCORE_ONLY=home,taps,slow,crawl,sweep,reads                                     some of it, while working (nothing is saved)
 *
 * It opens the sample accounts (scripts/portal-accounts.mjs) on the real handlers (scripts/portal-serve.mjs) in Chromium, 390 x
 * 844, touch, New York, Mon, Dec 28, 2026, 5:30 PM, a fresh browser context for every load. No class name is read anywhere.
 *
 * THE DEFINITIONS (fixed from now on; a build is changed to meet them, never the other way round)
 *   settled       the network quiet for half a second, no full screen cover without a control on it (a welcome that is playing), and
 *                 the page's words the same three looks in a row, 250 ms apart.
 *   visible       drawn at 2 x 2 px or more, not hidden, not clipped to a dot (screen reader text). A control under aria-hidden is out.
 *   screens       the whole scroll height of the page over 844, with whatever a scrolling box inside it still hides added on. Home
 *                 is counted after a scroll to the bottom and back, so a card that waits to be drawn until it is near counts.
 *   controls      every visible link, button, field, tick, switch, tab, radio, summary and focusable element, enabled or not, the menu
 *                 and the top bar included, each once. A field whose own box is hidden counts by its label; one inside another is one; a
 *                 group of radios (five stars) is one choice and one Tab stop, so one.
 *   words         visible text split on spaces, the menu, the dots between two facts and text hidden from screen readers included (it is
 *                 on the screen), placeholders not. The audit fixture gives 347 this way, Rob's 348 within a word.
 *   needs them    what the account has waiting (THINGS below): the payment, the forms, the asks, the posts, the approval, the task Rob
 *                 marked for them. Not a task they added themselves, not the call, and not the review ask (a favour, last in SPEC 3; Rob's
 *                 "none of the five things" does not count it either). A thing is visible when
 *                 its words and its own button (a control whose words name it, else the first control after its words in the smallest
 *                 box that holds both, unless that control names another thing) are fully inside the first 844 px and above the menu.
 *                 Yes means the first of them, the most urgent, is visible: one of the others alone is a No.
 *   filled        a link or a button, 36 px tall or more, whose background is a solid colour (at least 40% saturated, neither near black
 *                 nor near white: the red or the business's colour) with light text on it, whether the colour is its own, its
 *                 ::before's or a box that fills it. The round button beside the menu (fixed, as wide as tall, no words on it) is chrome
 *                 and is counted apart. A sheet is counted by itself. The most on a screen is over every screen below.
 *   tips          visible role="note" lines (what a tip is, by the portal's own rule), and any line outside a sheet with an X of its own
 *                 (Hide, Dismiss or Close, with or without "this tip").
 *   every screen  the pages by their addresses (PAGES), and everything a tap leads to: from Home of everything and of Sharon each control
 *                 with a name not tried yet is tapped, each new page or sheet is measured and its own controls are tapped, three taps
 *                 deep, so a screen nobody listed cannot hide. A page found this way joins the layout shift row too.
 *   taps          the fewest taps from a settled Home until the target is on screen: every control is tried first, then the sensible ones
 *                 (by their words) two and three deep. A scroll is not a tap; "after a scroll" says one was needed. Targets: the pay
 *                 sheet (a dialog or a page of its own with the amount and at least two ways to pay), a message to Rob (a box to type in under
 *                 the word Message), the first post to review (the picture of p1 with a live Approve), the logo file (an enabled
 *                 control that opens or saves a file and says logo).
 *   reads         every request to /api/ from the navigation until the network is quiet and three seconds more, by path, with the
 *                 view or the action that tells two reads of one path apart.
 *   usable Home   perf-landing.mjs's PROFILE (Slow 4G, 4x CPU), signed in, nothing cached: from the navigation until a control that acts on
 *                 a thing that needs them (typing the answer to an ask counts) is in the page, enabled, and is what a finger would hit once it is scrolled into view,
 *                 with no cover playing over it. performance.now(), which the clock pin never touches. The median of three loads.
 *   layout shift  the largest session window (shifts under 1 s apart, 5 s at most, none within 500 ms of input): from the navigation until settled.
 *                 Home on the slow phone (the worst of the three loads, not scrolled), the other pages scrolled to the bottom and unthrottled, each
 *                 answer from /api/ taking 300 ms, as a real one does (a server on the same machine answers before a skeleton is drawn).
 *   first script  the .js files that crossed the wire on that cold load of Home until the network was quiet, gzipped bodies.
 *   audit fixture the rows named so are scripts/audit-fixtures.mjs's own screens (mkt-portal and the page Rob built there), where
 *                 Rob's 4.2 screens, 32 controls and 348 words were taken: the check on these definitions. His 4 filled buttons and 8
 *                 tips are what these screens give too. */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';
import { PROFILE } from './perf-landing.mjs';

const DIST = process.env.AUDIT_DIST || 'dist'; const API = process.env.AUDIT_API || 'api';
const ONLY = (process.env.SCORE_ONLY || '').split(',').filter(Boolean); const doing = (k) => !ONLY.length || ONLY.includes(k);
const OUT = process.env.SCORE_OUT || 'docs/perf/portal-score.json'; const LABEL = process.env.SCORE_LABEL || 'This build';
const SHOTS = process.env.SCORE_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const { damian, sharon, everything } = ACCOUNTS;
const say = (...a) => console.error('  ', ...a);

/* What waits on each account, first to last by SPEC 3's order: a pattern for its words and, where its button says less, for the button. */
const T = {
  pay: ['the payment', 'Payment 3 of 6|Pay (the )?\\$(200|150)|\\$150 deposit|Deposit for the supervision'], form: ['the questions', 'Business questions'], posts: ['the posts', '\\d+ posts? (need|waiting|wait|to review)|Review \\d+ posts?|Content planner'],
  card: ['the business card', 'business card'], photos: ['the photos', 'photos from the shoot'], site: ['the home page design', '(Approve:? |your )home page|Your home page'], dot: ['the DOT number', 'DOT number'], truck: ['the truck questions', 'about the trucks'],
  ask1: ['ask one', 'What hours should the site'], ask2: ['ask two', 'Which three jobs'], form2: ['the price list', 'Service list and prices'],
};
const things = (...ids) => ids.map(id => ({ id, name: T[id][0], re: T[id][1] }));
const THINGS = {
  damian: things('pay', 'form', 'posts', 'card', 'photos'), everything: things('pay', 'form', 'form2', 'posts', 'card', 'photos', 'ask1', 'ask2'),
  sharon: things('pay', 'dot', 'site', 'truck'), lt: things('pay', 'site'), tt: things('dot', 'truck'),
  fixture: [['the payment', 'Payment 3 of 6|Pay \\$200'], ['the content sheet', 'content sheet'], ['the photos', 'photos from the shoot'], ['the business card', 'Approve:? .*Business card|^Business card'], ['the homepage hero', 'Homepage hero'], ['the posts', 'Content planner|posts? waiting']].map(([name, re], i) => ({ id: `f${i}`, name, re })),
};

/* Everything the page is asked, installed before any of its own code. */
const PAGE = () => {
  const S = { shifts: [], usable: null }; window.__score = S;
  try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) S.shifts.push({ t: e.startTime, v: e.value, el: (e.sources || []).map(x => { const n = x.node; return n ? (n.nodeType === 1 ? n : n.parentElement)?.innerText?.trim().slice(0, 40) || n.nodeName : ''; }).filter(Boolean)[0] || '' }); })).observe({ type: 'layout-shift', buffered: true }); } catch { /* no layout shift entries here */ }
  S.cls = () => { let best = 0; let at = ''; let win = 0; let first = 0; let prev = 0; for (const s of S.shifts) { if (win && s.t - prev < 1000 && s.t - first < 5000) win += s.v; else { win = s.v; first = s.t; } prev = s.t; if (win > best) { best = win; at = s.el; } } return { cls: Math.round(best * 1000) / 1000, at }; };
  const SEL = 'a[href],button,input:not([type="hidden"]),select,textarea,summary,[contenteditable="true"],[role="button"],[role="link"],[role="tab"],[role="radio"],[role="checkbox"],[role="switch"],[role="menuitem"],[tabindex]:not([tabindex="-1"])';
  const drawn = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const c = getComputedStyle(el); if (c.visibility !== 'visible' || c.display === 'none' || /rect\(0(px)?,? 0/.test(c.clip) || c.clipPath === 'inset(50%)') return false; for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.05) return false; return true; };
  const shown = (el) => drawn(el) && !el.closest('[aria-hidden="true"],[inert]'); const onScreen = (el) => drawn(el) && !el.closest('[inert]');
  const boxOf = (el) => { if (shown(el)) return el; if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { const l = el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)); if (l && shown(l)) return l; } return null; };
  const textOf = (el) => (el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.textContent || '').join(' ').trim() || el.innerText || el.closest('label')?.innerText || el.labels?.[0]?.innerText || el.getAttribute('placeholder') || el.title || '').replace(/\s+/g, ' ').trim();
  const scope = () => { const d = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],dialog[open]')].filter(shown); return d[d.length - 1] || document.body; };
  S.dialog = () => (scope() === document.body ? null : scope());
  S.controls = (root = document.body) => { const out = []; for (const el of root.querySelectorAll(SEL)) { if (el.parentElement?.closest(SEL) && root.contains(el.parentElement.closest(SEL)) && el.parentElement.closest(SEL) !== root) continue; const box = boxOf(el); if (box) out.push({ el, box, name: textOf(el), off: el.disabled || el.getAttribute('aria-disabled') === 'true' }); } return out; };
  S.count = (root) => { const groups = new Set(); let n = 0; for (const c of S.controls(root)) { if (!c.el.matches('input[type="radio"],[role="radio"]')) { n++; continue; } const g = c.el.closest('[role="radiogroup"],fieldset') || c.el.name || c.el; if (!groups.has(g)) { groups.add(g); n++; } } return n; };
  const fixed = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(n).position)) return n; return null; };
  S.menuTop = () => { let top = innerHeight; for (const c of S.controls()) { const r = c.box.getBoundingClientRect(); if (r.top > innerHeight * 0.7 && r.bottom <= innerHeight + 2 && fixed(c.el) && !c.el.closest('[role="dialog"]')) top = Math.min(top, (c.el.closest('nav') || c.box).getBoundingClientRect().top, r.top); } return top; };
  /* The text as an eye reads it: two pieces of one line with no space between them ("$0" and ".00") are one word. */
  const textIn = (root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let out = ''; let was = null; const seen = new Map(); while (w.nextNode()) { const t = w.currentNode; if (t.nodeType === 1) { if (t.tagName === 'BR') out += ' '; continue; } const p = t.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TITLE)$/.test(p.tagName) || !t.data.trim()) { if (t.data) out += ' '; continue; } if (!seen.has(p)) { let block = p; while (block !== root && getComputedStyle(block).display === 'inline') block = block.parentElement; seen.set(p, onScreen(p) ? block : null); } const block = seen.get(p); if (!block) continue; out += block === was ? t.data : ` ${t.data}`; was = block; } return out; };
  const words = (root) => textIn(root).split(/\s+/).filter(Boolean).length; S.text = () => textIn(document.body).replace(/\s+/g, ' ').trim();
  const tall = () => { let h = document.documentElement.scrollHeight; for (const e of document.querySelectorAll('body *')) if (e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 40 && e.tagName !== 'TEXTAREA' && /auto|scroll/.test(getComputedStyle(e).overflowY) && !e.closest('[role="dialog"]') && shown(e)) h += e.scrollHeight - e.clientHeight; return h; };
  const rgb = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return { r, g, b, a }; };
  const vivid = (c) => { if (!c || c.a < 0.9) return false; const mx = Math.max(c.r, c.g, c.b) / 255; const mn = Math.min(c.r, c.g, c.b) / 255; const l = (mx + mn) / 2; const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); return s >= 0.4 && l > 0.15 && l < 0.75; };
  const light = (c) => !!c && (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 > 0.7;
  /* The colour behind a control's words: its own, a pseudo element's or an inner box's that fills most of it. And the ink of the words. */
  const fill = (el) => { const r = el.getBoundingClientRect(); const most = r.width * r.height * 0.6; const of = (s) => (rgb(s.backgroundColor)?.a >= 0.9 ? rgb(s.backgroundColor) : rgb(s.backgroundImage)); for (const x of [el, ...el.querySelectorAll('*')]) { const q = x.getBoundingClientRect(); if (q.width * q.height < most) continue; for (const ps of [null, '::before', '::after']) { const s = getComputedStyle(x, ps); if (ps && (s.content === 'none' || !(parseFloat(s.width) * parseFloat(s.height) >= most))) continue; const c = of(s); if (vivid(c)) return c; } } return null; };
  const ink = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.trim() && drawn(w.currentNode.parentElement)) return rgb(getComputedStyle(w.currentNode.parentElement).color); return rgb(getComputedStyle(el).color); };
  S.filled = (root) => { const page = []; let menu = 0; for (const c of S.controls(root)) { if (!c.el.matches('a[href],button,[role="button"]')) continue; const r = c.box.getBoundingClientRect(); if (r.height < 36 || !fill(c.el) || !light(ink(c.el))) continue; if (fixed(c.el) && Math.abs(r.width - r.height) < 3 && !c.el.innerText.trim()) menu++; else page.push(c.name.slice(0, 40)); } return { page, menu }; };
  S.tips = (root) => { const set = new Set([...root.querySelectorAll('[role="note"]')].filter(shown)); for (const c of S.controls(root)) if (/^(hide|dismiss|close)( this)?( tip| hint| note)?$/i.test(c.name) && !c.el.closest('[role="dialog"],[role="alertdialog"],dialog,[role="status"],[role="alert"]') && ![...set].some(t => t.contains(c.el))) set.add(c.el.parentElement); return set.size; };
  /* A thing's words on the page, and its own button. */
  const titles = (re) => [...document.body.querySelectorAll('*')].filter(e => re.test((e.innerText || '').replace(/\s+/g, ' ')) && ![...e.children].some(k => re.test((k.innerText || '').replace(/\s+/g, ' '))) && shown(e));
  S.acts = (list, typing = false) => { const cs = S.controls().filter(c => c.el.matches(`a[href],button,[role],input${typing ? ',textarea' : ''}`) && !/^(hide|close|dismiss)/i.test(c.name)); const res = list.map(x => ({ ...x, r: new RegExp(x.re, 'i') })); const out = [];
    for (const x of res) for (const t of titles(x.r)) { let hit = cs.find(c => c.el === t || c.el.contains(t)); for (let b = t.parentElement; !hit && b && b !== document.body; b = b.parentElement) { const after = cs.filter(c => b.contains(c.el) && (t.compareDocumentPosition(c.el) & 4)); if (after.length) { hit = after[0]; const own = (hit.name || '').trim(); if (res.some(o => o !== x && o.r.test(own))) hit = null; break; } if (cs.some(c => b.contains(c.el))) { hit = cs.find(c => b.contains(c.el)); if (!x.r.test(hit.name) && hit.el.matches('a[href],button')) hit = null; break; } } if (hit) out.push({ id: x.id, name: x.name, title: t, c: hit }); } return out; };
  S.visible = (list) => { const top = S.menuTop(); const within = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= top + 0.5 && r.width > 0; }; const seen = {}; for (const a of S.acts(list)) if (within(a.title) && within(a.c.box)) seen[a.id] ||= { name: a.name, button: a.c.name.slice(0, 60) }; return { menuTop: Math.round(top), seen: Object.values(seen), ids: Object.keys(seen) }; };
  /* A full screen cover with nothing on it to tap: a welcome that is playing, whether it takes the finger or lets it through. */
  const covered = () => { const w = innerWidth; const h = innerHeight; const mid = document.elementFromPoint(w / 2, h / 2); for (const n of document.querySelectorAll('body *')) { const r = n.getBoundingClientRect(); if (r.width < w - 1 || r.height < h - 1 || r.top > 1 || r.bottom < h - 1) continue; const s = getComputedStyle(n); if (/^(fixed|absolute)$/.test(s.position) && ((Number(s.zIndex) || 0) > 0 || n.contains(mid)) && (rgb(s.backgroundColor)?.a > 0.5 || s.backgroundImage !== 'none') && drawn(n) && !n.matches('[role="dialog"]') && !n.querySelector('[role="dialog"]') && !S.controls(n).length) return true; } return false; };
  S.look = () => ({ covered: covered(), text: document.body ? document.body.innerText.length + ':' + document.body.scrollHeight : '' });
  S.measure = (inDialog) => { const root = inDialog ? scope() : document.body; const f = S.filled(root); return { h1: document.querySelector('h1')?.innerText || '', height: tall(), controls: S.count(root), words: words(root), filled: f.page.length, filledNames: f.page, menuFilled: f.menu, tips: S.tips(root) }; };
  /* Is this control what a finger would hit once it is scrolled into view (the scroll is put back before anything is painted). */
  S.hittable = (el) => { const back = [scrollX, scrollY]; let r = el.getBoundingClientRect(); const top = fixed(el) ? innerHeight : S.menuTop(); const moved = r.top < 0 || r.bottom > top + 0.5; if (moved) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); r = el.getBoundingClientRect(); } const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (moved) scrollTo({ left: back[0], top: back[1], behavior: 'instant' }); return { ok: !!at && (el === at || el.contains(at) || at.contains(el)), scrolled: moved }; };
  /* The cheap look first (textContent, no layout), so the watching does not slow the page it is timing. */
  S.watch = (list) => { const any = new RegExp(list.map(x => x.re).join('|'), 'i'); const t = setInterval(() => { if (!document.body || !any.test(document.body.textContent)) return; if (covered()) return; for (const a of S.acts(list, true)) if (!a.c.off && S.hittable(a.c.box).ok) { S.usable = { ms: Math.round(performance.now()), on: `${a.name}: ${a.c.name.slice(0, 50)}` }; clearInterval(t); return; } }, 50); };
};

const server = await startPortalServer({ dist: DIST, api: API });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
async function open(who, p, { slow = false, init, list, srv = server } = {}) {
  const ctx = await browser.newContext({ viewport: PROFILE.viewport, deviceScaleFactor: slow ? 3 : 1, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York', locale: 'en-US' });
  await ctx.addInitScript(clockInit); await ctx.addInitScript(PAGE); if (list) await ctx.addInitScript(`window.__score.watch(${JSON.stringify(list)})`);
  if (who) await ctx.addCookies([srv.cookieFor(who)]);
  const page = await ctx.newPage(); page.on('popup', x => x.close().catch(() => {}));
  if (init) await init(page);
  if (slow) { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.emulateNetworkConditions', PROFILE.net); await cdp.send('Emulation.setCPUThrottlingRate', { rate: PROFILE.cpu }); }
  await page.goto(srv.base + p, { waitUntil: 'load', timeout: 90000 });
  await settle(page);
  return { page, ctx, close: () => ctx.close() };
}
async function settle(page, looks = 3) {
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  let last = ''; let same = 0; const end = performance.now() + 15000;
  while (same < looks && performance.now() < end) { const l = await page.evaluate(() => window.__score.look()).catch(() => null); if (l && !l.covered && l.text === last) same++; else same = 0; last = l?.text || ''; await page.waitForTimeout(250); }
}
const inside = (c) => !/^(sms:|mailto:|tel:|blob:|data:)/.test(c.href) && (!c.href || c.href.startsWith('http://127.0.0.1:')) && !/sign out|^(hide|dismiss)/i.test(c.name);
/* To the bottom and back, so a card that is only drawn once it is near counts, and a late one shows its shift. */
const scrollThrough = (page) => page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } await new Promise(r => setTimeout(r, 400)); scrollTo({ top: 0, behavior: 'instant' }); });
const measure = (page, dialog = false) => page.evaluate((d) => window.__score.measure(d), dialog);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
const row = (m) => ({ screens: Math.round((m.height / 844) * 10) / 10, controls: m.controls, words: m.words });
const result = { label: LABEL, clock: 'Mon, Dec 28, 2026, 5:30 PM New York', width: 390 };
const TT = `/app/b/${sharon.linked}`; const LT = `/app/b/${sharon.lead}`;
const F = await import('./audit-fixtures.mjs');
const fixture = (token) => async (page) => { await F.mockRoutes(page); await F.appSignIn(page, token, server.base); };
const FIX = fixture(F.PORTAL_TOKEN); const FIXBUILT = fixture('prtlACCTtoken0123456789abcd');

/* ── Home, and what needs them without scrolling ── */
if (doing('home')) {
  result.home = {}; result.needs = {};
  const rows = [['everything', 'everything', '/app', THINGS.everything], ['damian', 'damian', '/app', THINGS.damian], ['sharon', 'sharon', '/app', THINGS.sharon], ['sharon built page', 'sharon', TT, THINGS.tt],
    ['audit fixture', '', '/app', THINGS.fixture, FIX], ['audit fixture, built page', '', '/app/b/L41', THINGS.fixture, FIXBUILT]];
  for (const [name, who, p, list, init] of rows) {
    server.reset(); const o = await open(who, p, { init }); const v = await o.page.evaluate((l) => window.__score.visible(l), list);
    await scrollThrough(o.page); await settle(o.page, 2); const m = await measure(o.page);
    result.home[name] = row(m); if (init === FIXBUILT) { await o.close(); continue; } result.needs[name] = { yes: v.ids.includes(list[0].id), visible: v.seen.length, of: list.length, what: v.seen.map(x => `${x.name} (${x.button})`) };
    say('home', name, JSON.stringify(result.home[name]), JSON.stringify(result.needs[name])); await shot(o.page, `home-${name.replace(/ /g, '-')}`); await o.close();
  }
}

/* ── Every page once, for the filled buttons, the tips and the layout shift ── */
const PAGES = [['Home', ''], ['Project', '/project'], ['Money', '/money'], ['Files', '/files'], ['You', '/you'], ['Posts', '/posts'], ['Posts', '/planner'], ['Needs you', '/needs'], ['Tasks', '/tasks'], ['Alerts', '/alerts'], ['Settings', '/settings']];
const SWEEP = [['damian', '/app', damian.form], ['everything', '/app', everything.form], ['sharon', '/app', ''], ['sharon', LT, ''], ['sharon', TT, sharon.form]];
const FIXED = [['audit fixture', '/app', '', FIX], ['audit fixture, built page', '/app/b/L41', '', FIXBUILT]];
const nameOf = (who, base, page) => `${base === TT ? 'sharon, Thomas Trucking' : base === LT ? 'sharon, Legacy Therapy' : who}: ${page}`;

/* ── Every screen a tap leads to, so none can hide: Home of the two fullest accounts, each new page and sheet, three taps deep ── */
const CRAWL = [['everything', '/app'], ['sharon', '/app']]; const MOST = 160;
/* What a tap is called with the numbers, days and months taken out: one day of a calendar stands for all of them. */
const plainName = (n) => n.replace(/\b(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?\b|\b(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|\d+/gi, '#').slice(0, 80);
const plainPath = (p) => p.replace(/^\/app/, '').replace(new RegExp(`/b/(${sharon.lead}|${sharon.linked})`), (_, id) => (id === sharon.lead ? '/legacy-therapy' : '/thomas-trucking')).replace(/\/[^/]*\d[^/]*/g, '/:id') || '/';
const where = (page) => page.evaluate(() => { const S = window.__score; const d = S.dialog(); return { path: location.pathname, h1: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60), sheet: d ? ((d.getAttribute('aria-label') || (d.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.innerText || '').join(' ').trim() || d.querySelector('h1,h2,h3')?.innerText || d.innerText).replace(/\s+/g, ' ').trim().slice(0, 60) || 'a sheet') : '' }; });
if (doing('crawl')) {
  result.crawl = {}; result.crawlCut = [];
  /* Both at once, each on a server of its own: nothing here is timed. */
  const crawled = await Promise.all(CRAWL.map(async ([who, base]) => {
    const srv = await startPortalServer({ dist: DIST, api: API }); const out = {};
    const states = new Set(); const tried = new Set(); let taps = 0; const queue = [{ url: base, steps: [] }];
    const keyOf = (w) => `${plainPath(w.path)}|${plainName(w.sheet)}|${w.sheet ? '' : plainName(w.h1)}`;
    const go = async (at) => { srv.reset(); const o = await open(who, at.url, { srv }); for (const name of at.steps) { if (!await press(o.page, name)) { await o.close(); return null; } } return o; };
    while (queue.length) {
      const at = queue.shift(); let o = await go(at); if (!o) continue; const here = keyOf(await where(o.page)); states.add(here);
      const list = (page) => page.evaluate(() => { const S = window.__score; return S.controls(S.dialog() || document.body).filter(c => !c.off && c.el.matches('a[href],button,summary,[role]:not([role="textbox"])')).map(c => ({ name: c.name, href: c.el.href || '' })); });
      const names = await list(o.page);
      for (const c of names) {
        const k = `${/\/b\/[^/]+/.exec(at.url)?.[0] || ''}|${plainName(c.name)}`; if (!c.name || !inside(c) || tried.has(k)) continue;
        if (taps >= MOST) { result.crawlCut.push(`${who}: stopped at ${MOST} taps`); queue.length = 0; break; }
        tried.add(k); taps++;
        /* On the page as it stands when the control is there, else on a fresh one, through the fold it was found in. */
        if (!o || !await press(o.page, c.name)) { if (o) await o.close(); o = await go(c.via ? { ...at, steps: [...at.steps, c.via] } : at); if (!o || !await press(o.page, c.name)) continue; }
        const w = await where(o.page).catch(() => null); if (!w) { await o.close(); o = null; continue; }
        const key = keyOf(w);
        if (key === here) { if (!c.via) for (const x of await list(o.page)) if (!names.some(y => y.name === x.name)) names.push({ ...x, via: c.name }); continue; }
        if (!states.has(key)) {
          states.add(key); const m = await measure(o.page, !!w.sheet); const label = `${who}, ${w.sheet ? `sheet "${w.sheet}" on ` : ''}${plainPath(w.path)}${w.sheet || !w.h1 ? '' : ` "${w.h1}"`}`;
          out[label] = { path: w.sheet ? '' : w.path, filled: m.filled, filledNames: m.filledNames, tips: m.tips, controls: m.controls, words: m.words, taps: [...at.steps, ...(c.via ? [c.via] : []), c.name] };
          say('screen', label, m.filled, 'filled', m.tips, 'tips'); await shot(o.page, `tap-${label.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 90)}`);
          const byUrl = !w.sheet && w.path !== new URL(srv.base + at.url).pathname;
          if (byUrl) queue.push({ url: w.path, steps: [] }); else if (at.steps.length < 2) queue.push({ url: at.url, steps: [...at.steps, ...(c.via ? [c.via] : []), c.name] });
        }
        await o.close(); o = null;
      }
      if (o) await o.close();
    }
    say('crawl', who, taps, 'taps,', states.size, 'screens and sheets'); await srv.close(); return out;
  }));
  Object.assign(result.crawl, ...crawled);
}
/* One tap on the control of that name (on the sheet when one is open): false when it is not there or cannot be hit. */
async function press(page, name) {
  try {
    const h = await page.evaluateHandle((n) => { const S = window.__score; return S.controls(S.dialog() || document.body).find(c => !c.off && c.name === n)?.box || null; }, name);
    if (!h.asElement()) return false; await h.asElement().click({ timeout: 3000 }); await page.waitForTimeout(350); await settle(page, 2); return true;
  } catch { return false; }
}
if (doing('sweep')) {
  result.pages = {}; result.skipped = [];
  for (const [who, base, form, init] of [...SWEEP, ...FIXED]) {
    let home = ''; const seen = new Set();
    const listed = [...PAGES, ...(form ? [['A form', `/forms/${form}`]] : []), ...(base === TT ? [['Money (built)', '/t/money']] : [])];
    const found = init ? [] : Object.entries(result.crawl || {}).filter(([n, x]) => x.path && n.startsWith(`${who},`) && (/\/b\/[^/]+/.exec(x.path)?.[0] || '') === (/\/b\/[^/]+/.exec(base)?.[0] || '')).map(([, x]) => x.path.slice(base.length)).filter(p => p && !listed.some(([, l]) => plainPath(l) === plainPath(p))).map(p => [plainPath(p), p]);
    for (const [label, p] of [...listed, ...found]) {
      if (seen.has(label)) continue;
      server.reset(); server.setDelay(300); const o = await open(init ? '' : who, `${base}${p}`, { init }); const m = await measure(o.page); const at = new URL(o.page.url()).pathname; const text = await o.page.evaluate(() => window.__score.text());
      /* A path this build does not have goes elsewhere, or draws Home at that address (with or without its menu): it is not counted twice. */
      if (p && (!at.endsWith(p) || text.includes(home.slice(Math.round(home.length * 0.3), Math.round(home.length * 0.8))))) { result.skipped.push(`${nameOf(who, base, label)} (${p}): not in this build`); await o.close(); continue; }
      if (!p) home = text; seen.add(label);
      await scrollThrough(o.page);
      const c = await o.page.evaluate(() => window.__score.cls());
      result.pages[nameOf(who, base, label)] = { ...row(m), filled: m.filled, filledNames: m.filledNames, menuFilled: m.menuFilled, tips: m.tips, cls: c.cls, clsAt: c.at };
      say('page', nameOf(who, base, label), m.filled, 'filled', m.tips, 'tips', c.cls, 'cls'); await shot(o.page, nameOf(who, base, label).replace(/[^A-Za-z0-9]+/g, '-')); await o.close();
    }
  }
}
server.setDelay(0);

/* ── Taps, by walking ── */
const TARGETS = {
  pay: { name: 'The pay sheet', near: /pay|\$|money|due|things|payment/i, test: () => { const S = window.__score; const root = S.dialog() || document.body; const ways = ['card|apple pay', 'zelle', 'cash ?app', 'venmo'].filter(w => S.controls(root).some(c => !c.off && new RegExp(w, 'i').test(c.name + (c.el.href || '')))); return ways.length >= 2 && /\$200/.test(root.innerText) && (!!S.dialog() || !/\/(money)?$/.test(location.pathname)) ? { scroll: false } : null; } },
  message: { name: 'A message to Rob', near: /message|rob|talk|call/i, test: () => { const S = window.__score; const root = S.dialog(); return root && /message/i.test(root.getAttribute('aria-label') || root.querySelector('h1,h2,h3')?.innerText || root.innerText.slice(0, 60)) && S.controls(root).some(c => !c.off && c.el.matches('textarea,input:not([type]),input[type="text"]')) ? { scroll: false } : null; } },
  post: { name: 'The first post to review', near: /post|planner|review|open|calendar|content|things|dec 30|30/i, test: () => { const S = window.__score; const root = S.dialog() || document.body; const pic = [...root.querySelectorAll('img')].find(i => /p1\.jpg/.test(i.currentSrc || i.src) && i.getBoundingClientRect().width > 150); return pic && S.controls(root).some(c => !c.off && /^approve/i.test(c.name)) ? { scroll: S.hittable(pic).scrolled } : null; } },
  logo: { name: 'Their logo file', near: /file|logo|brand|more|you\b/i, test: () => { const S = window.__score; const hit = S.controls(S.dialog() || document.body).find(c => !c.off && /logo/i.test(`${c.name} ${c.el.closest('li,tr,[role="listitem"]')?.innerText || ''}`) && (/^(save|open|download|view|get)\b/i.test(c.name) || (c.el.matches('a[href]') && /logo/i.test(c.el.href)) || (/logo/i.test(c.name) && /^(files|brand)/i.test(document.querySelector('h1')?.innerText || '') && !c.el.matches('[aria-expanded]')))); return hit ? { scroll: S.hittable(hit.box).scrolled } : null; } },
};
if (doing('taps')) {
  result.taps = {}; const todo = new Set(Object.keys(TARGETS)); let front = [[]]; const known = new Set();
  /* Among paths of one length: the one without a scroll, then the one whose words say where it goes. */
  const rank = (f) => (f.scrolled ? 2 : 0) + (f.plain ? 0 : 1);
  for (let depth = 1; depth <= 3 && todo.size; depth++) {
    const next = []; const found = {};
    for (const at of front) {
      const list = await walk(at); if (!list) continue;
      const tries = list.controls.filter(c => !c.off && inside(c)).filter(c => depth === 1 || [...todo].some(k => TARGETS[k].near.test(c.name)));
      for (const c of tries) { const p = [...at, { i: c.i, name: c.name }]; const r = await walk(p, true); if (!r) continue; for (const k of todo) if (r.hits[k]) { const cur = found[k]; const got = { taps: depth, path: p.map(x => x.name.slice(0, 60)), scrolled: r.scrolled || r.hits[k].scroll, plain: TARGETS[k].near.test(c.name) }; if (!cur || rank(got) < rank(cur)) found[k] = got; } if (!known.has(r.state)) { known.add(r.state); next.push(p); } }
    }
    for (const [k, { plain: _plain, ...f }] of Object.entries(found)) { result.taps[k] = f; todo.delete(k); say('taps', k, JSON.stringify(f)); }
    front = next;
  }
  for (const k of todo) result.taps[k] = { taps: null, path: [], scrolled: false };
}
/* A path from a fresh Home: the controls there, which targets are on screen, and whether a tap on the way needed a scroll. */
async function walk(steps, targets = false) {
  server.reset(); const o = await open('damian', '/app'); let scrolled = false;
  try {
    for (const s of steps) {
      const h = await o.page.evaluateHandle(({ i, name }) => { const S = window.__score; const cs = S.controls(S.dialog() || document.body); return (cs[i]?.name === name ? cs[i] : cs.find(c => c.name === name))?.box || null; }, s);
      if (!h.asElement()) return null;
      if ((await h.evaluate((el) => window.__score.hittable(el))).scrolled) scrolled = true;
      await h.asElement().click({ timeout: 4000 }); await o.page.waitForTimeout(350); await settle(o.page);
    }
    const hits = {}; if (targets) for (const k of Object.keys(TARGETS)) hits[k] = await o.page.evaluate(TARGETS[k].test);
    const controls = await o.page.evaluate(() => { const S = window.__score; return S.controls(S.dialog() || document.body).map((c, i) => ({ i, name: c.name, off: c.off, href: c.el.href || '' })); });
    return { hits, controls, scrolled, state: await o.page.evaluate(() => `${location.pathname}|${(window.__score.dialog() || document.body).innerText.replace(/\s+/g, ' ').slice(0, 300)}`) };
  } catch { return null; } finally { await o.close(); }
}

/* ── Reads on open ── */
if (doing('reads')) {
  result.reads = {};
  for (const [name, who, p] of [['damian Home', 'damian', '/app'], ['sharon Home', 'sharon', '/app'], ['sharon built page', 'sharon', TT]]) {
    server.reset(); const o = await open(who, p); await o.page.waitForTimeout(3000); const by = {};
    for (const r of server.requests().filter(x => x.api)) { const k = `${r.method === 'GET' ? '' : `${r.method} `}${r.path}${r.action ? ` ${r.action}` : ''}${r.query.view ? ` view=${r.query.view}` : ''}${r.query.biz ? ' (a business)' : ''}`; by[k] = (by[k] || 0) + 1; }
    result.reads[name] = { total: Object.values(by).reduce((a, b) => a + b, 0), by }; say('reads', name, JSON.stringify(result.reads[name])); await o.close();
  }
}

/* ── The slow phone ── */
if (doing('slow')) {
  result.slow = {}; const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  for (const [name, who, list] of [['damian', 'damian', THINGS.damian], ['everything', 'everything', THINGS.everything], ['sharon', 'sharon', THINGS.sharon]]) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      server.reset(); const o = await open(who, '/app', { slow: true, list }); await o.page.waitForTimeout(500);
      runs.push(await o.page.evaluate(() => { const js = new Map(performance.getEntriesByType('resource').filter(r => /\.js(\?|$)/.test(r.name)).map(r => [r.name.split('/').pop(), r.encodedBodySize])); return { usable: window.__score.usable, cls: window.__score.cls(), js: [...js] }; })); await o.close();
    }
    const ok = runs.filter(r => r.usable); const worst = runs.map(r => r.cls).sort((a, b) => b.cls - a.cls)[0]; const js = runs[0].js.sort((a, b) => b[1] - a[1]);
    result.slow[name] = { usableMs: ok.length === 3 ? med(ok.map(r => r.usable.ms)) : null, runs: runs.map(r => r.usable?.ms ?? null), on: ok[0]?.usable.on || '', cls: worst.cls, clsAt: worst.at, jsKb: Math.round(js.reduce((n, [, b]) => n + b, 0) / 102.4) / 10, chunks: js.map(([n, b]) => `${n} ${Math.round(b / 102.4) / 10}`) };
    say('slow', name, JSON.stringify({ ...result.slow[name], chunks: js.length }));
  }
}
await browser.close(); await server.close();

/* ── The table ── */
const most = (o, k) => Object.entries(o || {}).sort((a, b) => b[1][k] - a[1][k])[0];
function lines(r) {
  const out = []; const add = (k, v) => out.push([k, v]);
  for (const [n, h] of Object.entries(r.home || {})) add(`Home: ${n}`, `${h.screens} screens, ${h.controls} controls, ${h.words} words`);
  for (const [n, v] of Object.entries(r.needs || {})) add(`Needs them, no scrolling: ${n}`, `${v.yes ? 'Yes' : 'No'}, ${v.visible} of ${v.of}${v.yes || !v.visible ? '' : ', not the most urgent one'}`);
  const all = { ...(r.pages || {}), ...(r.crawl || {}) };
  for (const [note, part] of [['', Object.entries(all).filter(([n]) => !/^audit/.test(n))], [', audit fixture', Object.entries(all).filter(([n]) => /^audit/.test(n))]]) if (part.length) { const o = Object.fromEntries(part); const f = most(o, 'filled'); add(`Filled buttons, the most on a screen${note}`, `${f[1].filled} (${f[0]})`); const t = most(o, 'tips'); add(`Tips, the most on a screen${note}`, `${t[1].tips} (${t[0]})`); }
  for (const [k, t] of Object.entries(TARGETS)) if (r.taps?.[k]) { const v = r.taps[k]; add(`Taps to: ${t.name}`, v.taps ? `${v.taps}${v.scrolled ? ', after a scroll' : ''} (${v.path.join(' > ')})` : 'not found in 3'); }
  for (const [n, v] of Object.entries(r.reads || {})) add(`Reads on open: ${n}`, `${v.total} (${Object.entries(v.by).map(([p, c]) => `${p} x${c}`).join(', ')})`);
  for (const [n, v] of Object.entries(r.slow || {})) add(`Usable Home, slow phone: ${n}`, v.usableMs === null ? 'never in one of three loads' : `${v.usableMs} ms`);
  const c = [...Object.entries(r.pages || {}).filter(([n]) => !/^(damian|everything|sharon|audit.*): Home$/.test(n)).map(([n, v]) => [n, v.cls]), ...Object.entries(r.slow || {}).map(([n, v]) => [`${n}: Home, slow phone`, v.cls])].sort((a, b) => b[1] - a[1])[0];
  if (c) add('Layout shift, the worst page', `${c[1]} (${c[0]})`);
  for (const [n, v] of Object.entries(r.slow || {})) add(`First load script: ${n}`, `${v.jsKb} KB in ${v.chunks.length} files`);
  return out;
}
const now = lines(result); const base = process.env.SCORE_BASE && fs.existsSync(process.env.SCORE_BASE) ? JSON.parse(fs.readFileSync(process.env.SCORE_BASE, 'utf8')) : null;
const old = base ? new Map(lines(base)) : null;
console.log(old ? `| | ${base.label} | ${LABEL} |\n|---|---|---|` : `| | ${LABEL} |\n|---|---|`);
for (const [k, v] of now) console.log(old ? `| ${k} | ${old.get(k) ?? 'not measured'} | ${v} |` : `| ${k} | ${v} |`);
if (!ONLY.length) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, `${JSON.stringify(result, null, 1)}\n`); console.log(`\nsaved ${OUT}`); }
