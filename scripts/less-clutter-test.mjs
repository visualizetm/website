#!/usr/bin/env node
/* Less Clutter, the pure half: the helpers the new screens read, each against a small fixture.
 *   the tabs        four of them, which one is lit for any screen (tabOf), Home's list (HOME_GROUPS) holds every section once
 *   Search          tasks are found by their words on leads and on projects, an open task only, a starting match first, digits never
 *                   search tasks, each hit carries the lead to open
 *   Recent          the list after an open (front, once, capped), the row (opened first, then the clients touched last)
 *   logos           the showcase logo, then the brand kit's dark, then its light, then brand.logoLink; a javascript: or data: link is dropped;
 *                   the trimmed file a tile asks for (logoSrc) and the size it is drawn at (logoFit)
 *   the Filter      how many filters are on (a multi choice group, a single choice group with a base, Sort never counts)
 *   Analytics       calls made in a window by who made them
 *   the greeting    Morning, Afternoon, Evening
 *   node scripts/less-clutter-test.mjs      (LC_ROOT=<copy> to read the code from a copy, for scripts/less-clutter-guard-proof.mjs) */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
/* src/ is written for the bundler, which adds the .js itself; give Node the same courtesy for relative imports. */
registerHooks({ resolve(specifier, context, next) { try { return next(specifier, context); } catch (e) { if (e?.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier)) { try { return next(`${specifier}.js`, context); } catch { /* fall through to the first error */ } } throw e; } } });
const ROOT = process.env.LC_ROOT || path.resolve(new URL('..', import.meta.url).pathname);
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const { TAB_NAV, TAB_IDS, tabOf, HOME_GROUPS, NAV, SIDE_GROUPS, sideOf, sideCount } = await load('src/shell/nav.js');
const { searchAll } = await load('src/shell/search.js');
const { withRecent, recentRecords, RECENT_MAX } = await load('src/lib/recents.js');
const { logoOf, logoSrc, logoFit } = await load('src/lib/clientLogo.js');
const { filterCount } = await load('src/ui/filterCount.js');
const { callsMade } = await load('src/lib/team.js');
const { greetingOf } = await load('src/lib/greeting.js');
const { segmentOf, firstWithRows } = await load('src/lib/segment.js');
const { ORDER_SEGS, orderInSeg } = await load('src/lib/orders.js');
const { REVIEW_SEGS, reviewSegOf } = await load('src/lib/reviews.js');
const { clientTileStatus, needsRobFirst } = await load('src/lib/clientRowPill.js');
const { dealAmount } = await load('src/lib/dealConvert.js');

let pass = 0; let fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log(`FAIL ${m}`); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

/* ── the tabs ── */
eq(TAB_NAV.map(n => n.label), ['Home', 'Pipeline', 'Clients', 'Today'], 'the four tabs, in order');
eq(TAB_IDS, ['dashboard', 'calls', 'clients', 'tasks'], 'their ids');
for (const [id, tab] of [['triage', 'calls'], ['leads', 'calls'], ['lists', 'calls'], ['deals', 'calls'], ['calendar', 'tasks'], ['planner', 'clients'], ['invoices', 'dashboard'], ['settings', 'dashboard'], ['analytics', 'dashboard'], ['notifications', 'dashboard']]) eq(tabOf(id), tab, `${id} lights ${tab}`);
const homeIds = HOME_GROUPS.flatMap(g => g.items.map(n => n.id));
eq(HOME_GROUPS.map(g => g.label || 'Settings'), ['Pipeline', 'Clients', 'Studio', 'Settings'], 'Home groups: Pipeline, Clients, Studio, then Settings');
eq(homeIds, ['analytics', 'deals', 'calendar', 'stickies', 'projects', 'invoices', 'quotes', 'planner', 'docs', 'requests', 'drafts', 'concepts', 'orders', 'reviews', 'submissions', 'landing', 'teamday', 'settings'], 'Home lists every section once, in the order of the page, Billy\'s day the last row above Settings');
/* A computer's sidebar is its own order of the same entries (the desktop job). */
eq(SIDE_GROUPS.map(g => `${g.id}: ${g.items.map(n => n.id).join(' ')}`), ['main: dashboard tasks clients calls calendar', 'work: projects planner docs', 'money: invoices quotes', 'more: deals drafts requests orders concepts reviews submissions landing analytics stickies teamday', 'system: settings'], 'the sidebar: the five, Work, Money, More with Billy\'s day last, Settings');
eq([...new Set(SIDE_GROUPS.flatMap(g => g.items.map(n => n.id)))].sort(), [...TAB_IDS, ...homeIds].sort(), 'the sidebar holds every tab and every row of Home once');
eq(['triage', 'leads', 'lists', 'deals', 'analytics', 'notifications', 'design', 'calendar'].map(sideOf), ['calls', 'calls', 'calls', 'deals', 'analytics', 'dashboard', 'settings', 'calendar'], 'the sidebar row that is lit for a screen');
eq(sideCount(SIDE_GROUPS.find(g => g.folds).items, { drafts: 2, orders: 1, deals: 3, calls: 9 }), { count: 6, late: true }, 'More adds up what waits inside it and says when some of it is late');
eq(sideCount(SIDE_GROUPS.find(g => g.folds).items, { calls: 9 }), { count: 0, late: false }, 'More says nothing when nothing waits inside it');
ok(new Set(homeIds).size === homeIds.length && !homeIds.some(id => TAB_IDS.includes(id)), 'no row is listed twice and no tab is a row');
ok(!NAV.some(n => n.id === 'more' || n.path === '/more' || n.path === '/search'), 'there is no More entry and Search is not a path');

