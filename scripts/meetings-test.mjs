#!/usr/bin/env node
/* The next meeting rule (portal fixes, M1): api/_lib/meetings.js nextMeetingOf, crmMeeting and soonestMeeting, in
 * America/New_York and in UTC (the script runs itself again in the other zone; both must pass and agree).
 *   node scripts/meetings-test.mjs */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
process.env.CALENDLY_TOKEN = 'test-not-real';
const { crmMeeting, nextMeetingOf, soonestMeeting, MEETING_SHOW_AFTER_MS } = await import('../api/_lib/meetings.js');
const { rateKey } = await import('../api/_lib/limit.js');

let pass = 0; let fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log(`FAIL ${m}`); } if (c && process.env.MEET_VERBOSE) console.log(`ok   ${m}`); };
const zone = process.env.TZ || 'process default';

/* A fake db: one lead record and the settings cache Calendly's answer sits in (nextMeetingFor reads the cache first). */
const fakeDb = ({ lead = null, calendly = undefined } = {}) => ({
  collection: (name) => ({
    findOne: async (q) => {
      if (name === 'call_leads') return lead && String(q._id) === String(lead._id) ? lead : null;
      if (name === 'settings' && calendly !== undefined && q._id === rateKey('pcal', String(lead?._id))) return { _id: q._id, at: Date.now(), data: calendly };
      return null;
    },
    updateOne: async () => ({}),
  }),
});

const NOW = Date.parse('2026-12-18T17:00:00.000Z'); // noon in New York
const GCAL = { date: '2026-12-23', time: '19:30', type: 'call', location: '', gcal: { eventId: 'evt1', htmlLink: 'https://calendar.google.com/x', meetUrl: 'https://meet.google.com/abc-defg-hij', invitedAt: '' } };

/* 1. a gcal-booked call: the date and time are New York wall clock whatever the process zone */
let m = crmMeeting({ meeting: GCAL }, NOW);
ok(m && m.at === '2026-12-24T00:30:00.000Z' && m.end === '2026-12-24T01:00:00.000Z', `a call booked for Dec 23 19:30 is 00:30Z on the 24th in ${zone} (${m?.at})`);
ok(m && m.join === 'https://meet.google.com/abc-defg-hij' && m.phoneCall === false && m.title === 'Call with Rob' && m.source === 'crm', 'the Meet link is the join link, not a phone call');
ok(crmMeeting({ meeting: { ...GCAL, date: '2026-07-01', time: '10:00' } }, Date.parse('2026-06-30T12:00:00Z'))?.at === '2026-07-01T14:00:00.000Z', `a summer call is read in daylight time (10:00 New York is 14:00Z) in ${zone}`);
ok(crmMeeting({ meeting: { ...GCAL, gcal: { ...GCAL.gcal, invitedAt: '' } } }, NOW) !== null, 'the card shows once booked, whether or not the invite went out');

/* 2. the join link: the Meet link first, then a location that is an https link */
m = crmMeeting({ meeting: { ...GCAL, gcal: null, location: 'https://zoom.us/j/123' } }, NOW);
ok(m && m.join === 'https://zoom.us/j/123' && !m.phoneCall, 'with no Meet link an https location is the join link');
m = crmMeeting({ meeting: { ...GCAL, gcal: { ...GCAL.gcal, meetUrl: 'https://meet.google.com/first' }, location: 'https://zoom.us/j/123' } }, NOW);
ok(m && m.join === 'https://meet.google.com/first', 'the Meet link wins over a location link');
m = crmMeeting({ meeting: { ...GCAL, gcal: null, location: 'javascript:alert(1)' } }, NOW);
ok(m && m.join === '' && m.phoneCall === true, 'a javascript: location is no link (safeUrl), so the call is a phone call');
m = crmMeeting({ meeting: { ...GCAL, gcal: null, location: 'http://plain.example/x' } }, NOW);
ok(m && m.join === '', 'an http (not https) location is not a join link');

/* 3. a phone call: no link and type call */
m = crmMeeting({ meeting: { date: '2026-12-23', time: '19:30', type: 'call', location: '(302) 555 0100' } }, NOW);
ok(m && m.phoneCall === true && m.join === '' && m.title === 'Phone call', 'no link and type call: Phone call, no Join');
m = crmMeeting({ meeting: { date: '2026-12-23', time: '19:30', type: 'in-person', location: 'The shop' } }, NOW);
ok(m && m.phoneCall === false && m.join === '', 'no link and another type: not a phone call, and still no Join');

