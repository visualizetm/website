#!/usr/bin/env node
/* Preview parity's guards, each put back as the fault it stops, one at a time (preview exact job,
 * docs/PREVIEW-EXACT-DECISIONS.md). Every cut is made in its own copy of the repository (src, public and the build files;
 * node_modules is a symlink), built there with vite, served by vite preview on a port of its own in its own process group, and
 * scripts/preview-parity-test.mjs is run against it (the test's handlers are this repository's api/, the cut is in the client).
 * The test must exit non zero AND print the FAIL line of the check that guards the fault (the faulted copy may fail other checks
 * too; only that line proves the guard is covered). A cut whose text is not in the source fails the proof at once, loudly: the
 * code changed shape, so update the cut; a cut that would change nothing fails the same way.
 *
 *   P1 control   a write control hidden in the preview again: Tasks' Add task behind `readOnly ? null :`
 *   P2 forms     her forms list turned off in the preview (useFormsList answers status 'off' when readOnly): her question's screen
 *                reads it
 *   P3 post      the preview's post() calling fetch (a write leaving the page) before it answers { preview: true }
 *   P4 projects  the Projects block back to a static ProgressBar per project (nothing to tap, no stages, no line)
 *
 * First the unchanged copy is built and the same narrowed runs must PASS (PROOF_BASELINE=0 skips it): a test that fails on clean
 * code would "catch" every cut. One vite build per cut (about a minute) and the parity test narrowed to the portal and device
 * that guard it (PROOF_FULL=1 runs every portal on every device). PROOF_PORT moves the first port (4381 by default; one more per
 * run).
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/preview-parity-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIRST_PORT = Number(process.env.PROOF_PORT || 4381);
const TASKS = path.join('src', 'clientapp', 'portal', 'Tasks.jsx');
const FORMS = path.join('src', 'clientapp', 'forms', 'formsData.js');
const APP = path.join('src', 'clientapp', 'portal', 'PortalApp.jsx');
const BLOCKS = path.join('src', 'clientapp', 'portal', 'blocks.jsx');

/* The Projects block as it was before this job: each project a static row with its stage and a ProgressBar, nothing to tap. */
const STATIC_PROJECTS = `function ProjectsBlock({ b }) {
  const { data } = usePortal();
  const list = data?.projects || [];
  if (!list.length) return null;
  const hid = \`pa-p-\${b.id}\`;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="projects">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || C.projects}</h2></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <ul className="pa-list">
        {list.map((p, i) => <li key={\`\${p.name}-\${i}\`} className="pa-projrow"><span className="pa-proj-now"><span>{p.name}</span><span className="pa-row-line">{p.stage}</span></span><ProgressBar value={p.pct} label={\`\${p.name}: \${p.stage}, \${p.pct} percent\`} /></li>)}
      </ul>
    </Card>
  );
}`;

/* Each cut: the edits (an exact text that must occur once and what replaces it, or a whole function swapped for its old self),
   the narrowed run that guards it, and the FAIL line that must appear. */
