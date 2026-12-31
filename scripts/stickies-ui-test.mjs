#!/usr/bin/env node
/* Sticky notes in a browser against the audit fixtures (stickies job), at 390, 1280 and 1440 on the audits' pinned clock
 * (scripts/audit-clock.mjs: today at 15:00 UTC, so L8's 4:30 PM New York meeting is still ahead).
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/stickies-ui-test.mjs
 *   STICKIES_ONLY=move,stay for a part, AUDIT_WIDTHS=1440 for a width.
 * At 390 and 1280:
 *   the hooks    the record (L8) shows [data-section="stickies"] with its note, the Calendar's meeting row [data-cal-stickies], and
 *                Home's Next up row of a lead whose meeting is today [data-row-stickies] "1 sticky" (on a phone, in the brief's three)
 *   open         Ctrl Shift S on a computer, the Home + menu's Sticky note on a phone, open [data-sticky="composer"] with the cursor in it
 *   autosave     typing a sentence is one POST after the pause, not one per key, and no PATCH
 *   attach       a client (lead:L3) is one PATCH with that leadId and meetingAt null; a meeting (meeting:L8) is one PATCH with L8 and
 *                its New York instant; the Calendar's count then follows the write (2)
 *   empty        a composer closed with nothing typed writes nothing at all
 *   the page     /stickies: Pinned, Attached, Loose with their counts, a search across them, NoResults naming it and Clear
 *   the actions  pin, done and delete with Undo, through the long press (a phone) or the card's menu (a computer): one PATCH or
 *                DELETE each, Undo one restore
 *   Back         /stickies backs to Home; the composer opened on a record closes back to that record
 * At 390 and 1440, the notes on the screen (desktop job, part 6):
 *   stay         a pinned note is where he left it on every page, after a reload and after signing in, and takes no focus; under a sheet,
 *                a menu and a dialog; Done and Delete let go of it and Undo puts it back where it was
 *   move         the bar drags it, exactly with the pointer, nothing sent on the way and one PATCH after; the words, a colour and a
 *                button never drag; every edge, a smaller window, the arrow keys, the corner on a double click, Reduce motion
 *   five         five at once, each written in for itself, the one he touches in front, a new one beside the others; a sixth says so
 *                and changes nothing
 *   fold         to its bar with its first words and back; one control and Ctrl Shift H hide every note and bring them back, no write
 *   tabs         a phone: tabs on the edge, apart, clear of the tab bar, the + and a record's own bar; a drag, the other side, a tap
 *                opens the sheet; a swipe that starts on a tab is never Back, the edge beside it is; hide and show
 *   private      none of it over Rob's previews, the concepts page and Present mode, the Call Room, the client's app or the public site,
 *                and none on paper
 * A step that cannot run (a control missing) fails with what was missing: nothing here is skipped quietly. */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes, leads as FIXTURE_LEADS, STICKIES, stickyMeetingAt } from './audit-fixtures.mjs';
import { openSection } from './audit-screens.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const ASKED = (process.env.AUDIT_WIDTHS || '').split(',').filter(Boolean).map(Number);
const ONLY = (process.env.STICKIES_ONLY || '').split(',').filter(Boolean);
const on = (part) => !ONLY.length || ONLY.includes(part);
const L8_AT = stickyMeetingAt(FIXTURE_LEADS[8].meeting);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

