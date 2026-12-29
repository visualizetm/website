#!/usr/bin/env node
/* Custom forms in a browser (custom forms job; docs/FORMS-CONTRACT.md, "Hooks for tests"), at 390 and 1280, both sides, against
 * the audit fixtures (scripts/audit-forms-fixtures.mjs through mockRoutes: the admin route and the door's form_* actions, one
 * stateful store per page):
 *   Rob     the record's Forms section (its tab on a computer, its row on a phone) with its form rows and the Open requests card;
 *           New form from a template into the builder with its question rows; Add a question's sheet of ten types; Send to
 *           {first name} showing the link buttons, with nothing posted to ?a=sent until one is used; one client's Requests (Open,
 *           All, Done), a row's sheet, Need more info asking for the question (Ask {first name}); Copy as prompt putting markdown
 *           with the business and a request title and no task id on the clipboard; every client's Requests at /requests.
 *   Client  Home's one next thing (Start, or Continue once it is begun) and the list behind it; the form screen restoring its draft, Add another
 *           change, "Send 2 changes to Rob" posting form_submit; Testimonials refusing a send without the consent box; the
 *           Project tab's Your requests with "I asked:" and a reply posting form_reply; Rob's preview with no Save, Send or
 *           reply control.
 *   Asks    (portal asks, [asks]) the form saves itself: one form_save after about a second and a half, the chip reads Saving then
 *           Saved, Done for now goes Home and her words are there when she comes back; an ask leads Home and opens on its own
 *           screen (the question, a textarea, Send to Rob), saves itself and sends with form_submit; a row reads 5 of 12 answered.
 * Each check names its hook; a missing hook is a FAIL line, never a crash, so the walk runs to the end and prints its counts.
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/forms-ui-test.mjs
 *   FORMS_SHOTS=<dir> also saves every step at deviceScaleFactor 2. */
