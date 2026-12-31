#!/usr/bin/env node
/* The shell and the daily pages on a computer (desktop job, Part 5), in a browser at 1440 and 390 over the made up book of clients in
 * desk-fixtures.mjs, on the pinned clock:
 *   sidebar    Rob's order read off the page, Work and Money named, no Search row and no count chips in the top bar; closed, the list
 *              fits an 800px tall window with no scroll; More opens in place, is remembered after a reload, opens by itself on a screen
 *              inside it, carries its count (red when some of it is late, with words for a screen reader), and holds Billy's day last
 *   home       two columns, each block's rows and numbers and where they open, Draft a text writes and sends nothing, Billy's card last at
 *              both widths, and on a phone his row the last one above Settings
 *   today      the first task opens by itself beside the list and moves no focus, another opens from its row, Done finishes it and moves
 *              on, a call asks how it went, nothing due is one full width line, and "Pick a task" is never said
 *   calendar   the week fills the page to its foot, its columns line up, today is marked, Google not connected is one slim line
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/desk-daily-test.mjs
 *   DAILY_ONLY=sidebar,today for a part; AUDIT_VERBOSE=1 prints every line */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes } from './audit-fixtures.mjs';
import { deskRoutes, deskLeads } from './desk-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const only = (process.env.DAILY_ONLY || '').split(',').filter(Boolean);
const part = (id) => !only.length || only.includes(id);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function open(width, { height = width < 768 ? 844 : 900, routes = {}, desk = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 768, isMobile: width < 768, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.addInitScript(clockInit);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page, { session: true, ...routes });
  const db = desk ? await deskRoutes(page, desk) : { writes: [] };
  /* Every request that could change or send something, on any door, not only the three deskRoutes keeps. */
  const sent = []; page.on('request', (r) => { if (r.method() !== 'GET' && /\/api\//.test(r.url())) sent.push(`${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`); });
  const go = async (path, wait) => { await page.goto(`${BASE}/admin${path}`, { waitUntil: 'networkidle' }); await page.waitForSelector(wait, { timeout: 9000 }); await page.waitForTimeout(500); };
  const path = () => { const u = new URL(page.url()); return (u.pathname.replace(/^\/admin/, '') || '/') + u.search; };
  return { ctx, page, db, sent, errors, go, path, close: async (what) => { ok(!errors.length, `${what}: no page errors (${errors.join('; ').slice(0, 140)})`); await ctx.close(); } };
}
const CLOSED = 'dashboard,tasks,clients,calls,calendar,projects,planner,docs,invoices,quotes,more,settings';
const MORE = 'deals,drafts,requests,orders,concepts,reviews,submissions,landing,analytics,stickies,teamday';

if (part('sidebar')) {
  console.log('── the sidebar and the top bar, 1440 by 800 ──');
  const S = await open(1440, { height: 800 }); const p = S.page;
  const rows = (sel = '.sh-side .sh-nav') => p.locator(sel).evaluateAll(els => els.map(e => e.dataset.nav).join());
  const more = p.locator('.sh-side [data-nav="more"]'); const isOpen = async () => await more.getAttribute('aria-expanded') === 'true';
  await S.go('/clients', '.sh-side [data-nav="more"] .sh-nav-count');
  ok(await rows() === CLOSED, `Rob's order, More closed (${await rows()})`);
  ok(flat(await p.locator('.sh-side .sh-side-label').allInnerTexts().then(t => t.join(' '))).toLowerCase() === 'work money', 'two groups are named, Work and Money');
  const fit = await p.evaluate(() => { const l = document.querySelector('.sh-side-groups'); const last = document.querySelector('.sh-side [data-nav="settings"]').getBoundingClientRect(); return { over: l.scrollHeight - l.clientHeight, foot: Math.round(innerHeight - last.bottom), more: Math.round(l.getBoundingClientRect().bottom - document.querySelector('.sh-side [data-nav="more"]').getBoundingClientRect().bottom) }; });
  ok(fit.over <= 0 && fit.foot >= 0 && fit.more >= 0, `closed, the whole list fits 800px with no scroll (${JSON.stringify(fit)})`);
  ok(await p.locator('.sh-top .v-ov, .sh-top [data-ov], .sh-top .v-ov-chip').count() === 0, 'no count chips in the top bar');
  ok(await p.locator('.sh-side [data-nav="search"]').count() === 0 && await p.locator('.sh-top-center .sh-cmd').count() === 1, 'no Search row in the sidebar: the search is the top bar\'s');
  ok(await p.locator('.sh-top-add button').count() === 1 && await p.locator('.sh-top-bell button').count() === 1, 'the plus and the bell are still there');
  const count = more.locator('.sh-nav-count');
  const said = flat(await count.locator('.v-sr-only').textContent()); const n = Number(await count.locator('[aria-hidden]').textContent());
  ok(n > 0 && said === `${n} waiting inside More, some of it late`, `More says what waits inside it, in words too (${said})`);
  const red = await p.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)).color; return { more: c('.sh-side [data-nav="more"] .sh-nav-count'), plain: c('.sh-side .sh-nav:not(.is-active) .sh-nav-count:not(.is-late)') }; });
  ok(await count.evaluate(e => e.classList.contains('is-late')) && red.more !== red.plain, `and what is late in it is red (${red.more})`);

  await more.click(); await p.waitForTimeout(350);
  ok(await isOpen() && S.path() === '/clients' && await rows() === CLOSED.replace('more,', `more,${MORE},`), `More opens in place, its screens under it in Rob's order (${await rows('#sh-side-more .sh-nav')})`);
  ok((await rows('#sh-side-more .sh-nav')).endsWith(',teamday'), 'Billy\'s day is the last one in it');
  ok(await more.locator('.sh-nav-count').count() === 0 && await p.locator('#sh-side-more .sh-nav-count').count() > 0, 'open, each screen says its own count and More says none twice');
  ok(await p.evaluate(() => document.activeElement?.dataset.nav) === 'more', 'the focus stays on More');
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('#sh-side-more .sh-nav');
  ok(await isOpen(), 'and it is still open after a reload');
  await more.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(350);
  ok(!await isOpen() && await rows() === CLOSED, 'Enter closes it');
  await S.go('/drafts', '.sh-side .sh-nav.is-active');
  ok(await isOpen() && await rows('.sh-side .sh-nav.is-active') === 'drafts', 'on a screen inside More it opens by itself, with that screen lit');
  await p.locator('.sh-side [data-nav="invoices"]').click(); await p.waitForTimeout(700);
  ok(!await isOpen() && await rows('.sh-side .sh-nav.is-active') === 'invoices', 'and closes again on the way out, as Rob left it');
  await p.keyboard.press('Control+k'); await p.waitForTimeout(250);
  ok(await p.evaluate(() => !!document.activeElement?.closest('.sh-cmd')), 'Ctrl K puts the cursor in the search');
  await p.keyboard.type('Lantern'); await p.waitForTimeout(500);
  ok(/Lantern Bookshop/.test(await p.locator('body').innerText()), 'and it finds a client');
  await p.keyboard.press('Escape');
  await p.locator('.sh-side-toggle').click(); await p.waitForTimeout(500);
  const rail = p.locator('.sh-side.is-collapsed [data-nav="more"]');
  ok(await rail.count() === 1 && /^More, \d+ waiting inside More/.test(await rail.getAttribute('aria-label')), `the narrow sidebar has More too, with its count in its name (${await rail.getAttribute('aria-label')})`);
  await rail.click(); await p.waitForTimeout(350);
  ok(await rows('.sh-side.is-collapsed #sh-side-more .sh-nav') === MORE, 'and opens the same screens');
  await S.close('the sidebar');
}

