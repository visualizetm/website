/* Forms link fix (docs/FORMS-DECISIONS.md, decisions 28 on): a form link opened on the wrong account, signed out, or by a
 * client with no code yet, in a browser at 390 and 1280 against the audit mocks. Each check names the problem it holds:
 *
 *   wrong account   a signed in client opening another client's form (the door's 404) is told it is not on this account,
 *                   with Back to Home and Not you? Sign out, never "closed"; the client's own closed form still says closed
 *   sign in         a signed out visit to /forms/:id comes back to the form after the code; so does a 401 mid form
 *   no code         a setup link carrying ?next=/forms/:id sets the code and lands on the form
 *   allowlist       a next path that is a full URL, a //host path, a path with .., or not a client app path is ignored
 *   back            a deep linked form with no history backs to Home
 *   send sheet      a client with no code gets the setup link with the form as its next path, and the sheet says so
 *
 *   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/forms-link-test.mjs
 *   FORMS_SHOTS=reports/forms-shots saves the wrong account and send sheet screens at 390 and 1280. */
import { chromium } from 'playwright-core';
import { mockRoutes, appSignIn, leads as FIXTURE_LEADS, PORTAL_TOKEN, APP_SET_TOKEN, APP_IDENTIFIER, APP_CODE } from './audit-fixtures.mjs';

