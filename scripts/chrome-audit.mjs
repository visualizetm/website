/* Chrome audit: what surrounds every phone screen (Less Clutter).
 *
 * Every admin screen and state in scripts/audit-screens.mjs is loaded at 390 with a touch profile, and the chrome mode the shell
 * reports (data-chrome on .sh-root, src/shell/chrome.js) is checked against what is on the screen:
 *
 *   tabs      the glass pill is on screen at its full height with exactly four tabs (Home, Pipeline, Clients, Today), each with a
 *             visible label and an aria-label, and no More tab; the round + is on screen beside it (64px); the top bar carries none
 *             of the old global controls (Search, Quick add, and Notifications anywhere but Home, whose own action the bell is);
 *             a tab root (Home, Pipeline, Clients, Today, Deals) has no Back and every other list has one
 *   focused   the pill and the + are hidden (not just covered) and inert; the top bar is Back, the title and only what the screen
 *             declared
 *   always    a top bar never holds more than two actions beside Back
 *
 * Screens that must be tabs (the tab roots and the section lists) and screens that must be focused (a record, an editor, a step,
 * the Call Console's room, queue and summary, the setup pages) are named below, so a screen cannot slip into the wrong mode without
 * this failing. Other states (a sheet over a list) only have to be consistent.
 *
 *   node scripts/chrome-audit.mjs        AUDIT_BASE=http://127.0.0.1:4331 node scripts/chrome-audit.mjs
 */
import { chromium } from 'playwright-core';
import { mockRoutes } from './audit-fixtures.mjs';
import { SCREENS } from './audit-screens.mjs';
import { isTabRoot } from '../src/shell/backTree.js';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
const ONLY = process.env.AUDIT_ONLY || '';

const MUST_TABS = /^(quotes-list|quotes-draft|analytics|analytics-year|analytics-empty|tasks-home|pipeline|overview|docs-all|drafts|drafts-sent|leads-list|leads-declined|leads-nurture|triage-pile|triage-search|lists-grid|deals-list|deals-board|calendar-(day|week|month)|clients-list|projects-list|projects-archived|orders-list|concepts-list|reviews-list|submissions-list|calls-lists|calls-builder|landing|home|home-nextup-clear|more-redirect|settings-profile|back-[a-z]+)$/;
const OVER_SHEET = /^(search-(sheet|none)|today-composer)$/;
const MUST_FOCUSED = /^(notifications-page|search-(sheet|none)|today-composer|quote-editor|quote-step-.*|quote-custom|team-day|team-booked-by|leads-detail|triage-record|deals-detail|clients-detail|clients-money|clients-profile.*|lists-detail|lists-fill|calls-(queue|room|summary)|project-new.*|clients-showcase.*|planner-(on|off|empty|ideas.*)|clients-tasks.*|concepts-editor(?!-menu).*|compose.*|orders-detail|submissions-detail|reviews-sheet|settings-(notifications|integrations|team|doc-templates|data|danger-zone|emails.*)|docs-client|clients-docs-empty|doc-(empty|blocks|keyboard|save-failed)|design)$/;
/* The old shell's global trio. None of it may be in a phone top bar now; the bell is Home's own action and nowhere else. */
const GLOBAL = ['Search', 'Quick add'];
const isBell = (t) => /^Notifications/.test(t);
const TAB_LABELS = 'Home,Pipeline,Clients,Today';
const ACTIONS_MAX = 2;
/* Billy's Call Room (its own shell, the same frame): Calls, Callbacks and Me are roots with the three tab pill and none of the admin's
   global controls; the lead card, the call room, booking, Booked and the summary are focused. */
const ROOM_TABS = /^room-(today|triage|leads|leads-selected|lists|callbacks|me)$/;
const ROOM_FOCUSED = /^room-(lead|lead-rob|call|book|booked|summary)$/;
const ROOM_TAB_LABELS = 'Calls,Callbacks,Me';
const relOf = (pathname) => pathname.replace(/^\/admin/, '') || '/';

