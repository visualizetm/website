/* Forms link fix, the pure half: the next path allowlist (src/clientapp/nextPath.js) and the Send sheet's link
 * (formSendLink in src/components/forms/BuilderSection.jsx's sibling src/lib/formSendLink.js).
 *   node scripts/forms-link-lib-test.mjs */
import { safeNext, relOf, rememberNext, takeNext, NEXT_KEY } from '../src/clientapp/nextPath.js';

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

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