const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const SHOTS = process.env.FORMS_SHOTS || '';
const NEXT_KEY = 'vz_app_next';
let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const relOf = (p) => new URL(p.url()).pathname.replace(/^\/app(?=\/|$)/, '') || '/';
const shot = async (p, name, width) => { if (SHOTS) await p.waitForTimeout(900); if (SHOTS) await p.screenshot({ path: `${SHOTS}/forms-${name}-${width}.png` }).catch(() => {}); };
const button = (p, name) => p.getByRole('button', { name });

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function session(width, { client = '', leadsPatch = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, hasTouch: width < 768, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); } catch { /* none */ } });
  await page.addInitScript(() => { navigator.share = async (d) => { window.__shared = d; }; navigator.canShare = () => true; });
  await mockRoutes(page);
  if (leadsPatch) await page.route('**/api/admin/call-leads', (r) => (r.request().method() === 'GET' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: FIXTURE_LEADS.map(leadsPatch) }) }) : r.fallback()));
  await appSignIn(page, client, BASE);
  /* After appSignIn's fresh device script: the Home Screen card is seen, so setting a code goes straight on (the card has its own test). */
  await page.addInitScript(() => { try { localStorage.setItem('vz_app_a2hs', 'seen'); } catch { /* none */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const go = (p, path) => p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
const formShown = (p, id) => p.locator(`[data-forms="form"][data-form-id="${id}"]`).waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
async function signInByCode(p) {
  const who = p.locator('input[name="username"]');
  if (await who.count()) await who.first().fill(APP_IDENTIFIER).catch(() => {});
  await p.locator('input[name="password"]').first().fill(APP_CODE).catch(() => {});
  await button(p, /^Sign in$/).first().click().catch(() => {});
  await wait(p, 1200);
}
/* The set step: Four digits, Next, The same four again, Save my code (Door.jsx's SetCode). */
async function setCodeAt(p, path) {
  await go(p, path);
  const first = p.locator('input[name="new-code"]');
  await first.waitFor({ timeout: 6000 }).catch(() => {});
  await first.fill(APP_CODE).catch(() => {});
  await button(p, /^Next$/).first().click().catch(() => {});
  await p.locator('input[name="new-code-again"]').waitFor({ timeout: 3000 }).catch(() => {});
  await p.locator('input[name="new-code-again"]').fill(APP_CODE).catch(() => {});
  await button(p, /^Save my code$/).first().click().catch(() => {});
  await wait(p, 1400);
}

for (const width of [390, 1280]) {
  console.log(`\n${width}px`);

  /* Wrong account: signed in as the portal client (L12), opening L11's form. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await go(p, '/app/forms/FM11a');
    const wrong = p.locator('[data-forms="wrong-account"]');
    const seen = await wrong.waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    ok(seen, 'another client\'s form shows the wrong account card (data-forms="wrong-account")');
    const words = seen ? await wrong.innerText() : await p.locator('body').innerText().catch(() => '');
    ok(!/closed/i.test(words), `and never says the form is closed (${words.replace(/\s+/g, ' ').slice(0, 90)})`);
    ok(/not on this account/i.test(words) && /someone else/i.test(words), 'it says the form is not on this account and may be for someone else');
    ok(await button(p, /^Back to Home$/).count() === 1 && await button(p, /^Not you\? Sign out$/).count() === 1, 'with Back to Home and Not you? Sign out');
    const sizes = await p.locator('[data-forms="wrong-account"] button').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().height)));
    ok(sizes.length >= 2 && sizes.every(h => h >= 44), `both buttons are 44px or taller (${sizes.join(', ')})`);
    await shot(p, 'wrong-account', width);
    await button(p, /^Not you\? Sign out$/).click().catch(() => {});
    await wait(p, 1200);
    ok(await p.locator('input[name="password"]').count() >= 1 && relOf(p) === '/',`Not you? Sign out signs this device out to Sign in (${relOf(p)})`);
    const kept = await p.evaluate((k) => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } }, NEXT_KEY);
    ok(kept === '/forms/FM11a', `and keeps the form for after the right sign in (${kept || 'nothing kept'})`);
    ok(S.errors.length === 0, `no page errors (${S.errors.join('; ').slice(0, 100)})`);
    await S.ctx.close();
  }

  /* The client's own closed form still says closed; Back to Home is there. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await go(p, '/app/forms/FM12d');
    await wait(p, 1500);
    const words = await p.locator('main').first().innerText().catch(() => '');
    ok(/This form is closed\./.test(words) && await p.locator('[data-forms="wrong-account"]').count() === 0, 'the client\'s own closed form still says This form is closed.');
    await shot(p, 'closed', width);
    await S.ctx.close();
  }

  /* Signed out: the form path survives the code. */
  {
    const S = await session(width); const p = S.page;
    await go(p, '/app/forms/FM12b');
    await p.locator('input[name="password"]').first().waitFor({ timeout: 6000 }).catch(() => {});
    ok(relOf(p) === '/', `a signed out visit to a form goes to Sign in (${relOf(p)})`);
    await signInByCode(p);
    ok(relOf(p) === '/forms/FM12b' && await formShown(p, 'FM12b'), `after the code it lands on the form, not Home (${relOf(p)})`);
    const left = await p.evaluate((k) => { try { return sessionStorage.getItem(k); } catch { return 'x'; } }, NEXT_KEY);
    ok(left === null, 'and the kept path is cleared once used');
    /* Back: a deep linked form with no history backs to Home. */
    await go(p, '/app/forms/FM12b');
    await formShown(p, 'FM12b');
    await p.getByRole('button', { name: /^Back$/ }).first().click().catch(() => {});
    await wait(p, 900);
    ok(relOf(p) === '/', `Back on a deep linked form goes to the signed in client's Home (${relOf(p)})`);
    await S.ctx.close();
  }

  /* A 401 mid form: the session ends, the save asks for sign in, and the code brings the form back. */
  {
    const S = await session(width, { client: PORTAL_TOKEN }); const p = S.page;
    await go(p, '/app/forms/FM12b');
    await formShown(p, 'FM12b');
    /* Portal asks: forms save themselves, so a save only goes out once something changed; type one answer, then the session
       ends and Done for now (which replaced Save and finish later) saves first and meets the 401. */
    await p.locator('[data-forms="form"] textarea, [data-forms="form"] input[type="text"]').first().fill('A line typed before the session ended').catch(() => {});
    await S.ctx.clearCookies();
    await button(p, /^Done for now/).first().click().catch(() => {});
    await p.locator('input[name="password"]').first().waitFor({ timeout: 6000 }).catch(() => {});
    ok(relOf(p) === '/', `a 401 mid form sends the device to Sign in (${relOf(p)})`);
    await signInByCode(p);
    ok(relOf(p) === '/forms/FM12b' && await formShown(p, 'FM12b'), `after the code it is back on the form (${relOf(p)})`);
    await S.ctx.close();
  }

  /* No code yet: the setup link carries the form as its next path. */
  {
    const S = await session(width); const p = S.page;
    await setCodeAt(p, `/app/c/${APP_SET_TOKEN}?next=${encodeURIComponent('/forms/FM12b')}`);
    ok(relOf(p) === '/forms/FM12b' && await formShown(p, 'FM12b'), `a client with no code sets it from the setup link and lands on the form (${relOf(p)})`);
    /* Already signed in as that client: the same link goes straight to the form. */
    await go(p, `/app/c/${PORTAL_TOKEN}?next=${encodeURIComponent('/forms/FM12b')}`);
    await wait(p, 1500);
    ok(relOf(p) === '/forms/FM12b', `the same kind of link on a device already signed in goes straight to the form (${relOf(p)})`);
    await S.ctx.close();
  }

  /* The allowlist: anything but a client app path is ignored, from the link and from storage. */
  if (width === 390) {
    for (const bad of ['https://evil.example/forms/FM12b', '//evil.example/forms/FM12b', '/forms/../settings', '/forms/FM12b/../../admin', '/admin', '/settings', 'javascript:alert(1)', '/forms/FM12b?x=1']) {
      const S = await session(width); const p = S.page;
      await setCodeAt(p, `/app/c/${APP_SET_TOKEN}?next=${encodeURIComponent(bad)}`);
      ok(new URL(p.url()).origin === new URL(BASE).origin && relOf(p) === '/', `next=${bad} is ignored: Home on this origin (${relOf(p)})`);
      await S.ctx.close();
    }
    const S = await session(width); const p = S.page;
    await p.addInitScript((k) => { try { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem(k, '//evil.example/x'); sessionStorage.setItem('__seeded', '1'); } } catch { /* none */ } }, NEXT_KEY);
    await go(p, '/app/');
    await p.locator('input[name="password"]').first().waitFor({ timeout: 6000 }).catch(() => {});
    await signInByCode(p);
    ok(new URL(p.url()).origin === new URL(BASE).origin && relOf(p) === '/', `a stored //host path is ignored too (${relOf(p)})`);
    await S.ctx.close();
  }

  /* Rob's Send sheet. */
  {
    /* L11 has a setup link and no code yet. */
    const S = await session(width, { leadsPatch: (l) => (l._id === 'L11' ? { ...l, phone: '(302) 555-0111', portal: { ...(l.portal || {}), enabled: true, token: 'setupL11token0123456789ab', code: { set: false, setAt: '', locked: false, lockedUntil: '', fails: 0 } } } : l) }); const p = S.page;
    await go(p, '/admin/clients/L11/forms/FM11c');
    await p.locator('.fb-send-btn').first().waitFor({ timeout: 8000 }).catch(() => {});
    await p.locator('.fb-send-btn').first().click().catch(() => {});
    await wait(p, 700);
    const msg = await p.locator('[data-forms="send-message"]').first().innerText().catch(() => '');
    ok(/\/c\/setupL11token0123456789ab\?next=%2Fforms%2FFM11c\b/.test(msg), `no code yet: the message carries the setup link with the form as its next path (${msg.replace(/\s+/g, ' ').slice(-90)})`);
    const sheet = await p.locator('.fb-send-sheet').first().innerText().catch(() => '');
    ok(/\S+ (has|have) not set a code yet, so this link sets it first/.test(sheet), 'and the sheet says this link sets the code first');
    await shot(p, 'send-no-code', width);
    await S.ctx.close();
  }
  {
    /* L12 has set a code: the plain form link, no setup line. */
    const S = await session(width); const p = S.page;
    await go(p, '/admin/clients/L12/forms/FM12b');
    await p.locator('.fb-send-btn').first().waitFor({ timeout: 8000 }).catch(() => {});
    await p.locator('.fb-send-btn').first().click().catch(() => {});
    await wait(p, 700);
    const msg = await p.locator('[data-forms="send-message"]').first().innerText().catch(() => '');
    ok(/\/forms\/FM12b\b/.test(msg) && !/\/c\//.test(msg) && !/next=/.test(msg), `a client with a code gets the plain form link (${msg.replace(/\s+/g, ' ').slice(-60)})`);
    const sheet = await p.locator('.fb-send-sheet').first().innerText().catch(() => '');
    ok(!/sets it first/i.test(sheet), 'and no setup line');
    /* Text it on a phone: Messages takes the screen right after the tap, so the sent stamp must leave inside the tap itself
       and outlive the app being put away (keepalive). The sms: navigation is stopped here; the fetch calls are recorded. */
    await p.evaluate(() => {
      window.__calls = []; window.__tapEnd = 0;
      const real = window.fetch.bind(window);
      window.fetch = (u, init = {}) => { window.__calls.push({ u: String(u), keepalive: !!init.keepalive, at: performance.now() }); return real(u, init); };
      document.addEventListener('click', () => { setTimeout(() => { window.__tapEnd = performance.now(); }, 0); }, { capture: true, once: true });
      const a = document.querySelector('.ls-text'); if (a) a.addEventListener('click', (e) => e.preventDefault());
    });
    await p.locator('.ls-text').first().click().catch(() => {});
    await wait(p, 800);
    const calls = await p.evaluate(() => ({ calls: window.__calls, end: window.__tapEnd }));
    const stamp = calls.calls.find(c => /[?&]a=sent\b/.test(c.u));
    ok(!!stamp && stamp.keepalive && calls.end > 0 && stamp.at <= calls.end, `Text it sends the stamp inside the tap, with keepalive (${stamp ? `keepalive ${stamp.keepalive}, ${Math.round(calls.end - stamp.at)}ms before the tap ended` : 'no ?a=sent call'})`);
    ok(calls.calls.filter(c => /[?&]a=sent\b/.test(c.u)).length === 1, 'and only once');
    await S.ctx.close();
  }
}

await browser.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
