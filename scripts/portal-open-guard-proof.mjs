#!/usr/bin/env node
/* Proof that the opening's test catches its faults (portal next, docs/portal-approved/SPEC.md section 8). For each cut: copy the
 * front end to a temp tree, put the fault into the real source (exact replacements, each of which must be found), build the copy, run
 * scripts/portal-open-ui-test.mjs on that build (the part that watches it) and require its NAMED check to fail, not merely some check.
 * A cut whose source is not found is itself a failure, so a guard that was renamed cannot pass quietly.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-open-guard-proof.mjs        every cut (a build of about six seconds each)
 *   GUARD_ONLY=welcome-on-push,no-limit node scripts/portal-open-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = 'src/clientapp/portal/PortalApp.jsx'; const OPEN = 'src/clientapp/open.js'; const HEAD = 'index.html';

/* cut id -> { what, only (the test's part), flag (the check that must fail), edits: [[file, exact source, the fault]] } */
const CUTS = {
  'welcome-on-push': { what: 'the welcome after a push', only: 'hello', flag: /never on a push/, edits: [
    [HEAD, "        else if (kept && rel === '/' && !location.search && !location.hash &&", "        if (kept && rel === '/' && !location.hash &&"]] },
  'no-limit': { what: 'a welcome with no time limit', only: 'hello', flag: /a slow read still slides by 1200ms/, edits: [
    ['src/clientapp/appBoot.js', '1200ms both}', '600s both}']] },
  'amount-kept': { what: 'an amount in the kept frame', only: 'frame', flag: /the kept frame holds no amount/, edits: [
    [APP, 'keepFrame(frameOf(', 'keepFrame({ due: groups.byId.pay?.amountText || JSON.stringify(data.cards || data.account || {}), ...(frameOf('], [APP, 'own: !!data.account?.greet, tabs }));', 'own: !!data.account?.greet, tabs })) });']] },
  'before-the-door': { what: 'the portal drawn before the door has said who this is', only: 'frame', flag: /nothing of the portal is drawn before the door says who this is/, edits: [
    [APP, 'readOnly = false, known = true, frame = null', 'readOnly = false, known: heard = true, frame = null'], [APP, "settingsPath = '', onSignedOut }) {", "settingsPath = '', onSignedOut }) {\n  const known = heard || true;"]] },
  'kept-after-sign-out': { what: 'the kept frame staying after Sign out', only: 'frame', flag: /Sign out clears it/, edits: [
    [OPEN, 'export function clearFrame() {\n  try { localStorage.removeItem(FRAME_KEY); }', 'export function clearFrame() {\n  try { localStorage.getItem(FRAME_KEY); }']] },
  'names-in-the-markup': { what: "the last person's name left in the page after Sign out", only: 'frame', flag: /the page's own markup holds no name of theirs/, edits: [
    [OPEN, "['hi', 'you', 'place', 'in', 'mark', 'ink'].forEach(", "[].forEach("]] },
  'other-tab-deaf': { what: 'a tab that does not hear Sign out in another one', only: 'frame', flag: /the other one goes to Sign in and puts nothing back/, edits: [
    ['src/clientapp/ClientApp.jsx', 'useEffect(() => onFrameChange(() => loadMe()), [loadMe]);', 'useEffect(() => onFrameChange(() => {}), []);']] },
  'second-try': { what: 'Try again handing out the answer that failed', only: 'waits', flag: /one Try again is enough/, edits: [
    ['src/clientapp/ClientApp.jsx', 'if (!r.ok) { dropEarly(); setFailed(true);', 'if (!r.ok) { setFailed(true);']] },
  'file-gone-silent': { what: "a skeleton for ever when the app's file did not come", only: 'files', flag: /the app's file did not come: it says so/, edits: [
    ['src/main.jsx', "document.documentElement.dataset.vzApp = 'late';", '']] },
  'no-first-wait': { what: 'the first welcome leaving by itself', only: 'first', flag: /still there after five seconds/, edits: [
    ['src/clientapp/portal/FirstTime.jsx', '  useScrollLock(true);', '  useScrollLock(true);\n  if (!up) setTimeout(() => leave(false), 1500);']] },
  'early-skeleton': { what: 'a skeleton from the first moment', only: 'waits', flag: /300ms in, no skeleton/, edits: [
    [OPEN, "(ms < 500 ? 'quiet' : ms < SLOW_MS", "(ms < 5 ? 'quiet' : ms < SLOW_MS"]] },
  'page-fails-whole': { what: 'one part taking the page with it', only: 'waits', flag: /one failed card says so in its own place/, edits: [
    ['src/clientapp/portal/Home.jsx', '<Part title={N.latest} more={<SeeUpdates />}><LatestFromMe /></Part>', '<LatestFromMe />']] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(x => x.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
let bad = 0;
for (const id of ids) {
  const { what, only: part, flag, edits } = CUTS[id];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `open-${id}-`));
  const fail = (why) => { bad++; console.log(`FAIL ${id} (${what}): ${why}`); fs.rmSync(tmp, { recursive: true, force: true }); };
  for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(repo, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(fs.realpathSync(path.join(repo, 'node_modules')), path.join(tmp, 'node_modules'), 'dir');
  const gone = edits.find(([file, from, to]) => { const f = path.join(tmp, file); const s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) return true; fs.writeFileSync(f, s.replace(from, () => to)); return false; });
  if (gone) { fail(`the guard's source was not found in ${gone[0]}: ${gone[1].slice(0, 60)}`); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', timeout: 300000 });
  if (build.status !== 0) { fail(`the copy did not build: ${(build.stderr || build.stdout || '').slice(-300)}`); continue; }
  const r = spawnSync(process.execPath, [path.join(repo, 'scripts/portal-open-ui-test.mjs')], { cwd: repo, env: { ...process.env, OPEN_DIST: path.join(tmp, 'dist'), OPEN_ONLY: part, OPEN_SHOTS: '' }, encoding: 'utf8', timeout: 300000 });
  const line = (r.stdout || '').split('\n').find(l => /^\s*FAIL /.test(l) && flag.test(l));
  if (r.status === 0 || !line) { fail(`portal-open-ui-test let it through (exit ${r.status}${r.status === null ? ', timed out or killed' : ''})${(r.stdout || '').split('\n').filter(l => /^\s*FAIL/.test(l)).slice(0, 2).join(' |')}${(r.stderr || '').slice(0, 200)}`); continue; }
  console.log(`ok   ${id} (${what}): the test fails on it (${line.trim().slice(5, 125)})`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} of ${ids.length} faults got through.` : `\nAll ${ids.length} faults of the opening are caught (portal-open-ui-test).`);
process.exit(bad ? 1 : 0);