if (part('home')) {
  console.log('── Home, 1440 ──');
  const S = await open(1440); const p = S.page;
  await S.go('/', '[data-card="money"] .hb-line b');
  await p.waitForSelector('[data-card="drafts"] button, [data-card="drafts"] a', { timeout: 6000 }).catch(() => {});
  ok(flat(await p.locator('.sh-top h1').innerText()) === 'Morning, Rob' && await p.locator('.sh-top nav, .sh-top [class*="crumb"]').count() === 0, 'the greeting is the title, with no breadcrumb over it');
  const col = await p.evaluate(() => { const ids = (s) => [...document.querySelectorAll(`${s} [data-card]`)].map(e => e.dataset.card).join(); const b = (s) => document.querySelector(s).getBoundingClientRect(); const cards = [...document.querySelectorAll('.sh-content [data-card]')]; return { left: ids('.hm-main'), right: ids('.hm-side'), beside: b('.hm-main').right <= b('.hm-side').left && Math.abs(b('.hm-main').top - b('.hm-side').top) < 2, rest: cards.filter(e => !e.closest('.hm-cols')).map(e => e.dataset.card).join(), sideways: document.documentElement.scrollWidth > innerWidth }; });
  ok(col.left === 'next-today,next-coming,next-overdue,moving' && col.right === 'money,monthly,hi,drafts' && col.beside, `two columns side by side (${col.left} | ${col.right})`);
  ok(col.rest === 'recent,billy' && !col.sideways, `then Recent, then Billy, last (${col.rest})`);
  ok(await p.locator('.hm-all').count() === 0, 'the list of every screen is the sidebar\'s, not drawn twice');
  const names = (id) => p.locator(`[data-card="${id}"] .hb-name`).allInnerTexts();
  const block = async (id) => flat(await p.locator(`[data-card="${id}"]`).innerText());
  ok(await p.locator('[data-card="next-today"] .nh-row').count() === 2 && await p.locator('[data-card="next-overdue"] .nh-row').count() === 5, 'Today has its two rows and Overdue its five');
  const jobs = await p.locator('[data-card="moving"] .hb-row').evaluateAll(els => els.map(e => ({ logo: !!e.querySelector('img, [class*="logo"]'), text: e.innerText.replace(/\s+/g, ' ') })));
  ok(jobs.length === 4 && jobs.every(j => j.logo && /step \d of \d/.test(j.text)) && jobs.some(j => /The Greater Brandywine Valley Landscaping and Snow Removal Company/.test(j.text)), `Jobs moving: four rows, each its logo, the job and where it stands (${jobs[0]?.text.slice(0, 80)})`);
  ok(/In this month \$450 Owed to me \$1,900 Late \$600/.test(await block('money')), `Money: in this month, owed, late (${await block('money')})`);
  ok(/\$1,000 a month/.test(await block('monthly')) && (await names('monthly')).join() === 'Bright Harbor Dental,Northline Tree Care,Copper Kettle Cafe,Pine and Pearl Weddings' && /Bright Harbor Dental Set what they pay/.test(await block('monthly')), `Pay me every month: who and how much, the one with no amount on top (${(await names('monthly')).join()})`);
  ok((await names('hi')).join() === 'Quiet Pond Kennels,First Avenue Tailors,Lantern Bookshop', `Say hi to: the three quietest, the quietest first (${(await names('hi')).join()})`);
  ok(/3 emails and 1 text waiting for your tap/.test(await block('drafts')), 'Drafts says what waits for his tap');
  const cut = await p.locator('.hm-cols .hb-name').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2).map(e => e.textContent));
  ok(!cut.length, `no name is cut (${cut.join()})`);

  const before = S.sent.length; const saved = S.db.writes.length;
  await p.getByRole('button', { name: 'Draft a text to Quiet Pond Kennels' }).click(); await p.waitForSelector('.cl-draft textarea');
  const words = await p.locator('.cl-draft textarea').inputValue(); const link = await p.locator('.cl-draft a[href^="sms:"]').getAttribute('href');
  ok(/^Hey Dana, it's Rob\./.test(words) && /^sms:3025550100/.test(link) && decodeURIComponent(link).includes(words), `Draft a text writes it in his words, for Messages to open (${words.slice(0, 50)})`);
  await p.locator('.cl-draft textarea').fill('Hey Dana, how are the dogs?'); await p.waitForTimeout(150);
  ok(decodeURIComponent(await p.locator('.cl-draft a[href^="sms:"]').getAttribute('href')).endsWith('Hey Dana, how are the dogs?'), 'what he changes is what Messages opens with');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(S.sent.length === before && S.db.writes.length === saved, `and nothing was sent or saved (${S.sent.slice(before).join()})`);

  for (const [label, to] of [['In this month', '/invoices?chip=paid30'], ['Owed to me', '/invoices'], ['Late', '/invoices?chip=past-due']]) {
    await p.locator('[data-card="money"] .hb-line', { hasText: label }).click(); await p.waitForTimeout(500);
    ok(S.path().split('&')[0] === to || (to === '/invoices' && S.path().startsWith('/invoices')), `${label} opens ${to} (${S.path()})`);
    await p.goBack(); await p.waitForSelector('[data-card="money"] .hb-line b');
  }
  await p.locator('[data-card="moving"] .v-stretch').first().click(); await p.waitForTimeout(600);
  ok(/^\/(clients|projects)\/D/.test(S.path()), `a job's row opens it (${S.path()})`);
  await S.close('Home at 1440');

  console.log('── Home, 390 ──');
  const M = await open(390); const m = M.page;
  await M.go('/', '.hm-all .hm-row');
  await m.waitForSelector('[data-card="billy"]', { timeout: 6000 }).catch(() => {});
  const ph = await m.evaluate(() => { const rows = [...document.querySelectorAll('.hm-all .hm-row')].map(e => e.dataset.nav); const cards = [...document.querySelectorAll('.sh-content [data-card]')].map(e => e.dataset.card); const b = document.querySelector('[data-card="billy"]').getBoundingClientRect(); return { tail: rows.slice(-2).join(), near: rows.indexOf('teamday'), of: rows.length, last: cards[cards.length - 1], under: b.top >= document.querySelector('.hm-all').getBoundingClientRect().bottom, cols: document.querySelectorAll('.hm-cols').length, sideways: document.documentElement.scrollWidth > innerWidth }; });
  ok(ph.tail === 'teamday,settings' && ph.near === ph.of - 2, `on a phone Billy's day is the last row above Settings (${ph.tail})`);
  ok(ph.last === 'billy' && ph.under, 'and his card is the last thing on the page');
  ok(ph.cols === 0 && await m.locator('.nh--brief').count() === 1 && !ph.sideways, 'a phone keeps its short Home, one column');
  await M.close('Home at 390');
}

