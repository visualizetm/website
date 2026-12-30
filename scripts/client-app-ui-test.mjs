#!/usr/bin/env node
/* The client app in a browser (client app job, milestone 4), at 390 and 1280, against the audit fixtures' mocked doors
 * (scripts/audit-fixtures.mjs: the code door, the portal and the planner, the session a vz_client cookie naming a link).
 *
 *   the skeleton while the door answers, the error with Retry, Sign in by phone or email (the identifier kept on the device,
 *   never the code), a wrong code said in the field, the panel (the portal's cards), Settings and Sign out (the next sign in
 *   asks only for the four digits), Set your code (a weak one refused, two that differ refused, the number pad and the
 *   password manager hints), Set your code straight onto Home with no card between, a setup link on a device already signed in going straight
 *   in, a locked link's minutes, an expired link, a planner only client landing on the planner, a 401 from a data door
 *   sending the device back to Sign in, the Forgot it line as an sms: link that sends nothing, what an iPhone in Safari is told
 *   in place of the pings switch (Alerts, under You), and an old /c/ link landing in the app.
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/client-app-ui-test.mjs */
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, leads as FIXTURE_LEADS, PORTAL_TOKEN, APP_PLANNER_TOKEN, APP_SET_TOKEN, APP_LOCK_TOKEN, APP_CODE, APP_IDENTIFIER, PORTAL_TIMES, PORTAL_TASKS } from './audit-fixtures.mjs';
import { formsStore, formsDoorHandler } from './audit-forms-fixtures.mjs';
import { ACCOUNTS } from './portal-accounts.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`ok   ${m}`); } else { fails++; console.log(`FAIL ${m}`); } };
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

async function fresh(width, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 500, serviceWorkers: 'block', userAgent: opts.ua });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log(`  page error: ${e}`));
  if (opts.noPush) await page.addInitScript(() => { try { delete window.PushManager; } catch { /* fine */ } });
  await mockRoutes(page, { session: !!opts.admin });
  await appSignIn(page, opts.client || '', BASE);
  const posts = [];
  page.on('request', (r) => { if (r.method() === 'POST') posts.push(`${new URL(r.url()).pathname} ${r.postData() || ''}`); });
  return { ctx, page, posts };
}
const go = (page, p) => page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
/* Preview exact job (docs/PREVIEW-EXACT-DECISIONS.md): Rob's preview reads the parts of her app (her forms list, a form, the open
   times, her tasks) from the admin route (part=forms|form|times, view=tasks), not her door. The fixtures answer the portal read;
   these answer the parts the way her door's mock does, so the preview draws what she sees. */