async function fresh(w, opts = {}) {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(clockInit);
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_reduce_motion', 'false'); } catch { /* private mode */ } });
  await mockRoutes(page, { session: true, ...opts });
  const writes = [];
  page.on('request', (req) => {
    if (!/\/api\/admin\/stickies/.test(req.url()) || req.method() === 'GET') return;
    let body = null; try { body = JSON.parse(req.postData() || 'null'); } catch { /* not JSON */ }
    writes.push({ method: req.method(), url: req.url(), body });
  });
  return { ctx, page, writes, phone };
}
const go = async (page, path) => { await page.goto(`${BASE}/admin${path}`, { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForSelector('.sh-content', { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(700); };
const composer = (page) => page.locator('[data-sticky="composer"]');
const pathOf = (page) => new URL(page.url()).pathname;
/* The phone's long press, a real touch held 700ms (the kit's HoldMenu), through CDP like gesture-test. */
async function longPress(page, ctx, loc) {
  const box = await loc.boundingBox();
  if (!box) return false;
  const cdp = await ctx.newCDPSession(page);
  const x = box.x + Math.min(60, box.width / 2); const y = box.y + Math.min(24, box.height / 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.waitForTimeout(750);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
  return (await page.locator('.v-hold[role="dialog"]').count()) > 0;
}
/* A note's actions: the long press on a phone, the card's menu on a computer; then the item by its words. */
async function act(page, ctx, phone, id, label) {
  const card = page.locator(`.sh-content [data-sticky-id="${id}"]`).first();
  if (!(await card.count())) return `no card ${id}`;
  await card.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(100);
  if (phone) { if (!(await longPress(page, ctx, card))) return 'the long press opened no hold menu'; }
  else {
    const trigger = card.locator('.sk-menu button').first();
    if (!(await trigger.count())) return 'no menu on the card';
    await trigger.click(); await page.waitForTimeout(300);
  }
  const item = page.getByRole('menuitem', { name: new RegExp(`^${label}`) }).first();
  if (!(await item.count())) return `no ${label} item`;
  await item.click(); await page.waitForTimeout(600);
  return '';
}

for (const w of ASKED.length ? ASKED : on('notes') ? [390, 1280] : []) {
  if (!on('notes')) break;
  console.log(`\n[${w}px]`);

  /* 1. The hooks on the record, the Calendar and Home, on the fixture's one note on L8's meeting. */
  {
    const { ctx, page, phone } = await fresh(w);
    await go(page, '/leads/L8');
    const recPath = pathOf(page);
    if (!(await page.locator('[data-section="stickies"]').count())) await openSection(page, w, 'Stickies');
    await page.waitForTimeout(400);
    const sec = page.locator('[data-section="stickies"]').first();
    ok(await sec.count() === 1 && /Staples ZIP/.test(await sec.textContent().catch(() => '')), `the record (${recPath}) shows its Stickies section with the note`);
    await go(page, '/calendar');
    let cal = page.locator('[data-cal-stickies]').first();
    if (!(await cal.count()) && phone) { await page.locator('[data-seg="day"], [role="radio"]:has-text("Day")').first().click().catch(() => {}); await page.waitForTimeout(400); cal = page.locator('[data-cal-stickies]').first(); }
    ok(await cal.count() === 1 && (await cal.getAttribute('data-cal-stickies')) === '1', `the Calendar's meeting row carries the count 1 (${await cal.getAttribute('data-cal-stickies').catch(() => 'none')})`);
    await ctx.close();
  }

  /* 1b. Home's Next up: no fixture row is L8's (its concept set leaves it no next action), so for this one load L1, whose callback
     is one of Today's first rows (on a phone Home's brief shows three), also has its meeting today with one note on it. */
  {
    const l1 = FIXTURE_LEADS.find(l => l._id === 'L1');
    const was = l1.meeting;
    l1.meeting = { date: FIXTURE_LEADS[8].meeting.date, time: '17:30', type: 'call', location: '' };
    const { ctx, page } = await fresh(w, { stickies: [{ _id: '5f00000000000000000057b6', text: 'Bring the price sheet', color: 'green', leadId: 'L1', meetingAt: stickyMeetingAt(l1.meeting), pinned: false, doneAt: null, deletedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] });
    try {
      await go(page, '');
      const row = page.locator('[data-row-stickies]').first();
      const text = (await row.textContent().catch(() => '')).trim();
      const rowOf = await row.evaluate(e => e.closest('.nh-row')?.getAttribute('data-row-id') || '').catch(() => '');
      ok(await row.count() === 1 && (await row.getAttribute('data-row-stickies')) === '1' && /1 sticky/.test(text) && rowOf === 'L1', `Home's Next up row for a lead with its meeting today reads 1 sticky (${rowOf || 'no row'}: ${text || 'none'})`);
    } finally { l1.meeting = was; await ctx.close(); }
  }

  /* 2. Open, type, autosave once, attach to a client and to a meeting, the Calendar following. */
  {
    const { ctx, page, writes, phone } = await fresh(w);
    await go(page, '');
    if (phone) {
      const fab = page.locator('.sh-tabs .v-fab').first();
      ok(await fab.count() === 1, 'the phone has the + beside the tabs');
      await fab.click().catch(() => {}); await page.waitForTimeout(400);
      const item = page.getByRole('menuitem', { name: /^Sticky note/ }).or(page.getByRole('button', { name: /^Sticky note/ })).first();
      ok(await item.count() === 1, 'the Home + menu offers Sticky note');
      await item.click().catch(() => {});
    } else {
      await page.keyboard.press('Control+Shift+S');
    }
    await page.waitForTimeout(500);
    ok(await composer(page).count() === 1, `${phone ? 'the + menu\'s Sticky note' : 'Ctrl Shift S'} opens the composer`);
    const focused = await page.evaluate(() => document.activeElement?.closest('[data-sticky="text"]') !== null || document.activeElement?.getAttribute('data-sticky') === 'text');
    ok(focused, 'the cursor is in the note');
    if (!phone) {
      await page.keyboard.press('Control+Shift+S'); await page.waitForTimeout(300);
      ok(await composer(page).count() === 1, 'Ctrl Shift S again with the composer up does not start a second one');
    }
    const TEXT = 'Ask about the Staples ZIP and the van wrap';
    const field = page.locator('[data-sticky="text"] textarea, textarea[data-sticky="text"]').first();
    await field.click().catch(() => {});
    await page.keyboard.type(TEXT, { delay: 35 });
    const during = writes.length;
    await page.waitForTimeout(2600);
    const posts = writes.filter(x => x.method === 'POST'); const patches = writes.filter(x => x.method === 'PATCH');
    ok(posts.length === 1 && patches.length === 0 && posts[0].body?.text === TEXT, `typing ${TEXT.length} characters autosaves once: ${posts.length} POST, ${patches.length} PATCH (${during} while typing)`);
    ok(await page.locator('[data-sticky="composer"] [role="status"], [data-sticky="composer"] [aria-live]').count() > 0, 'the save chip sits in a live region');

    /* a client */
    const n0 = writes.length;
    await page.locator('[data-sticky="attach"]').click().catch(() => {});
    await page.waitForSelector('[data-sticky="picker"]', { timeout: 3000 }).catch(() => {});
    ok(await page.locator('[data-sticky="picker"]').count() === 1, 'Attach opens the picker in place');
    await page.locator('[data-sticky="picker"] input').first().fill('Lead Business 3').catch(() => {});
    await page.waitForTimeout(300);
    await page.locator('[data-sticky-pick="lead:L3"]').first().click().catch(() => {});
    await page.waitForTimeout(2400);
    const p1 = writes.slice(n0).filter(x => x.method === 'PATCH');
    ok(p1.length === 1 && p1[0].body?.set?.leadId === 'L3' && !p1[0].body?.set?.meetingAt && !('text' in (p1[0].body?.set || {})), `attaching to a client is one PATCH with leadId L3 and no meeting (${JSON.stringify(p1.map(x => x.body?.set))})`);
    ok(/Lead Business 3/.test(await page.locator('[data-sticky="attach"]').textContent().catch(() => '')), 'the Attach row names the client');

    /* a meeting */
    const n1 = writes.length;
    await page.locator('[data-sticky="attach"]').click().catch(() => {});
    await page.waitForSelector('[data-sticky-pick="meeting:L8"]', { timeout: 3000 }).catch(() => {});
    ok(await page.locator('[data-sticky-pick="meeting:L8"]').count() === 1, 'the picker lists L8\'s meeting today');
    await page.locator('[data-sticky-pick="meeting:L8"]').first().click().catch(() => {});
    await page.waitForTimeout(2400);
    const p2 = writes.slice(n1).filter(x => x.method === 'PATCH');
    ok(p2.length === 1 && p2[0].body?.set?.leadId === 'L8' && p2[0].body?.set?.meetingAt === L8_AT, `attaching to the meeting is one PATCH with L8 and ${L8_AT} (${JSON.stringify(p2.map(x => x.body?.set))})`);
    const n2 = writes.length;
    await page.locator('[data-sticky="close"]').click().catch(() => {});
    await page.waitForTimeout(600);
    ok(await composer(page).count() === 0 && writes.length === n2, `close leaves a saved note with no further write (${writes.length - n2})`);
    await go(page, '/calendar');
    const cal = page.locator('[data-cal-stickies]').first();
    ok((await cal.getAttribute('data-cal-stickies').catch(() => '')) === '2', `the Calendar's meeting count follows the write: 2 (${await cal.getAttribute('data-cal-stickies').catch(() => 'none')})`);

    /* an empty note vanishes: open, close, nothing sent */
    const n3 = writes.length;
    if (phone) { await go(page, ''); await page.locator('.sh-tabs .v-fab').first().click().catch(() => {}); await page.waitForTimeout(300); await page.getByRole('menuitem', { name: /^Sticky note/ }).or(page.getByRole('button', { name: /^Sticky note/ })).first().click().catch(() => {}); }
    else await page.keyboard.press('Control+Shift+S');
    await page.waitForTimeout(500);
    const opened = await composer(page).count() === 1;
    await page.locator('[data-sticky="close"]').click().catch(() => {});
    await page.waitForTimeout(1800);
    ok(opened && await composer(page).count() === 0 && writes.length === n3, `an empty note closed writes nothing at all (${writes.length - n3} writes)`);
    await ctx.close();
  }

  /* 3. The page: views and counts, search and NoResults, then pin, done, delete with Undo. */
  {
    const { ctx, page, writes, phone } = await fresh(w, { stickies: STICKIES().map((s, i) => (i === 2 ? { ...s, pinned: true } : s)) });
    await go(page, '/stickies');
    await page.waitForSelector('.sh-content [data-sticky-id]', { timeout: 8000 }).catch(() => {});
    const seg = async (id) => { const o = page.locator(`.sh-content .v-lbar [data-seg="${id}"]`).first(); return { n: Number((await o.locator('.v-seg-n').textContent().catch(() => '')).trim()), on: (await o.getAttribute('aria-checked').catch(() => '')) === 'true', label: (await o.textContent().catch(() => '')).trim() }; };
    const [pinned, attached, loose] = [await seg('pinned'), await seg('attached'), await seg('loose')];
    ok(/^Pinned/.test(pinned.label) && /^Attached/.test(attached.label) && /^Loose/.test(loose.label) && pinned.n === 1 && attached.n === 1 && loose.n === 2, `the views and their counts: Pinned ${pinned.n}, Attached ${attached.n}, Loose ${loose.n}`);
    ok(pinned.on, 'the page opens on its first view with rows (Pinned)');
    const ids = async () => (await page.locator('.sh-content [data-sticky-id]').evaluateAll(els => els.map(e => e.dataset.stickyId))).join();
    ok(await ids() === '5f00000000000000000057a3', 'Pinned holds the pinned note');
    await page.locator('.sh-content .v-lbar [data-seg="loose"]').click(); await page.waitForTimeout(400);
    ok((await ids()).split(',').sort().join() === ['5f00000000000000000057a2', '5f00000000000000000057a3'].sort().join(), 'Loose holds both loose notes, the pinned one first');
    const search = page.locator('.sh-content input[type="search"], .sh-content input[aria-label="Search stickies"]').first();
    await search.fill('Staples'); await page.waitForTimeout(400);
    ok(await ids() === '5f00000000000000000057a1', 'a search looks across the views (the attached note from Loose)');
    await search.fill('zzqqxx'); await page.waitForTimeout(400);
    const none = page.locator('.sh-content [data-state="no-results"]').first();
    const noneText = await none.textContent().catch(() => '');
    ok(await none.count() === 1 && /zzqqxx/.test(noneText), `NoResults names the search ("${noneText.trim().slice(0, 80)}")`);
    await none.getByRole('button', { name: /clear|show all/i }).first().click().catch(() => {}); await page.waitForTimeout(400);
    ok((await search.inputValue().catch(() => 'x')) === '' && (await page.locator('.sh-content [data-sticky-id]').count()) > 0, 'Clear empties the search and the notes come back');

    /* pin (on the loose note), then done, then delete with Undo */
    await page.locator('.sh-content .v-lbar [data-seg="loose"]').click(); await page.waitForTimeout(400);
    const L = '5f00000000000000000057a2';
    let n = writes.length; let why = await act(page, ctx, phone, L, 'Pin');
    ok(!why && writes.length === n + 1 && writes[n].method === 'PATCH' && writes[n].body?.set?.pinned === true && writes[n].body?.id === L, `Pin is one PATCH pinned true${why ? ` (${why})` : ''}`);
    await page.locator('.sh-content .v-lbar [data-seg="pinned"]').click(); await page.waitForTimeout(400);
    ok((await seg('pinned')).n === 2, `Pinned counts it (${(await seg('pinned')).n})`);
    n = writes.length; why = await act(page, ctx, phone, L, 'Done');
    ok(!why && writes.length === n + 1 && writes[n].body?.set?.done === true, `Done is one PATCH done true${why ? ` (${why})` : ''}`);
    ok((await seg('pinned')).n === 1 && !(await ids()).includes(L), 'a done note leaves the views');
    const D = '5f00000000000000000057a3';
    n = writes.length; why = await act(page, ctx, phone, D, 'Delete');
    ok(!why && writes.length === n + 1 && writes[n].method === 'DELETE' && writes[n].body?.id === D && !(await ids()).includes(D), `Delete is one DELETE and the note goes${why ? ` (${why})` : ''}`);
    const undo = page.locator('.v-toast').filter({ hasText: /deleted/i }).getByRole('button', { name: /^Undo/ }); /* Done has an Undo of its own now, so the toast is named */
    ok(await undo.count() === 1, 'the toast offers Undo');
    n = writes.length; await undo.click().catch(() => {}); await page.waitForTimeout(800);
    ok(writes.length === n + 1 && writes[n].method === 'PATCH' && /a=restore/.test(writes[n].url) && writes[n].body?.id === D, 'Undo is one restore');
    await page.locator('.sh-content .v-lbar [data-seg="pinned"]').click().catch(() => {}); await page.waitForTimeout(400);
    ok((await ids()).includes(D), 'the note is back');

    /* Back: /stickies goes up one level, to Home */
    const back = page.locator('.sh-top-back').first();
    if (await back.count()) await back.click(); else await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    ok(/^\/admin\/?$/.test(pathOf(page)), `Back from /stickies lands on Home (${pathOf(page)})`);
    await ctx.close();
  }

  /* 4. Back from the composer opened on a record: closing it leaves the record where it was. */
  {
    const { ctx, page, writes } = await fresh(w);
    await go(page, '/leads/L8');
    const recPath = pathOf(page);
    if (!(await page.locator('[data-sticky="add-record"]').count())) await openSection(page, w, 'Stickies');
    await page.locator('[data-sticky="add-record"]').first().click().catch(() => {});
    await page.waitForTimeout(500);
    ok(await composer(page).count() === 1 && /Lead Business 8/.test(await page.locator('[data-sticky="attach"]').textContent().catch(() => '')), 'Add a sticky on the record opens the composer attached to it');
    const n = writes.length;
    await page.keyboard.type('Bring the trailer sizes', { delay: 20 });
    await page.waitForTimeout(1200);
    const post = writes.slice(n).find(x => x.method === 'POST');
    ok(post?.body?.leadId === 'L8', `the note made there is on L8 (${post?.body?.leadId})`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    ok(await composer(page).count() === 0 && pathOf(page) === recPath, `Escape closes the composer and stays on the record (${pathOf(page)})`);
    await ctx.close();
  }
}

/* ---------------- The notes on the screen (desktop job, part 6) ---------------- */
const NID = (i) => `5f00000000000000000058b${i}`;
const WORDS = ['Ask about the sign size', 'Call the printer', 'Yard signs, 25', 'Logo files are in the folder', 'Rent is due on the 1st', 'Bring the van keys'];
const mk = (i, over = {}) => ({ _id: NID(i), text: WORDS[i], color: ['yellow', 'pink', 'blue', 'green', 'gray', 'yellow'][i], leadId: null, meetingAt: null, pinned: true, doneAt: null, deletedAt: null, createdAt: new Date(Date.now() - (60 - i) * 6e4).toISOString(), updatedAt: new Date(Date.now() - (60 - i) * 6e4).toISOString(), ...over });
const floatOf = (page, i) => page.locator(`[data-sticky-note="${NID(i)}"]`).first();
const rect = (loc) => loc.evaluate(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }).catch(() => null);
const same = (a, b, by = 1) => !!a && !!b && Math.abs(a.x - b.x) <= by && Math.abs(a.y - b.y) <= by;
const barTop = (page) => page.evaluate(() => Math.round(document.querySelector('.sh-top').getBoundingClientRect().bottom));
const inWindow = async (page, r) => { const v = page.viewportSize(); const top = await barTop(page); return !!r && r.x >= 0 && r.y >= top && r.x + r.w <= v.width && r.y + r.h <= v.height; };
const crossing = (rs) => rs.some((a, i) => rs.some((b, j) => j > i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
const js = (x) => JSON.stringify(x);
/** Press at a point, move to another in steps, and stay there with the button down until `up`. */
const press = async (page, from, to) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 12 }); };
const grab = async (page, i) => { const b = await floatOf(page, i).locator('[data-sticky="bar"]').boundingBox(); return { x: b.x + 20, y: b.y + b.height / 2 }; };
const toastText = (page) => page.evaluate(() => [...document.querySelectorAll('.v-toast, [data-toast]')].map(e => e.textContent.trim()).join(' | '));
const touch = async (ctx, page) => { const cdp = await ctx.newCDPSession(page); return (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); };
const swipe = async (page, t, from, to, { hold } = {}) => { await t('touchStart', from.x, from.y); for (let k = 1; k <= 10; k++) { await t('touchMove', from.x + ((to.x - from.x) * k) / 10, from.y + ((to.y - from.y) * k) / 10); await page.waitForTimeout(16); } if (hold) await hold(); await t('touchEnd'); };

for (const w of (ASKED.length ? ASKED : [390, 1440])) {
  const phone = w < 768;
  if (['stay', 'move', 'five', 'fold', 'tabs', 'private'].some(on)) console.log(`\n[${w}px, the notes on the screen]`);

  if (!phone && on('stay')) {
    let signed = false;
    const seed = [mk(0, { place: { x: 0.3, y: 0.4, folded: false } }), mk(1, { pinned: false })];
    const { ctx, page, writes } = await fresh(w, { stickies: seed });
    await page.route('**/api/admin/session', r => r.fulfill({ status: 200, contentType: 'application/json', body: js({ authed: signed }) }));
    await page.route('**/api/admin/login', r => { signed = true; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await page.goto(`${BASE}/admin/clients`, { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForSelector('.aa-login input[type="password"], .aa-login input', { timeout: 8000 }).catch(() => {});
    ok(await page.locator('.aa-login').count() > 0 && await page.locator('[data-sticky-layer]').count() === 0, 'signed out there is no note over the sign in');
    await page.locator('.aa-login input').first().fill('not a real one').catch(() => {}); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-sticky="float"]', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(700);
    const home = await rect(floatOf(page, 0));
    ok(await inWindow(page, home), `signed in, the pinned note is on the screen, whole and under the top bar (${js(home)})`);
    ok(await page.evaluate(() => !document.activeElement?.closest('[data-sticky-layer]')), 'a pinned note takes no focus as the page opens');
    const tiny = await floatOf(page, 0).locator('button').evaluateAll(els => els.map(e => [e.getAttribute('aria-label') || e.textContent.trim(), e.getBoundingClientRect()]).filter(([, r]) => Math.round(r.width) < 44 || Math.round(r.height) < 44).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`));
    ok(tiny.length === 0, `every control on it is 44px or more (${tiny.join(', ') || 'all'})`);
    for (const id of ['deals', 'calendar', 'invoices']) {
      const row = page.locator(`.sh-side [data-nav="${id}"]`); if (!(await row.count())) await page.locator('.sh-side [data-nav="more"]').click().catch(() => {}); // Deals is inside More
      await row.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(700);
      const r = await rect(floatOf(page, 0));
      ok(pathOf(page).endsWith(`/${id}`) && same(r, home) && await page.evaluate(() => !document.activeElement?.closest('[data-sticky-layer]')), `on ${id} it is where he left it and takes no focus (${js(r)})`);
    }
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {}); await page.waitForSelector('[data-sticky="float"]', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
    ok(same(await rect(floatOf(page, 0)), home), 'after a reload it is where he left it');
    const field = page.locator('.sh-top-center input[aria-label="Search"]'); await field.click(); await page.keyboard.type('lead'); await page.waitForTimeout(400);
    ok(await field.inputValue() === 'lead', 'what he types in the page stays in the page');
    ok(writes.length === 0, `none of that wrote anything (${writes.length})`);
    /* Under a menu and a dialog: what is on top at the note's own middle, once they are open over it. */
    await page.keyboard.press('Escape'); await page.mouse.click(700, 20); await page.waitForTimeout(300);
    const topAt = (x, y) => page.evaluate(([a, b]) => { const e = document.elementFromPoint(a, b); return e?.closest('[data-sticky-layer]') ? 'the note' : (e?.closest('[role="menu"], .v-pop, .v-sheet, .v-modal, .v-scrim, [role="dialog"], .v-sheet-scrim')?.className || e?.className || ''); }, [x, y]);
    await page.evaluate(() => { window.__under = true; });
    await press(page, await grab(page, 0), { x: w - 170, y: 100 }); await page.mouse.up(); await page.waitForTimeout(500);
    await page.locator('.sh-top-avatarbtn').click(); await page.waitForTimeout(400);
    const m = await page.locator('[role="menu"]').first().boundingBox(); const n0 = await rect(floatOf(page, 0));
    const px = { x: Math.max(m.x, n0.x) + 20, y: Math.max(m.y, n0.y) + 20 };
    ok(px.x < Math.min(m.x + m.width, n0.x + n0.w) && px.y < Math.min(m.y + m.height, n0.y + n0.h) && (await topAt(px.x, px.y)) !== 'the note', `an open menu is over a note (${(await topAt(px.x, px.y)).slice(0, 40)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await press(page, await grab(page, 0), { x: w - 400, y: 420 }); await page.mouse.up(); await page.waitForTimeout(500);
    await go(page, '/clients');
    await page.getByRole('button', { name: /^(Add|New) client/ }).first().click().catch(() => {}); await page.waitForTimeout(700);
    const dlg = page.locator('.v-sheet, .v-modal, [role="dialog"]').first(); const n1 = await rect(floatOf(page, 0));
    ok(await dlg.count() === 1 && (await topAt(n1.x + n1.w / 2, n1.y + n1.h / 2)) !== 'the note', 'an open sheet, or the shade behind it, is over a note');
    ok(await dlg.evaluate(d => d.contains(document.activeElement)).catch(() => false), 'and the cursor is in the sheet');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);

    /* Done and Delete let go of the screen; Undo brings back the note and its place. */
    const at = await rect(floatOf(page, 0));
    for (const [label, method] of [['Done', 'PATCH'], ['Delete', 'DELETE']]) {
      let n = writes.length;
      await floatOf(page, 0).locator('.skc-menu button').first().click(); await page.waitForTimeout(300);
      await page.getByRole('menuitem', { name: new RegExp(`^${label}`) }).first().click(); await page.waitForTimeout(700);
      ok(writes.length === n + 1 && writes[n].method === method && await floatOf(page, 0).count() === 0, `${label} on the note is one ${method} and it leaves the screen`);
      n = writes.length;
      await page.getByRole('button', { name: /^Undo/ }).first().click(); await page.waitForTimeout(900);
      const back = await rect(floatOf(page, 0));
      ok(writes.length === n + 1 && writes[n].body?.set?.pinned === true && !!writes[n].body?.set?.place && same(back, at), `Undo puts it back on the screen where it was (${js(back)}, ${js(writes[n]?.body?.set)})`);
      await page.waitForTimeout(400);
    }
    /* Off the screen by its own pin, and back; then a pin from the Stickies page does the same thing. */
    let n = writes.length;
    await floatOf(page, 0).locator('[data-sticky="keep"]').click(); await page.waitForTimeout(600);
    ok(js(writes[n]?.body?.set) === '{"pinned":false}' && await floatOf(page, 0).count() === 0, 'the pin pressed again takes it off the screen in one PATCH');
    await page.getByRole('button', { name: /^Undo/ }).first().click(); await page.waitForTimeout(700);
    ok(same(await rect(floatOf(page, 0)), at), 'and its Undo puts it back where it was');
    await go(page, '/stickies'); await page.locator('.sh-content .v-lbar [data-seg="loose"]').click(); await page.waitForTimeout(400);
    n = writes.length; const why = await act(page, ctx, false, NID(1), 'Pin'); await page.waitForTimeout(400);
    ok(!why && writes[n]?.body?.set?.pinned === true && !!writes[n]?.body?.set?.place && await floatOf(page, 1).count() === 1 && !crossing([await rect(floatOf(page, 0)), await rect(floatOf(page, 1))]), `Pin on the Stickies page puts it on the screen too, beside the other${why ? ` (${why})` : ''}`);
    await page.locator('.sh-content .v-lbar [data-seg="pinned"]').click(); await page.waitForTimeout(400);
    ok((await page.locator('.sh-content [data-sticky-id]').evaluateAll(els => els.map(e => e.dataset.stickyId).sort())).join() === [NID(0), NID(1)].join(), 'the Pinned view lists the notes on the screen');
    await ctx.close();
  }

  if (!phone && on('move')) {
    const { ctx, page, writes } = await fresh(w, { stickies: [mk(0, { place: { x: 0.5, y: 0.5, folded: false } })] });
    await go(page, '/deals');
    const f = floatOf(page, 0); const a = await rect(f); const top = await barTop(page);
    const p0 = await grab(page, 0);
    await press(page, p0, { x: p0.x - 180, y: p0.y - 90 });
    const mid = await rect(f); await page.waitForTimeout(900);
    ok(same(mid, { x: a.x - 180, y: a.y - 90 }, 0), `it follows the pointer exactly (${js(a)} to ${js(mid)})`);
    ok(writes.length === 0, `nothing is sent while it moves, however long he holds it (${writes.length} writes)`);
    ok(await f.evaluate(e => !e.style.left && !e.style.top && /^translate3d/.test(e.style.transform)), 'it moves by its transform alone');
    await page.mouse.up(); await page.waitForTimeout(700);
    const b = await rect(f);
    ok(writes.length === 1 && writes[0].method === 'PATCH' && writes[0].body?.id === NID(0) && Object.keys(writes[0].body.set).join() === 'place' && same(b, mid), `one PATCH after, with its place and nothing else (${js(writes.map(x => x.body?.set))})`);
    ok(await page.evaluate(() => !document.activeElement?.closest('[data-sticky="text"]')), 'a drag does not put the cursor in the words');
    /* What never drags. */
    const tx = await f.locator('textarea').boundingBox();
    await press(page, { x: tx.x + 40, y: tx.y + 20 }, { x: tx.x + 160, y: tx.y - 60 }); await page.mouse.up(); await page.waitForTimeout(200);
    const dot = await f.locator('[data-sticky-color="yellow"]').boundingBox();
    await press(page, { x: dot.x + 20, y: dot.y + 20 }, { x: dot.x + 120, y: dot.y - 80 }); await page.mouse.up(); await page.waitForTimeout(200);
    const fold = await f.locator('[data-sticky="fold"]').boundingBox();
    await press(page, { x: fold.x + 20, y: fold.y + 20 }, { x: fold.x - 160, y: fold.y + 160 }); await page.mouse.up(); await page.waitForTimeout(600);
    ok(same(await rect(f), b) && writes.length === 1, 'a drag from the words, a colour or a button moves nothing');
    /* The edges. */
    for (const [name, to, want] of [['the top left', { x: 1, y: 1 }, { x: 12, y: top + 12 }], ['the bottom right', { x: w - 1, y: 899 }, { x: w - 312, y: 588 }]]) {
      await press(page, await grab(page, 0), to); await page.mouse.up(); await page.waitForTimeout(400);
      const r = await rect(f);
      ok(await inWindow(page, r) && same(r, want), `dragged past ${name} it stops whole inside, under the top bar (${js(r)}, the bar ends at ${top})`);
    }
    /* A smaller window, and back. */
    const n1 = writes.length; const big = await rect(f);
    await page.setViewportSize({ width: 1000, height: 620 }); await page.waitForTimeout(500);
    const small = await rect(f);
    ok(await inWindow(page, small) && !same(small, big), `a window made smaller brings it back inside (${js(small)})`);
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(500);
    ok(same(await rect(f), big) && writes.length === n1, 'the window back as it was, so is the note, and nothing was written');
    /* The arrow keys: 16px, 64 with Shift, one write once they rest. */
    await f.locator('[data-sticky="bar"]').focus();
    const k0 = await rect(f); const n2 = writes.length;
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowUp');
    const k1 = await rect(f); const during = writes.length - n2;
    await page.waitForTimeout(1100);
    ok(same(k1, { x: k0.x - 48, y: k0.y - 64 }) && during === 0 && writes.length === n2 + 1, `the arrow keys move it (${k1.x - k0.x}, ${k1.y - k0.y}) with one write after they rest (${during} during, ${writes.length - n2} in all)`);
    ok(await f.locator('[data-sticky="bar"]').evaluate(e => e === document.activeElement), 'and the bar keeps the focus');
    /* A move that does not save: he is told, and the note goes back to where it is saved. */
    const kept = await rect(f);
    const refuse = r => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"no"}' }) : r.fallback());
    await page.route('**/api/admin/stickies**', refuse);
    await f.locator('[data-sticky="bar"]').focus(); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    const moved = await rect(f); await page.waitForTimeout(1500);
    ok(!same(moved, kept) && same(await rect(f), kept) && /Could not save/.test(await toastText(page)), `a move that does not save goes back and says so (${js(moved)}, then ${js(await rect(f))}: ${await toastText(page)})`);
    await page.unroute('**/api/admin/stickies**', refuse);
    /* A double click. */
    const n3 = writes.length; const g = await grab(page, 0);
    await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(900);
    const c = await rect(f);
    ok(c.x + c.w === w - 12 && c.y + c.h === 888 && writes.length === n3 + 1 && writes[n3].body?.set?.place?.x === 1 && writes[n3].body?.set?.place?.y === 1, `a double click puts it back in the corner, one write (${js(c)})`);
    /* A note only open moves too, its place kept with it. */
    await page.keyboard.press('Escape'); await page.keyboard.press('Control+Shift+S'); await page.waitForTimeout(400);
    await page.keyboard.type('A price to check'); await page.waitForTimeout(1200);
    const open = composer(page); const o0 = await rect(open); const n4 = writes.length;
    ok(!crossing([o0, c]), `a new note opens beside the one there, not on it (${js(o0)})`);
    const ob = await open.locator('[data-sticky="bar"]').boundingBox();
    await press(page, { x: ob.x + 20, y: ob.y + 20 }, { x: ob.x - 100, y: ob.y - 80 }); await page.mouse.up(); await page.waitForTimeout(600);
    ok(same(await rect(open), { x: o0.x - 120, y: o0.y - 100 }) && writes.length === n4 + 1 && Object.keys(writes[n4].body?.set || {}).join() === 'place', 'an open note that is not pinned moves the same way');
    await ctx.close();
    /* Reduce motion: the corner is one step, no glide. */
    {
      const r = await fresh(w, { stickies: [mk(0, { place: { x: 0.2, y: 0.2, folded: false } })] });
      await r.page.addInitScript(() => { try { localStorage.setItem('vz_reduce_motion', 'true'); } catch { /* none */ } }); await r.page.emulateMedia({ reducedMotion: 'reduce' });
      await go(r.page, '/deals');
      const q = await grab(r.page, 0); await r.page.mouse.dblclick(q.x, q.y);
      const now = await r.page.evaluate(() => new Promise(res => requestAnimationFrame(() => { const x = document.querySelector('[data-sticky="float"]').getBoundingClientRect(); res(Math.round(x.right)); })));
      ok(now === w - 12, `with Reduce motion it is in the corner at once, no glide (${now})`);
      await r.ctx.close();
    }
  }

  if (!phone && on('five')) {
    const { ctx, page, writes } = await fresh(w, { stickies: [0, 1, 2, 3].map(i => mk(i)).concat(mk(4, { pinned: false }), mk(5, { pinned: false })) });
    await go(page, '/stickies');
    await page.locator('.sh-content .v-lbar [data-seg="loose"]').click(); await page.waitForTimeout(400);
    const floats = async () => { const out = []; for (const e of await page.locator('[data-sticky="float"]').all()) out.push(await rect(e)); return out; };
    const four = await floats();
    ok(four.length === 4 && !crossing(four), `four notes with no place of their own stand side by side (${four.map(r => `${r.x},${r.y}`).join(' ')})`);
    /* Out of the way of the page's cards for the clicks below: folded they are bars. */
    for (let i = 0; i < 4; i++) { await floatOf(page, i).locator('[data-sticky="fold"]').click(); await page.waitForTimeout(150); }
    await page.waitForTimeout(500);
    let n = writes.length; let why = await act(page, ctx, false, NID(4), 'Pin'); await page.waitForTimeout(400);
    const five = await floats();
    ok(!why && five.length === 5 && !crossing(five) && writes.length === n + 1, `the fifth floats too, on top of none${why ? ` (${why})` : ''} (${five.length})`);
    n = writes.length; why = await act(page, ctx, false, NID(5), 'Pin'); await page.waitForTimeout(300);
    const said = await toastText(page);
    ok(!why && /Five is the most on screen/.test(said) && writes.length === n && (await floats()).length === 5, `a sixth says so and changes nothing (${said || 'no toast'}; ${writes.length - n} writes)`);
    /* The same from the note itself, with words already in it. */
    await page.waitForTimeout(400); await page.keyboard.press('Control+Shift+S'); await page.waitForTimeout(500);
    await page.keyboard.type('One too many'); await page.waitForTimeout(1200);
    n = writes.length; await composer(page).locator('[data-sticky="keep"]').click(); await page.waitForTimeout(500);
    ok(writes.length === n && await composer(page).count() === 1 && await composer(page).locator('[data-sticky="keep"][aria-pressed="true"], [data-sticky="keep"].is-active').count() === 0, 'nor does the pin on a sixth note, which stays open');
    await composer(page).locator('[data-sticky="close"]').click(); await page.waitForTimeout(500);
    /* Each its own: written in, saved for itself, the one he touches in front. */
    for (const [i, more] of [[0, ' in feet'], [2, ' at 18 by 24']]) {
      await floatOf(page, i).locator('[data-sticky="fold"]').click(); await page.waitForTimeout(300);
      n = writes.length; await floatOf(page, i).locator('textarea').click(); await page.keyboard.press('Control+End'); await page.keyboard.type(more, { delay: 15 }); await page.waitForTimeout(2400);
      const mine = writes.slice(n).filter(x => 'text' in (x.body?.set || {}));
      ok(mine.length === 1 && mine[0].body.id === NID(i) && mine[0].body.set.text === WORDS[i] + more && await page.locator('[data-sticky="composer"]').count() === 0, `he types in "${WORDS[i]}" where it floats, one PATCH to that note (${js(mine.map(x => x.body))})`);
    }
    const zs = async () => Object.fromEntries(await page.locator('[data-sticky="float"]').evaluateAll(els => els.map(e => [e.dataset.stickyNote, Number(getComputedStyle(e).zIndex) || 0])));
    const front = async (i) => { const z = await zs(); return Object.entries(z).every(([id, v]) => id === NID(i) || v < z[NID(i)]); };
    const f2 = await front(2); const box = await rect(floatOf(page, 0)); await page.mouse.click(box.x + 20, box.y + 20); await page.waitForTimeout(200);
    ok(f2 && await front(0), 'the one he touches comes to the front');
    /* Escape in the words goes to its bar and is not Back. */
    await floatOf(page, 0).locator('textarea').click(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok(await floatOf(page, 0).locator('[data-sticky="bar"]').evaluate(e => e === document.activeElement) && pathOf(page).endsWith('/stickies'), 'Escape in a pinned note goes to its bar, not Back');
    await ctx.close();
    /* Pinned as it is written: the frame stays, the cursor stays, one POST carries it. */
    {
      const r = await fresh(w, { stickies: [mk(0)] });
      await go(r.page, '/deals'); await r.page.keyboard.press('Control+Shift+S'); await r.page.waitForTimeout(400);
      await composer(r.page).locator('[data-sticky="keep"]').click(); await r.page.waitForTimeout(200);
      ok(r.writes.length === 0 && await composer(r.page).locator('[data-sticky="keep"].is-active, [data-sticky="keep"][aria-pressed="true"]').count() === 1, 'pinned before its first word nothing is written yet');
      await composer(r.page).locator('textarea').click(); const was = await rect(composer(r.page));
      await r.page.keyboard.type('Keep this one here', { delay: 40 }); await r.page.waitForTimeout(2600);
      const post = r.writes.filter(x => x.method === 'POST'); const last = r.page.locator('[data-sticky="float"]').last();
      ok(post.length === 1 && post[0].body?.pinned === true && !!post[0].body?.place && await r.page.locator('[data-sticky="float"]').count() === 2 && await composer(r.page).count() === 0, `then the one POST makes it pinned, with its place (${js(post[0]?.body)})`);
      ok(await last.locator('textarea').inputValue() === 'Keep this one here' && await last.locator('textarea').evaluate(e => e === document.activeElement) && same(await rect(last), was), 'not a letter was lost, the cursor is still in it and it did not move');
      /* An open saved note, pinned: one PATCH, the same frame. */
      await go(r.page, '/leads/L8'); await r.page.keyboard.press('Control+Shift+S'); await r.page.waitForTimeout(400);
      await r.page.keyboard.type('Bring the trailer sizes'); await r.page.waitForTimeout(1300);
      const n6 = r.writes.length; await composer(r.page).locator('[data-sticky="keep"]').click(); await r.page.waitForTimeout(600);
      ok(r.writes.length === n6 + 1 && r.writes[n6].body?.set?.pinned === true && !!r.writes[n6].body?.set?.place && await r.page.locator('[data-sticky="float"]').count() === 3, `Keep on screen on an open note is one PATCH with its place (${js(r.writes.slice(n6).map(x => x.body?.set))})`);
      ok(/on your screen/i.test(await toastText(r.page)), 'and it says it stays');
      await r.ctx.close();
    }
  }

  if (!phone && on('fold')) {
    const { ctx, page, writes } = await fresh(w, { stickies: [mk(0, { place: { x: 0.4, y: 0.4, folded: false } }), mk(1)] });
    await go(page, '/deals');
    const f = floatOf(page, 0); const a = await rect(f);
    await f.locator('[data-sticky="fold"]').click(); await page.waitForTimeout(600);
    const b = await rect(f);
    ok(b.h === 44 && same(a, b) && (await f.locator('[data-sticky="bar"]').textContent()).includes(WORDS[0]) && await f.locator('textarea').count() === 0, `folded it is its bar, with its first words, where it was (${js(b)})`);
    ok(writes.length === 1 && writes[0].body?.set?.place?.folded === true, `one PATCH says so (${js(writes.map(x => x.body?.set))})`);
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {}); await page.waitForSelector('[data-sticky="float"]', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
    ok((await rect(f)).h === 44, 'a reload finds it folded');
    const g = await grab(page, 0); await page.mouse.click(g.x + 40, g.y); await page.waitForTimeout(600);
    ok((await rect(f)).h === 300 && same(await rect(f), a) && await f.locator('textarea').evaluate(e => e === document.activeElement), 'a tap on the bar opens it where it was, the cursor in it');
    /* One control for all of them. */
    const n = writes.length; const toggle = page.locator('.sh-top [data-sticky="toggle"]');
    ok(await toggle.count() === 1 && /^Hide notes/.test(await toggle.getAttribute('aria-label')), 'the top bar has the one control to hide them');
    await toggle.click(); await page.waitForTimeout(400);
    ok(await page.locator('[data-sticky="float"]').count() === 0 && /^Show notes, 2 notes hidden/.test(await toggle.getAttribute('aria-label')), `it hides every note and says how many (${await toggle.getAttribute('aria-label')})`);
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(700);
    ok(await page.locator('[data-sticky="float"]').count() === 0, 'they stay hidden after a reload');
    await page.keyboard.press('Control+Shift+H'); await page.waitForTimeout(400);
    ok(await page.locator('[data-sticky="float"]').count() === 2, 'Ctrl Shift H brings them back');
    await page.keyboard.press('Control+Shift+H'); await page.waitForTimeout(400);
    ok(await page.locator('[data-sticky="float"]').count() === 0 && writes.length === n, 'and hides them again, with nothing written either way');
    /* One he asks for shows; the rest stay hidden. */
    await go(page, '/stickies'); await page.locator(`.sh-content [data-sticky-id="${NID(1)}"] .v-stretch`).click(); await page.waitForTimeout(600);
    ok(await page.locator('[data-sticky="float"]').count() === 1 && await floatOf(page, 1).locator('textarea').evaluate(e => e === document.activeElement).catch(() => false) && await composer(page).count() === 0, 'a hidden note opened from the list comes up by itself, the cursor in it, never a second editor');
    await toggle.click(); await page.waitForTimeout(400);
    ok(await page.locator('[data-sticky="float"]').count() === 2, 'and the control brings back the rest');
    /* A narrower computer: the tab on the edge does it. */
    await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(400); await page.keyboard.press('Control+Shift+H'); await page.waitForTimeout(400);
    const show = page.locator('[data-sticky="show"]');
    ok(await show.isVisible() && !(await toggle.isVisible()), 'at 1024, where the bar has no room for it, a tab on the edge brings them back');
    await show.click(); await page.waitForTimeout(400);
    ok(await page.locator('[data-sticky="float"]').count() === 2, 'and it does');
    await ctx.close();
  }

  if (phone && on('tabs')) {
    const { ctx, page, writes } = await fresh(w, { stickies: [mk(0), mk(1), mk(2, { place: { x: 0.1, y: 0.4, folded: true } })] });
    await go(page, '/leads'); const t = await touch(ctx, page);
    const tab = (i) => page.locator(`[data-sticky="tab"][data-sticky-note="${NID(i)}"]`);
    const rs = async () => [await rect(tab(0)), await rect(tab(1)), await rect(tab(2))];
    const clear = async () => { const all = await rs(); const bar = await page.evaluate(() => [...document.querySelectorAll('.sh-tabs:not(.is-hidden) .sh-tabs-row, .sh-tabs:not(.is-hidden) .v-fab, .sh-col .lay-footbar')].map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }).filter(r => r.h > 4 && r.y > innerHeight / 2)); return { all, bar, good: all.every(Boolean) && !crossing(all) && bar.length > 0 && !all.some(a => bar.some(b => crossing([a, b]))) }; };
    const one = await clear();
    ok(one.good && one.all[0].x + one.all[0].w === w && one.all[2].x === 0 && one.all.every(r => r.w >= 44 && r.h >= 44), `three tabs on the edges, apart, clear of the tab bar and the + (${js(one.all)})`);
    ok(await page.evaluate(() => !document.querySelector('.skf') && document.documentElement.scrollWidth <= innerWidth), 'no note floats and nothing scrolls sideways');
    ok(await page.evaluate(() => !document.activeElement?.closest('[data-sticky-layer]')), 'they take no focus as the page opens');
    /* A drag up. */
    let a = (await rs())[0]; let mid = null;
    await swipe(page, t, { x: a.x + 30, y: a.y + 24 }, { x: a.x + 30, y: a.y - 176 }, { hold: async () => { mid = await rect(tab(0)); await page.waitForTimeout(500); } });
    const during = writes.length; /* the write of the drop may already be out: what matters is what was sent before it */
    await page.waitForTimeout(700);
    let b = (await rs())[0];
    ok(mid && Math.abs(mid.y - (a.y - 200)) <= 2 && during <= 1 && same(b, { x: a.x, y: a.y - 200 }, 2) && writes.length === 1 && Object.keys(writes[0].body.set).join() === 'place', `a tab follows the finger up its edge, one PATCH after (${js(a)} to ${js(b)}, ${writes.length} writes)`);
    ok(await composer(page).count() === 0, 'the drag did not open it');
    /* To the other side. */
    await swipe(page, t, { x: b.x + 30, y: b.y + 24 }, { x: 60, y: b.y + 24 }); await page.waitForTimeout(700);
    const across = await rect(tab(0));
    ok(across.x === 0 && writes.length === 2 && writes[1].body?.set?.place?.x === 0 && !crossing(await rs()), `dragged across it lands on the other edge (${js(across)})`);
    /* A tap opens the sheet. */
    await tab(0).tap(); await page.waitForTimeout(700);
    ok(await page.locator('.v-sheet [data-sticky="composer"]').count() === 1 && await composer(page).locator('textarea').inputValue() === WORDS[0], 'a tap opens the note as the sheet');
    ok(await composer(page).locator('[data-sticky="keep"]').getAttribute('aria-label') === 'Take off the screen', 'the sheet says it is on the screen');
    await composer(page).locator('[data-sticky="close"]').tap(); await page.waitForTimeout(700);
    ok(await composer(page).count() === 0 && writes.length === 2 && same(await rect(tab(0)), across), 'closing it writes nothing and leaves the tab where it was');
    /* On a record: above its own bar; a swipe that starts on a tab moves the tab, the edge beside it is still Back. */
    await page.locator('.sh-content [data-row-id] .v-stretch').nth(2).evaluate(el => el.click()).catch(() => {}); await page.waitForTimeout(1200);
    const rec = pathOf(page); const two = await rs();
    ok(/\/(leads|clients|deals)\/[^/]+$/.test(rec) && !crossing(two) && two.every(r => r.y >= 0 && r.y + r.h <= 844), `on a record (${rec}) the tabs are there too, whole (${js(two.map(r => r?.y))})`);
    a = (await rs())[2]; let edge = null;
    await swipe(page, t, { x: 8, y: a.y + 24 }, { x: 240, y: a.y + 24 }, { hold: async () => { edge = await page.evaluate(() => document.querySelector('.sh-col')?.dataset.edgeBack || ''); } }); await page.waitForTimeout(900);
    b = (await rs())[2];
    ok(edge === '' && pathOf(page) === rec && b.x + b.w === w, `a swipe that starts on a tab moves it and is not Back (${edge || 'no Back'}, now at ${js(b)})`);
    const lone = await rs(); const free = [300, 360, 420, 480, 540, 600].find(y => !lone.some(r => r.x === 0 && y > r.y - 10 && y < r.y + r.h + 10));
    await swipe(page, t, { x: 8, y: free }, { x: 280, y: free }, { hold: async () => { edge = await page.evaluate(() => document.querySelector('.sh-col')?.dataset.edgeBack || ''); } }); await page.waitForTimeout(1000);
    ok(edge === 'dragging' && pathOf(page) !== rec, `the edge beside a tab is still Back (${edge || 'no Back'}, ${pathOf(page)})`);
    /* Hide and show, from the note's own menu. */
    const n = writes.length;
    await tab(1).tap(); await page.waitForTimeout(600); await composer(page).locator('.skc-menu button').first().tap(); await page.waitForTimeout(400);
    await page.getByRole('menuitem', { name: /^Hide notes/ }).first().tap().catch(() => {}); await page.waitForTimeout(700);
    const show = page.locator('[data-sticky="show"]');
    ok(await page.locator('[data-sticky="tab"]').count() === 0 && await show.count() === 1 && /3 notes hidden/.test(await show.getAttribute('aria-label')), 'Hide notes leaves one small tab that brings them back');
    await show.tap(); await page.waitForTimeout(500);
    ok(await page.locator('[data-sticky="tab"]').count() === 3 && writes.length === n, 'and it does, with nothing written');
    /* Off the screen from the sheet, then pinned again as it is made. */
    await tab(1).tap(); await page.waitForTimeout(600); await composer(page).locator('[data-sticky="keep"]').tap(); await page.waitForTimeout(500);
    ok(js(writes[n]?.body?.set) === '{"pinned":false}' && await composer(page).count() === 1, 'its pin takes it off the screen, the sheet stays open');
    await composer(page).locator('[data-sticky="close"]').tap(); await page.waitForTimeout(600);
    ok(await page.locator('[data-sticky="tab"]').count() === 2, 'and its tab is gone');
    await ctx.close();
    /* The pages with a button bar of their own: a record, a list being filled, the call room. */
    for (const [path, room] of [['/leads/L8'], ['/lists/LS1/fill'], ['/calls', true]]) {
      const c = await fresh(w, { stickies: [mk(0), mk(1)] });
      if (room) await c.page.addInitScript((x) => { try { localStorage.setItem('vz_call_session', x); } catch { /* none */ } }, js({ ids: ['L0', 'L1', 'L3'], idx: 0, stats: {}, logged: {}, startedAt: Date.now(), size: 3, mode: 'room' }));
      await go(c.page, path); await c.page.waitForTimeout(700);
      const got = await c.page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }; return { tabs: [...document.querySelectorAll('[data-sticky="tab"]')].map(r), bars: [...document.querySelectorAll('.sh-col .lay-footbar, .sh-col .sb-bar.is-open')].map(r).filter(b => b.h > 4 && b.y > innerHeight / 2) }; });
      ok(got.tabs.length === 2 && got.bars.length > 0 && !crossing(got.tabs) && !got.tabs.some(a2 => got.bars.some(b2 => crossing([a2, b2]))), `${room ? 'the call room' : path}: the tabs end above the page's own button bar (${js(got.tabs.map(x => Math.round(x.y + x.h)))}, the bar from ${js(got.bars.map(x => Math.round(x.y)))})`);
      await c.ctx.close();
    }
    /* Five tabs, a sixth refused. */
    const r = await fresh(w, { stickies: [0, 1, 2, 3, 4].map(i => mk(i)).concat(mk(5, { pinned: false })) });
    await go(r.page, '/stickies');
    const five = []; for (const e of await r.page.locator('[data-sticky="tab"]').all()) five.push(await rect(e));
    ok(five.length === 5 && !crossing(five), `five tabs in one corner stand apart (${five.map(x => x.y).join(' ')})`);
    await r.page.locator('.sh-content .v-lbar [data-seg="loose"]').tap(); await r.page.waitForTimeout(500);
    const why = await act(r.page, r.ctx, true, NID(5), 'Pin'); const said = await toastText(r.page);
    ok(!why && /Five is the most on screen/.test(said) && r.writes.length === 0 && await r.page.locator('[data-sticky="tab"]').count() === 5, `a sixth says so and changes nothing${why ? ` (${why})` : ''} (${said || 'no toast'})`);
    await r.ctx.close();
  }

  if (on('private')) {
    const SECRET = 'Only for Rob, the secret one';
    const { ctx, page } = await fresh(w, { stickies: [mk(0, { text: SECRET }), mk(1, { text: SECRET, place: { x: 0.2, y: 0.4, folded: true } })] });
    let reads = 0; page.on('request', (r) => { if (/\/api\/admin\/stickies/.test(r.url())) reads++; });
    const seen = () => page.evaluate((x) => ({ layer: document.querySelectorAll('.skl, .skf, .skt, [data-sticky], [data-sticky-layer], [data-sticky-note]').length, words: document.documentElement.innerHTML.includes(x) }), SECRET);
    await go(page, '/clients');
    ok((await seen()).layer > 0 && (await seen()).words, 'the notes are over the admin, so the checks below are looking');
    await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.skl, .skf, .skt')].every(e => e.getClientRects().length === 0)), 'print shows no note');
    await page.emulateMedia({ media: 'screen' });
    for (const [path, there] of [
      ['/admin/preview/portal/L12', '[data-preview-bar]'], ['/admin/preview/portal/L12?bare=1', '.pa-root[data-preview="true"]'], ['/admin/preview/planner/L12', '.pa-root, .pl-root, .pv-root, [data-preview-bar]'],
      ['/concepts/cncpTESTtoken0123456789abcdEF', '.cp-root, main'], ['/concepts/cncpTESTtoken0123456789abcdEF?present=1', '.cp-root, main'],
      ['/room', '.rm-root, .sh-root, main'], ['/app', '.ca-door, .pa-root'], ['/', 'footer'], ['/projects', 'footer'],
    ]) {
      reads = 0;
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForSelector(there, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(700);
      const up = await page.locator(there).count(); const s = await seen();
      const inner = await Promise.all(page.frames().slice(1).map(f => f.evaluate((x) => document.querySelectorAll('.skl, .skf, .skt, [data-sticky]').length + (document.documentElement.innerHTML.includes(x) ? 1 : 0), SECRET).catch(() => 0)));
      ok(up > 0 && s.layer === 0 && !s.words && !inner.some(Boolean) && reads === 0, `no note over ${path}, and it never asks for one (${up ? '' : 'the page did not load; '}${s.layer} parts, ${s.words ? 'its words are there' : 'no words'}, ${reads} reads)`);
    }
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
