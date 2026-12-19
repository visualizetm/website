#!/usr/bin/env node
/* The Responses page in a browser (portal asks, part 6; docs/PORTAL-ASKS-DECISIONS.md C7, C8 and C9), at 390 and 1280, on the
 * audit fixtures (scripts/audit-fixtures.mjs through mockRoutes) with the forms route's three new calls answered here, so the
 * rows are exactly the C7 shape and every write is counted:
 *   GET   /api/admin/forms?a=responses&lead=L11   five rows: a sent form (new), a team answer (seen), a draft (In progress, 2 of
 *                                                 5), an ask waiting on them, an answered ask (new)
 *   PATCH /api/admin/forms?a=seen                 recorded, the row stamped
 *   POST  /api/admin/forms?a=ask                  recorded, a form answered
 * What it walks: the record's Responses row (a row on a phone, a tab on a computer) into /clients/L11/responses; the meta line,
 * the search, ListBar's three views with their counts (All 5, New 2, Not sent yet 2) and each view's rows; flat rows newest
 * first with the unseen dot on the two new ones; the draft read In progress with 2 of 5 answered and the ask Waiting on them;
 * the Filter sheet (Form, Business, Who) narrowing to one business; a search that finds an answer's words and one with no
 * results naming the search; a row's detail (beside the list on a computer, its own screen on a phone) with each question and
 * answer, Copy as prompt and Download CSV; opening a row posts ?a=seen once and its dot clears; the Ask field posting ?a=ask
 * once and nothing else; the empty state, the error state and Retry; Back from the page to the record.
 * Data hooks only from C9: [data-responses="page"], [data-response-row][data-id], data-unseen="1", [data-responses="detail"],
 * [data-forms="ask-field"], [data-forms="responses-row"].
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/responses-ui-test.mjs
 *   RESP_SHOTS=<dir> also saves every step. */
