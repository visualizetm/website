#!/usr/bin/env node
/* Google Calendar (the Google Calendar job) in a browser at 390 and 1280, against the audit fixtures:
 *   Settings, Emails: the panel in its states (Connected as, Check connection reading and writing nothing, the API not switched
 *   on with its step, Not set up with Connect off);
 *   the Calendar: Rob's other Google events as quiet read only rows (no menu, one control that opens Google, no write); New meeting
 *   from the page's more menu (a lead, one of the open times, a note, Book: one lead PATCH with the meeting and the slot check, no
 *   attendee anywhere); a meeting row's Invite <first name> opening its sheet (who and when) and only its confirm asking for the
 *   invite;
 *   the record's meeting card: Open in Google, Invite, No email on file, and the one line Retry when Google still owes it.
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/gcal-ui-test.mjs */
import { chromium } from 'playwright-core';
import { mockRoutes, leads } from './audit-fixtures.mjs';
import { openSection } from './audit-screens.mjs';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

/* The fixtures' booked lead (L8) has a meeting late today on Rob's Google Calendar, not invited; L9 owes Google its event; L10 has
   no email. */
const day = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const L = (id) => leads.find(l => l._id === id);
Object.assign(L('L8'), { stage: 'booked', meeting: { date: day(0), time: '22:00', type: 'call', location: '', gcal: { eventId: 'evt8', htmlLink: 'https://www.google.com/calendar/event?eid=evt8', meetUrl: 'https://meet.google.com/abc-defg-hij', invitedAt: '' } } });
Object.assign(L('L9'), { stage: 'booked', meeting: { date: day(0), time: '21:00', type: 'call', location: '', gcalPending: 'create' } });
Object.assign(L('L10'), { stage: 'booked', email: '', meeting: { date: day(0), time: '21:30', type: 'call', location: '', gcal: { eventId: 'evt10', htmlLink: 'https://www.google.com/calendar/event?eid=evt10', meetUrl: '', invitedAt: '' } } });

/* Task to Google (Calendar job): L9 has a timed task Google still owes its event, which the Tasks screen offers to Retry. */
L('L9').checklists = [{ id: 'ckL9', name: 'Tasks', templateId: '', items: [{ id: 'tkL9a', text: 'Drop off the proof', done: false, doneAt: '', due: new Date(Date.now() + 2 * 864e5).toISOString(), note: '', order: 0, pinned: false, remindAt: '', notifiedAt: '', source: 'manual', suggestionId: '', gcal: true, gcalEventId: '', gcalPending: 'create' }] }];

