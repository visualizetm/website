/* Money and tasks in a browser (prompt 3 of 3, milestones 1 and 2) at 390 and 1280 against the mock routes.
 *   Invoices: the sections and chips, Draft a reminder (a draft through email/send, no stamp), Mark paid on a project line (the patches
 *   carry exactly the line fields the Stripe webhook writes: status, ledgerId, paidAt), a deal line opens the deal instead.
 *   Home: Income opens Invoices on Paid 30 days, Outstanding on Past due, MRR Clients on retainers, the Ask rate tile, the Drafts card.
 *   Overview: Unpaid opens Invoices. Projects: the Unpaid chip.
 *   Tasks: Home and the Tasks page draw the shared row, the chips and the client search, New task from the quick add (a client, the due
 *   chips, the reminder on) and Start calling.
 * Run: AUDIT_BASE=http://127.0.0.1:4331 PW_CHROME=/opt/pw-browsers/chromium node scripts/money-ui-test.mjs */
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const WIDTHS = (process.env.AUDIT_WIDTHS || '390,1280').split(',').map(Number);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const rel = (page) => page.url().replace(BASE, '').replace(/^\/admin/, '') || '/';

async function open(w, path, { storage = {}, mock = {} } = {}) {
  const phone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  const page = await ctx.newPage();
  await page.addInitScript((st) => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* fine */ } }, storage);
  await mockRoutes(page, { session: true, ...mock });
  const writes = []; const posts = [];
  const body = (r) => { try { return JSON.parse(r.request().postData() || 'null'); } catch { return null; } };
  const ok200 = (r, data) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  await page.route('**/api/admin/call-leads**', (r) => { if (r.request().method() === 'GET') return r.fallback(); writes.push({ api: 'lead', ...body(r) }); return ok200(r, { ok: true, item: {} }); });
  await page.route('**/api/admin/projects**', (r) => { if (r.request().method() === 'GET') return r.fallback(); writes.push({ api: 'project', ...body(r) }); return ok200(r, { ok: true, item: {} }); });
  await page.route('**/api/admin/email/send**', (r) => { posts.push({ url: 'send', body: body(r) }); return ok200(r, { ok: true, draft: true, logId: 'EL-new' }); });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  return { ctx, page, writes, posts };
}

