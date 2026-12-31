#!/usr/bin/env node
/* Proof that each sticky notes guard is what stops the bad request or the leak (stickies job; docs/SECURITY-AUDIT.md, the
 * privacy wall). For every cut: copy api/ to a temp tree, apply ONE exact edit to the real source (its old text must be there
 * exactly once, so a renamed guard fails loudly instead of passing quietly), run the same checks (scripts/stickies-lib.mjs) on
 * the copy and require that the named checks FAIL.
 * The notes on the screen (desktop job, part 6) are cut the same way in a copy of src/ (SCREEN: the edges, five at most, and the
 * wall, each app that may never load a note given one). Then four that only a browser shows (BUILT: a note mounted in Rob's preview,
 * the print rule gone, a write while a note moves, a note that takes the cursor as the page opens), each a build of the copy that
 * scripts/stickies-ui-test.mjs must fail on the named check.
 *   node scripts/stickies-guard-proof.mjs                 every cut (four builds, slow; PROOF_PORT, else 4374)
 *   GUARD_BUILT=0 node scripts/stickies-guard-proof.mjs   the fast ones
 *   GUARD_ONLY='the print rule' node scripts/stickies-guard-proof.mjs */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';
import { runScreen, runStickies, repoRoot } from './stickies-lib.mjs';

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
    from: 'const r = await col.updateOne({ _id, deletedAt: null }, { $set: { deletedAt: new Date(), pinned: false, updatedAt: new Date() } });',
    to: 'const d = await col.deleteOne({ _id, deletedAt: null }); const r = { matchedCount: d.deletedCount };',
    expect: ['soft-delete', 'no-hard-delete'] },
  { name: 'done lets go', why: 'a done note left on the screen', file: RT,
    from: 'if (b.done === true) out.pinned = false;',
    to: '',
    expect: ['done-unpins'] },
  { name: 'deleted lets go', why: 'a deleted note keeping its pin', file: RT,
    from: 'deletedAt: new Date(), pinned: false, updatedAt: new Date()',
    to: 'deletedAt: new Date(), updatedAt: new Date()',
    expect: ['delete-unpins', 'restore-plain'] },
  { name: 'five at most', why: 'the screen never full', file: RT,
    from: '.length >= MAX_PINNED;',
    to: '.length >= 1e9;',
    expect: ['pin-five', 'restore-full'] },
  { name: 'the restore\'s set', why: 'a restore writing whatever set holds', file: RT,
    from: '$set: { ...back, deletedAt: null, updatedAt: new Date() }',
    to: '$set: { ...back, ...sanitize(b.set), deletedAt: null, updatedAt: new Date() }',
    expect: ['restore-place'] },
];

const LAYER = "import StickyLayer from '../components/stickies/StickyLayer';";
const LIB = 'lib/stickies.js';
const SCREEN = [
  { name: 'the edges', why: 'a drag that may leave the window', file: LIB,
    from: 'x: Math.min(Math.max(at.x, room.x), room.x + Math.max(0, room.w - size.w)),', to: 'x: at.x,', expect: ['edges'] },
  { name: 'under the top bar', why: 'the room starting at the top of the window', file: LIB,
    from: 'y: top + margin,', to: 'y: margin,', expect: ['room', 'corner'] },
  { name: 'five on the screen', why: 'every pinned note drawn', file: LIB,
    from: ".localeCompare(String(b._id))).slice(0, MAX_PINNED);", to: ".localeCompare(String(b._id)));", expect: ['five'] },
  { name: 'tabs apart', why: 'a tab left on top of another', file: LIB,
    from: 'tops[i] = Math.max(tops[i], tops[i - 1] + step);', to: 'tops[i] = tops[i] + 0;', expect: ['tab-stack'] },
  { name: 'the preview wall', why: 'Rob\'s preview importing the notes', file: 'clientapp/Preview.jsx',
    from: "import { LogoSpinner } from '../ui';", to: `import { LogoSpinner } from '../ui';\n${LAYER}`, expect: ['wall-reach-preview'] },
  { name: 'the client wall', why: 'a screen of the client\'s app loading them later', file: 'clientapp/portal/PortalApp.jsx',
    from: "import { ", to: "const later = () => import('../../components/stickies/StickyLayer');\nimport { ", first: true, expect: ['wall-reach-client', 'wall-reach-preview'] },
  { name: 'the concepts wall', why: 'the concepts page reading the list', file: 'pages/Concepts.jsx',
    from: "import { ", to: "import useStickies from '../lib/useStickies';\nimport { ", first: true, expect: ['wall-reach-concepts'] },
  { name: 'the Call Room wall', why: 'Billy\'s app importing the notes', file: 'room/RoomApp.jsx',
    from: "import { ", to: `${LAYER}\nimport { `, first: true, expect: ['wall-reach-room'] },
  { name: 'the public wall', why: 'the landing importing them', file: 'pages/Home.jsx',
    from: "import { ", to: `${LAYER}\nimport { `, first: true, expect: ['wall-reach-public'] },
  { name: 'the paper rule', why: 'the print rule gone from the styles', file: 'components/stickies/stickies.styles.js',
    from: '@media print { .skl { display: none !important; } }', to: '', expect: ['wall-print'] },
];

