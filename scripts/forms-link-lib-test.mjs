/* Forms link fix, the pure half: the next path allowlist (src/clientapp/nextPath.js) and the Send sheet's link
 * (formSendLink in src/lib/formLink.js). Portal next adds the Needs you, Posts and Alerts paths, the old planner's addresses
 * (src/clientapp/oldLinks.js) and the link a client opens their posts with (src/shared/plannerLinks.js and its mirror).
 *   node scripts/forms-link-lib-test.mjs */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

/* FORMS_ROOT reads a copy of the tree (scripts/forms-guard-proof.mjs puts a fault back in one). */
const ROOT = process.env.FORMS_ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const { safeNext, relOf, rememberNext, takeNext, NEXT_KEY } = await load('src/clientapp/nextPath.js');
const { formLink, formSendLink } = await load('src/lib/formLink.js');
const { postsPathFor } = await load('src/clientapp/oldLinks.js');
const { plannerSendLink, postsPathOf, postsAccount } = await load('src/shared/plannerLinks.js');

let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

console.log('safeNext: the allowlist');
for (const p of ['/forms/FM12b', '/forms/abc_DEF-123', `/forms/${'a'.repeat(64)}`, '/', '/project', '/money', '/files', '/you']) ok(safeNext(p) === p, `${p.slice(0, 30)} is kept`);
/* Portal next: Needs you, Alerts and Posts, plain and under one business; a business and a post are 24 lowercase hex characters. */
const BIZ = '507f1f77bcf86cd799439061'; const POST = '65a1b2c3d4e5f60718293a4b';
for (const p of ['/needs', '/alerts', '/posts', '/posts/review', '/posts/ideas', `/posts/${POST}`]) {
  ok(safeNext(p) === p, `${p} is kept`);
  ok(safeNext(`/b/${BIZ}${p}`) === `/b/${BIZ}${p}`, `and under a business`);
}
ok(safeNext('/tasks') === '/needs' && safeNext(`/b/${BIZ}/tasks`) === `/b/${BIZ}/needs`, 'the old /tasks answers /needs, plain and under a business');
for (const p of [`/b/${BIZ}`, `/b/${BIZ}/project`, `/b/${BIZ}/money`, `/b/${BIZ}/files`, `/b/${BIZ}/you`, `/b/${BIZ}/t/shop`, `/b/${BIZ}/forms/FM12b`, '/t/shop']) ok(safeNext(p) === p, `${p.replace(BIZ, ':biz')} is kept as before`);
const BAD = [
  ['a full URL', 'https://evil.example/forms/FM12b'],
  ['a protocol relative URL', '//evil.example/forms/FM12b'],
  ['a backslash host', '/\\evil.example/forms/FM12b'],
  ['a .. path', '/forms/../settings'],
  ['a .. after a form', '/forms/FM12b/../../admin'],
  ['an encoded ..', '/forms/%2e%2e'],
  ['an admin path', '/admin'],
  ['a client app path off the list', '/settings'],
  ['the planner', '/planner'],
  ['a setup link', '/c/prtlTESTtoken0123456789abcd'],
  ['a query', '/forms/FM12b?x=1'],
  ['a hash', '/forms/FM12b#x'],
  ['a trailing slash', '/forms/FM12b/'],
  ['an id too long', `/forms/${'a'.repeat(65)}`],
  ['an empty id', '/forms/'],
  ['javascript:', 'javascript:alert(1)'],
  ['no leading slash', 'forms/FM12b'],
  ['a newline', '/forms/FM12b\n'],
  ['a tab with more', '/project/x'],
  ['not a string', { toString: () => '/forms/FM12b' }],
  ['null', null],
  ['empty', ''],
  // Portal next: everything near the new paths that is not one of them.
  ['Posts with a query', '/posts?review=1'],
  ['Posts with a hash', '/posts#review'],
  ['Posts with a trailing slash', '/posts/'],
  ['Posts in capitals', '/Posts'],
  ['review in capitals', '/posts/Review'],
  ['a word that starts with posts', '/postsreview'],
  ['a Posts screen that does not exist', '/posts/calendar'],
  ['a 23 character post id', `/posts/${POST.slice(1)}`],
  ['a 25 character post id', `/posts/${POST}a`],
  ['a post id in capitals', `/posts/${POST.toUpperCase()}`],
  ['a post id with a letter past f', `/posts/g${POST.slice(1)}`],
  ['a post with more after it', `/posts/${POST}/edit`],
  ['a post with a trailing slash', `/posts/${POST}/`],
  ['a post with a query', `/posts/${POST}?x=1`],
  ['review with more after it', '/posts/review/1'],
  ['ideas with a trailing slash', '/posts/ideas/'],
  ['a .. in Posts', '/posts/../admin'],
  ['a .. after a post', `/posts/${POST}/..`],
  ['an encoded slash in Posts', '/posts%2Freview'],
  ['an encoded .. in Posts', '/posts/%2e%2e'],
  ['a double slash in Posts', '/posts//review'],
  ['Posts after a double slash', '//posts'],
  ['Posts on another host', 'https://evil.example/posts'],
  ['a host that ends in posts', '//evil.example/posts'],
  ['a backslash before posts', '/\\posts'],
  ['a newline after Posts', '/posts\n'],
  ['a space after Posts', '/posts '],
  ['a space before Posts', ' /posts'],
  ['Posts with no leading slash', 'posts'],
  ['Needs you with a trailing slash', '/needs/'],
  ['Needs you with more', '/needs/1'],
  ['Needs you in capitals', '/Needs'],
  ['the old tasks with a query', '/tasks?biz=1'],
  ['the old tasks with a trailing slash', '/tasks/'],
  ['Alerts with more', '/alerts/on'],
  ['Alerts in the singular', '/alert'],
  ['a 23 character business', `/b/${BIZ.slice(1)}/posts`],
  ['a 25 character business', `/b/${BIZ}0/posts`],
  ['a business in capitals', `/b/${BIZ.toUpperCase()}/posts`.replace(/\d/g, 'A')],
  ['a business that is not an id, Needs you', '/b/kims-cafe/needs'],
  ['a business that is not an id, the old tasks', '/b/kims-cafe/tasks'],
  ['no business', '/b//posts'],
  ['a business twice', `/b/${BIZ}/b/${BIZ}/posts`],
  ['a business and a .. to Posts', `/b/${BIZ}/../posts`],
  ['a business with a trailing slash', `/b/${BIZ}/posts/`],
  ['a business and a query', `/b/${BIZ}/posts?post=${POST}`],
  ['the old planner under a business', `/b/${BIZ}/planner`],
  ['the old planner with its query', '/planner?review=1'],
  ['the old planner with a token', '/planner/plnrTESTtoken0123456789abcdEF'],
  ['a list holding a good path', ['/posts']],
  ['a number', 7],
];
for (const [name, p] of BAD) ok(safeNext(p) === '', `${name} is dropped`);
ok(BAD.length >= 40 && new Set(BAD.map(b => String(b[1]))).size === BAD.length, `${BAD.length} bad values, no two the same`);

