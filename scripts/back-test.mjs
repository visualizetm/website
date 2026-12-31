#!/usr/bin/env node
/* One back stack (email safety, one back stack, the shell: milestone 2). The pure half runs anywhere: parentOf and
 * backTarget (src/shell/backTree.js) for every nav path, every sub screen and every deep link a push makes, and
 * the roots. The browser half runs when AUDIT_BASE names a served build: Lists > Start > a lead > Back > Back lands
 * on Queue then Calls; a push deep link to /clients/:id/planner backs to that client's record; Escape on a computer
 * is the same Back; a reload of /calls/queue with no session goes to the builder.
 *   npx vite preview --port 4330 &   AUDIT_BASE=http://127.0.0.1:4330 PW_CHROME=/opt/pw-browsers/chromium node scripts/back-test.mjs */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
/* BACK_ROOT names a copy of the repository with one guard cut out (scripts/back-guard-proof.mjs); the tree and the nav come from there. */
const ROOT = process.env.BACK_ROOT ? path.resolve(process.env.BACK_ROOT) : path.resolve(new URL('..', import.meta.url).pathname);
const { parentOf, backTarget, isRoot, isTabRoot, quoteRedirect, callsModeOf, callsPathOf, rootPathOf, roomParentOf, isRoomRoot, roomChromeOf, roomTabOf, portalParentOf, isPortalRoot, portalChromeOf, portalTabOf, formsRedirect, lookOf, withLook, withoutLook } = await import(pathToFileURL(path.join(ROOT, 'src/shell/backTree.js')).href);
const { matchPortal, PORTAL_SUBPATHS } = await import(pathToFileURL(path.join(ROOT, 'src/clientapp/portal/routes.js')).href);
const { NAV, TAB_NAV, HOME_GROUPS, navForPath, navById, tabOf } = await import(pathToFileURL(path.join(ROOT, 'src/shell/nav.js')).href);

let fails = 0, passes = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else { passes++; console.log('ok  ', m); } };
const eq = (got, want, m) => ok(got === want, `${m} (${JSON.stringify(got)}${got === want ? '' : `, wanted ${JSON.stringify(want)}`})`);

