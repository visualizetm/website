#!/usr/bin/env node
/* Sticky notes against the real handlers (stickies job; docs/SECURITY-AUDIT.md, the privacy wall): every check in
 * scripts/stickies-lib.mjs against the real api/. The guard proof (scripts/stickies-guard-proof.mjs) runs the same checks with
 * one guard cut at a time. Then the screen's half that needs no browser (desktop job, part 6): where a floating note is, and the
 * wall in the source, no app but the admin able to load the notes.
 *   node scripts/stickies-test.mjs */
import { runScreen, runStickies } from './stickies-lib.mjs';

const results = [...await runStickies(), ...await runScreen()];
let fails = 0;
for (const r of results) { console.log((r.pass ? 'ok   ' : 'FAIL ') + r.desc); if (!r.pass) fails++; }
console.log(fails ? `\n${results.length - fails} passed, ${fails} failed.` : `\n${results.length} passed, 0 failed.`);
process.exit(fails ? 1 : 0);
