/* Headers test (preview frame fix, docs/PREVIEW-EXACT-DECISIONS.md, decision 13): vercel.json's header rules read the way the
 * platform reads them. `vite preview` applies none of them, so no browser test could see the admin host refusing to frame its
 * own preview; this resolves every rule (the source as a path-to-regexp pattern, has and missing on the host) for a request and
 * asserts what comes back:
 *   1. the preview (/preview/... and /admin/preview/... on the admin host, ?bare=1 or not) gets X-Frame-Options SAMEORIGIN and
 *      a CSP whose frame-ancestors is 'self';
 *   2. every other path (/, /clients, /c/x, /planner/x, /app, the admin home, every /api/ path vercel.json rewrites) on every
 *      host, and the preview paths on any host but the admin's, get DENY and frame-ancestors 'none';
 *   3. the preview CSP equals the admin catch-all's on every other directive, the pinned script hash included;
 *   4. no two rules that fire on one request set the same header, so the answer never rests on which of two overlapping rules
 *      the platform lets win.
 * VERCEL_JSON=<path> reads another copy (scripts/headers-guard-proof.mjs). Exit 1 on any failure. */
import { readFileSync } from 'node:fs';

const file = process.env.VERCEL_JSON || new URL('../vercel.json', import.meta.url);
const vj = JSON.parse(readFileSync(file, 'utf8'));
const rules = vj.headers || [];
let pass = 0; let failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log(`  FAIL ${m}`); } };

/* A source as the platform reads it (path-to-regexp): a (...) group is a regex, :name one segment, :name* the rest, anything
 * else literal. */
function reFor(src) {
  let out = ''; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '(') {
      let depth = 0; let j = i;
      for (; j < src.length; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; }
      out += src.slice(i, j + 1); i = j + 1;
    } else if (ch === ':') {
      const m = /^:([A-Za-z0-9_]+)([*+?]?)/.exec(src.slice(i));
      out += m[2] === '*' ? '(.*)' : m[2] === '+' ? '(.+)' : m[2] === '?' ? '([^/]*)' : '([^/]+)'; i += m[0].length;
    } else { out += ch.replace(/[.*+?^${}|[\]\\]/g, '\\$&'); i++; }
  }
  return new RegExp(`^${out}$`);
}
const conds = (r, kind) => (Array.isArray(r[kind]) ? r[kind] : []);
const condHolds = (c, req) => (c.type === 'host' ? (c.value === undefined ? !!req.host : c.value === req.host)
  : c.type === 'query' ? (c.value === undefined ? req.query.has(c.key) : req.query.get(c.key) === c.value) : false);
/* Every rule that fires on a request (host and path; the query only for has/missing), in file order. */
function firing(host, url) {
  const u = new URL(url, 'http://x');
  const req = { host, path: u.pathname, query: u.searchParams };
  return rules.filter(r => reFor(r.source).test(req.path) && conds(r, 'has').every(c => condHolds(c, req)) && !conds(r, 'missing').some(c => condHolds(c, req)));
}
function resolve(host, url) {
  const got = {}; const setters = {};
  for (const r of firing(host, url)) for (const h of r.headers || []) {
    const k = h.key.toLowerCase();
    (setters[k] = setters[k] || []).push(r.source);
    got[k] = h.value; // later wins, the usual reading; check 4 makes the order moot
  }
  return { got, setters };
}
const directives = (csp) => Object.fromEntries(String(csp || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const [k, ...v] = s.split(/\s+/); return [k, v.join(' ')]; }));
const frameAnc = (csp) => directives(csp)['frame-ancestors'];

const ADMIN = 'admin.visualizeclients.com';
const HOSTS = [ADMIN, 'visualizestudio.org', 'www.visualizestudio.org', 'app.visualizeclients.com', 'website-git-main.vercel.app'];
const CSP_HOSTS = [ADMIN, 'visualizestudio.org', 'www.visualizestudio.org', 'app.visualizeclients.com'];
const PREVIEW = ['/preview/portal/abc?bare=1', '/preview/portal/abc', '/preview/portal/abc/b/xyz/money?bare=1', '/preview/planner/abc?bare=1', '/preview/forms/abc?bare=1', '/admin/preview/portal/abc?bare=1'];
const fill = (src) => src.replace(/:([A-Za-z0-9_]+)\*/g, 'a/b').replace(/:([A-Za-z0-9_]+)/g, 'x1').replace(/\(\.\*\)/g, 'x/y');
const apiPaths = [...new Set((vj.rewrites || []).map(r => r.source).filter(s => s.startsWith('/api/')).map(fill))];
const OTHER = ['/', '/clients', '/c/x', '/planner/x', '/app', '/dashboard', '/tasks', '/leads/abc', '/clients/abc/portal', '/previews', '/preview', '/x/preview/portal/abc', ...apiPaths];