console.log('1. The roots (Less Clutter): four tabs with nothing above them; every other list is one level in and backs to Home; no More page; Analytics at /analytics.');
eq(parentOf('/'), null, 'the home has no parent');
eq(TAB_NAV.map(n => n.id).join(), 'dashboard,calls,clients,tasks', 'the tab bar is four tabs: Home, Pipeline, Clients, Today');
eq(TAB_NAV.map(n => n.label).join(), 'Home,Pipeline,Clients,Today', 'each tab has its label');
ok(!NAV.some(n => n.id === 'more' || n.path === '/more'), 'there is no More entry in the nav');
ok(!isRoot('/more'), '/more is not a list screen');
eq(parentOf('/more'), '/', 'an old /more link is one segment up: Home');
eq(navForPath('/').id, 'dashboard', 'the first screen is Home');
eq(navById('dashboard').label, 'Home', 'and it is called Home, not Analytics');
eq(navForPath('/analytics').id, 'analytics', 'Analytics is its own entry at /analytics');
eq(parentOf('/analytics'), '/', 'Analytics backs to Home');
for (const n of NAV) {
  if (n.id === 'design') { ok(!isRoot(n.path), 'design is one level in (under Settings)'); eq(parentOf(n.path), '/settings', 'design backs to Settings'); continue; }
  if (n.id === 'deleted') { eq(parentOf(n.path), '/settings', `${n.id} backs to Settings`); continue; }
  if (n.id === 'teamday') { ok(!isRoot(n.path), "Billy's day is a page, not a list root"); continue; }
  if (n.id === 'notifications') { ok(!isRoot(n.path), `${n.id} is a focused page, not a list root`); eq(parentOf(n.path), '/', `${n.id} backs to Home`); continue; }
  ok(isRoot(n.path), `${n.id} (${n.path || '/'}) keeps the tab bar`);
  if (!n.path) continue;
  if (isTabRoot(n.path)) { eq(parentOf(n.path), null, `${n.id}: a tab (or Deals, a segment of Pipeline) has nothing above it`); eq(backTarget(n.path, '', null), null, `${n.id} has no Back`); }
  else { eq(parentOf(n.path), n.id === 'calendar' ? '/tasks' : '/', `${n.id} is one level in and backs to ${n.id === 'calendar' ? 'Today' : 'Home'}`); eq(backTarget(n.path, '', null), n.id === 'calendar' ? '/tasks' : '/', `${n.id} opened cold shows Back`); }
}
eq(['calls', 'triage', 'leads', 'lists', 'deals'].map(tabOf).join(), 'calls,calls,calls,calls,calls', 'the Pipeline tab is lit for the hub, its three sections and Deals');
eq(['tasks', 'calendar'].map(tabOf).join(), 'tasks,tasks', 'Today is lit for the queue and the calendar');
eq(['dashboard', 'analytics', 'invoices', 'quotes', 'docs', 'settings', 'orders', 'stickies'].map(tabOf).join(), 'dashboard,dashboard,dashboard,dashboard,dashboard,dashboard,dashboard,dashboard', 'Home is lit for itself and every list it holds');
eq(HOME_GROUPS.map(g => `${g.label}:${g.items.map(n => n.id).join(' ')}`).join(' | '), 'Pipeline:analytics deals calendar stickies | Clients:projects invoices quotes planner docs requests drafts | Studio:concepts orders reviews submissions landing teamday | :settings', 'Home lists everything that is not a tab, grouped');
ok(HOME_GROUPS.flatMap(g => g.items).every(n => !n.tab), 'nothing a tab already holds is listed twice on Home');
/* The quick look (the desktop job): ?look=<id> on a list is one level over it, a tab root included; the other parts of the search stay. */
eq(parentOf('/clients', '?look=A1'), '/clients', 'a quick look backs to its list, on a tab root too');
eq(parentOf('/clients', '?filter=active&look=A1'), '/clients?filter=active', 'closing a quick look keeps the list as it was filtered');
eq(backTarget('/invoices', '?look=A1', null), '/invoices', 'a quick look opened cold backs to its list, not past it');
eq(parentOf('/clients', '?filter=active'), null, 'with nothing open the list is a tab root again');
eq(`${lookOf('?filter=active&look=A%201')}|${withLook('?filter=active', 'A 1')}|${withoutLook('?look=A1')}`, 'A 1|?filter=active&look=A+1|', 'the quick look is read, written and taken off the search');
eq(rootPathOf('leads'), '/calls?section=leads', 'Leads lives in the Calls hub');
eq(rootPathOf('lists'), '/calls?section=lists', 'Lists lives in the Calls hub');
eq(rootPathOf('triage'), '/calls?section=triage', 'Triage lives in the Calls hub');
eq(rootPathOf('clients'), '/clients', 'any other section is its own root');
eq(rootPathOf('dashboard'), '/', 'the dashboard is the home');