async function session(width, gcal = 'connected') {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page, { gcal });
  const writes = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\/admin\//.test(r.url())) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch { b = {}; } writes.push({ url: r.url(), method: r.method(), body: b }); } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const opened = []; await ctx.exposeFunction('__opened', (u) => opened.push(u));
  await page.addInitScript(() => { window.open = (u) => { window.__opened?.(String(u)); return null; }; });
  return { ctx, page, writes, errors, opened };
}
const wait = (p, ms = 500) => p.waitForTimeout(ms);
/* GCAL_SHOTS=<dir> also saves the screens the report names (Settings, the Calendar, New meeting, the Invite sheet, the record). */
const SHOTS = process.env.GCAL_SHOTS || '';
const shot = async (p, name, width) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/gcal-${name}-${width}.png` }).catch(() => {}); };

for (const width of [390, 1280]) {
  const phone = width < 768;
  console.log(`── ${width}px ──`);

  /* Settings, Emails: the panel's states. */
  for (const [state, want] of [['connected', /Connected as rob@visualize\.example/], ['api-off', /Calendar API is not switched on.*Enable/], ['not-configured', /GMAIL_CLIENT_ID/]]) {
    const S = await session(width, state); const p = S.page;
    await p.goto(`${BASE}/admin/settings/emails`, { waitUntil: 'networkidle' }); await wait(p, 700);
    const card = p.locator('[data-card="gcal"]');
    await card.scrollIntoViewIfNeeded().catch(() => {});
    if (state === 'connected') await shot(p, 'settings', width);
    ok(want.test(await card.innerText().catch(() => '')), `Settings shows ${state} (${(await card.locator('.gc-line').innerText().catch(() => '')).slice(0, 70)})`);
    if (state === 'connected') {
      S.writes.length = 0;
      await card.locator('.gc-check').click(); await wait(p, 600);
      ok(/Read 4 events in the next 7 days\. Nothing was written\./.test(await card.innerText()) && S.writes.every(w => w.body?.action === 'check'), 'Check connection reads and says nothing was written');
      ok(await card.locator('.gc-disconnect').count() === 1 && await card.locator('.gc-connect').count() === 0, 'connected: Check and Disconnect, no Connect');
    }
    if (state === 'not-configured') ok(await card.locator('.gc-connect').isDisabled(), 'not set up: Connect is off until the variables exist');
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
    await S.ctx.close();
  }

  /* The Calendar: Rob's Google events, New meeting, the meeting row's Invite. */
  {
    const S = await session(width); const p = S.page;
    await p.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' }); await wait(p, 900);
    if (!phone) { await p.getByRole('radio', { name: 'Agenda' }).click().catch(() => {}); await wait(p, 500); }
    const g = p.locator('[data-kind="google"]').filter({ hasText: 'Dentist' }).first();
    await g.scrollIntoViewIfNeeded().catch(() => {}); await shot(p, 'calendar', width);
    ok(await g.count() === 1, 'Rob\'s Dentist appointment shows as a Google Calendar row');
    ok(await g.locator('button[aria-haspopup]').count() === 0, 'a Google row has no menu: nothing on it writes');
    S.writes.length = 0;
    await g.locator('.v-stretch').click().catch(() => {}); await wait(p, 300);
    ok(S.opened.some(u => /eid=gDentist/.test(u)) && S.writes.length === 0, 'its one control opens it in Google, and nothing is written');

    /* Invite from the meeting row (L8, today at 22:00). */
    const row = p.locator('[data-kind="meeting"]').filter({ hasText: 'Lead Business 8' }).first();
    ok(await row.count() === 1, 'the booked meeting is on the Calendar');
    await row.locator('button[aria-haspopup]').click().catch(() => {}); await wait(p, 300);
    const items = await p.getByRole('menuitem').allInnerTexts();
    ok(items.some(t => /Open in Google/.test(t)) && items.some(t => /Invite Damian/.test(t)), `the meeting's menu: Open in Google and Invite Damian (${items.join(' | ')})`);
    S.writes.length = 0;
    await p.getByRole('menuitem', { name: /Invite Damian/ }).click().catch(() => {}); await wait(p, 500);
    const sheet = p.locator('.mg-invite-sheet');
    ok(await sheet.count() === 1 && /owner8@example\.com/.test(await sheet.innerText()) && S.writes.length === 0, 'Invite opens its sheet: who gets it and when, nothing sent yet');
    await shot(p, 'invite', width);
    await sheet.locator('.mg-invite-send').click(); await wait(p, 600);
    ok(S.writes.length === 1 && S.writes[0].body?.action === 'gcal-invite' && S.writes[0].body?.id === 'L8', `only the confirm asks for the invite, once (${JSON.stringify(S.writes.map(w => w.body))})`);

    /* New meeting. */
    if (phone) { await p.getByRole('button', { name: 'More', exact: true }).first().click(); }
    else { await p.locator('.v-section').getByRole('button', { name: 'More' }).first().click(); }
    await wait(p, 300);
    await p.getByRole('menuitem', { name: 'New meeting' }).click(); await wait(p, 500);
    await p.locator('[role="dialog"] input').first().fill('Lead Business 4'); await wait(p, 300);
    await p.locator('[role="dialog"] .v-lrow', { hasText: 'Lead Business 4' }).first().locator('.v-stretch, button').first().click(); await wait(p, 700);
    const ns = p.locator('.mg-new');
    ok(await ns.count() === 1 && await ns.locator('.mg-slot').count() >= 4, `New meeting offers Rob's open times (${await ns.locator('.mg-slot').count()})`);
    ok(await ns.locator('.mg-notchecked').count() === 0, 'connected: no Google not checked line');
    ok(await ns.locator('.mg-book').isDisabled(), 'Book waits for a time');
    await ns.locator('.mg-slot').nth(1).click();
    await ns.locator('textarea').fill('Bring the truck photos');
    await shot(p, 'new-meeting', width);
    S.writes.length = 0;
    await ns.locator('.mg-book').click(); await wait(p, 700);
    const w = S.writes.find(x => /call-leads/.test(x.url));
    ok(w && w.body?.id === 'L4' && /^\d{4}-\d{2}-\d{2}$/.test(w.body?.set?.meeting?.date || '') && /^\d{2}:\d{2}$/.test(w.body?.set?.meeting?.time || '') && w.body?.checkSlot === true, `Book is one lead PATCH with the meeting and the slot check (${JSON.stringify(w?.body).slice(0, 160)})`);
    ok(!/attendee/i.test(JSON.stringify(S.writes)), 'no attendee anywhere in it');
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
    await S.ctx.close();
  }

  /* New meeting with Google not checked: the quiet line. */
  {
    const S = await session(width, 'not-connected'); const p = S.page;
    await p.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' }); await wait(p, 900);
    ok(await p.locator('[data-kind="google"]').count() === 0, 'not connected: no Google rows');
    if (phone) await p.getByRole('button', { name: 'More', exact: true }).first().click(); else await p.locator('.v-section').getByRole('button', { name: 'More' }).first().click();
    await wait(p, 300); await p.getByRole('menuitem', { name: 'New meeting' }).click(); await wait(p, 500);
    await p.locator('[role="dialog"] input').first().fill('Lead Business 4'); await wait(p, 300);
    await p.locator('[role="dialog"] .v-lrow', { hasText: 'Lead Business 4' }).first().locator('.v-stretch, button').first().click(); await wait(p, 700);
    ok(/Google Calendar not checked/.test(await p.locator('.mg-new').innerText().catch(() => '')), 'Google not checked: one quiet line, the times still offered');
    await S.ctx.close();
  }

  /* Task to Google (Calendar job): the switch in each place a task is typed, on by default when connected, hidden when not; the
     Tasks screen's Retry on a task Google still owes. */
  for (const state of ['connected', 'not-connected']) {
    const S = await session(width, state); const p = S.page;
    await p.goto(`${BASE}/admin/clients/L9/tasks`, { waitUntil: 'networkidle' }); await wait(p, 900);
    const addBtn = p.getByRole('button', { name: /^Add task$/ }).first();
    if (await addBtn.count()) {
      await addBtn.click(); await wait(p, 600);
      const sw = p.locator('.tk-quick .tk-gcal');
      if (state === 'connected') {
        ok(await sw.count() === 1 && await sw.locator('input').isChecked(), 'the Tasks screen: Add to Google Calendar shows, on by default');
        await shot(p, 'task-add', width);
        await p.locator('.tk-quick').getByRole('textbox', { name: /Task/ }).fill('Call the printer'); S.writes.length = 0;
        await p.locator('.tk-quick-save').click(); await wait(p, 700);
        const items = S.writes.flatMap(w => (w.body?.set?.checklists || []).flatMap(l => l.items || []));
        const t = items.find(i => i.text === 'Call the printer');
        ok(!!t && t.gcal === true && !!t.due && !t.gcalEventId, `the add carries gcal true with its time and no event id (${JSON.stringify(t || {}).slice(0, 80)})`);
        ok(!S.writes.some(w => /googleapis|attendees/.test(JSON.stringify(w))), 'and no invitee rides on it');
      } else ok(await sw.count() === 0, 'Google not connected: no Add to Google Calendar switch');
      if (await p.locator('.tk-quick').count()) { await p.keyboard.press('Escape'); await wait(p, 400); }
    } else ok(false, 'the Tasks screen has an Add task button');
    if (state === 'connected') {
      /* On a phone the record's Tasks are an overview of lists; the row opens the list's step. */
      if (phone && await p.locator('.tk-gcal-owed').count() === 0) { await p.locator('.v-lrow', { hasText: 'Tasks' }).first().click(); await wait(p, 700); }
      const owed = p.locator('.tk-gcal-owed').first();
      ok(/Not on your Google Calendar yet/i.test(await owed.innerText().catch(() => '')) && await owed.locator('.tk-gcal-retry').count() === 1, 'a task Google still owes: the one line and Retry');
      await shot(p, 'task-retry', width);
      S.writes.length = 0;
      await owed.locator('.tk-gcal-retry').click(); await wait(p, 700);
      ok(S.writes.length === 1 && S.writes[0].body?.action === 'gcal-task-retry' && S.writes[0].body?.id === 'L9', 'Retry asks the server once, for that record');
      ok(await p.locator('.tk-gcal-owed').count() === 0, 'after it, the line is gone');
    }
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
    await S.ctx.close();
  }
  if (width < 768) {
    for (const state of ['connected', 'not-connected']) {
      const S = await session(width, state); const p = S.page;
      await p.goto(`${BASE}/admin/tasks`, { waitUntil: 'networkidle' }); await wait(p, 900);
      await p.locator('.sh-tabs .v-fab').click(); await wait(p, 700);
      const sw = p.locator('.tc-sheet .tc-gcal');
      if (state === 'connected') {
        ok(await sw.count() === 1 && await sw.locator('input').isChecked(), 'the Today composer: Add to Google Calendar, on by default');
        await shot(p, 'task-composer', width);
        await p.getByRole('textbox', { name: 'Task' }).fill('Send the proof');
        await p.locator('.tc-client').click(); await wait(p, 500);
        await p.locator('.ad-pick .v-lrow').first().click(); await wait(p, 600);
        await sw.locator('input').uncheck({ force: true }).catch(() => sw.click()); await wait(p, 200);
        S.writes.length = 0;
        await p.locator('.tc-sheet .v-sheet-ok').click(); await wait(p, 800);
        const t = S.writes.flatMap(w => (w.body?.set?.checklists || []).flatMap(l => l.items || [])).find(i => i.text === 'Send the proof');
        ok(!!t && t.gcal === false, 'switched off, the task is written without Google');
      } else ok(await sw.count() === 0 && await p.locator('.tc-sheet').count() === 1, 'Google not connected: the composer has no switch');
      ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
      await S.ctx.close();
    }
  }

  /* The record's meeting card. */
  for (const [id, label] of [['L8', 'on'], ['L9', 'pending'], ['L10', 'noemail']]) {
    const S = await session(width); const p = S.page;
    await p.goto(`${BASE}/admin/deals?open=${id}`, { waitUntil: 'networkidle' }); await wait(p, 900);
    await openSection(p, width, 'Meeting'); await wait(p, 600);
    const card = p.locator('.mg').first();
    if (label === 'on') {
      await card.scrollIntoViewIfNeeded().catch(() => {}); await shot(p, 'record', width);
      ok(await card.locator('.mg-open').count() === 1 && await card.locator('.mg-invite').count() === 1, 'the record: Open in Google and Invite Damian');
      S.writes.length = 0;
      await card.locator('.mg-open').click(); await wait(p, 300);
      ok(S.opened.some(u => /eid=evt8/.test(u)) && S.writes.length === 0, 'Open in Google opens the event and writes nothing');
      await card.locator('.mg-invite').click(); await wait(p, 400);
      ok(await p.locator('.mg-invite-sheet').count() === 1 && S.writes.length === 0, 'Invite opens the sheet first');
      await p.locator('.mg-invite-sheet').getByRole('button', { name: 'Not now' }).click(); await wait(p, 400);
      ok(S.writes.length === 0, 'Not now sends nothing');
    }
    if (label === 'pending') {
      ok(/Not on your Google Calendar yet\./.test(await card.innerText().catch(() => '')) && await card.locator('.mg-retry').count() === 1, 'a meeting Google still owes: the one line and Retry');
      S.writes.length = 0;
      await card.locator('.mg-retry').click(); await wait(p, 600);
      ok(S.writes.length === 1 && S.writes[0].body?.action === 'gcal-retry', 'Retry asks the server once');
      ok(await p.locator('.mg-retry').count() === 0 && await p.locator('.mg-open').count() >= 1, 'after it, the card shows the event');
    }
    if (label === 'noemail') ok(/No email on file/.test(await card.innerText().catch(() => '')) && await card.locator('.mg-invite').count() === 0, 'no email: no Invite button, and the card says so');
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
    await S.ctx.close();
  }
}
await browser.close();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nAll ${passes} Google Calendar checks pass in the browser.`);
process.exit(fails ? 1 : 0);
