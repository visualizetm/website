#!/usr/bin/env node
/* Proof that each Google Calendar guard is what stops the fault (the Google Calendar job). For every cut: copy api/ to a temp tree,
 * put that one fault back into the real source, run scripts/gcal-test.mjs against the copy (GCAL_ROOT) and require it to FAIL.
 * A cut that finds nothing to replace is itself a failure, so a renamed guard cannot make this pass quietly.
 *   node scripts/gcal-guard-proof.mjs            every cut
 *   GUARD_ONLY=create-attendee,token node scripts/gcal-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const GCAL = '_lib/gcal.js';
const MEET = '_lib/meetings.js';
const CALLER = '_routes/caller.js';
const EVENTS = '_routes/calendly-events.js';
/* cut id -> [file under api/, exact source, the fault] */
const CUTS = {
  'create-attendee': [GCAL, "conferenceData: { createRequest: { requestId:", "attendees: [{ email: 'lead@example.com' }], conferenceData: { createRequest: { requestId:"],
  'create-sendupdates': [GCAL, "{ query: { conferenceDataVersion: '1', sendUpdates: 'none' }, body }", "{ query: { conferenceDataVersion: '1', sendUpdates: 'all' }, body }"],
  'caller-attendee': [CALLER, "const onGoogle = (await bookMeeting(db, lead, booked, { set: rest, write: (s) => writeLead(db, lead, s, ctx, now), now })).gcal === 'created';",
    "const onGoogle = (await bookMeeting(db, lead, booked, { set: rest, write: (s) => writeLead(db, lead, s, ctx, now), now })).gcal === 'created'; if (req.body?.attendee) { const { inviteToEvent } = await import('../_lib/gcal.js'); const fresh = await db.collection('call_leads').findOne({ _id: lead._id }); if (fresh?.meeting?.gcal?.eventId) await inviteToEvent(db, fresh.meeting.gcal.eventId, String(req.body.attendee)); }"],
  'private-note': [MEET, "const lines = [name, '', `${first ? `Hi ${first}, ` : ''}", "const lines = [name, String(lead?.notes || ''), '', `${first ? `Hi ${first}, ` : ''}"],
  token: [GCAL, "line, testingNote: TESTING_NOTE, variables: GCAL_ENV };", "line, testingNote: TESTING_NOTE, variables: GCAL_ENV, token: doc?.token || '' };"],
  'failure-undoes': [MEET, "  await failed(db, lead, meeting, want, save, now);\n", "  await failed(db, lead, meeting, want, save, now);\n  if (want === 'create') await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { meeting: null } });\n"],
  'title-cached': [EVENTS, "items = r.items; gcache.set(key, { at: Date.now(), items });", "items = r.items; gcache.set(key, { at: Date.now(), items }); await db.collection('settings').updateOne({ _id: 'rate:gcalevents:primary' }, { $set: { at: Date.now(), items } }, { upsert: true });"],
};
/* Calendar job, part A: the old concatenation back in email.js, and the Gmail token back in the backup. */
CUTS['admin-url'] = ['_routes/email.js', "const adminBase = (req) => adminOrigin(req);", "const adminBase = (req) => String(process.env.ADMIN_URL || 'https://admin.visualizeclients.com').replace(/\\/+$/, '');"];
CUTS['backup-gmail-token'] = ['_routes/backup.js', ".filter(r => !/^rate:/.test(String(r._id)) && r._id !== 'client-log' && r._id !== 'gcal').map(settingsRow)", ".filter(r => !/^rate:/.test(String(r._id)) && r._id !== 'client-log' && r._id !== 'gcal')"];
CUTS['backup-secret-keys'] = ['_routes/backup.js', "    out.collections[name] = withoutSecrets(out.collections[name]);\n", ""];
/* Calendar job, part A, task to Google: a cron writing an event, an invite without the tap, a hidden CRM item drawn on the main view,
   an event left behind after a delete. The layer cut lives in src/, so every cut copies src/ too and gcal-test reads both from the copy. */
CUTS['task-cron'] = ['_routes/cron-daily.js', "  const settings = db.collection('settings');\n  const today = zoneDayKey(Date.now());", "  const settings = db.collection('settings');\n  { const { syncTaskEvents } = await import('../_lib/taskGcal.js'); for (const l of await leads.find({}).toArray()) await syncTaskEvents(db, {}, l.checklists || [], { leadId: l._id }); }\n  const today = zoneDayKey(Date.now());"];
CUTS['task-invite'] = ['_lib/gcal.js', "  const body = { summary, description, start: { dateTime: new Date(startMs).toISOString(), timeZone: ZONE }, end: { dateTime: new Date(endMs).toISOString(), timeZone: ZONE } };", "  const body = { summary, description, attendees: [{ email: 'lead@example.com' }], start: { dateTime: new Date(startMs).toISOString(), timeZone: ZONE }, end: { dateTime: new Date(endMs).toISOString(), timeZone: ZONE } };"];
CUTS['layer-main'] = ['../src/lib/calendarLayers.js', "    if (isMainRow(e)) { main.push(e); continue; }", "    if (isMainRow(e) || layerOf(e)) { main.push(e); continue; }"];
CUTS['task-left-behind'] = ['_lib/taskGcal.js', "  const gone = [...prev.values()].filter(it => !seen.has(String(it.id)) && it.gcalEventId).map(it => it.gcalEventId);", "  const gone = [];"];
const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const base = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(base, { recursive: true });
let bad = 0;
for (const id of ids) {
  const [file, from, to] = CUTS[id];
  const root = fs.mkdtempSync(path.join(base, `gcal-cut-${id}-`));
  fs.cpSync(path.join(repoRoot, 'api'), path.join(root, 'api'), { recursive: true });
  fs.cpSync(path.join(repoRoot, 'src'), path.join(root, 'src'), { recursive: true });
  const f = path.join(root, 'api', file);
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes(from)) { bad++; console.log(`FAIL ${id}: the guard's source was not found in api/${file}`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  fs.writeFileSync(f, src.replace(from, to));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'gcal-test.mjs')], { env: { ...process.env, GCAL_ROOT: root }, encoding: 'utf8', timeout: 300000 });
  const failed = (r.stdout || '').split('\n').filter(l => /^\s*FAIL /.test(l)).map(l => l.trim().slice(5, 110));
  if (r.status !== 0 && (failed.length || r.status)) console.log(`ok   ${id}: gcal-test fails (${failed.length} check${failed.length === 1 ? '' : 's'}${failed[0] ? `, first: ${failed[0]}` : ', it threw'})`);
  else { bad++; console.log(`FAIL ${id}: gcal-test still passes with the fault put back`); }
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} of ${ids.length} cuts were not caught.` : `\nAll ${ids.length} Google Calendar faults are caught by gcal-test.`);
process.exit(bad ? 1 : 0);