console.log('relOf: the app path under APP_BASE');
ok(relOf('/app/forms/FM12b', '/app') === '/forms/FM12b', 'under /app on localhost');
ok(relOf('/app', '/app') === '/' && relOf('/app/', '/app') === '/', 'the base itself is Home');
ok(relOf('/forms/FM12b', '') === '/forms/FM12b', 'the app host has no base');
ok(relOf('/admin/x', '/app') === '' && relOf('/apple', '/app') === '', 'a path outside the app is nothing');

console.log('remember and take');
{
  const s = mem();
  rememberNext('/forms/FM12b', s);
  ok(s.getItem(NEXT_KEY) === '/forms/FM12b', 'a form path is kept');
  ok(takeNext(s) === '/forms/FM12b' && s.getItem(NEXT_KEY) === null, 'taken once, then cleared');
  ok(takeNext(s) === '', 'a second take is nothing');
  rememberNext('/forms/FM12b', s); rememberNext('/settings', s);
  ok(s.getItem(NEXT_KEY) === null, 'a path off the list clears what was kept (sign out from Settings)');
  rememberNext('https://evil.example/', s);
  ok(s.getItem(NEXT_KEY) === null, 'a URL is never written');
  s.setItem(NEXT_KEY, '//evil.example/x');
  ok(takeNext(s) === '' && s.getItem(NEXT_KEY) === null, 'a URL put in storage by hand is dropped on the way out, and cleared');
  const broken = { getItem() { throw new Error('off'); }, setItem() { throw new Error('off'); }, removeItem() { throw new Error('off'); } };
  let threw = false; try { rememberNext('/forms/a', broken); ok(takeNext(broken) === '', 'storage off: nothing kept, Home after sign in'); } catch { threw = true; }
  ok(!threw, 'storage off never throws');
}