console.log('1. the preview frames on the admin host');
for (const p of PREVIEW) {
  const { got, setters } = resolve(ADMIN, p);
  ok(got['x-frame-options'] === 'SAMEORIGIN', `${ADMIN}${p}: X-Frame-Options SAMEORIGIN (got ${got['x-frame-options'] || 'none'})`);
  ok(frameAnc(got['content-security-policy']) === "'self'", `${ADMIN}${p}: frame-ancestors 'self' (got ${frameAnc(got['content-security-policy']) || 'none'})`);
  ok(got['cache-control'] === 'no-store', `${ADMIN}${p}: no-store like every admin page`);
  for (const [k, by] of Object.entries(setters)) ok(by.length === 1, `${ADMIN}${p}: ${k} is set by one rule (${by.join(', ')})`);
}

console.log(`2. DENY and 'none' everywhere else (${OTHER.length} paths on ${HOSTS.length} hosts, and the preview off the admin host)`);
const cases = [...HOSTS.flatMap(h => OTHER.map(p => [h, p])), ...HOSTS.filter(h => h !== ADMIN).flatMap(h => PREVIEW.map(p => [h, p]))];
let denyBad = []; let cspBad = []; let dupBad = [];
for (const [h, p] of cases) {
  const { got, setters } = resolve(h, p);
  if (got['x-frame-options'] !== 'DENY') denyBad.push(`${h}${p}=${got['x-frame-options'] || 'none'}`);
  if (CSP_HOSTS.includes(h) && frameAnc(got['content-security-policy']) !== "'none'") cspBad.push(`${h}${p}=${frameAnc(got['content-security-policy']) || 'none'}`);
  if (!CSP_HOSTS.includes(h) && got['content-security-policy'] && frameAnc(got['content-security-policy']) !== "'none'") cspBad.push(`${h}${p}`);
  for (const [k, by] of Object.entries(setters)) if (by.length > 1) dupBad.push(`${h}${p} ${k} by ${by.join(' and ')}`);
}
ok(apiPaths.length >= 20, `every /api/ rewrite source is a case (${apiPaths.length})`);
ok(denyBad.length === 0, `X-Frame-Options DENY on all ${cases.length} requests (${denyBad.slice(0, 4).join(', ') || 'all'})`);
ok(cspBad.length === 0, `frame-ancestors 'none' on every CSP host's ${cases.filter(c => CSP_HOSTS.includes(c[0])).length} requests (${cspBad.slice(0, 4).join(', ') || 'all'})`);
ok(dupBad.length === 0, `no header set by two rules on one request (${dupBad.slice(0, 3).join('; ') || 'none'})`);
for (const p of ['/', '/clients', '/c/x', '/planner/x', '/app', '/api/admin/session']) {
  const { got } = resolve(ADMIN, p);
  ok(got['x-frame-options'] === 'DENY' && frameAnc(got['content-security-policy']) === "'none'", `${ADMIN}${p}: DENY and 'none'`);
}

console.log('3. the preview CSP is the admin CSP but for frame-ancestors');
{
  const prev = directives(resolve(ADMIN, '/preview/portal/abc?bare=1').got['content-security-policy']);
  const home = directives(resolve(ADMIN, '/').got['content-security-policy']);
  const keys = [...new Set([...Object.keys(prev), ...Object.keys(home)])].filter(k => k !== 'frame-ancestors');
  ok(keys.length >= 10, `the admin CSP has its directives (${keys.length})`);
  const diff = keys.filter(k => prev[k] !== home[k]);
  ok(diff.length === 0, `every other directive matches the catch-all (${diff.join(', ') || 'all'})`);
  ok(/'sha256-[A-Za-z0-9+/=_]{40,}'/.test(prev['script-src'] || '') && prev['script-src'] === home['script-src'], `the pinned script hash is the same (${(prev['script-src'] || '').slice(0, 30)})`);
  const pins = new Set([...JSON.stringify(vj).matchAll(/'sha256-[A-Za-z0-9+/=_]*'/g)].map(m => m[0]));
  ok(pins.size === 1, `one hash across every policy in the file, so the build's pin updates the preview rule too (${pins.size})`);
}

console.log('4. framing is widened nowhere else');
{
  const loose = rules.filter(r => (r.headers || []).some(h => (h.key.toLowerCase() === 'x-frame-options' && h.value !== 'DENY') || (h.key.toLowerCase() === 'content-security-policy' && frameAnc(h.value) !== "'none'")));
  ok(loose.length >= 1 && loose.every(r => /^\/(admin\/)?preview\//.test(r.source) && conds(r, 'has').some(c => c.type === 'host' && c.value === ADMIN)), `only admin host preview rules loosen framing (${loose.map(r => r.source).join(', ') || 'none'})`);
  ok(loose.every(r => (r.headers || []).every(h => h.key.toLowerCase() !== 'x-frame-options' || h.value === 'SAMEORIGIN') && (r.headers || []).every(h => h.key.toLowerCase() !== 'content-security-policy' || frameAnc(h.value) === "'self'")), "and only to SAMEORIGIN and 'self'");
}

console.log(`\n${failed ? 'FAIL' : 'PASS'} headers-test: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
