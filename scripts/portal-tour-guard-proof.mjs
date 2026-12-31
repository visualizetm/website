#!/usr/bin/env node
/* Proof that each guard on the walkthrough's memory is what stops its fault (portal next; src/shared/portalTour.js, the door's tour
 * action, the carry in the lead PATCH). For every cut: copy api/ to a temp tree under .tmp-verify/, put that one fault back (exact
 * string replacements, each must be found), run scripts/portal-tour-test.mjs against the copy (PORTAL_TOUR_ROOT) and require the
 * named check to FAIL. A cut whose source text is missing is a failure itself, and so is a copy that throws.
 * A cut with `src: true` is on the practice layer (src/clientapp/tour/practice.js) or on one of the two doors that ask it first:
 * its copy is of src/, and the test is scripts/portal-practice-test.mjs (PRACTICE_ROOT).
 * A cut in BUILT is proven in a browser: the fault goes into a copy of the front end, which is built, or into a copy of api/, and
 * scripts/portal-tour-ui-test.mjs runs the one part that holds the check (TOUR_DIST, TOUR_API, TOUR_ONLY). Slow: a minute each.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/portal-tour-guard-proof.mjs       GUARD_BUILT=0 leaves the built ones out
 *   GUARD_ONLY=final,carry node scripts/portal-tour-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DOOR = '_routes/portal-public.js';
const LEADS = '_routes/call-leads.js';
const TOUR = '_lib/portalTour.js';
const ACC = '_lib/portalAccount.js';
const PRACTICE = 'clientapp/tour/practice.js';
const SHELL = 'clientapp/portal/PortalApp.jsx';
const POSTS = 'clientapp/posts/usePosts.js';

const CUTS = {
  final: { what: 'the finished check removed, so a skip or a step after the end writes again', expect: /after that a skip, a finish and a step all answer ok and write nothing anywhere/,
    edits: [[DOOR, "  if (sanitizeTour(raw)?.finishedAt) return over();\n", ''], [DOOR, "    if (had?.finishedAt) return over();\n", ''], [DOOR, "'portal.tour.finishedAt': { $exists: false }, 'portal.tour.done': raw.done", "'portal.tour.done': raw.done"]] },
  'no-key': { what: 'the tour key still sent after finishing', expect: /there is no tour key at all/,
    edits: [[DOOR, "  if (sanitizeTour(home.portal?.tour)?.finishedAt) return null;\n", ''], [TOUR, "  if (t?.finishedAt) return null;\n", '']] },
  again: { what: 'Show me around again reading what is stored', expect: /after finishing, \?view=tour answers their steps from the first one/,
    edits: [[DOOR, "  return tourRead(null, tourPlan(", "  return tourRead(home.portal?.tour, tourPlan("]] },
  'again-biz': { what: 'Show me around again answering for a business that is not theirs', expect: /a business of another client, or one I hid, is the one 404/,
    edits: [[DOOR, "=== 'tour') return (await accountLead(db, home, biz, PROJECTION)) ? res", "=== 'tour') return true ? res"]] },
  'again-part': { what: 'my preview without that part', expect: /my preview's part=tour answers the same/,
    edits: [[DOOR, "  if (part === 'tour') return { status: 200, body: await tourPlanOf(db, home) };\n", '']] },
  carry: { what: 'my next portal save dropping it', expect: /my own portal save keeps where they are/,
    edits: [[LEADS, "'homeId', 'shown', 'tour', 'lastAnswerAt'].filter(", "'homeId', 'shown', 'lastAnswerAt'].filter("]] },
  home: { what: 'the lead of the biz written instead of the home', expect: /with a business open it is still written on the home lead/,
    edits: [[DOOR, "  if (b.action === 'tour') return tour(db, home, token, b, res);\n", "  if (b.action === 'tour') return tour(db, (await accountLead(db, home, biz, PROJECTION)) || home, token, b, res);\n"]] },
  known: { what: 'a step nobody named saved', expect: /an unknown step, none of the three, two at once/,
    edits: [[DOOR, "what === 'step' ? !TOUR_STEPS.includes(b.step) : b[what] !== true", "what === 'step' ? !b.step : b[what] !== true"]] },
  one: { what: 'a step and a finish taken together', expect: /an unknown step, none of the three, two at once/,
    edits: [[DOOR, "  if (asked.length !== 1) return res.status(400)", "  if (!asked.length) return res.status(400)"]] },
  race: { what: 'one phone writing over what another just did', expect: /the first two steps at once/,
    edits: [[DOOR, "{ 'portal.tour.finishedAt': { $exists: false }, 'portal.tour.done': raw.done } : { 'portal.tour': { $exists: false } }", "{ 'portal.tour.finishedAt': { $exists: false } } : {}"]] },
  limit: { what: 'the door with no limit', expect: /a hundred and twenty an hour, then 429/,
    edits: [[DOOR, "const TOUR_RATE = 120;", "const TOUR_RATE = 1e9;"]] },
  forge: { what: 'a tour taken from my own save', expect: /a tour sent through it is dropped/,
    edits: [[LEADS, "'homeId', 'shown', 'tour', 'lastAnswerAt'].filter(k => had[k] !== undefined).map(k => [k, had[k]])),", "'homeId', 'shown', 'tour', 'lastAnswerAt'].filter(k => had[k] !== undefined).map(k => [k, had[k]])), ...(body.set?.portal?.tour ? { tour: body.set.portal.tour } : {}),"]] },
  linked: { what: 'Show it again taken for a linked business', expect: /a business under another client is refused in words/,
    edits: [[ACC, "    if (lead.portal?.homeId) return err(res, 409, 'The walkthrough belongs to", "    if (false) return err(res, 409, 'The walkthrough belongs to"]] },
  reset: { what: 'Show it again clearing more than the walkthrough', expect: /Show it again clears it and nothing else/,
    edits: [[ACC, "{ $unset: { 'portal.tour': '' }, $set: { updatedAt: now } }", "{ $unset: { 'portal.tour': '', 'portal.hours': '' }, $set: { updatedAt: now } }"]] },
  ids: { src: true, what: 'nothing taken for practice, so all of it goes to the door', expect: /every write the walkthrough's own controls make is practice/,
    edits: [[PRACTICE, "typeof v === 'string' && v.startsWith(OURS)", 'false']] },
  words: { src: true, what: 'a real task taken for practice because of its words', expect: /a real one never is, whatever its words say/,
    edits: [[PRACTICE, '[b?.id, b?.itemId, b?.postId].some(', '[b?.id, b?.itemId, b?.postId, b?.title, b?.text].some(']] },
  door: { src: true, what: 'the portal\'s post going to the door with a practice write', expect: /answerPractice is the first thing the portal's post does/,
    edits: [[SHELL, "    const mine = answerPractice(body); if (mine) return mine; // the walkthrough's practice is answered here and never leaves the browser\n", '']] },
  planner: { src: true, what: 'the planner\'s write going to the door with a practice answer', expect: /answerPractice is the first thing the planner's write does/,
    edits: [[POSTS, '    const mine = answerPractice(body); if (mine) return mine;\n', '']] },
  order: { src: true, what: 'the preview\'s check moved ahead of the practice answer', expect: /answerPractice is the first thing the planner's write does/,
    edits: [[POSTS, '    const mine = answerPractice(body); if (mine) return mine;\n', ''], [POSTS, "data: {}, preview: true }; }\n", "data: {}, preview: true }; }\n    const mine = answerPractice(body); if (mine) return mine;\n"]] },
  late: { src: true, what: 'a practice write with no step running let through to the door', expect: /with no step running a practice write is still answered here/,
    edits: [[PRACTICE, '  if (!isPractice(body)) return null;', '  if (!isPractice(body) || !tourNow().step) return null;']] },
};

/* What a person would see: { what, part, expect, edits }, the files from the repository's root. */
const BUILT = {
  'ui-post': { what: "a practice write sent to the door by the portal's post", part: 'plain', expect: /practice, Got it: only tour reaches the server/,
    edits: CUTS.door.edits.map(([f, a, b]) => [`src/${f}`, a, b]) },
  'ui-write': { what: "a practice approve sent to the door by the planner's write", part: 'plain', expect: /practice, approving a post: only tour reaches the server/,
    edits: CUTS.planner.edits.map(([f, a, b]) => [`src/${f}`, a, b]) },
  'ui-menu': { what: 'the thing it asks for left under the menu on a small phone', part: 'plain', expect: /375 idea: .*the menu and the buttons at the bottom are clear of it/,
    edits: [['src/clientapp/tour/Tour.jsx', " || meets(document.querySelector('.sh-tabs-row')?.getBoundingClientRect())", '']] },
  'ui-final': { what: 'the finished check removed from the door', part: 'elsewhere', expect: /finished elsewhere while it runs here: .*what was stored does not change/,
    edits: CUTS.final.edits.map(([f, a, b]) => [`api/${f}`, a, b]) },
  'ui-key': { what: 'the tour key still sent after finishing', part: 'over', expect: /finished: the door sends no tour key at all/,
    edits: CUTS['no-key'].edits.map(([f, a, b]) => [`api/${f}`, a, b]) },
  'ui-tap': { what: 'the second tap of a double tap answering the screen it lands on', part: 'hurry', expect: /a double tap on Start moves one step/,
    edits: [['src/clientapp/tour/useTour.js', "page.style.pointerEvents = 'none'; const t", 'const t']] },
  'ui-pick': { what: 'the second tap on Ask for a change picking a reason in the sheet that opens', part: 'hurry', expect: /a double tap on Ask for a change picks nothing/,
    edits: [['src/components/planner/Review.jsx', 'if (e?.detail > 1) return;', '']] },
  'ui-sheet': { what: 'a sheet left open over the page Back went to', part: 'sheets', expect: /390 task: Back with the sheet open lands on a whole screen/,
    edits: [['src/clientapp/portal/PortalApp.jsx', "if (navType === 'POP') setSheet(null);", '']] },
  'ui-said': { what: 'the step said only by a status that arrives with its words', part: 'reader', expect: /390 reader: after Start the focus is somewhere and it says/,
    edits: [['src/clientapp/tour/Tour.jsx', "role=\"status\" aria-live=\"polite\" aria-atomic=\"true\">{said}", '>{said}']] },
};