if (part('today')) {
  console.log('── Today, 1440 ──');
  const S = await open(1440); const p = S.page;
  await S.go('/tasks', '.tk-main');
  const now = () => p.evaluate(() => ({ title: document.querySelector('.tk-title')?.textContent, name: document.querySelector('.tk-name')?.textContent, lit: [...document.querySelectorAll('.tr-row.is-current')].map(e => e.dataset.task), first: document.querySelector('.nu-row[data-task]')?.dataset.task, focus: document.activeElement === document.body || !document.activeElement?.closest('.sh-content'), text: document.querySelector('.sh-content').innerText }));
  const a = await now();
  ok(a.title === 'Send the first design' && a.name === 'Riverbend Auto Detailing' && a.lit.join() === a.first, `the first task is open beside the list on arrival (${a.title}, ${a.name})`);
  ok(a.focus, 'and opening it moved no focus');
  ok(await p.locator('.tk img, .tk [class*="logo"]').count() > 0 && /Working on Website Build, step 4 of 5/.test(flat(a.text)) && /Money Owes \$600, late/.test(flat(a.text)) && /Last talked Call, [A-Z][a-z]{2} \d{1,2}/.test(flat(a.text)), `with the client's logo, job, money and last talked (${flat(await p.locator('.tk-facts').innerText())})`);
  const geo = await p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); return { list: Math.round(b('.db-list').width), pane: Math.round(b('.v-quick--pane').width), beside: b('.db-list').right <= b('.v-quick--pane').left + 1 }; });
  ok(geo.list >= 400 && geo.list <= 460 && geo.pane > geo.list && geo.beside, `the list keeps ${geo.list}px and the task has the rest, ${geo.pane}px`);
  const pickAny = async () => { ok(!/Pick a task/i.test(await p.locator('.sh-content').innerText()), 'nothing says Pick a task'); };
  await pickAny();
  const third = p.locator('.nu-row[data-task]').nth(2); const wants = flat(await third.locator('.tr-title').innerText());
  await third.locator('.v-stretch').click(); await p.waitForTimeout(200);
  const c = await now();
  ok(c.title === wants && c.lit.length === 1 && S.path() === '/tasks', `another row opens in the same place (${c.title})`);
  { /* Twice in a hurry: the second click lands where the next task's button now is, and finishes nothing. */
    const H = await open(1440); await H.go('/tasks', '.tk-main'); await H.page.locator('.nu-row[data-task] .v-stretch').first().click(); await H.page.waitForTimeout(150);
    const from = H.db.writes.length; const at = await H.page.locator('.tk-main').boundingBox(); const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
    await H.page.mouse.click(x, y); await H.page.waitForTimeout(260); const under = await H.page.evaluate(([a, b]) => !!document.elementFromPoint(a, b)?.closest('.tk-main'), [x, y]); await H.page.mouse.down({ clickCount: 2 }); await H.page.mouse.up({ clickCount: 2 }); await H.page.waitForTimeout(800); // a person's double click, a quarter of a second apart
    ok(under, "the next task's Done is under the pointer by then");
    ok(H.db.writes.length === from + 1 && H.db.writes[from].body.id === 'D5' && H.path() === '/tasks' && await H.page.locator('.tk-main').count() === 1 && await H.page.locator('.v-sheet, .v-modal').count() === 0, `a double click on Done finishes one task and presses nothing on the next (${H.db.writes.length - from} writes, still on ${H.path()})`);
    await H.close('a double click on Done');
  }
  await p.locator('.nu-row[data-task] .v-stretch').first().click(); await p.waitForTimeout(150);
  const n = S.db.writes.length; const rowsNow = await p.locator('.nu-row[data-task]').count();
  await p.locator('.tk-main').click(); await p.waitForTimeout(600);
  const d = await now(); const w = S.db.writes[n];
  ok(S.db.writes.length === n + 1 && w.method === 'PATCH' && w.body.id === 'D5' && !!w.body.set.nextAction?.doneAt, `Done writes it once (${JSON.stringify(w?.body).slice(0, 80)})`);
  ok(d.title && d.title !== a.title && d.lit.length === 1, `and the next one opens (${d.title})`);
  ok(await p.locator('.nu-row[data-task]').count() <= rowsNow && await p.locator('.v-toast', { hasText: 'Undo' }).count() === 1, 'with Undo offered');
  await pickAny();
  await p.locator('.tk-full').click(); await p.waitForTimeout(700);
  ok(/^\/(clients|deals|leads)\/D/.test(S.path()), `Open the full page opens the record (${S.path()})`);
  await p.goBack(); await p.waitForSelector('.tk-title');
  ok((await now()).title === d.title, 'and Back is on the same task');
  await S.close('Today at 1440');

  /* A call asks how it went before anything is written, and nothing due is one line over the whole page. */
  const call = { ...deskLeads()[8], _id: 'DC1', business: 'Harvest Lane Florist', stage: 'lead', clientStatus: '', callStatus: 'callback', callbackAt: new Date(Date.now() - 36e5).toISOString() };
  const C = await open(1440, { desk: { leads: [call], projects: [], posts: [] } });
  await C.go('/tasks', '.tk-main');
  await C.page.locator('.tk-main').click(); await C.page.waitForTimeout(500);
  ok(await C.page.getByRole('dialog', { name: 'Log the outcome' }).count() === 1 && !C.db.writes.length, 'a call asks how it went and writes nothing yet');
  await C.close('a call on Today');
  const E = await open(1440, { routes: { empty: ['leads', 'projects'] }, desk: { leads: [], projects: [], posts: [] } });
  await E.go('/tasks', '.sh-content .v-empty, .nu-clear');
  const none = await E.page.evaluate(() => { const m = document.querySelector('.sh-content').getBoundingClientRect(); const l = document.querySelector('.db-list')?.getBoundingClientRect(); return { pane: document.querySelectorAll('.v-quick--pane').length, share: l ? l.width / m.width : 1, text: document.querySelector('.sh-content').innerText }; });
  ok(none.pane === 0 && none.share > 0.95 && !/Pick a task/i.test(none.text), `with nothing due there is no empty half: one page (${flat(none.text).slice(0, 70)})`);
  await E.close('Today with nothing due');

  const M = await open(390);
  await M.go('/tasks', '.nu-row');
  ok(await M.page.locator('.tk').count() === 0, 'a phone has its list, as before');
  await M.page.locator('.nu-row[data-task] .v-stretch').first().click(); await M.page.waitForTimeout(700);
  ok(/^\/clients\/D5/.test(M.path()), `and a task opens its record there (${M.path()})`);
  await M.close('Today at 390');
}