/* 4. past plus one hour */
const start = Date.parse('2026-12-24T00:30:00.000Z');
ok(crmMeeting({ meeting: GCAL }, start + MEETING_SHOW_AFTER_MS - 60e3) !== null, 'fifty nine minutes after the start it still shows');
ok(crmMeeting({ meeting: GCAL }, start + MEETING_SHOW_AFTER_MS + 60e3) === null, 'an hour and a minute after the start it hides');
ok(crmMeeting({ meeting: { ...GCAL, date: '' } }, NOW) === null && crmMeeting({ meeting: null }, NOW) === null && crmMeeting({}, NOW) === null, 'no meeting, or a cancelled one (no date), is none');
ok(crmMeeting({ meeting: { ...GCAL, noShowAt: '2026-12-23T20:00:00Z' } }, NOW) === null, 'a meeting marked no show is none');

/* 5. Calendly by email, as before, when the record has no meeting of its own */
const LEAD = { _id: '507f1f77bcf86cd799439071' };
const CAL = { at: '2026-12-21T15:00:00.000Z', end: '2026-12-21T15:30:00.000Z', title: 'Intro call', join: 'https://calendly.example/join' };
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com' }, calendly: CAL }), LEAD, { now: NOW });
ok(m && m.source === 'calendly' && m.at === CAL.at && m.phoneCall === false, 'no CRM meeting: the Calendly call under her email');
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, meeting: GCAL }, calendly: CAL }), LEAD, { now: NOW });
ok(m && m.source === 'crm', 'no email on the record: only the CRM meeting, Calendly never asked (the trucking record has no email)');
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com', meeting: GCAL }, calendly: CAL }), LEAD, { now: NOW });
ok(m && m.source === 'calendly' && m.at === CAL.at, 'both exist: the sooner wins (Calendly on the 21st before the CRM call on the 23rd)');
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com', meeting: GCAL }, calendly: { ...CAL, at: '2026-12-28T15:00:00.000Z' } }), LEAD, { now: NOW });
ok(m && m.source === 'crm', 'both exist: the sooner wins (the CRM call on the 23rd before Calendly on the 28th)');
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com' }, calendly: { ...CAL, at: '2026-12-18T15:00:00.000Z' } }), LEAD, { now: NOW });
ok(m === null, 'a cached Calendly call more than an hour past is none');
m = await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com' }, calendly: null }), LEAD, { now: NOW });
ok(m === null, 'nothing booked anywhere is none');
ok(!('email' in (await nextMeetingOf(fakeDb({ lead: { ...LEAD, email: 'her@example.com', meeting: GCAL } }), LEAD, { now: NOW }) || {})), 'the answer never carries the email or the raw meeting');

/* 6. the Main portal: the soonest across the shown businesses, tagged */
const pick = soonestMeeting([
  { meeting: { at: '2026-12-28T15:00:00.000Z', title: 'Call with Rob' }, biz: 'home', short: 'Legacy Therapy', initials: 'LT', color: '#08351b' },
  null,
  { meeting: { at: '2026-12-24T00:30:00.000Z', title: 'Phone call', phoneCall: true }, biz: 'truck', short: 'Thomas Trucking', initials: 'TT', color: '#047857' },
]);
ok(pick && pick.biz === 'truck' && pick.short === 'Thomas Trucking' && pick.initials === 'TT' && pick.phoneCall === true, 'Main picks the soonest across businesses and tags it with that business');
ok(soonestMeeting([null, null]) === null, 'no meeting in any business is none');

console.log(`${fail ? 'FAIL' : 'ok  '} meetings-test in ${zone}: ${pass} passed, ${fail} failed`);
if (!process.env.MEET_CHILD) {
  const other = process.env.TZ === 'America/New_York' ? 'UTC' : 'America/New_York';
  const r = spawnSync(process.execPath, [self], { env: { ...process.env, TZ: other, MEET_CHILD: '1' }, encoding: 'utf8' });
  process.stdout.write(r.stdout); process.stderr.write(r.stderr);
  const childPass = Number((/: (\d+) passed/.exec(r.stdout) || [])[1]);
  if (r.status !== 0 || childPass !== pass) { console.log(`FAIL the two zones disagree (${pass} here, ${childPass} in ${other})`); process.exit(1); }
  console.log(`\nAll ${pass} checks pass in both zones.`);
}
process.exit(fail ? 1 : 0);
