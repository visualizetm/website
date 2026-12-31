#!/usr/bin/env node
/* Planner Less Clutter: every planner test that changed with the new layout, shown to still catch the old layout or a broken rule.
 * Each fault is put back in a copy of the repository and the updated test must fail on it, by the check named here.
 *   pure (no build; the test reads the copy through PL_ROOT)
 *     ready-holds-waiting      Ready to post lists posts still waiting on the client        planner-view-test
 *     segment-loses-changes    Change asked holds every post being made                     planner-board-test
 *   built (one vite build per fault, served on a port of its own, one test run against it)
 *     no-caption-on-review     the caption is off the Review page, so a yes is given blind   site-regression (step 13)
 *     no-check-line            nothing over Approve says what to check                       site-regression (step 13)
 *     preview-has-plus         Rob's preview draws the round + (a write control)            client-app-ui-test
 *     preview-saves            the preview's Approved screen offers Save                     client-app-ui-test
 *     change-sheet-no-picture  the change sheet no longer names the picture on view          carousel-ui-test
 *     phone-four-columns       a phone's board is the four columns again                     planner-board-ui-test
 *     phone-editor-form        a phone's post editor is the long form again                  planner-board-ui-test
 * Slow (a build per built fault). PROOF_ONLY=<name> runs one.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/planner-lc-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PROOF_PORT || 4394);
const ONLY = process.env.PROOF_ONLY || '';
const PURE = [
  { name: 'ready-holds-waiting', test: 'planner-view-test.mjs', flag: /Ready to post: approved posts/,
    edits: [['src/lib/plannerView.js', "readyToPost = (items, today, max = 3) => (items || []).filter(i => kindOf(i) === 'post' && i.status === 'approved'", "readyToPost = (items, today, max = 3) => (items || []).filter(i => kindOf(i) === 'post' && (i.status === 'approved' || i.status === 'review')"]] },
  { name: 'segment-loses-changes', test: 'planner-board-test.mjs', flag: /Change asked/,
    edits: [['src/lib/plannerBoard.js', "seg === 'changes' ? changeAsked(p) : true", "seg === 'changes' ? columnOf(p) === 'making' : true"]] },
];
const BUILT = [
  { name: 'no-check-line', test: 'site-regression.mjs', flag: /what to check is not over Approve/,
    edits: [['src/components/planner/Review.jsx', ' note={COPY.clientApp.now.checkIt}', '']] },
  { name: 'no-caption-on-review', test: 'site-regression.mjs', flag: /caption is not on the Review page/,
    edits: [['src/components/planner/Review.jsx', " : kindOf(item) !== 'ad' && <Caption text={item.caption} />}", ' : null}']] },
  { name: 'preview-has-plus', test: 'client-app-ui-test.mjs', flag: /no gear and no \+/,
    edits: [['src/pages/Planner.jsx', "onAdd={readOnly ? null : () => setIdeaOpen(true)}", "onAdd={() => setIdeaOpen(true)}"]] },
  { name: 'preview-saves', test: 'client-app-ui-test.mjs', flag: /with no Save/,
    edits: [['src/components/planner/Review.jsx', "const canSave = !!item.shape || (!ad && !preview && !!media", "const canSave = !!item.shape || (!ad && !!media"]] },
  { name: 'change-sheet-no-picture', test: 'carousel-ui-test.mjs', flag: /names the picture on view/,
    edits: [['src/components/planner/Review.jsx', "onSend={sendChange} slideLine={slideLine}", "onSend={sendChange} slideLine=\"\""]] },
  { name: 'phone-four-columns', test: 'planner-board-ui-test.mjs', flag: /one segment, All, With the client, Change asked/,
    edits: [['src/components/PlannerBoard.jsx', "  if (phone) {\n    const seg = PHONE_SEGS", "  if (phone && false) {\n    const seg = PHONE_SEGS"]] },
  { name: 'phone-editor-form', test: 'planner-board-ui-test.mjs', flag: /no field sits on the overview|rows are Kind/,
    edits: [['src/components/PostSheet.jsx', "  if (asPage) {\n    return <PostOverview", "  if (asPage) return <div className=\"ps-page\">{body}</div>;\n  if (asPage) {\n    return <PostOverview"]] },
];

const copyRepo = (dirs) => { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-cut-')); for (const f of dirs) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true }); fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules')); return tmp; };
const apply = (tmp, cut) => { for (const [file, from, to] of cut.edits) { const p = path.join(tmp, file); const text = fs.readFileSync(p, 'utf8'); if (!text.includes(from)) return `${file} has changed shape; update the proof`; fs.writeFileSync(p, text.replace(from, to)); } return ''; };
let bad = 0; let proven = 0;
const verdict = (cut, r, out) => {
  const line = out.split('\n').find(l => /FAIL|Error:|✗/.test(l) && cut.flag.test(l));
  if (r.status !== 0 && line) { proven++; console.log(`ok   ${cut.name}: ${cut.test} fails on it (${line.trim().slice(0, 140)})`); }
  else { bad++; console.log(`FAIL ${cut.name}: the test let the fault through (exit ${r.status})\n${out.slice(-600)}`); }
};
for (const cut of PURE) {
  if (ONLY && cut.name !== ONLY) continue;
  const tmp = copyRepo(['src']);
  const why = apply(tmp, cut);
  if (why) { bad++; console.log(`FAIL ${cut.name}: ${why}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', cut.test)], { cwd: repoRoot, env: { ...process.env, PL_ROOT: tmp }, encoding: 'utf8' });
  fs.rmSync(tmp, { recursive: true, force: true });
  verdict(cut, r, `${r.stdout || ''}${r.stderr || ''}`);
}
for (const cut of BUILT) {
  if (ONLY && cut.name !== ONLY) continue;
  const tmp = copyRepo(['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']);
  const why = apply(tmp, cut);
  if (why) { bad++; console.log(`FAIL ${cut.name}: ${why}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8' });
  if (build.status !== 0) { bad++; console.log(`FAIL ${cut.name}: the faulted copy did not build: ${(build.stderr || build.stdout).slice(-300)}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
  await new Promise(res => setTimeout(res, 3500));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', cut.test)], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: `http://127.0.0.1:${PORT}` }, encoding: 'utf8', timeout: 900000 });
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  await new Promise(res => setTimeout(res, 800));
  fs.rmSync(tmp, { recursive: true, force: true });
  verdict(cut, r, `${r.stdout || ''}${r.stderr || ''}`);
}
console.log(bad ? `\n${bad} fault(s) not caught.` : `\nEvery fault caught: ${proven} put back in turn.`);
process.exit(bad ? 1 : 0);
