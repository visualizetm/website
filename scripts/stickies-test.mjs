#!/usr/bin/env node
/* Sticky notes against the real handlers (stickies job; docs/SECURITY-AUDIT.md, the privacy wall): every check in
 * scripts/stickies-lib.mjs against the real api/. The guard proof (scripts/stickies-guard-proof.mjs) runs the same checks with
 * one guard cut at a time.
 *   node scripts/stickies-test.mjs */
import { runStickies } from './stickies-lib.mjs';

const results = await runStickies();
let fails = 0;
for (const r of results) { console.log((r.pass ? 'ok   ' : 'FAIL ') + r.desc); if (!r.pass) fails++; }
console.log(fails ? `\n${results.length - fails} passed, ${fails} failed.` : `\n${results.length} passed, 0 failed.`);
process.exit(fails ? 1 : 0);
