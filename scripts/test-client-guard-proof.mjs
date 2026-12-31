#!/usr/bin/env node
/* Proof that each thing that keeps the test client out of the numbers, out of Stripe and out of other people's inboxes is what does it
 * (desktop job, Part 7). For every cut: copy api/ and src/ to a temp tree, take ONE piece out of the real source (the line is found by a
 * text only it has and the piece must be on it exactly once, so a renamed guard fails loudly instead of passing quietly), run the same
 * checks (scripts/test-client-lib.mjs) on the copy and require that the named checks FAIL. Side by side, about half a minute.
 * Then three only a browser shows (BUILT: a list of the CRM's own that forgot to leave it out), each a build of the copy that
 * scripts/test-client-ui-test.mjs must fail on the page it changes.
 *   node scripts/test-client-guard-proof.mjs                 every cut (three builds, about three minutes)
 *   GUARD_BUILT=0 node scripts/test-client-guard-proof.mjs   the fast ones
 *   GUARD_ONLY='daily|the box' node scripts/test-client-guard-proof.mjs */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const F = '...NOT_TEST, ';
/* [name, file, a text only that line has, the piece taken out, what goes in its place, the checks that must fail] */
const read = (name, file, line, ...expect) => [name, file, line, F, '', expect];
const push = (name, file, line, ...expect) => [name, file, line, /, test: lead\??\.isTest === true/, '', expect.length ? expect : ['push-scan']];
const mark = (name, file, line, expect) => [name, file, line, / ?\.\.\.await testStamp\(db, [\w.]+\),/, '', [expect]];
const DAILY = 'api/_routes/cron-daily.js'; const REM = 'api/_routes/cron-reminders.js'; const COV = 'api/_lib/coveragePush.js'; const SHOW = 'api/showcase.js';
const RESET = 'api/_lib/testReset.js'; const LEADS = 'api/_routes/call-leads.js'; const SEND = 'api/_lib/email/send.js'; const DOOR = 'api/_routes/portal-public.js'; const FORMS = 'api/_lib/forms.js';

