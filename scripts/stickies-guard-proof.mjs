#!/usr/bin/env node
/* Proof that each sticky notes guard is what stops the bad request or the leak (stickies job; docs/SECURITY-AUDIT.md, the
 * privacy wall). For every cut: copy api/ to a temp tree, apply ONE exact edit to the real source (its old text must be there
 * exactly once, so a renamed guard fails loudly instead of passing quietly), run the same checks (scripts/stickies-lib.mjs) on
 * the copy and require that the named checks FAIL.   node scripts/stickies-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { runStickies, repoRoot } from './stickies-lib.mjs';

const IDX = 'admin/index.js';
const RT = '_routes/stickies.js';
const CUTS = [
  { name: 'the admin guard', why: 'the stickies route dispatched with admin false', file: IDX,
    from: "'stickies': route(stickies, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 16 * 1024 }),",
    to: "'stickies': route(stickies, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 16 * 1024, admin: false }),",
    expect: ['admin-only', 'wall-caller-route'] },
  { name: 'the whitelist', why: 'PATCH writing b.set raw beside the sanitized fields', file: RT,
    from: 'const allowed = sanitize(b.set);',
    to: 'const allowed = { ...(b.set || {}), ...sanitize(b.set) };',
    expect: ['whitelist-patch', 'whitelist-empty'] },
  { name: 'the place', why: 'the place stored as it came', file: RT,
    from: 'out.place = cleanPlace(b.place);',
    to: 'out.place = b.place;',
    expect: ['place', 'place-patch'] },
  { name: 'the lead cast', why: 'the lead filter taken from the query uncast', file: RT,
    from: "      const _id = oid(q.lead);\n      if (!_id) return res.status(400).json({ error: 'bad lead' });\n      filter.leadId = String(_id);",
    to: '      filter.leadId = q.lead;',
    expect: ['lead-cast'] },
  { name: 'the meeting check', why: 'meetingAt taken whatever the lead\'s meeting is', file: RT,
    from: "if (!at || !Number.isFinite(start) || Date.parse(at) !== start) return { error: 'that is not this client\\'s meeting' };",
    to: "if (!at) return { error: 'that is not this client\\'s meeting' };",
    expect: ['meeting-check', 'meeting-check-patch', 'meeting-stale'] },
  { name: 'the portal wall', why: 'the portal read answering the client\'s stickies', file: '_routes/portal-public.js',
    from: 'return answer ? res.status(200).json(answer) : notFound(res);',
    to: "return answer ? res.status(200).json({ ...answer, notes: await db.collection('stickies').find({ leadId: String(home._id) }).toArray() }) : notFound(res);",
    expect: ['wall-portal', 'wall-portal-db'] },
  { name: 'the caller wall', why: 'Billy\'s home answering the stickies beside its lead cards', file: '_routes/caller.js',
    from: 'leads: leads.map(callerLead),',
    to: "leads: leads.map(callerLead), notes: await db.collection('stickies').find({ deletedAt: null }).toArray(),",
    expect: ['wall-caller', 'wall-caller-db'] },
  { name: 'the soft delete', why: 'DELETE removing the document', file: RT,
    from: 'const r = await col.updateOne({ _id, deletedAt: null }, { $set: { deletedAt: new Date(), updatedAt: new Date() } });',
    to: 'const d = await col.deleteOne({ _id, deletedAt: null }); const r = { matchedCount: d.deletedCount };',
    expect: ['soft-delete', 'no-hard-delete'] },
];

let bad = 0;
const tmpBase = path.join(repoRoot, '.tmp-verify');
fs.mkdirSync(tmpBase, { recursive: true });
for (const cut of CUTS) {
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'stickies-proof-'));
  try {
    const apiCopy = path.join(tmp, 'api');
    fs.cpSync(path.join(repoRoot, 'api'), apiCopy, { recursive: true });
    const f = path.join(apiCopy, cut.file);
    const src = fs.readFileSync(f, 'utf8');
    const n = src.split(cut.from).length - 1;
    if (n !== 1) { console.log(`FAIL ${cut.name}: the guard's source is in ${cut.file} ${n} times, not once (the source drifted; update the cut)`); bad++; continue; }
    fs.writeFileSync(f, src.replace(cut.from, cut.to));
    const res = await runStickies(apiCopy);
    const named = cut.expect.map(id => ({ id, r: res.find(x => x.id === id) }));
    const missing = named.filter(x => !x.r);
    const stillPass = named.filter(x => x.r && x.r.pass);
    const others = res.filter(x => !x.pass && !cut.expect.includes(x.id)).map(x => x.id);
    const good = !missing.length && !stillPass.length;
    console.log(`${good ? 'ok   ' : 'FAIL '}${cut.name.padEnd(18)} (${cut.why}, ${cut.file}): ${good ? `${cut.expect.join(', ')} fail${cut.expect.length === 1 ? 's' : ''} with it cut` : `${[...missing.map(x => `${x.id} not found`), ...stillPass.map(x => `${x.id} STILL PASSES`)].join(', ')}`}${others.length ? ` (also failing: ${others.join(', ')})` : ''}`);
    if (!good) bad++;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
console.log(bad ? `\n${bad} of ${CUTS.length} guard proofs failed.` : `\nEvery cut is caught (${CUTS.length} cuts).`);
process.exit(bad ? 1 : 0);
