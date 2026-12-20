/* bookMeeting (the Google Calendar job): the one place a meeting is written, and the one caller of Google's event writes.
 * The lead PATCH (the record's Reschedule, the Log outcome sheet, Today, the Calendar's New meeting) and Billy's booking both
 * end here, so a meeting and its Google event cannot drift apart by path.
 *
 *   1. The CRM write first, through the route's own writer (the lead PATCH's update, the caller's writeLead), with the meeting
 *      carrying its stored event (meeting.gcal) forward: a request can never set or clear meeting.gcal itself.
 *   2. Then Google, when Rob's calendar is connected: a new meeting is a new event (no attendee, sendUpdates none, a Meet link),
 *      a moved one moves its event, a cancelled one deletes it. Each sends nothing unless the lead was invited and Rob confirmed
 *      the notice in the same sheet (notify). A failed call never undoes step 1: the meeting keeps gcalPending ('create',
 *      'move' or 'cancel') for the card's Retry, and a task in Rob's words lands on the record.
 *   What the lead could read (the title, the description) is built from the business and the contact's first name alone:
 *   never a note, a score, a price, a source or any other field the CRM keeps for Rob. */
import { readGcal, gcalConnected, insertEvent, moveEvent, deleteEvent, patchDescription, inviteToEvent } from './gcal.js';
import { zoneMeetingMs } from './zone.js';
import { addTask } from './taskRules.js';
import { safeUrl } from './url.js';
import { nextMeetingFor } from './calendly.js';

export const MEETING_MS = 30 * 60e3;
export const GCAL_TASK_LIST = 'Meetings';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const firstName = (lead) => str(lead?.askFor, 80).split(/[\s,]+/)[0] || '';
const business = (lead) => str(lead?.business, 120) || 'Your business';

/** meeting.gcal as the server keeps it: the event id, the link to open it, the Meet link, when the lead was invited. */
export function sanitizeGcal(g) {
  if (!g || typeof g !== 'object') return null;
  const eventId = str(g.eventId, 200).replace(/[^A-Za-z0-9_-]/g, '');
  if (!eventId) return null;
  return { eventId, htmlLink: safeUrl(g.htmlLink, 600) || '', meetUrl: safeUrl(g.meetUrl, 600) || '', invitedAt: str(g.invitedAt, 40) };
}
/** The event's title and description: what Rob would say to the lead, nothing the CRM keeps for him alone. */
export function eventText(lead, meetUrl = '') {
  const name = business(lead);
  const first = firstName(lead);
  const lines = [name, '', `${first ? `Hi ${first}, ` : ''}I'm looking forward to our call. I'll walk you through a couple of ideas for ${name}.`];
  if (meetUrl) lines.push('', `Join with Google Meet: ${meetUrl}`);
  return { summary: `${name} intro call`, description: lines.join('\n') };
}
const instantOf = (m) => (m && DATE.test(String(m.date || '')) ? zoneMeetingMs(m.date, TIME.test(String(m.time || '')) ? m.time : '09:00') : NaN);
/** A meeting's start instant in ms (its date and time in New York), NaN when it has no date: the one rule, read by the stickies route too. */
export const meetingStartMs = instantOf;
const sameTime = (a, b) => String(a?.date || '') === String(b?.date || '') && String(a?.time || '') === String(b?.time || '');
const TASK_TEXT = {
  create: (b) => `Add ${b}'s meeting to my Google Calendar`,
  move: (b) => `Move ${b}'s meeting on my Google Calendar`,
  cancel: (b) => `Take ${b}'s meeting off my Google Calendar`,
};
const taskId = (lead) => `gc${String(lead._id).slice(-20)}`;

/**
 * @param db
 * @param lead      the record as it is now (the meeting's previous value is read from it)
 * @param next      the meeting asked for ({ date, time, type, location, noShowAt }); a meeting with no date is a cancel
 * @param opts.write  async (set) => void: the route's own write of the lead (set holds meeting and anything else that rides along)
 * @param opts.set    other fields written in the same write
 * @param opts.notify true only when Rob confirmed Google's notice to an invited lead (a move or a cancel)
 * @returns { meeting, gcal: 'created' | 'moved' | 'cancelled' | 'unchanged' | 'skipped' | 'failed' }
 */
/* A booking never moves a settled record (portal fixes, M2): a client or won record, or a business linked under an account
   (portal.homeId), keeps its stage and its call status whatever the booking write carried. Mirrored by bookingKeepsStage in
   src/lib/callOutcome.js so the screen's own write agrees. */
export const SETTLED_STAGES = ['client', 'won'];
export const settledRecord = (lead) => SETTLED_STAGES.includes(String(lead?.stage || '')) || !!(lead?.portal && typeof lead.portal === 'object' && lead.portal.homeId);
export function keepStage(lead, set) {
  if (!settledRecord(lead) || !set || typeof set !== 'object') return set || {};
  const { stage, callStatus, ...rest } = set;
  return rest;
}

