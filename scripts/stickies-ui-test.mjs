#!/usr/bin/env node
/* Sticky notes in a browser against the audit fixtures (stickies job), at 390 and 1280 on the audits' pinned clock
 * (scripts/audit-clock.mjs: today at 15:00 UTC, so L8's 4:30 PM New York meeting is still ahead).
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/stickies-ui-test.mjs
 * Per width:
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
 * A step that cannot run (a control missing) fails with what was missing: nothing here is skipped quietly. */
import './audit-clock.mjs';
import { chromium } from 'playwright-core';
import { clockInit } from './audit-clock.mjs';
import { mockRoutes, leads as FIXTURE_LEADS, stickyMeetingAt } from './audit-fixtures.mjs';
import { openSection } from './audit-screens.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const WIDTHS = (process.env.AUDIT_WIDTHS || '390,1280').split(',').map(Number);
const L8_AT = stickyMeetingAt(FIXTURE_LEADS[8].meeting);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('ok  ', m); } else { fails++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

async function fresh(w, opts = {}) {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block' });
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

for (const w of WIDTHS) {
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
    const { ctx, page, writes, phone } = await fresh(w);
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
    const undo = page.getByRole('button', { name: /^Undo/ }).first();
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

await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
