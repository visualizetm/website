#!/usr/bin/env node
/* Proof that each custom forms guard is what stops its fault (custom forms job; docs/FORMS-CONTRACT.md). For every cut: copy api/
 * and src/ to a temp tree under .tmp-verify/, put that one fault back into the real source (one or more exact string
 * replacements, each of which must be found), run scripts/forms-test.mjs against the copy (FORMS_ROOT) and require it to FAIL.
 * A cut whose source text is not found is itself a failure, so a renamed guard cannot make this pass quietly. A cut copy that
 * throws counts as caught, and the line says so.
 * The forms link fix adds cuts that run scripts/forms-link-lib-test.mjs (the next path allowlist and the Send sheet's link)
 * on the copy, and BUILT cuts: the copy is built and served on PROOF_PORT (4394) and scripts/forms-link-test.mjs must fail
 * on the named check (slow, a build each; GUARD_BUILT=0 skips them).
 * Portal asks adds five cuts (the ask's push text, the Responses read's cast and account, Send changes in place, the
 * autosave limiter), each of which must fail its own named check (flag), not merely some check.
 * The inline forms job adds five more, each on its own named check: the layout check out of formOpenToClient both ways (a
 * placed form stops opening; any draft opens), placedFormIds without accountLead, Rob's layout save pushing, and Let them know
 * carrying the form's title.
 *   node scripts/forms-guard-proof.mjs                  every cut
 *   GUARD_ONLY=no-task,consent node scripts/forms-guard-proof.mjs */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';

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
    "requests = requests.map(r => { const taskId = `fr${r.id.slice(1)}`.slice(0, 24); tasks.push({ id: taskId, text: requestTaskText(r, business(lead)), note: r.text.slice(0, 300), url: r.files[0] || '', due: today5(), source: 'manual', listName: REQUESTS_LIST }); return { ...r, taskId }; });",
    'requests = requests.map(r => ({ ...r }));']] },
  'task-not-written': { what: "the tasks made but the lead's checklists never written", edits: [[LIB,
    '(doc) => ({ $set: { checklists: tasks.reduce(add, normalizeChecklists(doc.checklists || [])), \'portal.lastAnswerAt\': at, updatedAt: new Date(now) } })',
    '() => ({ $set: { \'portal.lastAnswerAt\': at, updatedAt: new Date(now) } })']] },
  /* Two sends at once, and a list written over what landed in between. */
  'send-twice': { what: 'a form taken once not claimed before a send is written', flag: /sent from two phones at the same moment/, edits: [[LIB, "    if (!mine?.matchedCount) return { ok: false, status: 409, error: 'I already have your answers. Message me to change one.' };\n", '']] },
  'send-lost': { what: 'a send that was never saved keeping the form', flag: /a send whose task never saved is a 503/, edits: [[LIB, '    if (!r.ok) await giveBack();\n', '']] },
  'send-stuck': { what: 'the form marked answered before her answers are stored', flag: /a send that dies half way/, edits: [[LIB, "{ $set: { sendingAt: at } }", "{ $set: { sendingAt: at, status: 'answered', answeredAt: at } }"]] },
  'send-hold': { what: 'a send or a save beside one that is being written', flag: /a send that dies half way/, edits: [[DOOR, '  if (sendIsOut(form)) return notSaved(res);\n', '']] },
  'lists-over': { what: "the lead's lists written without asking for the ones that were read", flag: /land while her send is being written/, edits: [['api/_lib/listWrite.js', "{ _id, ...asRead(doc, ['checklists', ...also]) }", '{ _id }']] },
  'done-alone': { what: 'a Done kept when its task could not be saved', flag: /a Done whose task never saved is a 503/, edits: [[LIB, "    if (!saved.ok && !saved.stop) return { ok: false, status: 503, error: NOT_SAVED };\n", '']] },
  /* b. a collect form making requests (both copies of the schema) */
  'collect-requests': { what: 'requestsFromAnswers making requests for a collect form', edits: both(
    "  if (!form || form.mode !== 'change') return [];\n  const at = new Date(now).toISOString();",
    '  if (!form) return [];\n  const at = new Date(now).toISOString();') },
  /* c. a round used by a collect form */
  'collect-round-switch': { what: 'sanitizeForm letting a collect form keep usesRound', edits: both(
    "    usesRound: mode === 'change' && !!(has('usesRound') ? b.usesRound : prev.usesRound),",
    "    usesRound: !!(has('usesRound') ? b.usesRound : prev.usesRound),") },
  'collect-round-write': { what: 'the round write in the collect branch of a send', edits: [[LIB,
    "  } else {\n    tasks.push({ text: `Read ${form.title} answers`",
    "  } else {\n    { const projects = await projectsOf(db, lead); const p = newestActiveProject(lead, projects); if (p) { roundUsed = revisionsUsed(p) + 1; await db.collection('projects').updateOne({ _id: p._id }, { $set: { 'revisions.used': roundUsed, 'revisions.log': [...(p.revisions?.log || []), { at, note: `Form: ${form.title}`, extra: false }] } }); } }\n    tasks.push({ text: `Read ${form.title} answers`"]] },
  /* d. a door action reading a token instead of the session */
  'door-body-token': { what: 'the form actions taking the lead from a token in the body', edits: [[DOOR,
    'async function formAction(db, lead, token, b, res) {\n',
    "async function formAction(db, lead, token, b, res) {\n  if (b.token) { const other = await db.collection('call_leads').findOne({ 'portal.token': String(b.token) }); if (other) lead = other; }\n"]] },
  'door-query-token': { what: 'the form actions answering a token in the query with no session', edits: [[DOOR,
    '  const home = await clientFor(db, req);\n',
    "  const home = String(req.body?.action || '').startsWith('form_') && req.query?.token ? await db.collection('call_leads').findOne({ 'portal.token': String(req.query.token) }) : await clientFor(db, req);\n"]] },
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
    "{ title: 'Rob has a question', body: 'Open the app to answer it.' }",
    "{ title: 'Rob has a question', body: next.question }"]] },
  /* h2. a business hidden from the client ringing their phone, and a second business's push opening the first one (portal next) */
  'push-hidden-business': { what: 'a push about a business the client cannot see', edits: [[LIB,
    'if (!lead || !deviceLeadId(lead)) return null;',
    'if (!lead) return null;']] },
  'push-wrong-business': { what: "a second business's push opening the account's own page", edits: [[LIB,
    'const at = appBase(lead) || (inside',
    "const at = '' || (inside"]] },
  'push-home-business': { what: "a question about the first business opening All businesses, where it is not shown", edits: [[LIB,
    "body: 'Open the app to answer it.' }, { inside: true });",
    "body: 'Open the app to answer it.' });"]] },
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
  /* l. the forms link fix, the door: the client's own closed form told apart, and nobody else's. */
  'closed-as-404': { what: "the old door: the client's own closed form the same 404 as anything else", edits: [[DOOR,
    "  if (f && f.status === 'closed') return 'closed';\n", '']] },
  'closed-any-client': { what: "the closed answer reading any client's form, so a 409 tells another client's form exists", edits: [[DOOR,
    "  if (f && f.status === 'closed') return 'closed';\n",
    "  const anyF = await db.collection('forms').findOne({ _id, deleted: { $ne: true } });\n  if (anyF && anyF.status === 'closed') return 'closed';\n"]] },
  /* m. the next path allowlist and the Send sheet's link (forms-link-lib-test on the copy). */
  'next-any-path': { what: 'safeNext keeping any path that starts with a slash', test: 'forms-link-lib-test.mjs', edits: [['src/clientapp/nextPath.js',
    "  return FORM_PATH.test(p) || TAB_PATHS.includes(p) || BUILT_TAB.test(p) || BIZ_PATH.test(p) || POSTS_PATH.test(p) ? p : '';", "  return p.startsWith('/') ? p : '';"]] },
  'next-unchecked-out': { what: 'takeNext trusting what storage holds', test: 'forms-link-lib-test.mjs', edits: [['src/clientapp/nextPath.js',
    "st.removeItem(NEXT_KEY); return safeNext(v); }", 'st.removeItem(NEXT_KEY); return v; }']] },
  'send-plain-link': { what: 'the old Send sheet: the plain form link to a client with no code', test: 'forms-link-lib-test.mjs', edits: [['src/lib/formLink.js',
    '  if (codeIsSet(acct)) return { url: plain, setup: false, noApp: false };', '  return { url: plain, setup: false, noApp: false };']] },
  'send-token-with-code': { what: 'the setup link (with its token) sent to a client who has a code', test: 'forms-link-lib-test.mjs', edits: [['src/lib/formLink.js',
    '  if (codeIsSet(acct)) return { url: plain, setup: false, noApp: false };\n', '']] },
  'planner-own-token': { what: "a linked business with no app to show in sent its own planner link, which opens nothing", test: 'forms-link-lib-test.mjs', flag: /never the business's own token/, edits: [['src/shared/plannerLinks.js',
    '  if (!own || (!acct && lead.portal?.homeId)) return NONE;', '  if (!own) return NONE;']] },
  'planner-token-with-code': { what: 'the planner link still the setup link (with its token) once their code is set', test: 'forms-link-lib-test.mjs', flag: /a portal and a code: Posts, with no token/, edits: [['src/shared/plannerLinks.js',
    '  if (codeIsSet(acct)) return { url: `${CLIENT_APP_BASE}${path}`, setup: false, inApp: true };\n', '']] },
  /* n. portal asks (docs/PORTAL-ASKS-DECISIONS.md): each cut must fail its own named check in forms-test (flag). */
  'ask-push-text': { what: "the ask's push carrying the question", flag: /holds no part of the question/, edits: [[ROUTE,
    "{ title: 'Rob asked you something', body: 'Open the app to answer it.' }", "{ title: 'Rob asked you something', body: question }"]] },
  'responses-cast': { what: 'the Responses read taking the lead from the query uncast', flag: /the responses read casts the lead/, edits: [[ROUTE,
    "const l = typeof q.lead === 'string' ? idOf(q.lead) : null;", 'const l = q.lead;']] },
  'responses-account': { what: "the Responses read listing forms past the client's account", flag: /another client's response is not in it/, edits: [[ROUTE,
    'const list = await forms.find({ leadId: { $in: ids }, deleted: { $ne: true } })', 'const list = await forms.find({ deleted: { $ne: true } })'], [ROUTE,
    "find({ formId: { $in: [...byForm.keys()] }, leadId: { $in: ids } })", 'find({ formId: { $in: [...byForm.keys()] } })']] },
  'resend-new-row': { what: 'Send changes adding a second response instead of updating hers', flag: /updates the same response in place/, edits: [[LIB,
    '  if (resend) {\n    const had = await sentRow(db, form, lead);', '  if (false) {\n    const had = await sentRow(db, form, lead);']] },
  'pfsave-rate': { what: 'the autosave limiter back at 60 an hour', flag: /240 autosaves in an hour all save/, edits: [[DOOR,
    "form_save: [240, HOUR, 'Give it a minute and try again.']", "form_save: [60, HOUR, 'Give it a minute and try again.']"]] },
  /* o. placed forms (inline forms job, docs/INLINE-FORMS-DECISIONS.md): each cut must fail its own named check in forms-test. */
  'placed-no-layout': { what: 'the layout check removed from formOpenToClient, so a placed form stops opening', flag: /a placed form is open to her/, edits: [[LIB,
    '  return (placed || await placedFormIds(db, lead)).has(String(form._id));', '  return false;']] },
  'placed-any-draft': { what: 'the layout check removed the other way, so any draft opens', flag: /before it is placed, a draft is the one 404/, edits: [[LIB,
    '  return (placed || await placedFormIds(db, lead)).has(String(form._id));', '  return true;']] },
  'placed-no-account': { what: 'placedFormIds reading the layouts without accountLead, so a hidden business counts as placed', flag: /hidden business's form, even named on the home's layout, is not placed|Let them know on a hidden business/, edits: [[LIB,
    '  if (!home || !(await accountLead(db, home, String(me._id), PLACE_PROJECTION))) return out;', '  if (!home) return out;']] },
  'placing-pushes': { what: "Rob's layout save pushing the client", flag: /placing pushes nothing/, edits: [['api/_lib/portalAccount.js',
    '    await col.updateOne({ _id: lead._id }, { $set: { ...set, updatedAt: now } });',
    "    await col.updateOne({ _id: lead._id }, { $set: { ...set, updatedAt: now } });\n    if (set['portal.layout']) { try { await (await import('./notify.js')).sendClientPush(db, String(lead._id), { title: 'Rob added a form to your app', body: 'Open the app to fill it in.' }); } catch { /* the cut */ } }"]] },
  'notify-text': { what: "Let them know carrying the form's title", flag: /Let them know carries no text of the form/, edits: [[ROUTE,
    "body: 'Open the app to fill it in.', url, tag:", 'body: form.title, url, tag:']] },
};
/* The forms link fix's screens: each old behaviour built and served, forms-link-test must fail on the named check. */
const BUILT = {
  'wrong-account-closed': { what: 'the old form screen: a 404 reads This form is closed', flag: /wrong account card/, edits: [['src/clientapp/forms/formCore.jsx',
    "      else if (r.status === 404) setStatus(readOnly ? 'gone' : 'elsewhere');", "      else if (r.status === 404) setStatus('gone');"]] },
  'path-dropped': { what: 'the old tab route: a signed out form link drops its path', flag: /after the code it lands on the form/, edits: [['src/clientapp/ClientApp.jsx',
    'const tabRoute = (el) => gate(me?.signedIn ? el : <ToSignIn />);', "const tabRoute = (el) => gate(me?.signedIn ? el : <Navigate to={appPath('/')} replace />);"]] },
  'setup-next-ignored': { what: "the old setup link: its next path ignored", flag: /sets it from the setup link and lands on the form/, edits: [['src/clientapp/ClientApp.jsx',
    'const n = linkNext || kept;', 'const n = kept;']] },
  'stamp-no-keepalive': { what: 'the sent stamp without keepalive, lost when Messages takes the phone', flag: /with keepalive/, edits: [['src/lib/formsApi.js',
    "{ method: 'POST', body: { id, via }, keepalive: true }", "{ method: 'POST', body: { id, via } }"]] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const builtIds = process.env.GUARD_BUILT === '0' ? [] : Object.keys(BUILT).filter(id => !only.length || only.includes(id));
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
  const test = CUTS[id].test || 'forms-test.mjs';
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', test)], { env: { ...process.env, FORMS_ROOT: root }, encoding: 'utf8', timeout: 300000 });
  const failed = (r.stdout || '').split('\n').filter(l => /^\s*FAIL /.test(l)).map(l => l.trim().slice(5, 120));
  /* A cut with a flag must fail that named check, not just any check (portal asks). */
  if (CUTS[id].flag && !failed.some(l => CUTS[id].flag.test(l))) { bad++; console.log(`FAIL ${id} (${what}): ${test.replace('.mjs', '')} did not fail the named check (${failed[0] || 'nothing failed'})`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  if (r.status !== 0) console.log(`ok   ${id} (${what}): ${test.replace('.mjs', '')} fails (${failed.length} check${failed.length === 1 ? '' : 's'}${failed[0] ? `, first: ${failed[0]}` : `, it threw: ${String(r.stderr || '').split('\n').find(Boolean) || 'no output'}`})`);
  else { bad++; console.log(`FAIL ${id} (${what}): ${test.replace('.mjs', '')} still passes with the fault put back`); }
  fs.rmSync(root, { recursive: true, force: true });
}
const PORT = Number(process.env.PROOF_PORT || 4394);
const BASE_URL = `http://127.0.0.1:${PORT}`;
for (const id of builtIds) {
  const { what, flag, edits } = BUILT[id];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `forms-built-${id}-`));
  for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
  let missing = '';
  for (const [file, from, to] of edits) { const f = path.join(tmp, file); const src = fs.readFileSync(f, 'utf8'); if (!src.includes(from)) { missing = file; break; } fs.writeFileSync(f, src.replace(from, to)); }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', timeout: 600000 });
  if (build.status !== 0) { bad++; console.log(`FAIL ${id}: the faulted copy did not build: ${(build.stderr || build.stdout || '').slice(-300)}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
  await new Promise(res => setTimeout(res, 3500));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'forms-link-test.mjs')], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: BASE_URL, FORMS_SHOTS: '' }, encoding: 'utf8', timeout: 900000 });
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  await new Promise(res => setTimeout(res, 800));
  fs.rmSync(tmp, { recursive: true, force: true });
  const line = (r.stdout || '').split('\n').find(l => /^\s*FAIL /.test(l) && flag.test(l));
  if (r.status !== 0 && line) console.log(`ok   ${id} (${what}): forms-link-test fails (${line.trim().slice(5, 120)})`);
  else { bad++; console.log(`FAIL ${id} (${what}): forms-link-test let the fault through (exit ${r.status})`); }
}
const total = ids.length + builtIds.length;
console.log(bad ? `\n${bad} of ${total} cuts were not caught.` : `\nAll ${total} custom forms faults are caught (forms-test, forms-link-lib-test, forms-link-test).`);
process.exit(bad ? 1 : 0);
