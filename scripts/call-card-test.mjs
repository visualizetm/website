#!/usr/bin/env node
/* The call card follows the clock (portal UX fixes): callCardState in src/lib/portalApp.js, run in two process zones,
 * America/New_York and UTC, which must agree on every phase and every button; only the time's zone label may differ.
 *   node scripts/call-card-test.mjs */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
if (!process.env.CALL_CARD_ZONE) {
  let bad = 0; let total = 0;
  for (const tz of ['America/New_York', 'UTC']) {
    console.log(`\n# process zone ${tz}`);
    const r = spawnSync(process.execPath, [SELF], { env: { ...process.env, TZ: tz, CALL_CARD_ZONE: tz }, encoding: 'utf8' });
    process.stdout.write(r.stdout); process.stderr.write(r.stderr);
    const m = /(\d+) passed, (\d+) failed/.exec(r.stdout); total += m ? Number(m[1]) + Number(m[2]) : 0;
    if (r.status !== 0) bad++;
  }
  console.log(`\nboth zones: ${bad ? 'FAIL' : 'ok'} (${total} checks)`);
  process.exit(bad ? 1 : 0);
}

const ROOT = path.resolve(path.dirname(SELF), '..');
const L = await import(pathToFileURL(path.join(ROOT, 'src/lib/portalApp.js')).href);
let fails = 0, passes = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else { passes++; console.log('ok  ', m); } };
const eq = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), `${m} (${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(want) ? '' : `, wanted ${JSON.stringify(want)}`})`);
const ZONE = process.env.CALL_CARD_ZONE;

/* Sharon's call: Wed, Dec 23 2026 at 7:30 PM New York (00:30 UTC on the 24th), a Meet link, thirty minutes. */
const AT = '2026-12-24T00:30:00.000Z';
const END = '2026-12-24T01:00:00.000Z';
const meet = { at: AT, end: END, join: 'https://meet.google.com/abc-defg-hij', phoneCall: false };
const t = (min) => Date.parse(AT) + min * 60e3;

console.log('1. No call: Book a call, nothing else.');
const none = L.callCardState(null, t(0));
eq([none.phase, none.primary, none.book, none.another], ['none', null, true, false], 'no call: Book a call shows, no Message me line');
eq(L.callCardState({ at: 'not a date' }, t(0)).phase, 'none', 'a call with no real time is no call');

console.log('2. More than ten minutes out: Add to calendar is the primary, Join is drawn but off.');
for (const m of [-7 * 24 * 60, -60, -11]) {
  const s = L.callCardState(meet, t(m), { zone: 'America/New_York' });
  eq([s.phase, s.primary, s.join, s.joinOpen, s.joinNote, s.book, s.another], ['early', 'calendar', true, false, 'Opens 10 min before', false, true], `${-m} minutes before`);
}

console.log('3. From ten minutes before to an hour after: Join is the primary.');
for (const m of [-10, -1, 0, 30, 60]) {
  const s = L.callCardState(meet, t(m), { zone: 'America/New_York' });
  eq([s.phase, s.primary, s.joinOpen, s.joinNote], ['live', 'join', true, ''], `${m} minutes from the start`);
}
eq(L.callCardState(meet, t(61)).phase, 'over', 'an hour and a minute past: over, no primary');
eq(L.callCardState(meet, t(61)).primary, null, 'and nothing is the primary');

console.log('4. The copy.');
eq(L.callCardState(meet, t(-60)).line, 'Google Meet · 30 min', 'a Meet link with its end: Google Meet · 30 min');
eq(L.callCardState({ ...meet, end: undefined }, t(-60)).line, 'Google Meet', 'no end known: no duration');
eq(L.callCardState({ ...meet, join: 'https://us02web.zoom.us/j/1' }, t(-60)).line, 'Zoom · 30 min', 'a Zoom link');
eq(L.callCardState({ ...meet, join: 'https://example.com/room' }, t(-60)).line, 'Video call · 30 min', 'any other link is a video call');
const phone = L.callCardState({ at: AT, end: END, join: '', phoneCall: true }, t(-60), { zone: 'America/New_York' });
eq([phone.line, phone.join, phone.joinNote, phone.primary], ["Phone call · I'll call you", false, '', 'calendar'], 'a phone call: no link, no Join, Add to calendar the primary');
eq(L.callCardState({ at: AT, end: END, join: '', phoneCall: true }, t(5)).primary, null, 'a phone call under way has no primary (nothing to join)');
eq(L.callCardState(meet, t(-60), { zone: 'America/New_York' }).when, 'Wed, Dec 23 at 7:30 PM', 'on New York time: no zone label');
eq(L.callCardState(meet, t(-60), { zone: 'America/Los_Angeles' }).when, 'Wed, Dec 23 at 4:30 PM PST', 'on another zone: its time and its abbreviation');
eq(L.callCardState(meet, t(-60), { zone: 'UTC' }).when, 'Thu, Dec 24 at 12:30 AM UTC', 'in UTC: the next day, labelled');
const dev = L.callCardState(meet, t(-60)).when;
if (ZONE === 'America/New_York') eq(dev, 'Wed, Dec 23 at 7:30 PM', 'the device zone is New York: no label');
else eq(dev, 'Thu, Dec 24 at 12:30 AM UTC', 'the device zone is UTC: labelled');

