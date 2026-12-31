#!/usr/bin/env node
/* The test client in a browser (desktop job, Part 7), at 390 and 1440 on the REAL handlers over the sample accounts (portal-serve.mjs):
 *   make      the record's menu, its confirm (Cancel writes nothing), one PATCH, the record on Clients with its Test client pill;
 *             a second record is refused before a request, one with real work by the server's own words, and a client with a job is
 *             never offered it
 *   box       the last thing on Clients, dashed, once, in cards, in the table and over a filter; Open it and Back; See their app opens the
 *             preview in a new tab with their name on it
 *   fresh     Start fresh behind its confirm, one PATCH, twelve posts again
 *   numbers   every word on Clients, Home, Today, Invoices, Quotes, Analytics and the other lists, sidebar and badges included, is the
 *             same with the test client there as before there was one
 *   search    it is found, and says Test client
 *   off       behind its confirm, one PATCH, a plain lead again and no box
 * Nothing is pushed or sent by any of it, and only the test client's action writes.
 *   npx vite build && PW_CHROME=/opt/pw-browsers/chromium node scripts/test-client-ui-test.mjs
 *   TC_DIST=<dist> another build, TC_ONLY=390 one width, TC_SHOTS=<dir> saves the screens, AUDIT_VERBOSE=1 prints every check */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { startPortalServer, clockInit } from './portal-serve.mjs';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const widths = process.env.TC_ONLY ? process.env.TC_ONLY.split(',').map(Number) : [390, 1440];
const SHOTS = process.env.TC_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let passes = 0; let fails = 0;
const ok = (c, m, got) => { if (c) { passes++; if (process.env.AUDIT_VERBOSE) console.log('ok  ', m); } else { fails++; console.log('FAIL', m, got === undefined ? '' : `: ${JSON.stringify(got)}`.slice(0, 700)); } };

const ID = 'be57c1e00000000000000001'; const OTHER = 'be57c1e00000000000000002'; const BUSY = 'be57c1e00000000000000003';
const lead = (_id, business, x = {}) => ({ _id, business, stage: 'lead', status: 'new', source: 'manual', askFor: 'Pat Sample', phone: '', email: '', notes: '', deleted: false, priority: 'warm', callStatus: 'not-called', createdAt: new Date('2026-12-01T15:00:00Z'), updatedAt: new Date('2026-12-01T15:00:00Z'), ...x });
/* What is there with and without the test client: a lead of Rob's own, one with a quote, and that quote. */
const others = () => ({
  leads: [lead(OTHER, 'Plain Lead Cafe', { phone: '(302) 555 0151' }), lead(BUSY, 'Quoted Lead Florist', { phone: '(302) 555 0152' })],
  quotes: [{ _id: 'be57c1e000000000000000a1', leadId: BUSY, number: 'Q-1001', business: 'Quoted Lead Florist', person: 'Pat Sample', status: 'sent', sentAt: '2026-12-20T15:00:00.000Z', lines: [{ id: 'l1', kind: 'custom', label: 'A sign', qty: 1, unit: 120 }], deleted: false, createdAt: '2026-12-20T15:00:00.000Z', updatedAt: '2026-12-20T15:00:00.000Z' }],
});
const PAGES = ['/clients', '', '/tasks', '/invoices', '/quotes', '/analytics', '/deals', '/projects', '/orders', '/calendar', '/overview', '/pipeline', '/calls', '/calls?section=leads', '/concepts', '/reviews', '/landing'];

const server = await startPortalServer({ dist: process.env.TC_DIST || 'dist', api: process.env.TC_API || 'api' });
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const one = (id) => server.stores.call_leads.find(l => String(l._id) === id);
const madePosts = () => server.stores.posts.filter(p => String(p.leadId) === ID);

