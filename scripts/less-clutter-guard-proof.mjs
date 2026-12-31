#!/usr/bin/env node
/* Less Clutter: every test that changed with the new layout, shown to still catch the old layout. Each fault is put back in a copy of the
 * repository and the updated test must fail on it, by the check named here.
 *   pure (no build; less-clutter-test reads the copy through LC_ROOT)
 *     calendar-lights-home   the calendar lights the Home tab, not Today
 *     logo-unsafe            a client's logo skips safeHref
 *     logo-link-lost         the link saved in brand.logoLink is not found
 *     sort-counts            Sort counts as a filter on
 *     review-not-yellow      posts waiting for approval leave a tile grey
 *     segment-forgets        a list's segment forgets the view Rob picked
 *   built (one vite build per fault, served on a port of its own, one test run against it)
 *     calendar-four-views    a phone offers Day and Week again          calendar-agenda-test
 *     calendar-chip-wall     the kinds are chips on the page again       calendar-agenda-test
 *     drafts-row-buttons     a Drafts row carries Send again             send-sheet-test
 *     today-chip-wall        the Today tab's five chips on a phone       money-ui-test
 *     invoice-row-buttons    a phone's invoice row carries its buttons   money-ui-test
 *     lead-sheet-hold        a lead's long press opens nothing lifted    gesture-test (one step)
 *     doc-heading-capitals   a doc's headings in capitals again          docs-read-ui-test
 *     clients-card-stack     the Clients tab is a stack of cards again   gesture-test (one step)
 *     logo-cover             a logo fills its tile and is cut again      logo-tile-test
 * Slow (a build per built fault). PROOF_ONLY=<name> runs one.
 *   PW_CHROME=/opt/pw-browsers/chromium node scripts/less-clutter-guard-proof.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PROOF_PORT || 4393);
const ONLY = process.env.PROOF_ONLY || '';
const PURE = [
  { name: 'calendar-lights-home', flag: /calendar lights tasks/, edits: [['src/shell/nav.js', "if (id === 'tasks' || id === 'calendar') return 'tasks';", "if (id === 'tasks') return 'tasks';"]] },
  { name: 'logo-unsafe', flag: /javascript: logo/, edits: [['src/lib/clientLogo.js', "return safeHref(sh.logoUrl) || safeHref(sh.brand?.logo?.dark)", "return (sh.logoUrl || '') || safeHref(sh.brand?.logo?.dark)"]] },
  { name: 'logo-link-lost', flag: /the link saved on the record's brand/, edits: [['src/lib/clientLogo.js', " || safeHref(lead?.brand?.logoLink) || '';", " || '';"]] },
  { name: 'sort-counts', flag: /Sort never counts/, edits: [['src/ui/filterCount.js', "(g.single ? (g.base !== undefined && value?.[g.id] !== undefined && value[g.id] !== g.base ? 1 : 0)", "(g.single ? (value?.[g.id] !== undefined && value[g.id] !== g.base ? 1 : 0)"]] },
  { name: 'review-not-yellow', flag: /posts waiting for the client are yellow/, edits: [['src/lib/clientRowPill.js', "  if (review) return { tone: 'yellow',", "  if (review && false) return { tone: 'yellow',"]] },
  { name: 'segment-forgets', flag: /a view Rob picked stays/, edits: [['src/lib/segment.js', "([...ids, ...extra].includes(picked) ? picked : firstWithRows(ids, counts))", "firstWithRows(ids, counts)"]] },
];
const BUILT = [
  { name: 'logo-cover', test: 'logo-tile-test.mjs', flag: /has space on all four sides/, edits: [['src/ui/LogoTile.jsx', "style={{ width: `${fit.width * 100}%`, height: `${fit.height * 100}%` }}", "style={{ width: '100%', height: '100%', objectFit: 'cover' }}"]] },
  { name: 'calendar-four-views', test: 'calendar-agenda-test.mjs', flag: /views are Agenda and Month and nothing else/, edits: [['src/pages/AdminCalendar.jsx', "options={[{ id: 'agenda', label: 'Agenda' }, { id: 'month', label: 'Month' }]}", "options={[{ id: 'agenda', label: 'Agenda' }, { id: 'month', label: 'Month' }, { id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }]}"]] },
  { name: 'calendar-chip-wall', test: 'calendar-agenda-test.mjs', flag: /no chip wall: the kinds are not on the page/, edits: [['src/pages/AdminCalendar.jsx', "        {phone ? (\n          <div className=\"cal-phead\">", "        {phone && <Row gap={2} wrap className=\"cal-filters\">{CRM_LAYERS.map(l => <Chip key={l.id} label={l.label} selected={layers.has(l.id)} onClick={() => {}} />)}</Row>}\n        {phone ? (\n          <div className=\"cal-phead\">"], ['src/pages/AdminCalendar.jsx', "IconButton, FilterSheet, Pill,", "IconButton, FilterSheet, Chip, Pill,"]] },
  { name: 'drafts-row-buttons', test: 'send-sheet-test.mjs', flag: /a row is one control/, edits: [['src/pages/AdminDrafts.jsx', "            <button type=\"button\" className=\"v-stretch\" onClick={() => openSheet(r)} aria-label={`Open ${title}, to ${recipientOf(r)}`}>{title}</button>", "            <button type=\"button\" className=\"v-stretch\" onClick={() => openSheet(r)} aria-label={`Open ${title}, to ${recipientOf(r)}`}>{title}</button>\n            <button type=\"button\" className=\"dr-send v-btn\" onClick={() => openSheet(r)}>Send</button>"]] },
  { name: 'today-chip-wall', test: 'money-ui-test.mjs', flag: /no chip wall and no card rows on a phone/, edits: [['src/pages/AdminTasksHome.jsx', "  const filters = phone ? null : (", "  const filters = (false) ? null : ("]] },
  { name: 'invoice-row-buttons', test: 'money-ui-test.mjs', flag: /a phone row carries no button/, edits: [['src/pages/AdminInvoices.jsx', "<span className=\"v-above iv-menu\"><Menu label={`${r.business} invoice actions`} items={items} /></span>", "<span className=\"v-above iv-menu\">{rowActions(r)}</span>"]] },
  { name: 'lead-sheet-hold', test: 'gesture-test.mjs', only: 'long press lifts the lead row', flag: /long press lifts the lead row/, edits: [['src/components/LeadSwipe.jsx', "        onHold={setTarget}>", "        onHold={() => {}}>"]] },
  { name: 'doc-heading-capitals', test: 'docs-read-ui-test.mjs', flag: /headings are in the display face, Inter, in sentence case/, edits: [['src/components/docs/docs.styles.js', ".dr-h1, .dr-h2 { margin: var(--v-space-4) 0 0; font-family: var(--v-font-display); text-transform: var(--v-title-case, uppercase);", ".dr-h1, .dr-h2 { margin: var(--v-space-4) 0 0; font-family: var(--v-font-display); text-transform: uppercase;"]] },
  { name: 'clients-card-stack', test: 'gesture-test.mjs', only: 'long press opens the hold menu on a client row', flag: /long press opens the hold menu on a client row/, edits: [['src/pages/AdminClients.jsx', "{phone ? <Stagger className=\"cl-grid\" cap={6}>", "{false ? <Stagger className=\"cl-grid\" cap={6}>"]] },
];

const copyRepo = (dirs) => { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-cut-')); for (const f of dirs) fs.cpSync(path.join(repoRoot, f), path.join(tmp, f), { recursive: true }); fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'dir'); return tmp; };
const apply = (tmp, cut) => { for (const [file, from, to] of cut.edits) { const p = path.join(tmp, file); const text = fs.readFileSync(p, 'utf8'); if (!text.includes(from)) return `${file} has changed shape; update the proof`; fs.writeFileSync(p, text.replace(from, to)); } return ''; };
let bad = 0; let proven = 0;
const verdict = (cut, r, out) => {
  const line = out.split('\n').find(l => /FAIL/.test(l) && cut.flag.test(l));
  if (r.status !== 0 && line) { proven++; console.log(`ok   ${cut.name}: ${cut.test || 'less-clutter-test.mjs'} fails on it (${line.trim().slice(0, 140)})`); }
  else { bad++; console.log(`FAIL ${cut.name}: the test let the fault through (exit ${r.status})\n${out.slice(-600)}`); }
};
for (const cut of PURE) {
  if (ONLY && cut.name !== ONLY) continue;
  const tmp = copyRepo(['src']);
  const why = apply(tmp, cut);
  if (why) { bad++; console.log(`FAIL ${cut.name}: ${why}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'less-clutter-test.mjs')], { cwd: repoRoot, env: { ...process.env, LC_ROOT: tmp }, encoding: 'utf8' });
  fs.rmSync(tmp, { recursive: true, force: true });
  verdict(cut, r, `${r.stdout || ''}${r.stderr || ''}`);
}
for (const cut of BUILT) {
  if (ONLY && cut.name !== ONLY) continue;
  const tmp = copyRepo(['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']);
  const why = apply(tmp, cut);
  if (why) { bad++; console.log(`FAIL ${cut.name}: ${why}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const build = spawnSync('npx', ['vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp, encoding: 'utf8' });
  if (build.status !== 0) { bad++; console.log(`FAIL ${cut.name}: the faulted copy did not build: ${(build.stderr || build.stdout).slice(-300)}`); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  const server = spawn('npx', ['vite', 'preview', '--outDir', path.join(tmp, 'dist'), '--port', String(PORT), '--strictPort'], { cwd: tmp, stdio: 'ignore', detached: true });
  await new Promise(res => setTimeout(res, 3500));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', cut.test)], { cwd: repoRoot, env: { ...process.env, AUDIT_BASE: `http://127.0.0.1:${PORT}`, AUDIT_VERBOSE: '1', ...(cut.only ? { GESTURE_ONLY: cut.only } : {}) }, encoding: 'utf8', timeout: 900000 });
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  await new Promise(res => setTimeout(res, 800));
  fs.rmSync(tmp, { recursive: true, force: true });
  verdict(cut, r, `${r.stdout || ''}${r.stderr || ''}`);
}
console.log(bad ? `\n${bad} fault(s) not caught.` : `\nEvery fault caught: ${proven} put back in turn.`);
process.exit(bad ? 1 : 0);
