#!/usr/bin/env node
/* Proof that each portal builder guard (one client, a Main portal, a portal per business) is what stops the bad request. For
 * every guard: copy api/ to a temp tree, put the guard back as its fault in the real source, run the same checks
 * (scripts/portal-lib.mjs, the pb- guards) and require that the guard's own check FAILS. A cut that finds nothing to remove is
 * itself a failure. The older portal guards are portal-guard-proof.mjs's.
 * Then the block schema and the page it draws (portal next): each rule put back as its fault in a copy of api/ and src/, and
 * scripts/portal-blocks-test.mjs, run on that copy, must fail on the check that names it.
 *   node scripts/portal-builder-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { runPortal, repoRoot } from './portal-lib.mjs';

const PA = '_lib/portalAccount.js';
const PP = '_routes/portal-public.js';
const CL = '_routes/call-leads.js';
const AP = '_routes/app-public.js';
const CA = '_routes/client-app.js';
const FL = '_lib/forms.js';
const CUTS = {
  'pb-link-write': [[PA, "{ $set: { 'portal.homeId': String(lead._id), 'portal.shown': true, updatedAt: now } }", "{ $set: { updatedAt: now } }"]],
  'pb-link-code': [[PA, 'if (codeIsSet(target)) return', 'if (false && codeIsSet(target)) return']],
  'pb-link-elsewhere': [[PA, 'if (target.portal?.homeId && target.portal.homeId !== String(lead._id)) return', 'if (false) return']],
  'pb-link-third': [[PA, "if (lead.portal?.homeId) return err(res, 409, 'That business sits under", "if (false) return err(res, 409, 'That business sits under"]],
  'pb-link-cast': [[PA, 'const k = idStr(id); return k ? col.findOne({ _id: leadKey(k),', 'return id ? col.findOne({ _id: id,']],
  'pb-link-create': [[PA, "source: 'portal', checklists: [], createdAt: now, updatedAt: now, portal: { homeId: String(lead._id), shown: true } };", "source: 'portal', checklists: [], createdAt: now, updatedAt: now, portal: {} };"]],
  'pb-order': [[PA, 'if (asked.length !== rest.length || !rest.every(x => asked.includes(x))) return', 'if (!asked.length) return']],
  'pb-unlink': [[PA, "{ $set: { 'portal.homeId': '', 'portal.shown': false, updatedAt: now } }", '{ $set: { updatedAt: now } }']],
  /* The guard is the sanitize whitelist plus a merge that only carries what was stored: the fault lets the request's portal keys in. */
  'pb-forged-home': [
    [CL, "    portal: b.portal && typeof b.portal === 'object' ? {\n      regenerate: b.portal.regenerate === true,", "    portal: b.portal && typeof b.portal === 'object' ? {\n      ...b.portal,\n      regenerate: b.portal.regenerate === true,"],
    [CL, ".filter(k => had[k] !== undefined).map(k => [k, had[k]])),", ".filter(k => (asked[k] ?? had[k]) !== undefined).map(k => [k, asked[k] ?? had[k]])),"],
  ],
  'pb-carry-builder': [[CL, ".filter(k => had[k] !== undefined).map(k => [k, had[k]])),", ".filter(k => false).map(k => [k, had[k]])),"]],
  'pb-account-read': [[PP, 'if (businesses.length < 2) return portalRead(db, home, { preview, token });', 'if (businesses.length < 99) return portalRead(db, home, { preview, token });']],
  'pb-needs-sort': [[PA, 'const needs = orderNeeds(perBusiness.flatMap(x => x.needs));', 'const needs = perBusiness.flatMap(x => x.needs);']],
  /* Inline forms job: Main's per business forms come through openFormsOf (api/_lib/forms.js), whose query and formOpenToClient both
     hold a form to its own lead; the fault drops both. */
  'pb-needs-own': [
    [FL, "find({ leadId: String(lead._id), deleted: { $ne: true }, status: { $in: answered ? ['sent', 'answered'] : ['sent'] } }, limit)", "find({ deleted: { $ne: true }, status: { $in: answered ? ['sent', 'answered'] : ['sent'] } }, limit)"],
    [FL, " || String(form.leadId) !== String(lead._id)) return false;", ") return false;"],
  ],
  'pb-biz-read': [[PP, 'if (look || lay.custom) extra.look = lookOf(lead);', 'if (false) extra.look = lookOf(lead);']],
  'pb-biz-other': [[PA, "if (!lead || lead.portal?.homeId !== String(home._id) || lead.portal?.shown !== true) return null;", "if (!lead || lead.portal?.shown !== true) return null;"]],
  'pb-biz-hidden': [[PA, "if (!lead || lead.portal?.homeId !== String(home._id) || lead.portal?.shown !== true) return null;", "if (!lead || lead.portal?.homeId !== String(home._id)) return null;"]],
  'pb-biz-cast': [[PA, "const id = idStr(biz);\n  if (!id) return null;\n  if (id === String(home._id)) return home;\n  const lead = await db.collection('call_leads').findOne({ _id: leadKey(id),", "const id = biz;\n  if (!id) return null;\n  if (id === String(home._id)) return home;\n  const lead = await db.collection('call_leads').findOne({ _id: id,"]],
  'pb-biz-actions': [[PP, '  const lead = await accountLead(db, home, biz, PROJECTION);\n  if (!lead) return notFound(res);', '  const lead = home;\n  if (!lead) return notFound(res);']],
  'pb-task-client': [[PA, '&& String(it.id) === itemId && it.client === true));', '&& String(it.id) === itemId));']],
  'pb-task-done': [[PA, '=> normalizeChecklists(lists).map(l => (l.id === listId ? setTaskDone([l], itemId, done, now)[0] : l));', '=> normalizeChecklists(lists);']],
  'pb-task-only': [[PP, '    const set = { checklists: lists, updatedAt: new Date(now) };', "    const set = { checklists: lists.map(l => ({ ...l, items: l.items.map(it => (it.id === itemId ? { ...it, ...b, id: it.id } : it)) })), updatedAt: new Date(now) };"]],
  'pb-save-sanitize': [[PA, "const l = sanitizeLayout(b.layout, { kind: 'business', check: CHECK });", 'const l = b.layout;']],
  'pb-layout-read': [[PP, 'const extra = lay.custom ? { layout: { tabs: lay.tabs }, ...(await blockData(db, lead, projects, lay)) } : {};', 'const extra = {};']],
  'pb-reset': [[PA, "{ $unset: { [b.which === 'main' ? 'portal.main.layout' : 'portal.layout']: '' }, $set: { updatedAt: now } }", '{ $set: { updatedAt: now } }']],
  'pb-link-no-code': [[AP, 'if (byPortal) return byPortal.portal?.homeId ? null : byPortal;', 'if (byPortal) return byPortal;']],
  'pb-preview-biz': [[CA, "portalAnswer(db, lead, req.query?.biz === undefined ? undefined : String(req.query.biz), { preview: true })", 'portalAnswer(db, lead, undefined, { preview: true })']],
  'pb-templates': [[PA, 'const templates = sanitizeTemplates(b.templates, { check: CHECK });', 'const templates = b.templates;']],
};