const wanted = (o) => Object.keys(o).filter(k => !process.env.GUARD_ONLY || process.env.GUARD_ONLY.split(',').includes(k));
const names = wanted(CUTS); const seen = process.env.GUARD_BUILT === '0' ? [] : wanted(BUILT);
const run = (root, src) => spawnSync('node', [`scripts/portal-${src ? 'practice' : 'tour'}-test.mjs`], { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, ...(root ? { [src ? 'PRACTICE_ROOT' : 'PORTAL_TOUR_ROOT']: root } : {}) } });
for (const src of [false, true]) {
  if (!names.some(n => !!CUTS[n].src === src)) continue;
  const base = run('', src);
  if (base.status !== 0) { console.log('The real source must pass first:\n' + (base.stdout + base.stderr).split('\n').filter(l => /FAIL|Error/.test(l)).join('\n')); process.exit(1); }
}

let bad = 0;
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
for (const name of names) {
  const cut = CUTS[name];
  const dir = fs.mkdtempSync(path.join(tmpBase, 'tour-cut-')); const tree = cut.src ? 'src' : 'api'; const api = path.join(dir, tree);
  fs.cpSync(path.join(repoRoot, tree), api, { recursive: true });
  let found = true;
  for (const [file, from, to] of cut.edits) {
    const p = path.join(api, file); const src = fs.readFileSync(p, 'utf8');
    if (src.split(from).length !== 2) { console.log(`FAIL ${name}: the cut must match once in ${file} (${src.split(from).length - 1})`); found = false; bad++; break; }
    fs.writeFileSync(p, src.replace(from, () => to));
  }
  if (found) {
    const r = run(dir, cut.src); const failed = r.stdout.split('\n').filter(l => l.startsWith('  FAIL')); const hit = failed.find(l => cut.expect.test(l));
    if (r.status !== 0 && hit) console.log(`ok   ${name}: ${cut.what}: ${failed.length} check(s) fail (${hit.trim().slice(5, 90)})`);
    else { console.log(`FAIL ${name}: ${cut.what}: ${r.status === 0 ? 'every check still passes' : `the named check did not fail (${failed[0] || r.stderr.split('\n').find(l => /Error/.test(l)) || 'no output'})`}`); bad++; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
for (const name of seen) {
  const cut = BUILT[name]; const dir = fs.mkdtempSync(path.join(tmpBase, 'tour-ui-')); const front = cut.edits.some(([f]) => f.startsWith('src/'));
  for (const e of front ? ['src', 'public', 'scripts', 'index.html', 'vite.config.js', 'vercel.json', 'package.json'] : ['api']) if (fs.existsSync(path.join(repoRoot, e))) fs.cpSync(path.join(repoRoot, e), path.join(dir, e), { recursive: true });
  const miss = cut.edits.find(([file, from, to]) => { const p = path.join(dir, file); const src = fs.readFileSync(p, 'utf8'); if (src.split(from).length !== 2) return true; fs.writeFileSync(p, src.replace(from, () => to)); return false; });
  const say = (line) => { console.log(`FAIL ${name}: ${line}`); bad++; };
  if (miss) say(`the cut must match once in ${miss[0]}`);
  else {
    let built = { status: 0 };
    if (front) { fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(dir, 'node_modules'), 'dir'); built = spawnSync('npx', ['vite', 'build', '--outDir', path.join(dir, 'dist')], { cwd: dir, encoding: 'utf8', timeout: 600000 }); }
    if (built.status !== 0) say(`the copy did not build: ${(built.stderr || built.stdout || '').slice(-300)}`);
    else {
      const r = spawnSync(process.execPath, ['scripts/portal-tour-ui-test.mjs'], { cwd: repoRoot, encoding: 'utf8', timeout: 600000, env: { ...process.env, TOUR_SHOTS: '', TOUR_ONLY: cut.part, ...(front ? { TOUR_DIST: path.join(dir, 'dist') } : { TOUR_API: path.join(dir, 'api') }) } });
      const failed = (r.stdout || '').split('\n').filter(l => l.startsWith('  FAIL')); const hit = failed.find(l => cut.expect.test(l));
      if (r.status === 1 && hit) console.log(`ok   ${name}: ${cut.what}: in a browser, ${failed.length} check(s) fail (${hit.trim().slice(5, 110)})`);
      else say(`${cut.what}: ${r.status === 0 ? 'every check still passes' : `the named check did not fail (${failed[0] || (r.stderr || '').split('\n').find(l => /Error/.test(l)) || 'no output'})`}`);
    }
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
if (process.env.GUARD_BUILT === '0') console.log(`(${wanted(BUILT).length} built cuts left out: GUARD_BUILT=0)`);
console.log(bad ? `\n${bad} guard(s) not proven.` : `\nEvery guard proven: ${names.length + seen.length} cut in turn, each one's check fails.`);
process.exit(bad ? 1 : 0);