async function previewParts(page) {
  const store = formsStore();
  await page.route('**/api/admin/client-app**', (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const u = new URL(r.request().url()); const q = (k) => u.searchParams.get(k) || '';
    const reply = (status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (q('view') === 'portal' && q('part') === 'forms') { const out = formsDoorHandler(store, { action: 'form_get' }); return reply(out.status, out.body); }
    if (q('view') === 'portal' && q('part') === 'form') { const out = formsDoorHandler(store, { action: 'form_get', id: q('form') }); return reply(out.status, out.body); }
    if (q('view') === 'portal' && q('part') === 'times') return reply(200, { slots: PORTAL_TIMES() });
    if (q('view') === 'tasks' && q('id') === 'L12') return reply(200, { tasks: PORTAL_TASKS });
    return r.fallback();
  });
}
/** The preview's toast for a write: "Preview: <First> would <verb> here. Nothing was sent or saved." on screen within a few seconds. */
const previewToast = (page, first, verb) => page.getByText(`Preview: ${first} would ${verb} here. Nothing was sent or saved.`).first().waitFor({ timeout: 4000 }).then(() => true).catch(() => false);
const until = (page, sel, t = 6000) => page.waitForSelector(sel, { timeout: t }).then(() => true).catch(() => false);
const ls = (page, k) => page.evaluate((k) => localStorage.getItem(k), k).catch(() => null);

for (const width of [390, 1280]) {
  console.log(`\n${width}px`);

  /* The skeleton while the door answers, then the error with Retry. */
  {
    const { ctx, page } = await fresh(width);
    let hold = true;
    await page.route('**/api/app/me', async (r) => { if (hold) return; return r.fallback(); }, { times: 1 });
    await go(page, '/app');
    ok(await until(page, '.ca-door .v-skel', 4000), 'the door shows its skeleton while it asks who this is');
    hold = false;
    await page.unroute('**/api/app/me').catch(() => {});
    await page.route('**/api/app/me', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server error"}' }), { times: 1 });
    await go(page, '/app');
    ok(await until(page, 'text=That did not load.'), 'a failed read says so, with Try again');
    await page.getByRole('button', { name: 'Try again' }).click().catch(() => {});
    ok(await until(page, '.ca-door-title:has-text("Welcome back")'), 'Try again reads again and lands on Sign in');
    await ctx.close();
  }

  /* Sign in by phone or email, the panel, Settings, Sign out, and the next sign in with only the four digits. */
  {
    const { ctx, page, posts } = await fresh(width);
    await go(page, '/app');
    await until(page, '.ca-door');
    const code = page.getByLabel('Your code');
    ok(await code.getAttribute('inputmode') === 'numeric' && await code.getAttribute('autocomplete') === 'current-password' && await code.getAttribute('type') === 'password', 'the code field is the number pad, a password field a password manager can fill (current-password)');
    ok(await page.getByLabel('Phone or email').getAttribute('autocomplete') === 'username', 'the phone or email is the username a password manager pairs it with');
    const forgot = page.locator('.ca-door-link');
    ok(/^sms:5550100100\?&body=/.test(await forgot.getAttribute('href') || '') && /Forgot it\? Text me and I'll reset it\./.test(await forgot.innerText()), "Forgot it? Text me and I'll reset it. is an sms: link to Rob's number");
    await page.getByLabel('Phone or email').fill(APP_IDENTIFIER);
    await code.fill('7359');
    await page.getByRole('button', { name: 'Sign in' }).click();
    ok(await until(page, '.v-field-msg--error:has-text("did not match")') && await page.locator('.v-field-msg--error[role="alert"]').count() === 1, 'a wrong code is said in the field, in a live alert');
    await code.fill(APP_CODE);
    await page.getByRole('button', { name: 'Sign in' }).click();
    ok(await until(page, '.pa-root[data-tab="home"] .pa-hello') && /\/app$/.test(page.url()), 'the right code lands on the panel: the portal app\'s Home');
    ok(await ls(page, 'vz_app_id') === APP_IDENTIFIER && !JSON.stringify(await page.evaluate(() => ({ ...localStorage }))).includes(APP_CODE), 'the phone or email is kept on the device, the code never is');
    await go(page, '/app');
    ok(await until(page, '.pa-root[data-tab="home"] .pa-hello'), 'a reload stays signed in');
    await page.getByRole('button', { name: 'You', exact: true }).first().click(); // a computer draws You twice: the side menu's row and the top bar's avatar
    await until(page, '.pa-root[data-tab="you"]');
    await page.locator('[data-section="settings"] .pa-row').click();
    /* Portal next: Settings is a screen of the portal, under You, in the portal's own frame. */
    ok(await until(page, '.pa-root[data-screen="settings"]') && await until(page, '.pa-col >> text=/Damian/') && /\/app\/settings$/.test(page.url()) && await page.locator('.ca-page').count() === 0, 'Settings opens from You as a screen of the portal and says who is signed in');
    const signOut = page.locator('.pa-col').getByRole('button', { name: 'Sign out' });
    const last = await page.evaluate(() => { const els = [...document.querySelectorAll('.pa-col button, .pa-col a')]; return els[els.length - 1]?.textContent?.trim(); });
    ok(last === 'Sign out', 'Sign out is the last control in Settings, a text link at the bottom');
    await signOut.click();
    ok(await until(page, '.ca-door-title:has-text("Welcome back")') && /\/app$/.test(page.url()), 'Sign out lands on Sign in');
    ok(await page.getByLabel('Phone or email').count() === 0 && /Signing in as damian@/.test(await page.locator('.ca-door-help').first().innerText()), 'the next sign in asks only for the four digits');
    /* Custom forms: the Home card's read is the door's form_get, a POST by the contract; it is the one other post allowed, and only as that exact read. */
    ok(posts.every(p => /^\/api\/app\/(signin|signout) /.test(p) || /^\/api\/portal {"action":"form_get"}$/.test(p)), `nothing but the code door and the forms read was posted to (${posts.length} posts)`);
    ok(!posts.some(p => /sms|email\/send|send-email/.test(p)), 'the Forgot it line sent nothing');
    await ctx.close();
  }

  /* Set your code from a setup link: weak, different, then good, which goes straight in: the Home Screen row waits in Settings (portal next, decision 46). */
  {
    const { ctx, page } = await fresh(width);
    await go(page, `/app/c/${APP_SET_TOKEN}`);
    await until(page, '.ca-door');
    const first = page.getByLabel('Your code', { exact: true });
    ok(await first.getAttribute('autocomplete') === 'new-password' && await first.getAttribute('inputmode') === 'numeric', 'Set your code: the number pad, and new-password so a password manager offers to save it');
    await first.fill('1234');
    await page.getByRole('button', { name: 'Next' }).click();
    ok(await until(page, '.v-field-msg--error:has-text("That one is easy to guess")'), 'a weak code is refused with one plain line');
    ok(await first.inputValue() === '' && await first.evaluate(e => e === document.activeElement), 'and the box is empty again, with the cursor in it, for another one');
    await first.fill('4831');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Your code again').fill('4832');
    await page.getByRole('button', { name: 'Save my code' }).click();
    ok(await until(page, '.v-field-msg--error:has-text("did not match")') && await page.getByLabel('Your code', { exact: true }).count() === 1, 'two that differ start again from the first four');
    await page.getByLabel('Your code', { exact: true }).fill('4831');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Your code again').fill('4831');
    await page.getByRole('button', { name: 'Save my code' }).click();
    ok(await until(page, '.pa-root[data-tab="home"] .pa-hello') && await page.locator('text=Keep me on your Home Screen').count() === 0 && await page.locator('.ca-door').count() === 0, 'once the code is set it goes straight to their panel, with no card between');
    await go(page, `/app/c/${PORTAL_TOKEN}`);
    ok(await until(page, '.pa-root[data-tab="home"] .pa-hello') && /\/app$/.test(page.url()), 'the same client\'s link on a signed in device goes straight in');
    await ctx.close();
  }

  /* A locked link, an expired link, a planner only client, and a 401 from a data door. */
  {
    const { ctx, page } = await fresh(width);
    await go(page, `/app/c/${APP_LOCK_TOKEN}`);
    ok(await until(page, '.v-field-msg--error:has-text("12 minutes")'), 'a locked code says how many minutes are left');
    await go(page, '/app/c/deadTOKENxxxxxxxxxxxxxxxx');
    ok(await until(page, 'text=This link expired.'), 'an expired link says so');
    await appSignIn(page, APP_PLANNER_TOKEN, BASE);
    await go(page, '/app');
    /* Less Clutter: Home is the greeting and the Review button; Alerts are in Settings (the gear), which carries the app's Settings link. */
    ok(await until(page, '.pl-review-now') && /\/app\/planner$/.test(page.url()), 'a planner only client lands on the planner');
    await page.locator('.pl-gear').click().catch(() => {});
    ok(await until(page, '.pl-alerts-settings'), "the planner's Settings sheet carries the app's Settings link");
    await appSignIn(page, '', BASE);
    await go(page, '/app/planner');
    ok(await until(page, '.ca-door-title:has-text("Welcome back")') && /\/app$/.test(page.url()), 'with no session the planner sends the device to Sign in');
    await ctx.close();
  }

  /* An iPhone in Safari: the one line instead of the pings switch. */
  {
    const { ctx, page } = await fresh(width, { client: PORTAL_TOKEN, noPush: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
    /* Portal next: the one place with switches is Alerts, a screen under You; Settings keeps the way onto the Home Screen. */
    await go(page, '/app/you');
    await until(page, '.pa-root[data-tab="you"]');
    await page.locator('.pa-main').getByRole('button', { name: /^Alerts/ }).click().catch(() => {}); // a computer's top bar has an Alerts of its own
    ok(await until(page, '[data-page="alerts"] [data-section="alerts"]') && /\/app\/alerts$/.test(page.url()) && await page.locator('[data-section="alerts"]').filter({ hasText: 'First, add this app to your Home Screen. Tap Share, then Add to Home Screen.' }).count() === 1 && await page.locator('.pa-push, .pa-col [role="switch"]').count() === 0, 'iPhone in Safari: Alerts, opened from You, says to add the app to the Home Screen first and how, and draws no switch');
    await go(page, '/app/settings');
    await until(page, '[data-page="settings"]');
    const a2hs = page.locator('[data-section="a2hs"]');
    ok(await a2hs.filter({ hasText: 'Add to your Home Screen' }).count() === 1 && await page.locator('.pa-push, .pa-col [role="switch"]').count() === 0, 'Settings has the row Add to your Home Screen, and no switch either');
    await a2hs.getByRole('button').first().click().catch(() => {});
    ok(await until(page, '[data-section="a2hs"] :text("Share")'), 'the row opens to say how, starting with Share');
    await ctx.close();
  }

  /* Rob's side: the client's code on their portal sheet, Reset code behind a confirm, one write and nothing sent. */
  {
    const { ctx, page, posts } = await fresh(width, { admin: true });
    await go(page, '/admin/clients?open=L12');
    await page.locator('.rc-ws-card--portal .rc-ws-btn').first().click({ timeout: 8000 }).catch(() => {});
    ok(await until(page, '.ps-code-line') && /^Code: set /.test((await page.locator('.ps-code-line').innerText()).trim()), "the portal sheet says the client's code is set, and when");
    ok(await page.locator('.ps-pin-toggle').count() === 0 && await page.getByText('Ask for a PIN').count() === 0, 'the Set PIN control is gone');
    ok((await page.locator('.ps-url').innerText()).trim() === 'https://app.visualizeclients.com/c/prtlTESTtoken0123456789abcd' && await page.locator('.ps-open').getAttribute('href') === '/admin/preview/portal/L12', "the link Rob sends is the app's setup link, and Preview opens his read only preview");
    await page.locator('.ps-code-reset').click();
    ok(await until(page, '[role="dialog"] :text("Reset their code?")'), 'Reset code asks first, saying they set a new one from the link');
    await page.locator('.v-modal').getByRole('button', { name: 'Reset code' }).click().catch(() => {});
    ok(await until(page, '.ps-code-line:has-text("Code: not set yet")'), 'after the reset the line says not set yet');
    const resets = posts.filter(p => p.startsWith('/api/admin/client-app '));
    ok(resets.length === 1 && /"action":"reset-code"/.test(resets[0]) && /"id":"L12"/.test(resets[0]), `one reset-code write (${resets.length})`);
    ok(!posts.some(p => /email|send|sms|caller/.test(p)), `nothing was sent (${posts.map(p => p.split(' ')[0]).join(', ')})`);
    await ctx.close();
  }

  /* Portal revamp, Rob's side: a time the client asked for is a row on the Portal card with Book it and Not this time; Book it is
   * one lead PATCH (the meeting, the slot checked again, the request cleared, the Confirm call task done) and never an invite.
   * Their messages show newest first. */
  {
    const { ctx, page } = await fresh(width, { admin: true });
    const writes = [];
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\/admin\//.test(r.url())) writes.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() || ''}`); });
    await go(page, '/admin/clients?open=L12');
    ok(await until(page, '.rc-ws-card--portal .rc-ws-ask') && /asked for /.test(await page.locator('.rc-ws-ask-line').innerText()), `the Portal card shows the waiting request (${(await page.locator('.rc-ws-ask-line').innerText().catch(() => '')).trim()})`);
    const msgs = await page.locator('.rc-ws-card--portal .rc-ws-msg-text').allInnerTexts();
    ok(msgs.length === 2 && /Thursday/.test(msgs[0]) && /logo/.test(msgs[1]), `their messages, newest first (${msgs.join(' | ')})`);
    const bookBox = await page.locator('.rc-ws-book').boundingBox();
    ok(bookBox && bookBox.height >= 44, `Book it is a 44px target (${bookBox?.height})`);
    await page.locator('.rc-ws-book').click();
    await page.waitForTimeout(800);
    const patches = writes.filter(w => w.startsWith('PATCH /api/admin/call-leads') && w.includes('"id":"L12"')); // the app's own background writes (a deal's checkpoint on another record) are not this tap's
    const b = (() => { try { return JSON.parse(patches[0].split(' ').slice(2).join(' ')); } catch { return {}; } })();
    ok(patches.length === 1 && b.checkSlot === true && b.set?.meeting?.date && b.set?.meeting?.time && b.set?.portal?.clearRequest === true && b.notify !== true, `Book it is one PATCH: the meeting, checkSlot and clearRequest, no notify (${patches.length} ${JSON.stringify(b).slice(0, 160)})`);
    ok(b.set?.checklists === undefined, 'with no Confirm call task on the record (this fixture), the write touches no checklists');
    ok(!writes.some(w => /gcal|invite|email\/(send|approve)/.test(w)), `no invite and nothing sent (${writes.map(w => w.split(' ').slice(0, 2).join(' ')).join(', ')})`);
    await ctx.close();
  }

  /* Portal next, Rob's side of the walkthrough: one line on the Portal card, never started with nothing to press, then how far they
   * are with Show it again behind a confirm. A write that fails changes nothing; the one that lands is one PATCH of the op and its
   * line, and nothing is sent. */
  {
    const L12 = FIXTURE_LEADS.find(l => l._id === 'L12');
    const line = (page) => page.locator('.rc-ws-tour-line').innerText().then(t => t.trim()).catch(() => '');
    {
      const { ctx, page } = await fresh(width, { admin: true });
      await go(page, '/admin/clients?open=L12');
      ok(await until(page, '.rc-ws-card--portal .rc-ws-tour-line', 8000) && await line(page) === 'Walkthrough: not started' && await page.locator('.rc-ws-tour-again').count() === 0, `the walkthrough's line before they begin, with nothing to press (${await line(page)})`);
      await ctx.close();
    }
    const had = L12.portal;
    L12.portal = { ...had, tour: { v: 1, done: ['needs', 'task'], startedAt: '2026-08-20T15:00:00.000Z', finishedAt: '', how: '' } };
    const { ctx, page } = await fresh(width, { admin: true });
    const writes = []; let fail = true;
    page.on('request', (r) => { if (!['GET', 'HEAD'].includes(r.method()) && /\/api\/admin\//.test(r.url())) writes.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() || ''}`); });
    await page.route('**/api/admin/call-leads', (r) => {
      if (r.request().method() !== 'PATCH' || !/"op":"tour_reset"/.test(r.request().postData() || '')) return r.fallback();
      return r.fulfill({ status: fail ? 500 : 200, contentType: 'application/json', body: fail ? '{"error":"server error"}' : '{"ok":true}' });
    });
    await go(page, '/admin/clients?open=L12');
    await until(page, '.rc-ws-tour-again', 8000);
    const started = await line(page);
    ok(started === 'Walkthrough: 3 of 5 done', `a started one says how many of their steps are done, with no Posts steps for a client with no planner (${started})`);
    const box = await page.locator('.rc-ws-tour-again').boundingBox();
    ok(box && box.height >= 44, `Show it again is a 44px target (${box?.height})`);
    if (process.env.ROB_SHOTS) { await page.locator('.rc-ws-card--portal').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.ROB_SHOTS}/walkthrough-line-${width}.png` }); }
    const resets = () => writes.filter(w => w.includes('tour_reset'));
    const press = async () => { await page.locator('.rc-ws-tour-again').click({ timeout: 4000 }).catch(() => {}); return until(page, '.v-modal :text("Show the walkthrough again?")', 4000); };
    ok(await press() && resets().length === 0 && await page.locator('.ps-sheet').count() === 0, 'it asks first, writes nothing yet, and does not open the portal sheet under it');
    await page.locator('.v-modal').getByRole('button', { name: 'Show it again' }).click().catch(() => {});
    ok(await until(page, 'text=That did not save. Try again.', 4000) && await line(page) === started, 'a write that fails says so and the line stays');
    fail = false;
    await press();
    await page.locator('.v-modal').getByRole('button', { name: 'Show it again' }).click().catch(() => {});
    ok(await until(page, '.rc-ws-tour-line:has-text("not started")', 4000) && await page.locator('.rc-ws-tour-again').count() === 0, `after it the line says not started (${await line(page)})`);
    ok(resets().length === 2 && resets().every(w => w === 'PATCH /api/admin/call-leads {"action":"portal","op":"tour_reset","id":"L12"}'), `each is one PATCH with the op and this client (${resets()[1] || resets().length})`);
    ok(!writes.some(w => /email|send|sms|gcal/.test(w)), 'and nothing was sent');
    L12.portal = had;
    await ctx.close();
  }

  /* A planner only client has no portal sheet, so the planner's Their link card carries their code line too (the login fix):
   * the line is there, it never says "no password", and with no code set there is nothing to reset. */
  {
    const { ctx, page, posts } = await fresh(width, { admin: true });
    await go(page, '/admin/clients/L11/planner');
    /* Less Clutter: on a phone the client link is in the board's more menu. */
    if (width < 768) { await until(page, '.sh-top [data-action="more"]', 8000); await page.locator('.sh-top [data-action="more"]').click().catch(() => {}); await page.getByRole('menuitem', { name: 'Client link' }).click().catch(() => {}); }
    ok(await until(page, '.pl-invite .ps-code-line', 8000) && /^Code: not set yet$/.test((await page.locator('.pl-invite .ps-code-line').innerText()).trim()), "the planner's Their link card says whether the client's code is set");
    ok(await page.locator('.pl-invite .ps-code-reset').count() === 0, 'with no code set, the planner card offers no Reset code');
    ok(!/no password/i.test(await page.locator('.pl-invite').innerText({ timeout: 5000 }).catch(() => 'no password')), 'the planner card no longer says there is no password');
    ok(!posts.some(p => p.startsWith('/api/admin/client-app ')), 'opening the planner writes nothing');
    await ctx.close();
  }

  /* Rob's preview on the admin host (preview exact job, docs/PREVIEW-EXACT-DECISIONS.md): his link opens the frame page around her
   * app, and her app (the bare route, ?bare=1, what the frame's iframe loads) is drawn exactly as for her: every control there,
   * each write a toast naming her, its sheet opening as for her, and nothing leaving the page. The planner keeps its own page. */
  {
    const { ctx, page, posts } = await fresh(width);
    await previewParts(page);
    const writes = [];
    page.on('request', (r) => { if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(r.method())) writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await go(page, '/admin/preview/portal/L12');
    ok(await until(page, '[data-preview-frame] [data-preview-bar]', 8000) && await until(page, '[data-preview-frame] [data-preview-iframe]', 8000), 'the preview link opens the frame page: the bar, and her app in an iframe');
    const fr = await page.locator('[data-preview-iframe]').first().evaluate(e => ({ w: e.offsetWidth, h: e.offsetHeight, shown: e.getBoundingClientRect().width, title: e.getAttribute('title') || '', src: e.getAttribute('src') || '', device: e.getAttribute('data-device') || '' })).catch(() => ({}));
    ok(fr.device === 'phone' && fr.w === 390 && fr.h === 844, `an old link with no device opens Phone: the iframe is exactly 390 by 844 (${fr.device} ${fr.w}x${fr.h})`);
    ok(/'s app as they see it$/.test(fr.title) && /\/preview\/portal\/L12\?bare=1$/.test(fr.src), `the iframe is titled for her and loads the bare route (${fr.title} | ${fr.src})`);
    ok(/^Build \S+/.test((await page.locator('[data-build]').first().innerText().catch(() => '')).trim()), 'the bar names the build');
    const shownAt = (await page.locator('[data-shown-at]').first().innerText().catch(() => '')).trim();
    ok(fr.shown < 389 ? /^Shown at \d{1,3}%$/.test(shownAt) : await page.locator('[data-shown-at]').count() === 0, `the bar says Shown at n% only when the window scales the phone down (${Math.round(fr.shown || 0)}px shown, "${shownAt}")`);
    ok(await page.frameLocator('[data-preview-iframe]').locator('.pa-root[data-preview="true"] .pa-hello').first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false), "the iframe draws the client's Home");
    await go(page, '/admin/preview/portal/L12?bare=1');
    ok(await until(page, '.pa-root[data-preview="true"] .pa-hello') && await page.locator('[data-preview-frame], [data-preview-bar]').count() === 0, "the bare route draws only the client's app, no bar around it");
    const msg = page.getByRole('button', { name: 'Message Rob' });
    ok(await msg.count() >= 1, 'the preview draws Message Rob, as the client sees it');
    await msg.first().click().catch(() => {});
    ok(await until(page, '.pa-sheet textarea', 4000), 'Message Rob opens its sheet in the preview');
    await page.locator('.pa-sheet textarea').first().fill('Is the menu page next?').catch(() => {});
    await page.locator('.pa-sheet').getByRole('button', { name: 'Send', exact: true }).first().click({ timeout: 3000 }).catch(() => {});
    ok(await previewToast(page, 'Damian', 'send this'), 'Send shows the toast: Preview: Damian would send this here. Nothing was sent or saved.');
    /* Portal next: the row of quick actions is gone from Home; the one next thing and its one button took its place (decision 24). An
       approval is one of the things that need them, opened on a screen of its own (it was a card on Project). Both on the design's
       sample client, whose preview the real handlers answer (scripts/sample-answers.mjs). */
    const sample = `/admin/preview/portal/${ACCOUNTS.damian.lead}`;
    await go(page, `${sample}?bare=1`);
    await until(page, '.pa-root[data-preview="true"] [data-section="next"]');
    const nextBtn = page.locator('[data-section="next"] .v-btn');
    ok(await page.locator('.pa-quick').count() === 0 && await nextBtn.count() === 1 && await nextBtn.isEnabled().catch(() => false), `the preview draws the next thing with its one button, as the client sees it (${(await nextBtn.first().innerText().catch(() => 'no button')).trim()})`);
    await go(page, `${sample}/needs?bare=1`);
    await until(page, '[data-page="needs"] [data-section="needs"]');
    await page.locator('[data-section="needs"]').getByRole('button', { name: /business card/i }).first().click().catch(() => {});
    ok(await until(page, '[data-page="approve"]') && await page.getByRole('button', { name: 'Approve', exact: true }).count() === 1 && await page.getByRole('button', { name: 'Ask for a change' }).count() === 1, "the preview's Needs you opens the approval on its own screen with Approve and Ask for a change, as the client sees it");
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click().catch(() => {});
    await page.getByRole('button', { name: 'Yes, approve it' }).first().click({ timeout: 3000 }).catch(() => {});
    ok(await previewToast(page, 'Damian', 'send this'), 'Approve, then Yes, approve it, shows the preview toast and approves nothing');
    await page.locator('[role="dialog"], [role="alertdialog"]').first().waitFor({ state: 'detached', timeout: 4000 }).catch(() => {}); // it closes on its own motion
    ok(await page.getByRole('button', { name: 'Approve', exact: true }).count() === 1 && await page.locator('[role="dialog"], [role="alertdialog"]').count() === 0, 'the approval is still waiting after the toast (its state put back)');
    await go(page, `${sample}/needs?bare=1`);
    ok(await until(page, '[data-section="needs"] :text("Business card")'), 'and the server still has it waiting on a new read');
    await go(page, '/admin/preview/portal/L12/you?bare=1');
    /* Portal next: You is a list of rows; the switch is on Alerts and the review form on Leave a review, each a screen under it. */
    const you = page.locator('.pa-main');
    ok(await until(page, '.pa-root[data-tab="you"] [data-section="settings"]') && await you.getByRole('button', { name: /^Alerts/ }).count() === 1 && await you.getByRole('button', { name: 'Leave a review' }).count() === 1 && await page.locator('[data-section="settings"]').count() === 1 && await page.getByRole('button', { name: 'Sign out' }).count() >= 1, "the preview's You draws Alerts, Leave a review, Settings and Sign out, as the client sees them");
    await you.getByRole('button', { name: /^Alerts/ }).click().catch(() => {});
    ok(await until(page, '[data-page="alerts"] .pa-push') && await page.locator('.pa-push').count() === 1, "Alerts in the preview draws the switch, as on the client's own phone");
    await go(page, '/admin/preview/portal/L12/review?bare=1');
    ok(await until(page, '[data-page="review"]') && await page.getByRole('button', { name: 'Send my review' }).count() === 1, 'Leave a review in the preview draws the form and Send my review');
    await go(page, '/admin/preview/portal/L12/you?bare=1');
    await until(page, '.pa-root[data-tab="you"]');
    await page.getByRole('button', { name: 'Sign out' }).first().click().catch(() => {});
    await page.waitForTimeout(600);
    ok(/\/admin\/preview\/portal\/L12/.test(new URL(page.url()).pathname) && await page.locator('.pa-root[data-tab="you"]').count() === 1, 'Sign out in the preview signs no one out and stays on the preview');
    ok(writes.length === 0, `no POST, PATCH or DELETE left the portal preview (${writes.join(' | ')})`);
    await go(page, '/admin/preview/planner/L11');
    ok(await until(page, '.pl-review-now') && await page.locator('.pl-gear').count() === 0 && await page.locator('.pl-fab').count() === 0, 'the planner preview draws Home, with no gear and no +');
    await page.locator('.pl-review-now').click().catch(() => {});
    ok(await until(page, '.pl-review') && await page.locator('.pl-actionbar').count() === 0 && await page.locator('.pl-preview-note').count() === 1, 'Review in the preview has no approve or change bar, only the quiet preview line');
    await page.locator('.pl-preview-approved').click().catch(() => {});
    ok(await until(page, '.pl-approved') && await page.locator('.pl-save').count() === 0, "See what they see after approving opens the Approved screen, with no Save");
    await go(page, '/admin/preview/planner/L11?tab=ideas');
    ok(await until(page, '.pl-ideas, .pl-screen') && await page.locator('.pl-ideasheet, .pl-fab').count() === 0, 'Your ideas in the preview has no composer and no +');
    /* Portal next: a client with a portal has no planner page of its own; the board's old preview link is the portal's preview on Posts. */
    await go(page, '/admin/preview/planner/L12?bare=1');
    ok(await until(page, '.pa-root[data-preview="true"]') && /\/admin\/preview\/portal\/L12\/posts\?bare=1$/.test(page.url()), "a client with a portal: the planner's preview link is the portal's preview on Posts");
    ok(posts.length === 0, `nothing was posted from either preview (${posts.join(' | ')})`);
    await ctx.close();
  }

  /* An old link on the public site lands in the app (vercel.json does it at the edge; this is the page's own fallback). */
  {
    const { ctx, page } = await fresh(width);
    await go(page, `/c/${PORTAL_TOKEN}`);
    ok(await until(page, '.ca-door') && page.url().endsWith(`/app/c/${PORTAL_TOKEN}`), 'an old /c/ link lands on the app\'s door for that link');
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
