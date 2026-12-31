#!/usr/bin/env node
/* The guards of the finish notifications job, each cut out of a copy of the repository in turn: with the cut in place the test that
 * carries that guard must fail. A guard whose test still passes without it is reported as not proven and the run exits 1. The
 * repository itself is never touched (the copy shares node_modules by a link).
 *   node scripts/notifications-guard-proof.mjs            all of them
 *   GUARD_ONLY=callback-needs-callstatus node scripts/notifications-guard-proof.mjs
 * The route guard ([job].js back under api/cron) is scripts/routing-guard-proof.mjs. */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });

const NA = 'api/_lib/nextAction.js';
const NA_SRC = 'src/lib/nextAction.js';
const CRON = 'api/_routes/cron-reminders.js';
const COV = 'api/_lib/coveragePush.js';

const GUARDS = [
  { name: 'callback-needs-callstatus', what: 'a callback counts only when callStatus says callback (the record picker writes callbackAt alone)', test: 'coverage-push-test.mjs',
    edits: [[NA, "  if (lead.callStatus === 'callback') return at;\n", "  if (lead.callStatus !== 'callback') return 0;\n"], [NA_SRC, "  if (lead.callStatus === 'callback') return at;\n", "  if (lead.callStatus !== 'callback') return 0;\n"]] },
  { name: 'callers-callback-is-robs', what: "a callback Billy set is Rob's again: it shows in his Next up and pushes him (Billy's Call Room 1b, the old behaviour)", test: 'coverage-push-test.mjs',
    edits: [[NA, "  if (callbackIsCallers(lead)) return 0;\n", ''], [NA_SRC, "  if (callbackIsCallers(lead)) return 0;\n", '']] },
  { name: 'backlog-guard', what: 'a reminder is pushed however late it is (the first live run after a dead cron floods)', test: 'minute-reminders-test.mjs',
    edits: [[CRON, 'const PUSH_WINDOW_MS = 10 * 60e3;', 'const PUSH_WINDOW_MS = 1e15;']] },
  { name: 'stamp-on-zero-delivered', what: 'a reminder no device took is stamped as sent', test: 'minute-reminders-test.mjs',
    edits: [[CRON, 'const took = !!res && Number(res.delivered) > 0;', 'const took = true;']] },
  { name: 'meeting-heads-up', what: 'no push 15 minutes before a meeting', test: 'coverage-push-test.mjs',
    edits: [[CRON, 'if (headsUpAt <= nowMs && !sent.has(hkey)) {', 'if (false) {']] },
  { name: 'meeting-raw-stage', what: 'a meeting is read from the raw stage field again (misses a deal, a record with no stage, the afterCall text)', test: 'coverage-push-test.mjs',
    edits: [[CRON, "  if (!l || !MEETING_STAGES.includes(normalizeStage(l))) return null;", "  if (!l || !['booked', 'won', 'client'].includes(l.stage)) return null;"]] },
  { name: 'payment-every-event', what: 'every Stripe event of one payment pushes', test: 'coverage-push-test.mjs',
    edits: [[COV, "    if (same) return { pushed: false, why: 'same-payment' };\n", '']] },
  { name: 'overdue-every-run', what: 'an overdue invoice pushes on every run, not once a day', test: 'coverage-push-test.mjs',
    edits: [[COV, " && nudges[l.id]?.day !== today);", ");"], [COV, "  if (gate.overdueDay === today) return out;\n", '']] },
  { name: 'overdue-no-cap', what: 'an overdue invoice is pushed forever, not three times', test: 'coverage-push-test.mjs',
    edits: [[COV, "export const OVERDUE_MAX_NUDGES = 3;", "export const OVERDUE_MAX_NUDGES = 1e9;"]] },
  { name: 'lead-sweep-hand-added', what: 'a lead Rob added by hand is told like a scraped one', test: 'coverage-push-test.mjs',
    edits: [[COV, "sourceId: { $exists: true, $ne: '' }, createdAt: { $gt: new Date(since) } }", "createdAt: { $gt: new Date(since) } }"]] },
  { name: 'lead-sweep-first-look', what: 'the first look tells Rob about every lead already in the CRM', test: 'coverage-push-test.mjs',
    edits: [[COV, "if (!gate.leadSweepMark) { out.patch = { leadSweepAt: stamp, leadSweepMark: nowMs }; return out; }", "if (!gate.leadSweepMark) gate = { ...gate, leadSweepMark: 1 };"]] },
  { name: 'calendly-first-poll', what: 'the first Calendly poll pushes every existing booking', test: 'coverage-push-test.mjs',
    edits: [[COV, "const first = !gate.calendlySeen || typeof gate.calendlySeen !== 'object';", "const first = false;"]] },
  { name: 'calendly-state-on-failure', what: 'a refused Calendly poll forgets what it knew', test: 'coverage-push-test.mjs',
    edits: [[COV, "catch (e) { patch.calendlyError = String(e?.code || 'network'); }", "catch (e) { patch.calendlyError = String(e?.code || 'network'); patch.calendlySeen = {}; }"]] },
  { name: 'calendly-stamp-undelivered', what: 'a booking no device took is marked announced', test: 'coverage-push-test.mjs',
    edits: [[COV, "if (booked.length && handled(await send(db, message(booked, 'Booked'), nowMs))) {", "await send(db, message(booked, 'Booked'), nowMs); if (booked.length) {"]] },
  { name: 'planner-zone', what: 'the New idea task is due at a fixed 13:00Z again (8:00 AM once daylight time ends on November 1)', test: 'dst-test.mjs',
    edits: [['api/planner.js', "  const at9 = (key) => new Date(zoneDateAt(key, 9, 0)).toISOString();", "  const at9 = (key) => `${key}T13:00:00.000Z`;"]] },
  { name: 'category-pref-ignored', what: 'a category switched off in Settings is pushed anyway', test: 'push-prefs-test.mjs',
    edits: [['api/_lib/pushCategories.js', "  if (PUSH_CATEGORY_IDS.includes(category) && cats[category] === false) return 'off';\n", ''], ['src/shared/pushCategories.js', "  if (PUSH_CATEGORY_IDS.includes(category) && cats[category] === false) return 'off';\n", '']] },
  { name: 'quiet-hours-ignored', what: 'quiet hours hold nothing back', test: 'push-prefs-test.mjs',
    edits: [['api/_lib/pushCategories.js', "  if (inQuiet(q, hour, min) && !(QUIET_PASSES.includes(category) && !q.reminders)) return 'quiet';\n", ''], ['src/shared/pushCategories.js', "  if (inQuiet(q, hour, min) && !(QUIET_PASSES.includes(category) && !q.reminders)) return 'quiet';\n", '']] },
  { name: 'send-without-verdict', what: 'sendPush no longer asks Settings before it sends', test: 'push-prefs-test.mjs',
    edits: [['api/_lib/notify.js', "  if (skipped) return { attempted: 0, delivered: 0, removed: 0, errors: [], skipped };\n", '']] },
  { name: 'silenced-retried', what: 'a reminder Settings silenced is treated as a failed push and tried again', test: 'push-prefs-test.mjs',
    edits: [[CRON, "      if (res && res.skipped) { silenced.push(it); outcomes.push(outcome(nowIso, it.key, it.kind, 'skipped', res.skipped)); delete tries[it.key]; continue; }\n", '']] },
  { name: 'call-without-category', what: 'a push call site forgets its category', test: 'push-prefs-test.mjs',
    edits: [['api/planner.js', ", category: 'client', test: lead.isTest === true });", ", test: lead.isTest === true });"]] },
  { name: 'sw-tap-swallowed', what: 'a tap that cannot drive any window opens nothing', test: 'sw-test.mjs',
    edits: [['public/sw.js', "    try { await self.clients.openWindow(url); } catch { /* nothing more can be done from here */ }\n", '']] },
  { name: 'sw-tag-dropped', what: 'a repeat of the same reminder stacks instead of replacing the banner', test: 'sw-test.mjs',
    edits: [['public/sw.js', "      ...(data.tag ? { tag: String(data.tag), renotify: true } : {}), // a repeat of the same thing replaces the banner on the lock screen\n", '']] },
  { name: 'url-not-an-app-screen', what: 'a payment push opens /clients/<id>, which the app reads as the clients list', test: 'coverage-push-test.mjs',
    edits: [[COV, "`${adminBase()}/clients?open=${encodeURIComponent(String(lead._id))}`", "`${adminBase()}/clients/${encodeURIComponent(String(lead._id))}`"]] },
  { name: 'import-no-push', what: 'the spreadsheet import pushes nothing', test: 'coverage-push-test.mjs',
    edits: [['api/_routes/leads-import.js', "if (created > 0) { try { await sendPush", "if (false) { try { await sendPush"]] },
];

