import { apiFetch } from '../shared/api';
import { toMs } from '../shared/dates';

/* Sticky notes (stickies job): the client side's pure logic and its API calls. A sticky is Rob's alone: this file is read by
 * admin screens only (the Stickies page, the composer, the record, the Calendar and Home), never by src/clientapp, src/room
 * or anything a client opens. The route is api/_routes/stickies.js; useStickies.js keeps the one list every screen reads. */
const URL = '/api/admin/stickies';
export const STICKY_COLORS = ['yellow', 'pink', 'blue', 'green', 'gray'];
export const COLOR_LABEL = { yellow: 'Yellow', pink: 'Pink', blue: 'Blue', green: 'Green', gray: 'Gray' };
export const MAX_TEXT = 2000;
export const colorOf = (s) => (STICKY_COLORS.includes(s?.color) ? s.color : 'yellow');

/* ---- New York time: a meeting's start instant, the rule bookMeeting and the route read it by ---- */
const NY = 'America/New_York';
const partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function nyParts(ms) {
  const o = {};
  for (const p of partsFmt.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, h: o.hour === 24 ? 0 : o.hour, min: o.minute, s: o.second };
}
function nyMs(y, m, d, h = 0, min = 0) {
  const want = Date.UTC(y, m - 1, d, h, min, 0);
  let guess = want;
  for (let i = 0; i < 3; i++) {
    const p = nyParts(guess);
    const diff = want - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    if (!diff) break;
    guess += diff;
  }
  return guess;
}
/** A lead's meeting start in ms (its date and time in New York, 09:00 when there is no time); NaN without a date. */
export function meetingStartMs(meeting) {
  const date = String(meeting?.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const time = /^\d{2}:\d{2}$/.test(String(meeting?.time || '')) ? meeting.time : '09:00';
  const [y, m, d] = date.split('-').map(Number); const [h, min] = time.split(':').map(Number);
  return nyMs(y, m, d, h, min);
}
/** The meetingAt a note attached to this lead's meeting carries: the ISO instant, '' without a meeting. */
export const meetingAtOf = (lead) => { const ms = meetingStartMs(lead?.meeting); return Number.isFinite(ms) ? new Date(ms).toISOString() : ''; };

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, weekday: 'short', month: 'short', day: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, hour: 'numeric', minute: '2-digit' });
/** "Wed, Dec 23" in New York. */
export const meetingDay = (iso) => (toMs(iso) ? dayFmt.format(new Date(toMs(iso))) : '');
export const meetingTime = (iso) => (toMs(iso) ? timeFmt.format(new Date(toMs(iso))) : '');

/** Is the note still on its lead's meeting as it stands now (false once the meeting moved, was cancelled or passed)? */
export function onCurrentMeeting(s, lead, now = Date.now()) {
  if (!s?.meetingAt || !lead) return false;
  const start = meetingStartMs(lead.meeting);
  return Number.isFinite(start) && start === toMs(s.meetingAt) && start + 60 * 60 * 1000 > now;
}
/** The "attached to" line: "Legacy Therapy · Wed, Dec 23 call", or "Legacy Therapy · from the call on Dec 23" once that
 *  meeting moved, was cancelled or passed; the business alone without a meeting; '' for a loose note. */
export function attachedLine(s, lead, now = Date.now()) {
  if (!s?.leadId) return '';
  const name = String(lead?.business || lead?.name || 'A client').trim();
  if (!s.meetingAt) return name;
  if (onCurrentMeeting(s, lead, now)) return `${name} · ${meetingDay(s.meetingAt)} call`;
  return `${name} · from the call on ${shortFmt.format(new Date(toMs(s.meetingAt)))}`;
}

/** The first lines of a note for a card or a row. */
export const previewText = (s, max = 140) => { const t = String(s?.text || '').trim(); return t.length > max ? `${t.slice(0, max - 3).trimEnd()}...` : t; };
export const titleOf = (s) => String(s?.text || '').trim().split('\n')[0].slice(0, 80) || 'Empty note';

/* ---- The list: live notes only (the hook never holds a deleted one) ---- */
export const isDone = (s) => !!s?.doneAt;
const edited = (s) => toMs(s?.updatedAt) || toMs(s?.createdAt);
/** Pinned first, then the newest edit. */
export const sortStickies = (list) => [...(list || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || edited(b) - edited(a));
/** One lead's notes, the ones on a meeting first, each group newest first. */
export const stickiesOf = (list, leadId) => (list || []).filter(s => !isDone(s) && leadId && String(s.leadId) === String(leadId))
  .sort((a, b) => (b.meetingAt ? 1 : 0) - (a.meetingAt ? 1 : 0) || edited(b) - edited(a));
/** The notes on one meeting (a lead and its start instant). */
export const stickiesOnMeeting = (list, leadId, meetingAt) => (list || []).filter(s => !isDone(s) && meetingAt && String(s.leadId) === String(leadId) && toMs(s.meetingAt) === toMs(meetingAt));
/** The views of the Stickies page: Pinned, Attached, Loose (done notes are in the Filter sheet). */
export const VIEWS = [
  { id: 'pinned', label: 'Pinned', test: (s) => !isDone(s) && !!s.pinned },
  { id: 'attached', label: 'Attached', test: (s) => !isDone(s) && !!s.leadId },
  { id: 'loose', label: 'Loose', test: (s) => !isDone(s) && !s.leadId },
];
export const viewCounts = (list) => Object.fromEntries(VIEWS.map(v => [v.id, (list || []).filter(v.test).length]));
/** Every word of the query in the text or the attached client's name. */
export function matchSticky(s, q, lead) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${s?.text || ''} ${lead?.business || ''} ${lead?.name || ''}`.toLowerCase();
  return words.every(w => hay.includes(w));
}
/** "1 sticky", "3 stickies". */
export const stickyCount = (n) => `${n} ${n === 1 ? 'sticky' : 'stickies'}`;

/* ---- The API (only useStickies.js calls these) ---- */
export const fetchStickies = (view = 'all') => apiFetch(`${URL}?view=${encodeURIComponent(view)}`, { fresh: true });
export const createSticky = (note) => apiFetch(URL, { method: 'POST', body: note });
export const patchSticky = (id, set) => apiFetch(URL, { method: 'PATCH', body: { id, set } });
export const removeSticky = (id) => apiFetch(URL, { method: 'DELETE', body: { id } });
export const restoreSticky = (id) => apiFetch(`${URL}?a=restore`, { method: 'PATCH', body: { id } });
