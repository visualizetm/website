#!/usr/bin/env node
/* Proof that Home stays short and in order because of its guards (portal next, docs/PORTAL-NEXT-BRIEF.md). For every cut: copy
 * src/lib, src/shared and api/_lib to a temp tree under .tmp-verify/, put that one fault back (exact string replacements, each of
 * which must be found), run scripts/portal-app-test.mjs on the copy (PORTAL_APP_ROOT) and require that the cut's own named check
 * FAILS. A cut whose source is not found is itself a failure, so a renamed guard cannot make this pass quietly.
 *   fourth-card   a fourth card on Home: the cap of three taken out, so the posts stay beside the project, the call and the payment
 *   late-first    an approval above an overdue payment: the one order puts a look before what is late (in the file and its mirror)
 *   asked-twice   a change asked for on their site listed twice: the line on the record beside the request that is the same ask
 *   node scripts/portal-less-guard-proof.mjs           all, in New York and in Tokyo as the test itself runs
 *   GUARD_ONLY=late-first node scripts/portal-less-guard-proof.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = 'src/lib/portalApp.js';
const ORDER = "(it.kind === 'review' ? 4 : it.pastDue ? 0 :"; const LOOK_FIRST = "(it.kind === 'review' ? 4 : it.kind === 'approval' ? -1 : it.pastDue ? 0 :";
/* cut id -> { what, flag (the check that must fail), edits: [[file, exact source, the fault]] } */
const CUTS = {
  'fourth-card': { what: 'a fourth card on Home', flag: /all four true: three, and the posts are the one that goes/, edits: [[APP, "return out.length > 3 ? out.filter(x => x.id !== 'posts') : out;", 'return out;']] },
  'late-first': { what: 'an approval above an overdue payment', flag: /an overdue payment is above an approval, even one sent first/, edits: ['src/shared/portalNeeds.js', 'api/_lib/portalNeeds.js'].map(f => [f, ORDER, LOOK_FIRST]) },
  'asked-twice': { what: 'a change on their site listed twice', flag: /a change on their site is one row/, edits: [['src/clientapp/forms/YourRequests.jsx', 'siteChanges.filter(s => !asked.has(String(s.text).trim()))', 'siteChanges']] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const base = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(base, { recursive: true });
const run = (root) => spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'portal-app-test.mjs')], { env: { ...process.env, ...(root ? { PORTAL_APP_ROOT: root } : {}) }, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 26 });
const failedOf = (r) => (r.stdout || '').split('\n').filter(l => /^FAIL /.test(l)).map(l => l.slice(5).trim());

/* A plain copy passes: what fails in a cut is the cut. */
const copy = (id) => { const root = fs.mkdtempSync(path.join(base, `less-cut-${id}-`)); for (const d of ['src', 'api/_lib']) fs.cpSync(path.join(repoRoot, d), path.join(root, d), { recursive: true }); fs.copyFileSync(path.join(repoRoot, 'package.json'), path.join(root, 'package.json')); return root; };
const plain = copy('none'); const real = run(plain); fs.rmSync(plain, { recursive: true, force: true });
if (real.status !== 0) { console.log('A plain copy must pass first:'); console.log(failedOf(real).join('\n') || real.stderr); process.exit(1); }
let bad = 0;
for (const id of ids) {
  const { what, flag, edits } = CUTS[id]; const root = copy(id); let missing = '';
  for (const [file, from, to] of edits) { const f = path.join(root, file); const src = fs.readFileSync(f, 'utf8'); if (!src.includes(from)) { missing = file; break; } fs.writeFileSync(f, src.replace(from, to)); }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  const r = run(root); const failed = failedOf(r); const named = failed.filter(l => flag.test(l));
  /* The test runs in two zones: the named check fails in both, and the run ends as a failure, not as a crash. */
  if (named.length === 2 && /both zones: FAIL, \d+ passed, \d+ failed/.test(r.stdout || '')) console.log(`ok   ${id} (${what}): portal-app-test fails in both zones, the named check: ${named[0].slice(0, 110)}`);
  else { bad++; console.log(`FAIL ${id} (${what}): the named check failed ${named.length} of 2 times${failed.length ? `, what failed: ${failed.slice(0, 3).join(' | ').slice(0, 240)}` : ''}${(r.stderr || '').slice(0, 200)}`); }
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} of ${ids.length} guards not proven` : `\n${ids.length} of ${ids.length} guards proven`);
process.exit(bad ? 1 : 0);