/* ── Search: tasks ── */
const task = (id, text, due = '', done = false) => ({ id, text, due, done });
const leads = [
  { _id: 'A', business: 'Sharpless Tree', stage: 'client', checklists: [{ id: 'c1', name: 'Tasks', items: [task('t1', 'Send the proof', '2026-12-10T14:00:00.000Z'), task('t2', 'Proof the menu board', '2026-12-09T14:00:00.000Z'), task('t3', 'Send the old proof', '', true)] }] },
  { _id: 'B', business: 'Proof Bakery', stage: 'lead', phone: '2155550142', checklists: [{ id: 'c2', name: 'Tasks', items: [task('t4', 'Call back about the sign')] }] },
];
const projects = [{ _id: 'P1', leadId: 'A', checklists: [{ id: 'c3', name: 'Build', items: [task('t5', 'Upload proof files', '2026-12-08T14:00:00.000Z')] }] }, { _id: 'P2', leadId: 'GONE', checklists: [{ id: 'c4', name: 'Build', items: [task('t6', 'Proof for nobody')] }] }];
let r = searchAll('proof', leads, { projects });
eq(r.tasks.map(x => x.task.id), ['t2', 't5', 't1'], 'tasks by their words: a starting match first, then the one due soonest');
ok(!r.tasks.some(x => x.task.id === 't3'), 'a finished task is not found');
ok(!r.tasks.some(x => x.task.id === 't6'), 'a task whose record has no lead in the app is not offered (nothing to open)');
ok(r.tasks.find(x => x.task.id === 't5').project?._id === 'P1' && r.tasks.find(x => x.task.id === 't5').lead._id === 'A', 'a project task carries its project and its lead');
ok(r.tasks.every(x => x.lead && x.lead._id), 'every task hit names the lead to open');
eq(r.leads.map(x => x.lead._id), ['B'], 'the lead group still finds the business');
eq(searchAll('PROOF', leads, { projects }).tasks.length, 3, 'any case');
eq(searchAll('215555', leads, { projects }).tasks, [], 'a digit query is the phone lookup: it never searches tasks');
eq(searchAll('', leads, { projects }).tasks, [], 'an empty query finds nothing');
eq(searchAll('sign', leads, { projects, limit: 6 }).tasks.map(x => x.task.id), ['t4'], 'a word in the middle is found');
ok(searchAll('proof', leads).tasks.length === 2, 'with no projects passed, the leads\' own tasks are still found');
const many = [{ _id: 'M', business: 'Many', checklists: [{ id: 'c', name: 'T', items: Array.from({ length: 12 }, (_, i) => task(`m${i}`, `Proof ${i}`)) }] }];
eq(searchAll('proof', many).tasks.length, 6, 'at most six a group');