if (part('calendar')) {
  console.log('── Calendar, 1440 ──');
  const S = await open(1440); const p = S.page;
  await S.go('/calendar', '.cal-gline');
  const g = await p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); const days = [...document.querySelectorAll('.cal-week-day')]; const cols = [...document.querySelectorAll('.cal-col')]; const page = document.querySelector('.cal-page'); const sc = document.querySelector('.cal-week-scroll'); const now = document.querySelector('.cal-now').getBoundingClientRect(); const hour = [...document.querySelectorAll('.cal-hour')].map(e => e.getBoundingClientRect().height); return { foot: Math.round(innerHeight - b('.cal-week').bottom), tall: Math.round(b('.cal-week').height), page: page.scrollHeight - page.clientHeight, off: Math.max(...days.map((d, i) => Math.abs(d.getBoundingClientRect().left - cols[i].getBoundingClientRect().left))), hours: Math.max(...hour), nowIn: now.top > sc.getBoundingClientRect().top && now.top < sc.getBoundingClientRect().bottom, today: [...document.querySelectorAll('.cal-week-day.is-today button')].map(e => e.getAttribute('aria-current')).join(), line: Math.round(b('.cal-gline').height) }; });
  ok(g.foot >= 0 && g.foot <= 32 && g.tall > 600 && g.page <= 0, `the week fills the page to its foot and the page itself does not scroll (${g.tall}px tall, ${g.foot}px left)`);
  ok(g.off < 1 && g.hours < 24, 'the day names sit over their columns and each hour is on one line');
  ok(g.today === 'date' && g.nowIn, 'today is marked, and the hours open on now');
  ok(g.line <= 48 && flat(await p.locator('.cal-gline').innerText()) === 'Nothing on the calendar. Google Calendar is not connected, so only meetings from here show. Connect it' && await p.locator('.cal-page .v-empty:not(.cal-gline)').count() === 0, `Google not connected and an empty week are one slim line (${g.line}px)`);
  await p.locator('.cal-week-scroll').evaluate(e => e.scrollTo({ top: 9999, behavior: 'instant' }));
  ok(await p.evaluate(() => Math.abs(document.querySelector('.cal-week-head').getBoundingClientRect().top - document.querySelector('.cal-week-scroll').getBoundingClientRect().top) < 2), 'the day names stay while the hours scroll');
  await S.close('the Calendar at 1440');
  const M = await open(390);
  await M.go('/calendar', '.cal-gline');
  ok(await M.page.locator('.cal-gline').getByRole('button', { name: 'Connect it' }).count() === 1 && await M.page.locator('.cal-strip').count() === 1 && await M.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'on a phone the same line sits over the agenda');
  await M.close('the Calendar at 390');
}
await browser.close();
console.log(`desk-daily-test: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