const url = (s) => `${BASE}${s.path}${s.open ? `${s.path.includes('?') ? '&' : '?'}open=${s.open}` : ''}`;
const read = () => {
  const root = document.querySelector('.sh-root'); const tabs = document.querySelector('.sh-tabs'); const pill = document.querySelector('.sh-tabs-glass');
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const top = [...document.querySelectorAll('.sh-top button')].filter(vis).map(e => e.getAttribute('aria-label') || e.textContent.trim());
  /* The outer .sh-tabs reserves no layout height by design (the pill floats over scrolled content), so the pill
     itself (.sh-tabs-glass) is what "visible at its full height" and "hidden" mean now. */
  const pillRect = pill ? pill.getBoundingClientRect() : null;
  const pillH = pillRect ? Math.round(pillRect.height) : 0;
  /* The pill and the + hide together: the row that holds both carries the slide and the fade (src/shell/TabBar.jsx). */
  const rowOf = (e) => e.closest('.sh-tabs-row') || e;
  const pillOnscreen = !!(pill && pillRect && pillRect.bottom > 0 && pillRect.top < window.innerHeight && getComputedStyle(rowOf(pill)).opacity !== '0');
  const tabButtons = [...document.querySelectorAll('.sh-tab')];
  const everyTabLabelled = tabButtons.length > 0 && tabButtons.every(e => !!e.getAttribute('aria-label'));
  /* Each tab shows its label under the icon (11px), and the round + sits beside the pill. */
  const tabVisible = tabButtons.map(e => (e.querySelector('.sh-tab-label')?.textContent || '').trim()).join();
  const tabLabelPx = tabButtons.length ? Math.round(parseFloat(getComputedStyle(tabButtons[0].querySelector('.sh-tab-label') || tabButtons[0]).fontSize)) : 0;
  const fab = document.querySelector('.sh-tabs .v-fab'); const fabRect = fab ? fab.getBoundingClientRect() : null;
  const fabOnscreen = !!(fab && fabRect.bottom > 0 && fabRect.top < window.innerHeight && getComputedStyle(rowOf(fab)).opacity !== '0');
  const fabPx = fab ? fab.offsetWidth : 0; // its layout size: a sheet over the page scales the page behind it
  const moreTab = !!document.querySelector('.sh-tab--more') || tabButtons.some(e => /^more$/i.test(e.getAttribute('aria-label') || ''));
  /* The More page carries no account card and no Sign out (the shell, milestone 3): a thumb cannot land on it there. */
  const accountCard = !!document.querySelector('.sh-content .mo-user') || [...document.querySelectorAll('.sh-content button, .sh-content a')].some(e => /^sign out$/i.test(e.textContent.trim()));
  const tabLabels = tabButtons.map(e => e.getAttribute('aria-label') || '').join();
  const sheetOpen = !!document.querySelector('.v-sheet');
  return { sheetOpen, tabVisible, tabLabelPx, fabOnscreen, fabPx, moreTab, pathname: location.pathname, tabLabels, tabText: tabButtons.map(e => e.innerText.trim()).join(''), chrome: root?.dataset.chrome || '', pillH, pillOnscreen, hidden: !!tabs?.classList.contains('is-hidden'), inert: tabs?.hasAttribute('inert'), top, everyTabLabelled, accountCard, current: document.querySelector('.sh-tab.is-active')?.getAttribute('aria-label') || null };
};

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
const rows = []; let failures = 0;
for (const s of SCREENS) {
  if (s.marketing || s.boot || s.session === false) continue;
  if (ONLY && !s.id.startsWith(ONLY)) continue;
  if (s.minWidth && 390 < s.minWidth) continue;
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.removeItem('vz_motion'); } catch {} });
  await mockRoutes(page, { session: true });
  const goto = (u) => page.goto(u, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  const bad = [];
  let r = null;
  try {
    if (s.prep) { await goto(`${BASE}/admin`); await s.prep(page, 390); }
    await goto(url(s));
    if (s.act) { await page.waitForTimeout(s.open ? 900 : 700); await s.act(page, 390); }
    await page.waitForFunction(() => !document.querySelector('.sh-content .v-skel'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(900);
    r = await page.evaluate(read);
    const mode = r.chrome;
    if (!['tabs', 'focused'].includes(mode)) bad.push(`mode "${mode}"`);
    const actions = r.top.filter(t => t !== 'Back');
    const rel = relOf(r.pathname || '');
    if (mode === 'tabs') {
      if (r.pillH < 40 || !r.pillOnscreen || r.hidden) bad.push(`tabs mode but the glass pill is ${r.pillH}px${r.pillOnscreen ? '' : ', offscreen'}${r.hidden ? ', hidden' : ''}`);
      if (!r.everyTabLabelled) bad.push('a tab is missing its aria-label');
      if (r.moreTab) bad.push('there is a More tab');
      if (s.room) {
        /* The Call Room's roots: its own three tabs, labelled like the admin's, and none of the admin's controls. */
        if (r.top.some(t => GLOBAL.includes(t) || isBell(t))) bad.push(`the room shows ${r.top.filter(t => GLOBAL.includes(t) || isBell(t)).join(', ')}`);
        if (r.tabLabels !== ROOM_TAB_LABELS) bad.push(`the room's tabs are "${r.tabLabels}"`);
        if (r.tabVisible !== ROOM_TAB_LABELS) bad.push(`the room's tabs show "${r.tabVisible}"`);
      } else {
        if (r.tabLabels !== TAB_LABELS) bad.push(`the tabs are "${r.tabLabels}", not ${TAB_LABELS}`);
        if (r.tabVisible !== TAB_LABELS) bad.push(`the tabs show "${r.tabVisible}" (each needs its visible label)`);
        if (r.tabLabelPx !== 11) bad.push(`a tab label is ${r.tabLabelPx}px, not 11`);
        if (!r.fabOnscreen || r.fabPx !== 64) bad.push(`the round + is ${r.fabOnscreen ? `${r.fabPx}px` : 'not on screen'}`);
        if (r.top.some(t => GLOBAL.includes(t))) bad.push(`the top bar keeps ${r.top.filter(t => GLOBAL.includes(t)).join(', ')}`);
        if (r.top.some(isBell) && rel !== '/') bad.push('the bell is on a page that is not Home');
        const wantBack = !isTabRoot(rel);
        if (wantBack && !r.top.includes('Back')) bad.push('a list one level in has no Back');
        if (!wantBack && r.top.includes('Back')) bad.push('a tab root shows a Back');
      }
      if (actions.length > ACTIONS_MAX) bad.push(`${actions.length} top bar actions (${actions.join(', ')})`);
    }
    if (mode === 'focused') {
      if (r.pillOnscreen || !r.hidden || !r.inert) bad.push(`focused mode but the glass pill is ${r.pillOnscreen ? 'onscreen' : 'offscreen'}${r.hidden ? '' : ', not hidden'}${r.inert ? '' : ', not inert'}`);
      if (!s.room && r.fabOnscreen) bad.push('focused mode but the round + is on screen');
      /* Search and the Today composer are full height sheets over the page they opened from (Less Clutter): the pill and the + step aside,
         and the sheet's own Cancel or X is the way out, so the page's top bar under the sheet is not this state's chrome. */
      if (!OVER_SHEET.test(s.id)) {
        if (!r.top.includes('Back')) bad.push('focused mode without a Back');
        if (r.top.some(t => GLOBAL.includes(t) || isBell(t))) bad.push(`focused mode keeps ${r.top.filter(t => GLOBAL.includes(t) || isBell(t)).join(', ')}`);
      } else if (!r.sheetOpen) bad.push('the focused sheet is not open');
      if (actions.length > ACTIONS_MAX) bad.push(`${actions.length} declared actions (${actions.join(', ')})`);
    }
    if (/^home/.test(s.id) && r.accountCard) bad.push('Home shows an account card or a Sign out');
    if (s.id === 'more-redirect' && rel !== '/') bad.push(`/more did not land on Home (${rel})`);
    if (MUST_TABS.test(s.id) && mode !== 'tabs') bad.push(`must be tabs, is ${mode}`);
    if (MUST_FOCUSED.test(s.id) && mode !== 'focused') bad.push(`must be focused, is ${mode}`);
    if (ROOM_TABS.test(s.id) && mode !== 'tabs') bad.push(`must be tabs, is ${mode}`);
    if (ROOM_FOCUSED.test(s.id) && mode !== 'focused') bad.push(`must be focused, is ${mode}`);
    if (s.room && !ROOM_TABS.test(s.id) && !ROOM_FOCUSED.test(s.id) && !s.region) bad.push('a room state with no chrome rule');
  } catch (e) { bad.push(String(e.message || e).split('\n')[0].slice(0, 100)); }
  if (bad.length) failures++;
  rows.push({ id: s.id, state: `${s.screen}: ${s.label}`, r, bad });
  console.log(`  ${bad.length ? 'FAIL' : 'ok  '} ${s.id.padEnd(30)} ${r ? `${r.chrome.padEnd(8)} pill ${String(r.pillH).padStart(2)}px top [${r.top.join(', ')}]` : ''}${bad.length ? '  ' + bad.join('; ') : ''}`);
  await page.close();
}

/* Controls are replaced between states, never added: walk a list, a record, its editor or step, and back, counting the top bar. */
const page = await ctx.newPage();
await page.addInitScript(() => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); localStorage.removeItem('vz_call_session'); } catch {} });
await mockRoutes(page, { session: true });
if (!ONLY) {
  const seq = [];
  await page.goto(`${BASE}/admin/clients`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800); seq.push(['clients list', await page.evaluate(read)]);
  /* A tap is the quick look, a sheet over the list (desktop job, Part 4); Open the full page is the record, and Back comes down the same two steps. */
  await page.locator('.sh-content [data-row-id] .v-stretch').first().evaluate(el => el.click()); await page.waitForTimeout(900); seq.push(['client quick look', await page.evaluate(read)]);
  await page.locator('.cl-lk-full').click(); await page.locator('.rc-head').first().waitFor({ timeout: 8000 }); await page.waitForTimeout(500); seq.push(['client record', await page.evaluate(read)]);
  await page.goBack(); await page.locator('.cl-treat').first().waitFor({ timeout: 8000 }); await page.waitForTimeout(500);
  await page.goBack(); await page.locator('.cl-treat').first().waitFor({ state: 'detached', timeout: 8000 }); await page.waitForTimeout(500); seq.push(['back to the list', await page.evaluate(read)]);
  await page.locator('.sh-tab[data-tab="dashboard"]').click(); await page.waitForTimeout(700); seq.push(['home', await page.evaluate(read)]);
  await page.goto(`${BASE}/admin/clients/L11/showcase`, { waitUntil: 'networkidle' }); await page.waitForTimeout(900); seq.push(['showcase overview', await page.evaluate(read)]);
  await page.getByRole('button', { name: /^Website/ }).first().click().catch(() => {}); await page.waitForTimeout(800); seq.push(['showcase step', await page.evaluate(read)]);
  await page.goBack(); await page.waitForTimeout(700); seq.push(['showcase overview again', await page.evaluate(read)]);
  for (const [name, v] of seq) {
    const acts = v.top.filter(t => t !== 'Back');
    const ok = acts.length <= ACTIONS_MAX && (v.chrome !== 'focused' || v.top[0] === 'Back');
    if (!ok) failures++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} walk: ${name.padEnd(24)} ${v.chrome.padEnd(8)} top [${v.top.join(', ')}]`);
  }
}
await page.close();
await browser.close();
console.log(`\nStates: ${rows.length}. Failures: ${failures}.`);
process.exit(failures ? 1 : 0);
