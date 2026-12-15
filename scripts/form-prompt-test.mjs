/* Custom forms, the Requests screens' pure half (src/lib/formRequests.js) and Copy as prompt (src/lib/formPrompt.js):
 *   the views and their counts (Open is everything not done), the search across every view, the order (Urgent, Soon, Whenever,
 *   the oldest first; Done newest first), the Filter sheet's groups and names, the meta line, the Open requests card (nothing
 *   for a client who never sent one), the ask name and label, image files, a local status change; then the prompt's exact
 *   markdown for a fixture: the business, the site through safeHref, each open request with page, priority, text and file
 *   links, Rob's question and their answer, and never a task id, a response id, a stamp, a done request or an em dash.
 * Run: node scripts/form-prompt-test.mjs (FORMS_SRC=<dir> reads src from a copy, for a guard proof) */
import path from 'path';
import { pathToFileURL } from 'url';
const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const srcRoot = process.env.FORMS_SRC ? path.resolve(process.env.FORMS_SRC) : path.join(repoRoot, 'src');
const src = (rel) => import(pathToFileURL(path.join(srcRoot, rel)).href);
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };
const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); if (!s) console.log(`  got:  ${JSON.stringify(a)}\n  want: ${JSON.stringify(b)}`); ok(s, m); };
const R = await src('lib/formRequests.js');
const P = await src('lib/formPrompt.js');

const CLOUD = 'https://res.cloudinary.com/demo/image/upload/v1/fixture-shot.jpg';
const base = { responseId: 'FR11a', formId: 'FM11a', formTitle: 'Website change request', leadId: 'L11', business: 'Business 11', firstName: 'Maria', submittedAt: '2026-12-10T15:00:00.000Z', question: '', answer: '', askedAt: '', answeredAt: '', doneAt: '', updatedAt: '2026-12-11T15:00:00.000Z' };
const rq = (id, extra) => ({ ...base, id, taskId: `fr${id}`, title: '', page: '', priority: 'normal', text: '', files: [], status: 'new', createdAt: '2026-12-10T15:00:00.000Z', ...extra });
const rows = [
  rq('q111', { title: 'Swap the hero photo for the new van', page: 'Home page', priority: 'high', status: 'new', text: 'Swap the hero photo for the new van. Please make it match the new van photos.', files: [CLOUD, 'javascript:alert(1)'], createdAt: '2026-12-10T16:00:00.000Z' }),
  rq('q112', { title: 'Update the opening hours', page: 'Contact page', priority: 'normal', status: 'working', text: 'We open at 8 now \u2014 not 9.', createdAt: '2026-12-09T16:00:00.000Z' }),
  rq('q113', { title: 'Fix the map on the footer', page: 'Contact page', priority: 'low', status: 'need_info', text: 'The pin is in the wrong town.', question: 'Which address should the map show?', askedAt: '2026-12-12T15:00:00.000Z' }),
  rq('q114', { title: 'Make the phone number bigger', page: 'Home page', priority: 'normal', status: 'done', doneAt: '2026-12-12T18:00:00.000Z' }),
  rq('q115', { title: 'Add the new logo', page: 'About page', priority: 'normal', status: 'working', text: 'Use the round one.', question: 'The round one in navy or in white?', answer: 'Navy, please.', createdAt: '2026-12-11T16:00:00.000Z' }),
  rq('q116', { title: 'Old banner', page: '', priority: 'low', status: 'done', doneAt: '2026-12-13T18:00:00.000Z' }),
];

/* 1. views and counts */
eq(R.REQUEST_VIEWS.map(v => v.label), ['Open', 'All', 'Done'], 'three views: Open, All, Done');
eq(R.viewCounts(rows), { open: 4, all: 6, done: 2 }, 'counts: Open is everything not done');
eq(R.viewCounts([]), { open: 0, all: 0, done: 0 }, 'counts on nothing');
ok(R.inView(rows[2], 'open') && !R.inView(rows[3], 'open') && R.inView(rows[3], 'done') && R.inView(rows[0], 'all'), 'inView');
ok(R.isOpenRequest({ status: undefined }), 'a request with no status is open (New)');
eq(R.statusLabel(rows[2]), 'Need more info', 'the status label from REQUEST_STATUS_LABEL');
eq(R.priorityLabel(rows[0]), 'Urgent', 'the priority label from PRIORITY_LABEL');
eq(R.priorityLabel({ priority: 'bogus' }), 'Soon', 'an unknown priority reads as Soon (normal)');