/* What only a browser shows: { flag } is the UI test's line that must fail, { only } the parts of it that hold that line. */
const BUILT = [
  { name: 'a note in the preview', why: 'the layer mounted over Rob\'s preview', only: 'private', flag: /no note over \/admin\/preview\/portal/,
    edits: [['src/App.jsx', "const ClientPreview = lazy(() => import('./clientapp/Preview'));", "const ClientPreview = lazy(async () => { const [{ default: P }, { default: Layer }, { default: useStickies }] = await Promise.all([import('./clientapp/Preview'), import('./components/stickies/StickyLayer'), import('./lib/useStickies')]); const Faulted = (props) => { const s = useStickies({ authed: true }); const api = { ...s, open: null, openSticky() {}, closeSticky() {} }; return <><div className=\"sh-content\" /><P {...props} /><Layer api={api} /></>; }; return { default: Faulted }; });"]] },
  { name: 'the print rule', why: 'a note left on paper', only: 'private', flag: /print shows no note/,
    edits: [['src/components/stickies/stickies.styles.js', '@media print { .skl { display: none !important; } }', '']] },
  { name: 'nothing while it moves', why: 'a write on every step of a drag', only: 'move', flag: /nothing is sent while it moves/,
    edits: [['src/components/stickies/useMove.js', '      el.style.transform = moveTo(d.to);\n    },', '      el.style.transform = moveTo(d.to); live.current.onEnd(d.to);\n    },']] },
  { name: 'the cursor', why: 'a pinned note taking the cursor as the page opens', only: 'stay', flag: /takes no focus/,
    edits: [['src/components/stickies/FloatNote.jsx', '    if (pinned) return;\n    const a = document.activeElement;', '    const a = document.activeElement;']] },
];

const wanted = (process.env.GUARD_ONLY || '').split(',').map(x => x.trim()).filter(Boolean);
const pick = (list) => list.filter(c => !wanted.length || wanted.includes(c.name));
let bad = 0;
const tmpBase = path.join(repoRoot, '.tmp-verify');
fs.mkdirSync(tmpBase, { recursive: true });
async function prove(cut, dir, run) {
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'stickies-proof-'));
  try {
    const copy = path.join(tmp, dir);
    fs.cpSync(path.join(repoRoot, dir), copy, { recursive: true });
    const f = path.join(copy, cut.file);
    const src = fs.readFileSync(f, 'utf8');
    const n = src.split(cut.from).length - 1;
    if (cut.first ? n < 1 : n !== 1) { console.log(`FAIL ${cut.name}: the guard's source is in ${cut.file} ${n} times, not once (the source drifted; update the cut)`); bad++; return; }
    fs.writeFileSync(f, src.replace(cut.from, () => cut.to));
    const res = await run(tmp, copy);
    const named = cut.expect.map(id => ({ id, r: res.find(x => x.id === id) }));
    const missing = named.filter(x => !x.r);
    const stillPass = named.filter(x => x.r && x.r.pass);
    const others = res.filter(x => !x.pass && !cut.expect.includes(x.id)).map(x => x.id);
    const good = !missing.length && !stillPass.length;
    console.log(`${good ? 'ok   ' : 'FAIL '}${cut.name.padEnd(18)} (${cut.why}, ${cut.file}): ${good ? `${cut.expect.join(', ')} fail${cut.expect.length === 1 ? 's' : ''} with it cut` : `${[...missing.map(x => `${x.id} not found`), ...stillPass.map(x => `${x.id} STILL PASSES`)].join(', ')}`}${others.length ? ` (also failing: ${others.join(', ')})` : ''}`);
    if (!good) bad++;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
for (const cut of pick(CUTS)) await prove(cut, 'api', (tmp, copy) => runStickies(copy));
for (const cut of pick(SCREEN)) await prove(cut, 'src', (tmp) => runScreen(tmp));

const built = process.env.GUARD_BUILT === '0' ? [] : pick(BUILT);
const PORT = Number(process.env.PROOF_PORT || 4374);
for (const { name, why, only, flag, edits } of built) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stickies-built-'));
  let server = null;
  try {
    for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
    fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
    let missing = '';
    for (const [file, from, to] of edits) { const f = path.join(tmp, file); const src = fs.readFileSync(f, 'utf8'); if (src.split(from).length !== 2) { missing = file; break; } fs.writeFileSync(f, src.replace(from, () => to)); }
    if (missing) { bad++; console.log(`FAIL ${name}: the guard's source is not once in ${missing} (the source drifted; update the cut)`); continue; }
    const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', timeout: 600000 });
    if (build.status !== 0) { bad++; console.log(`FAIL ${name}: the faulted copy did not build: ${(build.stderr || build.stdout || '').slice(-300)}`); continue; }
    server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: tmp, stdio: 'ignore', detached: true });
    await new Promise(res => setTimeout(res, 3500));
    const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'stickies-ui-test.mjs')], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: `http://127.0.0.1:${PORT}`, AUDIT_WIDTHS: '1440', STICKIES_ONLY: only }, encoding: 'utf8', timeout: 900000 });
    const line = (r.stdout || '').split('\n').find(l => /^FAIL /.test(l) && flag.test(l));
    if (r.status !== 0 && line) console.log(`ok   ${name.padEnd(18)} (${why}): stickies-ui-test fails (${line.slice(5, 130)})`);
    else { bad++; console.log(`FAIL ${name} (${why}): stickies-ui-test let the fault through (exit ${r.status}${r.status === null ? ', timed out or killed' : ''})`); }
  } finally {
    if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); } await new Promise(res => setTimeout(res, 800)); }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (process.env.GUARD_BUILT === '0') console.log(`(${pick(BUILT).length} built cuts left out: GUARD_BUILT=0)`);
const total = pick(CUTS).length + pick(SCREEN).length + built.length;
console.log(bad ? `\n${bad} of ${total} guard proofs failed.` : `\nEvery cut is caught (${total} cuts).`);
process.exit(bad ? 1 : 0);