const base = await runPortal();
const baseFails = base.filter(r => !r.ok);
if (baseFails.length) { console.log('The real source must pass first:'); baseFails.forEach(r => console.log('  FAIL ' + r.msg)); process.exit(1); }
const guards = [...new Set(base.map(r => r.guard).filter(g => g && g.startsWith('pb-')))];
const missing = guards.filter(g => !CUTS[g]);
if (missing.length) { console.log(`No cut defined for: ${missing.join(', ')}`); process.exit(1); }

let bad = 0;
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
for (const guard of guards) {
  const apiCopy = path.join(fs.mkdtempSync(path.join(tmpBase, 'pb-cut-')), 'api');
  fs.cpSync(path.join(repoRoot, 'api'), apiCopy, { recursive: true });
  let cutOk = true;
  for (const [file, from, to] of CUTS[guard]) {
    const p = path.join(apiCopy, file); const src = fs.readFileSync(p, 'utf8');
    if (!src.includes(from)) { console.log(`FAIL ${guard}: the cut found nothing to remove in ${file}`); cutOk = false; bad++; break; }
    fs.writeFileSync(p, src.replace(from, to));
  }
  if (!cutOk) continue;
  let res;
  try { res = await runPortal(apiCopy); } catch (e) { console.log(`ok   ${guard}: the cut throws (${String(e?.message || e).slice(0, 60)}), the check cannot pass`); fs.rmSync(path.dirname(apiCopy), { recursive: true, force: true }); continue; }
  const own = res.filter(r => r.guard === guard);
  const failed = own.filter(r => !r.ok);
  if (failed.length) console.log(`ok   ${guard}: without the guard, ${failed.length} of ${own.length} check(s) fail (${failed[0].msg.slice(0, 70)})`);
  else { console.log(`FAIL ${guard}: every check still passes with the guard cut out`); bad++; }
  fs.rmSync(path.dirname(apiCopy), { recursive: true, force: true });
}
/* The pure half: [the files the fault goes in, from, to, words of the check that must fail]. A fault in the schema goes in both copies,
 * so the mirror check is not what catches it. */