const CUTS = [
  /* ── The daily cron ── */
  read('daily: the bills', DAILY, 'const clients = await leads.find(', 'daily-bills', 'scan-reads'),
  read('daily: a wiped stage', DAILY, 'const wiped = await leads.find(', 'daily-heal', 'scan-reads'),
  read('daily: the linked businesses', DAILY, 'const linkedRows = await leads.find(', 'daily-linked', 'scan-reads'),
  read('daily: client since', DAILY, 'const unstamped = await leads.find(', 'daily-since', 'scan-reads'),
  read('daily: the concept sets', DAILY, "const liveSets = await db.collection('concept_sets')", 'scan-reads'),
  read('daily: the deals', DAILY, 'const inPlay = await leads.find(', 'daily-deals', 'scan-reads'),
  read('daily: the plans', DAILY, 'const planProjects = await projects.find(', 'daily-plan', 'scan-reads'),
  read('daily: the lead rules', DAILY, 'const ruleLeads = await leads.find(', 'daily-lead-rules', 'scan-reads'),
  read('daily: the project rules', DAILY, 'const ruleProjects = await projects.find(', 'daily-project-rules', 'scan-reads'),
  read('daily: the posts a plan counts', DAILY, "p.kind === 'retainer') ? await db.collection('posts')", 'scan-reads'),
  read('daily: the next steps', DAILY, 'const liveLeads = await leads.find(', 'daily-next-leads', 'scan-reads'),
  read('daily: the projects\' next steps', DAILY, 'const liveProjects = await projects.find(', 'daily-next-projects', 'scan-reads'),
  read('daily: nurture', DAILY, 'const parked = await leads.find(', 'daily-nurture', 'scan-reads'),
  read('daily: the scores', DAILY, 'const scoreRows = await leads.find(', 'daily-score', 'scan-reads'),
  read('daily: the scans', DAILY, 'const scanned = await leads.find(', 'daily-scans', 'scan-reads'),
  read('daily: the scraper, last', DAILY, '.sort({ createdAt: -1 }).limit(1).', 'daily-scraper', 'scan-reads'),
  read('daily: the scraper, a day', DAILY, 'createdAt: { $gte: since24 } }),', 'daily-scraper'),
  read('daily: the scraper, a week', DAILY, 'createdAt: { $gte: since7 } }),', 'daily-scraper'),
  /* ── The reminders cron, its sweeps and its digests ── */
  read('reminders: callbacks and meetings', REM, "$or: [{ callbackAt: { $exists: true, $ne: '' } }", 'rem-callback', 'rem-meeting', 'scan-reads'),
  read('reminders: a lead\'s task', REM, 'const taskLeads = await', 'rem-task-lead', 'scan-reads'),
  read('reminders: a project\'s task', REM, 'const taskProjects = await', 'scan-reads'),
  read('reminders: the owners', REM, 'const owners = await', 'scan-reads'),
  read('reminders: the digest', REM, 'const clients = await', 'rem-digest-bill', 'scan-reads'),
  read('reminders: reviews to ask for', REM, 'const released = prefs.reviews', 'scan-reads'),
  read('past due: the owners', COV, 'const owners = new Map(', 'scan-reads'),
  read('past due: the projects', COV, "const projects = await db.collection('projects')", 'scan-reads'),
  read('past due: the deals', COV, "'deal.invoices': { $exists: true }", 'scan-reads'),
  read('new leads', COV, 'const fresh = await', 'rem-scraped', 'scan-reads'),
  read('the email rules: leads', 'api/_lib/email/rules.js', "stage: { $nin: ['declined', 'lost'] }", 'rem-email-lead', 'scan-reads'),
  read('the email rules: projects', 'api/_lib/email/rules.js', "x.rule.scope === 'project') ?", 'scan-reads'),
  read('the client push sweep', 'api/_lib/clientPush.js', 'const homes = await col.find(', 'rem-client-push'),
  read('the sweep\'s linked businesses', 'api/_lib/clientPush.js', 'const linked = homes.length', 'rem-client-linked'),
  read('the 9:00 post push', 'api/_lib/plannerPush.js', "'planner.enabled': true, 'planner.todayPushedOn'", 'rem-today'),
  read('the day before a form is due', FORMS, "status: 'sent', deleted: { $ne: true }, dueAt:", 'rem-form-due'),
  /* ── The public site ── */
  read('the site: its page', SHOW, "'showcase.slug': slug })", 'site-slug'),
  read('the site: the client list', SHOW, 'const published = await', 'site-list'),
  read('the site: the reviews', SHOW, 'const rows = await', 'site-quotes', 'scan-reads'),
  read('the site: projects delivered', SHOW, "countDocuments({ ...NOT_TEST, stage: 'delivered' })", 'site-numbers', 'scan-reads'),
  read('the site: clients served', SHOW, 'const clientsServed = await', 'site-numbers', 'scan-reads'),
  /* ── Analytics, the score, dial lists, Billy, the export ── */
  read('analytics: the leads read', 'api/_routes/analytics.js', '.project(LEAD_FIELDS)', 'analytics-leads', 'scan-reads'),
  ['analytics: the projects read', 'api/_routes/analytics.js', '.project(PROJECT_FIELDS)', '{ ...NOT_TEST }', '{}', ['analytics-projects', 'scan-reads']],
  ...[['api/_lib', 'api'], ['src/lib', 'src']].flatMap(([dir, id]) => [
    [`analytics: a lead (${id})`, `${dir}/analytics.js`, 'if (!l || l.deleted', ' || l.isTest === true', '', [`analytics-${id}`]],
    [`analytics: a project (${id})`, `${dir}/analytics.js`, 'if (!p || p.archived', ' || p.isTest === true', '', [`analytics-${id}`]],
    [`the trades I win (${id})`, `${dir}/score.js`, 'for (const l of leads || []) { if (l.deleted', ' || l.isTest === true', '', [`score-${id}`]],
    [`callbacks due (${id})`, `${dir}/lists.js`, '.filter(l => !l.deleted && !isTest(l)', ' && !isTest(l)', '', [`callbacks-${id}`]],
  ]),
  read('callbacks due: the read', 'api/_lib/lists.js', "callStatus: 'callback' }).project(", 'daily-callbacks', 'scan-reads'),
  ['a list: the shared write', 'api/_lib/lists.js', 'const want = asked.filter(', ' && !tests.includes(x)', '', ['list-put']],
  ['a list: made or filled', 'api/_routes/lists.js', 'const tests = await testLeadIds(db); return ids.filter(', 'ids.filter(x => !tests.includes(x))', 'ids', ['list-post', 'list-patch']],
  read('Billy: his leads', 'api/_routes/caller.js', 'const visibleLeads = async', 'scan-reads'),
  read('Billy: what he booked', 'api/_routes/caller.js', "'bookedBy.who': BILLY })", 'billy-booked', 'scan-reads'),
  ['Billy: one lead', 'api/_lib/callerView.js', 'CALLER_STAGES.includes(normalizeStage(lead))', ' && lead.isTest !== true', '', ['billy-single']],
  ['the export', 'api/_routes/export.js', 'filter.linkedLeadId = {', /^.*$/, '', ['export']],
  ['Clients: the boxes and sections', 'src/lib/clientStanding.js', 'const real = (facts) =>', 'facts.filter(f => !isTest(f.lead))', 'facts', ['clients-bar', 'clients-sections']],
  ['the builder\'s Link another client', 'src/lib/portalBuilder.js', 'l && !l.deleted && l.isTest !== true', ' && l.isTest !== true', '', ['link-picker']],
  /* ── Made, started fresh, turned off ── */
  ['one at a time', RESET, 'can be one at a time', 'if (other)', 'if (false)', ['one-at-a-time']],
  ['only the test client starts fresh', RESET, 'if (b.make !== true) return', 'if (b.make !== true)', 'if (false)', ['refuses-plain']],
  ['real work is refused', RESET, 'has real work on it', 'if (why)', 'if (false)', ['refuses-work', 'refuses-money', 'refuses-held']],
  ['a field it writes over', RESET, 'if (field) return field;', 'if (field) return field;', '', ['refuses-held', 'refuses-money']],
  ['its own documents', RESET, 'countDocuments({ leadId, isTest: { $ne: true } })', 'for (const c of TEST_COLLECTIONS) if', 'for (const c of []) if', ['refuses-work']],
  ['only what it made is deleted', RESET, 'for (const c of TEST_COLLECTIONS) await', ', isTest: true', '', ['fresh-only-its-own']],
  ['only this lead\'s is deleted', RESET, 'for (const c of TEST_COLLECTIONS) await', 'leadId, ', '', ['fresh-only-its-own']],
  ['a PATCH cannot turn it on', LEADS, "delete clean.isTest; // only", 'delete clean.isTest;', '', ['patch-cannot']],
  ['nor a new lead', LEADS, "if (d[k] === undefined || k === 'isTest')", " || k === 'isTest'", '', ['create-cannot']],
  ['nor a bulk edit', LEADS, /^ +delete clean\.isTest;$/, 'delete clean.isTest;', '', ['create-cannot']],
  ['nor a restore beside another', LEADS, 'You already have a test client', 'if (test &&', 'if (false &&', ['restore-second']],
  ['nothing links under it', 'api/_lib/portalAccount.js', 'Your test client is one business', 'if (isTest(lead))', 'if (false)', ['no-linking']],
  ['and it links under nobody', 'api/_lib/portalAccount.js', 'That is your test client. It stays', 'if (isTest(target))', 'if (false)', ['no-linking']],
  /* ── What is made on it afterwards is marked ── */
  mark('marked: a project', 'api/_routes/projects.js', '...doc, ...await testStamp(', 'stamp-projects'),
  mark('marked: a post', 'api/_routes/posts.js', '...doc, ...await testStamp(', 'stamp-posts'),
  mark('marked: a quote', 'api/_routes/quotes.js', '...who, ...await testStamp(', 'stamp-quotes'),
  ['marked: a doc', 'api/_routes/docs.js', 'order: Date.now() } : await testStamp(db, leadId)', 'await testStamp(db, leadId)', '{}', ['stamp-docs']],
  mark('marked: a form', 'api/_routes/forms.js', "status: 'draft', sentAt: '', sentVia: ''", 'stamp-forms'),
  mark('marked: an ask', 'api/_routes/forms.js', "sentVia: 'app', ...await testStamp(", 'stamp-ask'),
  mark('marked: a concept set', 'api/_routes/concept-sets.js', '...doc, ...await testStamp(', 'stamp-concepts'),
  mark('marked: a print order', 'api/_routes/orders.js', '...doc, ...await testStamp(', 'stamp-orders'),
  mark('marked: an idea', 'api/planner.js', '...await testStamp(', 'stamp-ideas'),
  mark('marked: a form\'s draft', FORMS, "draft: true, submittedAt: '', roundUsed: null", 'stamp-draft'),
  mark('marked: a form\'s answers', FORMS, '...await testStamp(db, leadId)', 'stamp-answers'),
  mark('marked: a change', FORMS, 'requests: [req], ...await testStamp(', 'stamp-change'),
  mark('marked: a team answer', 'api/_lib/formShare.js', "seenAt: '', ...await testStamp(", 'stamp-share'),
  mark('marked: a reorder', DOOR, "const order = { source: 'client'", 'stamp-reorder'),
  ['marked: an email', 'api/_lib/email/log.js', 'const doc = isTest(stamp)', '{ ...row, ...stamp, leadId: row.recordId }', 'row', ['stamp-email', 'stamp-email-lead']],
  ['a quote that moves', 'api/_routes/quotes.js', 'Object.assign(allowed, who, await testMoved(', ', await testMoved(db, allowed.leadId)', '', ['stamp-moves']],
  /* ── Rob's pushes say Test: ── */
  ['the word itself', 'api/_lib/notify.js', 'title: `Test: ${message.title}`', '`Test: ${message.title}`', 'message.title', ['push-says-test', 'push-message', 'push-paid']],
  push('push: they posted it', 'api/planner.js', 'tag: `planner-posted-', 'push-says-test', 'push-scan'),
  push('push: an idea', 'api/planner.js', '/planner?ideas=1`'),
  push('push: a month approved', 'api/_lib/plannerPush.js', 'tag: `planner-month-'),
  push('push: a message', DOOR, "category: 'client', test: lead.isTest === true }); } catch { /* the write stands", 'push-message', 'push-scan'),
  push('push: a reorder', DOOR, '/orders?open='),
  push('push: from the portal', DOOR, '/clients?open=${String(lead._id)}`'),
  push('push: their task', DOOR, /\/tasks`, category: 'client', test: lead\.isTest === true \}\);$/),
  push('push: a form\'s answers', FORMS, '/responses`'),
  push('push: a change', FORMS, '${encodeURIComponent(leadId)}/requests`'),
  push('push: a reply', FORMS, '${encodeURIComponent(String(lead._id))}/requests`'),
  push('push: a team answer', 'api/_lib/formShare.js', "category: 'client', test: lead.isTest === true, tag: `form-link-"),
  push('push: a locked code', 'api/_routes/app-public.js', 'tag: `client-code-locked-'),
  push('push: a booking', 'api/_routes/caller.js', 'tag: `booked-'),
  push('push: concepts answered', 'api/_routes/concepts-public.js', '/concepts?set='),
  push('push: a review', 'api/_routes/review-public.js', '/reviews?open='),
  push('push: a failed email', 'api/_lib/email/failed.js', "category: 'email', test:"),
  push('push: a payment', COV, 'title: `Paid: ', 'push-paid'),
  /* ── Stripe and email ── */
  ['Stripe is never asked', 'api/_lib/stripe.js', 'if (!invoice || invoice.payUrl', ' || test', '', ['no-stripe', 'no-stripe-hook']],
  ['the invoice email', SEND, 'attachPaymentLink(', ', test: isTest(ctx.lead)', '', ['no-stripe']],
  ['the older invoice door', 'api/_routes/send-email.js', 'attachPaymentLink(invoice', ', test: isTest(lead)', '', ['no-stripe-hook']],
  ['no number of the real run', SEND, "isTest(ctx.lead) ? 'TEST'", "isTest(ctx.lead) ? 'TEST' : ", '', ['no-number']],
  ['its own address only', SEND, "if (!isTest(lead)) return '';", 'if (!isTest(lead))', 'if (true)', ['email-address', 'email-queue']],
];

/* A list of the CRM's own that forgot to leave it out. AdminApp makes them once, so each is one word there, and one page's own. */
const BUILT = [
  { name: 'the CRM\'s leads', file: 'src/pages/AdminApp.jsx', from: 'leads: realOnly(callLeads)', to: 'leads: callLeads', flag: /reads the same with a test client/ },
  { name: 'the CRM\'s projects', file: 'src/pages/AdminApp.jsx', from: 'projects: realOnly(projects)', to: 'projects', flag: /\/(projects|invoices).* reads the same with a test client/ },
  { name: 'the quotes page', file: 'src/pages/AdminQuotes.jsx', from: 'all && realOnly(all)', to: 'all', flag: /\/quotes reads the same with a test client/ },
];

let bad = 0;
const picked = (name) => !process.env.GUARD_ONLY || process.env.GUARD_ONLY.split('|').some(x => name.includes(x));
const say = (good, name, text) => { if (!good) bad++; console.log(`${good ? 'ok   ' : 'FAIL '}${name.padEnd(34)} ${text}`); };
/** The source with the piece out, or why it could not be: the line must be there once and the piece once on it. */
function without(text, line, piece, to) {
  const rows = text.split('\n'); const at = rows.flatMap((l, i) => ((line instanceof RegExp ? line.test(l) : l.includes(line)) ? [i] : []));
  if (at.length !== 1) return { why: `its line is there ${at.length} times, not once` };
  const n = piece instanceof RegExp ? (rows[at[0]].match(new RegExp(piece.source, 'g')) || []).length : rows[at[0]].split(piece).length - 1;
  if (n !== 1) return { why: `the piece is on its line ${n} times, not once` };
  rows[at[0]] = rows[at[0]].replace(piece, () => to); return { text: rows.join('\n') };
}
const run = (args, opts, ms) => new Promise((done) => {
  const p = spawn(args[0], args.slice(1), { cwd: root, ...opts }); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const t = setTimeout(() => p.kill('SIGKILL'), ms); p.on('close', (code) => { clearTimeout(t); done({ code, out }); });
});
/** Runs the jobs a few at a time and says each in its own order. */
async function pool(jobs, size, fn) { const left = [...jobs]; await Promise.all(Array.from({ length: size }, async () => { while (left.length) await fn(left.shift()); })); }

const tmpBase = path.join(root, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const cuts = CUTS.filter(c => picked(c[0]));
await pool(cuts, Math.max(2, Math.min(8, os.cpus().length)), async ([name, file, line, piece, to, expect]) => {
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'test-client-cut-'));
  try {
    const cut = without(fs.readFileSync(path.join(root, file), 'utf8'), line, piece, to);
    if (!cut.text) { say(false, name, `${file}: ${cut.why} (the source moved; update the cut)`); return; }
    for (const d of ['api', 'src']) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true, filter: (s) => !/\.(jsx|css|png|svg|woff2?)$/.test(s) });
    fs.writeFileSync(path.join(tmp, file), cut.text);
    const r = await run([process.execPath, 'scripts/test-client-test.mjs', '--json'], { env: { ...process.env, TEST_CLIENT_ROOT: tmp } }, 60000);
    let failed = null; try { failed = JSON.parse(r.out.trim().split('\n').pop()); } catch { /* it did not run */ }
    if (!failed) { say(false, name, `the checks did not run on the copy: ${r.out.slice(-200)}`); return; }
    const missed = expect.filter(id => !failed.includes(id));
    say(!missed.length, name, missed.length ? `${missed.join(', ')} still pass${missed.length === 1 ? 'es' : ''} (failing: ${failed.join(', ') || 'none'})` : `${expect.join(', ')} fail${expect.length === 1 ? 's' : ''}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

const built = process.env.GUARD_BUILT === '0' ? [] : BUILT.filter(b => picked(b.name));
await pool(built, 2, async ({ name, file, from, to, flag }) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'test-client-built-'));
  try {
    for (const f of ['src', 'public', 'index.html', 'vite.config.js', 'vercel.json', 'package.json', 'scripts']) fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
    const text = fs.readFileSync(path.join(tmp, file), 'utf8'); const n = text.split(from).length - 1;
    if (n !== 1) { say(false, name, `${file}: the guard's source is there ${n} times, not once (the source moved; update the cut)`); return; }
    fs.writeFileSync(path.join(tmp, file), text.replace(from, () => to));
    const made = await run(['npx', 'vite', 'build', '--outDir', path.join(tmp, 'dist')], { cwd: tmp }, 300000);
    if (made.code !== 0) { say(false, name, `the copy did not build: ${made.out.slice(-300)}`); return; }
    const r = await run([process.execPath, 'scripts/test-client-ui-test.mjs'], { env: { ...process.env, TC_DIST: path.join(tmp, 'dist'), TC_ONLY: '1440' } }, 300000);
    const hit = r.out.split('\n').find(l => /^FAIL /.test(l) && flag.test(l));
    say(r.code !== 0 && !!hit, name, hit ? `test-client-ui-test fails (${hit.slice(5, 110)})` : `test-client-ui-test let it through (exit ${r.code})`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
if (process.env.GUARD_BUILT === '0') console.log(`(${BUILT.filter(b => picked(b.name)).length} built cuts left out: GUARD_BUILT=0)`);
const total = cuts.length + built.length;
console.log(bad ? `\n${bad} of ${total} guard proofs failed.` : `\nEvery cut is caught (${total} cuts).`);
process.exit(bad ? 1 : 0);
