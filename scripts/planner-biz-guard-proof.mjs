#!/usr/bin/env node
/* Proof that each guard on the planner's businesses is what stops the wrong one. For every guard: copy api/ to a temp tree, put the
 * fault back in the real source, run the test that holds it against that copy (scripts/planner-endpoint-test.mjs for the door,
 * scripts/planner-alerts-test.mjs for the pushes), and require that the guard's own named check FAILS. A cut that finds nothing to
 * change, or that breaks the test some other way, is itself a failure.
 *   node scripts/planner-biz-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PL = 'planner.js', PP = '_lib/plannerPush.js', CP = '_lib/clientPush.js', CD = '_lib/clientDevices.js';
const DOOR = 'planner-endpoint-test', PUSH = 'planner-alerts-test';
const CUTS = [
  { name: 'biz skipping accountLead', test: DOOR, expect: '[biz-gate]', what: /not shown|another client's business/,
    edits: [[PL, '  const lead = await accountLead(db, home, biz, PROJECTION);\n', "  const lead = biz ? await db.collection('call_leads').findOne({ _id: /^[a-f0-9]{24}$/i.test(biz) ? new ObjectId(biz) : biz, deleted: { $ne: true } }, { projection: PROJECTION }) : home;\n"]] },
  { name: 'the business dropped from the post lookup', test: DOOR, expect: '[post-lead]', what: /the 404 and changes nothing/,
    edits: [[PL, "findOne({ _id, leadId: String(lead._id), deleted: { $ne: true }, archived: { $ne: true } });", 'findOne({ _id, deleted: { $ne: true }, archived: { $ne: true } });']] },
  { name: 'the push gate asking the linked lead', test: PUSH, expect: '[push-home]', what: /reaches the home lead's phone/,
    edits: [[PP, '  const holder = deviceLeadId(lead);\n', '  const holder = String(lead._id);\n']] },
  { name: "the limiter on the home's token", test: DOOR, expect: '[limiter-apart]', what: /counts under its own key|stop it and not the home/,
    edits: [[PL, '  const token = lead.planner.token;', '  const token = home.planner?.token || lead.planner.token;']] },
  { name: 'the planner looked at before biz', test: DOOR, expect: '[biz-first]', what: /a home with no planner of its own still opens/,
    edits: [[PL, '  if (home.deleted === true) return null;\n', '  if (home.deleted === true || !plannerOpen(home)) return null;\n']] },
  /* The rest of the same wall. */
  { name: 'the phone moved to the linked lead', test: PUSH, expect: '[device-home]', what: /saves the device on the home lead/,
    edits: [[PL, 'toggleClientPush(db, home, token,', 'toggleClientPush(db, lead, token,']] },
  { name: 'a business that is not shown pushes', test: PUSH, expect: '[push-shown]', what: /pushes nothing/,
    edits: [[CD, "return lead.portal.shown === true ? home : '';", 'return home;']] },
  { name: 'a planner the menu hides still opens', test: DOOR, expect: '[menu-off]', what: /own menu hides the planner/,
    edits: [[PP, "\n  && !((portalPath(lead) || appBase(lead)) && portalStateOf(lead, 'planner') === 'off');", ';']] },
  { name: "the portal's push gate asking the linked lead", test: PUSH, expect: '[client-push-home]', what: /reaches the home's phone/,
    edits: [[CP, '  const holder = lead ? await portalHolder(leads, lead) : null;\n', '  const holder = lead;\n']] },
  { name: "a linked business opening the home's page", test: PUSH, expect: '[push-path]', what: /its own|own posts to review/,
    edits: [[PP, '  ? `${SITE}${appBase(lead)}/posts', '  ? `${SITE}/posts']] },
  { name: 'an empty biz in the query sending a write to the home', test: DOOR, expect: '[biz-empty]', what: /leaves the body's in charge/,
    edits: [[PL, "asked === undefined || asked === '' ? req.body?.biz : asked", 'asked === undefined ? req.body?.biz : asked']] },
  { name: 'an approve written over a change made at the same moment', test: DOOR, expect: '[one-decision]', what: /one stands whole|two approves at once/,
    edits: [[PL, "status: 'review' }, { $set: { status: 'approved',", "}, { $set: { status: 'approved',"], [PL, "      if (!took.matchedCount) return stale();\n      /* The whole month", '      /* The whole month']] },
  { name: 'task lists written over what landed in between', test: DOOR, expect: '[planner-lists]', what: /is kept beside the idea's own|while a post is marked posted/,
    edits: [['_lib/listWrite.js', "{ _id, ...asRead(doc, ['checklists', ...also]) }", '{ _id }']] },
  { name: 'an archived post decided on', test: DOOR, expect: '[post-archived]', what: /an archived post is the 404/,
    edits: [[PL, "deleted: { $ne: true }, archived: { $ne: true } });\n    if (!post)", 'deleted: { $ne: true } });\n    if (!post)']] },
  { name: 'the week of a client west of New York', test: DOOR, expect: '[near-west]', what: /still has the week they are in/,
    edits: [[PL, 'weekOf(keyAddDays(today, -1)).fromKey', 'weekOf(today).fromKey']] },
  { name: 'two sends at once pushing twice', test: PUSH, expect: '[push-once]', what: /one push each/,
    edits: [[PP, ", 'planner.pushSeen': { $nin: keys } }", ' }']] },
  { name: 'the portal pushing twice at once', test: PUSH, expect: '[client-push-once]', what: /are one push/,
    edits: [[CP, ", 'portal.lastClientPushAt': lastAt === undefined ? { $exists: false } : lastAt }", ' }']] },
  { name: "the cron's sweep waking them at night", test: PUSH, expect: '[sweep-quiet]', what: /is quiet and stamps nothing/,
    edits: [[CP, '  if (clientQuiet(now)) return { checked: 0, sent: 0 };\n', '']] },
];

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const run = (test, api) => spawnSync('node', [`scripts/${test}.mjs`], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...(api ? { API_SRC: api } : {}) } });
for (const test of [DOOR, PUSH]) {
  const base = run(test);
  if (base.status !== 0) { console.log(`The real source must pass ${test} first:\n` + (base.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n') || base.stderr)); process.exit(1); }
}
let bad = 0;
for (const cut of CUTS) {
  const dir = fs.mkdtempSync(path.join(tmpBase, 'biz-cut-'));
  const api = path.join(dir, 'api');
  fs.cpSync(path.join(repoRoot, 'api'), api, { recursive: true });
  let ok = true;
  for (const [file, from, to] of cut.edits) {
    const p = path.join(api, file); const src = fs.readFileSync(p, 'utf8');
    if (src.split(from).length !== 2) { console.log(`FAIL ${cut.name}: the cut found ${src.split(from).length - 1} places to change in ${file}, not one`); ok = false; bad++; break; }
    fs.writeFileSync(p, src.replace(from, () => to));
  }
  if (ok) {
    const r = run(cut.test, api);
    const fails = r.stdout.split('\n').filter(l => l.startsWith('FAIL'));
    const own = fails.filter(l => l.includes(cut.expect) && cut.what.test(l));
    if (r.status !== 0 && own.length) console.log(`ok   ${cut.name}: with the fault back, ${own.length} of its check(s) fail (${own[0].slice(5, 120)})`);
    else { console.log(`FAIL ${cut.name}: ${r.status === 0 ? 'every check still passes' : `the test fails but not on its own check (${fails[0] || r.stderr.slice(0, 200)})`}`); bad++; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} guard(s) not proven.` : `\nEvery guard proven: ${CUTS.length} faults put back in turn, each one's check fails.`);
process.exit(bad ? 1 : 0);
