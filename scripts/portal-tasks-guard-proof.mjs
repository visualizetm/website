#!/usr/bin/env node
/* Proof that the Portal tasks UI test catches its fault (inline forms job, spec section 4). For each cut: copy the repository's
 * front end to a temp tree, put the fault back into the real source (exact string replacements, each of which must be found),
 * build the copy, serve it on PROOF_PORT (4373), run scripts/portal-tasks-ui-test.mjs against it and require it to FAIL on the
 * named check, not merely some check. A cut whose source text is not found is itself a failure, so a renamed guard cannot make
 * this pass quietly. The UI test's records and her app are the real handlers of this repository's api/ (the cuts are in src/).
 *   node scripts/portal-tasks-guard-proof.mjs                 every cut (a vite build each, slow)
 *   GUARD_ONLY=me-writes-client node scripts/portal-tasks-guard-proof.mjs */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LIB = 'src/lib/portalTasks.js';

/* cut id -> { what, flag (the UI test's check that must fail), edits: [[file, exact source, the fault]] } */
const CUTS = {
  'me-writes-client': { what: 'the switch\'s Me choice writing client: true', flag: /Me writes client false, share true/, edits: [[LIB,
    '  mine: { client: false, share: true },', '  mine: { client: true, share: true },']] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const PORT = Number(process.env.PROOF_PORT || 4373);
const BASE_URL = `http://127.0.0.1:${PORT}`;
let bad = 0;
for (const id of ids) {
  const { what, flag, edits } = CUTS[id];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `ptk-built-${id}-`));
  for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
  let missing = '';
  for (const [file, from, to] of edits) { const f = path.join(tmp, file); const src = fs.readFileSync(f, 'utf8'); if (!src.includes(from)) { missing = file; break; } fs.writeFileSync(f, src.replace(from, to)); }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', timeout: 600000 });
  if (build.status !== 0) { bad++; console.log(`FAIL ${id}: the faulted copy did not build: ${(build.stderr || build.stdout || '').slice(-300)}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
  await new Promise(res => setTimeout(res, 3500));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'portal-tasks-ui-test.mjs')], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: BASE_URL, PTK_SHOTS: '' }, encoding: 'utf8', timeout: 900000 });
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  await new Promise(res => setTimeout(res, 800));
  fs.rmSync(tmp, { recursive: true, force: true });
  const line = (r.stdout || '').split('\n').find(l => /^\s*FAIL /.test(l) && flag.test(l));
  if (r.status !== 0 && line) console.log(`ok   ${id} (${what}): portal-tasks-ui-test fails (${line.trim().slice(5, 120)})`);
  else { bad++; console.log(`FAIL ${id} (${what}): portal-tasks-ui-test let the fault through (exit ${r.status}${r.status === null ? ', timed out or killed' : ''})`); }
}
console.log(bad ? `\n${bad} of ${ids.length} cuts were not caught.` : `\nAll ${ids.length} Portal tasks faults are caught (portal-tasks-ui-test).`);
process.exit(bad ? 1 : 0);