async function visit(width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, isMobile: width < 768, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => { const pic = /^\/test-client\/post-\d+\.png$/.exec(new URL(r.request().url()).pathname); return pic ? r.fulfill({ path: `public${pic[0]}` }) : r.abort(); }); // its pictures are this build's own files, on the app's address
  await ctx.addInitScript(clockInit); await ctx.addCookies([server.cookieFor('rob')]);
  await ctx.addInitScript(() => { try { localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  return { ctx, page, errs };
}
const settled = async (page) => { await page.waitForFunction(() => document.querySelector('.aa-main') && !document.querySelector('.aa-main .v-skel, .aa-main [aria-busy="true"]'), null, { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(350); };
const go = async (page, rel) => { await page.goto(`${server.base}/admin${rel}`); await settled(page); };
const at = (page) => new URL(page.url()).pathname.replace(/^\/admin/, '');
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
/* Every word on a page but the box itself. */
const words = (page) => page.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('.cl-test, style, script, .v-toast').forEach(e => e.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); });
async function numbers(width) { const v = await visit(width); const out = {}; for (const p of PAGES) { await go(v.page, p); out[p] = await words(v.page); } await v.ctx.close(); return { out, errs: v.errs }; }
/* What the app sent since `n`: the writes, and the test client's action beside them. */
const sent = (n) => server.requests().slice(n).filter(r => r.api && r.method !== 'GET').map(r => `${r.method} ${r.path} ${r.action}`.trim());
const PATCHED = ['PATCH /api/admin/call-leads test-reset'];
const menu = async (page, label) => { await page.locator('.rc-head-actions').getByRole('button', { name: 'More actions' }).click(); return page.getByRole('menuitem', { name: label, exact: true }); };
const dialog = (page) => page.getByRole('dialog').last();
const toast = (page, re) => page.locator('.v-toast').filter({ hasText: re }).first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);

for (const width of widths) {
  const w = `[${width}]`; const phone = width < 768; const T = (m) => `${w} ${m}`;
  server.reset(); const add = others(); server.stores.call_leads.push(...add.leads); server.stores.quotes = add.quotes;
  const before = await numbers(width);
  ok(before.errs.length === 0, T('the pages open with no error before there is a test client'), before.errs);
  server.stores.call_leads.push(lead(ID, 'Sample Bakery', { phone: '(302) 555 0199', email: 'sample@example.com' }));

  const { ctx, page, errs } = await visit(width);
  /* ── Make ── */
  await go(page, '/clients');
  ok(await page.locator('.cl-test').count() === 0, T('no box while there is no test client'));
  await go(page, `/leads/${ID}`);
  let n = server.requests().length;
  await (await menu(page, 'Make this my test client')).click();
  ok(/Make this your test client\?/.test(await dialog(page).innerText()) && /pretend job, posts, forms and a monthly plan/.test(await dialog(page).innerText()), T('Make this my test client asks first and says what it does'));
  await page.waitForTimeout(300); await shot(page, `make-${width}`);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(300);
  ok(sent(n).length === 0 && one(ID).isTest !== true, T('Cancel writes nothing'), sent(n));
  await (await menu(page, 'Make this my test client')).click();
  await dialog(page).getByRole('button', { name: 'Make it', exact: true }).click();
  ok(await toast(page, /Your test client is ready/), T('and it says it is ready'));
  await settled(page);
  ok(JSON.stringify(sent(n)) === JSON.stringify(PATCHED), T('the move is one PATCH'), sent(n));
  ok(one(ID).isTest === true && madePosts().length === 12, T('the lead is the test client, with its twelve posts'), madePosts().length);
  ok(at(page) === `/clients/${ID}`, T('its record is on Clients now'), at(page));
  ok(/Test client/.test(await page.locator('.rc-head').innerText()), T('its header says Test client'));
  ok(await page.locator('.rc-head .rc-pills .v-pill').count() <= 2, T('and still has two pills at most'));
  if (!phone) ok(await page.locator('img[src*="/test-client/"]').evaluateAll(is => is.length >= 3 && is.every(i => i.complete && i.naturalWidth > 0)), T('its posts show their pictures'));
  await shot(page, `record-${width}`);

  /* ── The box ── */
  await go(page, '/clients');
  const box = page.locator('.cl-test');
  ok(await box.count() === 1, T('one box on Clients'));
  ok(await box.evaluate(e => e === [...e.parentElement.children].filter(x => x.offsetParent && x.tagName !== 'STYLE').pop()), T('it is the last thing on the page'));
  ok(await box.evaluate(e => getComputedStyle(e).borderStyle) === 'dashed', T('its edge is dashed'));
  ok(JSON.stringify(await box.locator('.v-btn').evaluateAll(bs => bs.map(b => b.textContent.trim()))) === JSON.stringify(['Open it', 'See their app', 'Start fresh']), T('Open it, See their app, Start fresh, in that order'));
  ok(/^Test client/.test((await box.innerText()).replace(/^S\w?\n/, '')) && /Sample Bakery/.test(await box.innerText()) && /never counts anywhere/.test(await box.innerText()), T('it says what it is'), await box.innerText());
  await box.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await shot(page, `box-${width}`);
  if (!phone) {
    await page.getByRole('radio', { name: 'Table', exact: true }).click(); await page.waitForTimeout(300);
    ok(await box.count() === 1 && await page.locator('.cl-table tbody tr').filter({ hasText: 'Sample Bakery' }).count() === 0, T('the table has the box under it and not the client in it'));
    await page.getByRole('radio', { name: 'Cards', exact: true }).click(); await page.waitForTimeout(200);
  }
  await page.locator('.v-fbar-box[data-box="quiet"]').click(); await page.waitForTimeout(300);
  ok(await box.count() === 1, T('a box of the bar leaves it where it is'));
  await page.locator('.v-fbar-box[data-box="quiet"]').click(); await page.waitForTimeout(200);
  const [app] = await Promise.all([ctx.waitForEvent('page'), box.getByRole('link', { name: 'See their app' }).click()]);
  await app.waitForLoadState('domcontentloaded').catch(() => {});
  ok(new URL(app.url()).pathname === `/admin/preview/portal/${ID}`, T('See their app opens the preview in a new tab'), app.url());
  await app.waitForFunction(() => document.body.innerText.length > 80 || document.querySelector('iframe'), null, { timeout: 12000 }).catch(() => {}); await app.waitForTimeout(1500);
  const seen = (await Promise.all(app.frames().map(f => f.evaluate(() => document.body.innerText).catch(() => '')))).join(' ');
  ok(/Sample Bakery/.test(seen), T('and the preview is theirs'), seen.slice(0, 200));
  if (SHOTS) await app.screenshot({ path: `${SHOTS}/app-${width}.png` });
  await app.close();
  await box.getByRole('button', { name: 'Open it' }).click(); await settled(page);
  ok(at(page) === `/clients/${ID}` && /Sample Bakery/.test(await page.locator('body').innerText()), T('Open it is its record'), at(page));
  await page.goBack(); await settled(page);
  ok(at(page) === '/clients' && await box.count() === 1, T('Back is the page it came from'), at(page));

  /* ── Start fresh ── */
  const posts = madePosts(); posts[0].caption = 'Changed by me'; server.stores.posts.splice(server.stores.posts.indexOf(posts[1]), 1);
  n = server.requests().length;
  await box.getByRole('button', { name: 'Start fresh' }).click();
  ok(/deleted and made again/.test(await dialog(page).innerText()), T('Start fresh asks first and says what goes'));
  await page.waitForTimeout(300); await shot(page, `fresh-${width}`);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(300);
  ok(sent(n).length === 0 && madePosts().length === 11, T('Cancel leaves everything'), sent(n));
  await box.getByRole('button', { name: 'Start fresh' }).click();
  await dialog(page).getByRole('button', { name: 'Start fresh' }).click();
  ok(await toast(page, /fresh again/), T('and it says it is fresh'));
  ok(JSON.stringify(sent(n)) === JSON.stringify(PATCHED), T('Start fresh is one PATCH'), sent(n));
  ok(madePosts().length === 12 && !madePosts().some(p => p.caption === 'Changed by me'), T('twelve posts again, none of them the old ones'), madePosts().length);

  /* ── It counts nowhere, with a quote, a print order, an idea, a draft, concepts, a late task, a call today and a filled in form on it too ── */
  const mine = { leadId: ID, isTest: true, createdAt: '2026-12-28T15:00:00.000Z', updatedAt: '2026-12-28T15:00:00.000Z' }; const put = (c, row) => { (server.stores[c] ||= []).push({ ...mine, ...row }); };
  put('quotes', { ...others().quotes[0], ...mine, _id: 'be57c1e000000000000000b1', number: 'Q-1002', business: 'Sample Bakery' });
  put('orders', { _id: 'be57c1e000000000000000b2', source: 'client', status: 'new', projectId: '', customer: { name: 'Pat Sample' }, items: [{ name: 'Cards', qty: 1, price: 85 }], subtotal: 85 });
  put('suggestions', { _id: 'be57c1e000000000000000b3', text: 'A pretend idea', status: 'new', deleted: false });
  put('concept_sets', { _id: 'be57c1e000000000000000b4', title: 'Pretend concepts', status: 'sent', directions: [], token: '', deleted: false, archived: false });
  put('email_log', { _id: 'be57c1e000000000000000b5', recordId: ID, templateId: 'check-in', status: 'draft', to: ['sample@example.com'], subject: 'A pretend draft', at: '2026-12-28T15:00:00.000Z' });
  put('submissions', { _id: 'be57c1e000000000000000b6', isTest: undefined, linkedLeadId: ID, type: 'start', name: 'Pat Sample', business: 'Sample Bakery', email: 'sample@example.com', fields: {}, read: false, deleted: false });
  Object.assign(one(ID), { checklists: [{ id: 'pretend', name: 'Pretend', items: [{ id: 'p1', text: 'A pretend late task', done: false, due: '2026-12-20' }] }], meeting: { date: '2026-12-28', time: '19:00', kind: 'call' } });
  const after = await numbers(width);
  for (const p of PAGES) {
    const a = before.out[p]; const b = after.out[p]; let i = 0; while (i < a.length && a[i] === b[i]) i++;
    ok(a.length > 60 && a === b, T(`${p || '/ (Home)'} reads the same with a test client as without one`), { was: a.slice(Math.max(0, i - 50), i + 90), is: b.slice(Math.max(0, i - 50), i + 90) });
  }
  ok(after.errs.length === 0, T('and opens with no error'), after.errs);

  /* ── Search ── */
  await go(page, '');
  if (phone) await page.getByRole('button', { name: /^Search/ }).first().click(); else await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search' }).last().fill('Sample Bakery'); await page.waitForTimeout(400);
  const hit = page.getByRole('option').filter({ hasText: 'Sample Bakery' }).first();
  ok(/Test client/.test(await hit.innerText().catch(() => '')), T('search finds it and says Test client'), await hit.innerText().catch(() => 'nothing'));
  await shot(page, `search-${width}`);
  await page.keyboard.press('Escape');
  await go(page, '/docs');
  ok(await page.locator('.v-test-tag, .wp-sub').filter({ hasText: 'Test' }).count() > 0, T('its doc is on Docs, marked Test'));

  await go(page, '/drafts');
  const draft = page.locator('li, article, .v-card, .v-row, .dr-row').filter({ hasText: 'A pretend draft' }).last();
  ok(/Test/.test(await draft.innerText().catch(() => '')), T('its draft is on Drafts, marked Test'), await draft.innerText().catch(() => 'nothing'));

  /* ── One at a time, and never on real work ── */
  await go(page, `/leads/${OTHER}`); n = server.requests().length;
  await (await menu(page, 'Make this my test client')).click();
  ok(await toast(page, /already have a test client/) && sent(n).length === 0, T('a second one is refused before a request'), sent(n));
  await go(page, `/clients/${server.stores.projects[0].leadId}`);
  ok(await (await menu(page, 'Make this my test client')).count() === 0, T('a client with a job is not offered it'));
  await page.keyboard.press('Escape');

  /* ── Off ── */
  await go(page, `/clients/${ID}`); n = server.requests().length;
  await (await menu(page, 'Turn off the test client')).click();
  ok(/goes back to a plain lead/.test(await dialog(page).innerText()), T('Turn off asks first and says what goes'));
  await dialog(page).getByRole('button', { name: 'Turn it off' }).click();
  ok(await toast(page, /plain lead again/), T('and it says so'));
  await settled(page);
  ok(JSON.stringify(sent(n)) === JSON.stringify(PATCHED) && madePosts().length === 0 && one(ID).isTest !== true && one(ID).stage === 'lead', T('one PATCH: what was made is gone and it is a plain lead'), { sent: sent(n), stage: one(ID).stage });
  ok(at(page) === `/leads/${ID}` && /Sample Bakery/.test(await page.locator('body').innerText()), T('and its record is with the leads again'), at(page));
  await go(page, '/clients');
  ok(await page.locator('.cl-test').count() === 0, T('the box is gone'));
  /* With none about, the server is who refuses a lead with real work, in its own words. */
  await go(page, `/leads/${BUSY}`); n = server.requests().length;
  await (await menu(page, 'Make this my test client')).click();
  await dialog(page).getByRole('button', { name: 'Make it', exact: true }).click();
  ok(await toast(page, /has real work on it/), T('a lead with a quote is refused in plain words'));
  ok(one(BUSY).isTest !== true && !server.stores.posts.some(p => String(p.leadId) === BUSY), T('and nothing on it changed'));

  ok(server.pushes().length === 0 && server.refused().length === 0, T('nothing was pushed, emailed or asked of another service'), [server.pushes(), server.refused()]);
  ok(errs.length === 0, T('no page errors'), errs);
  await ctx.close();
}
await browser.close(); await server.close();
console.log(`test-client-ui-test: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
