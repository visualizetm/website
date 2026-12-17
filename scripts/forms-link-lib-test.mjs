/* Forms link fix, the pure half: the next path allowlist (src/clientapp/nextPath.js) and the Send sheet's link
 * (formSendLink in src/lib/formLink.js).
 *   node scripts/forms-link-lib-test.mjs */
import path from 'path';
import { pathToFileURL } from 'url';

/* FORMS_ROOT reads a copy of the tree (scripts/forms-guard-proof.mjs puts a fault back in one). */
const ROOT = process.env.FORMS_ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const { safeNext, relOf, rememberNext, takeNext, NEXT_KEY } = await load('src/clientapp/nextPath.js');
const { formLink, formSendLink } = await load('src/lib/formLink.js');

let passes = 0; let fails = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

console.log('safeNext: the allowlist');
for (const p of ['/forms/FM12b', '/forms/abc_DEF-123', `/forms/${'a'.repeat(64)}`, '/', '/project', '/money', '/files', '/you']) ok(safeNext(p) === p, `${p.slice(0, 30)} is kept`);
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
];
for (const [name, p] of BAD) ok(safeNext(p) === '', `${name} is dropped`);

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

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
