#!/usr/bin/env node
/* Proof that the Posts test catches its faults (portal next, milestone 3). For each cut: copy the repository's front end to a temp
 * tree, put the fault back into the real source (exact string replacements, each of which must be found), build the copy, and run
 * scripts/portal-posts-ui-test.mjs over that build (POSTS_DIST) and only the part that holds the check (POSTS_ONLY). The test must
 * FAIL on the named check, not merely on some check. A cut whose source text is not found is itself a failure, so a renamed guard
 * can not make this pass quietly.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-posts-guard-proof.mjs       every cut (a vite build each, slow)
 *   GUARD_ONLY=own-tab-bar node scripts/portal-posts-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const POSTS = 'src/clientapp/posts/index.jsx'; const APP = 'src/clientapp/ClientApp.jsx'; const STORE = 'src/clientapp/posts/usePosts.js'; const REVIEW = 'src/components/planner/Review.jsx';

/* cut id -> { what, part, flag (the check that must fail), edits: [[file, exact source, the fault]] } */
const CUTS = {
  'own-tab-bar': { what: "the planner's own tab bar drawn inside the portal", part: 'frame', flag: /the planner's own bar, tabs, gear and \+ are never inside the portal/, edits: [
    [POSTS, "import { PlaceCtx, Skeleton, ErrorBox } from '../../components/planner/parts';", "import { PlaceCtx, Skeleton, ErrorBox, TabBar } from '../../components/planner/parts';"],
    [POSTS, 'data-state={posts.state}>{body}</div>', 'data-state={posts.state}>{body}<TabBar tab="home" onPick={() => {}} needs={0} onAdd={() => setSuggesting(true)} /></div>']] },
  'query-lost': { what: 'an old planner link losing its query at sign in', part: 'links', flag: /signed out, an old review push, its query read before the code/, edits: [
    [APP, '  rememberNext(nowOf(relOf(pathname, APP_BASE), search));\n  return <Navigate', "  rememberNext(nowOf(relOf(pathname, APP_BASE), ''));\n  return <Navigate"]] },
  'last-person': { what: 'a read on its way at Sign out kept for the next client', part: 'people', flag: /a read still on its way at Sign out never fills the next client's Posts/, edits: [
    [STORE, 'return whose() === me ? r : { ok: false, status: 0, data: null, gone: true };', 'return r;']] },
  'next-twice': { what: 'a double tap on Next post approving the post behind it', part: 'hurry', flag: /a double tap on Next post shows the next one and approves nothing/, edits: [
    [REVIEW, "if (e.timeStamp - nextAt.current > 400) run('approve');", "run('approve');"]] },
  'other-phone': { what: 'a post answered on another phone still asked about', part: 'hurry', flag: /a post answered on another phone is passed over/, edits: [
    [REVIEW, "const lost = !done && !empty && (!item || settled);", 'const lost = !done && !empty && !item;']] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
let bad = 0;
for (const id of ids) {
  const { what, part, flag, edits } = CUTS[id];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `posts-cut-${id}-`));
  const drop = () => fs.rmSync(tmp, { recursive: true, force: true });
  for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
  let missing = '';
  for (const [file, from, to] of edits) { const f = path.join(tmp, file); const src = fs.readFileSync(f, 'utf8'); if (!src.includes(from)) { missing = `${file}: ${from.slice(0, 60)}`; break; } fs.writeFileSync(f, src.replace(from, () => to)); }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); drop(); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', timeout: 600000 });
  if (build.status !== 0) { bad++; console.log(`FAIL ${id}: the faulted copy did not build: ${(build.stderr || build.stdout || '').slice(-300)}`); drop(); continue; }
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'portal-posts-ui-test.mjs')], { cwd: repoRoot, env: { ...process.env, POSTS_DIST: path.join(tmp, 'dist'), POSTS_ONLY: part, POSTS_SHOTS: '' }, encoding: 'utf8', timeout: 300000 });
  drop();
  const line = (r.stdout || '').split('\n').find(l => /^\s*FAIL /.test(l) && flag.test(l));
  if (r.status !== 0 && line) console.log(`ok   ${id} (${what}): portal-posts-ui-test fails (${line.trim().slice(5, 130)})`);
  else { bad++; console.log(`FAIL ${id} (${what}): portal-posts-ui-test let the fault through (exit ${r.status}${r.status === null ? ', timed out or killed' : ''})\n${`${r.stdout || ''}${r.stderr || ''}`.slice(-500)}`); }
}
console.log(bad ? `\n${bad} of ${ids.length} cuts were not caught.` : `\nAll ${ids.length} Posts faults are caught (portal-posts-ui-test).`);
process.exit(bad ? 1 : 0);