console.log('formSendLink: the Send sheet\'s link');
{
  const TOKEN = 'setupTESTtoken0123456789';
  const withCode = { portal: { token: TOKEN, code: { set: true, setAt: '2026-12-01' } } };
  const noCode = { portal: { token: TOKEN, code: { set: false } } };
  const neverSet = { portal: { token: TOKEN } };
  const noToken = { portal: { code: { set: false } } };
  const badToken = { portal: { token: 'short', code: { set: false } } };
  let r = formSendLink(withCode, 'FM12b');
  ok(r.url === 'https://app.visualizeclients.com/forms/FM12b' && !r.setup && !r.noApp && !r.url.includes(TOKEN), 'a code set: the plain form link, no token in it');
  r = formSendLink(noCode, 'FM12b');
  ok(r.url === `https://app.visualizeclients.com/c/${TOKEN}?next=%2Fforms%2FFM12b` && r.setup, 'no code yet: the setup link with the form as its next path');
  ok(safeNext(decodeURIComponent(new URL(r.url).searchParams.get('next'))) === '/forms/FM12b', 'and that next passes the app\'s own allowlist');
  ok(formSendLink(neverSet, 'FM12b').setup, 'a record with no code status at all is no code');
  r = formSendLink(noToken, 'FM12b');
  ok(r.url === formLink('FM12b') && r.noApp && !r.setup, 'no setup link to send: the plain link and the no app line');
  ok(formSendLink(badToken, 'FM12b').noApp, 'a token off the pattern is no setup link');
  ok(formSendLink(noCode, '../x').noApp && !formSendLink(noCode, '../x').url.includes('next='), 'a form id off the pattern never rides as a next path');
  ok(formSendLink({ portal: { token: TOKEN, code: { hash: 'h', salt: 's' } } }, 'FM12b').url === formLink('FM12b'), 'the server shape (a hash) counts as a code set');
  ok(formSendLink(null, 'FM12b').noApp, 'no lead loaded yet: the plain link');
  // The portal builder: a business linked under another client signs in with that client's code.
  const homeLead = { _id: 'H1', portal: { token: TOKEN, code: { set: false } } };
  const biz = { _id: 'B2', portal: { homeId: 'H1' } };
  r = formSendLink(biz, 'FM12b', homeLead);
  ok(r.setup && r.url === `https://app.visualizeclients.com/c/${TOKEN}?next=%2Fb%2FB2%2Fforms%2FFM12b`, 'a linked business: the home\'s setup link, its form under /b/ as the next path');
  ok(safeNext(decodeURIComponent(new URL(r.url).searchParams.get('next'))) === '/b/B2/forms/FM12b', 'and that next passes the allowlist');
  r = formSendLink(biz, 'FM12b', { ...homeLead, portal: { ...homeLead.portal, code: { set: true } } });
  ok(r.url === 'https://app.visualizeclients.com/b/B2/forms/FM12b' && !r.setup && !r.url.includes(TOKEN), 'the home has a code: the plain /b/ link, no token');
  ok(formSendLink(biz, 'FM12b', null).noApp && formSendLink(biz, 'FM12b', { _id: 'OTHER', portal: { token: TOKEN } }).noApp, 'no home, or a home that is not this business\'s: no setup link');
  ok(!formSendLink(biz, 'FM12b', homeLead).url.includes('/forms/FM12b?') , 'the business\'s own token is never used');
}

