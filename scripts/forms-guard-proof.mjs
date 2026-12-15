#!/usr/bin/env node
/* Proof that each custom forms guard is what stops its fault (custom forms job; docs/FORMS-CONTRACT.md). For every cut: copy api/
 * and src/ to a temp tree under .tmp-verify/, put that one fault back into the real source (one or more exact string
 * replacements, each of which must be found), run scripts/forms-test.mjs against the copy (FORMS_ROOT) and require it to FAIL.
 * A cut whose source text is not found is itself a failure, so a renamed guard cannot make this pass quietly. A cut copy that
 * throws counts as caught, and the line says so.
 *   node scripts/forms-guard-proof.mjs                  every cut
 *   GUARD_ONLY=no-task,consent node scripts/forms-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SCHEMA = 'src/shared/formFields.js';
const MIRROR = 'api/_lib/formFields.js';
const LIB = 'api/_lib/forms.js';
const ROUTE = 'api/_routes/forms.js';
const DOOR = 'api/_routes/portal-public.js';
/* A fault in the schema goes into both copies, so the mirror check holds and the behaviour checks are what catch it. */
const both = (from, to) => [[SCHEMA, from, to], [MIRROR, from, to]];

/* cut id -> { what, edits: [[file, exact source, the fault]] } */
const CUTS = {
  /* a. a request without a task */
  'no-task': { what: 'a request written with no addTask and no taskId', edits: [[LIB,
    "requests = requests.map(r => { const taskId = `fr${r.id.slice(1)}`.slice(0, 24); lists = addTask(lists, listId(), { id: taskId, text: requestTaskText(r, business(lead)), note: r.text.slice(0, 300), url: r.files[0] || '', due: today5(), source: 'manual', listName: REQUESTS_LIST }); return { ...r, taskId }; });",
    'requests = requests.map(r => ({ ...r }));']] },
  'task-not-written': { what: "the tasks made but the lead's checklists never written", edits: [[LIB,
    "await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { checklists: lists, updatedAt: new Date(now) } });",
    "await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { updatedAt: new Date(now) } });"]] },
  /* b. a collect form making requests (both copies of the schema) */
  'collect-requests': { what: 'requestsFromAnswers making requests for a collect form', edits: both(
    "  if (!form || form.mode !== 'change') return [];\n  const at = new Date(now).toISOString();",
    '  if (!form) return [];\n  const at = new Date(now).toISOString();') },
  /* c. a round used by a collect form */
  'collect-round-switch': { what: 'sanitizeForm letting a collect form keep usesRound', edits: both(
    "    usesRound: mode === 'change' && !!(has('usesRound') ? b.usesRound : prev.usesRound),",
    "    usesRound: !!(has('usesRound') ? b.usesRound : prev.usesRound),") },
  'collect-round-write': { what: 'the round write in the collect branch of a send', edits: [[LIB,
    "  } else {\n    lists = addTask(lists, lists.find(l => l.name === 'Portal')?.id || ''",
    "  } else {\n    { const projects = await projectsOf(db, lead); const p = newestActiveProject(lead, projects); if (p) { roundUsed = revisionsUsed(p) + 1; await db.collection('projects').updateOne({ _id: p._id }, { $set: { 'revisions.used': roundUsed, 'revisions.log': [...(p.revisions?.log || []), { at, note: `Form: ${form.title}`, extra: false }] } }); } }\n    lists = addTask(lists, lists.find(l => l.name === 'Portal')?.id || ''"]] },
  /* d. a door action reading a token instead of the session */
  'door-body-token': { what: 'the form actions taking the lead from a token in the body', edits: [[DOOR,
    'async function formAction(db, lead, token, b, res) {\n',
    "async function formAction(db, lead, token, b, res) {\n  if (b.token) { const other = await db.collection('call_leads').findOne({ 'portal.token': String(b.token) }); if (other) lead = other; }\n"]] },
  'door-query-token': { what: 'the form actions answering a token in the query with no session', edits: [[DOOR,
    '  const lead = await clientFor(db, req);\n',
    "  const lead = String(req.body?.action || '').startsWith('form_') && req.query?.token ? await db.collection('call_leads').findOne({ 'portal.token': String(req.query.token) }) : await clientFor(db, req);\n"]] },
  /* e. an answer field outside the whitelist */
  'unknown-keys': { what: 'sanitizeAnswers keeping keys the form does not have', edits: both(
    '    const clean = {};\n    for (const f of fields) {',
    '    const clean = { ...src };\n    for (const f of fields) {') },
  /* f. an upload past safeUrl */
  'upload-any': { what: 'ownUpload accepting any URL', edits: [[LIB,
    "export const ownUpload = (u) => { const v = safeUrl(u, 600); const cloud = cloudName(); if (!/^https:\\/\\/res\\.cloudinary\\.com\\//i.test(v)) return ''; if (cloud && !v.startsWith(`https://res.cloudinary.com/${cloud}/`)) return ''; return v; };",
    "export const ownUpload = (u) => String(u ?? '').trim().slice(0, 600);"]] },
  'upload-any-https': { what: 'an upload checked by safeUrl alone, not the studio cloud', edits: [[LIB,
    'export const ANSWER_CHECK = { url: (v) => safeUrl(v, 600), file: ownUpload };',
    'export const ANSWER_CHECK = { url: (v) => safeUrl(v, 600), file: (v) => safeUrl(v, 600) };']] },
  /* g. send without the tap */
  'created-sent': { what: 'POST creating a form already sent', edits: [[ROUTE,
    "...base, status: 'draft', sentAt: '', sentVia: '',",
    "...base, status: 'sent', sentAt: at, sentVia: '',"]] },
  'patch-sent': { what: 'PATCH accepting status sent on a draft', edits: [[ROUTE,
    "(b.set.status === 'closed' || (b.set.status === 'sent' && form.status === 'closed'))",
    "(b.set.status === 'closed' || b.set.status === 'sent')"]] },
  /* h. a push carrying answer text */
  'push-rob-text': { what: "Rob's push after a send carrying the request text", edits: [[LIB,
    "body: extra ? 'An extra round. Open the record to read them.' : 'Open the record to read them.',",
    "body: requests.map(q => q.title).join(', ') || (extra ? 'An extra round. Open the record to read them.' : 'Open the record to read them.'),"]] },
  'push-client-question': { what: "the client's Need more info push carrying the question", edits: [[LIB,
    "{ title: 'Rob has a question', body: 'Open the app to answer it.',",
    "{ title: 'Rob has a question', body: next.question,"]] },
  'push-rob-reply': { what: "Rob's push after a reply carrying the answer", edits: [[LIB,
    "body: 'Open the request to read it.',",
    'body: next.answer,']] },
  /* i. the due reminder pushing twice */
  'due-twice': { what: 'the dueRemindedAt claim removed from the due reminder', edits: [[LIB,
    "const claim = await db.collection('forms').updateOne({ _id: f._id, dueRemindedAt: { $exists: false } }, { $set: { dueRemindedAt: new Date(now).toISOString() } });",
    'const claim = { modifiedCount: 1 };']] },
  /* j. the mirror drifting (one byte, in a comment, so only the mirror check can see it) */
  'mirror-drift': { what: 'one byte changed in api/_lib/formFields.js only', edits: [[MIRROR,
    '/* Custom forms, the schema (custom forms job, milestone 1).',
    '/* Custom forms, the schema (custom forms job, milestone 2).']] },
  /* k. the Testimonials consent bypassed. The consent has two holds, each enough alone: unanswered's single option rule, and
     answerOf turning a box left unticked into undefined. Cutting the rule alone changes nothing a send can reach (no value with
     the box unticked ever gets to unanswered), so the cut takes both: the rule out, and an unticked box kept as []. */
  consent: { what: 'the single option required checkbox rule removed from unanswered, an unticked box kept as []', edits: [
    ...both("const unanswered = (f, v) => v === undefined || (f.type === 'checks' && f.required && f.options.length === 1 && !(Array.isArray(v) && v.includes(f.options[0])));",
      'const unanswered = (f, v) => v === undefined;'),
    ...both('return picked.length ? [...new Set(picked)] : undefined; }', 'return [...new Set(picked)]; }'),
  ] },
  'consent-template': { what: "the Testimonials consent question no longer required", edits: both(
    "q('checks', 'Okay to post this on the website?', { required: true, options: ['Yes, okay to post'] })",
    "q('checks', 'Okay to post this on the website?', { required: false, options: ['Yes, okay to post'] })") },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const base = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(base, { recursive: true });
let bad = 0;
for (const id of ids) {
  const { what, edits } = CUTS[id];
  const root = fs.mkdtempSync(path.join(base, `forms-cut-${id}-`));
  fs.cpSync(path.join(repoRoot, 'api'), path.join(root, 'api'), { recursive: true });
  fs.cpSync(path.join(repoRoot, 'src'), path.join(root, 'src'), { recursive: true });
  let missing = '';
  for (const [file, from, to] of edits) {
    const f = path.join(root, file);
    const src = fs.readFileSync(f, 'utf8');
    if (!src.includes(from)) { missing = file; break; }
    fs.writeFileSync(f, src.replace(from, to));
  }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'forms-test.mjs')], { env: { ...process.env, FORMS_ROOT: root }, encoding: 'utf8', timeout: 300000 });
  const failed = (r.stdout || '').split('\n').filter(l => /^\s*FAIL /.test(l)).map(l => l.trim().slice(5, 120));
  if (r.status !== 0) console.log(`ok   ${id} (${what}): forms-test fails (${failed.length} check${failed.length === 1 ? '' : 's'}${failed[0] ? `, first: ${failed[0]}` : `, it threw: ${String(r.stderr || '').split('\n').find(Boolean) || 'no output'}`})`);
  else { bad++; console.log(`FAIL ${id} (${what}): forms-test still passes with the fault put back`); }
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} of ${ids.length} cuts were not caught.` : `\nAll ${ids.length} custom forms faults are caught by forms-test.`);
process.exit(bad ? 1 : 0);
