#!/usr/bin/env node
/* The back tree's guards, each put back as the fault it stops (one back stack, milestone 2): a copy of src/shell with one line
 * cut, then the pure half of scripts/back-test.mjs on it (BACK_ROOT); the named check must fail.
 *   planner-to-root   a record's sub screen backs to the section root instead of the record (the old nav-history fallback)
 *   room-to-calls     the room backs to Calls instead of the queue
 *   summary-home      the summary backs to the home
 *   design-root       the design system is a root again (no Back, reachable from anywhere)
 *   callroom-to-calls Billy's call room backs to Calls instead of its lead card
 *   room-lead-origin  a room lead opened from Callbacks backs to Calls instead of Callbacks
 *   teamday-to-settings  Billy's day backs to the Settings list instead of Team
 * Less Clutter (the shell before it, put back one rule at a time):
 *   more-page-back       /more is a list screen again
 *   section-has-no-back  a section list (Invoices, Docs) is a root with no Back, as every list was
 *   tab-root-backs-home  a tab backs to the home, as every root did
 *   five-tabs            Deals is a fifth tab
 *   analytics-is-home    the first screen is called Analytics
 *   analytics-has-no-page  Analytics has no path of its own
 *   calendar-backs-home  the calendar backs to Home instead of Today
 *   portal-post-to-home  a client's post backs to Home instead of Posts
 *   portal-alerts-to-home  a client's Alerts backs to Home instead of You */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = 'src/shell/backTree.js';
const N = 'src/shell/nav.js';
const R = 'src/clientapp/portal/routes.js';
const CUTS = [
  { name: 'planner-to-root', file: T, check: /planner|tasks backs to the client|docs back to the client|showcase/, from: "  if ((m = p.match(/^\\/clients\\/([^/]+)\\/(planner|tasks|docs|showcase|requests|responses|portal|portal-tasks)$/))) return recordPathOf('clients', m[1]);", to: "  if ((m = p.match(/^\\/clients\\/([^/]+)\\/(planner|tasks|docs|showcase|requests|portal)$/))) return '/clients';" },
  { name: 'room-to-calls', file: T, check: /room backs to the queue/, from: "  if (/^\\/calls\\/room\\/[^/]+$/.test(p)) return '/calls/queue';", to: "  if (/^\\/calls\\/room\\/[^/]+$/.test(p)) return '/calls';" },
  { name: 'summary-home', file: T, check: /summary backs to Calls/, from: "  if (p === '/calls/queue' || p === '/calls/summary') return '/calls';", to: "  if (p === '/calls/queue') return '/calls';\n  if (p === '/calls/summary') return '/';" },
  { name: 'callroom-to-calls', file: T, check: /call room backs to its lead card/, from: "  if ((m = p.match(/^\\/(call|book)\\/([^/]+)$/))) return `/lead/${m[2]}`;", to: "  if ((m = p.match(/^\\/(call|book)\\/([^/]+)$/))) return '/';" },
  { name: 'room-lead-origin', file: T, check: /opened from Callbacks backs to Callbacks/, from: "    if (from === 'callbacks') return '/callbacks';", to: "" },
  { name: 'teamday-to-settings', file: T, check: /Billy's day backs to Team/, from: "  if (p === '/settings/team/day') return '/settings/team';\n", to: "" },
  { name: 'design-root', file: T, check: /design/, from: "'landing', 'settings', 'leads', 'lists', 'triage', 'booked'];", to: "'landing', 'settings', 'leads', 'lists', 'triage', 'booked', 'design'];" },
  /* Less Clutter: the old shell's rules, each put back. */
  { name: 'more-page-back', file: T, check: /\/more is not a list screen/, from: "'landing', 'settings', 'leads', 'lists', 'triage', 'booked'];", to: "'landing', 'settings', 'more', 'leads', 'lists', 'triage', 'booked'];" },
  { name: 'section-has-no-back', file: T, check: /opened cold shows Back/, from: "  }\n  return parentOf(p, search);\n}", to: "  }\n  if (isRoot(p)) return null;\n  return parentOf(p, search);\n}" },
  { name: 'tab-root-backs-home', file: T, check: /has nothing above it/, from: "  if (isTabRoot(p)) return null;\n", to: "" },
  { name: 'five-tabs', file: N, check: /the tab bar is four tabs/, from: "home: 'pipeline', homeOrder: 2, late: true, side: 'more', sideOrder: 1 },", to: "home: 'pipeline', homeOrder: 2, late: true, side: 'more', sideOrder: 1, tab: true, tabOrder: 2 }," },
  { name: 'analytics-is-home', file: N, check: /it is called Home, not Analytics/, from: "{ id: 'dashboard',   label: 'Home',  ", to: "{ id: 'dashboard',   label: 'Analytics'," },
  { name: 'analytics-has-no-page', file: N, check: /Analytics is its own entry/, from: "path: '/analytics',", to: "path: '/'," },
  { name: 'calendar-backs-home', file: T, check: /calendar is one level in and backs to Today/, from: "  if (p === '/calendar') return '/tasks';\n", to: "" },
  { name: 'portal-post-to-home', file: R, check: /one post backs to Posts/, from: "screen: 'post', up: '/posts'", to: "screen: 'post', up: '/'" },
  { name: 'portal-alerts-to-home', file: R, check: /Alerts backs to You/, from: "screen: 'alerts', up: '/you'", to: "screen: 'alerts', up: '/'" },
];
let bad = 0, proven = 0;
for (const cut of CUTS) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'back-cut-'));
  fs.cpSync(path.join(repoRoot, 'src', 'shell'), path.join(tmp, 'src', 'shell'), { recursive: true });
  fs.cpSync(path.join(repoRoot, R), path.join(tmp, R)); // the tree reads the client portal's own table
  const file = path.join(tmp, cut.file);
  const text = fs.readFileSync(file, 'utf8');
  if (!text.includes(cut.from)) { console.log(`FAIL ${cut.name}: the guard's line is not in ${cut.file}`); bad++; fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  fs.writeFileSync(file, text.replace(cut.from, cut.to));
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'back-test.mjs')], { cwd: repoRoot, env: { ...process.env, BACK_ROOT: tmp, AUDIT_BASE: '' }, encoding: 'utf8' });
  fs.rmSync(tmp, { recursive: true, force: true });
  const fails = `${r.stdout || ''}`.split('\n').filter(l => /^FAIL/.test(l));
  const named = fails.filter(l => cut.check.test(l));
  if (r.status !== 0 && named.length) { proven++; console.log(`ok   ${cut.name}: without the guard, ${fails.length} check(s) fail (${named[0].slice(5, 110)})`); }
  else { bad++; console.log(`FAIL ${cut.name}: every check still passes with the guard cut out${fails.length ? ` (other failures: ${fails[0].slice(0, 80)})` : ''}`); }
}
console.log(bad ? `\n${bad} guard(s) not proven.` : `\nEvery guard proven: ${proven} cut in turn, each one's check fails.`);
process.exit(bad ? 1 : 0);