console.log('5. Soon and within a day.');
eq([L.callCardState(meet, t(-6 * 24 * 60)).soon, L.callCardState(meet, t(-8 * 24 * 60)).soon], [true, false], 'within seven days is soon, eight is not');
eq([L.callCardState(meet, t(-23 * 60)).withinDay, L.callCardState(meet, t(-25 * 60)).withinDay], [true, false], 'within a day, and not');
eq(L.callCardState(meet, t(90)).soon, false, 'a call that is over is never soon');

console.log('6. Needs you speaks in actions (api/_lib/portalAccount.js needsOf, and the form estimate through formFields).');
const A = await import(pathToFileURL(path.join(ROOT, 'api/_lib/portalAccount.js')).href);
const F = await import(pathToFileURL(path.join(ROOT, 'src/shared/formFields.js')).href);
const lead = { _id: 'L1', business: 'Thomas Trucking', portal: { approvals: [{ id: 'a', label: 'the homepage', status: 'pending' }] } };
const needs = A.needsOf(lead, { forms: [{ _id: 'f1', title: 'Brand intake', status: 'sent', estimateMin: 5 }, { _id: 'f2', title: 'Logo files', status: 'sent' }, { _id: 'f3', title: 'Odd', status: 'sent', estimateMin: 500 }], now: t(-60) });
eq(needs.map(n => `${n.title} | ${n.verb}`), ['Approve: the homepage | Review', 'Fill in: Brand intake | Start · 5 min', 'Fill in: Logo files | Start', 'Fill in: Odd | Start'], 'approve, fill in with its minutes, a bad estimate ignored');
/* Portal next (docs/portal-approved/SPEC.md section 3): a call is never on the list, however near. It has its own card. */
eq(A.needsOf({ ...lead, meeting: { date: '2026-12-23', time: '19:30', type: 'call' } }, { now: t(-60) }).map(n => n.kind), ['approval'], 'a call within the hour is not on Needs you');
/* Preview exact job: Main's Needs you says how far she is on each ask and form, from her draft (answeredCount, no heading). */
const asked = A.needsOf({ _id: 'L1', portal: {} }, { now: t(-60), forms: [{ _id: 'q1', title: 'One question', status: 'sent', kind: 'ask', fields: [{ id: 'a', type: 'long' }] }, { _id: 'f9', title: 'Intake', status: 'sent', fields: [{ id: 'h', type: 'heading' }, { id: 'x', type: 'short' }, { id: 'y', type: 'short' }] }], drafts: [{ formId: 'f9', answers: [{ x: 'Yes', y: '' }] }] });
eq(asked.map(n => [n.ref, n.ask, n.answered, n.total]), [['q1', true, 0, 1], ['f9', false, 1, 2]], 'an ask is marked, and each form says n of m answered from her draft');
eq(asked.map(n => [n.kind, n.label]), [['ask', 'One question'], ['form', 'Intake']], 'an ask is its own kind, named by its question when it has one and by its title when it does not');
eq([A.payNeedTitle('Deposit for the supervision site', '$150'), A.payNeedTitle('Final invoice', '$900')], ['Pay the $150 deposit', 'Pay: Final invoice'], 'a deposit by its amount, any other invoice by its label');
eq([F.sanitizeForm({ estimateMin: 5 }).estimateMin, F.sanitizeForm({ estimateMin: 0 }).estimateMin, F.sanitizeForm({ estimateMin: 121 }).estimateMin, F.sanitizeForm({ estimateMin: '7' }).estimateMin, F.sanitizeForm({ estimateMin: 2.5 }).estimateMin, F.sanitizeForm({}, { estimateMin: 10 }).estimateMin], [5, 0, 0, 7, 0, 10], 'estimateMin: whole minutes 1 to 120, else none; kept from the stored form');

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