const BOTH = ['src/shared/portalBlocks.js', 'api/_lib/portalBlocks.js'];
const RULE = ['src/clientapp/portal/blockRule.js'];
const PURE = {
  'start-open-only-true': [BOTH, '...(b.startOpen === true ? { startOpen: true } : {})', '...(b.startOpen ? { startOpen: true } : {})', 'anything but true stores nothing'],
  'start-open-kept': [BOTH, '...(b.startOpen === true ? { startOpen: true } : {})', '', 'Start open is kept on a form block'],
  'start-open-forms-only': [BOTH, "if (type === 'tasks') return b.hideRob === true ? { ...out, hideRob: true } : out;", "if (type === 'tasks') return { ...out, ...(b.hideRob === true ? { hideRob: true } : {}), ...(b.startOpen === true ? { startOpen: true } : {}) };", 'and no other block keeps it'],
  'main-untouched': [BOTH, 'mainUntouched(m.layout) ? defaultMain().layout : ', '', 'reads as never touched'],
  'main-his-own': [BOTH, 'return JSON.stringify(sanitizeLayout(layout,', 'return true || JSON.stringify(sanitizeLayout(layout,', 'once he changed it, it is his'],
  'next-thing-once': [RULE, 'lead: first && !blocks.some(isNextBlock)', 'lead: first', 'the frame leaves its copy out'],
  'no-card-twice': [RULE, 'if (seen.has(key)) return false;', '', 'draws once on a tab'],
  'one-call-card': [RULE, 'if (isCallBlock(b)) return b === call;', 'if (isCallBlock(b)) return true;', 'are one card'],
  'task-not-twice': [RULE, 't.done || !above.has(String(t.itemId))', 'true', 'is in Needs you, not in their list too'],
  'shown-not-counted': [RULE, 'i === 0 || !shown(n)', 'true', 'are not counted again'],
  'main-counts-all': [RULE, '!n.biz && list.some', 'list.some', 'All businesses keeps every one'],
  'tip-not-done': [['src/clientapp/portal/tipRule.js'], "if (held === '1' || done) return false;", "if (held === '1') return false;", 'never one they have done'],
  'tip-one-a-day': [['src/clientapp/portal/tipRule.js'], " || lastNew !== today;", ' || true;', 'waits for another day'],
};
for (const [name, [files, from, to, words]] of Object.entries(PURE)) {
  const copy = fs.mkdtempSync(path.join(tmpBase, 'pb-pure-'));
  for (const d of ['api', 'src']) fs.cpSync(path.join(repoRoot, d), path.join(copy, d), { recursive: true });
  let found = true;
  for (const f of files) {
    const p = path.join(copy, f); const src = fs.readFileSync(p, 'utf8');
    if (!src.includes(from)) { console.log(`FAIL ${name}: the cut found nothing to remove in ${f}`); found = false; bad++; break; }
    fs.writeFileSync(p, src.replace(from, () => to));
  }
  if (found) {
    const run = spawnSync(process.execPath, [path.join(repoRoot, 'scripts/portal-blocks-test.mjs')], { env: { ...process.env, PORTAL_BLOCKS_ROOT: copy }, encoding: 'utf8' });
    const hit = String(run.stdout).split('\n').find(l => l.startsWith('FAIL') && l.includes(words));
    if (hit) console.log(`ok   ${name}: without it, "${words}" fails`);
    else { console.log(`FAIL ${name}: "${words}" still passes with the fault in${run.stderr ? ` (${run.stderr.slice(0, 120)})` : ''}`); bad++; }
  }
  fs.rmSync(copy, { recursive: true, force: true });
}

console.log(bad ? `\n${bad} guard(s) not proven.` : `\nEvery guard proven: ${guards.length + Object.keys(PURE).length} cut in turn, each one's check fails.`);
process.exit(bad ? 1 : 0);
