#!/usr/bin/env node
/* Proof that each portal asks guard is what stops its fault (docs/PORTAL-ASKS-DECISIONS.md, C2). For every cut: copy api/
 * to a temp tree under .tmp-verify/, put that one fault back (exact string replacements, each of which must be found), run
 * scripts/portal-test.mjs on the copy (PORTAL_ROOT, ASKS_ONLY=1) and require that the cut's own named check FAILS. A cut whose
 * source is not found is itself a failure, so a renamed guard cannot make this pass quietly.
 *   limiter      the task_add limiter lifted to 1e9: the 31st add in a day must no longer be 429
 *   client-flag  every added task marked client: true: she could tick the one she made for Rob
 *   account      accountLead resolving any lead as a biz: another client's biz must no longer be 404
 *   push-text    the push to Rob carrying the task text
 *   title-cap    the 120 character cap removed
 *   who          any who taken as me
 *   node scripts/portal-asks-guard-proof.mjs           every cut
 *   GUARD_ONLY=limiter,account node scripts/portal-asks-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PP = 'api/_routes/portal-public.js';
const PA = 'api/_lib/portalAccount.js';

/* cut id -> { what, flag (the check that must fail), edits: [[file, exact source, the fault]] } */
const CUTS = {
  limiter: { what: 'the task_add limiter lifted', flag: /the 31st add in a day is 429/, edits: [[PP,
    "limited(db, 'ptaskadd', token, TASK_ADD_RATE, DAY_MS", "limited(db, 'ptaskadd', token, 1e9, DAY_MS"]] },
  'client-flag': { what: 'every added task marked hers to tick', flag: /she cannot tick the one she made for Rob/, edits: [[PP,
    "client: who === 'me'", 'client: true']] },
  account: { what: 'accountLead resolving a biz that is not on the account', flag: /another client's biz is 404/, edits: [[PA,
    "  if (!lead || lead.portal?.homeId !== String(home._id) || lead.portal?.shown !== true) return null;", '  if (!lead) return null;']] },
  'push-text': { what: "the push to Rob carrying the task's text", flag: /the push carries no task text/, edits: [[PP,
    "added a task for you`, 'Open their tasks to see it.');", 'added a task for you`, title);']] },
  'title-cap': { what: 'the 120 character cap on a title removed', flag: /a title of 121 characters is 400/, edits: [[PP,
    '  if (title.length > TASK_TITLE_MAX) return res.status(400)', '  if (title.length > 1e9) return res.status(400)']] },
  who: { what: 'any who read as me', flag: /who "them" is 400/, edits: [[PP,
    "  const who = b.who === 'me' || b.who === 'rob' ? b.who : '';", "  const who = b.who === 'rob' ? 'rob' : 'me';"]] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const base = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(base, { recursive: true });
const run = (root) => spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'portal-test.mjs')], { env: { ...process.env, ...(root ? { PORTAL_ROOT: root } : {}), ASKS_ONLY: '1' }, encoding: 'utf8', timeout: 300000 });

const real = run('');
if (real.status !== 0) { console.log('The real source must pass first:'); console.log((real.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join('\n') || real.stderr); process.exit(1); }
let bad = 0;
for (const id of ids) {
  const { what, flag, edits } = CUTS[id];
  const root = fs.mkdtempSync(path.join(base, `asks-cut-${id}-`));
  fs.cpSync(path.join(repoRoot, 'api'), path.join(root, 'api'), { recursive: true });
  let missing = '';
  for (const [file, from, to] of edits) {
    const f = path.join(root, file); const src = fs.readFileSync(f, 'utf8');
    if (!src.includes(from)) { missing = file; break; }
    fs.writeFileSync(f, src.replace(from, to));
  }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  const r = run(root);
  const failed = (r.stdout || '').split('\n').filter(l => /^FAIL /.test(l)).map(l => l.slice(5).trim());
  const named = failed.find(l => flag.test(l));
  if (named) console.log(`ok   ${id} (${what}): portal-test fails (${failed.length} check${failed.length === 1 ? '' : 's'}, the named one: ${named.slice(0, 90)})`);
  else { bad++; console.log(`FAIL ${id} (${what}): the named check still passes (${failed[0] || (r.status ? String(r.stderr || '').split('\n').find(Boolean) : 'nothing failed')})`); }
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} of ${ids.length} cuts were not caught.` : `\nAll ${ids.length} portal asks faults are caught (portal-test, its named check each).`);
process.exit(bad ? 1 : 0);
