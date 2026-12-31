import { apiFetch } from '../shared/api';
import { toMs } from '../shared/dates';

/* Sticky notes (stickies job): the client side's pure logic and its API calls. A sticky is Rob's alone: this file is read by
 * admin screens only (the Stickies page, the notes on the screen, the record, the Calendar and Home), never by src/clientapp, src/room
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

/* ---- On the screen (desktop job, part 6): where a pinned note floats ----
 * Pinned is one thing: the note is on the screen of every admin page until Rob takes it off. `place` { x, y, folded } is where, x and
 * y from 0 to 1 of the free space (the room under the top bar, less the note's own size), so a place fits any window. Everything here
 * is pure: rooms, rects and points are plain numbers in px, and stickies-test holds each rule. */
export const MAX_PINNED = 5;
/** A floating note's sizes in px: open, folded to its bar, and taller while it shows the Attach picker. */
export const NOTE_W = 300; export const NOTE_H = 300; export const NOTE_BAR = 44; export const NOTE_PICK_H = 460;
export const NOTE_GAP = 12;
/** A phone's edge tab: the target is 44 by 48, the coloured part of it is narrower. */
export const TAB_W = 44; export const TAB_H = 48; export const TAB_GAP = 4;

const unit = (n) => typeof n === 'number' && n >= 0 && n <= 1;
const four = (n) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4;
/** The route's own rule for a place: both numbers from 0 to 1, else the corner. */
export function cleanPlace(v) {
  const at = v && unit(v.x) && unit(v.y) ? { x: v.x, y: v.y } : { x: 1, y: 1 };
  return { ...at, folded: v?.folded === true };
}
/** The notes on the screen: pinned, not done, the oldest first (an edit never reorders them), five at most. */
export const pinnedOf = (list) => (list || []).filter(s => s?.pinned && !isDone(s) && !s.deletedAt)
  .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt) || String(a._id).localeCompare(String(b._id))).slice(0, MAX_PINNED);
/** May this note go on the screen as well (one already there may)? */
export const roomForPin = (list, id = null) => { const on = pinnedOf(list); return on.some(s => String(s._id) === String(id)) || on.length < MAX_PINNED; };

/** The room notes float in: the window under the top bar, less a margin on every side. */
export const roomOf = ({ width, height, top = 0, bottom = height, margin = NOTE_GAP }) => ({ x: margin, y: top + margin, w: Math.max(0, width - margin * 2), h: Math.max(0, bottom - top - margin * 2) });
/** A note's size, never more than the room. */
export const noteSize = (room, { folded = false, picking = false } = {}) => ({ w: Math.min(NOTE_W, room.w), h: folded ? NOTE_BAR : Math.min(picking ? NOTE_PICK_H : NOTE_H, room.h) });
/** A top left corner moved the least it takes for the whole note to be in the room. */
export const clampPx = (at, size, room) => ({
  x: Math.min(Math.max(at.x, room.x), room.x + Math.max(0, room.w - size.w)),
  y: Math.min(Math.max(at.y, room.y), room.y + Math.max(0, room.h - size.h)),
});
/** A place as the note's top left corner in this room. */
export function placeToPx(place, size, room) {
  const p = cleanPlace(place);
  return clampPx({ x: Math.round(room.x + p.x * Math.max(0, room.w - size.w)), y: Math.round(room.y + p.y * Math.max(0, room.h - size.h)) }, size, room);
}
/** The place that puts a note's top left corner at `at`: with no free space it is the corner's own 1. */
export function pxToPlace(at, size, room, folded = false) {
  const p = clampPx(at, size, room);
  const fw = room.w - size.w; const fh = room.h - size.h;
  return { x: fw > 0 ? four((p.x - room.x) / fw) : 1, y: fh > 0 ? four((p.y - room.y) / fh) : 1, folded: !!folded };
}
const meets = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Where a new note opens: the bottom right corner, else beside the notes already there, moving left along the bottom and then up,
 *  over the page first and over the sidebar (anything left of `minX`) only when the page has no room; stepped off the corner when
 *  nothing is free, so it is never exactly on top of another. */
export function besidePx(others, size, room, minX = 0) {
  const right = room.x + Math.max(0, room.w - size.w); const low = room.y + Math.max(0, room.h - size.h);
  const free = (x, y) => !others.some(o => meets({ x, y, w: size.w, h: size.h }, o, NOTE_GAP));
  /* Every spot worth trying is the corner's own line or one that touches another note. */
  const xs = [...new Set([right, ...others.map(o => o.x - NOTE_GAP - size.w)])].filter(x => x >= room.x && x <= right).sort((a, b) => b - a);
  const ys = [...new Set([low, ...others.map(o => o.y - NOTE_GAP - size.h)])].filter(y => y >= room.y && y <= low).sort((a, b) => b - a);
  for (const from of [Math.max(room.x, minX), room.x]) for (const y of ys) for (const x of xs) if (x >= from && free(x, y)) return { x, y };
  const n = others.length;
  return clampPx({ x: right - n * 28, y: low - n * 28 }, size, room);
}

/** Which edge of a phone a note's tab is on. */
export const sideOf = (place) => (cleanPlace(place).x < 0.5 ? 'left' : 'right');
/** Every tab's side and top in px: where its place says, moved the least it takes for no two to overlap and all to be in the room.
 *  `notes` are { id, place }; a room too short for them all shares it out evenly. */
export function tabSlots(notes, room) {
  const out = {};
  for (const side of ['left', 'right']) {
    const col = notes.map((n, i) => ({ id: n.id, i, y: cleanPlace(n.place).y })).filter((n) => sideOf(notes[n.i].place) === side).sort((a, b) => a.y - b.y || a.i - b.i);
    const step = col.length > 1 ? Math.min(TAB_H + TAB_GAP, Math.max(0, room.h - TAB_H) / (col.length - 1)) : 0;
    const last = room.y + Math.max(0, room.h - TAB_H);
    const tops = col.map(n => Math.round(room.y + n.y * Math.max(0, room.h - TAB_H)));
    for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i], tops[i - 1] + step);
    for (let i = tops.length - 1; i >= 0; i--) tops[i] = Math.min(tops[i], last - (tops.length - 1 - i) * step);
    col.forEach((n, i) => { out[n.id] = { side, top: tops[i] }; });
  }
  return out;
}
/** The place a tab dropped at `top` on `side` has. On the same side x stays, so a phone never moves a note across a computer's screen. */
export const tabPlace = (place, side, top, room) => {
  const was = cleanPlace(place); const free = room.h - TAB_H;
  return { x: sideOf(was) === side ? was.x : side === 'left' ? 0 : 1, y: free > 0 ? four((top - room.y) / free) : 1, folded: was.folded };
};

/* ---- The API (only useStickies.js calls these) ---- */
export const fetchStickies = (view = 'all') => apiFetch(`${URL}?view=${encodeURIComponent(view)}`, { fresh: true });
export const createSticky = (note) => apiFetch(URL, { method: 'POST', body: note });
export const patchSticky = (id, set) => apiFetch(URL, { method: 'PATCH', body: { id, set } });
export const removeSticky = (id) => apiFetch(URL, { method: 'DELETE', body: { id } });
export const restoreSticky = (id, set) => apiFetch(`${URL}?a=restore`, { method: 'PATCH', body: { id, ...(set ? { set } : {}) } });