for (const w of WIDTHS) {
  console.log(`\n[${w}px]`);
  /* Invoices. */
  {
    const { ctx, page, writes, posts } = await open(w, '/admin/invoices');
    /* Less Clutter: one segment (Unpaid, Past due, Paid, each with its count), Plans behind Filter, flat rows. A phone's rows carry no button:
       the two actions are a swipe each and both are in the row's menu. A computer (desktop job, Part 5) has three totals that are the views, over a
       table whose rows show their one action; the rest is in the row's menu. */
    const phoneI = w < 768; const row = phoneI ? '.iv-row' : '.iv-tr'; const view = (id) => page.locator(phoneI ? `.iv-page [data-seg="${id}"]` : `.iv-page [data-box="${id}"]`);
    await page.waitForSelector(row, { timeout: 10000 });
    const segsI = phoneI ? (await page.locator('.iv-page [role="radiogroup"] [role="radio"]').allInnerTexts()).map(x => x.replace(/\s*\d+$/, '').trim()) : await page.locator('.iv-page .v-fbar-box').evaluateAll(els => els.map(e => ({ unpaid: 'Unpaid', 'past-due': 'Past due', paid30: 'Paid' })[e.dataset.box]));
    ok(segsI.join() === 'Unpaid,Past due,Paid' && (phoneI || await page.locator('.iv-page [data-seg]').count() === 0) && await page.locator('.iv-page .v-chip').count() === 0, `one set of views, Unpaid, Past due, Paid, and no chip wall (${segsI.join()})`);
    ok(await page.locator(row).first().evaluate(e => getComputedStyle(e).borderTopLeftRadius === '0px'), 'the rows are flat (no card)');
    if (phoneI) ok(await page.locator('.iv-row .v-btn').count() === 0 && await page.locator('.v-fbar').count() === 0, 'a phone row carries no button, and the totals are a computer\'s');
    else {
      const tot = (await page.locator('.iv-page .v-fbar-box').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim());
      ok(tot.length === 3 && tot.every(x => /\$[\d,]+/.test(x)), `a computer shows three totals (${tot.join(', ')})`);
      ok(await page.locator(row).evaluateAll(els => els.every(e => { const b = e.querySelectorAll('.iv-pay, .iv-open'); return b.length === 1 && getComputedStyle(b[0]).opacity === '1'; })), 'a row shows its one action, with no hover');
    }
    ok(phoneI ? (await page.locator('.iv-sec').count()) >= 1 && await page.locator('.iv-sec--past-due').count() === 1 : await page.locator('.iv-tr.is-past-due').count() > 0, 'past due bills are there, a section of their own on a phone (the fixtures have late lines)');
    ok(/day[s]? late/.test(await page.locator(phoneI ? '.iv-sec--past-due .iv-line' : '.iv-tr.is-past-due .iv-stand').first().textContent()), 'a past due row says how many days late');
    await view('past-due').click(); await page.waitForTimeout(300);
    ok(rel(page).includes('chip=past-due') && (phoneI ? await page.locator('.iv-sec--past-due').count() === 1 && await page.locator('.iv-sec').count() === 1 : await page.locator(row).count() > 0 && await page.locator(row).count() === await page.locator('.iv-tr.is-past-due').count()), 'Past due shows those alone and keeps the view in the link');
    /* Draft a reminder. */
    const menuOf = (r) => r.locator('button[aria-label$="invoice actions"]');
    await menuOf(page.locator(row).first()).click(); await page.waitForTimeout(350); await page.getByRole('menuitem', { name: 'Draft a reminder' }).click();
    await page.waitForTimeout(600);
    const rem = posts.find(p => p.url === 'send');
    ok(rem && rem.body.templateId === 'invoice_past_due' && rem.body.invoiceId && rem.body.recordId && !rem.body.approvedAt && !rem.body.send, `Draft a reminder writes a draft through email/send, no stamp (${rem && rem.body.templateId})`);
    await page.waitForTimeout(300);
    if (await page.locator('.v-sheet').count()) await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    /* Mark paid on a project line. */
    const payRow = page.locator(phoneI ? '.iv-row.is-past-due[data-src="project"]' : '.iv-tr.is-past-due.is-project').first();
    if (await payRow.count()) {
      const n0 = writes.length;
      if (phoneI) { await payRow.locator('.iv-menu button').click(); await page.waitForTimeout(350); await page.getByRole('menuitem', { name: 'Mark paid' }).click(); } else await payRow.locator('.iv-pay').click();
      await page.waitForTimeout(700);
      const pw = writes.slice(n0).find(x => x.api === 'project'); const lw = writes.slice(n0).find(x => x.api === 'lead');
      const line = (pw?.set?.invoices || []).find(i => i.status === 'paid' && i.ledgerId);
      ok(!!line && !!line.paidAt && !('note' in line && line.note) , `Mark paid writes the line paid with a ledger id and a paid time (${JSON.stringify(line && { status: line.status, ledgerId: !!line.ledgerId, paidAt: !!line.paidAt })})`);
      const entry = (lw?.set?.purchases || []).find(p => p.id === line?.ledgerId);
      ok(!!entry && entry.amount > 0 && entry.projectId && Object.keys(entry).every(k => ['id', 'label', 'amount', 'at', 'notes', 'source', 'projectId'].includes(k)), `and one ledger entry on the client with the webhook's keys (${entry && Object.keys(entry).join(',')})`);
    } else ok(false, 'no project line among the past due rows');
    /* A deal line opens the deal. */
    const dealRow = page.locator(phoneI ? '.iv-row[data-src="deal"]' : '.iv-tr.is-deal').first();
    if (await dealRow.count() && phoneI) { await dealRow.locator('.iv-menu button').click(); await page.waitForTimeout(350); const its = await page.getByRole('menuitem').allInnerTexts(); ok(!its.some(x => /Mark paid/.test(x)) && its.some(x => /Open the deal/.test(x)), `a deal line has no Mark paid in its menu (${its.join(', ')})`); await page.keyboard.press('Escape'); }
    else ok(await dealRow.count() === 0 || await dealRow.locator('.iv-pay').count() === 0, 'a deal line has no Mark paid (its first payment is the conversion)');
    await ctx.close();
  }
  /* The numbers' taps: they sit on Analytics now (its own page, one level in from Home). */
  {
    const { ctx, page } = await open(w, '/admin/analytics', { storage: { vz_call_last_session: { askRate: 50, asked: 4, booked: 2, startedAt: 1 } } });
    await page.waitForSelector('[data-kpi="income"]', { timeout: 10000 });
    await page.locator('[data-kpi="outstanding"]').click(); await page.waitForTimeout(600);
    ok(rel(page) === '/invoices?chip=past-due', `Outstanding opens Invoices on Past due (${rel(page)})`);
    ok(await page.locator(w < 768 ? '.iv-page [data-seg="past-due"][aria-checked="true"]' : '.iv-page [data-box="past-due"][aria-pressed="true"]').count() === 1, 'and Past due is the view chosen');
    await page.goBack(); await page.waitForSelector('[data-kpi="income"]', { timeout: 10000 });
    await page.locator('[data-kpi="income"]').click(); await page.waitForTimeout(600);
    ok(rel(page) === '/invoices?chip=paid30', `Income opens Invoices on Paid 30 days (${rel(page)})`);
    if (w < 768) {
      /* A phone's Analytics is one column (Less Clutter): the collected number, what is owed, six months of bars, four rows. MRR and the ask rate stay a computer's tiles. */
      await page.goBack(); await page.waitForSelector('[data-kpi="income"]', { timeout: 10000 });
      const rowsA = await page.locator('[data-card="rows"] [data-kpi]').evaluateAll(els => els.map(e => e.getAttribute('data-kpi')));
      ok(rowsA.join() === 'clients,calls,meetings,tasks' && await page.locator('[data-kpi="mrr"], [data-kpi="askRate"]').count() === 0, `a phone shows four rows: clients gained, calls made, meetings held, tasks done (${rowsA.join()})`);
      ok(await page.locator('[data-card="income"] .v-sr-only li, [data-card="income"] .v-empty').count() >= 1 && (await page.locator('[data-card="income"] .v-sr-only li').count() === 6 || await page.locator('[data-card="income"] .v-empty').count() === 1), 'and the last six months as bars (or says there were no payments)');
      await page.locator('[data-kpi="calls"]').click(); await page.waitForTimeout(600);
      ok(/^\/calls/.test(rel(page)), `Calls made opens the Pipeline tab (${rel(page)})`);
    } else {
      await page.goBack(); await page.waitForSelector('[data-kpi="mrr"]', { timeout: 10000 });
      await page.locator('[data-kpi="mrr"]').click(); await page.waitForTimeout(600);
      ok(rel(page) === '/clients?filter=retainer', `MRR opens Clients on retainers (${rel(page)})`);
      await page.goBack(); await page.waitForSelector('[data-kpi="askRate"]', { timeout: 10000 });
      ok((await page.locator('[data-kpi="askRate"]').textContent()).includes('50%'), 'the Ask rate tile shows the last session (50%)');
      await page.locator('[data-kpi="askRate"]').click(); await page.waitForTimeout(600);
      ok(/^\/calls/.test(rel(page)), `and opens the calls side (${rel(page)})`);
    }
    await ctx.close();
  }
  /* Overview and Projects. */
  {
    const { ctx, page } = await open(w, '/admin/overview');
    await page.waitForSelector('[data-stat="unpaid"]', { timeout: 10000 });
    await page.locator('[data-stat="unpaid"]').click(); await page.waitForTimeout(600);
    ok(rel(page) === '/invoices', `Overview's Unpaid opens Invoices (${rel(page)})`);
    await ctx.close();
    const p2 = await open(w, '/admin/projects');
    /* Less Clutter: one segment (Open, Retainers, Done) and a Filter button; the stages, Unpaid, Overdue and the archived ones are in the Filter sheet. */
    await p2.page.waitForSelector('.pj-bar', { timeout: 10000 });
    const segsP = (await p2.page.locator('.pj-bar [role="radio"]').allInnerTexts()).map(x => x.replace(/\s*\d+$/, '').trim());
    ok(segsP.join() === 'Open,Retainers,Done' && await p2.page.locator('.pj-shell .v-chip').count() === 0, `Projects has one segment, Open, Retainers, Done, and no chip wall (${segsP.join()})`);
    /* The open jobs are a board by stage on a computer (desktop job, Part 5). */
    const all = await p2.page.locator('.pj-card, .pj-bcard, .v-table tbody tr').count();
    await p2.page.locator('.pj-bar .v-lbar-filter').click(); await p2.page.waitForTimeout(450);
    const opts = await p2.page.locator('.v-fsheet [data-opt]').evaluateAll(els => els.map(e => e.getAttribute('data-opt')));
    ok(opts.includes('only:unpaid') && opts.includes('only:overdue') && opts.includes('more:archived') && opts.some(o => o.startsWith('stage:')), `the Filter sheet holds Unpaid, Overdue, the stages and the archived ones (${opts.join(', ')})`);
    await p2.page.locator('[data-opt="only:unpaid"]').click(); await p2.page.waitForTimeout(200);
    const showP = (await p2.page.locator('.v-fsheet-show').textContent()).trim();
    await p2.page.locator('.v-fsheet-show').click(); await p2.page.waitForTimeout(450);
    const after = await p2.page.locator('.pj-card, .pj-bcard, .v-table tbody tr').count();
    ok(after <= all && (after ? showP === `Show ${after} projects` : showP === 'No projects match') && /Filter, 1/.test(await p2.page.locator('.pj-bar .v-lbar-filter').getAttribute('aria-label')), `Unpaid narrows the list, the sheet says how many and the button says one filter is on (${all} then ${after}, "${showP}")`);
    await p2.ctx.close();
  }
  /* The shared row on Home and Tasks. */
  {
    const { ctx, page } = await open(w, '/admin');
    await page.waitForSelector('.nh-row.tr-row', { timeout: 10000 });
    ok(await page.locator('.nh-row.tr-row .v-rcheck').count() >= 1 && await page.locator('.nh-row.tr-row .tr-title').count() >= 1, 'Home draws its rows with the shared TaskRow (check, title)');
    const homeTitle = (await page.locator('.nh-row.tr-row .tr-title').first().textContent()).trim();
    await ctx.close();
    const t = await open(w, '/admin/tasks');
    /* Less Clutter: on a phone the rows are flat (the list variant under hairlines), the five chips are one Filter sheet behind the top bar's
       Filter, and the client search is the shell's Search. A computer keeps the card rows, the chips and the search above its queue. */
    const phoneT = w < 768;
    const rowSel = phoneT ? '.nu-row.tr-row--list' : '.tr-row--card';
    await t.page.waitForSelector(rowSel, { timeout: 10000 });
    ok(await t.page.locator(`${rowSel} .v-rcheck`).count() >= 1, 'the Tasks page draws the same row (a round check)');
    ok((await t.page.locator('.nu-group').allTextContents()).join('|').includes('Coming up'), 'the sections read Today, Coming up, Overdue');
    const before = await t.page.locator(rowSel).count();
    if (phoneT) {
      ok(await t.page.locator('.nu-chip').count() === 0 && await t.page.locator('.tr-row--card').count() === 0 && await t.page.locator('.nu-sec').count() >= 3, 'no chip wall and no card rows on a phone; the three sections are there');
      ok(await t.page.locator(`${rowSel} .v-rcheck`).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }), 'a check keeps its 44px target');
      await t.page.locator('.sh-top [data-action="filter"]').click(); await t.page.waitForTimeout(450);
      ok(await t.page.locator('.v-fsheet [data-opt^="show:"]').count() === 5, 'the Filter sheet holds the five choices');
      await t.page.locator('[data-opt="show:calls"]').click(); await t.page.waitForTimeout(250);
      const show = (await t.page.locator('.v-fsheet-show').textContent()).trim();
      await t.page.locator('.v-fsheet-show').click(); await t.page.waitForTimeout(450);
      const afterCalls = await t.page.locator(rowSel).count();
      ok(afterCalls <= before && (afterCalls ? show === `Show ${afterCalls} tasks` : show === 'No tasks match'), `Calls narrows the rows and the sheet's button says how many (${before} then ${afterCalls}, "${show}")`);
      ok(/1 on/.test(await t.page.locator('.sh-top [data-action="filter"]').getAttribute('aria-label')), 'the Filter button says one filter is on');
      await t.page.locator('.sh-top [data-action="filter"]').click(); await t.page.waitForTimeout(450);
      await t.page.locator('.v-fsheet-clear').click(); await t.page.waitForTimeout(200);
      await t.page.locator('.v-fsheet-show').click(); await t.page.waitForTimeout(450);
      ok(await t.page.locator(rowSel).count() === before, 'Clear brings every row back');
    } else {
      ok(await t.page.locator('.nu-chip').count() === 5 && await t.page.locator('.nu-sec').count() >= 3, 'five chips and the Today, Coming up and Overdue sections');
      await t.page.locator('.nu-chip--calls').click(); await t.page.waitForTimeout(300);
      const afterCalls = await t.page.locator(rowSel).count();
      ok(afterCalls <= before && afterCalls >= 0, `the Calls chip narrows the rows (${before} then ${afterCalls})`);
      await t.page.locator('.nu-chip--all').click();
      const search = t.page.getByPlaceholder('Search clients', { exact: true }).first(); // the queue's own field, not the top bar's Search clients, leads, docs, tasks
      await search.fill('zzzz-nobody'); await t.page.waitForTimeout(300);
      ok(await t.page.locator(rowSel).count() === 0 && /No tasks|nothing|No results|matches/i.test(await t.page.locator('.nu-list').textContent()), 'a client search with no match says so');
    }
    ok(homeTitle.length > 0, 'Home\'s first row has a title');
    await t.ctx.close();
  }
  /* New task from the quick add; Start calling. */
  {
    /* The + is contextual on a phone (Less Clutter): Home's opens the short menu, so that is where the phone walk starts; a computer's quick add is one menu on every page. */
    const { ctx, page, writes } = await open(w, w < 768 ? '/admin' : '/admin/tasks');
    await page.waitForSelector(w < 768 ? '.hm-rows' : '.tr-row--card', { timeout: 10000 });
    if (w < 768) await page.locator('.sh-tabs .v-fab').click(); else await page.getByRole('button', { name: 'Quick add' }).first().click().catch(() => {});
    const items = await page.getByRole('menuitem').allTextContents();
    ok(items.some(t => /Start calling/.test(t)) && !items.some(t => /Log a call/.test(t)), `the quick add says Start calling (${items.join(', ').slice(0, 120)})`);
    ok(items.some(t => /New task/.test(t)), 'and offers New task');
    await page.getByRole('menuitem', { name: 'New task' }).click(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: /Lead Business 3|Auto Detail|Philly/ }).first().click().catch(async () => { await page.locator('.ad-pick .v-lrow').first().click(); });
    await page.waitForSelector('.ts-sheet', { timeout: 5000 });
    ok((await page.locator('.ts-sheet').textContent()).includes('New task') && await page.locator('.ts-when').count() === 1, 'the New task sheet opens with the due chips');
    ok(/Tomorrow 9 AM/.test(await page.locator('.ts-when').textContent()) && /Next Monday/.test(await page.locator('.ts-when').textContent()) && /Pick/.test(await page.locator('.ts-when').textContent()), 'chips: Tomorrow 9 AM, Next Monday, Pick');
    ok(await page.locator('.ts-date').count() === 0, 'the raw date input stays hidden until Pick');
    await page.getByRole('textbox', { name: 'Label' }).fill('Drop off the proof');
    await page.locator('.ts-sheet .v-sheet-foot .v-btn').last().click(); await page.waitForTimeout(800);
    const w1 = writes.find(x => x.api === 'lead' && x.set?.checklists);
    const task = (w1?.set?.checklists || []).flatMap(l => l.items).find(i => i.text === 'Drop off the proof');
    const due = task && new Date(task.due);
    ok(!!task && Number(due.toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' })) === 9 && due.getTime() > Date.now() && !!task.remindAt, `the task is written through the checklists: due tomorrow 9:00 with the reminder on (${task && task.due})`);
    await ctx.close();
  }
  /* The Today tab's + (Less Clutter): one composer, the field focused, Tomorrow 9 AM chosen, a client before the check enables, the same checklists write. */
  if (w < 768) {
    const { ctx, page, writes } = await open(w, '/admin/tasks');
    await page.waitForSelector('.nu-sec', { timeout: 10000 });
    await page.locator('.sh-tabs .v-fab').click(); await page.waitForTimeout(600);
    ok(await page.locator('.tc-sheet').count() === 1 && await page.getByRole('menuitem').count() === 0, 'the + on Today opens the composer, not a menu');
    ok(await page.evaluate(() => document.activeElement?.closest('.tc-text') !== null && document.activeElement?.tagName === 'INPUT'), 'the task field has the focus (the keyboard is up)');
    ok(await page.locator('.tc-sheet [data-when="tomorrow9"]').getAttribute('aria-pressed') === 'true', 'Tomorrow 9 AM is chosen to start');
    ok(await page.locator('.tc-sheet .v-sheet-ok').isDisabled(), 'the check is off with no words and no client');
    await page.getByRole('textbox', { name: 'Task' }).fill('Send the proof');
    ok(await page.locator('.tc-sheet .v-sheet-ok').isDisabled(), 'and still off until a client is picked');
    await page.locator('.tc-client').click(); await page.waitForTimeout(500);
    await page.locator('.ad-pick .v-lrow').first().click(); await page.waitForTimeout(600);
    ok(await page.locator('.tc-sheet').count() === 1 && await page.getByRole('textbox', { name: 'Task' }).inputValue() === 'Send the proof', 'picking a client comes back to the composer with the words kept');
    ok(await page.locator('.tc-client').getAttribute('aria-pressed') === 'true', 'the client chip names who it is for');
    await page.locator('.tc-sheet .v-sheet-ok').click(); await page.waitForTimeout(800);
    const w2 = writes.find(x => x.api === 'lead' && x.set?.checklists);
    const t2 = (w2?.set?.checklists || []).flatMap(l => l.items).find(i => i.text === 'Send the proof');
    const d2 = t2 && new Date(t2.due);
    ok(!!t2 && Number(d2.toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' })) === 9 && d2.getTime() > Date.now() && t2.remindAt === t2.due, `one checklists write: due tomorrow 9:00 with the reminder at the time (${t2 && t2.due})`);
    ok(await page.locator('.tc-sheet').count() === 0, 'and the composer closes');
    await ctx.close();
  }
}
await browser.close();
console.log(`\nmoney-ui-test: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