const CUTS = [
  {
    id: 'P1', name: 'control-hidden',
    why: "Tasks' Add task hidden in the preview again (readOnly ? null :)",
    only: { PARITY_PORTALS: 'legacy', PARITY_DEVICES: 'phone' },
    edits: [
      { file: TASKS, from: '  const { needs, openSheet, reload, tour } = usePortal();', to: '  const { needs, openSheet, reload, tour, readOnly } = usePortal();' },
      { file: TASKS, from: `        <Button full variant="secondary" icon="Plus" className="pa-task-add" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button>`,
        to: `        {readOnly ? null : <Button full variant="secondary" icon="Plus" className="pa-task-add" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button>}` },
    ],
    expect: /FAIL legacy phone \/tasks: controls differ/,
  },
  {
    id: 'P2', name: 'forms-off',
    why: "her forms list off in the preview (status 'off' when readOnly)",
    only: { PARITY_PORTALS: 'legacy', PARITY_DEVICES: 'phone' },
    edits: [
      { file: FORMS, from: '  return { ...state, retry, refresh };', to: "  return usePortal()?.readOnly ? { status: 'off', forms: [], requests: [], retry, refresh } : { ...state, retry, refresh };" },
    ],
    expect: /FAIL legacy phone[^\n]*(text differs|the preview lists her forms)/,
  },
  {
    id: 'P3', name: 'post-fetch',
    why: "the preview's post() calling fetch before it answers { preview: true }",
    only: { PARITY_PORTALS: 'legacy', PARITY_DEVICES: 'phone' },
    edits: [
      { file: APP, from: 'return { ok: false, status: 0, data: {}, preview: true };',
        to: "await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null); return { ok: false, status: 0, data: {}, preview: true };" },
    ],
    expect: /FAIL legacy phone: a POST, PATCH or DELETE left the preview/,
  },
  {
    id: 'P4', name: 'projects-static',
    why: 'the Projects block back to a static ProgressBar',
    only: { PARITY_PORTALS: 'trucking', PARITY_DEVICES: 'phone' },
    edits: [{ file: BLOCKS, fn: 'ProjectsBlock', to: STATIC_PROJECTS, needImport: ['ProgressBar', '../../ui'] }],
    expect: /FAIL trucking phone: [^\n]*the projects block opens each project's stages/,
  },
];

const pad = (s) => String(s).padEnd(22);
const lineOf = (out, re) => (out.split('\n').find(l => re.test(l)) || '').trim();

async function waitUp(port, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.ok) return true; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 400));
  }
  return false;
}

/** One edit on a file's text: { text } or { error }. An exact text must occur exactly once; a function is swapped whole. */
function applyEdit(text, e) {
  if (e.fn) {
    const start = text.indexOf(`function ${e.fn}(`);
    if (start < 0 || text.indexOf(`function ${e.fn}(`, start + 1) >= 0) return { error: `function ${e.fn} is not in ${e.file} exactly once` };
    const end = text.indexOf('\n}\n', start);
    if (end < 0) return { error: `the end of function ${e.fn} in ${e.file} was not found` };
    const now = text.slice(start, end + 2);
    if (now.trim() === e.to.trim()) return { error: `function ${e.fn} in ${e.file} is already the faulted version; the cut would change nothing` };
    let out = text.slice(0, start) + e.to + text.slice(end + 2);
    if (e.needImport) {
      const [name, from] = e.needImport;
      const re = new RegExp(`import \\{([^}]*)\\} from '${from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}';`);
      const m = re.exec(out);
      if (!m) return { error: `the import from ${from} is not in ${e.file}` };
      if (!m[1].split(',').map(s => s.trim()).includes(name)) out = out.replace(m[0], `import {${m[1].replace(/\s*$/, '')}, ${name} } from '${from}';`);
    }
    return { text: out };
  }
  const n = text.split(e.from).length - 1;
  if (n !== 1) return { error: `the cut text in ${e.file} occurs ${n} times (wanted 1): ${JSON.stringify(e.from.slice(0, 90))}` };
  if (e.from === e.to) return { error: `the cut in ${e.file} would change nothing` };
  return { text: text.replace(e.from, () => e.to) };
}

