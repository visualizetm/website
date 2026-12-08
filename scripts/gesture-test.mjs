/* Gesture test (CRM mobile revamp, milestone 6): the touch gestures of the phone app, driven with real touch events (CDP) at 390.
 *
 *   edge Back      a drag from the left edge moves the screen with the finger, the screen it returns to shows beneath it, a release
 *                  past 40 percent completes it through history, a short one springs back; it does not start on a sideways scroller
 *   sheet          a bottom sheet follows the finger, the screen behind scales back (never under 0.96) and returns, a release past a
 *                  third (or a flick) dismisses, a short one springs back; the body drags it too when scrolled to the top
 *   row swipe      a lead row follows the finger, arms past the threshold, commits on release (a callback write), reverts below it
 *   long press     a lead, client and project row opens its sheet and the tap that follows does not open the record
 *   scrollers      none of these fire on a sideways scrolling area
 *
 *   npx vite build && npx vite preview --port 4330 &
 *   node scripts/gesture-test.mjs            AUDIT_BASE=http://127.0.0.1:4331 node scripts/gesture-test.mjs
 */
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';
import { phoneSection } from './audit-screens.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const W = 390; const H = 844;

/* The email sheet holds a sandboxed srcdoc iframe (no allow-scripts, no same origin); Chromium puts such a frame in its own process, and a
 * synthetic touch sequence (CDP) that crosses it never gets its touch end acknowledged. The flag keeps the frame in the page's process for
 * the test; the sandbox itself is unchanged (the a11y and feel audits read the attribute). */
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--disable-features=IsolateSandboxedIframes'] });
const results = []; let failures = 0;
const VERBOSE = process.env.AUDIT_VERBOSE === '1';
const step = async (name, fn) => {
  if (process.env.GESTURE_ONLY && !name.includes(process.env.GESTURE_ONLY)) return; /* one step while tuning */
  const page = await ctx.newPage();
  if (VERBOSE) console.log(`.. ${name}`);
  try { const note = await fn(page); results.push({ name, ok: true, note: note || '' }); if (VERBOSE) console.log(`ok ${name}`); }
  catch (e) { if (process.env.GESTURE_SHOT) await page.screenshot({ path: process.env.GESTURE_SHOT }).catch(() => {}); failures++; results.push({ name, ok: false, note: String(e.message || e).split('\n')[0].slice(0, 200) }); if (VERBOSE) console.log(`FAIL ${name}: ${String(e.message || e).split('\n')[0].slice(0, 200)}`); }
  await page.close();
};
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
const need = (cond, msg) => { if (!cond) throw new Error(msg); };

