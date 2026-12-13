/* The Calendar, Google first (Calendar job, part A): which events draw on the main view and which wait behind the Filter's CRM
 * layer. Pure, no React; scripts/calendar-layers-test.mjs holds it.
 *
 * The rule: a row with a Google event id is Google, everything else is CRM. The main view is Rob's Google Calendar: his other
 * Google events (kind google, from the admin read) and the meetings the CRM booked (each is a Google event; one whose Google
 * write is still owed draws here too, with its Retry, so a booked meeting is never hidden). The CRM layer is three switches,
 * all off by default and remembered on this device: Tasks for leads and clients, Callbacks, Content posts. Nothing else the
 * CRM knows (bills, Calendly bookings, the scraper's batches, a plan's final month) draws on the Calendar; nothing is deleted. */
import { allTasks } from '../shared/taskRules';
import { normalizeStage } from '../shared/semantics';

export const LAYERS_KEY = 'vz_cal_layers';
export const CRM_LAYERS = [
  { id: 'tasks', label: 'Tasks for leads and clients' },
  { id: 'callbacks', label: 'Callbacks' },
  { id: 'posts', label: 'Content posts' },
];
const LAYER_IDS = CRM_LAYERS.map(l => l.id);
const TASK_MIN = 30;

/** The switches that are on, read from this device; anything unreadable is all off. */
export function readLayers(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(LAYERS_KEY) || '[]'); return new Set(Array.isArray(v) ? v.filter(x => LAYER_IDS.includes(x)) : []); } catch { return new Set(); }
}
export function writeLayers(set, storage = globalThis.localStorage) {
  try { storage?.setItem(LAYERS_KEY, JSON.stringify([...set].filter(x => LAYER_IDS.includes(x)))); } catch { /* private mode: the choice lasts this visit */ }
}

/** The CRM layer an event belongs to, or '' when it never draws. */
export function layerOf(e) {
  if (!e) return '';
  if (e.kind === 'task') return 'tasks';
  if (e.kind === 'callback') return 'callbacks';
  if (e.kind === 'post' || e.kind === 'ad') return 'posts';
  return '';
}
/** Main view: a Google event, or a meeting the CRM booked on Google (or owes Google). */
export const isGoogleRow = (e) => !!e && (e.kind === 'google' || (e.kind === 'meeting' && !!(e.lead?.meeting?.gcal?.eventId || e.lead?.meeting?.gcalPending)));
/* A CRM meeting with no Google event and nothing owed (booked before Google was connected) is still a meeting Rob holds: it
   draws on the main view like the rest, since the main view is where his meetings are. */
export const isMainRow = (e) => isGoogleRow(e) || e?.kind === 'meeting';

/** Open dated tasks on leads and projects as calendar events. A task already on Google (gcalEventId) is skipped: Google draws it. */
export function taskEvents(leads = [], projects = [], now = Date.now()) {
  const out = [];
  const byId = new Map(leads.map(l => [String(l._id), l]));
  const add = (rec, lead, kind) => {
    for (const t of allTasks(rec)) {
      if (t.done || !t.due || t.gcalEventId) continue;
      const at = Date.parse(t.due); if (!Number.isFinite(at)) continue;
      const overdue = at < now;
      out.push({ id: `task:${kind}:${rec._id}:${t.id}`, kind: 'task', at, end: at + TASK_MIN * 60e3, title: t.text || 'Task', subtitle: lead?.business || rec.name || '', tone: overdue ? 'danger' : 'neutral', overdue, leadId: lead?._id, lead, project: kind === 'project' ? rec : undefined, taskId: t.id, source: 'crm' });
    }
  };
  for (const l of leads) { const s = normalizeStage(l); if (s === 'lost' || s === 'declined') continue; add(l, l, 'lead'); }
  for (const p of projects) { if (p.archived || p.deleted) continue; add(p, byId.get(String(p.leadId)) || null, 'project'); }
  return out;
}

/** Split every event into what draws: { main, crm } (crm only from the switches that are on, each marked crm: true). */
export function splitLayers(all = [], layers = new Set()) {
  const main = []; const crm = [];
  for (const e of all) {
    if (isMainRow(e)) { main.push(e); continue; }
    const l = layerOf(e);
    if (l && layers.has(l)) crm.push({ ...e, crm: true });
  }
  return { main, crm };
}

/** Per layer counts for the Filter sheet. */
export const layerCounts = (all = []) => Object.fromEntries(LAYER_IDS.map(id => [id, all.filter(e => layerOf(e) === id).length]));

/** The header chips from what is shown: Google rows are meetings; due today and overdue only with the CRM layer on (null hides the chip). */
export function calendarChips({ main = [], crm = [], layersOn = 0, from, to, now = Date.now() }) {
  const inRange = main.filter(e => e.at >= from && e.at < to && !e.allDay).sort((a, b) => a.at - b.at);
  const next = inRange.find(e => e.at >= now);
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  const day1 = day0.getTime() + 864e5;
  return {
    meetings: { count: inRange.length, next: next ? new Date(next.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', '') : '' },
    dueToday: layersOn ? crm.filter(e => !e.overdue && e.at >= day0.getTime() && e.at < day1).length : null,
    overdue: layersOn ? crm.filter(e => e.overdue).length : null,
  };
}