/* ── Recent ── */
eq(withRecent(['a', 'b', 'c'], 'b'), ['b', 'a', 'c'], 'an opened record moves to the front, once');
eq(withRecent([], 'x'), ['x'], 'the first open');
eq(withRecent(Array.from({ length: 12 }, (_, i) => `r${i}`), 'new').length, RECENT_MAX, 'the list keeps its cap');
eq(withRecent([1, 2], 2), ['2', '1'], 'ids are compared as strings');
const pool = [
  { _id: 'L1', business: 'Lead one', stage: 'lead', updatedAt: '2026-12-01T00:00:00Z' },
  { _id: 'C1', business: 'Client one', stage: 'client', updatedAt: '2026-12-02T00:00:00Z' },
  { _id: 'C2', business: 'Client two', stage: 'client', updatedAt: '2026-12-05T00:00:00Z' },
  { _id: 'C3', business: 'Client three', stage: 'client', updatedAt: '2026-11-05T00:00:00Z' },
];
const isClient = (l) => l.stage === 'client';
eq(recentRecords(pool, ['L1', 'GONE', 'C3'], isClient).map(l => l._id), ['L1', 'C3', 'C2', 'C1'], 'opened records first (a deleted one skipped), then the clients touched last');
eq(recentRecords(pool, [], isClient).map(l => l._id), ['C2', 'C1', 'C3'], 'nothing opened yet: the clients touched last');
eq(recentRecords(pool, ['C2'], isClient).filter(l => l._id === 'C2').length, 1, 'no record twice');
eq(recentRecords(pool, ['L1', 'C1', 'C2', 'C3'], isClient, 2).length, 2, 'the row keeps its cap');
eq(recentRecords([], ['x'], isClient), [], 'no records, no row');

/* ── logos ── */
eq(logoOf({ showcase: { logoUrl: 'https://cdn.example.com/a.png', brand: { logo: { dark: 'https://cdn.example.com/d.png' } } } }), 'https://cdn.example.com/a.png', 'the showcase logo first');
eq(logoOf({ showcase: { brand: { logo: { dark: 'https://cdn.example.com/d.png', light: 'https://cdn.example.com/l.png' } } } }), 'https://cdn.example.com/d.png', 'then the brand kit\'s dark logo');
eq(logoOf({ showcase: { brand: { logo: { light: 'https://cdn.example.com/l.png' } } } }), 'https://cdn.example.com/l.png', 'then its light one');
eq(logoOf({ showcase: { logoUrl: 'javascript:alert(1)', brand: { logo: { dark: 'https://cdn.example.com/d.png' } } } }), 'https://cdn.example.com/d.png', 'a javascript: logo is dropped and the next one is used');
eq(logoOf({ showcase: { logoUrl: 'javascript:alert(1)' } }), '', 'a javascript: logo alone is no logo');
eq(logoOf({ showcase: { logoUrl: 'data:text/html,<script>1</script>' } }), '', 'nor is a data: link');
eq(logoOf({}), '', 'no showcase, no logo');
eq(logoOf(null), '', 'no record, no logo');
eq(logoOf({ brand: { logoLink: 'https://cdn.example.com/link.png' } }), 'https://cdn.example.com/link.png', 'the link saved on the record\'s brand, when it is the only one');
const every = (over = {}) => ({ showcase: { logoUrl: 'https://cdn.example.com/a.png', brand: { logo: { dark: 'https://cdn.example.com/d.png', light: 'https://cdn.example.com/l.png' } }, ...over }, brand: { logoLink: 'https://cdn.example.com/link.png' } });
eq([every(), every({ logoUrl: '' }), every({ logoUrl: '', brand: { logo: { light: 'https://cdn.example.com/l.png' } } }), every({ logoUrl: '', brand: {} })].map(l => logoOf(l).split('/').pop()).join(' '), 'a.png d.png l.png link.png', 'with everything saved the order holds: the showcase, dark, light, then brand.logoLink');
eq(logoOf({ brand: { logoLink: 'data:image/png;base64,iVBORw0KGgo=' } }), '', 'a pasted data: picture in brand.logoLink is no logo');

/* The file the tile asks for: trimmed, capped and in the best format on Cloudinary, untouched anywhere else. */
const CLOUD = 'https://res.cloudinary.com/demo/image/upload/';
eq(logoSrc(`${CLOUD}v17/logos/mark.png`), `${CLOUD}e_trim/c_limit,w_480/f_auto,q_auto/v17/logos/mark.png`, 'a Cloudinary logo is asked for trimmed, 480 wide at most, in the best format');
eq(logoSrc(`${CLOUD}v17/mark.svg`), `${CLOUD}e_trim/c_limit,w_480/f_png/v17/mark.svg`, 'an SVG is asked for as a PNG');
for (const done of [`${CLOUD}c_limit,w_300/v17/mark.png`, `${CLOUD}f_auto,q_auto/v17/mark.png`, `${CLOUD}e_trim/v17/mark.png`, logoSrc(`${CLOUD}v17/mark.png`)]) eq(logoSrc(done), done, `a link that already asks for a change is left alone (${done.slice(CLOUD.length)})`);
for (const other of ['https://cdn.example.com/image/upload/v1/mark.png', '/showcase/fixtures/logo.svg', 'https://example.com/?u=https://res.cloudinary.com/demo/image/upload/v1/mark.png']) eq(logoSrc(other), other, `any other host is left alone (${other.slice(0, 40)})`);
eq([logoSrc(''), logoSrc(undefined), logoSrc(null)].join('|'), '||', 'no logo asks for nothing');