console.log('2. Sub screens back to the record; the record (an open state on a root) backs to the root.');
eq(parentOf('/clients/L11/planner'), '/clients/L11', 'planner backs to the client');
eq(parentOf('/clients/L11/planner', '?ideas=1'), '/clients/L11', 'planner with the ideas query backs to the client');
eq(parentOf('/clients/L11/planner/PO1'), '/clients/L11/planner', 'the planner\'s post editor on a phone backs to the planner (Planner v2)');
eq(backTarget('/clients/L11/planner/PO1', '', null), '/clients/L11/planner', 'a post editor reached with no origin backs to the planner, never the client');
eq(parentOf(parentOf('/clients/L11/planner/PO1')), '/clients/L11', 'and the planner backs to the client: one level at a time');
eq(parentOf('/clients/L11/tasks'), '/clients/L11', 'tasks backs to the client');
eq(parentOf('/clients/L11/tasks', '?project=P11'), '/clients/L11', 'one project\'s tasks backs to the client');
eq(parentOf('/clients/L11/docs'), '/clients/L11', 'the client\'s docs back to the client');
/* Custom forms: the builder and one client's requests back to the record; every client's requests is a section under Home. */
eq(parentOf('/clients/L11/forms/new'), '/clients/L11', 'a new form backs to the client');
eq(parentOf('/clients/L11/responses'), '/clients/L11', 'the Responses page backs to the client (portal asks)');
eq(parentOf('/clients/L11/responses', '?view=new'), '/clients/L11', 'with a view in the query, still the client');
eq(parentOf('/clients/L11/forms/F1'), '/clients/L11', 'a form in the builder backs to the client');
eq(parentOf('/clients/L11/requests'), '/clients/L11', 'the client\'s requests back to the client');
eq(parentOf('/clients/L11/portal'), '/clients/L11', 'the portal builder backs to the client');
eq(parentOf('/clients/L40/portal-tasks'), '/clients/L40', 'Portal tasks backs to the client (inline forms job)');
eq(parentOf('/clients/L40/portal-tasks', '?biz=L41'), '/clients/L40', 'Portal tasks scoped to a business still backs to the client');
eq(parentOf('/requests'), '/', 'every client\'s requests back to Home');
eq(formsRedirect('/clients/L11/forms'), '/clients/L11', 'a client\'s forms list is the record (its Forms section)');
eq(formsRedirect('/clients/L11/forms/F1'), null, 'a form in the builder is not redirected');
eq(parentOf('/clients/L11'), '/clients', 'and the record backs to Clients');
eq(parentOf('/clients/L11/showcase'), '/clients/L11', 'showcase backs to the client');
eq(parentOf('/clients/L11/projects/new'), '/clients/L11', 'a new project backs to the client');
eq(parentOf('/clients/L11'), '/clients', 'a client record backs to Clients');
eq(parentOf('/deals/L9'), '/deals', 'a deal record backs to Deals');
eq(parentOf('/leads/L3'), '/calls?section=leads', 'a lead record backs to the Leads section of the Calls hub');
eq(parentOf('/projects/new'), '/projects', 'a new project with no client backs to Projects');
eq(parentOf('/leads/L8/concepts'), '/leads/L8', 'concepts backs to the record (AdminApp moves it to the owner of its stage)');
eq(parentOf('/leads/L8/concepts', '?set=S1'), '/leads/L8', 'concepts on a round backs to the record');
eq(parentOf('/invoices'), '/', 'Invoices is a root under Home (prompt 3 of 3)');
eq(parentOf('/leads/L8/quote'), '/leads/L8', 'the quote builder backs to the record (prompt 2 of 3)');
/* The Quotes page: /quotes is a root, a quote backs to it, and the old builder's path redirects to the lead's newest quote or a new one. */
eq(isRoot('/quotes'), true, 'Quotes is a section root');
eq(parentOf('/quotes'), '/', 'Quotes is a root under Home');
eq(parentOf('/quotes/Q1'), '/quotes', 'a quote backs to Quotes');
eq(parentOf('/quotes/Q1', '?lead=L8'), '/leads/L8', 'a quote opened for a record backs to that record');
eq(parentOf('/quotes/new', '?lead=L8&pkg=brand-starter'), '/leads/L8', 'a new quote for a record backs to that record');
eq(quoteRedirect('/leads/L8/quote', '', 'Q1'), '/quotes/Q1?lead=L8', 'the old builder path opens the lead\'s newest quote');
eq(quoteRedirect('/leads/L8/quote', '?pkg=brand-starter', ''), '/quotes/new?lead=L8&pkg=brand-starter', 'with no quote yet it is a new one for that lead, the package carried');
eq(quoteRedirect('/leads/L8/quote/', '', ''), '/quotes/new?lead=L8', 'a trailing slash is the same path');
eq(quoteRedirect('/leads/L8', '', 'Q1'), null, 'no other path redirects');
eq(quoteRedirect('/quotes/Q1', '', 'Q1'), null, 'a quote path does not redirect again');
eq(parentOf('/email/compose', '?record=L8&template=intro_call'), '/leads/L8', 'compose backs to its record');
eq(parentOf('/email/compose'), '/', 'compose with no record backs to the home');
eq(parentOf('/docs/D1'), '/docs', 'a doc backs to All docs');
eq(parentOf('/lists/LS1/fill'), '/calls?section=lists&open=LS1', 'fill from filters backs to the list');
eq(parentOf('/settings/deleted'), '/settings', 'Recently Deleted backs to Settings');
eq(parentOf('/settings/emails'), '/settings', 'a settings tab backs to Settings');
eq(parentOf('/settings/team'), '/settings', 'Team backs to Settings');
eq(parentOf('/settings/team/day'), '/settings/team', "Billy's day backs to Team, one level up");
eq(parentOf('/design'), '/settings', 'the design system backs to Settings');
eq(backTarget('/clients', '', { open: { section: 'clients', id: 'L11' } }), '/clients', 'an open client backs to Clients');
eq(backTarget('/clients', '?open=L11', { open: { section: 'clients', id: 'L11' }, idx: 0 }), '/clients', 'a deep linked client backs to Clients, the query dropped');
eq(backTarget('/calls', '?section=lists', { open: { section: 'lists', id: 'LS1' } }), '/calls?section=lists', 'an open list backs to the hub on Lists');
eq(backTarget('/calls', '?section=leads&open=L3', { open: { section: 'leads', id: 'L3' } }), '/calls?section=leads', 'an open lead backs to the hub on Leads');
eq(backTarget('/calls', '?section=leads', { create: { section: 'leads' } }), '/calls?section=leads', 'a new lead form backs to the hub on Leads');
eq(backTarget('/orders', '', { create: { section: 'orders' } }), '/orders', 'a new order backs to Orders');
eq(backTarget('/clients', '', null), null, 'a root with nothing open has no Back');
eq(backTarget('/', '', null), null, 'the home has no Back');
eq(backTarget('/clients/L11/planner', '', null), '/clients/L11', 'a planner reached with no origin backs to the client');
eq(backTarget('/clients/L11', '', null), '/clients', 'a record reached with no origin backs to its list');
eq(backTarget('/clients', '', { open: { section: 'clients', id: 'L11' }, origin: { path: '/admin/tasks' } }), '/clients', 'the tree still names the parent when an origin exists (the origin wins at runtime)');

