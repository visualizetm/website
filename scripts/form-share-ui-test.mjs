/* Forms shared by link (portal fixes, M4; docs/PORTAL-FIXES-DECISIONS.md) in a browser at 390 and 1280, three people against the
 * audit mocks:
 *
 *   Sharon       her business portal (/app/b/L41): Add yours (inline, before Collected), Collected (the count, n from your team, the rows) and Let your
 *                team add some (the switch, the link, the PIN behind Show, Text it to my team as an sms: link, Copy link and PIN,
 *                New PIN behind a confirm); her only writes are share_toggle, share_pin_new and share_view_pin
 *   a team member  the share page (/app/f/:token) with no session: the badge, the title, who shared it, the four PIN boxes, a wrong
 *                PIN and the lock, the form, Send to Sharon, Sent. Thank you., Add another, I'm done; the draft stays on the device;
 *                no other answer, no tab bar, no sidebar, no client cookie
 *   Rob          the form builder's Share by link card (Link on, PIN required, Let Damian manage it, the link, the PIN, New link and
 *                New PIN each behind a confirm), the From pill, the New dot, Mark all seen, Copy as prompt with consented answers
 *                only, and nothing marked sent or emailed without a tap
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/form-share-ui-test.mjs
 *   SHARE_SHOTS=<dir> saves the screens at each width. */
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, PORTAL_ACCT_TOKEN, SHARE_TOKEN, SHARE_OPEN_TOKEN, SHARE_PIN, SHARE_TEAM_PIN } from './audit-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.SHARE_SHOTS || '';
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const count = (loc) => loc.count().catch(() => 0);
const text = (loc) => loc.first().innerText().catch(() => '');
const click = (loc, t = 4000) => loc.first().click({ timeout: t }).then(() => true).catch(() => false);
const shot = async (p, name, width) => { if (!SHOTS) return; await wait(p, 700); await p.screenshot({ path: `${SHOTS}/share-${name}-${width}.png` }).catch(() => {}); };
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, { client } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  await mockRoutes(page);
  if (client !== undefined) await appSignIn(page, client, BASE);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const writes = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && /\/api\//.test(r.url())) { let body = {}; try { body = JSON.parse(r.postData() || '{}'); } catch { body = {}; } writes.push({ method: r.method(), url: r.url(), body }); } });
  return { ctx, page, errors, writes };
}
const overflowX = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1).catch(() => true);