/* The size it is drawn at: one area for all, whole, with room on every side. Shares of the tile, so the tile's ratio comes back in. */
const near = (a, b, by = 0.0005) => Math.abs(a - b) < by;
const drawn = (w, h, ratio = 1) => { const f = logoFit(w, h, ratio); return { ...f, area: f.width * ratio * f.height, shape: (f.width * ratio) / f.height }; };
for (const ratio of [1, 4 / 3]) {
  const at = ratio === 1 ? 'a square tile' : 'the 4:3 tile';
  const sq = drawn(500, 500, ratio); const wide = drawn(800, 200, ratio); const tall = drawn(200, 400, ratio);
  ok(near(sq.height, 0.6) && near(sq.width * ratio, 0.6), `${at}: a square logo is 60% of its height (${sq.height.toFixed(3)})`);
  ok(near(wide.width, 0.76) && near(wide.shape, 4), `${at}: a 4:1 wordmark stops at 76% of the width and keeps its proportions (${wide.width.toFixed(3)}, ${wide.shape.toFixed(2)})`);
  ok(near(tall.height, 0.66) && near(tall.shape, 0.5), `${at}: a 1:2 mark stops at 66% of the height and keeps its proportions (${tall.height.toFixed(3)}, ${tall.shape.toFixed(2)})`);
  const mild = drawn(600, 450, ratio);
  ok(near(mild.area, sq.area) && near(mild.shape, 4 / 3), `${at}: a logo under both caps has the square's area (${mild.area.toFixed(3)} and ${sq.area.toFixed(3)})`);
  for (const [w, h, what] of [[0, 0, 'a zero'], [undefined, undefined, 'a missing'], [300, 0, 'half a']]) { const f = drawn(w, h, ratio); ok(near(f.height, 0.6) && near(f.width * ratio, 0.6), `${at}: ${what} size gets the square's box`); }
}

/* ── the Filter count ── */
const groups = [{ id: 'status', label: 'Status', options: [] }, { id: 'show', label: 'Show', single: true, base: 'all', options: [] }, { id: 'sort', label: 'Sort', single: true, options: [] }];
eq(filterCount(groups, {}), 0, 'nothing chosen');
eq(filterCount(groups, { status: ['a', 'b'] }), 2, 'every chosen option of a multi choice group');
eq(filterCount(groups, { show: 'all' }), 0, 'a single choice group on its base is not a filter');
eq(filterCount(groups, { show: 'calls' }), 1, 'off its base it is one');
eq(filterCount(groups, { sort: 'newest' }), 0, 'Sort never counts');
eq(filterCount(groups, { status: ['a'], show: 'calls', sort: 'x' }), 2, 'together');
eq(filterCount(null, null), 0, 'no groups');

/* ── calls made ── */
const from = Date.parse('2026-12-01T00:00:00Z'); const to = Date.parse('2026-12-08T00:00:00Z');
const callers = [
  { callLog: [{ at: '2026-12-02T15:00:00Z' }, { at: '2026-12-03T15:00:00Z', by: 'billy' }, { at: '2026-11-20T15:00:00Z' }] },
  { callLog: [{ at: '2026-12-07T23:59:00Z', by: 'billy' }, { at: '2026-12-08T00:00:01Z', by: 'billy' }, { at: 'nonsense' }, null] },
  { callLog: 'not a list' }, {},
];
eq(callsMade(callers, from, to), { rob: 1, billy: 2, total: 3 }, 'calls inside the window, Rob\'s and Billy\'s apart; a bad entry is skipped');
eq(callsMade([], from, to), { rob: 0, billy: 0, total: 0 }, 'no leads, no calls');

/* ── the greeting ── */
eq([0, 11, 12, 16, 17, 23].map(h => greetingOf(h, 'Rob')), ['Morning, Rob', 'Morning, Rob', 'Afternoon, Rob', 'Afternoon, Rob', 'Evening, Rob', 'Evening, Rob'], 'Morning before noon, Afternoon until five, Evening after');

/* ── a list's segment ── */
eq(firstWithRows(['draft', 'sent', 'accepted'], { draft: 0, sent: 2, accepted: 1 }), 'sent', 'a list opens on the first view with rows');
eq(firstWithRows(['draft', 'sent'], {}), 'draft', 'nothing anywhere: the first view');
eq(segmentOf('accepted', ['draft', 'sent', 'accepted'], { draft: 1 }), 'accepted', 'a view Rob picked stays, even with nothing in it');
eq(segmentOf('declined', ['draft', 'sent'], { draft: 1 }, ['declined']), 'declined', 'an extra view from the Filter sheet stays too');
eq(segmentOf('bogus', ['draft', 'sent'], { sent: 3 }), 'sent', 'a view the list does not offer falls back to the first with rows');