async function open(page, path, extra = {}) {
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.removeItem('vz_call_session'); localStorage.setItem('vz_leads_view', JSON.stringify('list')); } catch {} });
  await mockRoutes(page, extra);
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const cdp = await ctx.newCDPSession(page);
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  return { t, wait: (ms) => page.waitForTimeout(ms) };
}
const drag = async (g, x0, y0, x1, y1, steps = 10, pause = 16) => { await g.t('touchStart', x0, y0); for (let i = 1; i <= steps; i++) { await g.t('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await g.wait(pause); } };
const openRecord = async (page) => { await page.locator('.sh-content [data-row-id] .v-stretch').nth(2).evaluate(el => el.click()); await page.waitForTimeout(900); };
const state = (page) => page.evaluate(() => ({ chrome: document.querySelector('.sh-root')?.dataset.chrome, edge: document.querySelector('.sh-col')?.dataset.edgeBack || '', tx: document.querySelector('.sh-col > .sh-content')?.style.transform || '', peek: !!document.querySelector('.sh-peek'), peekRows: !!document.querySelector('.sh-peek [data-row-id]'), path: location.pathname }));
/* Long press is the phone's right click (Less Clutter, rule 8): the page blurs, the row lifts, its actions show under it. */
const hold = (page) => page.evaluate(() => {
  const back = document.querySelector('.v-hold-back'); const lift = document.querySelector('.v-hold-lift'); const menu = document.querySelector('.v-hold-menu');
  if (!back || !lift || !menu) return null;
  const cs = getComputedStyle(back); const lr = lift.getBoundingClientRect(); const mr = menu.getBoundingClientRect();
  const items = [...document.querySelectorAll('.v-hold-item')];
  return { blur: cs.backdropFilter || cs.webkitBackdropFilter || '', lifted: lift.children.length, liftText: lift.innerText.trim().slice(0, 40), scale: getComputedStyle(lift).transform, items: items.map(e => e.innerText.trim()), danger: items.filter(e => e.classList.contains('is-danger')).map(e => e.innerText.trim()), rowH: Math.min(...items.map(e => e.getBoundingClientRect().height)), gap: Math.round(mr.top - lr.bottom), above: mr.bottom <= lr.top + 1, inView: mr.top >= 0 && mr.bottom <= window.innerHeight && lr.top >= 0 };
});

/* Billy's Call Room: the same edge Back on its focused screens (the lead card back to Calls), and none on a root. */
await step("the Call Room's edge Back follows the finger and returns to Calls", async (page) => {
  const g = await open(page, '/admin/room/lead/C1');
  need((await state(page)).chrome === 'focused', 'the lead card is not a focused screen');
  await drag(g, 6, 400, 200, 402);
  const mid = await state(page);
  need(mid.edge === 'dragging', `state ${mid.edge}`); need(/translate3d\(1[5-9]\d|2\d\d/.test(mid.tx), `the screen did not follow (${mid.tx})`);
  await g.t('touchMove', 260, 402); await g.t('touchEnd'); await g.wait(900);
  const done = await state(page); need(done.chrome === 'tabs', `chrome ${done.chrome} after the release`); need(!done.tx, 'the swipe left debris behind');
  need(/\/admin\/room\/?$/.test(new URL(page.url()).pathname), `landed on ${new URL(page.url()).pathname}`);
  return `followed to ${mid.tx}, completed to Calls`;
});
await step("the Call Room's roots have no edge Back", async (page) => {
  const g = await open(page, '/admin/room');
  await drag(g, 6, 400, 200, 402);
  const mid = await state(page);
  await g.t('touchEnd'); await g.wait(300);
  need(!mid.edge && !mid.tx, `a root moved (${mid.edge} ${mid.tx})`); need((await state(page)).chrome === 'tabs', 'the root left tabs mode');
  return 'a root does not move';
});

await step('edge Back follows the finger and the previous screen shows beneath', async (page) => {
  const g = await open(page, '/admin/leads'); await openRecord(page);
  need((await state(page)).chrome === 'focused', 'the record is not a focused screen');
  await drag(g, 6, 400, 200, 402);
  const mid = await state(page);
  need(mid.edge === 'dragging', `state ${mid.edge}`); need(/translate3d\(1[5-9]\d|2\d\d/.test(mid.tx), `the screen did not follow (${mid.tx})`); need(mid.peek, 'no screen beneath'); need(mid.peekRows, 'the screen beneath is the plain ground, not the list');
  await g.t('touchMove', 260, 402); await g.t('touchEnd'); await g.wait(900);
  const done = await state(page); need(done.chrome === 'tabs', `chrome ${done.chrome} after the release`); need(!done.peek && !done.tx, 'the swipe left debris behind');
  return `followed to ${mid.tx}, completed to the list`;
});
await step('edge Back springs back below the threshold', async (page) => {
  const g = await open(page, '/admin/leads'); await openRecord(page);
  await drag(g, 6, 400, 90, 401, 6); await g.t('touchEnd'); await g.wait(800);
  const s = await state(page); need(s.chrome === 'focused' && !s.peek && !s.tx, `not back where it was: ${JSON.stringify(s)}`);
  return 'a short drag returned the record';
});
await step('edge Back completes on a flick', async (page) => {
  const g = await open(page, '/admin/leads'); await openRecord(page);
  await drag(g, 6, 400, 110, 401, 3, 8); await g.t('touchEnd'); await g.wait(900);
  need((await state(page)).chrome === 'tabs', 'a quick short flick did not go back');
  return 'a flick under 40 percent went back';
});
await step('edge Back does not start on a sideways scroller', async (page) => {
  const g = await open(page, '/admin/leads'); await openRecord(page);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'gt-scroll'; d.style.cssText = 'position:fixed;left:0;top:300px;width:300px;height:120px;overflow-x:auto;z-index:99;background:#222'; d.innerHTML = '<div style="width:900px;height:100px">sideways</div>'; document.querySelector('.sh-content').appendChild(d); });
  await drag(g, 6, 350, 220, 352);
  const mid = await state(page); need(mid.edge === '' && !mid.peek && !mid.tx, `the swipe started on a scroller: ${JSON.stringify(mid)}`);
  await g.t('touchEnd'); await g.wait(300);
  return 'a scroller keeps its own swipe (the screen did not move)';
});
/* Swipe up to search (Less Clutter, guide 9.5): it starts on the tab pill, lifts the pill with the finger, opens Search past the threshold,
   springs back below it, lets go on a sideways move, and a swipe up on the list itself is only the list's scroll. */
await step('swipe up on the tab pill follows the finger and opens Search; a short one springs back; the list still scrolls', async (page) => {
  const g = await open(page, '/admin');
  await page.waitForSelector('.hm-all', { timeout: 8000 });
  const pill = await page.locator('.sh-tabs-glass').boundingBox();
  const x = pill.x + pill.width / 2; const y = pill.y + pill.height / 2;
  const row = () => page.evaluate(() => { const r = document.querySelector('.sh-tabs-row'); return { st: r.dataset.swipeUp || '', tr: r.style.transform || '' }; });
  /* a short drag: follows, then springs back and opens nothing */
  await g.t('touchStart', x, y); for (let d = 6; d <= 24; d += 6) { await g.t('touchMove', x, y - d); await g.wait(16); }
  const mid = await row();
  need(mid.st === 'dragging' && /translate3d\(0(px)?, -\d+(\.\d+)?px, 0(px)?\)/.test(mid.tr), `the pill did not follow the finger: ${JSON.stringify(mid)}`);
  await g.t('touchEnd'); await g.wait(400);
  const rest = await row();
  need(!rest.st && !rest.tr && await page.locator('.sh-cmd-sheet').count() === 0, `a short swipe did not spring back: ${JSON.stringify(rest)}`);
  /* a sideways move on the pill is not this gesture */
  await g.t('touchStart', x - 40, y); for (let d = 10; d <= 60; d += 10) { await g.t('touchMove', x - 40 + d, y - 2); await g.wait(16); }
  const side = await row(); await g.t('touchEnd'); await g.wait(300);
  need(!side.st && await page.locator('.sh-cmd-sheet').count() === 0, 'a sideways move started the swipe up');
  /* a swipe up on the list scrolls the list and opens nothing */
  const top0 = await page.evaluate(() => document.querySelector('.hm-page')?.scrollTop ?? document.querySelector('.sh-content .lay-scroll')?.scrollTop ?? 0);
  await drag(g, 195, 520, 195, 220, 12); await g.t('touchEnd'); await g.wait(500);
  need(await page.locator('.sh-cmd-sheet').count() === 0, 'a swipe up on the list opened Search');
  /* past the threshold: Search opens, the field has the focus, and the chrome is focused */
  const pill2 = await page.locator('.sh-tabs-glass').boundingBox();
  const y2 = pill2.y + pill2.height / 2;
  await g.t('touchStart', x, y2); for (let d = 10; d <= 70; d += 10) { await g.t('touchMove', x, y2 - d); await g.wait(16); }
  await g.t('touchEnd'); await g.wait(700);
  need(await page.locator('.sh-cmd-sheet').count() === 1, 'a swipe up past the threshold did not open Search');
  need(await page.evaluate(() => !!document.activeElement?.closest('.sh-cmd-top')), 'the search field does not have the focus');
  need(await page.locator('.sh-cmd-cancel').count() === 1, 'the sheet has no Cancel');
  need((await state(page)).chrome === 'focused', 'the tab bar did not step aside for Search');
  await page.locator('.sh-cmd-cancel').click(); await g.wait(500);
  need(await page.locator('.sh-cmd-sheet').count() === 0 && (await state(page)).chrome === 'tabs', 'Cancel did not close Search');
  return `followed to ${mid.tr}, sprang back, opened past the threshold (list scrolled from ${top0})`;
});

await step('a sheet follows the finger, the screen recedes (0.96 at most), a short drag springs back', async (page) => {
  /* The sheet under test is the Today tab's Filter sheet (a lead's long press is the hold menu now, not a sheet). */
  const g = await open(page, '/admin/tasks');
  await page.locator('.sh-top [data-action="filter"]').click(); await g.wait(500);
  await page.waitForSelector('[role="dialog"] .v-sheet-handle', { timeout: 3000 });
  const rest = await page.evaluate(() => { const r = document.querySelector('.lay-root'); return { rec: r.getAttribute('data-v-recede'), v: Number(r.style.getPropertyValue('--v-recede')), scale: getComputedStyle(document.querySelector('.sh-col')).transform }; });
  need(rest.rec === 'on' && rest.v === 1, `the screen did not recede: ${JSON.stringify(rest)}`);
  const m = /matrix\(([\d.]+)/.exec(rest.scale); need(m && Number(m[1]) >= 0.96 && Number(m[1]) < 1, `scale ${rest.scale}`);
  const sb = await page.locator('.v-sheet-handle').boundingBox();
  await g.t('touchStart', sb.x + sb.width / 2, sb.y + 8); for (let y = 0; y <= 60; y += 15) { await g.t('touchMove', sb.x + sb.width / 2, sb.y + 8 + y); await g.wait(16); }
  const mid = await page.evaluate(() => ({ tr: document.querySelector('.v-sheet').style.transform, v: Number(document.querySelector('.lay-root').style.getPropertyValue('--v-recede')) }));
  need(/translateY\(\d+px\)/.test(mid.tr) && mid.v < 1 && mid.v > 0.7, `the sheet did not follow: ${JSON.stringify(mid)}`);
  await g.t('touchEnd'); await g.wait(500);
  need(await page.locator('[role="dialog"]').count() === 1, 'a short drag dismissed the sheet');
  return `receded to ${m[1]}, followed to ${mid.tr}, sprang back`;
});
await step('a sheet dismisses past a third of its height and the screen returns', async (page) => {
  const g = await open(page, '/admin/tasks');
  await page.locator('.sh-top [data-action="filter"]').click(); await g.wait(500);
  await page.waitForSelector('[role="dialog"] .v-sheet-handle', { timeout: 3000 });
  const sb = await page.locator('.v-sheet-handle').boundingBox(); const h = (await page.locator('.v-sheet').boundingBox()).height;
  await g.t('touchStart', sb.x + sb.width / 2, sb.y + 8); for (let y = 0; y <= h / 3 + 60; y += 25) { await g.t('touchMove', sb.x + sb.width / 2, sb.y + 8 + y); await g.wait(16); }
  await g.t('touchEnd'); await g.wait(700);
  need(await page.locator('[role="dialog"]').count() === 0, 'the sheet is still open');
  const back = await page.evaluate(() => ({ rec: document.querySelector('.lay-root').getAttribute('data-v-recede'), t: getComputedStyle(document.querySelector('.sh-col')).transform }));
  need(!back.rec && (back.t === 'none' || /matrix\(1,/.test(back.t)), `the screen did not return: ${JSON.stringify(back)}`);
  return 'dismissed, screen back at full size';
});
await step('a lead row follows the finger, arms and commits a callback, reverts below the threshold', async (page) => {
  const writes = []; page.on('request', r => { if (r.method() === 'PATCH' && /call-leads/.test(r.url())) writes.push(r.postData()); });
  const g = await open(page, '/admin/leads'); await g.wait(1500); writes.length = 0;
  const row = page.locator('.ld-stack .v-swipe').first(); const box = await row.boundingBox();
  await drag(g, box.x + 250, box.y + 25, box.x + 220, box.y + 26, 3); await g.wait(60);
  const small = await row.evaluate(el => ({ s: el.dataset.swipe, tx: el.querySelector('.v-swipe-fg').style.transform }));
  need(small.s === 'dragging' && /translate3d\(-/.test(small.tx), `a short drag: ${JSON.stringify(small)}`);
  await g.t('touchEnd'); await g.wait(500); need(writes.length === 0, 'a short swipe wrote');
  await drag(g, box.x + 280, box.y + 25, box.x + 120, box.y + 26, 8);
  const armed = await row.evaluate(el => ({ s: el.dataset.swipe, hint: el.querySelector('.v-swipe-hint')?.textContent.trim() }));
  need(armed.s === 'armed' && /Callback/.test(armed.hint), `not armed: ${JSON.stringify(armed)}`);
  await g.t('touchEnd'); await g.wait(700);
  need(writes.length === 1 && /callback/.test(writes[0]), `no callback write: ${JSON.stringify(writes)}`);
  need(/^\/admin\/(leads|calls)$/.test((await state(page)).path) && (await page.evaluate(() => !history.state?.usr?.open)), 'the swipe also opened the record'); // Leads lives in the Calls hub (one back stack, milestone 2)
  return 'followed, armed, wrote one callback, nothing else opened';
});
await step('a task row follows the finger, a swipe right completes it with one checklists write, a swipe left opens its sheet', async (page) => {
  const writes = []; page.on('request', r => { if (r.method() === 'PATCH' && /call-leads/.test(r.url())) writes.push(r.postData()); });
  const g = await open(page, '/admin/clients/L11/tasks'); await g.wait(600);
  /* The Content month list: its first open task can be swiped right (a done task offers no Done). */
  await page.locator('.tk-body .v-lrow').filter({ hasText: 'Content month' }).locator('.v-stretch').first().evaluate(el => el.click()); await g.wait(900);
  const row = page.locator('.tk-rows .v-swipe').first(); const box = await row.boundingBox();
  need(!!box, 'no task row on the checklist step');
  writes.length = 0;
  await drag(g, box.x + 120, box.y + 22, box.x + 150, box.y + 23, 3); await g.wait(60);
  const small = await row.evaluate(el => ({ s: el.dataset.swipe, tx: el.querySelector('.v-swipe-fg').style.transform }));
  need(small.s === 'dragging' && /translate3d\(/.test(small.tx), `a short drag: ${JSON.stringify(small)}`);
  await g.t('touchEnd'); await g.wait(500); need(writes.length === 0, 'a short swipe wrote');
  await drag(g, box.x + 60, box.y + 22, box.x + 220, box.y + 23, 8);
  const armed = await row.evaluate(el => ({ s: el.dataset.swipe, hint: el.querySelector('.v-swipe-hint')?.textContent.trim() }));
  need(armed.s === 'armed' && /Done/.test(armed.hint), `not armed: ${JSON.stringify(armed)}`);
  await g.t('touchEnd'); await g.wait(800);
  need(writes.length === 1 && /checklists/.test(writes[0]) && /"done":true/.test(writes[0]), `no checklists write: ${JSON.stringify(writes)}`);
  need(await page.locator('.tk-rows .tk-row.is-done').count() >= 1, 'the row did not read as done');
  const other = page.locator('.tk-rows .v-swipe').nth(1); const b2 = await other.boundingBox();
  if (b2) {
    await drag(g, b2.x + 280, b2.y + 22, b2.x + 120, b2.y + 23, 8); await g.t('touchEnd'); await g.wait(700);
    const t = await page.locator('[role="dialog"]').innerText().catch(() => '');
    need(/Pin as Next up|Auto/.test(t) && /Reschedule/.test(t) && /Delete task/.test(t), `the task sheet lacks its actions: ${t.slice(0, 80)}`);
  }
  return `followed, armed, one checklists write, ${b2 ? 'the sheet from a swipe left' : 'one row only'}`;
});
/* Invoices (Less Clutter): no button on a row. Swipe right is Mark paid (the webhook's own write: the line on the project, the entry on the client), swipe
   left drafts a reminder (email/send, never a send), a short swipe does neither, and a long press lifts the row with both. The row's menu is the visible equivalent. */
await step('an invoice row: swipe right marks it paid, swipe left drafts a reminder and sends nothing, a long press lifts it with both', async (page) => {
  const writes = []; const posts = [];
  page.on('request', r => { if (r.method() === 'PATCH') writes.push(`${r.url()} ${r.postData() || ''}`); if (r.method() === 'POST' && /\/api\/admin\/email\//.test(r.url())) posts.push(`${r.url()} ${r.postData() || ''}`); });
  const g = await open(page, '/admin/invoices?chip=past-due'); await g.wait(700);
  const rowSel = '.iv-rows .v-swipe:has(.iv-row[data-src="project"])';
  need(await page.locator(rowSel).count() >= 1, 'no project invoice among the past due rows');
  need(await page.locator('.iv-row .v-btn').count() === 0, 'an invoice row carries a button on a phone');
  need(await page.locator('.iv-row .iv-menu button[aria-haspopup]').count() >= 1, 'the rows have no menu, so the swipes have no visible equivalent');
  const row = page.locator(rowSel).first(); let box = await row.boundingBox();
  /* a short swipe: follows, springs back, writes nothing */
  writes.length = 0; posts.length = 0;
  await drag(g, box.x + 120, box.y + 24, box.x + 150, box.y + 25, 3); await g.wait(60);
  const small = await row.evaluate(el => ({ s: el.dataset.swipe, tx: el.querySelector('.v-swipe-fg').style.transform }));
  need(small.s === 'dragging' && /translate3d\(/.test(small.tx), `a short drag did not follow: ${JSON.stringify(small)}`);
  await g.t('touchEnd'); await g.wait(500); need(writes.length === 0 && posts.length === 0, 'a short swipe wrote');
  /* a long press: the hold menu with both actions */
  await g.t('touchStart', box.x + 60, box.y + 24); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 });
  const h = await hold(page);
  need(h && /blur\(/.test(h.blur) && h.lifted === 1 && h.items.join() === 'Mark paid,Draft a reminder,Open', `the hold menu: ${JSON.stringify(h)}`);
  await page.touchscreen.tap(6, 6); await g.wait(500); need(writes.length === 0 && posts.length === 0, 'the long press wrote');
  /* swipe left: a reminder is drafted (email/send with no send flag and no stamp), and the send sheet opens on it */
  await drag(g, box.x + 280, box.y + 24, box.x + 120, box.y + 25, 8);
  const armedL = await row.evaluate(el => ({ s: el.dataset.swipe, hint: [...el.querySelectorAll('.v-swipe-hint')].map(e => e.textContent.trim()).join('|') }));
  need(armedL.s === 'armed' && /Remind/.test(armedL.hint), `the left swipe did not arm: ${JSON.stringify(armedL)}`);
  await g.t('touchEnd'); await g.wait(900);
  need(posts.length === 1 && /\/email\/send /.test(posts[0]) && /invoice_past_due/.test(posts[0]) && !/"send":true/.test(posts[0]) && !/approvedAt/.test(posts[0]), `swipe left did not just draft a reminder: ${JSON.stringify(posts).slice(0, 200)}`);
  need(writes.length === 0, 'drafting a reminder patched a record');
  if (await page.locator('.v-sheet').count()) { await page.keyboard.press('Escape'); await g.wait(500); }
  /* swipe right: Mark paid, the line on the project and the ledger entry on the client */
  box = await row.boundingBox();
  await drag(g, box.x + 60, box.y + 24, box.x + 220, box.y + 25, 8);
  const armed = await row.evaluate(el => ({ s: el.dataset.swipe, hint: [...el.querySelectorAll('.v-swipe-hint')].map(e => e.textContent.trim()).join('|') }));
  need(armed.s === 'armed' && /Mark paid/.test(armed.hint), `the right swipe did not arm: ${JSON.stringify(armed)}`);
  await g.t('touchEnd'); await g.wait(900);
  const proj = writes.find(x => /\/api\/admin\/projects/.test(x)); const lead = writes.find(x => /\/api\/admin\/(call-leads|calls|leads)/.test(x));
  need(proj && /"status":"paid"/.test(proj) && /ledgerId/.test(proj), `no paid line on the project: ${JSON.stringify(writes).slice(0, 240)}`);
  need(lead && /purchases/.test(lead), `no ledger entry on the client: ${JSON.stringify(writes).slice(0, 240)}`);
  need(posts.length === 1, 'marking paid posted an email');
  need(await page.getByText(/marked paid/).first().isVisible().catch(() => false), 'no Undo toast after Mark paid');
  return 'a short swipe springs back, the hold menu has both, left drafts (nothing sent), right marks paid with the two writes';
});
await step('long press lifts the lead row over a blurred page with its actions (Decline red and last), and the tap that follows does not open the record', async (page) => {
  const g = await open(page, '/admin/leads');
  const box = await page.locator('.ld-stack .lc').first().boundingBox();
  await g.t('touchStart', box.x + 60, box.y + 20); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 });
  const h = await hold(page);
  need(h && /blur\(/.test(h.blur), `the page behind is not blurred: ${JSON.stringify(h)}`);
  need(h.lifted === 1 && h.liftText.length > 0, 'the row was not lifted out of the page');
  need(/^(Call,Text,)?((Add to a list|Move to another list),)?Set a callback(,Decline)?$/.test(h.items.join()), `the actions are "${h.items.join()}"`);
  need(h.items.includes('Call') && h.items.includes('Text') && h.items[h.items.length - 1] === 'Decline' && h.danger.join() === 'Decline', `Call, Text and a red Decline last: ${h.items.join()} (red: ${h.danger.join()})`);
  need(h.rowH >= 44 && h.inView && (h.above || (h.gap >= 0 && h.gap <= 24)), `the menu does not sit by the row: ${JSON.stringify(h)}`);
  need(await page.evaluate(() => !history.state?.usr?.open), 'the long press opened the record');
  need(await page.locator('.v-sheet').count() === 0, 'a sheet opened as well');
  /* a tap outside closes it and still opens nothing */
  await page.touchscreen.tap(6, 6); await g.wait(500);
  need(await page.locator('.v-hold').count() === 0 && await page.evaluate(() => !history.state?.usr?.open), 'a tap outside did not just close the menu');
  /* the visible equivalent: the row's own menu button */
  need(await page.locator('.ld-stack .lc button[aria-haspopup]').count() > 0, 'the rows have no menu button, so the long press has no visible equivalent');
  return `blurred, lifted, ${h.items.join(', ')}`;
});
await step('long press opens the hold menu on a client row and a project row', async (page) => {
  const g = await open(page, '/admin/clients');
  let box = await page.locator('.cl-grid .v-swipe').first().boundingBox(); // the phone's logo grid (Less Clutter)
  await g.t('touchStart', box.x + 60, box.y + 20); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 }); need(/Open/.test(await page.locator('[role="dialog"]').innerText()), 'the client menu has no Open');
  const hc = await hold(page); need(hc && /blur\(/.test(hc.blur) && hc.lifted === 1, `the client row was not lifted over a blurred page: ${JSON.stringify(hc)}`);
  await page.keyboard.press('Escape'); await g.wait(500);
  await page.goto(BASE + '/admin/projects', { waitUntil: 'networkidle' }); await g.wait(900);
  box = await page.locator('.pj-stack .v-swipe').first().boundingBox();
  await g.t('touchStart', box.x + 60, box.y + 20); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 }); need(/Open the client/.test(await page.locator('[role="dialog"]').innerText()), 'the project menu has no Open');
  return 'client and project hold menus';
});
/* Planner v2: a board card on a phone. A long press opens its moves (the same items as the card's menu, the visible equivalent), and the
   tap that follows does not open the editor; a drag never moves a card on a phone. */
await step('long press on a planner board card opens its moves, and the tap after does not open the editor', async (page) => {
  const g = await open(page, '/admin/clients/L11/planner');
  await page.locator('.pb-card').first().waitFor({ timeout: 5000 });
  await page.locator('.pb-stack .v-swipe').first().scrollIntoViewIfNeeded(); await g.wait(400);
  const box = await page.locator('.pb-stack .v-swipe').first().boundingBox();
  need(box, 'no board card on the phone');
  await g.t('touchStart', box.x + 60, box.y + 20); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 });
  const t = await page.locator('[role="dialog"]').innerText();
  need(/Edit/.test(t) && /for approval|Back to Making|Mark approved/.test(t), `the menu lacks the moves: ${t.slice(0, 90)}`);
  need(!/\/planner\/[^/?]+/.test(new URL(page.url()).pathname.replace('/admin', '')), `the long press opened the editor (${page.url()})`);
  need(await page.locator('.pb-card button[aria-haspopup]').count() > 0, 'the cards have no menu, so the long press has no visible equivalent');
  return 'the moves in the hold menu, the editor stayed shut, the menu is on every card';
});
await step('a row swipe does not fire on a sideways scroller', async (page) => {
  const writes = []; page.on('request', r => { if (r.method() === 'PATCH') writes.push(r.url()); });
  /* The chip rails are gone (Less Clutter); the one sideways row left on a phone is Home's Recent row. */
  const g = await open(page, '/admin'); await g.wait(1500); writes.length = 0;
  const rail = page.locator('.hm-recent-row').first();
  await rail.scrollIntoViewIfNeeded(); await g.wait(300);
  const b = await rail.boundingBox(); need(b, 'no Recent row');
  const before = await rail.evaluate(el => el.scrollLeft);
  await drag(g, b.x + 300, b.y + b.height / 2, b.x + 60, b.y + b.height / 2, 8); await g.t('touchEnd'); await g.wait(400);
  need(writes.length === 0, 'the rail drag wrote something');
  need(await page.locator('.v-swipe[data-swipe="armed"]').count() === 0, 'a row armed');
  return `rail scrolled ${before} to ${await rail.evaluate(el => el.scrollLeft)}`;
});

/* ── Client docs (docs job) ───────────────────────────────────────────── */
await step('a doc row: a swipe right pins, a swipe left deletes with Undo, a long press lifts it with its actions', async (page) => {
  const writes = []; page.on('request', r => { if (['PATCH', 'DELETE'].includes(r.method()) && /admin\/docs/.test(r.url())) writes.push(`${r.method()} ${r.postData()}`); });
  const g = await open(page, '/admin/clients/L11/docs'); await g.wait(800);
  const rowBox = async (id) => { const loc = page.locator(`.rc-docs-row[data-doc-id="${id}"]`); await loc.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await g.wait(400); return loc.boundingBox(); };
  let box = await rowBox('DOC2');
  await drag(g, 40, box.y + box.height / 2, 90, box.y + box.height / 2 + 1, 4); await g.wait(60);
  const small = await page.locator('.v-swipe').filter({ has: page.locator('[data-doc-id="DOC2"]') }).evaluate(el => el.dataset.swipe);
  need(small === 'dragging', `a short drag: ${small}`);
  await g.t('touchEnd'); await g.wait(500); need(writes.length === 0, 'a short swipe wrote');
  await drag(g, 40, box.y + box.height / 2, 260, box.y + box.height / 2 + 1, 8); await g.t('touchEnd'); await g.wait(700);
  need(writes.some(w => /DOC2/.test(w) && /"pinned":true/.test(w)), `no pin write: ${JSON.stringify(writes)}`);
  box = await rowBox('DOC4'); writes.length = 0;
  await drag(g, 330, box.y + box.height / 2, 120, box.y + box.height / 2 + 1, 8); await g.t('touchEnd'); await g.wait(700);
  need(writes.some(w => /^DELETE/.test(w) && /DOC4/.test(w)), `no delete write: ${JSON.stringify(writes)}`);
  need(await page.locator('.v-toast-action', { hasText: 'Undo' }).count() === 1, 'no Undo');
  /* The last rows can sit under the toasts: dismiss them before the long press. */
  for (const x of await page.locator('.v-toast-x').all()) await x.click().catch(() => {});
  await g.wait(500);
  box = await rowBox('DOC3');
  await g.t('touchStart', box.x + 60, box.y + 20); await g.wait(700); await g.t('touchEnd'); await g.wait(500);
  await page.waitForSelector('.v-hold[role="dialog"]', { timeout: 3000 }); need(/Pin to card/.test(await page.locator('[role="dialog"]').innerText()), 'the hold menu has no Pin');
  const hd = await hold(page); need(hd && /blur\(/.test(hd.blur) && hd.lifted === 1 && hd.danger.join() === 'Move to Recently Deleted', `the doc row was not lifted with its actions: ${JSON.stringify(hd)}`);
  need(!(await state(page)).path.includes('/docs/DOC3'), 'the long press also opened the doc');
  return 'pinned, deleted with Undo, the hold menu opened and nothing else did';
});
await step('a block: the grip drags it without scrolling the page, a swipe left deletes one that is not being typed in', async (page) => {
  const g = await open(page, '/admin/docs/DOC1'); await g.wait(800);
  await page.getByRole('radio', { name: 'Edit', exact: true }).click(); /* a doc from a list opens in Read on a phone (prompt 3 of 3) */
  await page.waitForSelector('.dc-blocks');
  const order = () => page.$$eval('.dc-row', rs => rs.map(r => r.dataset.blockId));
  const top0 = await page.evaluate(() => document.querySelector('.lay-scroll').scrollTop);
  const gb = await page.locator('.dc-row[data-block-id="b3"] .dc-grip').boundingBox();
  const tb = await page.locator('.dc-row[data-block-id="b7"]').boundingBox();
  await g.t('touchStart', gb.x + gb.width / 2, gb.y + gb.height / 2);
  for (let i = 1; i <= 12; i++) { await g.t('touchMove', gb.x + gb.width / 2, gb.y + gb.height / 2 + ((tb.y + tb.height - gb.y) * i) / 12); await g.wait(16); }
  need(await page.locator('.dc-slot[data-dropbefore]').count() === 1, 'no drop line while dragging');
  await g.t('touchEnd'); await g.wait(500);
  const o = await order();
  need(o.indexOf('b3') > o.indexOf('b6'), `the block did not move: ${o.join()}`);
  need(await page.evaluate(() => document.querySelector('.lay-scroll').scrollTop) === top0, 'the page scrolled while the grip was dragged');
  const q = await page.locator('.dc-row[data-block-id="b10"]'); await q.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await g.wait(400);
  const qb = await q.boundingBox(); const n0 = (await order()).length;
  await drag(g, 330, qb.y + qb.height / 2, 120, qb.y + qb.height / 2 + 1, 8); await g.t('touchEnd'); await g.wait(600);
  need((await order()).length === n0 - 1 && await page.locator('.v-toast-action', { hasText: 'Undo' }).count() === 1, 'the swipe did not delete the block');
  await page.locator('.v-toast-action', { hasText: 'Undo' }).click(); await g.wait(400);
  need((await order()).length === n0, 'Undo did not put it back');
  const c = page.locator('.dc-row[data-block-id="b9"] .dc-rt'); await c.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await g.wait(300); await c.click(); await g.wait(300);
  const cb = await c.boundingBox();
  await drag(g, 330, cb.y + cb.height / 2, 120, cb.y + cb.height / 2 + 1, 8); await g.t('touchEnd'); await g.wait(500);
  need((await order()).length === n0, 'a swipe on the block being typed in deleted it');
  return 'reordered by the grip with the page still, swipe deleted with Undo, a focused block is left alone';
});
/* ── Compose (the email system) ─────────────────────────────────────── */
await step('edge Back from Compose returns to the record, and the edit is kept as a draft', async (page) => {
  const g = await open(page, '/admin/deals'); await g.wait(600);
  await page.evaluate(() => localStorage.removeItem('vz_email_draft:L8:intro_call'));
  await page.locator('.sh-content [data-row-id="L8"] .v-stretch').first().evaluate(el => el.click()); await g.wait(900);
  need((await state(page)).chrome === 'focused', 'the record is not a focused screen');
  await page.locator('.sh-content').getByRole('button', { name: /^Suggested email/ }).first().click(); await g.wait(1400);
  need((await state(page)).path.startsWith('/admin/email/compose'), `Compose did not open: ${(await state(page)).path}`);
  need((await state(page)).chrome === 'focused', 'Compose is not a focused screen');
  await page.locator('.ee-subject input').fill('Edited on the way out'); await g.wait(600);
  await drag(g, 6, 400, 300, 401, 10, 16); await g.t('touchEnd'); await g.wait(900);
  need((await state(page)).path === '/admin/deals/L8', `edge Back landed on ${(await state(page)).path}`); // the record is its own path (prompt 1b)
  const draft = await page.evaluate(() => localStorage.getItem('vz_email_draft:L8:intro_call'));
  need(draft && /Edited on the way out/.test(draft), 'the edit was not kept as a draft');
  return 'Compose opened from the suggestion chip, edge Back returned to the record, the draft survived';
});
await step('a sent email row opens its sheet; the sheet follows the finger and a long drag closes it', async (page) => {
  const g = await open(page, '/admin/deals'); await g.wait(600);
  await page.locator('.sh-content [data-row-id="L9"] .v-stretch').first().evaluate(el => el.click()); await g.wait(900);
  await phoneSection(page, 'Emails');
  await page.waitForSelector('.rc-email-row', { timeout: 6000 });
  await page.locator('.rc-email-row .v-stretch').first().evaluate(el => el.click()); await g.wait(900);
  await page.waitForSelector('[role="dialog"] .ep-frame', { timeout: 6000 });
  const sb = await page.locator('.v-sheet-handle').boundingBox(); need(sb, 'the sheet has no handle');
  await g.t('touchStart', sb.x + sb.width / 2, sb.y + 8); for (let y = 0; y <= 60; y += 15) { await g.t('touchMove', sb.x + sb.width / 2, sb.y + 8 + y); await g.wait(16); }
  const mid = await page.evaluate(() => ({ tr: document.querySelector('.v-sheet').style.transform }));
  need(/translateY\(\d+px\)/.test(mid.tr), `the sheet did not follow: ${JSON.stringify(mid)}`);
  for (let y = 75; y <= 420; y += 25) { await g.t('touchMove', sb.x + sb.width / 2, sb.y + 8 + y); await g.wait(16); }
  await g.t('touchEnd'); await g.wait(800);
  need(await page.locator('[role="dialog"]').count() === 0, 'a long drag did not close the sheet');
  return 'the sheet opened from the row, followed the finger and closed on a long drag';
});
await step('edge Back from a doc returns to the client\'s docs, and the doc was saved', async (page) => {
  const writes = []; page.on('request', r => { if (r.method() === 'PATCH' && /admin\/docs/.test(r.url())) writes.push(r.postData()); });
  const g = await open(page, '/admin/clients/L11/docs'); await g.wait(800);
  await page.locator('.rc-docs-row[data-doc-id="DOC3"] .v-stretch').evaluate(el => el.click()); await page.getByRole('radio', { name: 'Edit', exact: true }).click(); await page.waitForSelector('.dc-blocks'); await g.wait(500);
  need((await state(page)).chrome === 'focused', 'the doc is not a focused screen');
  await page.locator('.dc-row .dc-rt').first().click(); await page.keyboard.type(' edge');
  await drag(g, 6, 400, 260, 402); await g.t('touchEnd'); await g.wait(1200);
  need((await state(page)).path === '/admin/clients/L11/docs', `edge Back landed on ${(await state(page)).path}`);
  need(writes.some(w => /edge/.test(w)), 'the typed text was not saved before leaving');
  return 'back at the list, the text saved';
});

await browser.close();
console.log('\n| Step | Result | Note |\n|---|---|---|');
for (const r of results) console.log(`| ${r.name} | ${r.ok ? 'ok' : 'FAIL'} | ${r.note} |`);
console.log(`\nSteps: ${results.length}. Failures: ${failures}.`);
process.exit(failures ? 1 : 0);
