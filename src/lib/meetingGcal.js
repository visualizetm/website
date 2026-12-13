/* The CRM side of Google Calendar (the Google Calendar job): what the meeting card says about its Google event, and the two
 * server actions it can ask for (Retry and Invite). Pure helpers plus two calls; the client never calls Google. */
import { apiFetch } from '../shared/api';
import { safeHref } from './safeUrl';

export const firstNameOf = (lead) => String(lead?.askFor || '').trim().split(/[\s,]+/)[0] || '';
export const leadEmailOf = (lead) => { const e = String(lead?.email || '').trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; };
/** What the meeting card shows about Google: { state: 'none' | 'on' | 'pending', open, meet, invited, owed } */
export function gcalLine(lead) {
  const m = lead?.meeting && typeof lead.meeting === 'object' ? lead.meeting : null;
  if (!m) return { state: 'none' };
  const g = m.gcal && typeof m.gcal === 'object' && m.gcal.eventId ? m.gcal : null;
  if (m.gcalPending) return { state: 'pending', owed: m.gcalPending, open: g ? safeHref(g.htmlLink) : '', meet: g ? safeHref(g.meetUrl) : '', invited: g?.invitedAt || '' };
  if (!g) return { state: 'none' };
  return { state: 'on', open: safeHref(g.htmlLink), meet: safeHref(g.meetUrl), invited: g.invitedAt || '' };
}
export const OWED_LINE = {
  create: 'Not on your Google Calendar yet.',
  move: 'Moved here, not yet on your Google Calendar.',
  cancel: 'Cancelled here, still on your Google Calendar.',
};
/** Is this an invited meeting, so a move or a cancel needs Rob's word on Google's notice? */
export const isInvited = (lead) => !!lead?.meeting?.gcal?.invitedAt;
/** The two server actions: { ok, meeting?, error? }. */
export async function meetingAction(id, action) {
  const r = await apiFetch('/api/admin/call-leads', { method: 'PATCH', body: { action, id } });
  if (r.ok) return { ok: true, meeting: r.data?.meeting, invitedAt: r.data?.invitedAt || '' };
  return { ok: false, error: r.data?.error || 'Google did not answer. Try again in a minute.', meeting: r.data?.meeting };
}
/** Rob's open times (the list Billy books from): { slots: [ISO], google: 'checked' | 'not-checked' } or null. */
export async function robOpenTimes() {
  const r = await apiFetch('/api/admin/team?view=open-times', { silent: true, fresh: true });
  return r.ok ? { slots: Array.isArray(r.data?.slots) ? r.data.slots : [], google: r.data?.google || 'not-checked' } : null;
}
/** The open slots by New York day, for the picker: [{ key, label, slots: [{ iso, time }] }]. */
export function slotsByDay(slots = []) {
  const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  const out = [];
  for (const iso of slots) {
    const d = new Date(iso); if (!Number.isFinite(d.getTime())) continue;
    const key = keyFmt.format(d);
    let day = out[out.length - 1];
    if (!day || day.key !== key) { day = { key, label: dayFmt.format(d), slots: [] }; out.push(day); }
    day.slots.push({ iso, time: timeFmt.format(d) });
  }
  return out;
}
/** A slot as the meeting the PATCH writes: its New York day and HH:MM. */
export function meetingOfSlot(iso) {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso))) if (x.type !== 'literal') p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}`, type: 'call', location: '' };
}

/* Task to Google (Calendar job): is Rob's Google Calendar connected? One read per page load (the Settings card's own status),
   shared by every composer; false until it answers, so the switch only shows once Google is known to be there. */
let gcalKnown = null; let gcalAsk = null;
export function gcalConnectedNow() {
  if (gcalKnown !== null) return Promise.resolve(gcalKnown);
  if (!gcalAsk) gcalAsk = apiFetch('/api/admin/email/gcal', { silent: true }).then(r => { gcalKnown = !!(r.ok && r.data?.state === 'connected'); return gcalKnown; }).catch(() => false);
  return gcalAsk;
}
/** The Retry on a task row: { ok, checklists?, error? }. kind: 'lead' or 'project'. */
export async function taskGcalRetry(kind, id) {
  const r = await apiFetch(kind === 'project' ? '/api/admin/projects' : '/api/admin/call-leads', { method: 'PATCH', body: { action: 'gcal-task-retry', id } });
  return r.ok ? { ok: true, checklists: r.data?.checklists } : { ok: false, checklists: r.data?.checklists, error: r.data?.error || 'Google did not answer. Try again in a minute.' };
}
/** What a task row says about Google: '' (nothing), 'on', or the owed line for Retry. */
export const TASK_OWED_LINE = { create: 'Not on your Google Calendar yet.', move: 'Moved here, not yet on your Google Calendar.', cancel: 'Done here, still on your Google Calendar.' };