import fs from 'fs';
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, PORTAL_TOKEN, PORTAL_RESOLVE } from './audit-fixtures.mjs';
import { formsStore, formsDoorHandler } from './audit-forms-fixtures.mjs';
import { needsOf, ownNeeds } from '../api/_lib/portalAccount.js';
import { openSection } from './audit-screens.mjs';
import { FIELD_TYPES } from '../src/shared/formFields.js';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const SHOTS = process.env.FORMS_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const until = (p, sel, t = 5000) => p.waitForSelector(sel, { timeout: t, state: 'attached' }).then(() => true).catch(() => false);
const text = (loc) => loc.first().innerText({ timeout: 1500 }).catch(() => '');
const count = (loc) => loc.count().catch(() => 0);
const click = (loc, t = 3000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const shot = async (p, name, width) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/forms-${name}-${width}.png` }).catch(() => {}); };
/* The fixtures' L11 is Damian Ortiz at Lead Business 11; the forms fixture's request rows name the client Lead, Business 11, so a
   first name check takes either. */

async function session(width, { client = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  const page = await ctx.newPage();
  page.setDefaultTimeout(2500); // a hook not built yet fails its check in seconds, never stalls the walk
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  /* Share resolves (so a share is a use of a link button), and nothing leaves for Messages. */
  await page.addInitScript(() => { navigator.share = async (d) => { window.__shared = d; }; navigator.canShare = () => true; });
  await mockRoutes(page);
  await appSignIn(page, client, BASE);
  const writes = []; const answers = [];
  page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\//.test(r.url())) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch { b = {}; } writes.push({ url: r.url(), method: r.method(), body: b }); } });
  page.on('response', async (r) => { if (r.request().method() === 'POST' && /\/api\/portal/.test(r.url())) { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; } answers.push({ action: b.action, status: r.status() }); } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, writes, answers, errors };
}
/* What needs them, as the door answers it: the server's own rule (needsOf in api/_lib/portalAccount.js) over the forms this page's store
   holds, read again at every load, so Home's next thing and the list behind it are never typed here. */
const needsOfStore = (store) => ownNeeds(needsOf({ _id: 'L12', portal: {} }, { forms: store.forms.filter(f => f.leadId === 'L12' && !f.deleted), drafts: store.responses.filter(r => r.leadId === 'L12' && r.draft) }));
async function withForms(page, store) {
  await page.route('**/api/portal**', async (r) => {
    const json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    const u = new URL(r.request().url());
    if (r.request().method() === 'GET') return u.searchParams.has('view') ? r.fallback() : json({ ...PORTAL_RESOLVE, needs: needsOfStore(store) });
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; }
    if (!String(b.action || '').startsWith('form_')) return r.fallback();
    const out = formsDoorHandler(store, b); return json(out.body, out.status);
  });
}
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const sentPosts = (writes) => writes.filter(w => /\/api\/admin\/forms/.test(w.url) && /[?&]a=sent\b/.test(w.url));
const doorPosts = (writes, action) => writes.filter(w => /\/api\/portal/.test(w.url) && w.body?.action === action);
/* A control by its words, whatever its role (a button, a link, a menu item, a radio). */
const control = (scope, name) => scope.getByRole('button', { name }).or(scope.getByRole('link', { name })).or(scope.getByRole('menuitem', { name })).or(scope.getByRole('radio', { name })).or(scope.getByRole('option', { name })).or(scope.getByRole('tab', { name }));

for (const width of [390, 1280]) {
  const phone = width < 768;
  console.log(`\n── ${width}px ──`);

  /* Rob: the record's Forms section, New form, the builder, Add a question, Send to {first name}. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/clients/L11'); await until(p, '.rc-head', 8000); await wait(p, 600);
    await openSection(p, width, 'Forms'); await wait(p, 700);
    const sec = p.locator('[data-forms="section"]');
    ok(await until(p, '[data-forms="section"]', 4000), `the record's Forms section (data-forms="section"), by its ${phone ? 'row' : 'tab'} [A]`);
    await shot(p, 'section', width);
    const rows = sec.locator('[data-form-row]');
    ok(await count(rows) >= 3 && await count(sec.locator('[data-form-row="FM11a"]')) === 1, `the section lists L11's forms (data-form-row, ${await count(rows)}) [A]`);
    ok(await count(p.locator('[data-forms="open-requests"]')) === 1, 'the Open requests card (data-forms="open-requests") on the record [B]');
    ok(/\b3\b/.test(await text(p.locator('[data-forms="open-requests"]'))), `the card counts L11's three open requests (${(await text(p.locator('[data-forms="open-requests"]'))).replace(/\s+/g, ' ').slice(0, 60)}) [B]`);

    /* New form from a template. */
    let landed = false;
    if (await click(control(await count(sec) ? sec : p, /^New form/i))) {
      await wait(p, 600);
      /* The pick is inside the open sheet: the record's own Website change request row sits behind it with the same words. */
      const picker = p.locator('[role="dialog"]').last();
      await click(control(await count(picker) ? picker : p, /Website change request/));
      landed = await until(p, '[data-forms="builder"]', 5000);
    }
    ok(landed, 'New form, then a template, lands in the builder (data-forms="builder") [A]');
    if (!landed) { await go(p, '/admin/clients/L11/forms/new?template=website-change'); await until(p, '[data-forms="builder"]', 5000); }
    const builder = p.locator('[data-forms="builder"]');
    await wait(p, 500); await shot(p, 'builder', width);
    /* A phone editor is an overview of rows, one step per row (docs/MOBILE-UI-GUIDE.md): the questions are the Questions step. */
    if (phone && !(await count(builder.locator('[data-question]')))) { await click(control(builder, /^Questions/)); await wait(p, 600); }
    ok(await count(builder.locator('[data-question]')) >= 4, `the builder shows the template's questions (data-question, ${await count(builder.locator('[data-question]'))} of 4) [A]`);

    /* Add a question: the type sheet with the ten types. */
    if (await click(control(p, /^Add a question/))) await wait(p, 500);
    const sheet = p.locator('[data-forms="type-sheet"]');
    const sheetText = await text(sheet);
    const types = FIELD_TYPES.filter(t => sheetText.includes(t.label)).length;
    ok(await count(sheet) === 1 && types === 11 && sheetText.includes('Section heading'), `Add a question opens the type sheet (data-forms="type-sheet") with the ten question types and Section heading (${types} of 11; portal asks, decision 5) [A]`);
    await shot(p, 'type-sheet', width);
    if (await count(sheet)) { await p.keyboard.press('Escape'); await wait(p, 400); }
    /* On a phone the Send card is on the overview: Back out of the Questions step first. */
    if (phone && await count(p.locator('.fb-step'))) { await click(control(p, /^Back$/)); await wait(p, 600); }

    /* Send to {first name}: the link buttons, and nothing marks it sent until one is used. */
    S.writes.length = 0;
    const sendBtn = control(p, /^Send to (Damian|Lead)\b/);
    const hasSend = await count(sendBtn) > 0;
    ok(hasSend, 'the builder has Send to {first name} [A]');
    if (hasSend) { await click(sendBtn); await wait(p, 600); }
    const linkButtons = p.locator('.ls-send');
    ok(await count(linkButtons) >= 1 && await count(p.locator('.ls-text')) >= 1, 'Send to {first name} shows the link buttons (LinkSend: Text it, Share, Copy) [A]');
    await shot(p, 'send', width);
    ok(await count(p.locator('.ls-send')) >= 1 && sentPosts(S.writes).length === 0, `nothing posts ?a=sent before a link button is used (${sentPosts(S.writes).length}) [A]`);
    if (await count(p.locator('.ls-share'))) await click(p.locator('.ls-share'));
    else { await p.locator('.ls-text').first().evaluate(a => a.addEventListener('click', e => e.preventDefault())).catch(() => {}); await click(p.locator('.ls-text')); }
    await wait(p, 700);
    const sent = sentPosts(S.writes);
    ok(sent.length === 1 && ['sms', 'share', 'email', 'copy'].includes(sent[0].body?.via), `a link button marks it sent once, with its channel (${JSON.stringify(sent.map(w => w.body))}) [A]`);
    ok(S.errors.length === 0, `no page errors on the record and the builder (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* Rob: one client's Requests, a row's sheet, Need more info, Copy as prompt. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/clients/L11/requests'); await until(p, '[data-forms="requests"]', 8000); await wait(p, 700);
    const scr = p.locator('[data-forms="requests"]');
    ok(await count(scr) === 1, 'one client\'s Requests at /clients/L11/requests (data-forms="requests") [B]');
    await shot(p, 'requests', width);
    const views = [];
    for (const v of ['Open', 'All', 'Done']) views.push(await count(scr.getByRole('radio', { name: new RegExp(`^${v}\\b`) })) === 1);
    ok(views.every(Boolean), `the views Open, All and Done (${views.map(Boolean).join(', ')}) [B]`);
    const openRows = await count(scr.locator('[data-request]'));
    ok(openRows === 3, `Open lists the three requests not done (data-request, ${openRows}) [B]`);
    if (await click(scr.getByRole('radio', { name: /^All\b/ }))) await wait(p, 400);
    const allRows = await count(scr.locator('[data-request]'));
    if (await click(scr.getByRole('radio', { name: /^Done\b/ }))) await wait(p, 400);
    const doneRows = await count(scr.locator('[data-request]'));
    ok(allRows === 4 && doneRows === 1, `All lists four and Done one (${allRows}, ${doneRows}) [B]`);
    if (await click(scr.getByRole('radio', { name: /^Open\b/ }))) await wait(p, 400);

    /* A row opens its sheet; Need more info asks for the question. */
    const row = scr.locator('[data-request="q111"]');
    if (await count(row.locator('.v-stretch'))) await click(row.locator('.v-stretch')); else await click(row);
    await wait(p, 600);
    const rs = p.locator('[data-forms="request-sheet"]');
    ok(await count(rs) === 1 && /Swap the hero photo/.test(await text(rs)), 'a row opens the request sheet (data-forms="request-sheet") with its request [B]');
    await shot(p, 'request-sheet', width);
    S.writes.length = 0;
    await click(control(await count(rs) ? rs : p, /^Need more info/));
    await wait(p, 500);
    const ask = control(p, /^Ask (Damian|Lead)\b/);
    ok(await count(ask) >= 1, 'choosing Need more info shows Ask {first name} [B]');
    ok(await count(ask) >= 1 && !S.writes.some(w => /a=request/.test(w.url)), 'and nothing is written before the question is asked [B]');
    await shot(p, 'need-info', width);
    const q = p.locator('[data-forms="request-sheet"] textarea, [role="dialog"] textarea').first();
    if (await count(q)) {
      await q.fill('Which photo of the van, the white one or the blue one?').catch(() => {});
      await click(ask); await wait(p, 600);
      const w = S.writes.find(x => /a=request/.test(x.url));
      ok(w && w.body?.status === 'need_info' && /van/.test(w.body?.question || '') && w.body?.requestId === 'q111', `Ask {first name} is one PATCH ?a=request with the question (${JSON.stringify(w?.body || null).slice(0, 120)}) [B]`);
    } else ok(false, 'Need more info has a box for the question [B]');
    if (await count(p.locator('[data-forms="request-sheet"]'))) { await p.keyboard.press('Escape'); await wait(p, 400); }

    /* Copy as prompt: on the screen, its more menu or the sheet. */
    let copied = await click(control(p, /^Copy as prompt/), 2000);
    if (!copied) { await click(p.getByRole('button', { name: 'More', exact: true })); await wait(p, 300); copied = await click(control(p, /^Copy as prompt/), 2000); }
    if (!copied) { if (await count(row.locator('.v-stretch'))) await click(row.locator('.v-stretch')); else await click(row); await wait(p, 500); copied = await click(control(p, /^Copy as prompt/), 2000); }
    await wait(p, 500);
    const clip = copied ? await p.evaluate(() => navigator.clipboard.readText()).catch(() => '') : '';
    ok(copied, 'Copy as prompt is on the Requests screen [B]');
    ok(/Business 11/.test(clip) && /(Swap the hero photo|Update the opening hours|Fix the map|Make the phone number)/.test(clip), `Copy as prompt puts the business and a request title on the clipboard (${clip.replace(/\s+/g, ' ').slice(0, 80)}) [B]`);
    ok(clip.length > 0 && !/\bfrq1\d\d\b/.test(clip) && !/taskId/i.test(clip), 'and no task id [B]');
    ok(clip.length > 0 && /^#{1,3} |\n- |\*\*/m.test(clip), 'as markdown (a heading, a list or bold) [B]');
    ok(S.errors.length === 0, `no page errors on Requests (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* Rob: every client's Requests. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/requests'); await until(p, '[data-forms="requests"]', 8000); await wait(p, 700);
    const scr = p.locator('[data-forms="requests"]');
    if (await click(scr.getByRole('radio', { name: /^All\b/ }))) await wait(p, 400);
    const n = await count(scr.locator('[data-request]'));
    ok(await count(scr) === 1 && n >= 6 && /Business 12/.test(await text(scr)), `/requests lists every client's (data-request, ${n} of 6, Business 12 among them) [B]`);
    await shot(p, 'requests-all', width);
    ok(S.errors.length === 0, `no page errors on every client's Requests (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* The client: Home's next thing and the list behind it, the form with its draft, Add another change, the send. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    const store = formsStore(); await withForms(p, store);
    await go(p, '/app'); await until(p, '[data-section="next"]', 8000); await wait(p, 600);
    const next = p.locator('[data-section="next"]');
    const n = needsOfStore(store).length;
    ok(await count(next) === 1 && await next.getAttribute('data-kind') === 'form' && await count(control(next, /^Continue$/)) === 1 && await count(control(next, /^Start$/)) === 0, `Home leads with one thing, the form due first, and Continue since it has a draft (${flat(await text(next)).slice(0, 90)}) [C]`);
    ok(n === 4 && new RegExp(`${n} things need you`).test(await text(p.locator('body'))) && /3 more things/.test(await text(next)), `the line under the greeting counts all ${n}, and the card leads to the other three [C]`);
    await shot(p, 'home', width);
    await click(next.locator('[data-action="more"]')); await until(p, '[data-page="needs"] [data-need]', 5000); await wait(p, 400);
    const rows = p.locator('[data-page="needs"] [data-need="form"]');
    const words = (await rows.allInnerTexts().catch(() => [])).map(flat);
    ok(words.length === 3 && words.some(w => /testimonial/i.test(w) && /\d+ questions/.test(w) && !/answered/.test(w)) && words.some(w => /5 of 12 answered/.test(w)), `the list has a row for each form: one not begun says its questions, one with a draft how far it is (${words.join(' | ')}) [C]`);
    await shot(p, 'needs', width);
    store.forms = store.forms.filter(f => f.id === 'FM12b');
    await go(p, '/app'); await until(p, '[data-section="next"]', 8000); await wait(p, 600);
    ok(await count(control(next, /^Start$/)) === 1, 'and a form nobody has begun leads with Start [C]');
    await click(control(next, /^Start$/)); await until(p, '[data-forms="form"]', 6000); await wait(p, 300);
    ok(new URL(p.url()).pathname === '/app/forms/FM12b', `which opens its own screen (${new URL(p.url()).pathname}) [C]`);
    await S.ctx.close();
  }
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;

    await go(p, '/app/forms/FM12a'); await until(p, '[data-forms="form"]', 8000); await wait(p, 700);
    const form = p.locator('[data-forms="form"]');
    ok(await count(form) === 1, 'the form screen (data-forms="form") at /forms/FM12a [C]');
    const values = await form.locator('textarea, input').evaluateAll(els => els.map(e => e.value)).catch(() => []);
    ok(values.includes('Bigger logo at the top'), 'the saved draft comes back [C]');
    ok(await count(form.locator('[data-group]')) === 1, `one change to start (data-group, ${await count(form.locator('[data-group]'))}) [C]`);
    await shot(p, 'form', width);
    await click(control(form, /^Add another change/)); await wait(p, 500);
    const g1 = form.locator('[data-group="1"]');
    ok(await count(form.locator('[data-group]')) === 2 && await count(g1) === 1, 'Add another change adds a second group (data-group="1") [C]');
    /* Fill the second change: its page and what should change. */
    if (await count(g1.locator('select'))) await g1.locator('select').first().selectOption({ label: 'About page' }).catch(() => {});
    else if (!(await click(control(g1, /^About page/), 1500))) await g1.locator('input[type="text"], input:not([type])').first().fill('About page').catch(() => {});
    await g1.locator('textarea').first().fill('Make the footer darker').catch(() => {});
    await wait(p, 300); await shot(p, 'form-two', width);
    const send = control(p, /^Send 2 changes to Rob$/);
    ok(await count(send) === 1, 'the send button reads "Send 2 changes to Rob" [C]');
    S.writes.length = 0;
    await click(send); await wait(p, 900);
    const sub = doorPosts(S.writes, 'form_submit');
    ok(sub.length === 1 && sub[0].body?.id === 'FM12a' && sub[0].body?.groups?.length === 2, `sending posts form_submit once with both changes (${JSON.stringify(sub.map(w => ({ id: w.body.id, groups: w.body.groups?.length })))}) [C]`);
    ok(S.answers.some(a => a.action === 'form_submit' && a.status === 200), 'and the door takes it [C]');
    await shot(p, 'form-sent', width);
    ok(S.errors.length === 0, `no page errors on the client's Home and form (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* The client: Testimonials refuses a send without the consent box. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await go(p, '/app/forms/FM12b'); await until(p, '[data-forms="form"]', 8000); await wait(p, 700);
    const form = p.locator('[data-forms="form"]');
    ok(/Okay to post this on the website\?/.test(await text(form)), 'Testimonials asks Okay to post this on the website? [C]');
    const g0 = form.locator('[data-group="0"]').or(form).first();
    await g0.locator('input[type="text"], input:not([type])').first().fill('J.R.').catch(() => {});
    await g0.locator('textarea').first().fill('The phone rings every day now.').catch(() => {});
    S.writes.length = 0;
    await click(control(p, /^Send/)); await wait(p, 800);
    const took = S.answers.some(a => a.action === 'form_submit' && a.status === 200);
    const flagged = await count(form.locator('[aria-invalid="true"], [role="alert"]')) > 0 || /(tick|check|needed|required|missing)/i.test(await text(form.locator('[role="alert"], .v-field-error, [data-missing]')));
    ok(await count(form) === 1 && !took, 'without the consent box the send does not go through [C]');
    ok(flagged, 'the page shows the consent as missing (aria-invalid or an alert) [C]');
    await shot(p, 'consent', width);
    ok(S.errors.length === 0, `no page errors on Testimonials (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* The client: Your requests in the Project tab, Rob asked:, a reply. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await go(p, '/app/project'); await until(p, '[data-forms="your-requests"]', 8000); await wait(p, 700);
    const yr = p.locator('[data-forms="your-requests"]');
    const yt = await text(yr);
    ok(await count(yr) === 1 && /Your requests/.test(yt), 'the Project tab shows Your requests (data-forms="your-requests") [C]');
    ok(/I asked:/.test(yt) && /dark navy/.test(yt), 'with "I asked:" (Rob speaks as I in their app) and his question [C]');
    await shot(p, 'your-requests', width);
    const item = yr.locator('[data-request="q121"]');
    ok(await count(item) === 1 && !/frq12/.test(await text(yr)), 'the request waiting on them (data-request="q121"), with no task id on the page [C]');
    if (!(await count(item.locator('textarea')))) { await click(control(await count(item) ? item : yr, /^(Answer|Reply)/)); await wait(p, 500); }
    const box = item.locator('textarea').or(p.locator('[role="dialog"] textarea')).first();
    await box.fill('The dark navy from the van').catch(() => {});
    S.writes.length = 0;
    const scope = (await count(p.locator('[role="dialog"]'))) ? p.locator('[role="dialog"]') : item;
    await click(control(scope, /^(Send|Reply|Answer)/)); await wait(p, 800);
    const rep = doorPosts(S.writes, 'form_reply');
    ok(rep.length === 1 && rep[0].body?.requestId === 'q121' && /navy/.test(rep[0].body?.text || '') && !('token' in (rep[0].body || {})), `a reply posts form_reply once, by ids, no token (${JSON.stringify(rep.map(w => w.body)).slice(0, 120)}) [C]`);
    await shot(p, 'reply', width);
    ok(S.errors.length === 0, `no page errors on the Project tab (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* Portal asks (docs/PORTAL-ASKS-DECISIONS.md, C9): the form saves itself. Typing posts one form_save after the shared debounce
     (about a second and a half, src/lib/useAutoSave.js), the chip says Saving then Saved, Done for now leaves, and the words are
     there when she comes back. The door's form_save is held back 600 ms here so Saving can be seen. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await p.route('**/api/portal**', async (r) => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; } if (r.request().method() === 'POST' && b.action === 'form_save') await new Promise(res => setTimeout(res, 600)); return r.fallback(); });
    await go(p, '/app/forms/FM12b'); await until(p, '[data-forms="form"]', 8000); await wait(p, 700);
    const form = p.locator('[data-forms="form"]');
    const chip = p.locator('[data-forms="save-chip"]');
    ok(await count(chip) === 1 && await chip.first().getAttribute('aria-live').catch(() => '') === 'polite', 'the save chip by the title (data-forms="save-chip"), a polite live region [asks]');
    ok(await count(control(p, /^Done for now$/)) === 1 && await count(control(p, /^Send to Rob$/)) === 1, 'the foot holds Done for now and Send to Rob [asks]');
    ok(await count(p.getByRole('button', { name: /Save and finish later/ })) === 0, 'no Save and finish later button: it saves itself [asks]');
    S.writes.length = 0;
    const TYPED = `The phone rings every day now (${width})`;
    await form.locator('textarea').first().fill(TYPED).catch(() => {});
    const seen = new Set(); const t0 = Date.now(); let firstSaveAt = 0;
    while (Date.now() - t0 < 4000) {
      seen.add((await chip.first().innerText({ timeout: 300 }).catch(() => '')).trim());
      if (!firstSaveAt && doorPosts(S.writes, 'form_save').length) firstSaveAt = Date.now() - t0;
      await wait(p, 60);
    }
    const saves = doorPosts(S.writes, 'form_save');
    ok(saves.length === 1 && saves[0].body?.id === 'FM12b' && JSON.stringify(saves[0].body?.groups || []).includes('rings every day'), `one form_save for the typing, with her words (${saves.length}) [asks]`);
    ok(firstSaveAt >= 1100 && firstSaveAt <= 2600, `after the debounce, about a second and a half (${firstSaveAt} ms) [asks]`);
    const texts = [...seen].filter(Boolean);
    ok(texts.some(x => /^Saving/.test(x)) && /^Saved/.test((await text(chip)).trim()) && texts.findIndex(x => /^Saving/.test(x)) < texts.findIndex(x => /^Saved/.test(x)), `the chip reads Saving, then Saved (${texts.join(' > ')}) [asks]`);
    await shot(p, 'autosave', width);
    await click(control(p, /^Done for now$/)); await wait(p, 900);
    ok(!/\/forms\//.test(new URL(p.url()).pathname), `Done for now goes Home (${new URL(p.url()).pathname}) [asks]`);
    await go(p, '/app/forms/FM12b'); await until(p, '[data-forms="form"]', 8000); await wait(p, 700);
    const back = await p.locator('[data-forms="form"] textarea').first().inputValue().catch(() => '');
    ok(back === TYPED, `she comes back and her words are there (${back.slice(0, 40)}) [asks]`);
    ok(S.errors.length === 0, `no page errors on the autosaving form (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* Portal asks: an ask leads Home when nothing has a day before it, and opens on its own screen: the question, one box that saves
     itself as she types, and Send to Rob. A form she has begun is a row with its answered line. What needs her, the list and every
     form action are the store's own answers (withForms). The ask's id is what the server makes, 24 hex characters. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    const Q = 'Do you want your MC number on the site?'; const ASK = 'a5c0de00000000000000a5c1';
    const store = formsStore(); const doc = (id) => store.forms.find(f => f.id === id);
    store.forms = [{ ...doc('FM12t'), dueAt: '', sentAt: new Date(Date.now() - 3600e3).toISOString() }, { ...doc('FM12q'), _id: ASK, id: ASK, title: Q, fields: [{ ...doc('FM12q').fields[0], id: 'a1', label: Q }], sentAt: new Date(Date.now() - 864e5).toISOString() }];
    await withForms(p, store);
    await go(p, '/app'); await until(p, '[data-section="next"]', 8000); await wait(p, 700);
    const next = p.locator('[data-section="next"]');
    ok(await count(next) === 1 && await next.getAttribute('data-kind') === 'ask' && (await text(next)).includes(Q) && await count(control(next, /^Answer it$/)) === 1, `the ask leads Home: the question itself and Answer it (${flat(await text(next)).slice(0, 90)}) [asks]`);
    await click(next.locator('[data-action="more"]')); await until(p, '[data-page="needs"] [data-need]', 5000); await wait(p, 400);
    const kinds = await p.locator('[data-page="needs"] [data-need]').evaluateAll(els => els.map(e => e.getAttribute('data-need')));
    ok(kinds.join(',') === 'ask,form', `the ask comes first, asked before the form was sent (${kinds.join(',')}) [asks]`);
    const row = p.locator('[data-page="needs"] [data-need="form"]');
    ok(await count(row) === 1 && /business questions/i.test(await text(row)) && /5 of 12 answered/.test(await text(row)), `the form row reads 5 of 12 answered (${flat(await text(row))}) [asks]`);
    await click(row); await until(p, '[data-forms="form"][data-form-id="FM12t"], [data-forms="form"]', 6000); await wait(p, 400);
    ok(new URL(p.url()).pathname === '/app/forms/FM12t' && /5 of 12 answered/.test(await text(p.locator('[data-forms="form"]'))), 'and a tap keeps going where she was [asks]');
    await go(p, '/app'); await until(p, '[data-section="next"]', 8000); await wait(p, 500);
    await click(control(next, /^Answer it$/)); await until(p, '[data-forms="ask"]', 6000); await wait(p, 500);
    const ask = p.locator(`[data-forms="ask"][data-form-id="${ASK}"]`);
    ok(new URL(p.url()).pathname === `/app/ask/${ASK}` && await count(ask) === 1 && (await text(ask)).includes(Q) && !/Rob needs/.test(await text(ask)), 'Answer it opens the ask on its own screen, its question the heading [asks]');
    ok(await count(ask.locator('textarea')) === 1 && await count(control(p, /^Send to Rob$/)) === 1, 'with a textarea and Send to Rob [asks]');
    await shot(p, 'ask', width);
    S.writes.length = 0;
    const ANS = `Yes, show MC 123456 (${width})`;
    await ask.locator('textarea').first().fill(ANS).catch(() => {});
    await wait(p, 900);
    ok(doorPosts(S.writes, 'form_save').length === 0, 'nothing saved before the debounce [asks]');
    await wait(p, 1700);
    const saves = doorPosts(S.writes, 'form_save').filter(w => w.body?.id === ASK);
    ok(saves.length === 1 && saves[0].body?.groups?.[0]?.a1 === ANS, `the ask's answer saves itself, once, under its field id (${saves.length}) [asks]`);
    await click(control(p, /^Send to Rob$/)); await wait(p, 900);
    const sub = doorPosts(S.writes, 'form_submit').filter(w => w.body?.id === ASK);
    ok(sub.length === 1 && sub[0].body?.groups?.[0]?.a1 === ANS, 'Send to Rob posts form_submit with her answer [asks]');
    ok(await count(p.locator('[data-forms="ask"]')) === 0 && /Back to Home/.test(await text(p.locator('body'))), 'then the Done screen, with the way Home [asks]');
    ok(S.errors.length === 0, `no page errors on the ask (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }

  /* Rob's preview: the client's form, no Save, Send or reply control. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/admin/preview/forms/FM12a'); await until(p, '[data-forms="form"]', 8000); await wait(p, 700);
    const form = p.locator('[data-forms="form"]');
    const drawn = await count(form) === 1 && /Which page\?/.test(await text(form));
    ok(drawn, "Rob's preview draws the client's form (data-forms=\"form\") [C]");
    const writeControls = await count(p.getByRole('button', { name: /^(Save|Send)\b|Save and finish later|^Reply|^Answer|^Add another/ }));
    ok(drawn && writeControls === 0, `the preview has no Save, Send or reply control (${writeControls}) [C]`);
    S.writes.length = 0; await wait(p, 300);
    ok(drawn && S.writes.filter(w => /\/api\/portal/.test(w.url)).length === 0, 'and posts nothing to the door [C]');
    await shot(p, 'preview', width);
    ok(S.errors.length === 0, `no page errors on the preview (${S.errors.join('; ').slice(0, 120)})`);
    await S.ctx.close();
  }
}
await browser.close();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nAll ${passes} custom forms checks pass in the browser.`);
process.exit(fails ? 1 : 0);