export async function bookMeeting(db, lead, next, { write, set = {}, notify = false, now = Date.now() } = {}) {
  const prev = lead?.meeting && typeof lead.meeting === 'object' ? lead.meeting : null;
  const stored = sanitizeGcal(prev?.gcal);
  const cancel = !next || !DATE.test(String(next.date || ''));
  /* The meeting as asked, with only what it really holds: the event and what is still owed to Google ride along when there are any. */
  const meeting = {
    date: cancel ? '' : str(next.date, 10), time: cancel ? '' : (TIME.test(String(next.time || '')) ? next.time : '09:00'),
    type: str(next?.type ?? prev?.type ?? 'call', 20) || 'call', location: str(next?.location ?? prev?.location ?? '', 300),
  };
  if (next && 'noShowAt' in next) meeting.noShowAt = str(next.noShowAt, 40);
  if (stored) meeting.gcal = stored;
  if (prev?.gcalPending) meeting.gcalPending = str(prev.gcalPending, 10);
  /* 1. The CRM: written first, and it stands whatever Google says. */
  await write({ ...keepStage(lead, set), meeting });
  const save = async (patch) => { Object.assign(meeting, patch); await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { meeting, updatedAt: new Date() } }); };
  /* 2. Google, when connected. Nothing to do when the time did not change and the event is already there. */
  const doc = await readGcal(db);
  if (!gcalConnected(doc)) return { meeting, gcal: 'skipped' };
  const invited = !!stored?.invitedAt;
  let want = '';
  if (cancel) want = stored ? 'cancel' : '';
  else if (!stored) want = 'create';
  else if (!sameTime(prev, meeting) || meeting.gcalPending === 'move') want = 'move';
  if (!want) { if (meeting.gcalPending) await save({ gcalPending: '' }); return { meeting, gcal: 'unchanged' }; }
  return syncGoogle(db, lead, meeting, want, { save, notify: invited && notify === true, now });
}

async function syncGoogle(db, lead, meeting, want, { save, notify, now }) {
  const startMs = instantOf(meeting);
  if (want === 'create') {
    const { summary, description } = eventText(lead);
    const r = await insertEvent(db, { summary, description, startMs, endMs: startMs + MEETING_MS, requestId: `${String(lead._id).slice(-12)}-${now}` });
    if (r.ok && r.event.eventId) {
      const gcal = { ...r.event, invitedAt: '' };
      if (gcal.meetUrl) await patchDescription(db, gcal.eventId, eventText(lead, gcal.meetUrl).description); // the Meet link only exists once Google made it
      await save({ gcal: sanitizeGcal(gcal), gcalPending: '' });
      return { meeting, gcal: 'created' };
    }
  } else if (want === 'move') {
    const r = await moveEvent(db, meeting.gcal.eventId, { startMs, endMs: startMs + MEETING_MS, notify });
    if (r.ok) { await save({ gcalPending: '' }); return { meeting, gcal: 'moved' }; }
  } else if (want === 'cancel') {
    const r = await deleteEvent(db, meeting.gcal.eventId, { notify });
    if (r.ok) { await save({ gcal: null, gcalPending: '' }); return { meeting, gcal: 'cancelled' }; }
  }
  await failed(db, lead, meeting, want, save, now);
  return { meeting, gcal: 'failed' };
}

/** A failed Google call: the meeting keeps what is still owed to Google, and a task says it in Rob's words. */
async function failed(db, lead, meeting, want, save, now) {
  await save({ gcalPending: want });
  try {
    const fresh = await db.collection('call_leads').findOne({ _id: lead._id }, { projection: { checklists: 1, business: 1 } });
    const lists = Array.isArray(fresh?.checklists) ? fresh.checklists : [];
    const id = taskId(lead);
    if (lists.some(l => (l?.items || []).some(it => it?.id === id && !it.done))) return;
    const next = addTask(lists, lists.find(l => l?.name === GCAL_TASK_LIST)?.id || '', { id, text: TASK_TEXT[want](business(fresh || lead)), due: new Date(now + 60 * 60e3).toISOString(), source: 'manual', listName: GCAL_TASK_LIST });
    await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { checklists: next, updatedAt: new Date() } });
  } catch { /* the pending mark on the meeting still shows Retry */ }
}

