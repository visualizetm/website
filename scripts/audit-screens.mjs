/* The admin screen and state table every walking audit shares (Prompt 15):
 * the feel audit, the a11y audit, and the regression walk read this one list
 * so they cover the same screens the layout audit knows.
 *
 *   id        stable id (AUDIT_ONLY matches on its prefix)
 *   screen    group label for the report tables
 *   label     the state
 *   path      route (relative to the origin)
 *   region    where the checks look (default .sh-content); a function of width for panel or sheet
 *   resource  the mocked endpoint that drives empty and error states
 *   open      record id the forced loading variant deep links to (?open=)
 *   prep      runs on /admin before the state loads (localStorage setup)
 *   act       runs after load (opens a row, a tab, a sheet)
 *   detail    a detail state: empty and error belong to its list
 *   static    no forced loading state
 *   boot      'authed' or 'fresh': the boot frame rows
 *   session   set false for a public marketing page (no admin auth mock needed)
 *   emptyResource  a11y-audit only: mocks this resource's empty payload (see audit-fixtures.mjs EMPTY)
 *   marketing a public marketing page: a11y-audit runs it, feel-audit skips it
 *             (its skeleton/fit/entrance machinery is built around the admin
 *             shell's .sh-content region and .v-skel convention, not this
 *             site's own .wk-skel/.cs-skel; layout-audit covers it separately)
 */
export const SESSION = (mode) => ({ ids: ['L0', 'L1', 'L3', 'L4', 'L6', 'L7'], idx: 0, stats: {}, logged: {}, startedAt: Date.now(), size: 6, mode });
export const setLS = (page, k, v) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [k, v]).catch(() => {});
export const rmLS = (page, k) => page.evaluate((k) => localStorage.removeItem(k), k).catch(() => {});
export /* A doc opened from a list on a phone is in Read (prompt 3 of 3): the editor states switch to Edit first. */
const toEdit = async (p) => { await p.waitForSelector('.dc-blocks, .dr-article', { timeout: 8000 }).catch(() => {}); if (await p.$('.dr-article')) await p.getByRole('radio', { name: 'Edit', exact: true }).click().catch(() => {}); await p.waitForSelector('.dc-blocks', { timeout: 8000 }).catch(() => {}); };
const click = (loc, t = 4000) => loc.first().click({ timeout: t }).catch(() => {});
/* The planner's post editor (Planner v2): a side sheet on a computer, its own path on a phone (/clients/:id/planner/:postId). A computer
   opens the card on the board; a phone goes to the editor's path, since the board shows one column there. */
const openPlannerPost = (id, text) => async (p, w) => {
  if (w < 768) { const u = new URL(p.url()); await p.goto(`${u.origin}/admin/clients/L11/planner/${id}${u.search}`, { waitUntil: 'domcontentloaded' }).catch(() => {}); await p.waitForTimeout(800); return; } // keeps ?loading=1 for the forced loading pass
  await click(text ? p.locator('.pb-card').filter({ hasText: text }).first().locator('.v-stretch') : p.locator('.pb-card .v-stretch').first());
};
const plannerEditorRegion = (w) => (w < 768 ? '.sh-content' : '.v-sheet');
/* A tab on a computer, a row button on a phone (Settings is a list of rows there). */
export const tab = async (page, name) => { const t = page.getByRole('tab', { name: new RegExp('^' + name) }); if (await t.count()) return click(t, 3000); const b = page.locator('.sh-content').getByRole('button', { name: new RegExp('^' + name) }); if (await b.count()) return click(b, 3000); /* Less Clutter renamed some Settings rows (Integrations is Connections, Data is Import and export): their data-tab is the old id */ return click(page.locator(`.sh-content [data-tab="${name.toLowerCase().split(' ')[0]}"]`), 3000); };
/* The record's sections (UI simplification, part A): a tab on a computer, a row button on a phone. */
/* A phone's record is a first screen (the header, the strip and the stage's own section) with a row per other section; a row opens that section on
   a screen of its own. To reach a section: if its row is not here we are on another section's screen, so go Back to the first screen, then press the row.
   The section the first screen already shows has no row. */
export const phoneSection = async (page, name, t = 3000) => {
  const row = page.locator('.sh-content .rc-row-btn').filter({ hasText: new RegExp('^' + name) }).first();
  if (!(await row.count()) && (await page.locator('.rc-secscreen').count())) { await page.locator('.sh-top-back').first().click({ timeout: t }).catch(() => {}); await page.waitForTimeout(500); }
  if (await row.count()) { await row.click({ timeout: t }).catch(() => {}); await page.waitForTimeout(400); }
};
export const openSection = async (page, width, name) => { if (width >= 768) await tab(page, name); else await phoneSection(page, name); };
export const openRow = async (page, width, text, mobileName) => {
  if (width >= 1024) await click(page.locator('.v-tr', { hasText: text }));
  else await click(page.getByRole('button', { name: mobileName }));
};

/* Every screen and state. `region` is where the checks look; `resource` is the
 * mocked endpoint that drives the empty and error states; `open` is the record
 * the forced loading variant deep links to (a skeleton must show while it resolves). */