/* 2. order */
eq(R.filterRequests(rows, { view: 'open' }).map(r => r.id), ['q111', 'q112', 'q115', 'q113'], 'open: Urgent first, then Soon oldest first, then Whenever');
eq(R.filterRequests(rows, { view: 'done' }).map(r => r.id), ['q116', 'q114'], 'done: newest done first');
eq(R.filterRequests(rows, { view: 'all' }).map(r => r.id), ['q111', 'q112', 'q115', 'q113', 'q116', 'q114'], 'all: the open ones, then the done ones');
eq(R.sortRequests(rows).length, rows.length, 'sort keeps every row');
ok(rows[0].id === 'q111' && rows[5].id === 'q116', 'sort does not touch the array it was given');

/* 3. search and filters */
eq(R.filterRequests(rows, { view: 'all', q: 'contact' }).map(r => r.id), ['q112', 'q113'], 'search by page');
eq(R.filterRequests(rows, { view: 'all', q: 'wrong town' }).map(r => r.id), ['q113'], 'search by what they wrote, every word');
eq(R.filterRequests(rows, { view: 'all', q: 'business 11 banner' }).map(r => r.id), ['q116'], 'search by business and title');
eq(R.filterRequests(rows, { view: 'all', q: 'website change' }).length, 6, 'search by the form title');
eq(R.filterRequests(rows, { view: 'open', priority: 'low' }).map(r => r.id), ['q113'], 'priority filter');
eq(R.filterRequests(rows, { view: 'all', status: 'working' }).map(r => r.id), ['q112', 'q115'], 'status filter');
eq(R.filterRequests(rows, { view: 'all', leadId: 'L99' }).length, 0, 'client filter');
const g = R.requestFilterGroups(rows, { view: 'open', forClient: true });
eq(g.map(x => x.id), ['priority', 'status'], 'a client\'s Filter: priority and status, no client group');
eq(g[1].options.map(o => o.id), ['', 'new', 'working', 'need_info'], 'Open\'s status options leave Done out');
eq(g[0].options.map(o => o.count), [4, 1, 2, 1], 'the priority counts are the view\'s');
eq(R.requestFilterGroups(rows, { view: 'done', forClient: true }).map(x => x.id), ['priority'], 'Done has one status, so no status group');
const two = [...rows, rq('z1', { leadId: 'L12', business: 'Business 12', title: 'Hello' })];
eq(R.requestFilterGroups(two, { view: 'open' }).map(x => x.id), ['priority', 'status', 'client'], 'every client\'s list adds the client group');
eq(R.requestFilterGroups(rows, { view: 'open' }).map(x => x.id), ['priority', 'status'], 'one client only: no client group');
eq(R.filterNames({ priority: 'high', status: 'need_info', leadId: 'L11' }, rows), ['Urgent', 'Need more info', 'Business 11'], 'the filters NoResults names');

/* 4. lines */
eq(R.rowMeta(rows[0], { forClient: true }), 'Home page · Website change request', 'a client\'s row: the page and the form');
eq(R.rowMeta(rows[0]), 'Business 11 · Home page · Website change request', 'every client\'s row: the business first');
eq(R.rowMeta(rows[5], { forClient: true }), 'Website change request', 'no page: the form only');
eq(R.requestTitleOf({ title: ' ', page: 'Home page' }), 'Home page', 'a blank title falls back to the page');
eq(R.requestTitleOf({}), 'A change', 'never a blank title');
eq(R.metaLine(rows, 'Maria'), '4 open, 1 waiting on Maria', 'the meta line');
eq(R.metaLine(rows), '4 open, 1 waiting on a client', 'every client\'s meta line: a client');
eq(R.metaLine([rows[2], { ...rows[2], id: 'x' }]), '2 open, 2 waiting on clients', 'every client\'s meta line: clients');
eq(R.metaLine([rows[3]], 'Maria'), 'No open requests, 1 done', 'the meta line with nothing open');
eq(R.askName(rows[0]), 'Maria', 'ask name: the first name');
eq(R.askName({ business: 'Shop' }, { askFor: 'Jo Smith' }), 'Jo', 'ask name: the lead\'s askFor');
eq(R.askName({ business: 'Shop' }), 'Shop', 'ask name: the business');
eq(R.askLabel('Maria'), 'Ask Maria', 'Ask {first name}');
ok(R.hasAnswer(rows[4]) && !R.hasAnswer(rows[2]), 'hasAnswer');

/* 5. the Open requests card */
eq(R.openCardOf([], 'Maria'), null, 'a client who never sent a request: the card renders nothing');
eq(R.openCardOf(rows, 'Maria'), { open: 4, waiting: 1, line: '4 open requests', sub: '1 waiting on Maria' }, 'the card: the count and waiting on');
eq(R.openCardOf([rows[0]], 'Maria'), { open: 1, waiting: 0, line: '1 open request', sub: 'Nothing waiting on them' }, 'one open, none waiting');
eq(R.openCardOf([rows[3], rows[5]], ''), { open: 0, waiting: 0, line: 'No open requests', sub: '2 done' }, 'all done: one line');