for (const width of (process.env.SHARE_WIDTHS || '390,1280').split(',').map(Number)) {
  const phone = width < 768;
  console.log(`\n# ${width}px`);

  /* ---------- Sharon: Collected and Let your team add some ---------- */
  {
    const { ctx, page: p, errors, writes } = await session(width, { client: PORTAL_ACCT_TOKEN });
    await go(p, '/app/b/L41');
    const col = p.locator('[data-collect="true"]');
    /* Portal next (decision 47): a form on a page Rob built starts as one closed row, which says how many came in. A tap opens it where
       it sits: Add yours, what came in, and the team's link. */
    const row = p.locator('[data-form-block="FM41t"] [data-forms="open-row"]');
    await row.waitFor({ timeout: 8000 }).catch(() => {});
    const rowText = (await text(row)).replace(/\s+/g, ' ');
    ok(await count(row) === 1 && /3 collected/.test(rowText) && await count(col) === 0 && await count(p.locator('[data-block="team-link"]')) === 0 && !writes.some(w => w.body?.action === 'share_view_pin'), `Sharon: the form starts as one closed row with its count, and no PIN is read yet (${rowText}) [Sharon]`);
    await click(row);
    await col.waitFor({ timeout: 8000 }).catch(() => {});
    ok(await count(col) === 1, 'Sharon: the Collected block on her trucking business (data-collect) [Sharon]');
    const num = col.locator('.pa-cnum');
    const numSize = await num.first().evaluate(el => parseFloat(getComputedStyle(el).fontSize)).catch(() => 0);
    const headSize = await col.locator('.pa-sec-h').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize)).catch(() => 99);
    ok(await text(num) === '3' && numSize === 34 && numSize > headSize, `the count is the biggest thing on the card, 34px (${await text(num)} at ${numSize}px over the title's ${headSize}px) [Sharon]`);
    ok(/2 from your team/.test(await text(col)), '"2 from your team" beside the count [Sharon]');
    const rows = col.locator('.pa-quote');
    ok(await count(rows) === 3 && /from Dana/.test(await text(rows.nth(0))) && /from you/.test(await text(rows.nth(2))), `the rows: initials, the quote, the name, from the sender or from you (${await count(rows)}) [Sharon]`);
    ok(await count(rows.nth(0).locator('.pa-quote-i')) === 1 && (await text(rows.nth(0).locator('.pa-quote-i'))) === 'D', 'each row leads with initials [Sharon]');
    /* Inline forms job (spec section 2): her own entry is the inline form, titled Add yours, drawn before Collected with the consent
       box and Send to Rob; the old Add one yourself button is gone. */
    const yours = p.locator('[data-inline="true"][data-entry="true"][data-form-id="FM41t"]');
    await yours.waitFor({ timeout: 8000 }).catch(() => {});
    const yoursFirst = await p.evaluate(() => { const a = document.querySelector('[data-inline="true"][data-entry="true"][data-form-id="FM41t"]'); const c = document.querySelector('[data-collect="true"]'); return !!(a && c && (a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    ok(await count(yours) === 1 && /Add yours/.test(await text(yours.locator('h2').first())) && yoursFirst, 'Add yours: her own entry, inline, before Collected [Sharon]');
    ok(await count(yours.getByRole('checkbox')) >= 1 && await count(yours.getByRole('button', { name: /^Send to Rob/ })) === 1, 'Add yours carries the consent box and Send to Rob [Sharon]');
    ok(await count(p.getByRole('button', { name: 'Add one yourself' })) === 0, 'no Add one yourself button: Add yours replaced it [Sharon]');
    const team = p.locator('[data-block="team-link"]');
    ok(await count(team) === 1 && /Let your team add some/.test(await text(team)), 'Let your team add some, since Rob lets her manage it [Sharon]');
    await team.scrollIntoViewIfNeeded().catch(() => {});
    await wait(p, 500);
    ok(await count(team.getByRole('switch')) === 1 && await team.getByRole('switch').first().isChecked().catch(() => false), 'the switch, on [Sharon]');
    /* Portal UX fixes: never the raw URL; Team link, the host and path's start, the token's last four, and Copy. */
    const lt = await text(team.locator('[data-link="true"]'));
    ok(/Team link/.test(await text(team)) && /\/f\/…/.test(lt) && lt.endsWith(SHARE_TOKEN.slice(-4)) && !lt.includes(SHARE_TOKEN) && !/^https?:/.test(lt) && await count(team.locator('[data-action="copy-link"]')) === 1, `Team link, middle truncated (${lt}), with Copy [Sharon]`);
    ok(await count(team.locator('.v-btn--primary')) <= 1 && await count(team.locator('[data-action="copy-team"].v-btn--secondary')) === 1 && await count(team.locator('[data-action="new-pin"].v-btn--ghost')) === 1, 'one primary in the card at most: Copy link and PIN secondary, New PIN a text button [Sharon]');
    ok(!(await text(team.locator('.pa-team-pin'))).includes(SHARE_PIN), 'the PIN hidden until Show [Sharon]');
    ok(writes.filter(w => w.body?.action === 'share_view_pin').length === 1, `the PIN read once when the card mounts (share_view_pin, ${writes.filter(w => w.body?.action === 'share_view_pin').length}) [Sharon]`);
    await click(team.getByRole('button', { name: 'Show' }));
    await wait(p, 200);
    ok((await text(team.locator('.pa-team-pin'))).includes(SHARE_PIN), 'Show reveals the PIN [Sharon]');
    const sms = team.locator('[data-action="text-team"]');
    const href = await sms.first().getAttribute('href').catch(() => '');
    ok(/^sms:/.test(href || '') && decodeURIComponent(href).includes(SHARE_TOKEN) && decodeURIComponent(href).includes(SHARE_PIN), 'Text it to my team is an sms: link with the link and the PIN (it sends nothing by itself) [Sharon]');
    ok(await count(team.locator('[data-action="copy-team"]')) === 1 && /Copy link and PIN/.test(await text(team.locator('[data-action="copy-team"]'))), 'Copy link and PIN [Sharon]');
    ok(/A new PIN stops the old one right away\. Your own code never changes\./.test(await text(team)), 'the New PIN line [Sharon]');
    await shot(p, 'collected', width);
    const before = writes.length;
    await click(team.locator('[data-action="new-pin"]'));
    await wait(p, 400);
    const dlg = p.getByRole('dialog');
    ok(await count(dlg) >= 1 && writes.length === before, 'New PIN asks first, and nothing is written before the yes [Sharon]');
    await click(dlg.getByRole('button', { name: 'New PIN' }));
    await wait(p, 600);
    ok(writes.filter(w => w.body?.action === 'share_pin_new').length === 1 && (await text(team.locator('.pa-team-pin'))).includes(SHARE_TEAM_PIN), `the yes is one share_pin_new and the new PIN shows (${SHARE_TEAM_PIN}) [Sharon]`);
    await click(team.getByRole('switch'));
    await wait(p, 600);
    ok(writes.filter(w => w.body?.action === 'share_toggle' && w.body.on === false).length === 1, 'the switch off is one share_toggle [Sharon]');
    const undo = p.getByRole('button', { name: /^Undo/ });
    ok(await count(undo) >= 1, 'with Undo in the toast [Sharon]');
    await click(undo); await wait(p, 600);
    ok(writes.filter(w => w.body?.action === 'share_toggle' && w.body.on === true).length === 1, 'Undo turns it back on [Sharon]');
    /* form_get is the inline Add yours form reading its fields (a read the door takes as a POST); it writes nothing, and she typed
       nothing, so no form_save or form_submit may appear. */
    const shareWrites = writes.filter(w => /\/api\/portal/.test(w.url)).map(w => w.body?.action).filter(a => a !== 'form_get');
    ok(shareWrites.every(a => ['share_view_pin', 'share_pin_new', 'share_toggle'].includes(a)), `her only writes are share_toggle, share_pin_new and share_view_pin (${[...new Set(shareWrites)].join(', ')}) [Sharon]`);
    ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [Sharon]`);
    await ctx.close();
  }

  /* ---------- A team member: the PIN ---------- */
  {
    const { ctx, page: p, errors, writes } = await session(width, { client: '' });
    await go(p, `/app/f/${SHARE_TOKEN}`);
    const root = p.locator('.sh-root');
    await p.locator('#sh-pin-input').waitFor({ timeout: 8000 }).catch(() => {});
    const t = await text(root);
    ok(await count(root.locator('.pa-badge, [data-badge], .sh-head [aria-hidden="true"]')) >= 1 && /Thomas Trucking/.test(t) && /Testimonials/.test(t), 'the badge, the business and the title [team]');
    ok(/Sharon at Thomas Trucking is collecting testimonials\. It takes about 5 minutes\./.test(t) && /Enter the PIN Sharon sent you\./.test(t) && /No PIN\? Ask Sharon for it\./.test(t), '"Sharon at Thomas Trucking is collecting testimonials. It takes about 5 minutes.", "Enter the PIN Sharon sent you." and "No PIN? Ask Sharon for it." [team]');
    const input = p.locator('#sh-pin-input');
    ok(await input.getAttribute('inputmode').catch(() => '') === 'numeric' && await count(root.locator('.sh-box')) === 4, 'four boxes over one numeric input [team]');
    ok(await count(p.locator('.sh-tabs, .pa-side, .v-fab')) === 0, 'no tab bar, no sidebar and no Message Rob on the share page [team]');
    if (!phone) { const r = await root.locator('.sh-card').first().evaluate(el => { const b = el.getBoundingClientRect(); return { w: b.width, mid: b.left + b.width / 2 }; }).catch(() => ({ w: 0, mid: 0 })); ok(r.w > 0 && r.w <= 480 && Math.abs(r.mid - width / 2) < 2, `one centered card at most 480 wide on a computer (${Math.round(r.w)}) [team]`); }
    await shot(p, 'pin', width);
    await input.fill('1111'); await wait(p, 500);
    ok(/That PIN didn't match\. 4 tries left\./.test(await text(root)), 'a wrong PIN says the tries left [team]');
    await shot(p, 'pin-wrong', width);
    for (let i = 0; i < 4; i++) { await input.fill('1111').catch(() => {}); await wait(p, 300); }
    ok(/Too many tries\. Try again in 15 minutes\./.test(await text(root)) && await input.isDisabled().catch(() => false), 'five wrong lock it for fifteen minutes, the boxes off [team]');
    ok(!(await p.context().cookies()).some(c => c.name === 'vz_client'), 'no client cookie on a team member\'s device [team]');
    ok(errors.length === 0, `no page errors (${errors.join('; ').slice(0, 120)}) [team]`);
    ok(writes.every(w => /\/api\/app\/share_pin/.test(w.url)), 'the only writes are share_pin [team]');
    await ctx.close();
  }

  /* ---------- A team member: the right PIN, the form, the send ---------- */
  {
    const { ctx, page: p, errors, writes } = await session(width, { client: '' });
    await go(p, `/app/f/${SHARE_TOKEN}`);
    await p.locator('#sh-pin-input').waitFor({ timeout: 8000 }).catch(() => {});
    await p.locator('#sh-pin-input').fill(SHARE_PIN);
    const send = p.getByRole('button', { name: /^Send to Sharon$/ });
    await send.waitFor({ timeout: 6000 }).catch(() => {});
    ok(await count(send) === 1, 'the right PIN opens the form with "Send to Sharon" [team]');
    const body = await text(p.locator('.sh-root'));
    ok(!/Marcus|Always on time|We run on time/.test(body), 'a responder never sees another answer [team]');
    ok(await count(p.getByLabel('Your name')) === 1, 'Your name, required [team]');
    await shot(p, 'form', width);
    await click(send); await wait(p, 400);
    ok(await count(p.locator('.v-field-msg--error, [aria-invalid="true"]')) >= 2 && !writes.some(w => /share_submit/.test(w.url)), 'sent empty, each required question is marked and nothing goes out [team]');
    await p.getByLabel('Your name').fill('Dana');
    await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await p.locator('#sh-pin-input').waitFor({ timeout: 6000 }).catch(() => {});
    if (await count(p.locator('#sh-pin-input'))) await p.locator('#sh-pin-input').fill(SHARE_PIN);
    await p.getByLabel('Your name').waitFor({ timeout: 6000 }).catch(() => {});
    ok(await p.getByLabel('Your name').inputValue().catch(() => '') === 'Dana', 'the draft stays on this device across a reload [team]');
    await p.getByLabel(/Name or initials/).fill('Dana');
    await p.getByLabel(/What changed/).fill('My load got there a day early.');
    await p.getByLabel(/Yes, okay to post/).check().catch(() => {});
    await click(send); await wait(p, 700);
    const subs = writes.filter(w => /share_submit/.test(w.url));
    ok(subs.length === 1 && subs[0].body.senderName === 'Dana' && subs[0].body.token === SHARE_TOKEN, 'one share_submit with the name and the token [team]');
    ok(/Sent\. Thank you\./.test(await text(p.locator('.sh-root'))) && await count(p.getByRole('button', { name: 'Add another' })) === 1 && await count(p.getByRole('button', { name: "I'm done" })) === 1, 'Sent. Thank you. with Add another and I\'m done [team]');
    await shot(p, 'sent', width);
    await click(p.getByRole('button', { name: 'Add another' })); await wait(p, 400);
    ok(await count(send) === 1 && await p.getByLabel(/What changed/).inputValue().catch(() => 'x') === '', 'Add another opens a clean form [team]');
    await p.getByLabel('Your name').fill('Marcus'); await p.getByLabel(/Name or initials/).fill('M.K.'); await p.getByLabel(/What changed/).fill('Always easy to reach.'); await p.getByLabel(/Yes, okay to post/).check().catch(() => {});
    await click(send); await wait(p, 700);
    await click(p.getByRole('button', { name: "I'm done" })); await wait(p, 400);
    ok(/You can close this page now\./.test(await text(p.locator('.sh-root'))) && writes.filter(w => /share_submit/.test(w.url)).length === 2, 'a second answer, then I\'m done [team]');
    await shot(p, 'done', width);
    ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [team]`);
    await ctx.close();
  }

  /* ---------- A team member: a link with no PIN, and one that is not open ---------- */
  {
    const { ctx, page: p } = await session(width, { client: '' });
    await go(p, `/app/f/${SHARE_OPEN_TOKEN}`);
    await p.getByRole('button', { name: /^Send to/ }).waitFor({ timeout: 8000 }).catch(() => {});
    ok(await count(p.locator('#sh-pin-input')) === 0 && await count(p.getByRole('button', { name: /^Send to/ })) === 1, 'a link with no PIN opens straight on the form [team]');
    await go(p, '/app/f/shrTESTnotOpenAtAll0001');
    await wait(p, 1200);
    ok(/This link isn't open/.test(await text(p.locator('body'))), 'any other link: "This link isn\'t open" [team]');
    await shot(p, 'closed', width);
    await ctx.close();
  }

  /* ---------- Rob: Share by link on the form builder ---------- */
  {
    const { ctx, page: p, errors, writes } = await session(width);
    await go(p, '/admin/clients/L11/forms/FM11b');
    await wait(p, 1500);
    if (phone) { await click(p.locator('[data-step="share"]')); await wait(p, 700); }
    const card = p.locator('[data-forms="share-card"]');
    await card.waitFor({ timeout: 6000 }).catch(() => {});
    ok(await count(card) === 1, 'Rob: the Share by link card [Rob]');
    const ct = await text(card);
    ok(/Link on/.test(ct) && /PIN required/.test(ct) && /Let Damian manage it/.test(ct), 'Link on, PIN required, Let Damian manage it [Rob]');
    ok(new RegExp(SHARE_TOKEN).test(await text(card.locator('[data-forms="share-link"]'))), 'the link [Rob]');
    ok(!(await text(card.locator('[data-forms="share-pin"]'))).includes(SHARE_PIN), 'the PIN hidden until Show [Rob]');
    await click(card.locator('.fb-pin-show')); await wait(p, 200);
    ok((await text(card.locator('[data-forms="share-pin"]'))).includes(SHARE_PIN), 'Show reveals it [Rob]');
    ok(await count(card.locator('.ls-text')) >= 1, 'the link buttons (LinkSend: Text it, Share, Draft an email) [Rob]');
    await shot(p, 'rob-card', width);
    const shareW = () => writes.filter(w => /a=share\b/.test(w.url));
    await click(card.locator('.fb-new-link')); await wait(p, 400);
    ok(await count(p.getByRole('dialog')) >= 1 && shareW().length === 0, 'New link asks first [Rob]');
    await click(p.getByRole('dialog').getByRole('button', { name: 'New link' })); await wait(p, 700);
    ok(shareW().some(w => w.body.op === 'link') && /shrTESTrotatedLink00001/.test(await text(card.locator('[data-forms="share-link"]'))), 'the yes is op link, and the new link shows [Rob]');
    await click(card.locator('.fb-new-pin')); await wait(p, 400);
    ok(await count(p.getByRole('dialog')) >= 1 && !shareW().some(w => w.body.op === 'pin'), 'New PIN asks first [Rob]');
    await click(p.getByRole('dialog').getByRole('button', { name: 'New PIN' })); await wait(p, 700);
    ok(shareW().some(w => w.body.op === 'pin'), 'the yes is op pin [Rob]');
    await click(card.locator('.fb-share-pinreq').getByRole('switch')); await wait(p, 600);
    ok(shareW().some(w => w.body.op === 'pinRequired' && w.body.value === false), 'PIN required off is op pinRequired [Rob]');
    ok(await count(p.getByRole('button', { name: /^Undo/ })) >= 1, 'with Undo [Rob]');
    ok(!writes.some(w => /a=sent|email\/send|email\/approve/.test(w.url)), 'nothing marked sent or emailed without a link button\'s tap [Rob]');
    if (phone) { await click(p.getByRole('button', { name: /^Back$/ })); await wait(p, 600); await click(p.locator('[data-step="answers"]')); await wait(p, 700); }
    const pill = p.locator('.fb-resp[data-via="link"]');
    ok(await count(pill) === 2 && /Link · Dana/.test(await text(pill.first())), `the From pill, Link · Dana (${await count(pill)} link answers) [Rob]`);
    ok(await count(p.locator('[data-forms="new-dot"]')) === 1 && /1 new/.test(await text(p.locator('[data-forms="new-count"]'))), 'the New dot on the unseen one, "1 new" [Rob]');
    await click(p.locator('.fb-copy-prompt')); await wait(p, 500);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(/a day early/.test(clip) && !/Private note/.test(clip), `Copy as prompt carries consented answers only (${clip.length} chars) [Rob]`);
    await shot(p, 'rob-answers', width);
    await click(p.locator('.fb-seen')); await wait(p, 600);
    ok(writes.some(w => /a=seen/.test(w.url)) && await count(p.locator('[data-forms="new-dot"]')) === 0, 'Mark all seen is one ?a=seen and the dot goes [Rob]');
    ok(!(await overflowX(p)) && errors.length === 0, `no sideways scroll and no page errors (${errors.join('; ').slice(0, 120)}) [Rob]`);
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
