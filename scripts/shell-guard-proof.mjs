#!/usr/bin/env node
/* The shell's rules, each put back as the fault it stops (Less Clutter): one fault at a time in a copy of the repository, built
 * there, served on a port of its own, and the chrome audit run on one state (AUDIT_ONLY): it must flag the fault by name.
 *   account-card        an account card with Sign out on Home (it was on the More page; a thumb cannot land on it now)
 *   icon-only-tabs      the tabs lose their visible labels (the old rule: icons only)
 *   icon-only-room      the same in Billy's Call Room, which shares the bar
 *   more-tab            a fifth tab, More
 *   global-trio         Search and Quick add back in every phone top bar
 *   bell-everywhere     the bell on a page that is not Home
 *   no-fab              the round + beside the tab bar is gone
 *   section-no-back     a section list (Invoices) is a root with no Back, as every list was
 *   three-actions       a third action in a top bar
 * Slow (one vite build per fault); run it when the shell or the chrome audit changes.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/shell-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PROOF_PORT || 4391);
const ONLY = process.env.PROOF_ONLY || '';
const CUTS = [
  { name: 'account-card', state: 'home', flag: /account card/, edits: [['src/pages/AdminHome.jsx', "        <BillyToday />\n      </ScrollArea>", "        <BillyToday />\n        <div className=\"mo-user\"><strong>Rob</strong><span>Visualize Studio</span><button type=\"button\">Sign out</button></div>\n      </ScrollArea>"]] },
  { name: 'icon-only-tabs', state: 'home', flag: /each needs its visible label/, edits: [['src/shell/TabBar.jsx', "                <span className=\"sh-tab-label\" aria-hidden=\"true\">{label}</span>\n", '']] },
  { name: 'icon-only-room', state: 'room-today', flag: /the room's tabs show/, edits: [['src/shell/TabBar.jsx', "                <span className=\"sh-tab-label\" aria-hidden=\"true\">{label}</span>\n", '']] },
  { name: 'more-tab', state: 'home', flag: /there is a More tab/, edits: [['src/shell/TabBar.jsx', "        </div>\n        {fab && <div className=\"sh-tabs-fab\">{fab}</div>}", "          <button type=\"button\" className=\"sh-tab sh-tab--more\" aria-label=\"More\"><span className=\"sh-tab-label\">More</span></button>\n        </div>\n        {fab && <div className=\"sh-tabs-fab\">{fab}</div>}"]] },
  { name: 'global-trio', state: 'clients-list', flag: /top bar keeps Search, Quick add/, edits: [['src/shell/TopBar.jsx', "        {shown.map(a => (a.menu", "        <IconButton icon={Bell01} label=\"Search\" tooltip={false} className=\"sh-top-action\" /><IconButton icon={Bell01} label=\"Quick add\" tooltip={false} className=\"sh-top-action\" />\n        {shown.map(a => (a.menu"]] },
  { name: 'bell-everywhere', state: 'invoices', flag: /bell is on a page that is not Home/, edits: [['src/shell/TopBar.jsx', "    .sh-top .sh-top-add, .sh-top .sh-top-bell { display: none; }", "    .sh-top .sh-top-add { display: none; }"]] },
  { name: 'no-fab', state: 'home', flag: /the round \+ is not on screen/, edits: [['src/shell/AppShell.jsx', "fab={<QuickAdd action={fabAction} />}", "fab={null}"]] },
  { name: 'section-no-back', state: 'invoices', flag: /a list one level in has no Back/, edits: [['src/shell/backTree.js', "  }\n  return parentOf(p, search);\n}", "  }\n  if (isRoot(p)) return null;\n  return parentOf(p, search);\n}"]] },
  { name: 'three-actions', state: 'home', flag: /3 top bar actions/, edits: [['src/shell/TopBar.jsx', "export const TOP_ACTIONS_MAX = 2;", "export const TOP_ACTIONS_MAX = 3;"], ['src/pages/AdminHome.jsx', "      { id: 'more', label: 'More', icon: 'DotsHorizontal', menu: [", "      { id: 'third', label: 'Third', icon: 'Sun', onClick: () => {} },\n      { id: 'more', label: 'More', icon: 'DotsHorizontal', menu: ["]] },
];

let bad = 0; let proven = 0;
for (const cut of CUTS) {
  if (ONLY && cut.name !== ONLY) continue;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-cut-'));
  for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
  let applied = true;
  for (const [file, from, to] of cut.edits) {
    const p = path.join(tmp, file); const text = fs.readFileSync(p, 'utf8');
    if (!text.includes(from)) { applied = false; console.log(`FAIL ${cut.name}: ${file} has changed shape; update the proof`); break; }
    fs.writeFileSync(p, text.replace(from, to));
  }
  if (!applied) { bad++; fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8' });
  if (build.status !== 0) { bad++; console.log(`FAIL ${cut.name}: the faulted copy did not build: ${(build.stderr || build.stdout).slice(-300)}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  /* The preview runs in its own process group so the kill below reaches vite itself, not only npx: a server left behind on the port would serve the wrong build to the next cut. */
  const server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
  await new Promise(r => setTimeout(r, 3500));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'chrome-audit.mjs')], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: `http://127.0.0.1:${PORT}`, AUDIT_ONLY: cut.state }, encoding: 'utf8' });
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  await new Promise(res => setTimeout(res, 800));
  fs.rmSync(tmp, { recursive: true, force: true });
  const line = (r.stdout || '').split('\n').find(l => /FAIL/.test(l) && cut.flag.test(l));
  if (r.status !== 0 && line) { proven++; console.log(`ok   ${cut.name}: the chrome audit flags it (${line.trim().slice(0, 150)})`); }
  else { bad++; console.log(`FAIL ${cut.name}: the chrome audit let the fault through\n${(r.stdout || '').slice(-500)}`); }
}
console.log(bad ? `\n${bad} fault(s) not caught.` : `\nEvery fault caught: ${proven} put back in turn.`);
process.exit(bad ? 1 : 0);