import { openSection } from './audit-screens.mjs';
import fs from 'fs';
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const SHOTS = process.env.RESP_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const until = (p, sel, t = 6000) => p.waitForSelector(sel, { timeout: t, state: 'attached' }).then(() => true).catch(() => false);
const text = (loc) => loc.first().innerText({ timeout: 1500 }).catch(() => '');
const count = (loc) => loc.count().catch(() => 0);
const click = (loc, t = 3000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const shot = async (p, name, width) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/responses-${name}-${width}.png` }).catch(() => {}); };
const control = (scope, name) => scope.getByRole('button', { name }).or(scope.getByRole('link', { name })).or(scope.getByRole('tab', { name })).or(scope.getByRole('radio', { name })).or(scope.getByRole('checkbox', { name })).or(scope.getByRole('option', { name })).or(scope.getByRole('menuitem', { name }));
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});

/* The rows, as GET ?a=responses answers them (C7), newest first. */
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const ans = (fieldId, label, value, type = 'short', group = 0) => ({ fieldId, label, type, group, value });
const ROWS = () => [
  { id: 'R1', responseId: 'R1', formId: 'F1', title: 'Business questions', kind: 'form', mode: 'collect', bizId: 'L11', business: 'Lead Business 11', who: 'client', whoName: 'Damian', status: 'sent', answered: 3, total: 12, at: hoursAgo(1), seenAt: '',
    answers: [ans('q2', 'Business name, exactly as it should show on the site', 'Ortiz Hauling LLC'), ans('q3', 'How long have you been running?', 'Since 2015'), ans('q5', 'Where do you run?', 'Ohio and Indiana')] },
  { id: 'ask-F4', responseId: '', formId: 'F4', title: 'What hours does dispatch answer the phone?', kind: 'ask', mode: 'collect', bizId: 'L11', business: 'Lead Business 11', who: 'client', whoName: 'Damian', status: 'waiting', answered: 0, total: 1, at: hoursAgo(2), seenAt: '', answers: [] },
  { id: 'R3', responseId: 'R3', formId: 'F3', title: 'Testimonials', kind: 'form', mode: 'collect', bizId: 'L15', business: 'Thomas Trucking', who: 'client', whoName: 'Damian', status: 'progress', answered: 2, total: 5, at: hoursAgo(3), seenAt: '',
    answers: [ans('q1', 'Name or initials to show', 'J.R.'), ans('q2', 'What changed for you?', 'Loads on time', 'long')] },
  { id: 'R5', responseId: 'R5', formId: 'F5', title: 'Do you want your MC number on the site?', kind: 'ask', mode: 'collect', bizId: 'L11', business: 'Lead Business 11', who: 'client', whoName: 'Damian', status: 'sent', answered: 1, total: 1, at: hoursAgo(5), seenAt: '',
    answers: [ans('a1', 'Do you want your MC number on the site?', 'Yes, MC 123456', 'long')] },
  { id: 'R2', responseId: 'R2', formId: 'F3', title: 'Testimonials', kind: 'form', mode: 'collect', bizId: 'L15', business: 'Thomas Trucking', who: 'team', whoName: 'Dana Ruiz', status: 'sent', answered: 2, total: 5, at: hoursAgo(26), seenAt: hoursAgo(20),
    answers: [ans('q1', 'Name or initials to show', 'Dana'), ans('q2', 'What changed for you?', 'Quick quotes', 'long')] },
];
const FORMS = [{ id: 'F1', title: 'Business questions', kind: 'form' }, { id: 'F3', title: 'Testimonials', kind: 'form' }, { id: 'F4', title: 'What hours does dispatch answer the phone?', kind: 'ask' }, { id: 'F5', title: 'Do you want your MC number on the site?', kind: 'ask' }];
const BIZ = [{ id: 'L11', name: 'Lead Business 11' }, { id: 'L15', name: 'Thomas Trucking' }];

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, { mode = 'rows' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  const page = await ctx.newPage();
  page.setDefaultTimeout(2500);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await mockRoutes(page);
  const state = { rows: ROWS(), reads: 0, seen: [], asks: [], failFirst: mode === 'error' };
  await page.route('**/api/admin/forms**', async (r) => {
    const u = new URL(r.request().url()); const a = u.searchParams.get('a'); const m = r.request().method();
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; }
    const json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (m === 'GET' && a === 'responses') {
      state.reads++;
      if (state.failFirst) { state.failFirst = false; return json({ error: 'down' }, 500); }
      if (mode === 'empty') return json({ rows: [], forms: [], businesses: [{ id: 'L11', name: 'Lead Business 11' }] });
      return json({ rows: state.rows, forms: FORMS, businesses: BIZ });
    }
    if (m === 'PATCH' && a === 'seen') { state.seen.push(b); const row = state.rows.find(x => x.responseId && x.responseId === b.responseId); if (row) row.seenAt = new Date().toISOString(); return json({ ok: true }); }
    if (m === 'POST' && a === 'ask') { state.asks.push(b); return json({ form: { id: 'FNEW', kind: 'ask', mode: 'collect', title: String(b.question || '').slice(0, 80), status: 'sent', sentVia: 'app' } }); }
    return r.fallback();
  });
  const writes = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\//.test(r.url())) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch { b = {}; } writes.push({ url: r.url(), method: r.method(), body: b }); } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, state, writes, errors };
}
const rowsOn = (p) => p.locator('[data-responses="page"] [data-response-row]');
const idsOn = (p) => rowsOn(p).evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.getAttribute('data-id')));
const viewControl = (p, name) => control(p.locator('[data-responses="page"]'), name);

for (const width of [390, 1280]) {
  const phone = width < 768;
  console.log(`\n# ${width}px`);

  /* The record's Responses row into the page, and Back to the record. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/clients/L11'); await until(p, '.rc-head', 8000); await wait(p, 600);
    await openSection(p, width, 'Forms'); await wait(p, 700); // the row lives in the Forms section: its tab on a computer, its row on a phone
    const entry = p.locator('[data-forms="responses-row"]');
    const any = await count(entry) ? entry : control(p, /^Responses/);
    ok(await count(any) >= 1, `the record has its Responses ${phone ? 'row' : 'entry'} (data-forms="responses-row") [entry]`);
    await click(any); await until(p, '[data-responses="page"]', 8000); await wait(p, 600);
    ok(/\/clients\/L11\/responses$/.test(new URL(p.url()).pathname), `it opens /clients/L11/responses (${new URL(p.url()).pathname}) [entry]`);
    await shot(p, 'page', width);
    await p.goBack().catch(() => {}); await wait(p, 900);
    ok(/\/clients\/L11$/.test(new URL(p.url()).pathname), `Back from the page lands on the record (${new URL(p.url()).pathname}) [entry]`);
    ok(S.errors.length === 0, `no page errors on the way in (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* The list: meta line, search, the three views and their counts, flat rows newest first, the dots, the statuses. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/clients/L11/responses'); await until(p, '[data-responses="page"] [data-response-row]', 8000); await wait(p, 700);
    const page = p.locator('[data-responses="page"]');
    const all = await text(page);
    ok(await count(page) === 1, 'the Responses page (data-responses="page") [list]');
    ok(await count(page.locator('[data-forms="ask-field"]')) === 1 && await count(control(page.locator('[data-forms="ask-field"]'), /^Ask them$/)) === 1, 'the Ask field sits at the top with Ask them [list]');
    ok(await count(page.getByRole('searchbox').or(page.locator('input[type="search"], input[inputmode="search"]'))) >= 1, 'a search field (the kit\'s ListSearch) [list]');
    ok(/All\s*5/.test(all) && /New\s*2/.test(all) && /Not sent yet\s*2/.test(all), `the views with their counts: All 5, New 2, Not sent yet 2 (${(all.match(/(All|New|Not sent yet)\s*\d+/g) || []).join(', ')}) [list]`);
    ok(await count(control(page, /^Filter/)) === 1, 'one Filter button [list]');
    const ids = await idsOn(p);
    ok(JSON.stringify(ids) === JSON.stringify(['R1', 'ask-F4', 'R3', 'R5', 'R2']), `flat rows, newest first (${ids.join(',')}) [list]`);
    const unseen = await page.locator('[data-response-row][data-unseen="1"]').evaluateAll(els => els.map(e => e.getAttribute('data-id')));
    ok(unseen.sort().join(',') === 'R1,R5', `the unseen dot on the two new answers only (${unseen.join(',')}) [list]`);
    const draft = page.locator('[data-response-row][data-id="R3"]');
    ok(/In progress/.test(await text(draft)) && /2 of 5/.test(await text(draft)), `a draft shows In progress with its count (${(await text(draft)).replace(/\s+/g, ' ').slice(0, 80)}) [list]`);
    ok(/Waiting on them/.test(await text(page.locator('[data-response-row][data-id="ask-F4"]'))), 'an ask with no answer shows Waiting on them [list]');
    ok(/Sent/.test(await text(page.locator('[data-response-row][data-id="R1"]'))) && /Thomas Trucking/.test(await text(page.locator('[data-response-row][data-id="R2"]'))) && /Dana Ruiz/.test(await text(page.locator('[data-response-row][data-id="R2"]'))), 'a row names its status, its business and who [list]');
    const rb = await page.locator('[data-response-row]').first().boundingBox().catch(() => null);
    ok(rb && rb.height >= 44, `a row is a 44px target or more (${rb ? Math.round(rb.height) : 0}) [list]`);
    await shot(p, 'list', width);
    await click(viewControl(p, /^Not sent yet/)); await wait(p, 600);
    ok((await idsOn(p)).sort().join(',') === 'R3,ask-F4', `Not sent yet: the draft and the waiting ask (${(await idsOn(p)).join(',')}) [list]`);
    await click(viewControl(p, /^New/)); await wait(p, 600);
    ok((await idsOn(p)).sort().join(',') === 'R1,R5', `New: the two not opened yet (${(await idsOn(p)).join(',')}) [list]`);
    await click(viewControl(p, /^All/)); await wait(p, 600);
    ok((await idsOn(p)).length === 5, 'All again: five rows [list]');

    /* the Filter sheet: Form, Business, Who */
    await click(control(page, /^Filter/)); await wait(p, 700);
    const sheet = p.locator('.v-sheet, [role="dialog"]').last();
    const st = await text(sheet);
    ok(await count(sheet) >= 1 && /Form/.test(st) && /Business/.test(st) && /Who/.test(st), 'Filter opens its sheet with Form, Business and Who [filter]');
    ok(/Them/.test(st) && /Team/.test(st), 'Who offers Them and Team [filter]');
    await shot(p, 'filter', width);
    await click(control(sheet, /Thomas Trucking/)); await wait(p, 400);
    if (await count(p.locator('.v-sheet, [role="dialog"]'))) { if (!(await click(control(sheet, /^(Done|Show|Apply|See)/), 1500))) await p.keyboard.press('Escape'); }
    await wait(p, 700);
    const narrowed = await idsOn(p);
    ok(narrowed.sort().join(',') === 'R2,R3', `Business Thomas Trucking leaves its two rows (${narrowed.join(',')}) [filter]`);
    const fname = `${await control(page, /^Filter/).first().getAttribute('aria-label').catch(() => '') || ''} ${await text(control(page, /^Filter/))}`;
    ok(/Filter\D*1/.test(fname), `the Filter button counts what is on, its name or its text (${fname.trim()}) [filter]`);
    await go(p, '/admin/clients/L11/responses'); await until(p, '[data-responses="page"] [data-response-row]', 8000); await wait(p, 700);

    /* search: an answer's words find their row; nonsense finds nothing and the page says so */
    const search = p.locator('[data-responses="page"]').getByRole('searchbox').or(p.locator('[data-responses="page"] input[type="search"], [data-responses="page"] input[inputmode="search"]')).first();
    await search.fill('Indiana').catch(() => {}); await wait(p, 700);
    ok(JSON.stringify(await idsOn(p)) === JSON.stringify(['R1']), `the search reads answer text: Indiana finds the trucking answers (${(await idsOn(p)).join(',')}) [search]`);
    await search.fill('zqxv nothing like it').catch(() => {}); await wait(p, 700);
    const noRes = await text(p.locator('[data-responses="page"]'));
    ok((await idsOn(p)).length === 0 && /zqxv nothing like it/.test(noRes), 'a search with no results shows none and names the search [search]');
    await shot(p, 'no-results', width);
    await search.fill('').catch(() => {}); await wait(p, 600);
    ok((await idsOn(p)).length === 5, 'clearing the search brings every row back [search]');

    /* the detail, seen, Copy as prompt, Download CSV */
    S.writes.length = 0;
    const r1 = p.locator('[data-responses="page"] [data-response-row][data-id="R1"]');
    await click(r1.locator('button.v-stretch, .v-stretch').or(r1.getByRole('button')).first()); await until(p, '[data-responses="detail"]', 5000); await wait(p, 700);
    const detail = p.locator('[data-responses="detail"]');
    const dt = await text(detail);
    ok(await count(detail) === 1 && /Where do you run\?/.test(dt) && /Ohio and Indiana/.test(dt) && /Since 2015/.test(dt), 'the detail: each question and its answer [detail]');
    ok(await count(control(detail, /^Copy as prompt$/).or(control(p, /^Copy as prompt$/))) >= 1 && await count(control(p, /^Download CSV\b/)) >= 1, 'Copy as prompt and Download CSV [detail]');
    if (phone) ok(!(await rowsOn(p).first().isVisible().catch(() => false)), 'on a phone the detail is its own screen [detail]');
    else ok(await rowsOn(p).first().isVisible().catch(() => false) && ((await detail.boundingBox().catch(() => null))?.x || 0) > ((await rowsOn(p).first().boundingBox().catch(() => null))?.x || 0), 'on a computer the detail sits to the right of the list [detail]');
    await shot(p, 'detail', width);
    await wait(p, 400);
    const seenPosts = S.writes.filter(w => /\/api\/admin\/forms/.test(w.url) && /[?&]a=seen\b/.test(w.url));
    ok(seenPosts.length === 1 && seenPosts[0].method === 'PATCH' && seenPosts[0].body?.responseId === 'R1', `opening it posts ?a=seen once for R1 (${JSON.stringify(seenPosts.map(w => w.body))}) [seen]`);
    await click(control(p, /^Copy as prompt$/)); await wait(p, 500);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(/Where do you run\?/.test(clip) && /Ohio and Indiana/.test(clip) && !/responseId|seenAt|bizId/.test(clip), `Copy as prompt puts the questions and answers on the clipboard, nothing internal (${clip.length} characters) [detail]`);
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await click(control(p, /^Download CSV\b/));
    const file = await dl;
    let csv = ''; try { const fp = file ? await file.path() : ''; csv = fp ? fs.readFileSync(fp, 'utf8') : ''; } catch { csv = ''; }
    ok(file && /\.csv$/.test(file.suggestedFilename()) && /Ohio and Indiana/.test(csv), `Download CSV saves a .csv of the list (${file ? file.suggestedFilename() : 'no download'}) [detail]`);
    if (phone) { await click(control(p, /^Back$/)); await wait(p, 800); if (!(await rowsOn(p).count())) { await p.goBack().catch(() => {}); await wait(p, 800); } }
    else await wait(p, 300);
    ok(await count(p.locator('[data-responses="page"] [data-response-row][data-id="R1"]')) === 1 && await count(p.locator('[data-responses="page"] [data-response-row][data-id="R1"][data-unseen="1"]')) === 0, 'the dot clears once it is opened [seen]');
    ok(await count(p.locator('[data-responses="page"] [data-response-row][data-id="R5"][data-unseen="1"]')) === 1, 'the other new one keeps its dot [seen]');

    /* the Ask field: one POST ?a=ask with the lead and the question, nothing else */
    S.writes.length = 0;
    const field = p.locator('[data-forms="ask-field"]');
    await field.locator('textarea, input').first().fill('Which trucks should be in the photos?').catch(() => {});
    await click(control(field, /^Ask them$/)); await wait(p, 900);
    const askPosts = S.writes.filter(w => /\/api\/admin\/forms/.test(w.url) && /[?&]a=ask\b/.test(w.url));
    ok(askPosts.length === 1 && askPosts[0].body?.leadId === 'L11' && askPosts[0].body?.question === 'Which trucks should be in the photos?', `Ask them posts ?a=ask once with the lead and the question (${JSON.stringify(askPosts.map(w => w.body))}) [ask]`);
    ok(!S.writes.some(w => /a=sent\b|\/email\/|send: ?true/.test(w.url + JSON.stringify(w.body))), 'and nothing is sent or marked sent beside it [ask]');
    ok(S.errors.length === 0 && !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `no page errors and no sideways scroll (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* The empty state, and the error state with Retry. */
  {
    const S = await session(width, { mode: 'empty' }); const p = S.page;
    await go(p, '/admin/clients/L11/responses'); await until(p, '[data-responses="page"]', 8000); await wait(p, 900);
    const t = await text(p.locator('[data-responses="page"]'));
    ok(await count(rowsOn(p)) === 0 && t.trim().length > 0 && await count(p.locator('[data-responses="page"] [data-forms="ask-field"]')) === 1, 'no responses yet: one empty line, the Ask field still there [states]');
    await shot(p, 'empty', width);
    await S.ctx.close();
  }
  {
    const S = await session(width, { mode: 'error' }); const p = S.page;
    await go(p, '/admin/clients/L11/responses'); await until(p, '[data-responses="page"]', 8000); await wait(p, 900);
    const retry = control(p, /^(Retry|Try again)$/);
    ok(await count(retry) >= 1 && await count(rowsOn(p)) === 0, 'a failed read shows the error with Retry [states]');
    await shot(p, 'error', width);
    await click(retry); await until(p, '[data-responses="page"] [data-response-row]', 6000); await wait(p, 600);
    ok(await count(rowsOn(p)) === 5 && S.state.reads >= 2, `Retry reads again and the rows come (${await count(rowsOn(p))}) [states]`);
    await S.ctx.close();
  }
}
await browser.close();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nAll ${passes} Responses checks pass in the browser.`);
process.exit(fails ? 1 : 0);
