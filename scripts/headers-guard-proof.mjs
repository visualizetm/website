/* Headers guard proof (preview frame fix): each fault put back in a copy of vercel.json, headers-test must fail on it. The real
 * file passes first, so a cut that fails proves the check, not a broken test. */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'headers-proof-'));
const isPreview = (r) => /^\/(admin\/)?preview\//.test(r.source);
const run = (vj) => { const f = join(dir, 'vercel.json'); writeFileSync(f, JSON.stringify(vj, null, 2)); return spawnSync('node', ['scripts/headers-test.mjs'], { encoding: 'utf8', env: { ...process.env, VERCEL_JSON: f } }); };
const clone = () => JSON.parse(JSON.stringify(base));
const cuts = [
  ['the preview rules removed (the blank frame on production)', (vj) => { vj.headers = vj.headers.filter(r => !isPreview(r)); }],
  ['the admin catch-all back on every path, overlapping the preview rule', (vj) => { vj.headers.find(r => !isPreview(r) && (r.has || []).some(c => c.value === 'admin.visualizeclients.com')).source = '/(.*)'; }],
  ['the preview CSP drifting from the catch-all (object-src dropped)', (vj) => { for (const r of vj.headers.filter(isPreview)) for (const h of r.headers) if (h.key === 'Content-Security-Policy') h.value = h.value.replace(/; object-src 'none'/, ''); }],
  ['framing widened on every path of every host', (vj) => { vj.headers.forEach(r => r.headers.forEach(h => { if (h.key === 'X-Frame-Options') h.value = 'SAMEORIGIN'; })); }],
];
let bad = 0; let caughtN = 0;
const real = run(clone());
console.log(`${real.status === 0 ? 'ok  ' : 'FAIL'} the real vercel.json passes (${(real.stdout.trim().split('\n').pop() || '').trim()})`);
if (real.status !== 0) bad++;
for (const [name, cut] of cuts) {
  const vj = clone(); cut(vj);
  const r = run(vj);
  const caught = r.status !== 0;
  console.log(`${caught ? 'ok  ' : 'FAIL'} cut: ${name}: ${caught ? 'headers-test fails' : 'headers-test still passes'} (${(r.stdout.match(/FAIL .*$/m) || ['none'])[0].slice(0, 110)})`);
  if (!caught) bad++; else caughtN++;
}
console.log(`\n${bad ? 'FAIL' : 'PASS'} headers-guard-proof: ${caughtN} of ${cuts.length} cuts caught${real.status === 0 ? '' : ', the real file fails'}`);
process.exit(bad ? 1 : 0);