console.log('postsPathFor: the old planner\'s addresses');
{
  const TOK = 'plnrTESTtoken0123456789abcdEF';
  const CASES = [
    ['/planner', '', '/posts'], ['/planner/', '', '/posts'], ['/planner', '?', '/posts'],
    ['/planner', '?tab=home', '/posts'], ['/planner', '?tab=plan', '/posts'], ['/planner', '?tab=posts', '/posts'], ['/planner', '?tab=calendar', '/posts'], ['/planner', '?tab=calendar&day=2026-12-24', '/posts'],
    ['/planner', '?tab=ads', '/posts'], ['/planner', '?tab=calendar&seg=ads', '/posts'], ['/planner', '?from=portal', '/posts'],
    ['/planner', '?review=1', '/posts/review'], ['/planner', `?review=1&at=${POST}`, '/posts/review'], ['/planner', `?tab=plan&review=1`, '/posts/review'],
    ['/planner', `?post=${POST}`, `/posts/${POST}`], ['/planner', `?tab=calendar&post=${POST}`, `/posts/${POST}`], ['/planner', `?from=portal&post=${POST}`, `/posts/${POST}`],
    ['/planner', '?tab=ideas', '/posts/ideas'], ['/planner', '?ideas=1', '/posts/ideas'],
    // The order the old page read them in: the review, then the post, then the ideas.
    ['/planner', `?review=1&post=${POST}&ideas=1`, '/posts/review'], ['/planner', `?ideas=1&post=${POST}`, `/posts/${POST}`],
  ];
  for (const [p, q, want] of CASES) ok(postsPathFor(p, q) === want, `${p}${q.replace(POST, ':id')} opens ${want.replace(POST, ':id')}`);
  for (const [p, q, want] of CASES) if (p === '/planner') ok(postsPathFor(`/planner/${TOK}`, q) === want, `and /planner/:token${q.replace(POST, ':id')} the same, after the door`);
  ok(postsPathFor(`/planner/${TOK}/`, '?review=1') === '/posts/review', 'a trailing slash after the token changes nothing');
  const JUNK = ['?review=0', '?review=yes', '?review=1x', `?post=${POST.slice(1)}`, `?post=${POST}0`, `?post=${POST.toUpperCase()}`, '?post=../../admin', '?post=%2F%2Fevil.example', '?post=', '?post=review', '?post=javascript:alert(1)', '?tab=nope', '?tab=IDEAS', '?tab=/posts/ideas', '?ideas=0', '?next=/admin', '?%', '#review=1', '?tab[]=ideas', '?__proto__=1'];
  ok(JUNK.every(q => postsPathFor('/planner', q) === '/posts'), `junk in the query is Posts itself (${JUNK.length} of them)`);
  ok(postsPathFor('/planner', undefined) === '/posts' && postsPathFor('/planner', null) === '/posts' && postsPathFor('/planner', { review: 1 }) === '/posts', 'no query, or one that is not a string, is Posts itself');
  const NOT = ['/', '/posts', '/posts/review', '/planners', '/Planner', '/planner/a/b', '/planner//', '/plannerx?review=1', 'planner', '//planner', '/b/x/planner', '/c/abc', '/forms/planner', '/planner\n', '/planner?review=1', '', null, undefined, 7, {}];
  ok(NOT.every(p => postsPathFor(p, '?review=1') === null), `anything that is not an old planner address is null (${NOT.length} of them)`);
  ok([...CASES.map(([p, q]) => postsPathFor(p, q)), ...JUNK.map(q => postsPathFor('/planner', q))].every(p => safeNext(p) === p), 'and every answer passes the allowlist, so it survives sign in');
}