/** Retry (the card's one line Retry): Google is asked again for whatever is still owed. */
export async function retryMeeting(db, lead, { now = Date.now() } = {}) {
  const m = lead?.meeting && typeof lead.meeting === 'object' ? { ...lead.meeting, gcal: sanitizeGcal(lead.meeting.gcal) } : null;
  if (!m) return { ok: false, error: 'No meeting on this record.' };
  if (!gcalConnected(await readGcal(db))) return { ok: false, error: 'Google Calendar is not connected.' };
  const want = m.gcalPending || (!m.gcal && DATE.test(String(m.date || '')) ? 'create' : '');
  if (!want) return { ok: true, gcal: 'unchanged', meeting: m };
  const save = async (patch) => { Object.assign(m, patch); await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { meeting: m, updatedAt: new Date() } }); };
  const r = await syncGoogle(db, lead, m, want === 'move' && !m.gcal ? 'create' : want, { save, notify: false, now });
  if (r.gcal !== 'failed') await clearTask(db, lead, now);
  return { ok: r.gcal !== 'failed', gcal: r.gcal, meeting: r.meeting };
}
async function clearTask(db, lead, now) {
  try {
    const fresh = await db.collection('call_leads').findOne({ _id: lead._id }, { projection: { checklists: 1 } });
    const id = taskId(lead);
    const lists = (Array.isArray(fresh?.checklists) ? fresh.checklists : []).map(l => ({ ...l, items: (l?.items || []).map(it => (it?.id === id && !it.done ? { ...it, done: true, doneAt: new Date(now).toISOString() } : it)) }));
    await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { checklists: lists } });
  } catch { /* the task stays for Rob to tick */ }
}

/** The invite: Rob's tap, behind its own sheet. The lead's email becomes the one attendee and Google sends the invite. */
export async function inviteLead(db, lead, { now = Date.now() } = {}) {
  const email = str(lead?.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 400, body: { error: 'No email on file.' } };
  const gcal = sanitizeGcal(lead?.meeting?.gcal);
  if (!gcal) return { status: 409, body: { error: 'This meeting is not on your Google Calendar yet.' } };
  if (!gcalConnected(await readGcal(db))) return { status: 409, body: { error: 'Google Calendar is not connected.' } };
  const r = await inviteToEvent(db, gcal.eventId, email);
  if (!r.ok) return { status: 502, body: { error: 'Google did not send the invite. Nothing changed.', problem: r.problem } };
  const meeting = { ...lead.meeting, gcal: { ...gcal, invitedAt: new Date(now).toISOString() } };
  await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { meeting, updatedAt: new Date() } });
  return { status: 200, body: { ok: true, invitedAt: meeting.gcal.invitedAt, to: email } };
}

/* ── The next meeting (portal fixes, M1): one rule for the meetings card, the Next call block and Needs you ─────────────── */
export const MEETING_SHOW_AFTER_MS = 60 * 60e3; // a meeting stays on the card an hour past its start, then hides
const httpsLink = (v) => { const u = safeUrl(v, 600) || ''; return /^https:\/\//i.test(u) ? u : ''; };
/** The CRM's own meeting (what bookMeeting writes) as the card reads it, or null when there is none or it is over.
 *  Date and time are New York wall clock (zone.js), never the process zone. The join link is the Meet link, else a location
 *  that is an https link; a call with neither is a phone call, with no Join. It shows once booked, invited or not. */
export function crmMeeting(lead, now = Date.now()) {
  const m = lead?.meeting && typeof lead.meeting === 'object' ? lead.meeting : null;
  const startMs = instantOf(m);
  if (!Number.isFinite(startMs) || startMs < now - MEETING_SHOW_AFTER_MS || m.noShowAt) return null;
  const join = httpsLink(m.gcal?.meetUrl) || httpsLink(m.location);
  const phoneCall = !join && String(m.type || 'call') === 'call';
  return { at: new Date(startMs).toISOString(), end: new Date(startMs + MEETING_MS).toISOString(), title: phoneCall ? 'Phone call' : 'Call with Rob', join, phoneCall, source: 'crm' };
}
/** The next meeting for one record: the CRM's own meeting when it is upcoming, else Calendly by email as before (cached);
 *  when both exist, the sooner wins. The record's meeting and email are read here, so neither rides on any read's projection. */
export async function nextMeetingOf(db, lead, { now = Date.now() } = {}) {
  if (!lead?._id) return null;
  let rec = null;
  try { rec = await db.collection('call_leads').findOne({ _id: lead._id }, { projection: { meeting: 1, email: 1 } }); } catch { rec = null; }
  const crm = crmMeeting(rec || lead, now);
  const email = String(rec?.email || '').trim();
  let cal = email ? await nextMeetingFor(db, lead._id, email) : null;
  if (cal && !(Date.parse(cal.at) >= now - MEETING_SHOW_AFTER_MS)) cal = null;
  if (cal) cal = { ...cal, phoneCall: false, source: 'calendly' };
  if (crm && cal) return Date.parse(cal.at) < Date.parse(crm.at) ? cal : crm;
  return crm || cal || null;
}
/** The soonest across an account's shown businesses, tagged with that business's badge and short name (the Main portal). */
export function soonestMeeting(list) {
  let best = null;
  for (const x of list) if (x?.meeting && (!best || Date.parse(x.meeting.at) < Date.parse(best.meeting.at))) best = x;
  return best ? { ...best.meeting, biz: best.biz, short: best.short, initials: best.initials, color: best.color } : null;
}
