#!/usr/bin/env node
/* The test client against the real handlers (desktop job, Part 7): made, started fresh and turned off through PATCH call-leads
 * { action: 'test-reset' }; what is made for it afterwards is marked; it works for real (its pushes say Test: to Rob, its invoices never
 * ask Stripe, its emails go to its own address only); and it is in no cron, count, list, page, file or number, each named, each beside
 * a real client that is. The checks are scripts/test-client-lib.mjs.
 *   node scripts/test-client-test.mjs
 *   TEST_CLIENT_ROOT=<a copy> node scripts/test-client-test.mjs --json   the guard proof's way in */
import { runTestClient, repoRoot } from './test-client-lib.mjs';

const results = await runTestClient(process.env.TEST_CLIENT_ROOT || repoRoot);
const failed = results.filter(r => !r.pass);
if (process.argv.includes('--json')) { console.log(JSON.stringify(failed.map(r => r.id))); process.exit(0); }
for (const r of results) console.log(`  ${r.pass ? 'ok  ' : 'FAIL'} ${r.id}: ${r.desc}`);
console.log(`\n${results.length - failed.length} checks passed, ${failed.length} failed.`);
process.exit(failed.length ? 1 : 0);