/** Copy, cut, build, serve, run the parity test narrowed to `only`; { status, out } or { error }. */
async function runCopy(tag, edits, port, only) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `pvp-${tag.toLowerCase()}-`));
  let server = null;
  const cleanup = () => {
    if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { try { server.kill(); } catch { /* gone */ } } }
    fs.rmSync(tmp, { recursive: true, force: true });
  };
  try {
    for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
    fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
    const files = new Map();
    for (const e of edits) {
      const p = path.join(tmp, e.file);
      if (!fs.existsSync(p)) return { error: `${e.file} does not exist; update the proof` };
      if (!files.has(p)) files.set(p, fs.readFileSync(p, 'utf8'));
      const r = applyEdit(files.get(p), e);
      if (r.error) return { error: `the source has changed shape: ${r.error}; update the proof` };
      files.set(p, r.text);
    }
    for (const [p, text] of files) fs.writeFileSync(p, text);

    const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 600000 });
    if (build.status !== 0) return { error: `the copy did not build: ${(build.stderr || build.stdout || '').slice(-400)}` };
    /* Its own process group, so the kill reaches vite itself and not only npx: a server left on the port would serve the wrong build next. */
    server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(port), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
    if (!(await waitUp(port))) return { error: `the preview server did not come up on ${port}` };

    const env = { ...process.env, AUDIT_BASE: `http://127.0.0.1:${port}`, PW_CHROME: process.env.PW_CHROME || '/opt/pw-browsers/chromium' };
    delete env.PARITY_PORTALS; delete env.PARITY_DEVICES; delete env.PARITY_SHOTS;
    if (!process.env.PROOF_FULL) Object.assign(env, only);
    const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'preview-parity-test.mjs')], { cwd: repoRoot, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 1800000 });
    return { status: r.status, out: `${r.stdout || ''}\n${r.stderr || ''}` };
  } finally {
    cleanup();
  }
}

let bad = 0; let port = FIRST_PORT; let ran = 0;
const t = () => Date.now();
if (process.env.PROOF_BASELINE !== '0') {
  /* Every narrowed run the cuts use, on the unchanged copy: each must pass. */
  const portals = [...new Set(CUTS.map(c => c.only.PARITY_PORTALS))].join(',');
  const devices = [...new Set(CUTS.map(c => c.only.PARITY_DEVICES))].join(',');
  const t0 = t(); ran++;
  console.log(`-- baseline: the unchanged copy must pass (${portals} on ${devices}, port ${port})`);
  const res = await runCopy('base', [], port++, { PARITY_PORTALS: portals, PARITY_DEVICES: devices });
  if (res.error) { bad++; console.log(`FAIL baseline: ${res.error}`); }
  else if (res.status !== 0) { bad++; console.log(`FAIL baseline: the parity test fails on the unchanged code (exit ${res.status}), so no cut can prove anything\n${res.out.split('\n').filter(l => /FAIL /.test(l)).slice(0, 8).join('\n')}`); }
  else console.log(`ok   baseline: ${lineOf(res.out, /portal x device passed/)}`);
  console.log(`   ${pad('baseline')}${Math.round((t() - t0) / 1000)}s`);
}
for (const cut of CUTS) {
  const t0 = t(); ran++;
  console.log(`-- ${cut.id} ${cut.why} (port ${port})`);
  let line; let good = false;
  try {
    const res = await runCopy(cut.id, cut.edits, port++, cut.only);
    if (res.error) line = `FAIL ${cut.name}: ${res.error}`;
    else {
      const hit = lineOf(res.out, cut.expect);
      if (res.status !== 0 && hit) { good = true; line = `ok   ${cut.name}: ${hit}`; }
      else line = `FAIL ${cut.name}: the parity test still passes with the guard cut out (exit ${res.status}${res.status !== 0 ? ', but not on the guarding check' : ''})\n${res.out.split('\n').filter(l => /FAIL /.test(l)).slice(0, 6).join('\n') || res.out.slice(-400)}`;
    }
  } catch (e) { line = `FAIL ${cut.name}: ${e && e.message ? e.message : e}`; }
  if (!good) bad++;
  console.log(line);
  console.log(`   ${pad(cut.id)}${Math.round((t() - t0) / 1000)}s`);
}
console.log(bad ? `\n${bad} of ${ran} runs failed the proof` : `\nall ${CUTS.length} cuts caught${process.env.PROOF_BASELINE !== '0' ? ', the baseline passing' : ''}`);
process.exit(bad ? 1 : 0);