let unproven = 0;
for (const g of GUARDS) {
  if (process.env.GUARD_ONLY && process.env.GUARD_ONLY !== g.name) continue;
  const dir = fs.mkdtempSync(path.join(tmpBase, 'guard-'));
  try {
    for (const d of ['api', 'src', 'scripts', 'public']) fs.cpSync(path.join(repoRoot, d), path.join(dir, d), { recursive: true, filter: (s) => !s.includes('.tmp-verify') });
    for (const f of ['package.json', 'vercel.json']) if (fs.existsSync(path.join(repoRoot, f))) fs.copyFileSync(path.join(repoRoot, f), path.join(dir, f));
    fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(dir, 'node_modules'));
    let applied = true;
    for (const [file, from, to] of g.edits) {
      const p = path.join(dir, file); const text = fs.readFileSync(p, 'utf8');
      if (text.split(from).length !== 2) { console.log(`FAIL ${g.name}: "${from.slice(0, 60)}" is not in ${file} exactly once`); applied = false; break; }
      fs.writeFileSync(p, text.replace(from, () => to));
    }
    if (!applied) { unproven++; continue; }
    const r = spawnSync(process.execPath, [path.join(dir, 'scripts', g.test)], { encoding: 'utf8', cwd: dir, timeout: 240000 });
    const out = (r.stdout || '') + (r.stderr || '');
    const fails = out.split('\n').filter(l => l.startsWith('  FAIL '));
    const good = r.status !== 0 && (fails.length > 0 || /Error|Exception/.test(out));
    if (!good) unproven++;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${g.name}: ${good ? `${fails.length || 'the'} check(s) fail${fails[0] ? `, first: ${fails[0].trim().slice(5, 110)}` : ' (the test crashed)'}` : `${g.test} still passes without it`}  (${g.what})`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
console.log(unproven ? `\n${unproven} guard(s) not proven.` : `\nall guards are proven (each cut makes ${GUARDS.length === 1 ? 'its' : 'a'} test fail).`);
process.exit(unproven ? 1 : 0);