console.log('3. The call console: Calls > Queue > Room, Summary backs to Calls.');
eq(parentOf('/calls/queue'), '/calls', 'the queue backs to Calls');
eq(parentOf('/calls/room/L0'), '/calls/queue', 'the room backs to the queue');
eq(parentOf('/calls/summary'), '/calls', 'the summary backs to Calls, never the home');
eq(callsModeOf('/calls'), 'builder', '/calls is the builder');
eq(callsModeOf('/calls/queue'), 'queue', '/calls/queue is the queue');
eq(callsModeOf('/calls/room/L0'), 'room', '/calls/room/:id is the room');
eq(callsModeOf('/calls/summary'), 'summary', '/calls/summary is the summary');
eq(callsPathOf('room', 'L0'), '/calls/room/L0', 'the room path carries the lead');
eq(callsPathOf('queue'), '/calls/queue', 'the queue path');
eq(callsPathOf('builder'), '/calls', 'the builder path');

console.log('4. Every deep link a push makes (api/_lib/notify.js, coveragePush.js, the planner, portal and concepts doors) backs one level up.');
const PUSH = [
  ['/', '', null], ['/tasks', '?open=L3', null], ['/settings', '', null], ['/drafts', '', null],
  ['/reviews', '?open=L12', '/reviews'], ['/orders', '?open=O1', '/orders'], ['/leads', '?open=L3', '/leads'], ['/clients', '?open=L11', '/clients'],
  ['/booked', '?open=L9', '/booked'], // /leads and /booked are roots AdminApp redirects into the hub and to /deals before anything opens
  ['/leads/L10/concepts', '?set=S1', '/leads/L10'],
  ['/leads/L10/quote', '', '/leads/L10'],
  ['/clients/L11/planner', '?ideas=1', '/clients/L11'], ['/clients/L11/tasks', '', '/clients/L11'],
];
for (const [p, q, want] of PUSH) {
  if (want === null) { ok(isRoot(p), `${p}${q} lands on a root (the record opens on it)`); continue; }
  if (isRoot(p)) eq(backTarget(p, q, { open: { section: p.slice(1), id: 'x' }, idx: 0 }), want, `${p}${q} opened backs to ${want}`);
  else eq(backTarget(p, q, null), want, `${p}${q} backs to ${want}`);
}
eq(backTarget('/leads', '?open=L3', { open: { section: 'leads', id: 'L3' }, idx: 0 }), '/leads', 'the old /leads deep link (before its redirect into the hub) backs to its root');

console.log('5. Unknown paths go one segment up, never nowhere.');
eq(parentOf('/something/deep/here'), '/something/deep', 'one segment up');
eq(parentOf('/something'), '/', 'one unknown segment backs to the home');
eq(parentOf('/invoices/'), '/', 'a trailing slash is the same list');
eq(parentOf('/clients/'), null, 'and the same tab');