/* 6. files, status */
ok(R.isImageUrl(CLOUD) && R.isImageUrl('https://x.test/a.PNG?w=2') && !R.isImageUrl('https://x.test/brief.pdf'), 'image files draw as thumbnails, others as links');
eq(R.fileName('https://x.test/f/My%20brief.pdf?x=1'), 'My brief.pdf', 'a file\'s name');
eq(R.STATUS_BUTTONS.map(b => b.label), ['New', 'Working on it', 'Need more info', 'Done'], 'the four status buttons');
const asked = R.withStatus(rows[0], 'need_info', { question: 'Which van?', now: Date.parse('2026-12-14T12:00:00Z') });
ok(asked.status === 'need_info' && asked.question === 'Which van?' && asked.answer === '' && asked.doneAt === '', 'need_info carries the question and clears an old answer');
ok(R.withStatus(rows[0], 'done', { now: 0 }).doneAt === '1970-01-01T00:00:00.000Z', 'done stamps doneAt');
ok(R.withStatus(rows[3], 'working').doneAt === '', 'reopened clears doneAt');
ok(R.leadHasTask({ checklists: [{ items: [{ id: 'frq111' }] }] }, 'frq111') && !R.leadHasTask({ checklists: [] }, 'frq111') && !R.leadHasTask(null, 'frq111') && !R.leadHasTask({ checklists: [{ items: [{ id: '' }] }] }, ''), 'leadHasTask');

/* 7. Copy as prompt: the exact markdown */
const lead = { _id: 'L11', business: 'Business 11', links: { website: 'https://business11.example/' } };
const want = [
  '# Business 11: open requests',
  '',
  'Site: https://business11.example/',
  '',
  '4 open requests, the most urgent first.',
  '',
  '## 1. Swap the hero photo for the new van',
  '',
  '- Page: Home page',
  '- Priority: Urgent',
  '',
  'Swap the hero photo for the new van. Please make it match the new van photos.',
  '',
  'Files:',
  `- ${CLOUD}`,
  '',
  '## 2. Update the opening hours',
  '',
  '- Page: Contact page',
  '- Priority: Soon',
  '',
  'We open at 8 now, not 9.',
  '',
  '## 3. Add the new logo',
  '',
  '- Page: About page',
  '- Priority: Soon',
  '',
  'Use the round one.',
  '',
  'Rob asked: The round one in navy or in white?',
  'Maria answered: Navy, please.',
  '',
  '## 4. Fix the map on the footer',
  '',
  '- Page: Contact page',
  '- Priority: Whenever',
  '',
  'The pin is in the wrong town.',
  '',
  'Rob asked: Which address should the map show?',
  'Maria has not answered yet.',
].join('\n');
const md = P.requestsPrompt(P.promptGroups(rows, [lead]));
eq(md, want, 'the exact markdown for the fixture');
ok(!/\u2014/.test(md), 'no em dash, even from the client\'s own words');
ok(!/frq1|FR11a|FM11a|q11\d|2026-12|need_info|javascript:/.test(md), 'no task id, response id, form id, request id, stamp, status code or unsafe link');
ok(!/Make the phone number bigger|Old banner/.test(md), 'done requests stay out');
eq(P.clientPrompt({ business: 'Shop', requests: [rows[3]] }), '', 'nothing open: an empty prompt');
eq(P.requestsPrompt([]), '', 'no groups: an empty prompt');
ok(P.clientPrompt({ business: 'Shop', website: 'javascript:alert(1)', requests: [rows[0]] }).includes('Site: not on the record'), 'an unsafe site never lands in the prompt');
ok(P.clientPrompt({ business: 'Shop', website: '/relative', requests: [rows[0]] }).includes('Site: not on the record'), 'a relative path is not a site');
eq(P.siteOf({ socials: { website: 'http://old.example' } }), 'http://old.example', 'the site falls back to socials.website');
eq(P.siteOf({ links: { website: 'ftp://x' }, socials: { website: 'https://y.example' } }), 'https://y.example', 'an unsafe links.website falls through');
const both = P.requestsPrompt(P.promptGroups(two, [lead]));
ok(both.indexOf('# Business 11') === 0 && both.includes('\n\n---\n\n# Business 12: open requests') && both.includes('Site: not on the record'), 'every client\'s prompt: one block per client, a rule between');
ok(P.clientPrompt({ business: 'Shop', requests: [rq('x', { title: 'A', text: 'one\n\n\n\ntwo  \nthree' })] }).includes('one\n\ntwo\nthree'), 'their text keeps its lines, never three blank ones');

console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