export const SCREENS = [
  { id: 'boot', screen: 'Boot and login', label: 'boot, signed in hint', path: '/admin', region: '#root', boot: 'authed', static: true },
  { id: 'boot-fresh', screen: 'Boot and login', label: 'boot, no hint', path: '/admin', region: '#root', boot: 'fresh', static: true },
  { id: 'login', screen: 'Boot and login', label: 'login form', path: '/admin', region: '.aa-loginpage', session: false, static: true, resource: null },

  // Next up with no folds: six sections always open (Overdue, Today, This week, Later, Meetings, Lists ready) under four tiles;
  // the skeleton draws the sections at fixed counts. The prep clears a stale call session.
  /* Home (Less Clutter): the greeting, what is due and the Everything list that replaced the More page. */
  /* noEmpty: Home always lists its sections (HOME_GROUPS); with nothing due its brief says so, which is the 'nothing due' state below. */
  { id: 'home', screen: 'Home', label: 'the greeting, what is due, everything else as rows', path: '/admin', resource: 'leads', noEmpty: true, prep: (p) => p.waitForSelector('.hm-all, .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'analytics', screen: 'Analytics', label: 'its own page: range, KPIs and charts', path: '/admin/analytics', resource: 'analytics', prep: (p) => p.waitForSelector('[data-card="kpis"], .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'analytics-year', screen: 'Analytics', label: 'the Year range', path: '/admin/analytics', resource: 'analytics', prep: (p) => p.waitForSelector('[data-card="kpis"], .v-error', { timeout: 4000 }).catch(() => {}), /* the range control sits under Next up now: click it without scrolling it into view, so the fit is still measured with the page at the top */ act: (p) => p.getByRole('radio', { name: 'Year' }).first().evaluate(e => e.click()).catch(() => {}) },
  { id: 'home-nextup-clear', screen: 'Home', label: 'nothing due: Today and Overdue each say they are clear', path: '/admin', resource: 'leads', emptyResource: 'leads', static: true, prep: (p) => p.waitForSelector('[data-card="next-today"], .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'analytics-empty', screen: 'Analytics', label: 'nothing recorded yet: every chart in its empty state', path: '/admin/analytics', resource: 'analytics', emptyResource: 'analytics', prep: (p) => p.waitForSelector('[data-card="kpis"], .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'tasks-home', screen: 'Tasks', label: 'the queue', path: '/admin/tasks', resource: 'leads', prep: async (p) => { await rmLS(p, 'vz_call_session'); await p.waitForSelector('.nu-row, .v-empty', { timeout: 4000 }).catch(() => {}); } },
  /* The record beside the queue opens from the leads the queue already holds (no request of its own), so like an overlay it has no loading state to force: static. */
  { id: 'tasks-home-record', screen: 'Tasks', label: 'a tapped record beside the queue', path: '/admin/tasks', resource: 'leads', minWidth: 1024, region: '.db-main', detail: true, static: true, prep: (p) => rmLS(p, 'vz_call_session'), act: (p) => click(p.locator('.nu-row .v-stretch').first()) },
  { id: 'tasks-home-email-menu', screen: 'Tasks', label: 'an email task row, its menu open (Preview the email, Edit email)', path: '/admin/tasks', resource: 'leads', region: '[role="menu"]', detail: true, static: true, prep: (p) => rmLS(p, 'vz_call_session'), act: async (p) => { await p.waitForSelector('.nu-row .nu-send', { timeout: 4000 }); await click(p.locator('.nu-row:has(.nu-send) button[aria-haspopup]').first()); await p.getByRole('menuitem', { name: 'Preview the email' }).waitFor({ timeout: 3000 }); } },
  { id: 'tasks-home-snooze', screen: 'Tasks', label: 'the snooze picker', path: '/admin/tasks', resource: 'leads', region: '.v-sheet', detail: true, prep: (p) => rmLS(p, 'vz_call_session'), act: async (p) => { await click(p.locator('.nu-row button[aria-haspopup]').first()); await click(p.getByRole('menuitem', { name: 'Snooze until' })); } },


  /* Back, done once: one back state per section. The third row opens, Back (the top bar, or a phone sheet's Close) returns to the list with the row lit (.nav-restored). */
  ...[['leads', '/admin/leads', { vz_leads_view: 'list' }], ['triage', '/admin/triage', null], ['lists', '/admin/lists', null], ['deals', '/admin/deals', null], ['clients', '/admin/clients', null], ['projects', '/admin/projects', null], ['orders', '/admin/orders', null], ['reviews', '/admin/reviews', null], ['submissions', '/admin/submissions', null], ['dashboard', '/admin', null]].map(([id, path, ls]) => ({
    id: `back-${id}`, screen: 'Back', label: `${id}: the list after Back, the row lit`, path, resource: id === 'orders' ? 'orders' : id === 'submissions' ? 'submissions' : id === 'lists' ? 'lists' : id === 'projects' ? 'projects' : 'leads', detail: true, noFit: true,
    prep: ls ? (p) => Promise.all(Object.entries(ls).map(([k, v]) => setLS(p, k, v))) : undefined,
    act: async (p) => {
      const rows = p.locator('.sh-content [data-row-id]:visible'); const n = await rows.count(); if (!n) return;
      const row = rows.nth(Math.min(2, n - 1)); const s = row.locator('.v-stretch');
      if (await s.count()) await s.first().evaluate(el => el.click()); else await row.click({ timeout: 4000 }).catch(() => {});
      await p.waitForTimeout(700);
      const x = p.locator('[role="dialog"] .v-sheet-x');
      if (await x.count() && await x.first().isVisible().catch(() => false)) await click(x); else await click(p.locator('.sh-top-back'));
      await p.locator('.sh-content .nav-restored').first().waitFor({ state: 'attached', timeout: 4000 }).catch(() => {});
    },
  })),
  { id: 'leads-kanban', screen: 'Leads', label: 'list, kanban', path: '/admin/leads', resource: 'leads', minWidth: 1024, prep: (p) => setLS(p, 'vz_leads_view', 'kanban') },
  { id: 'leads-list', screen: 'Leads', label: 'list, cards or table', path: '/admin/leads', resource: 'leads', prep: (p) => setLS(p, 'vz_leads_view', 'list') },
  { id: 'leads-filters', screen: 'Leads', label: 'the Filters sheet', path: '/admin/leads', resource: 'leads', region: '.v-sheet', detail: true, prep: (p) => setLS(p, 'vz_leads_view', 'list'), act: async (p) => { await click(p.locator('.ld-filters-btn')); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  { id: 'leads-detail', screen: 'Leads', label: 'lead detail', path: '/admin/leads', open: 'L0', region: '.aa-main.ld-main', resource: 'leads', detail: true, prep: (p) => setLS(p, 'vz_leads_view', 'list'), act: (p, w) => click(p.locator(w >= 1024 ? '.v-tr' : '.lc')) },

  { id: 'calls-lists', screen: 'Call Console', label: 'the lists to run', path: '/admin/calls', resource: 'lists', prep: (p) => rmLS(p, 'vz_call_session') },
  // calls-builder is noFit: the builder is reached by a click on the lists screen, so the skeleton the audit sees is the lists one.
  { id: 'calls-builder', screen: 'Call Console', label: 'quick session builder', path: '/admin/calls', resource: 'leads', noFit: true, prep: (p) => rmLS(p, 'vz_call_session'), act: async (p) => { await click(p.getByRole('button', { name: 'Quick session' })); await p.mouse.move(0, 0); } }, // the pointer leaves the sticky Start button, so axe reads it at rest and not on hover
  { id: 'calls-queue', screen: 'Call Console', label: 'queue', path: '/admin/calls', resource: 'leads', region: '.cc-page', detail: true, prep: (p) => setLS(p, 'vz_call_session', SESSION('queue')) },
  { id: 'calls-room', screen: 'Call Console', label: 'room', path: '/admin/calls', resource: 'leads', region: '.cc-page', detail: true, prep: (p) => setLS(p, 'vz_call_session', SESSION('room')) },
  { id: 'calls-summary', screen: 'Call Console', label: 'summary', path: '/admin/calls', resource: 'leads', region: '.cc-page', detail: true, prep: (p) => setLS(p, 'vz_call_session', SESSION('summary')) },

  // Triage (CRM revamp, step 4): the stack on a phone, the table on a desktop, the Keep sheet, the Capture sheet.
  { id: 'pipeline', screen: 'Pipeline overview', label: 'the funnel and the six cards', path: '/admin/pipeline', resource: 'leads', prep: (p) => p.waitForSelector('.dash-grid, .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'pipeline-deny', screen: 'Pipeline overview', label: 'Deny from the Triage card opens the decline sheet', path: '/admin/pipeline', resource: 'leads', region: '.v-sheet', detail: true, act: (p) => click(p.locator('.pd-deny').first()) },
  { id: 'overview', screen: 'Client overview', label: 'the stat row and the six cards', path: '/admin/overview', resource: 'leads', prep: (p) => p.waitForSelector('.dash-grid, .v-error', { timeout: 4000 }).catch(() => {}) },
  { id: 'triage-pile', screen: 'Triage', label: 'the pile (stack on a phone, table on a desktop)', path: '/admin/triage', resource: 'leads', region: '.tr-shell', prep: (p) => rmLS(p, 'vz_call_session') }, // /triage now redirects into the Calls hub (AdminCallsHub.jsx), which mounts AdminCalls underneath; a session left in storage by an earlier calls-* screen in this same context must not resume and hide the hub's own view here
  /* Look before you decide: the record opened from the stack or the table, the search and a chip on. */
  { id: 'triage-record', screen: 'Triage', label: 'the record with the decision bar', path: '/admin/triage', open: 'L16', resource: 'leads', region: '.tr-main', detail: true },
  { id: 'triage-search', screen: 'Triage', label: 'a search and a filter on', path: '/admin/triage', resource: 'leads', region: '.tr-shell', detail: true, act: async (p) => { await p.getByLabel('Search triage').fill('Lead'); await click(p.locator('.tr-filter')); await p.waitForTimeout(350); await click(p.locator('[data-opt="more:phone"]')); await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(350); } },
  { id: 'triage-keep', screen: 'Triage', label: 'the Keep sheet', path: '/admin/triage', resource: 'leads', region: '.v-sheet', detail: true, act: async (p, w) => { if (w >= 768) { await click(p.getByRole('button', { name: /^Lead Business 16 actions$/ })); await click(p.getByRole('menuitem', { name: 'Keep' })); } else await click(p.getByRole('button', { name: /^Keep Lead Business 16/ })); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  /* Less Clutter: on a phone Capture a lead is Triage's own button; on a computer it is in the top bar's quick add. */
  { id: 'triage-capture', screen: 'Triage', label: 'Capture a lead', path: '/admin/calls?section=triage', resource: 'leads', region: '.v-sheet', detail: true, act: async (p, w) => { if (w < 768) { await click(p.getByRole('button', { name: 'Capture a lead' })); } else { await click(p.locator('.sh-quickadd')); await click(p.getByRole('menuitem', { name: 'Capture a lead' })); } await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  // Dial lists (CRM revamp, step 3).
  { id: 'lists-grid', screen: 'Lists', label: 'the open lists', path: '/admin/lists', resource: 'lists' },
  { id: 'lists-detail', screen: 'Lists', label: 'one list, its leads in order', path: '/admin/lists', open: 'LS1', resource: 'lists', region: '.ls-shell', detail: true, act: (p) => click(p.getByRole('button', { name: /^Open Tuesday morning/ })) },
  { id: 'lists-fill', screen: 'Fill from filters', label: 'the chips in one column, the count, the sticky Add', path: '/admin/lists/LS1/fill', resource: 'lists' },
  { id: 'lists-picker', screen: 'Lists', label: 'Add to list from a record', path: '/admin/leads', open: 'L3', region: '.v-sheet', resource: 'lists', detail: true, prep: (p) => setLS(p, 'vz_leads_view', 'list'), act: async (p) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await click(p.getByRole('button', { name: /^(Add to list|Move list)$/ })); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  // Deals (CRM revamp, step 5): the board on a desktop, the grouped list on a phone, the record on Checkpoints, the Mark paid modal.
  { id: 'deals-board', screen: 'Deals', label: 'the board', path: '/admin/deals', resource: 'leads', minWidth: 1024 },
  { id: 'deals-list', screen: 'Deals', label: 'the grouped list', path: '/admin/deals', resource: 'leads', maxWidth: 1023 },
  { id: 'deals-detail', screen: 'Deals', label: 'the record on Checkpoints', path: '/admin/deals', open: 'L9', region: '.aa-main.dl-main', resource: 'leads', detail: true, act: (p) => click(p.getByRole('button', { name: /^Open Lead Business 9/ })) },
  { id: 'deals-send', screen: 'Deals', label: 'the send email modal', path: '/admin/deals', open: 'L8', region: '.v-modal', resource: 'leads', detail: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Checkpoints'); await click(p.locator('.dc-send')); await p.waitForSelector('.v-modal', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'deals-markpaid', screen: 'Deals', label: 'the Mark paid modal', path: '/admin/deals', open: 'L9', region: '.v-modal', resource: 'leads', detail: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Money'); await click(p.locator('.iv-paid')); await p.waitForSelector('.v-modal', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } }, // the pointer leaves the confirm button, so axe reads it at rest and not on hover

  // calendar-day is noFit: its Overdue callbacks card shows only when callbacks are overdue, which the skeleton cannot know.
  { id: 'calendar-day', screen: 'Calendar', label: 'day', path: '/admin/calendar', resource: 'leads', noFit: true, prep: (p) => setLS(p, 'vz_cal_view', 'day') },
  // calendar-agenda is noFit like calendar-day: the overdue card and the number of days with events are not known to the skeleton.
  { id: 'calendar-agenda', screen: 'Calendar', label: 'agenda', path: '/admin/calendar', resource: 'leads', noFit: true, prep: (p) => setLS(p, 'vz_cal_view', 'agenda') },
  { id: 'calendar-week', screen: 'Calendar', label: 'week', path: '/admin/calendar', resource: 'leads', prep: (p) => setLS(p, 'vz_cal_view', 'week') },
  { id: 'calendar-month', screen: 'Calendar', label: 'month', path: '/admin/calendar', resource: 'leads', prep: (p) => setLS(p, 'vz_cal_view', 'month') },
  { id: 'calendar-crm-layers', screen: 'Calendar', label: 'week with the CRM layer on', path: '/admin/calendar', resource: 'leads', noFit: true, prep: async (p) => { await setLS(p, 'vz_cal_view', 'week'); await setLS(p, 'vz_cal_layers', ['tasks', 'callbacks', 'posts']); } },

  { id: 'clients-list', screen: 'Clients', label: 'list', path: '/admin/clients', resource: 'leads' },
  { id: 'clients-filters', screen: 'Clients', label: 'the Filters sheet', path: '/admin/clients', resource: 'leads', region: '.v-sheet', detail: true, act: async (p) => { await click(p.locator('.v-lbar-filter')); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  { id: 'clients-detail', screen: 'Clients', label: 'client detail (the Project tab, the rows on a phone)', path: '/admin/clients', open: 'L11', region: '.aa-main.cl-main', resource: 'leads', detail: true, act: (p, w) => openRow(p, w, 'Lead Business 11', 'Open Lead Business 11') },
  // UI simplification, part A: the record in lead, deal and client modes at both widths is leads-detail, deals-detail and clients-detail; these are its Money section and the Add a detail sheet.
  /* Client portal (prompt 1): the Portal sheet from the workspace card on a live link (L12). The card without a link is on L11's record, which clients-detail already walks; regression 26c asserts its line and its Generate link. */
  { id: 'clients-portal', screen: 'Clients', label: 'the Portal sheet: link, QR, send, template, cards, PIN, documents', path: '/admin/clients', open: 'L12', region: '.v-sheet', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.rc-ws-card--portal', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rc-ws-card--portal .rc-ws-btn')); await p.waitForSelector('.ps-sheet', { timeout: 4000 }).catch(() => {}); } },
  /* Portal revamp: the client's waiting call request (Book it, Not this time) and their messages on the Portal card. */
  { id: 'clients-portal-asks', screen: 'Clients', label: 'the Portal card: a call they asked for and their messages', path: '/admin/clients', open: 'L12', region: '.rc-ws-card--portal', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.rc-ws-card--portal .rc-ws-ask', { timeout: 8000 }).catch(() => {}); } },
  { id: 'task-sheet', screen: 'Clients', label: 'the Set task sheet', path: '/admin/clients', open: 'L11', region: '.v-sheet', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); const chip = p.locator('.rc-quick-chip--task'); if (await chip.count()) { await click(chip.first()); return; } await click(p.getByRole('button', { name: 'More actions' })); await click(p.getByRole('menuitem', { name: /^Set task|^Edit task/ })); } },
  { id: 'clients-pane-rail', screen: 'Clients', label: 'client detail, the list pane collapsed to its rail', path: '/admin/clients', open: 'L11', minWidth: 1024, region: '.sh-content', resource: 'leads', detail: true, noFit: true, act: async (p) => { await p.waitForSelector('.v-pane-toggle', { timeout: 8000 }).catch(() => {}); await click(p.locator('.v-pane-toggle')); await p.waitForTimeout(400); } },
  { id: 'clients-profile', screen: 'Clients', label: 'client detail, the full profile (a panel or a pushed screen)', path: '/admin/clients', open: 'L11&sec=profile', region: (w) => (w < 768 ? '.aa-main.cl-main' : '.v-sheet'), resource: 'leads', detail: true, act: async (p, w) => { if (w < 768) return; /* a phone opens on the Profile screen by its link (sec=profile); a computer opens the panel */ await p.waitForSelector('.rc-pf-open', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rc-pf-open')); await p.waitForTimeout(500); } },
  { id: 'clients-profile-add', screen: 'Clients', label: 'client detail, Add a detail from the profile', path: '/admin/clients', open: 'L11', region: '.v-sheet', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.rc-pf-open', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rc-pf-open')); await p.waitForTimeout(500); await click(p.locator('.rc-add-detail')); await p.waitForTimeout(400); } },
  { id: 'clients-money', screen: 'Clients', label: 'client detail, Money', path: '/admin/clients', open: 'L11', region: '.aa-main.cl-main', resource: 'leads', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Money'); } },
  /* The Emails section (the email system, milestone 4) on a deal and on a client, and the sent email sheet. */
  { id: 'deals-emails', screen: 'Deals', label: 'the record on Emails', path: '/admin/deals', open: 'L9', region: '.aa-main.dl-main', resource: 'leads', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Emails'); await p.waitForSelector('.rc-email-row', { timeout: 6000 }).catch(() => {}); } },
  { id: 'deals-emails-sheet', screen: 'Deals', label: 'a sent email: the exact HTML, Send again, Cancel send', path: '/admin/deals', open: 'L9', region: '.v-sheet', resource: 'leads', detail: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Emails'); await click(p.locator('.rc-email-row .v-stretch').first()); await p.waitForSelector('.el-sheet .ep-frame', { timeout: 6000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'clients-emails', screen: 'Clients', label: 'client detail, Emails', path: '/admin/clients', open: 'L11', region: '.aa-main.cl-main', resource: 'leads', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Emails'); await p.waitForSelector('.rc-email-row', { timeout: 6000 }).catch(() => {}); } },
  /* Custom forms (subagent A): the record's Forms section on L11 (its rows, the empty line, the New form sheet), the builder on a fixture form, a new blank one, a form that is not there, the Add a question sheet and the Send sheet. */
  { id: 'forms-section', screen: 'Forms', label: 'client detail, Forms: the open requests card and the forms with their pills', path: '/admin/clients', open: 'L11', region: '.aa-main.cl-main', resource: 'forms', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Forms'); await p.waitForSelector('[data-form-row]', { timeout: 6000 }).catch(() => {}); } },
  { id: 'forms-section-empty', screen: 'Forms', label: 'client detail, Forms: no forms yet (one line, New form)', path: '/admin/clients', open: 'L11', region: '.aa-main.cl-main', resource: 'forms', emptyResource: 'forms', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Forms'); await p.waitForSelector('[data-forms="section"]', { timeout: 6000 }).catch(() => {}); } },
  { id: 'forms-new-sheet', screen: 'Forms', label: 'the New form sheet: blank and the seven templates', path: '/admin/clients', open: 'L11', region: '.v-sheet', resource: 'forms', detail: true, act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await openSection(p, w, 'Forms'); await p.waitForSelector('.fm-new', { timeout: 6000 }).catch(() => {}); await click(p.locator('.fm-new')); await p.waitForSelector('.fm-pick-row', { timeout: 4000 }).catch(() => {}); } },
  { id: 'forms-builder', screen: 'Forms', label: 'the builder on a change form (Website change request, answered)', path: '/admin/clients/L11/forms/FM11a', resource: 'forms', noEmpty: true, noFit: true },
  { id: 'forms-builder-collect', screen: 'Forms', label: 'the builder on an information form with answers (Testimonials)', path: '/admin/clients/L11/forms/FM11b', resource: 'forms', noEmpty: true, noFit: true, detail: true },
  { id: 'forms-builder-new', screen: 'Forms', label: 'a new blank form (made, then on its own path)', path: '/admin/clients/L11/forms/new', resource: 'forms', noEmpty: true, noFit: true },
  { id: 'forms-builder-missing', screen: 'Forms', label: 'a form that is not here', path: '/admin/clients/L11/forms/FMgone', resource: 'forms', detail: true, static: true },
  { id: 'forms-builder-questions', screen: 'Forms', label: 'the builder, the Questions step (a phone) or the page (a computer)', path: '/admin/clients/L11/forms/FM11c', resource: 'forms', detail: true, noFit: true, act: async (p, w) => { await p.waitForSelector('[data-forms="builder"] .fb-card', { timeout: 8000 }).catch(() => {}); if (w < 768) { await click(p.locator('.fb-step-row[data-step="questions"] .v-stretch')); await p.waitForTimeout(500); } } },
  { id: 'forms-type-sheet', screen: 'Forms', label: 'the Add a question sheet (the ten types)', path: '/admin/clients/L11/forms/FM11a', region: '.v-sheet', resource: 'forms', detail: true, act: async (p, w) => { await p.waitForSelector('[data-forms="builder"] .fb-card', { timeout: 8000 }).catch(() => {}); if (w < 768) { await click(p.locator('.fb-step-row[data-step="questions"] .v-stretch')); await p.waitForTimeout(500); } await click(p.locator('.fb-add')); await p.waitForSelector('[data-forms="type-sheet"]', { timeout: 4000 }).catch(() => {}); } },
  { id: 'forms-send-sheet', screen: 'Forms', label: 'Send to the client: the message and the link buttons', path: '/admin/clients/L11/forms/FM11a', region: '.v-sheet', resource: 'forms', detail: true, act: async (p) => { await p.waitForSelector('.fb-send-btn', { timeout: 8000 }).catch(() => {}); await click(p.locator('.fb-send-btn')); await p.waitForSelector('.fb-send-sheet .ls-send', { timeout: 4000 }).catch(() => {}); } },
  { id: 'record-add-detail', screen: 'Leads', label: 'the Add a detail sheet', path: '/admin/leads', open: 'L3', region: '.v-sheet', resource: 'leads', detail: true, prep: (p) => setLS(p, 'vz_leads_view', 'list'), act: async (p, w) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); if (w < 768) await openSection(p, w, 'Details'); await click(p.locator('.rc-add-detail')); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  /* Site Prompt 7 moved the Showcase editor out of the client record into
   * its own page, so this is a plain route now, not a tab to click. Two
   * rows: the fully populated client, and the one whose uploads are a
   * portrait and a panorama. */
  // Projects (CRM revamp, step 7): the table on a desktop, the cards on a phone, archived shown.
  { id: 'projects-list', screen: 'Projects', label: 'every project with its next action and invoice', path: '/admin/projects', resource: 'projects' },
  { id: 'projects-archived', screen: 'Projects', label: 'archived shown', path: '/admin/projects', resource: 'projects', detail: true, act: async (p) => { await click(p.locator('.pj-bar .v-lbar-filter')); await p.waitForTimeout(400); await click(p.locator('[data-opt="more:archived"]')); await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(450); } },
  // Nothing computer only: the new project page at every width, then the four editors, one column under 768.
  { id: 'project-new', screen: 'New project', label: 'a package for a client', path: '/admin/clients/L11/projects/new', resource: 'leads' },
  { id: 'project-new-retainer', screen: 'New project', label: 'a retainer plan and the bill day', path: '/admin/clients/L11/projects/new?mode=retainer', resource: 'leads', detail: true },
  { id: 'project-new-pick', screen: 'New project', label: 'which client first', path: '/admin/projects/new', resource: 'leads', region: '.v-sheet', detail: true },
  { id: 'clients-showcase', screen: 'Showcase editor', label: 'published, every section', path: '/admin/clients/L11/showcase', resource: 'leads', noFit: true },
  { id: 'clients-showcase-shapes', screen: 'Showcase editor', label: 'portrait and panoramic uploads', path: '/admin/clients/L14/showcase', resource: 'leads', noFit: true },

  /* The Content Planner editor (planner prompt 2). L11 has a planner on with
     a full month including a post in review carrying a client note; L13 has
     one switched off. The Sheet, the save bar and the regenerate dialog are
     driven by the layout audit's own walk, which can press things. */
  // The planner states are noFit: the layout depends on the client's planner setting and the month's posts, unknown until the lead loads.
  { id: 'planner-on', screen: 'Planner editor', noFit: true, label: 'enabled, a full month', path: '/admin/clients/L11/planner', resource: 'leads' },
  { id: 'planner-off', screen: 'Planner editor', noFit: true, label: 'disabled', path: '/admin/clients/L13/planner', resource: 'leads' },
  { id: 'planner-empty', screen: 'Planner editor', noFit: true, label: 'a month with no posts', path: '/admin/clients/L11/planner?month=2030-07', resource: 'leads' },
  { id: 'planner-sheet', screen: 'Planner editor', label: 'post editor (a sheet on a computer, its own screen on a phone), a change asked', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO3', '') },
  /* Planner v2: the board's other two views (the segment on a computer, the top bar's more menu on a phone), and the phone's one
     segment moved to With the client (planner Less Clutter). */
  { id: 'planner-calendar', screen: 'Planner editor', noFit: true, label: 'the month as a calendar', path: '/admin/clients/L11/planner', resource: 'leads', act: async (p, w) => { if (w < 768) { await click(p.getByRole('button', { name: 'More', exact: true })); await p.waitForTimeout(250); await click(p.getByRole('menuitem', { name: /^Calendar/ })); } else await click(p.getByRole('radio', { name: 'Calendar' })); await p.waitForTimeout(400); } },
  { id: 'planner-board-waiting', screen: 'Planner editor', noFit: true, label: 'the board on With the client (the segment on a phone)', path: '/admin/clients/L11/planner', resource: 'leads', act: async (p, w) => { if (w < 768) { await click(p.locator('.pb-seg [role="radio"]').nth(1)); await p.waitForTimeout(400); } } },
  /* The phone's post editor is an overview of rows; a row opens its step as a sheet. On a computer it is the side sheet as before. */
  { id: 'planner-sheet-caption', screen: 'Planner editor', label: 'post editor, the Caption step (a phone) or the side sheet (a computer)', path: '/admin/clients/L11/planner', region: '.v-sheet', resource: 'leads', detail: true, act: async (p, w) => { await openPlannerPost('PO1', 'Peach dumplings')(p, w); if (w < 768) { await click(p.locator('.ps-row[data-step="caption"] .v-stretch')); await p.waitForTimeout(400); } } },
  /* The format control and the platform chips, on a post that is a story
     (no hashtag field) and on one that is blocked from approval. */
  /* Tasks (the task system, milestone 5): a focused screen; a checklist is a step on a phone; Quick add and the template picker are sheets. */
  // noFit: the overview is one row per checklist the client and their projects carry, so the loaded row count depends on the data (the same exemption as the planner editor); the skeleton draws the search, the total, three rows and the add bar.
  { id: 'clients-tasks', screen: 'Tasks', label: 'a client with checklists', path: '/admin/clients/L11/tasks', resource: 'leads', noFit: true },
  { id: 'clients-tasks-empty', screen: 'Tasks', label: 'a client with none yet', path: '/admin/clients/L13/tasks', resource: 'leads', noFit: true },
  { id: 'clients-tasks-list', screen: 'Tasks', label: 'one checklist (a step on a phone)', path: '/admin/clients/L11/tasks', resource: 'leads', noFit: true, act: async (p, w) => { if (w < 768) { await click(p.locator('.tk-body .v-stretch').first()); await p.waitForTimeout(500); } } },
  { id: 'clients-tasks-quick', screen: 'Tasks', label: 'the Quick add sheet', path: '/admin/clients/L11/tasks', resource: 'leads', region: '.v-sheet', detail: true, act: (p, w) => click(p.locator(w < 768 ? '.tk-add' : '.tk-add-top').first()) },
  { id: 'clients-tasks-template', screen: 'Tasks', label: 'the template picker', path: '/admin/clients/L11/tasks', resource: 'leads', region: '.v-sheet', detail: true, act: (p) => click(p.locator('.tk-template').first()) },
  /* Carousel posts (carousel job): the editor's slide strip on a seven slide carousel (the cover chip, the counter, the square slide's ratio line), and the board with its stack icon. */
  { id: 'planner-sheet-carousel', screen: 'Planner editor', label: 'post editor, a carousel of seven (the slide strip)', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO30', 'Before and after') },
  { id: 'planner-sheet-ad', screen: 'Planner editor', label: 'post editor, an ad', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO20', 'October interior offer') },
  { id: 'planner-sheet-video', screen: 'Planner editor', label: 'post editor, a planned video ad', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO21', 'Ceramic coat reel') },
  /* Ideas is a view of the planner page now (Planner v2), not a card beside the month, so its region is the page at every width. */
  { id: 'planner-ideas', screen: 'Planner editor', noFit: true, label: 'the Ideas view (the inbox)', path: '/admin/clients/L11/planner?ideas=1', resource: 'leads' },
  { id: 'planner-ideas-decline', screen: 'Planner editor', noFit: true, label: 'declining an idea', path: '/admin/clients/L11/planner?ideas=1', resource: 'leads', act: (p) => click(p.locator('.pl-idea-actions .v-btn--ghost, .pl-idea-actions button').filter({ hasText: /^Decline$/ })) },
  { id: 'planner-sheet-story', screen: 'Planner editor', label: 'post editor, a story', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO15', 'Story') },
  { id: 'planner-sheet-blocked', screen: 'Planner editor', label: 'post editor, approval blocked', path: '/admin/clients/L11/planner', region: plannerEditorRegion, resource: 'leads', detail: true, act: openPlannerPost('PO12', 'Waiting on the photo') },

  // Site Prompt 3: the public /projects page (Clients until the Projects prompt), driven by /api/showcase. session:
  // false since these are marketing pages, not admin (no auth mock needed).
  { id: 'mkt-projects', screen: 'Projects (marketing)', label: 'the page', path: '/projects', session: false, static: true, marketing: true },
  { id: 'mkt-projects-full', screen: 'Projects (marketing)', label: 'detail, full showcase', path: '/projects/full-showcase-co', session: false, static: true, marketing: true },
  { id: 'mkt-projects-brand', screen: 'Projects (marketing)', label: 'detail, brand only', path: '/projects/brand-only-co', session: false, static: true, marketing: true },
  // The highlights prompt: the client detail of the fixture that carries six
  // story highlights, linked and unlinked, above its post grid.
  { id: 'mkt-projects-highlights', screen: 'Projects (marketing)', label: 'detail, Instagram highlights', path: '/projects/portrait-co', session: false, static: true, marketing: true },
  { id: 'mkt-projects-empty', screen: 'Projects (marketing)', label: 'empty state', path: '/projects', session: false, static: true, marketing: true, emptyResource: 'showcase' },
  { id: 'mkt-projects-error', screen: 'Projects (marketing)', label: 'error state (unknown slug)', path: '/projects/does-not-exist', session: false, static: true, marketing: true },

  // Site Prompt 4: the landing page, one fetchShowcase() call feeding every
  // client-fed section; the empty state hides those, hero and how-it-works stay.
  { id: 'mkt-home', screen: 'Home (marketing)', label: 'full', path: '/', session: false, static: true, marketing: true },
  { id: 'mkt-home-empty', screen: 'Home (marketing)', label: 'empty landing', path: '/', session: false, static: true, marketing: true, emptyResource: 'showcase' },

  // Site Prompt 5: the rebuilt Services page, static (no CRM data).
  { id: 'mkt-services', screen: 'Services (marketing)', label: 'full', path: '/services', session: false, static: true, marketing: true },
  // Site Prompt 5, Part 2: Contact and Start restyled to match; the
  // shop and checkout flow itself is still covered by layout-audit's own
  // AUDIT_ONLY=settings "shop checkout end to end" walk, not here.
  { id: 'mkt-contact', screen: 'Contact (marketing)', label: 'full', path: '/contact', session: false, static: true, marketing: true },
  { id: 'mkt-start', screen: 'Start (marketing)', label: 'intro', path: '/start', session: false, static: true, marketing: true },
  /* The review prompt: /review, and /review/<slug> for a link sent to one
     client (the slug pre-fills the business and unlocks the Google prompt
     after a four or five star review). Nothing on the site links here; it
     is noindex and out of the sitemap, but it is still a public page and
     gets audited like one. */
  /* Review links: /r/<token>, the client's own review page for Visualize. Static (no admin session, no resource), marketing so the a11y audit walks it. */
  { id: 'mkt-rlink', screen: 'Review link (marketing)', label: 'the form, greeted by name with their mark', path: '/r/rvwTESTtoken0123456789abcd', session: false, static: true, marketing: true },
  { id: 'mkt-rlink-errors', screen: 'Review link (marketing)', label: 'sent empty: every field says what it needs', path: '/r/rvwTESTtoken0123456789abcd', session: false, static: true, marketing: true, act: (p) => click(p.getByRole('button', { name: /^Send it/ })) },
  { id: 'mkt-rlink-thanks', screen: 'Review link (marketing)', label: 'the thank you, with Leave it on Google too', path: '/r/rvwTESTtoken0123456789abcd', session: false, static: true, marketing: true, act: async (p) => { await click(p.getByRole('radio', { name: '5 stars' })); await p.locator('#rl-text').fill('Rob made the whole thing easy and the site looks sharp.'); await p.locator('#rl-name').fill('Damian'); await p.locator('.rl-check').check(); await click(p.getByRole('button', { name: /^Send it/ })); await p.waitForSelector('.rl-done[data-state="done"]', { timeout: 4000 }).catch(() => {}); } },
  { id: 'mkt-rlink-expired', screen: 'Review link (marketing)', label: 'a dead token: the expired state', path: '/r/deadTOKENxxxxxxxxxxxxxxxx', session: false, static: true, marketing: true },
  /* Client portal: the panel's home in the client app (/app here, signed in as the fixture's portal client), a client's home screen of cards. The PIN states are gone: a signed in session is unlocked. */
  /* The client app (client app job): app.visualizeclients.com, served under /app on the audit host. `app: true` marks the
     third host's screens; each one is also marketing (the public token set's rules: no admin session, a11y runs it). */
  { id: 'mkt-app-signin', screen: 'Client app (marketing)', label: 'sign in, phone or email and the code', path: '/app', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '' },
  { id: 'mkt-app-signin-kept', screen: 'Client app (marketing)', label: 'sign in, the phone or email kept on this device: only the four digits', path: '/app', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '', act: async (p) => { await p.evaluate(() => localStorage.setItem('vz_app_id', 'damian@leadbusiness12.example')); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('.ca-door', { timeout: 6000 }).catch(() => {}); } },
  { id: 'mkt-app-signin-wrong', screen: 'Client app (marketing)', label: 'sign in, a wrong code: the field says it did not match', path: '/app', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '', act: async (p) => { await p.getByLabel('Phone or email').fill('damian@leadbusiness12.example').catch(() => {}); await p.getByLabel('Your code').fill('0000').catch(() => {}); await click(p.getByRole('button', { name: 'Sign in' })); await p.waitForSelector('.v-field-msg--error', { timeout: 3000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'mkt-app-link-signin', screen: 'Client app (marketing)', label: 'a setup link with a code set: only the four digits', path: '/app/c/prtlTESTtoken0123456789abcd', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '' },
  { id: 'mkt-app-link-locked', screen: 'Client app (marketing)', label: 'a setup link while the code is locked: the minutes left', path: '/app/c/appLOCKtoken0123456789abcde', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '' },
  { id: 'mkt-app-set', screen: 'Client app (marketing)', label: 'Set your code, the first four', path: '/app/c/appSETtoken0123456789abcdef', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '' },
  { id: 'mkt-app-set-weak', screen: 'Client app (marketing)', label: 'Set your code, a weak one refused', path: '/app/c/appSETtoken0123456789abcdef', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '', act: async (p) => { await p.getByLabel('Four digits').fill('1234').catch(() => {}); await click(p.getByRole('button', { name: 'Next' })); await p.waitForSelector('.v-field-msg--error', { timeout: 3000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'mkt-app-set-again', screen: 'Client app (marketing)', label: 'Set your code, the same four again', path: '/app/c/appSETtoken0123456789abcdef', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '', act: async (p) => { await p.getByLabel('Four digits').fill('4831').catch(() => {}); await click(p.getByRole('button', { name: 'Next' })); await p.waitForTimeout(300); await p.mouse.move(0, 0); } },
  { id: 'mkt-app-home-card', screen: 'Client app (marketing)', label: 'the Add to Home Screen card, once, after the code is set', path: '/app/c/appSETtoken0123456789abcdef', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '', act: async (p) => { await p.getByLabel('Four digits').fill('4831').catch(() => {}); await click(p.getByRole('button', { name: 'Next' })); await p.getByLabel('The same four again').fill('4831').catch(() => {}); await click(p.getByRole('button', { name: 'Save my code' })); await p.waitForSelector('text=Keep me on your Home Screen', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'mkt-app-expired', screen: 'Client app (marketing)', label: 'a dead link: the expired state', path: '/app/c/deadTOKENxxxxxxxxxxxxxxxx', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: '' },
  { id: 'mkt-app-settings', screen: 'Client app (marketing)', label: 'Settings: pings, the code and Sign out', path: '/app/settings', session: false, static: true, marketing: true, app: true, feel: true, region: '.ca-door, .ca-page', client: 'prtlTESTtoken0123456789abcd' },
  /* Rob's read only previews (client app job): the admin host's /preview/portal/:id and /preview/planner/:id, the same screens with no write control. */
  { id: 'mkt-app-preview-portal', screen: 'Client app (marketing)', label: "Rob's read only preview of the portal", path: '/admin/preview/portal/L12', session: false, static: true, marketing: true, app: true },
  { id: 'mkt-app-preview-portal-project', screen: 'Client app (marketing)', label: "Rob's read only preview of the portal's Project", path: '/admin/preview/portal/L12/project', session: false, static: true, marketing: true, app: true },
  { id: 'mkt-app-preview-planner', screen: 'Client app (marketing)', label: "Rob's read only preview of the planner", path: '/admin/preview/planner/L11', session: false, static: true, marketing: true, app: true },
  { id: 'mkt-app-preview-planner-carousel', screen: 'Client app (marketing)', label: "Rob's read only preview of a carousel post (carousel job)", path: '/admin/preview/planner/L11?post=PO31', session: false, static: true, marketing: true, app: true },
  /* The portal app (portal revamp, src/clientapp/portal/): four tabs, You, and the four sheets, each a state of its own. */
  { id: 'mkt-portal', screen: 'Client portal (marketing)', label: 'Home: the hello, Next up, the project, the call, quick actions, the planner, From Rob', path: '/app', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-project', screen: 'Client portal (marketing)', label: 'Project: Needs your OK, Where we are, Revisions, the site, concepts', path: '/app/project', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-money', screen: 'Client portal (marketing)', label: 'Money: the summary, invoices, the plan, after launch', path: '/app/money', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-files', screen: 'Client portal (marketing)', label: 'Files: locked until paid, the folders, the brand kit, documents', path: '/app/files', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-you', screen: 'Client portal (marketing)', label: 'You: the review, alerts, the reorder, the referral, Settings, Sign out', path: '/app/you', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-paid', screen: 'Client portal (marketing)', label: 'paid in full: Files unlocked, the paid thanks', path: '/app/files?paid=1', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-empty', screen: 'Client portal (marketing)', label: 'nothing needs them: Home with only what is always offered', path: '/app?empty=1', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-empty-project', screen: 'Client portal (marketing)', label: 'nothing on Project yet: the one line empty state', path: '/app/project?empty=1', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd' },
  { id: 'mkt-portal-sheet-message', screen: 'Client portal (marketing)', label: 'the Message Rob sheet', path: '/app', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd', act: async (p) => { await click(p.getByRole('button', { name: 'Message Rob' })); await p.waitForTimeout(500); } },
  { id: 'mkt-portal-sheet-change', screen: 'Client portal (marketing)', label: 'the Ask for a change sheet', path: '/app', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd', act: async (p) => { await click(p.getByRole('button', { name: 'Ask for a change' })); await p.waitForTimeout(500); } },
  { id: 'mkt-portal-sheet-book', screen: 'Client portal (marketing)', label: 'the Book a call sheet: the open times', path: '/app', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd', act: async (p) => { await click(p.getByRole('button', { name: 'Book a call' })); await p.waitForSelector('.pa-slot', { timeout: 3000 }).catch(() => {}); } },
  { id: 'mkt-portal-sheet-pay', screen: 'Client portal (marketing)', label: 'the Pay sheet: card, Zelle, Cash App, Venmo', path: '/app', session: false, static: true, marketing: true, app: true, client: 'prtlTESTtoken0123456789abcd', act: async (p) => { await click(p.locator('.pa-next-btn', { hasText: 'Pay' })); await p.waitForTimeout(500); } },
  { id: 'mkt-review', screen: 'Review (marketing)', label: 'form, no slug', path: '/review', session: false, static: true, marketing: true },
  { id: 'mkt-review-slug', screen: 'Review (marketing)', label: 'form, client slug', path: '/review/full-showcase-co', session: false, static: true, marketing: true },
  { id: 'mkt-review-unknown', screen: 'Review (marketing)', label: 'unknown slug falls back to the generic form', path: '/review/does-not-exist', session: false, static: true, marketing: true },
  /* The opt out page (the email system): /u/:token opts the record out on open with one tap undo; an unknown token is the expired state. */
  { id: 'mkt-unsubscribe', screen: 'Unsubscribe (marketing)', label: 'opted out, with Undo', path: '/u/unsubTESTtoken0123456789', session: false, static: true, marketing: true },
  { id: 'mkt-unsubscribe-dead', screen: 'Unsubscribe (marketing)', label: 'an unknown token: the link expired', path: '/u/notarealtokenatall00000', session: false, static: true, marketing: true },

  /* The client facing Content Planner (Planner v2). The tokens in these paths are the audit fixture's, answered by the mocked
     /api/planner: plnrTEST is L11's month as it is, plnrCLEAR the same month with nothing waiting. The screen lives in the URL
     (?tab=, ?review=1, ?post=<id>), so each state is its own path. */
  ...(() => {
    /* The client app: the planner is /planner for the signed in client (the vz_client cookie names the fixture's link). */
    const T = '/app/planner';
    const CLEAR = '/app/planner';
    const base = { screen: 'Planner (marketing)', session: false, static: true, marketing: true, app: true, client: 'plnrTESTtoken0123456789abcdEF' };
    const clear = { client: 'plnrCLEARtoken0123456789abcd' };
    const view = (name) => async (p) => { await click(p.locator('.pl-cal-more'), 2000); await p.waitForTimeout(300); await click(p.getByRole('radio', { name: new RegExp(`^${name}`) }), 2000); await p.waitForTimeout(300); };
    return [
      { ...base, id: 'mkt-planner-home', label: 'Home, posts waiting on them', path: T },
      { ...base, ...clear, id: 'mkt-planner-home-clear', label: 'Home, all set for this week', path: CLEAR },
      { ...base, id: 'mkt-planner-review', label: 'Review mode, the first post', path: `${T}?review=1` },
      { ...base, id: 'mkt-planner-review-change', label: 'Review mode, the change sheet', path: `${T}?review=1`, detail: true, region: '[role="dialog"]', act: async (p) => { await click(p.locator('.pl-ask')); await p.waitForSelector('[role="dialog"]', { timeout: 3000 }).catch(() => {}); } },
      { ...base, ...clear, id: 'mkt-planner-review-done', label: 'Review mode, done', path: `${CLEAR}?review=1` },
      /* After Approve (planner Less Clutter): how it goes out, the caption and tags to copy, Save, Next post. */
      { ...base, id: 'mkt-planner-review-approved', label: 'Review, the Approved screen', path: `${T}?review=1`, act: async (p) => { await click(p.locator('.pl-approve')); await p.waitForSelector('.pl-approved', { timeout: 4000 }).catch(() => {}); } },
      /* The Calendar tab: the list first; Month and Feed from its more menu. */
      { ...base, id: 'mkt-planner-plan-list', label: 'Calendar, the list', path: `${T}?tab=calendar` },
      { ...base, id: 'mkt-planner-plan-cal', label: 'Calendar, the month', path: `${T}?tab=calendar`, act: view('Month') },
      { ...base, id: 'mkt-planner-plan-feed', label: 'Calendar, the feed', path: `${T}?tab=calendar`, act: view('Feed') },
      { ...base, id: 'mkt-planner-post', label: 'a post page, waiting on them', path: `${T}?post=PO1` },
      { ...base, id: 'mkt-planner-post-previous', label: 'a post page with a first draft and a new version', path: `${T}?post=PO6` },
      { ...base, id: 'mkt-planner-post-postit', label: 'a post page, Post it in 4 taps', path: `${T}?post=PO25` },
      { ...base, id: 'mkt-planner-post-ad', label: 'an ad page, live', path: `${T}?post=PO20` },
      { ...base, id: 'mkt-planner-ads', label: 'Calendar, ads (the old Ads link)', path: `${T}?tab=ads` },
      { ...base, id: 'mkt-planner-ideas', label: 'Your ideas, the tracker (the old Ideas link)', path: `${T}?tab=ideas` },
      { ...base, id: 'mkt-planner-suggest', label: 'Suggest an idea, the sheet from the round +', path: T, detail: true, region: '[role="dialog"]', act: async (p) => { await click(p.locator('.pl-fab')); await p.waitForSelector('[role="dialog"]', { timeout: 3000 }).catch(() => {}); } },
      { ...base, id: 'mkt-planner-alerts', label: 'the Settings sheet from the gear (Tell me when)', path: T, detail: true, region: '[role="dialog"]', act: async (p) => { await click(p.locator('.pl-gear')); await p.waitForSelector('[role="dialog"]', { timeout: 3000 }).catch(() => {}); } },
      { ...base, client: 'prtlTESTtoken0123456789abcd', id: 'mkt-planner-dead', label: 'a signed in client whose planner is not active', path: '/app/planner' },
      /* Carousel job: a carousel's post page waiting on them, moved to slide 3 by the arrow keys, ready to post (Save 5 to photos),
         one slide that did not save (its fetch refused), Review opening on a carousel (plnrCARO: only the carousel waits) with
         its change sheet, and Rob's read only preview of the same post. The feed, calendar and list entries above carry the stack
         icon and the List's "Carousel, 4 slides" line. */
      { ...base, id: 'mkt-planner-post-carousel', label: 'a carousel post page, waiting on them', path: `${T}?post=PO31` },
      { ...base, id: 'mkt-planner-post-carousel-3', label: 'a carousel post page on slide 3, by the arrow keys', path: `${T}?post=PO31`, act: async (p) => { await p.locator('.pl-car-track').first().focus().catch(() => {}); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); } },
      { ...base, id: 'mkt-planner-post-carousel-save', label: 'a carousel ready to post, Save 5 to photos', path: `${T}?post=PO32` },
      { ...base, id: 'mkt-planner-post-carousel-failed', label: 'a carousel save where slide 2 did not save, Try slide 2 again', path: `${T}?post=PO32`, act: async (p) => { await p.route('**/showcase/fixtures/portrait.svg?d=2', (r) => (r.request().resourceType() === 'fetch' ? r.abort() : r.continue())); await click(p.locator('.pl-step-btn').first()); await p.waitForSelector('.pl-save-line:not(:empty)', { timeout: 6000 }).catch(() => {}); await p.mouse.move(0, 0); } },
      { ...base, client: 'plnrCAROtoken0123456789abcdef', id: 'mkt-planner-review-carousel', label: 'Review mode on a carousel', path: `${T}?review=1` },
      { ...base, client: 'plnrCAROtoken0123456789abcdef', id: 'mkt-planner-review-carousel-change', label: 'Review mode on a carousel, the change sheet', path: `${T}?review=1`, detail: true, region: '[role="dialog"]', act: async (p) => { await click(p.locator('.pl-ask')); await p.waitForSelector('[role="dialog"]', { timeout: 3000 }).catch(() => {}); } },
    ];
  })(),
  // Concepts (Concepts rebuild, Part 7): the client presentation and its states.
  { id: 'mkt-concepts', screen: 'Concepts (marketing)', label: 'the presentation, three directions', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, noFit: true },
  { id: 'mkt-concepts-present', screen: 'Concepts (marketing)', label: 'present mode, no controls', path: '/concepts/cncpTESTtoken0123456789abcdEF?present=1', session: false, static: true, marketing: true, noFit: true },
  { id: 'mkt-concepts-approved', screen: 'Concepts (marketing)', label: 'a decided set, the banner and the dimmed others', path: '/concepts/cncpAPPROVEDtoken0123456789a', session: false, static: true, marketing: true, noFit: true },
  { id: 'mkt-concepts-dead', screen: 'Concepts (marketing)', label: 'a link that is not active', path: '/concepts/notarealtokenatall000000000', session: false, static: true, marketing: true },
  { id: 'mkt-concepts-viewer', screen: 'Concepts (marketing)', label: 'the full screen viewer', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, detail: true, region: '.cp-viewer', act: (p) => click(p.locator('.cp-card-pic').first()) },
  // Full screen (Concepts full screen job): the cue on the first direction's picture, then the stage on a computer, on a phone, the Needs changes editor inside it, and present mode (navigation only).
  { id: 'mkt-concepts-cue', screen: 'Concepts (marketing)', label: 'the Enter full screen cue on the first direction', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, noFit: true, act: async (p) => { await p.locator('.cp-main').first().scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(300); } },
  { id: 'mkt-concepts-stage', screen: 'Concepts (marketing)', label: 'the full screen stage on a computer, opened from the first cue', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, detail: true, minWidth: 900, region: '.cp-stage', act: async (p) => { await click(p.locator('.cp-main').first()); await p.waitForSelector('.cp-stage', { timeout: 4000 }).catch(() => {}); } },
  { id: 'mkt-concepts-stage-phone', screen: 'Concepts (marketing)', label: 'the full screen stage on a phone, the dock under the picture', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, detail: true, maxWidth: 767, region: '.cp-stage', act: async (p) => { await click(p.locator('.cp-main').first()); await p.waitForSelector('.cp-stage', { timeout: 4000 }).catch(() => {}); } },
  { id: 'mkt-concepts-stage-note', screen: 'Concepts (marketing)', label: 'Review each, the full screen stage with the Needs changes note open', path: '/concepts/cncpREVIEWtoken0123456789abc', session: false, static: true, marketing: true, detail: true, region: '.cp-stage', act: async (p) => { await click(p.locator('.cp-main').first()); await p.waitForSelector('.cp-stage', { timeout: 4000 }).catch(() => {}); await click(p.locator('.cp-st-changes')); await p.waitForSelector('.cp-st-note', { timeout: 3000 }).catch(() => {}); } },
  { id: 'mkt-concepts-stage-present', screen: 'Concepts (marketing)', label: 'present mode, the full screen stage with navigation only', path: '/concepts/cncpTESTtoken0123456789abcdEF?present=1', session: false, static: true, marketing: true, detail: true, region: '.cp-stage', act: async (p) => { await click(p.locator('.cp-main').first()); await p.waitForSelector('.cp-stage', { timeout: 4000 }).catch(() => {}); } },
  { id: 'mkt-concepts-approve', screen: 'Concepts (marketing)', label: 'the approve confirm panel', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, detail: true, region: '.cp-panel', act: (p) => click(p.locator('.cp-card .cp-btn').first()) },
  { id: 'mkt-concepts-changes', screen: 'Concepts (marketing)', label: 'the change request form', path: '/concepts/cncpTESTtoken0123456789abcdEF', session: false, static: true, marketing: true, detail: true, region: '.cp-panel', act: (p) => click(p.locator('.cp-beat .cp-btn--ghost').first()) },
  // Review each (Concepts review job): nothing answered, partly answered, all answered, the summary sheet, the submitted state. Pick one is mkt-concepts above.
  { id: 'mkt-concepts-review-open', screen: 'Concepts (marketing)', label: 'Review each, nothing answered', path: '/concepts/cncpREVIEWtoken0123456789abc', session: false, static: true, marketing: true },
  { id: 'mkt-concepts-review-partly', screen: 'Concepts (marketing)', label: 'Review each, partly answered', path: '/concepts/cncpPARTLYtoken0123456789abcd', session: false, static: true, marketing: true },
  { id: 'mkt-concepts-review-all', screen: 'Concepts (marketing)', label: 'Review each, all answered, ready to send', path: '/concepts/cncpALLINtoken01234567890abcde', session: false, static: true, marketing: true },
  { id: 'mkt-concepts-review-note', screen: 'Concepts (marketing)', label: 'Review each, the Needs changes note open', path: '/concepts/cncpREVIEWtoken0123456789abc', session: false, static: true, marketing: true, act: async (p) => { await click(p.locator('.cp-sec').nth(1).getByRole('button', { name: 'Needs changes' })); await p.waitForTimeout(300); } },
  { id: 'mkt-concepts-review-summary', screen: 'Concepts (marketing)', label: 'Review each, the summary sheet', path: '/concepts/cncpALLINtoken01234567890abcde', session: false, static: true, marketing: true, detail: true, region: '[role="dialog"]', act: (p) => click(p.getByRole('button', { name: 'Send my answers' }).first()) },
  { id: 'mkt-concepts-review-submitted', screen: 'Concepts (marketing)', label: 'Review each, sent, read only', path: '/concepts/cncpSUBMITTEDtoken0123456789ab', session: false, static: true, marketing: true },
  // The maintenance screen (VITE_MAINTENANCE_MODE): a full app override at
  // the React root, not a route, so unlike every other marketing: true
  // entry above it only renders against a build made with that env var
  // set, not the shared dist/ this repo's audits normally share; see
  // reports/MAINTENANCE-PAGE-REPORT.md for how it was verified.
  { id: 'mkt-maintenance', screen: 'Maintenance (marketing)', label: 'full', path: '/', session: false, static: true, marketing: true },

  // orders-list is noFit: the shop-order import banner appears only when submissions are unimported, which the skeleton cannot know.
  { id: 'orders-list', screen: 'Print Orders', label: 'list', noFit: true, path: '/admin/orders', resource: 'orders' },
  { id: 'orders-detail', screen: 'Print Orders', label: 'order detail (panel or sheet)', path: '/admin/orders', open: 'O1', region: (w) => (w >= 1024 ? '.po-panel' : '.v-sheet'), resource: 'orders', detail: true, act: (p, w) => openRow(p, w, 'Person 0', /^Open order for Person 0/) },

  { id: 'concepts-list', screen: 'Concepts', label: 'list, every status', path: '/admin/concepts', resource: 'sets' },
  { id: 'leads-declined', screen: 'Leads', label: 'the Declined pool', path: '/admin/leads', resource: 'leads', act: (p) => click(p.getByRole('radio', { name: 'Declined' })) },
  { id: 'leads-nurture', screen: 'Leads', label: 'the Nurture pool', path: '/admin/leads', resource: 'leads', act: (p) => click(p.getByRole('radio', { name: 'Nurture' })) },
  { id: 'leads-decline-sheet', screen: 'Leads', label: 'the Decline sheet', path: '/admin/leads', open: 'L3', region: '.v-sheet', resource: 'leads', detail: true, prep: (p) => setLS(p, 'vz_leads_view', 'list'), act: async (p) => { await p.waitForSelector('.rc-head', { timeout: 8000 }).catch(() => {}); await click(p.getByRole('button', { name: 'More actions' })); await click(p.getByRole('menuitem', { name: 'Decline' })); await p.waitForSelector('.v-sheet', { timeout: 4000 }).catch(() => {}); } },
  { id: 'concepts-list-filter', screen: 'Concepts', label: 'list filtered to a status with nothing in it', path: '/admin/concepts', resource: 'sets', act: (p) => click(p.getByRole('button', { name: /^Sent/ })) },
  { id: 'concepts-editor', screen: 'Concepts editor', label: 'a viewed set, three directions, one change note', path: '/admin/leads/L8/concepts', resource: 'sets', noFit: true },
  { id: 'concepts-editor-draft', screen: 'Concepts editor', label: 'a draft with a linked project', path: '/admin/leads/L11/concepts', resource: 'sets', noFit: true },
  { id: 'concepts-editor-changes', screen: 'Concepts editor', label: 'changes requested, a note without a direction', path: '/admin/leads/L0/concepts', resource: 'sets', noFit: true },
  { id: 'concepts-editor-approved', screen: 'Concepts editor', label: 'approved round two, archived round one', path: '/admin/leads/L3/concepts', resource: 'sets', noFit: true },
  // Review each: the editor with nothing answered (Setup), the sent set's answers and Log as a round, and that round's modal. noFit like the other editor states: the loaded editor is far taller than its three card skeleton.
  { id: 'concepts-editor-review-setup', screen: 'Concepts editor', label: 'Review each, the approval mode and which items need a decision', path: '/admin/leads/L12/concepts', resource: 'sets', noFit: true, act: async (p, w) => { if (w < 768) { await click(p.locator('.sh-content').getByRole('button', { name: /^Setup/ }), 3000); await p.waitForTimeout(500); } } },
  { id: 'concepts-editor-review-sent', screen: 'Concepts editor', label: 'Review each, sent: the answers and Log as a round', path: '/admin/leads/L10/concepts', resource: 'sets', noFit: true, act: async (p, w) => { if (w < 768) { await click(p.locator('.sh-content').getByRole('button', { name: /^Feedback/ }), 3000); await p.waitForTimeout(500); } } },
  { id: 'concepts-editor-review-round', screen: 'Concepts editor', label: 'Review each, Log as a round with the change notes filled in', path: '/admin/leads/L10/concepts', resource: 'sets', region: '[role="dialog"]', detail: true, act: async (p, w) => { if (w < 768) { await click(p.locator('.sh-content').getByRole('button', { name: /^Feedback/ }), 3000); await p.waitForTimeout(500); } await click(p.locator('.ce-log-round')); await p.waitForTimeout(400); } },
  { id: 'concepts-editor-none', screen: 'Concepts editor', noFit: true, label: 'a lead with no set yet', path: '/admin/leads/L5/concepts', resource: 'sets' },
  { id: 'concepts-editor-dirty', screen: 'Concepts editor', label: 'unsaved change, the autosave chip', path: '/admin/leads/L8/concepts', resource: 'sets', noFit: true, act: async (p, w) => { /* a phone edits the title in the Setup step, then Done returns to the overview where the save bar is */ if (w < 768) { await click(p.locator('.sh-content').getByRole('button', { name: /^Setup/ }), 3000); await p.waitForTimeout(500); } const t = p.getByLabel('Title'); await t.fill('Edited title'); await t.blur(); if (w < 768) { await click(p.getByRole('button', { name: 'Done' }), 3000); await p.waitForTimeout(500); } } },
  { id: 'concepts-editor-menu', screen: 'Concepts editor', label: 'direction actions menu', path: '/admin/leads/L8/concepts', resource: 'sets', noFit: true, act: async (p, w) => { if (w < 768) { await click(p.locator('.sh-content').getByRole('button', { name: /^Direction A/ }), 3000); await p.waitForTimeout(500); } await click(p.getByRole('button', { name: 'Direction A actions' })); } },

  { id: 'reviews-list', screen: 'Reviews', label: 'list', path: '/admin/reviews', resource: 'leads' },
  { id: 'reviews-sheet', screen: 'Reviews', label: 'review sheet', path: '/admin/reviews', open: 'L12', region: '.v-sheet', resource: 'leads', detail: true, act: (p) => click(p.getByRole('button', { name: /^Open reviews for Lead Business 12/ })) },
  { id: 'reviews-generate', screen: 'Reviews', label: 'review sheet, no Visualize link yet (Generate)', path: '/admin/reviews', open: 'L11', region: '.v-sheet', resource: 'leads', detail: true, act: (p) => click(p.getByRole('button', { name: /^Open reviews for Lead Business 11/ })) },

  { id: 'submissions-list', screen: 'Submissions', label: 'list', path: '/admin/submissions', resource: 'submissions' },
  { id: 'submissions-detail', screen: 'Submissions', label: 'submission detail (panel or sheet)', path: '/admin/submissions', open: 'id5', region: (w) => (w >= 1024 ? '.po-panel' : '.v-sheet'), resource: 'submissions', detail: true, act: (p, w) => openRow(p, w, 'Business 5', /^Open submission from Business 5/) },

  ...['Profile', 'Notifications', 'Integrations', 'Emails', 'Team', 'Doc templates', 'Quotes', 'Data', 'Danger zone'].map(t => ({
    id: `settings-${t.toLowerCase().replace(/ /g, '-')}`, screen: 'Settings', label: `${t} tab`, path: '/admin/settings', resource: 'settings', noEmpty: true,
    act: t === 'Profile' ? undefined : (p) => tab(p, t),
  })),

  /* Client docs (docs job). The Docs card is part of clients-detail (filled); its empty state shares that skeleton, so it is static (the fit is measured on the filled one).
     The editor's states: a doc with nothing in it, one with every block type, the formatting bar over a fake keyboard (visualViewport shrunk, a phone only), a save that
     fails (the PATCH refused: the text stays, the header says Not saved, retrying), and the two sheets. the empty state of a doc is the doc not being there (the mock answers 404 when the resource is emptied). */
  { id: 'clients-docs-empty', screen: 'Clients', label: 'client detail, the Docs card empty', path: '/admin/clients', open: 'L13', region: '.aa-main.cl-main', resource: 'leads', detail: true, static: true, act: (p, w) => openRow(p, w, 'Lead Business 13', 'Open Lead Business 13') },
  { id: 'docs-newdoc', screen: 'Docs', label: 'the New doc template sheet', path: '/admin/clients', open: 'L11', region: '.v-sheet', resource: 'leads', detail: true, act: async (p, w) => { await openRow(p, w, 'Lead Business 11', 'Open Lead Business 11'); await p.waitForSelector('.rc-docs-new', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rc-docs-new')); await p.waitForSelector('.nd-opt', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'docs-client', screen: 'Docs', label: "one client's docs, grouped by type", path: '/admin/clients/L11/docs', resource: 'docs' },
  { id: 'docs-all', screen: 'Docs', label: 'every client, with the filters', path: '/admin/docs', resource: 'docs' },
  { id: 'doc-empty', screen: 'Doc editor', label: 'a doc with nothing in it', path: '/admin/docs/DOCE', resource: 'docs' },
  { id: 'doc-blocks', screen: 'Doc editor', label: 'every block type', path: '/admin/docs/DOC1', resource: 'docs' },
  { id: 'doc-keyboard', screen: 'Doc editor', label: 'the formatting bar over the keyboard', path: '/admin/docs/DOC1', maxWidth: 767, resource: 'docs', static: true, act: async (p) => { await toEdit(p); await click(p.locator('.dc-row[data-block-id="b9"] .dc-rt')); await p.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => 470 }); vv.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400); } },
  { id: 'doc-save-failed', screen: 'Doc editor', label: 'a save that fails: Not saved, retrying', path: '/admin/docs/DOC1', resource: 'docs', static: true, act: async (p) => { await toEdit(p); await p.route('**/api/admin/docs**', r => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"audit: refused"}' }) : r.fallback())); await click(p.locator('.dc-row[data-block-id="b9"] .dc-rt')); await p.keyboard.press('End'); await p.keyboard.type(' x'); await p.waitForSelector('[data-save="failed"]', { timeout: 5000 }).catch(() => {}); } },
  { id: 'doc-insert', screen: 'Doc editor', label: 'the Add a block sheet', path: '/admin/docs/DOC1', region: '.v-sheet', resource: 'docs', detail: true, act: async (p, w) => { await toEdit(p); if (w < 768) await click(p.locator('.dc-row[data-block-id="b9"] .dc-rt')); await click(p.locator('.dc-fb[data-fmt="insert"]')); await p.waitForSelector('.dc-opt', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'doc-blocksheet', screen: 'Doc editor', label: 'the block menu', path: '/admin/docs/DOC1', region: '.v-sheet', resource: 'docs', detail: true, act: async (p) => { await toEdit(p); await click(p.locator('.dc-row[data-block-id="b4"] .dc-grip')); await p.waitForSelector('.dc-turn', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'doc-refsheet', screen: 'Doc editor', label: 'the Reference sheet', path: '/admin/docs/DOC1', region: '.v-sheet', resource: 'docs', detail: true, act: async (p, w) => { await toEdit(p); if (w < 768) await click(p.locator('.dc-row[data-block-id="b9"] .dc-rt')); await click(p.locator('.dc-fb[data-fmt="insert"]')); await click(p.locator('.dc-opt[data-opt="ref"]')); await p.waitForSelector('.dc-refopt', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  /* Drafts (email safety, prompt 1 of 3): every draft and queued email, the chips, and the send sheet, the one door out (To, Subject, the body, Later, Open in Mail, Send now), on its Later times too. */
  { id: 'drafts', screen: 'Drafts', label: 'every draft and queued email, newest due first', path: '/admin/drafts', resource: 'email', act: (p) => p.waitForSelector('.dr-row, .v-empty', { timeout: 8000 }).catch(() => {}) },
  /* Invoices (prompt 3 of 3): every invoice across projects, deals, plans and retainers, the chips, a past due list. */
  { id: 'invoices', screen: 'Invoices', label: 'every invoice by section', path: '/admin/invoices', resource: 'leads', act: (p) => p.waitForSelector('.iv-row, .v-empty', { timeout: 8000 }).catch(() => {}) },
  { id: 'invoices-pastdue', screen: 'Invoices', label: 'the Past due view', path: '/admin/invoices?chip=past-due', resource: 'leads', static: true, act: (p) => p.waitForSelector('.iv-row, .v-empty', { timeout: 8000 }).catch(() => {}) },
  /* Quotes (the Quotes page): the list and a chip; a quote in the editor (on a phone an overview of four rows, each step its own screen; on a
     computer the steps side by side with Check and Send pinned); the custom item sheet. Settings, Quotes rides with the Settings tabs above. */
  { id: 'quotes-list', screen: 'Quotes', label: 'every quote, the search and the segment', path: '/admin/quotes', resource: 'quotes', act: (p) => p.waitForSelector('.qs-row, .v-empty, .v-error', { timeout: 8000 }).catch(() => {}) },
  { id: 'quotes-draft', screen: 'Quotes', label: 'the Sent segment', path: '/admin/quotes', resource: 'quotes', static: true, act: async (p) => { await p.waitForSelector('.qs-page [data-seg="sent"]', { timeout: 8000 }).catch(() => {}); await click(p.locator('.qs-page [data-seg="sent"]')); await p.waitForTimeout(300); } },
  { id: 'quote-editor', screen: 'Quote editor', label: 'a quote: four rows on a phone, the steps side by side on a computer', path: '/admin/quotes/QT1', resource: 'quotes', detail: true, act: (p) => p.waitForSelector('.qb-over, .qb-cols, .v-empty, .v-error', { timeout: 8000 }).catch(() => {}) },
  ...[['who', 'Who'], ['need', 'What they need: the picker and the lines'], ['check', 'Check: the totals and what only Rob sees'], ['send', 'Send: the draft, the invoice, the statuses']].map(([st, label]) => ({
    id: `quote-step-${st}`, screen: 'Quote editor', label, path: '/admin/quotes/QT1', resource: 'quotes', detail: true, static: true,
    act: async (p, w) => { await p.waitForSelector('.qb-over, .qb-cols', { timeout: 8000 }).catch(() => {}); if (w < 768) { await click(p.locator(`.qb-step-row[data-step="${st}"]`)); await p.waitForSelector(`.qb-step[data-step="${st}"]`, { timeout: 5000 }).catch(() => {}); } await p.waitForTimeout(300); },
  })),
  { id: 'quote-custom', screen: 'Quote editor', label: 'the Add a custom item sheet, the fields only Rob sees open', path: '/admin/quotes/QT1', region: '.v-sheet', resource: 'quotes', detail: true, static: true, act: async (p, w) => { await p.waitForSelector('.qb-over, .qb-cols', { timeout: 8000 }).catch(() => {}); if (w < 768) await click(p.locator('.qb-step-row[data-step="need"]')); await click(p.locator('.qb-add-custom')); await p.waitForSelector('.qb-custom-name', { timeout: 5000 }).catch(() => {}); await click(p.locator('.qb-custom-more')); await p.waitForTimeout(400); } },
  { id: 'drafts-sent', screen: 'Drafts', label: 'Sent, behind Filter', path: '/admin/drafts', resource: 'email', static: true, act: async (p) => { await p.waitForSelector('.dr-page .v-lbar-filter', { timeout: 8000 }); await p.locator('.dr-page .v-lbar-filter').click(); await p.waitForTimeout(400); await p.locator('[data-opt="show:sent"]').click(); await p.waitForTimeout(200); await p.locator('.v-fsheet-show').click(); await p.waitForTimeout(450); } },
  { id: 'drafts-sheet', screen: 'Drafts', label: 'the send sheet: To, Subject, the body, Later, Open in Mail, Send now', path: '/admin/drafts', resource: 'email', region: '.v-sheet', detail: true, static: true, act: async (p) => { await p.waitForSelector('.dr-row .v-stretch', { timeout: 8000 }); await p.locator('.dr-row .v-stretch').first().click(); await p.waitForSelector('.ss-send, .ss-text-it', { timeout: 8000 }); await p.waitForTimeout(400); } },
  { id: 'drafts-sheet-later', screen: 'Drafts', label: 'the send sheet on its Later times', path: '/admin/drafts', resource: 'email', region: '.v-sheet', detail: true, static: true, act: async (p) => { await p.waitForSelector('.dr-row:not(.is-text) .v-stretch', { timeout: 8000 }); await p.locator('.dr-row:not(.is-text) .v-stretch').first().click(); await p.waitForSelector('.ss-later', { timeout: 8000 }); await p.locator('.ss-later').click(); await p.waitForSelector('.ss-when', { timeout: 8000 }); await p.waitForTimeout(400); } },
  /* Compose (the email system, milestone 3): the focused screen at /email/compose, reached from the Email action on every record and list
     menu, the suggestion chip and the four old send buttons once Resend is connected. L8 is a booked lead with an email; L2 has none. */
  { id: 'compose', screen: 'Compose', label: 'the intro call email to a booked lead', path: '/admin/email/compose?record=L8&template=intro_call', resource: 'leads', act: (p) => p.waitForSelector('.cp-template, .v-error', { timeout: 8000 }).catch(() => {}) },
  { id: 'compose-preview', screen: 'Compose', label: 'the preview on a phone or a tablet', path: '/admin/email/compose?record=L8&template=intro_call', resource: 'leads', maxWidth: 1023, static: true, act: async (p) => { await p.waitForSelector('.cp-template', { timeout: 8000 }).catch(() => {}); await click(p.getByRole('radio', { name: 'Preview' })); await p.waitForSelector('.ep-frame', { timeout: 6000 }).catch(() => {}); } },
  { id: 'compose-picker', screen: 'Compose', label: 'the template sheet', path: '/admin/email/compose?record=L8&template=intro_call', region: '.v-sheet', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.cp-template', { timeout: 8000 }).catch(() => {}); await click(p.locator('.cp-template .v-stretch')); await p.waitForSelector('.cp-pick', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'compose-missing', screen: 'Compose', label: 'a lead with no email: the Missing banner, Send disabled', path: '/admin/email/compose?record=L2&template=intro_call', resource: 'leads', static: true, act: (p) => p.waitForSelector('.cp-missing', { timeout: 8000 }).catch(() => {}) },
  { id: 'compose-draft', screen: 'Compose', label: 'a draft kept on the device: Pick up where you left off', path: '/admin/email/compose?record=L8&template=intro_call', resource: 'leads', static: true, prep: (p) => setLS(p, 'vz_email_draft:L8:intro_call', { subject: 'Picked up from last time', preheader: '', blocks: [{ type: 'text', text: 'A draft from the last visit.' }], at: new Date().toISOString() }), act: (p) => p.waitForSelector('.cp-draft', { timeout: 8000 }).catch(() => {}) },
  { id: 'compose-confirm', screen: 'Compose', label: 'the send sheet Send opens (the one confirm, email safety)', path: '/admin/email/compose?record=L8&template=concepts_in_progress', region: '.v-sheet', resource: 'leads', detail: true, act: async (p) => { await p.waitForSelector('.cp-send:not([disabled])', { timeout: 8000 }).catch(() => {}); await click(p.locator('.cp-send')); await p.waitForSelector('.cp-confirm-send', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'compose-template', screen: 'Compose', label: 'a template in the editor, previewing with a record (Settings, Emails)', path: '/admin/email/compose?record=L8&template=intro_call&mode=template', resource: 'leads', static: true, act: (p) => p.waitForSelector('.cp-template', { timeout: 8000 }).catch(() => {}) },
  { id: 'compose-delivery', screen: 'Compose', label: 'the delivery email: the files, the red retainer box, the required Drive box', path: '/admin/email/compose?record=L11&template=delivery&project=P11', resource: 'leads', static: true, act: (p) => p.waitForSelector('.cp-drive-shared', { timeout: 8000 }).catch(() => {}) },
  { id: 'compose-invoice', screen: 'Compose', label: 'the invoice email on a plan month: the number, the items, the totals, the pay buttons, the terms', path: '/admin/email/compose?record=L11&template=invoice&project=P11&invoice=m5', resource: 'leads', static: true, act: async (p, w) => { await p.waitForSelector('.cp-template', { timeout: 8000 }).catch(() => {}); if (w < 1024) { await click(p.getByRole('radio', { name: 'Preview' })); await p.waitForSelector('.ep-frame', { timeout: 6000 }).catch(() => {}); } } },

  // design is noFit: a developer reference page whose loaded state is the whole kit, a thousand pixels past any skeleton.
  { id: 'design', screen: 'Design system', label: 'design page', path: '/admin/design', resource: null, noFit: true, noEmpty: true, noError: true },

  // Site Prompt 2 (Part 3): the Landing screen (logo strip, featured work, testimonials, stats).
  { id: 'landing', screen: 'Landing', label: 'landing screen', path: '/admin/landing', resource: 'leads' },

  // The Emails card on Settings, Integrations (CRM revamp, step 6): three hooks connected in the fixtures, one not.
  // settings-emails is static: the card is reached by a tab click after the screen has loaded, so there is no skeleton of its own to measure.
  /* Settings, Emails (the email system, milestone 4): a template's sheet, Recent sends with nothing sent, and the tab by its deep link on a phone. */
  { id: 'settings-emails-template', screen: 'Settings', label: 'a template sheet: automation, edit, test, reset', path: '/admin/settings', region: '.v-sheet', resource: 'settings', noEmpty: true, static: true, detail: true, act: async (p) => { await tab(p, 'Emails'); await p.waitForSelector('.es-tpl-row', { timeout: 8000 }).catch(() => {}); await click(p.locator('.es-tpl-row .v-stretch').first()); await p.waitForSelector('.es-tpl-sheet', { timeout: 4000 }).catch(() => {}); await p.mouse.move(0, 0); } },
  { id: 'settings-emails-empty', screen: 'Settings', label: 'Emails with nothing sent yet', path: '/admin/settings/emails', resource: 'settings', noEmpty: true, static: true, emptyResource: 'email', act: (p) => p.waitForSelector('[data-card="email-recent"] .v-empty, .v-error', { timeout: 8000 }).catch(() => {}) },
  /* Less Clutter: the bell is Home's on a phone and opens a page; a computer keeps the drawer from its top bar. */
  { id: 'notifications', screen: 'Shell', label: 'notifications drawer', path: '/admin/leads', minWidth: 768, region: '.v-sheet', resource: 'leads', emptyAlso: ['settings'], act: (p) => click(p.locator('.sh-bell')) },
  /* noEmpty and noError: the page's items come from leads, projects, invoices and pushes together, so an empty or failing leads resource alone
     cannot empty it or fail it; its EmptyState and ErrorState are in AdminNotifications.jsx. */
  { id: 'notifications-page', screen: 'Notifications', label: 'the page: Today and Earlier, Mark all read', path: '/admin/notifications', maxWidth: 767, resource: 'leads', noEmpty: true, noError: true, act: (p) => p.waitForSelector('.nt-row, .nt-page .v-empty, .v-error', { timeout: 6000 }).catch(() => {}) },
  /* Search (Less Clutter): one panel, a full height sheet on a phone with the field and Cancel, opened from Home's field. */
  { id: 'search-sheet', screen: 'Search', label: 'the sheet: field, Cancel, results in groups', path: '/admin', maxWidth: 767, region: '.v-sheet', resource: 'leads', static: true, detail: true, act: async (p) => { await p.waitForSelector('.hm-search', { timeout: 6000 }).catch(() => {}); await click(p.locator('.hm-search')); await p.waitForSelector('.sh-cmd-top input', { timeout: 4000 }).catch(() => {}); await p.locator('.sh-cmd-top input').fill('lead').catch(() => {}); await p.waitForTimeout(400); } },
  { id: 'search-none', screen: 'Search', label: 'nothing matches: names the words, Clear the search', path: '/admin', maxWidth: 767, region: '.v-sheet', resource: 'leads', static: true, detail: true, act: async (p) => { await p.waitForSelector('.hm-search', { timeout: 6000 }).catch(() => {}); await click(p.locator('.hm-search')); await p.waitForSelector('.sh-cmd-top input', { timeout: 4000 }).catch(() => {}); await p.locator('.sh-cmd-top input').fill('zzqqxx').catch(() => {}); await p.waitForTimeout(900); } },
  /* The Today tab (Less Clutter): its Filter sheet and the + composer. */
  { id: 'today-filter', screen: 'Today', label: 'the Filter sheet', path: '/admin/tasks', maxWidth: 767, region: '.v-sheet', resource: 'leads', static: true, detail: true, act: async (p) => { await click(p.locator('.sh-top [data-action="filter"]')); await p.waitForTimeout(400); } },
  { id: 'today-composer', screen: 'Today', label: 'the + composer', path: '/admin/tasks', maxWidth: 767, region: '.v-sheet', resource: 'leads', static: true, detail: true, act: async (p) => { await click(p.locator('.sh-tabs .v-fab')); await p.waitForTimeout(500); } },
  { id: 'calendar-filter', screen: 'Calendar', label: 'the kinds in the Filter sheet', path: '/admin/calendar', region: '.v-sheet', resource: 'leads', static: true, detail: true, act: async (p) => { await click(p.locator('.sh-top [data-action="filter"], .cal-filter')); await p.waitForTimeout(400); } },
  /* The sidebar is the Home list (Less Clutter): one list, no workspace switcher; the rail is the same rows as icons. */
  { id: 'side-groups', screen: 'Shell', label: 'sidebar, the Home list with its counts', path: '/admin/invoices', minWidth: 768, resource: 'leads', static: true, act: async (p) => { await p.waitForSelector('.sh-side .sh-nav.is-active', { timeout: 6000 }).catch(() => {}); } },
  { id: 'side-rail', screen: 'Shell', label: 'sidebar rail', path: '/admin', minWidth: 768, resource: 'leads', static: true, prep: (p) => setLS(p, 'vz_shell_collapsed', true), act: async (p) => { await p.waitForSelector('.sh-side.is-collapsed', { timeout: 6000 }).catch(() => {}); } },
  /* There is no More screen (Less Clutter): an old /more link lands on Home, the page that lists what More held. */
  { id: 'more-redirect', screen: 'Home', label: 'an old /more link lands on Home', path: '/admin/more', maxWidth: 767, resource: null, static: true, act: (p) => p.waitForSelector('.hm-all', { timeout: 6000 }).catch(() => {}) },

  /* Billy on Rob's side (Billy's Call Room, part 1): his day and its batch sheet, the passcode sheet, Who calls it on a list, and the
     Booked by Billy card on a record. The home's Billy today card and the tag on its rows are part of the analytics states; the Team tab
     is one of the Settings tabs above. */
  { id: 'team-day', screen: 'Team', label: "Billy's day", path: '/admin/settings/team/day', resource: 'team', act: (p) => p.waitForSelector('.td-list, .td-page .v-empty, .v-error', { timeout: 8000 }).catch(() => {}) },
  { id: 'team-day-batch', screen: 'Team', label: "Billy's day, a batch with Undo per lead", path: '/admin/settings/team/day', region: '.v-sheet', resource: 'team', detail: true, static: true, act: async (p) => { await p.waitForSelector('.td-list', { timeout: 8000 }).catch(() => {}); await click(p.locator('[data-row-id="TA4"] .v-stretch')); await p.waitForSelector('.td-batch', { timeout: 5000 }).catch(() => {}); } },
  { id: 'team-passcode', screen: 'Team', label: 'Settings, Team: the new passcode, shown once', path: '/admin/settings/team', region: '.v-sheet', resource: 'team', detail: true, static: true, act: async (p) => { await p.waitForSelector('.tm-reset', { timeout: 8000 }).catch(() => {}); await click(p.locator('.tm-reset')); await click(p.locator('.v-modal').getByRole('button', { name: 'Reset passcode' })); await p.waitForSelector('.tm-pass-sheet', { timeout: 5000 }).catch(() => {}); } },
  { id: 'team-who-calls', screen: 'Team', label: 'a list, Who calls it', path: '/admin/calls?section=lists', region: '.v-modal', resource: 'lists', detail: true, static: true, act: async (p) => { await p.waitForSelector('.ls-card', { timeout: 8000 }).catch(() => {}); await click(p.locator('.ls-card[data-row-id="LS2"]').first().getByRole('button', { name: /actions/ })); await click(p.getByRole('menuitem', { name: 'Who calls it' })); await p.waitForSelector('.ls-who', { timeout: 5000 }).catch(() => {}); } },
  { id: 'team-booked-by', screen: 'Team', label: 'a record Billy booked: the Booked by Billy card in Meeting', path: '/admin/deals', open: 'L9', region: '.aa-main.dl-main', resource: 'leads', detail: true, static: true, act: async (p, w) => { if (w >= 768) await click(p.getByRole('tab', { name: /^Meeting/ })); else await phoneSection(p, 'Meeting'); await p.waitForSelector('[data-card="booked-by"]', { timeout: 5000 }).catch(() => {}); } },

  /* Billy's Call Room (part 1): /room on the admin host, its own app behind its own cookie. The mocked caller endpoints answer through the
     server's whitelist (audit-fixtures.mjs). `room: true` tells the chrome audit to read the room's contract: three tabs, no global controls. */
  { id: 'room-today', screen: 'Call Room', label: 'Calls, Today', path: '/admin/room', resource: 'caller', room: true },
  { id: 'room-triage', screen: 'Call Room', label: 'Calls, Triage', path: '/admin/room?section=triage', resource: 'caller', room: true },
  { id: 'room-triage-put', screen: 'Call Room', label: 'Triage, Put it on a list', path: '/admin/room?section=triage', region: '.v-sheet', resource: 'caller', room: true, detail: true, static: true, act: async (p) => { await p.waitForSelector('.rm-t-accept', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rm-t-accept')); await p.waitForSelector('.rm-put', { timeout: 5000 }).catch(() => {}); } },
  { id: 'room-leads', screen: 'Call Room', label: 'Calls, Leads', path: '/admin/room?section=leads', resource: 'caller', room: true },
  { id: 'room-leads-selected', screen: 'Call Room', label: 'Leads with a selection: the bar', path: '/admin/room?section=leads', resource: 'caller', room: true, detail: true, static: true, act: async (p) => { await p.waitForSelector('.rm-pick', { timeout: 8000 }).catch(() => {}); await click(p.locator('[data-row-id="C5"] .rm-pick-box')); await click(p.locator('[data-row-id="C1"] .rm-pick-box')); await p.waitForSelector('.rm-selbar', { timeout: 5000 }).catch(() => {}); } },
  { id: 'room-lists', screen: 'Call Room', label: 'Calls, Lists', path: '/admin/room?section=lists', resource: 'caller', room: true },
  { id: 'room-lists-new', screen: 'Call Room', label: 'Lists, the New list sheet', path: '/admin/room?section=lists', region: '.v-sheet', resource: 'caller', room: true, detail: true, static: true, act: async (p) => { await p.waitForSelector('.rm-new-list', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rm-new-list')); await p.waitForSelector('.rm-newlist', { timeout: 5000 }).catch(() => {}); } },
  { id: 'room-lead', screen: 'Call Room', label: 'the lead card', path: '/admin/room/lead/C1', resource: 'caller', room: true, detail: true },
  { id: 'room-lead-rob', screen: 'Call Room', label: "the lead card of a lead on Rob's list: Move it to my list", path: '/admin/room/lead/C4', resource: 'caller', room: true, detail: true, static: true },
  { id: 'room-call', screen: 'Call Room', label: 'the call room, Step 1 of 8', path: '/admin/room/call/C1', resource: 'caller', room: true, detail: true },
  { id: 'room-call-outcome', screen: 'Call Room', label: 'the call room, How did it go', path: '/admin/room/call/C1', region: '.v-sheet', resource: 'caller', room: true, detail: true, static: true, act: async (p) => { await p.waitForSelector('.rm-end', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rm-end')); await p.waitForSelector('.rm-outcome', { timeout: 5000 }).catch(() => {}); } },
  { id: 'room-book', screen: 'Call Room', label: "booking: Rob's open times", path: '/admin/room/book/C1', resource: 'caller', room: true, detail: true, act: async (p) => { await p.waitForSelector('.rm-slots .rm-slot, .rm-booking .v-empty, .v-error', { timeout: 8000 }).catch(() => {}); await click(p.locator('.rm-slots .rm-slot'), 2000); } },
  { id: 'room-booked', screen: 'Call Room', label: 'Booked: the time card, Text it, Rob has it', path: '/admin/room/booked', resource: 'caller', room: true, detail: true, static: true, prep: (p) => p.evaluate(() => sessionStorage.setItem('rm_booked', JSON.stringify({ leadId: 'C1', business: 'Kims Cafe', owner: 'Dana', phone: '(302) 555-0101', at: new Date(Date.now() + 2 * 864e5).toISOString(), rob: { push: true, notes: false, draft: true } }))).catch(() => {}) },
  { id: 'room-summary', screen: 'Call Room', label: 'the session summary', path: '/admin/room/summary', resource: 'caller', room: true, detail: true, static: true, prep: (p) => p.evaluate(() => sessionStorage.setItem('rm_session', JSON.stringify({ listId: 'CL1', list: 'Dover shops', ids: ['C1', 'C2', 'C3'], startedAt: new Date(Date.now() - 65 * 60e3).toISOString(), logged: { C1: 'no-answer', C2: 'callback', C3: 'booked' }, texts: { C1: 'owed' }, recorded: true, endedAt: new Date().toISOString() }))).catch(() => {}) },
  { id: 'room-callbacks', screen: 'Call Room', label: 'Callbacks', path: '/admin/room/callbacks', resource: 'caller', room: true },
  { id: 'room-me', screen: 'Call Room', label: 'Me, Booked', path: '/admin/room/me', resource: 'caller', room: true },
];