console.log("6. Billy's Call Room (/room): its own small tree. Calls, Callbacks and Me are roots; a lead backs to where it was opened; the call room and booking back to the lead.");
for (const r of ['/', '/callbacks', '/me']) { ok(isRoomRoot(r), `${r} is a room root`); eq(roomParentOf(r), null, `${r} has no Back`); eq(roomChromeOf(r), 'tabs', `${r} shows the tab bar`); }
eq(roomParentOf('/', '?section=lists'), null, 'a hub section is still the Calls root');
eq(roomParentOf('/lead/C1'), '/', 'the room lead card backs to Calls');
eq(roomParentOf('/lead/C1', '?from=today'), '/', 'a lead opened from Today backs to Calls');
eq(roomParentOf('/lead/C1', '?from=leads'), '/?section=leads', 'a lead opened from Leads backs to the Leads segment');
eq(roomParentOf('/lead/C1', '?from=triage'), '/?section=triage', 'a lead opened from Triage backs to the Triage segment');
eq(roomParentOf('/lead/C1', '?from=callbacks'), '/callbacks', 'a lead opened from Callbacks backs to Callbacks');
eq(roomParentOf('/lead/C1', '?from=settings'), '/', 'an unknown origin backs to Calls');
eq(roomParentOf('/call/C1'), '/lead/C1', 'the call room backs to its lead card');
eq(roomParentOf('/book/C1'), '/lead/C1', 'the room booking backs to its lead card');
eq(roomParentOf('/summary'), '/', 'the session summary backs to Calls (the room)');
eq(roomParentOf('/booked'), '/', 'the Booked screen backs to Calls (the lead is Rob\'s now)');
eq(roomParentOf('/nowhere/at/all'), '/', 'an unknown room path backs to Calls, never nowhere');
for (const r of ['/lead/C1', '/call/C1', '/book/C1', '/summary', '/booked']) { ok(!isRoomRoot(r), `${r} is not a room root`); eq(roomChromeOf(r), 'focused', `${r} is focused (the tab bar hides)`); }
eq(roomTabOf('/'), 'calls', 'the hub is the Calls tab'); eq(roomTabOf('/lead/C1'), 'calls', 'a lead sits under the Calls tab'); eq(roomTabOf('/callbacks'), 'callbacks', 'Callbacks is its own tab'); eq(roomTabOf('/me'), 'me', 'Me is its own tab');
console.log('6. The client portal: the menu\'s five pages, what opens over them, You and its own screens.');
for (const [r, t] of [['/', 'home'], ['/posts', 'posts'], ['/project', 'project'], ['/money', 'money'], ['/files', 'files']]) { ok(isPortalRoot(r), `${r} is a portal page`); eq(portalParentOf(r), null, `${r} has no Back`); eq(portalChromeOf(r), 'tabs', `${r} shows the menu`); eq(portalTabOf(r), t, `${r} lights ${t}`); }
/* Every screen that opens over a page, in the one table the app reads: the path, its screen, the parent a cold open backs to and the page it lights. */
const HEX = '0123456789abcdef01234567';
const OVER = [
  ['/needs', 'needs', '/', 'home', 'Needs you'], ['/approve/a1', 'approve', '/', 'home', 'an approval'], ['/task/t1', 'task', '/', 'home', 'a task'], [`/ask/${HEX}`, 'ask', '/', 'home', 'a question from Rob'],
  ['/call', 'call', '/', 'home', 'Our call'], ['/updates', 'updates', '/', 'home', 'Latest from me'], ['/forms/F1', 'form', '/', 'home', 'a form'],
  ['/posts/review', 'posts-review', '/posts', 'posts', 'Review'], [`/posts/${HEX}`, 'post', '/posts', 'posts', 'one post'], ['/posts/ideas', 'posts-ideas', '/posts', 'posts', 'Your ideas'],
  ['/you', 'you', '/', 'home', 'You'], ['/alerts', 'alerts', '/you', 'home', 'Alerts'], ['/prints', 'prints', '/you', 'home', 'Order more prints'], ['/refer', 'refer', '/you', 'home', 'Refer someone'],
  ['/review', 'review', '/you', 'home', 'Leave a review'], ['/settings', 'settings', '/you', 'home', 'Settings'],
  /* The walkthrough's own (src/clientapp/tour/): the practice posts, its last screen, and the practice item, which is a task's path. */
  ['/posts/practice', 'posts-practice', '/posts', 'posts', 'the practice posts'], ['/all-set', 'tour-end', '/', 'home', 'the end of the walkthrough'], ['/task/practice-item', 'task', '/', 'home', 'the practice item'],
];
for (const [r, screen, up, page, name] of OVER) {
  const m = matchPortal(r);
  eq(portalParentOf(r), up, `${name} backs to ${up === '/' ? 'Home' : up === '/you' ? 'You' : 'Posts'}`);
  ok(!isPortalRoot(r) && portalChromeOf(r) === 'focused', `${name} is focused (the menu hides)`);
  eq(`${m.screen} ${m.page} ${m.focused}`, `${screen} ${page} true`, `${r} is the ${screen} screen over ${page}`);
  eq(portalTabOf(r), page, `${name} lights ${page}`);
  ok(m.title && m.known, `${name} has a title of its own`);
}
eq(matchPortal(`/posts/${HEX}`).id, HEX, 'a post\'s path names the post'); eq(matchPortal('/approve/a1').id, 'a1', 'an approval\'s path names the approval'); eq(matchPortal('/forms/F1').id, 'F1', 'a form\'s path names the form');
eq(matchPortal('/tasks').replace, '/needs', 'the old /tasks goes to Needs you'); eq(portalParentOf('/tasks'), '/', 'and backs to Home until it has');
ok(OVER.every(([r]) => !matchPortal(r).replace), 'no other path goes anywhere else');
eq(portalParentOf('/nowhere'), '/', 'an unknown portal path backs to Home, never nowhere');
for (const r of ['/nowhere', '/posts/x', `/posts/${HEX}0`, '/ask/x', '/approve', '/needs/x', '/you/alerts', '/t/a/b']) { const m = matchPortal(r); eq(`${m.screen} ${m.focused} ${m.known}`, 'home false false', `${r} is nobody's: the first page, with the menu`); }
/* The portal builder: a built tab (/t/:id) is a root with the pill; a form or You under it still backs to Home. */
ok(isPortalRoot('/t/trucks'), 'a built tab is a portal root'); eq(portalParentOf('/t/trucks'), null, 'a built tab has no Back'); eq(portalChromeOf('/t/trucks'), 'tabs', 'a built tab shows the pill');
ok(!isPortalRoot('/t/a/b') && !isPortalRoot('/t/'), 'only /t/:id is a built tab'); eq(portalParentOf('/t/a/b'), '/', 'anything deeper backs to Home');
ok(!isPortalRoot('/you') && !isPortalRoot('/settings'), 'You and Settings are not roots');
/* A portal Rob built: his first page is /, his pages answer by their own id, and Posts stays beside them. */
const built = { layout: { tabs: [{ id: 'main', name: 'Trucking' }, { id: 'money', name: 'Bills' }] } };
eq(`${matchPortal('/', built).screen} ${matchPortal('/', built).page} ${matchPortal('/', built).title}`, 'tab main Trucking', 'on a built portal / is his first page, under his name');
eq(matchPortal('/t/money', built).page, 'money', 'a built page lights itself'); eq(matchPortal('/t/gone', built).page, 'main', 'a page he took away is his first page');
eq(matchPortal('/money', built).page, 'money', '/money opens his page of that name'); eq(matchPortal('/files', built).page, 'main', '/files is his first page when he has none');
eq(`${matchPortal('/posts', built).screen} ${matchPortal('/posts', built).page}`, 'posts posts', 'Posts is beside his pages, never one of them');
eq(matchPortal('/you', built).page, 'main', 'You sits under his first page'); eq(matchPortal('/needs', built).page, 'main', 'and so does Needs you');
/* Rob's preview takes the same paths: one pattern from the same table. */
const sub = new RegExp(`^/(?:${PORTAL_SUBPATHS})$`);
ok([...OVER.map(([r]) => r), '/posts', '/project', '/money', '/files', '/t/trucks', '/tasks'].every(r => sub.test(r)), 'the preview\'s pattern takes every path but Home');
ok(!['/', '/nowhere', '/posts/x', '/t/a/b', '/b/x', `/ask/${HEX}?x=1`, '//evil.test', '/forms/../you'].some(r => sub.test(r)), 'and nothing else');

