/* clients-standing-test (desktop job, Part 3): who pays by the month, who I am working for now, who went quiet, and the writes behind the
 * switches. Pure: src/lib/clientStanding.js and src/lib/clientMoves.js, the server half (the two fields through
 * sanitize(), no draft and no push with no amount) is in deals-test and coverage-push-test. It runs itself in both time zones and both must pass. Run: node scripts/clients-standing-test.mjs */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const ZONES = ['America/New_York', 'UTC'];
if (!process.env.STANDING_ZONE) {
  let bad = 0;
  for (const z of ZONES) { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ: z, STANDING_ZONE: z }, encoding: 'utf8' }); process.stdout.write(r.stdout); if (r.status) { bad += 1; process.stderr.write(r.stderr); } }
  process.exit(bad ? 1 : 0);
}
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else { fails.push(m); console.log(`  FAIL ${m}`); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (${JSON.stringify(a)}${JSON.stringify(a) === JSON.stringify(b) ? '' : `, wanted ${JSON.stringify(b)}`})`);
const S = await import('../src/lib/clientStanding.js');
const M = await import('../src/lib/clientMoves.js');
const { retainerOf, RETAINERS, MONTHLY_PLANS } = await import('../src/shared/pricing.js');
const { isOnRetainer, retainerBills, nextDateFor } = await import('../src/lib/projects.js');

/* Noon on a day a month after the clocks went back, so 30 and 90 days back both cross the change. */
const NOW = new Date(2026, 11, 2, 12, 0, 0).getTime();
const day = (n, h = 9) => { const d = new Date(NOW); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d; };
const iso = (n, h) => day(n, h).toISOString();
const key = (n) => { const d = day(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const client = (x = {}) => ({ _id: 'C1', business: 'North Test Co', askFor: 'Sam Reed', stage: 'client', ...x });
const project = (x = {}) => ({ _id: 'P1', leadId: 'C1', name: 'Test site', kind: 'web', stage: 'build', invoices: [], createdAt: iso(200), ...x });
const quiet = (lead, projects = [], posts = []) => S.quietOf(lead, projects, posts, NOW);

/* 1. The four edges, one source at a time, with a day key and with an instant late in the day. */
for (const [n, level, isQuiet] of [[29, 'fine', false], [30, 'yellow', true], [89, 'yellow', true], [90, 'red', true]]) {
  for (const [how, lead] of [['a day key', client({ purchases: [{ amount: 100, at: key(n) }] })], ['a morning', client({ contactLog: [{ type: 'text', at: iso(n, 8) }] })], ['a late evening', client({ callLog: [{ outcome: 'callback', at: iso(n, 23) }] })]]) {
    const q = quiet(lead); eq([q.days, q.level, q.quiet], [n, level, isQuiet], `${n} days, ${how}`);
  }
}
eq((({ days, level, quiet: q, last }) => [days, level, q, last])(quiet(client())), [null, 'red', true, null], 'never logged is red and quiet');
eq([S.levelOf(29), S.levelOf(30), S.levelOf(89), S.levelOf(90), S.levelOf(null)], ['fine', 'yellow', 'yellow', 'red', 'red'], 'the levels');
eq([null, 0, 1, 29, 30, 59, 60, 95, 364, 720, 730, 1100].map(S.quietWords), ['Never logged', 'Talked today', 'Talked yesterday', 'Talked 29 days ago', 'Quiet 1 month', 'Quiet 1 month', 'Quiet 2 months', 'Quiet 3 months', 'Quiet 12 months', 'Quiet 23 months', 'Quiet 2 years', 'Quiet 3 years'], 'the words');

/* 2. What counts as talking, and what does not. */
const told = (lead, projects = [], posts = []) => S.lastTalked(client(lead), projects, posts, NOW)?.text || null;
eq(told({ callLog: [{ outcome: 'no', at: iso(0, 9) }] }), 'Call, Dec 2', 'a call that reached them');
eq(told({ callLog: [{ outcome: 'no-answer', at: iso(3) }, { outcome: 'wrong-number', at: iso(2) }, { at: iso(1) }] }), null, 'a call nobody answered is not talking');
eq(told({ contactLog: [{ type: 'email', at: iso(5) }] }), 'Email, Nov 27', 'an email on the contact log');
eq(told({ contactLog: [{ type: 'other', at: iso(5) }] }), 'Talked, Nov 27', 'I talked to them');
eq(told({ meeting: { date: key(2), time: '10:00' } }), 'Meeting, Nov 30', 'a meeting that happened');
eq(told({ meeting: { date: key(-2), time: '10:00' } }), null, 'a meeting still to come is not');
eq(told({ meeting: { date: key(2), time: '10:00', noShowAt: iso(2) } }), null, 'nor one they missed');
eq(told({ portal: { messages: [{ text: 'hi', at: iso(4) }] } }), 'Message, Nov 28', 'their message');
eq(told({ portal: { callRequest: { start: iso(-1), at: iso(1) } } }), 'Message, Dec 1', 'a call they asked for');
eq(told({ portal: { siteChanges: [{ at: iso(1) }] } }), 'Message, Dec 1', 'a site change they asked for');
eq(told({ portal: { lastAnswerAt: iso(6) } }), 'Answers, Nov 26', 'a form they answered');
eq(told({ portal: { approvals: [{ status: 'pending', requestedAt: iso(1) }, { status: 'approved', respondedAt: iso(7) }] } }), 'Approval, Nov 25', 'an approval they answered, never one that waits');
eq(told({}, [], [{ leadId: 'C1', status: 'approved', decidedAt: iso(8) }, { leadId: 'C2', decidedAt: iso(1) }, { leadId: 'C1', status: 'review', updatedAt: iso(1) }]), 'Posts, Nov 24', 'a post they decided on, theirs only');
eq(told({ purchases: [{ amount: 250, at: key(9) }, { amount: 0, at: key(1) }] }), 'Payment, Nov 23', 'a payment');
eq(told({}, [project({ deliveredAt: iso(10), stage: 'delivered' }), project({ _id: 'P2', leadId: 'C2', deliveredAt: iso(1) })]), 'Delivery, Nov 22', 'a delivery, theirs only');
eq(told({ contactLog: [{ type: 'text', at: iso(400) }] }), `Text, ${day(400).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`, 'another year says its year');
eq(told({ contactLog: [{ type: 'call', at: iso(40) }, { type: 'text', at: iso(12) }], purchases: [{ amount: 5, at: key(20) }] }), 'Text, Nov 20', 'the newest one wins');
eq(told({ contactLog: [{ type: 'call', at: iso(-3) }, { type: 'call', at: 'soon' }] }), null, 'a day to come, and a value that is no day, are not talking');

/* 3. One client, one place. */
const paid = { planId: 'site-care', amount: 100, status: 'active', billDay: 5, nextBillAt: key(-3) };
eq(S.standingOf(client({ retainer: paid }), [project()]), 'monthly', 'monthly comes before a live project');
eq(['active', 'ending', 'paused', 'cancelled'].map(status => S.standingOf(client({ retainer: { ...paid, status } }))), ['monthly', 'monthly', 'none', 'none'], 'monthly is isOnRetainer and nothing else');
eq(S.standingOf(client({ runsSocial: true })), 'none', 'their social alone is not monthly');
eq(S.standingOf(client(), [project()]), 'active', 'a live project');
eq(S.standingOf(client({ clientStatus: 'paused' }), [project()]), 'none', 'a client on hold');
eq([project({ stage: 'delivered' }), project({ archived: true }), project({ kind: 'retainer' }), project({ leadId: 'C2' })].map(p => S.standingOf(client(), [p])), ['none', 'none', 'none', 'none'], 'delivered, archived, a monthly plan and another client are not live');
ok(!S.isQuiet(client({ retainer: paid }), [], [], NOW) && !S.isQuiet(client(), [project()], [], NOW), 'a monthly client and one with a job are never quiet');
ok(S.isQuiet(client({ clientStatus: 'paused' }), [project()], [], NOW), 'one on hold can be');

/* 4. The job, what they owe, the plan, the next step, the posts. */
eq(S.jobOf(client(), [project()]).text, 'Build, step 4 of 5', 'the stage bar of a website');
eq(S.jobOf(client(), [project({ kind: 'brand', stage: 'delivery' })]).text, 'Delivery, step 4 of 4', 'a brand job has no build');
eq(S.jobOf(client(), [project({ stage: 'delivered' })]), null, 'no live job, no bar');
eq(S.lastJobOf(client(), [project({ stage: 'delivered', name: 'Old site' })]), 'Old site', 'the last job by name');
const inv = (x) => ({ id: Math.random().toString(36).slice(2), label: 'x', amount: 100, status: 'sent', dueAt: key(-5), ...x });
eq(S.owesOf(client(), [project({ invoices: [inv(), inv({ amount: 50, dueAt: key(5) }), inv({ status: 'draft' }), inv({ status: 'paid', paidAt: iso(1) })] })], NOW), { amount: 150, late: true }, 'sent and unpaid, never a draft or a paid one');
eq(S.monthlyOf(client({ retainer: { ...paid, planId: 'site-social', amount: 0 } })), { label: 'Site + Social', amount: 0, unset: true, ending: false }, 'no amount yet');
eq(S.nextStepOf(client(), [project()], NOW), null, 'no next step set');
eq((({ label, late }) => [label, late])(S.nextStepOf(client({ checklists: [{ id: 'l', name: 'T', items: [{ id: 'a', text: 'Later', due: iso(-4), done: false }] }] }), [project({ checklists: [{ id: 'm', name: 'T', items: [{ id: 'b', text: 'Send the draft', due: iso(2), done: false }] }] })], NOW)), ['Send the draft', true], 'the soonest across the client and the job, and that it is late');
const post = (status, x = {}) => ({ _id: Math.random().toString(36), leadId: 'C1', status, imageUrl: 'https://res.cloudinary.com/x/i.jpg', date: key(-1), ...x });
eq((({ waiting, approved, show }) => [waiting, approved, show.length, show[0].status])(S.clientPosts([post('approved'), post('review'), post('review', { deleted: true }), post('approved'), post('approved'), post('approved'), post('posted')], 'C1')), [1, 4, 4, 'review'], 'the posts: counts, four pictures, the waiting ones first');

/* 5. The bar and the sections agree: a box leaves exactly what it counts. */
const book = [client({ _id: 'A', retainer: paid }), client({ _id: 'B', retainer: { ...paid, amount: 0 }, runsSocial: true }), client({ _id: 'D' }), client({ _id: 'E', contactLog: [{ type: 'call', at: iso(45) }] }), client({ _id: 'F', contactLog: [{ type: 'call', at: iso(120) }] }), client({ _id: 'G', contactLog: [{ type: 'call', at: iso(3) }] }), client({ _id: 'H' })];
const facts = book.map(l => S.clientFacts(l, [project({ leadId: 'D', invoices: [inv()] })], [post('review', { leadId: 'B' }), post('review', { leadId: 'D' })], NOW));
const bar = S.clientBar(facts); const secs = S.clientSections(facts);
eq(bar, { monthly: { count: 2, total: 100, unset: 1 }, social: { count: 1, waiting: 1 }, working: { count: 1 }, quiet: { count: 3, red: 2 }, owes: { count: 1, amount: 100, late: 0 } }, 'the five boxes');
for (const id of S.CLIENT_BOXES) eq(facts.filter(f => S.inBox(f, id)).length, bar[id].count, `the ${id} box leaves what it counts`);
eq([secs.monthly, secs.working, secs.none].map(l => l.map(f => f.id).join('')), ['AB', 'D', 'HFEG'], 'the sections, longest quiet first with never logged on top');
eq(secs.monthly.length + secs.working.length + secs.none.length, book.length, 'every client is in one section');
eq(S.sayHiTo(facts).map(f => f.id).join(''), 'HFE', 'say hi to the three quietest, never one we talked to this month');

/* 6. The plans and the switches. */
eq(MONTHLY_PLANS.map(p => [p.label, p.price]), [['Site Care', 100], ['Site + Social', 300], ['Site, Social + Ads', 600]], 'the three plans');
ok(MONTHLY_PLANS.every(p => retainerOf(p.id)?.label === p.label) && retainerOf('nope') === null, 'retainerOf resolves them, and nothing else');
eq(RETAINERS.map(r => r.id), ['site-care', 'content-kit', 'ad-creatives', 'growth'], 'what the public site and the quotes read is as it was');
for (const f of ['src/pages/Services.jsx', 'src/components/record/PricingSection.jsx', 'src/pages/AdminQuote.jsx', 'src/lib/quote.js']) { let t = ''; try { t = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); } catch { continue; } ok(!/MONTHLY_PLANS|OTHER_PLAN/.test(t), `${f} does not read the monthly plans`); }
const on = M.monthlyPatch(client(), { planId: 'site-social', amount: 300, billDay: 5 }, NOW).retainer;
eq([on.planId, on.amount, on.billDay, on.status, on.nextBillAt, on.startedAt], ['site-social', 300, 5, 'active', '2026-12-05', '2026-12-02'], 'on, billed on the next 5th');
eq(M.monthlyPatch(client(), { planId: 'site-care', amount: 100, billDay: 1 }, NOW).retainer.nextBillAt, '2027-01-01', 'a bill day gone by is next month');
eq(M.monthlyPatch(client(), { planId: 'site-care', amount: 100, billDay: 2 }, NOW).retainer.nextBillAt, '2026-12-02', 'today counts');
const bare = M.monthlyPatch(client(), { planId: 'site-care', amount: 0, billDay: 5 }, NOW).retainer;
eq([bare.amount, bare.nextBillAt, isOnRetainer({ retainer: bare })], [0, '', true], 'no amount: monthly, with no bill day counted');
eq(M.monthlyPatch(client({ retainer: on }), { amount: 325 }, NOW).retainer, { ...on, amount: 325 }, 'a new amount changes nothing else');
eq(M.monthlyPatch(client({ retainer: { ...on, status: 'cancelled', nextBillAt: '', stripeCancelledAt: 'x', projectId: 'P9' } }), { planId: 'site-care' }, NOW).retainer, { ...on, planId: 'site-care', amount: 100, nextBillAt: '2026-12-05', cancelAt: '', projectId: '', stripeCancelledAt: '' }, 'on again after a cancel starts from today, at the plan\'s price');
eq(M.monthlyPatch(client(), { amount: 450, billDay: 3 }, NOW).retainer.planId, 'other', 'Other amount');
const off = M.monthlyOffPatch(client({ retainer: { ...on, stripeSubscriptionId: 'sub_1' } }));
eq([off.retainer.status, off.retainer.nextBillAt, off.retainer.amount], ['cancelled', '', 300], 'off is cancelled');
ok(M.hasStripe(client({ retainer: { ...on, stripeSubscriptionId: 'sub_1' } })) && !M.hasStripe(client({ retainer: on })), 'Stripe is named only when there is a subscription');
eq(M.undoOf(client({ retainer: on }), off), { retainer: on }, 'Undo is the plan as it was');
eq([M.undoOf(client(), { retainer: on }), M.undoOf(client(), M.socialPatch(true)), M.undoOf(client(), M.talkedPatch(client(), NOW))], [{ retainer: null }, { runsSocial: false }, { contactLog: [] }], 'Undo where there was nothing');
const said = M.talkedPatch(client({ contactLog: [{ type: 'call', at: iso(80) }] }), NOW);
eq([Object.keys(said).join(), said.contactLog.length, S.quietOf(client(said), [], [], NOW).text], ['contactLog', 2, 'Talked today'], 'I talked to them is one entry, and they are not quiet any more');
eq(M.hiText(client(), 'the site'), "Hey Sam, it's Rob. How is everything going since our last project? Is there anything you need from me?", 'the text by first name');
ok(!/\bwe're\b|undefined|\u2014/.test(M.hiText({})), 'and with nothing known');

/* 7. No amount: no bill row, no next date. */
const none = client({ retainer: { ...paid, amount: 0 } });
eq([retainerBills(none, 3, NOW).length, nextDateFor(none, [], NOW), retainerBills(client({ retainer: paid }), 3, NOW).length], [0, null, 3], 'no amount makes no bill, an amount makes three');

console.log(`clients-standing-test (${process.env.STANDING_ZONE}): ${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