console.log('plannerSendLink: the link a client opens their posts with');
{
  const src = fs.readFileSync(path.join(ROOT, 'src/shared/plannerLinks.js')); const api = fs.readFileSync(path.join(ROOT, 'api/_lib/plannerLinks.js'));
  ok(src.equals(api), 'api/_lib/plannerLinks.js is src/shared/plannerLinks.js byte for byte');
  const A = 'https://app.visualizeclients.com';
  const PORTAL = 'prtlTESTtoken0123456789ab'; const PLAN = 'plnrTESTtoken0123456789ab'; const HOMETOK = 'homeTESTtoken0123456789ab';
  const planner = { enabled: true, token: PLAN };
  const nextOf = (url) => new URL(url).searchParams.get('next');
  const HOME = '507f1f77bcf86cd799439060';
  const lead = (over = {}) => ({ _id: BIZ, planner, ...over });
  let r = plannerSendLink(lead({ portal: { token: PORTAL } }));
  ok(r.url === `${A}/c/${PORTAL}?next=%2Fposts` && r.setup && r.inApp && safeNext(nextOf(r.url)) === '/posts', 'a portal and no code yet: their setup link, then Posts');
  r = plannerSendLink(lead({ portal: { token: PORTAL, code: { set: true } } }));
  ok(r.url === `${A}/posts` && !r.setup && r.inApp, 'a portal and a code: Posts, with no token');
  ok(plannerSendLink(lead({ portal: { token: PORTAL, code: { hash: 'h', salt: 's' } } })).url === `${A}/posts`, 'the server shape (a hash) counts as a code set');
  r = plannerSendLink(lead());
  ok(r.url === `${A}/planner/${PLAN}` && r.setup && !r.inApp, 'no portal: today\'s address, the planner\'s own setup link');
  r = plannerSendLink(lead({ portal: { code: { set: true } } }));
  ok(r.url === `${A}/planner` && !r.setup && !r.inApp, 'no portal and a code: the planner, no token');
  ok(plannerSendLink(lead({ portal: { token: 'short' } })).url === `${A}/planner/${PLAN}`, 'a portal token off the pattern is no portal');
  ok([lead({ planner: { enabled: false, token: PLAN }, portal: { token: PORTAL } }), lead({ planner: { enabled: true }, portal: { token: PORTAL } }), lead({ planner: undefined, portal: { token: PORTAL } }), null, undefined].every(l => plannerSendLink(l).url === ''), 'a planner that is off, or has no link yet, or no lead at all: no link');
  const off = { modules: { planner: 'off' } };
  ok(plannerSendLink(lead({ portal: { token: PORTAL, ...off } })).url === '' && plannerSendLink(lead({ portal: { token: PORTAL, code: { set: true }, ...off } })).url === '', 'a planner switched off on their portal has no link, since its door answers as if it were not there');
  ok(plannerSendLink(lead({ portal: off })).url === `${A}/planner/${PLAN}`, 'and with no portal that switch means nothing');
  // A business linked under another client signs in with that client's code.
  const linked = lead({ portal: { homeId: HOME, shown: true } });
  const home = (over = {}) => ({ _id: HOME, portal: { token: HOMETOK, ...over } });
  r = plannerSendLink(linked, home());
  ok(r.url === `${A}/c/${HOMETOK}?next=%2Fb%2F${BIZ}%2Fposts` && r.setup && r.inApp && safeNext(nextOf(r.url)) === `/b/${BIZ}/posts`, 'a linked business: its home\'s setup link, then its own Posts');
  r = plannerSendLink(linked, home({ code: { set: true } }));
  ok(r.url === `${A}/b/${BIZ}/posts` && !r.setup && !r.url.includes(HOMETOK) && !r.url.includes(PLAN), 'and with the home\'s code set: /b/:biz/posts, no token of either');
  ok([null, undefined, { ...home(), _id: 'someone-else' }, { _id: HOME, portal: {} }, { _id: HOME }].every(h => plannerSendLink(linked, h).url === ''), 'no home, someone else\'s record, or a home with no portal: no link, never the business\'s own token');
  ok([false, undefined, 'true', 1].every(shown => plannerSendLink(lead({ portal: { homeId: HOME, shown } }), home()).url === ''), 'a business that is not shown in the app has nothing to open');
  ok(plannerSendLink(lead({ portal: { homeId: HOME, shown: true, token: PORTAL } }), null).url === '', 'a linked business never falls back to a token of its own');
  ok(plannerSendLink(lead({ portal: { homeId: HOME, shown: true, ...off } }), home()).url === '', 'nor a linked one switched off on its own portal');
  ok(postsPathOf(linked) === `/b/${BIZ}/posts` && postsPathOf(lead()) === '/posts', 'postsPathOf names the screen');
  ok(postsAccount(linked, home())?._id === HOME && postsAccount(lead({ portal: { token: PORTAL } }))?._id === BIZ && postsAccount(lead()) === null && postsAccount(linked, null) === null, 'postsAccount is who signs in, or nobody when no portal shows the posts');
  const page = fs.readFileSync(path.join(ROOT, 'src/pages/AdminPlanner.jsx'), 'utf8'); const copy = fs.readFileSync(path.join(ROOT, 'src/shared/copy.js'), 'utf8');
  ok(/plannerSendLink\(/.test(page) && !/\/planner\/\$\{token\}/.test(page), 'the CRM\'s planner page sends that link and builds none of its own');
  ok(copy.includes("noPortal: 'Turn the portal on so this shows inside their app.'") && /draft\.enabled && !account && <p className="pl-note pl-noportal">\{noPortalLine\}<\/p>/.test(page) && /const noPortalLine = hidden \? '[^']+' : COPY\.planner\.board\.noPortal;/.test(page), 'and Setup says one line when the planner is on and no portal shows it');
  /* A hidden business has a portal that is on: asking the page's own question, would it show if it were shown, tells the two apart. */
  const asShown = (l) => ({ ...l, portal: { ...l.portal, shown: true } }); const tucked = lead({ portal: { homeId: HOME, shown: false } });
  ok(page.includes('const hidden = !account && !!postsAccount({ ...lead, portal: { ...lead.portal, shown: true } }, home);') && /hidden from their app\. Show it under Business details/.test(page), 'a business only hidden from the app is told to show it, not to turn a portal on that is on already');
  ok(postsAccount(tucked, home()) === null && postsAccount(asShown(tucked), home())?._id === HOME && [[lead(), null], [tucked, null], [tucked, { _id: HOME, portal: {} }]].every(([l, h]) => postsAccount(asShown(l), h) === null), 'and only that one: no portal, no home or a home with no portal is still told to turn it on');
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