/* ── Print orders ── */
eq(ORDER_SEGS.map(c => c.label), ['Open', 'This week', 'Done'], 'orders: Open, This week, Done');
const nowO = Date.parse('2026-12-08T15:00:00Z');
const ord = (status, dueAt = '', extra = {}) => ({ status, dueAt, ...extra });
eq(['new', 'cut', 'delivered', 'cancelled'].map(st => orderInSeg(ord(st), 'open', nowO)), [true, true, false, false], 'Open is anything not delivered or cancelled');
eq(['delivered', 'cancelled', 'packed'].map(st => orderInSeg(ord(st), 'done', nowO)), [true, true, false], 'Done is delivered or cancelled');
ok(orderInSeg(ord('designed', '2026-12-10'), 'week', nowO) && !orderInSeg(ord('designed', '2026-12-30'), 'week', nowO) && !orderInSeg(ord('delivered', '2026-12-10'), 'week', nowO), 'This week is open and due within the week');
ok(!orderInSeg(ord('new', '', { archived: true }), 'open', nowO), 'an archived order is in no view');

/* ── Reviews ── */
eq(REVIEW_SEGS.map(c => c.label), ['To ask', 'Asked', 'Left one'], 'reviews: To ask, Asked, Left one');
eq(reviewSegOf({ reviews: { asks: [] } }), 'ask', 'never asked: To ask');
eq(reviewSegOf({ reviews: { asks: [{ result: 'sent' }] } }), 'asked', 'asked with nothing logged: Asked');
eq(reviewSegOf({ reviews: { asks: [{ result: 'sent' }, { result: 'left' }] } }), 'left', 'a review logged as left: Left one');
eq(reviewSegOf({}), 'ask', 'no reviews block at all: To ask');

/* ── the Clients grid ── */
const nowC = Date.parse('2026-12-08T15:00:00Z');
const proj = (leadId, invoices, extra = {}) => ({ _id: `P-${leadId}`, leadId, stage: 'design', kind: 'project', invoices, ...extra });
const lc = (id, extra = {}) => ({ _id: id, business: id, stage: 'client', ...extra });
const tiles = {
  late: clientTileStatus(lc('late'), [proj('late', [{ id: 'i1', label: 'Full payment', amount: 500, status: 'sent', dueAt: '2026-11-20' }])], [], nowC),
  deposit: clientTileStatus(lc('deposit'), [proj('deposit', [{ id: 'i2', label: 'Deposit', amount: 175, status: 'sent', dueAt: '2026-12-20' }])], [], nowC),
  review: clientTileStatus(lc('review'), [], [{ leadId: 'review', status: 'review' }, { leadId: 'review', status: 'review' }, { leadId: 'review', status: 'review', deleted: true }], nowC),
  care: clientTileStatus(lc('care', { retainer: { status: 'active' } }), [], [], nowC),
  none: clientTileStatus(lc('none'), [], [], nowC),
};
ok(tiles.late.tone === 'red' && /^\$500 past due$/.test(tiles.late.text) && tiles.late.needs, `late money is red and names the amount (${tiles.late.text})`);
ok(tiles.deposit.tone === 'red' && /^Deposit due, \$175$/.test(tiles.deposit.text), `a deposit owed is red (${tiles.deposit.text})`);
ok(tiles.review.tone === 'yellow' && tiles.review.text === '2 posts need approval', `posts waiting for the client are yellow, a deleted one not counted (${tiles.review.text})`);
ok(tiles.care.tone === 'green' && tiles.care.text === 'Site Care, all good' && !tiles.care.needs, 'a retainer with nothing late is green');
ok(tiles.none.tone === 'grey' && tiles.none.text === 'No project yet', 'otherwise grey');
const order = needsRobFirst([lc('none'), lc('care'), lc('review'), lc('late')], (l) => tiles[l._id]);
eq(order.map(l => l._id), ['late', 'review', 'none', 'care'], 'red first, then yellow, then the rest in the list\'s own order');

/* ── what a deal is worth ── */
eq(dealAmount({ quote: { total: 925 } }), 925, 'a quote\'s total wins');
eq(dealAmount({ packageId: 'web-essentials' }), 500, 'else the package\'s list price');
eq(dealAmount({}), 0, 'nothing chosen: 0');

console.log(`\nless-clutter-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