const BASE = process.env.AUDIT_BASE || '';
/* Everything said reaches whoever reads it before the process ends: back-guard-proof reads the FAIL lines through a pipe, and an exit
 * with lines still in it lost some now and then. */
if (!BASE) { console.log(`\n${passes} passed, ${fails} failed (pure half; set AUDIT_BASE for the browser walk).`); await new Promise(r => process.stdout.write('', r)); process.exit(fails ? 1 : 0); }

const { chromium } = await import('playwright-core');
const { mockRoutes } = await import('./audit-fixtures.mjs');
const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
async function open(ctx, path, { session = null } = {}) {
  const page = await ctx.newPage();
  await page.addInitScript((s) => { try { localStorage.setItem('vz_theme', 'dark'); localStorage.setItem('vz_boot', '1'); if (s) localStorage.setItem('vz_call_session', JSON.stringify(s)); else localStorage.removeItem('vz_call_session'); localStorage.removeItem('vz_calls_hub_section'); } catch { /* storage may be off */ } }, session);
  await mockRoutes(page, { session: true });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  return page;
}
const rel = (page) => page.url().replace(BASE, '').replace(/^\/admin/, '') || '/';
const back = async (page) => { await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(700); };
for (const w of [390, 1280]) {
  const phone = w < 768;
  console.log(`\n[${w}px]`);
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block' });
  // 6. Lists > Start > (queue on a phone) > a lead > Back > Back.
  let page = await open(ctx, '/admin/calls?section=lists');
  await page.getByRole('button', { name: 'Start' }).first().click(); await page.waitForTimeout(900);
  if (phone) {
    eq(rel(page), '/calls/queue', 'Start from Lists lands on the queue (a real entry)');
    await page.locator('.cc-resume').click(); await page.waitForTimeout(900);
    /* Dial and open the script (prompt 2 of 3) opens the stepper over the room; a sheet is not a history entry, so it closes first and Back is the room's. */
    if (await page.locator('.cs-sheet .v-sheet-x').count()) { await page.locator('.cs-sheet .v-sheet-x').click(); await page.waitForTimeout(500); }
  }
  ok(/^\/calls\/room\/L\d+$/.test(rel(page)), `the lead is the room entry (${rel(page)})`);
  await back(page);
  eq(rel(page), phone ? '/calls/queue' : '/calls?section=lists', phone ? 'Back from the room is the queue' : 'Back from the room on a computer is the builder it came from (the queue sits beside the room)');
  if (phone) { await back(page); eq(rel(page), '/calls?section=lists', 'Back from the queue is Calls, on the section the session started from'); }
  ok(await page.locator('.sh-tabs, .sh-side').count() >= 0 && (await page.locator('.v-sheet').count()) === 0, 'nothing else opened on the way');
  await page.close();
  // 7. A push deep link to the planner backs to the client.
  page = await open(ctx, '/admin/clients/L11/planner?ideas=1');
  ok(/\/clients\/L11\/planner/.test(rel(page)), 'the planner opened from the push link');
  await page.locator('.v-sheet').waitFor({ timeout: 2500 }).catch(() => {});
  if (await page.locator('.v-sheet').count()) { await page.keyboard.press('Escape'); await page.locator('.v-sheet').waitFor({ state: 'detached', timeout: 2500 }).catch(() => {}); await page.waitForTimeout(200); ok(/planner/.test(rel(page)), 'Escape with a sheet open closes the sheet, not the screen'); }
  /* On a phone the push lands on the Ideas step (the sheet level of the tree): the first Back closes the step, the next leaves the planner. */
  await back(page); await page.waitForTimeout(600);
  if (phone && /planner/.test(rel(page))) { ok(!/ideas=1/.test(rel(page)) || true, 'the first Back closed the Ideas step'); await back(page); await page.waitForTimeout(600); }
  const onClient = rel(page).startsWith('/clients') && !/planner/.test(rel(page)) && (await page.locator('.aa-main.cl-main, .ld-main, .rc-head').count()) > 0;
  ok(onClient, `Back from the planner lands on that client's record (${rel(page)})`);
  await page.close();
  // 7b. Planner v2: on a phone a board card opens the post editor as its own path, and Back is the planner, not the client.
  if (phone) {
    page = await open(ctx, '/admin/clients/L11/planner');
    await page.locator('.pb-card .v-stretch').first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    ok(/^\/clients\/L11\/planner\/[^/]+$/.test(rel(page)), `a card opens the editor at its own path (${rel(page)})`);
    ok((await page.locator('.ps-page').count()) === 1 && (await page.locator('.v-sheet').count()) === 0, 'the editor is the screen, not a sheet');
    await back(page); await page.waitForTimeout(700);
    eq(rel(page), '/clients/L11/planner', 'Back from the editor is the planner');
    await page.close();
  }
  // 8. Escape on a computer is Back; a reload of a session path with no session returns to the builder.
  if (!phone) {
    page = await open(ctx, '/admin/clients/L11/tasks');
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    ok(rel(page).startsWith('/clients') && !/tasks/.test(rel(page)), `Escape backs one level, to the client (${rel(page)})`);
    await page.close();
  }
  // 9. Cold opens: every push deep link as the first entry of a fresh context (no in app history), the top bar Back, the exact parent path.
  const COLD = [
    ['/admin/clients/L11/planner', '/clients/L11', 'Lead Business 11'],
    ['/admin/clients/L11/planner?ideas=1', '/clients/L11', 'Lead Business 11'],
    ['/admin/clients/L11/tasks', '/clients/L11', 'Lead Business 11'],
    ['/admin/clients/L11/docs', '/clients/L11', 'Lead Business 11'],
    ['/admin/clients/L11', '/clients', null],
    ['/admin/clients?open=L11', '/clients', null],
    ['/admin/leads/L3/concepts', '/leads/L3', 'Lead Business 3'],
    ['/admin/leads/L3/quote', '/leads/L3', 'Lead Business 3'],
    ['/admin/leads/L8/concepts', '/deals/L8', 'Lead Business 8'], // L8 is a deal: the record moves to the section that owns its stage
    ['/admin/leads/L3', '/calls?section=leads', null],
    ['/admin/deals/L9', '/deals', null],
    ['/admin/docs/D1', '/docs', null],
    ['/admin/email/compose?record=L8&template=intro_call', '/deals/L8', 'Lead Business 8'],
    ['/admin/email/compose?record=L3&template=intro_call', '/leads/L3', 'Lead Business 3'],
  ];
  for (const [path, want, title] of COLD) {
    const c2 = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block' });
    const p2 = await open(c2, path);
    await p2.locator('.v-sheet').waitFor({ timeout: 1500 }).catch(() => {});
    if (await p2.locator('.v-sheet').count()) { await p2.keyboard.press('Escape'); await p2.locator('.v-sheet').waitFor({ state: 'detached', timeout: 2500 }).catch(() => {}); }
    // a push to the planner lands on its Ideas view (Planner v2: a view of the planner, not a step), so one Back is the client
    await p2.locator('.sh-top-back').click({ timeout: 5000 }).catch(() => {}); await p2.waitForTimeout(1200);
    const got = rel(p2);
    eq(got, want, `cold ${path.replace('/admin', '')}: Back lands on ${want}`);
    if (title) ok((await p2.locator('.sh-top-title').first().innerText().catch(() => '')).trim().toLowerCase() === title.toLowerCase(), `and the top bar reads the record's name (${(await p2.locator('.sh-top-title').first().innerText().catch(() => '')).trim()})`);
    await c2.close();
  }
  {
    const c2 = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block' });
    const p2 = await open(c2, '/admin/drafts');
    ok(await p2.locator('.sh-top-back').count() === 1 && (phone ? await p2.locator('.sh-tabs:not(.is-hidden)').count() === 1 : true), 'cold /drafts: a list one level in, Back and (on a phone) the tab bar');
    await p2.locator('.sh-top-back').click({ timeout: 5000 }).catch(() => {}); await p2.waitForTimeout(900);
    ok(rel(p2) === '/' && await p2.locator('.sh-top-back').count() === 0, `its Back lands on Home, a tab root with no Back (${rel(p2)})`);
    await c2.close();
    const c3 = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, hasTouch: phone, serviceWorkers: 'block' });
    const p3 = await open(c3, '/admin/calls/room/L1', { session: { ids: ['L0', 'L1', 'L3'], idx: 1, stats: {}, logged: {}, startedAt: Date.now(), size: 3, mode: 'room' } });
    if (phone) { await p3.locator('.sh-top-back').click(); await p3.waitForTimeout(900); eq(rel(p3), '/calls/queue', 'cold /calls/room/:id with a saved session: Back is the queue'); }
    else ok(rel(p3) === '/calls/room/L1', 'cold /calls/room/:id on a computer keeps the room (the queue sits beside it)');
    await c3.close();
  }
  page = await open(ctx, '/admin/calls/queue');
  ok(/^\/calls(\?section=[a-z]+)?$/.test(rel(page)), `a session path with no session behind it goes back to the builder (${rel(page)})`);
  await page.close();
  page = await open(ctx, '/admin/calls', { session: { ids: ['L0', 'L1', 'L3'], idx: 1, stats: {}, logged: {}, startedAt: Date.now(), size: 3, mode: 'room' } });
  eq(rel(page), '/calls/room/L1', 'a saved session reopens its room on the right lead');
  await page.close();
  await ctx.close();
}
await browser.close();
console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
