/* Task to Google (Calendar job, part A): a task with a time Rob asked to put on his Google Calendar. The one place a task's
 * Google event is written, and only from Rob's own writes: the lead PATCH and the project PATCH call syncTaskEvents with the
 * record as it was and the checklists as they will be, and the PATCH action gcal-task-retry calls it for Retry. No cron, rule,
 * portal door or caller path calls it (gcal-test's cron check and gcal-guard-proof's cron cut hold that).
 *
 *   wanted   gcal on, not done, a due time: the event exists (created when missing), at the task's time, 30 minutes.
 *   not      done, deleted, the time cleared or the switch off: the event is deleted.
 *   moved    the due time changed: the event moves with it.
 * The event: the task's text as the title, a link to the record in the description, no Meet link, no attendee, sendUpdates none.
 * The event id is the server's: it is carried forward from the stored task by id, never read from the request. A Google failure
 * never blocks the task write: the task keeps gcalPending ('create', 'move' or 'cancel') and its row offers Retry. An event whose
 * task was deleted and whose delete failed is kept on the record (gcalTaskOwed) and deleted on Rob's next write to that record. */
import { readGcal, gcalConnected, insertTaskEvent, moveEvent, deleteEvent } from './gcal.js';
import { adminOrigin } from './config.js';

export const TASK_EVENT_MS = 30 * 60e3;
const ms = (v) => { const t = Date.parse(v || ''); return Number.isNaN(t) ? 0 : t; };
const wanted = (it) => !!it?.gcal && !it?.done && !!ms(it?.due);
const recordLink = (leadId) => `${adminOrigin()}/clients/${encodeURIComponent(String(leadId || ''))}/tasks`;

/** True when the write touches anything Google holds or should hold (so a write with no Google task skips the read). */
export function needsSync(before, lists) {
  const any = (ls) => (Array.isArray(ls) ? ls : []).some(l => (l?.items || []).some(it => it?.gcal || it?.gcalEventId || it?.gcalPending));
  return any(before?.checklists) || any(lists) || (Array.isArray(before?.gcalTaskOwed) && before.gcalTaskOwed.length > 0);
}

/**
 * The checklists as they should be stored after Google has been asked: each task's gcalEventId and gcalPending set by the server.
 * Returns { lists, owed } (owed: event ids still to delete, for record.gcalTaskOwed). Never throws.
 */
export async function syncTaskEvents(db, before, lists, { leadId } = {}) {
  const prev = new Map();
  for (const l of Array.isArray(before?.checklists) ? before.checklists : []) for (const it of l?.items || []) if (it?.id) prev.set(String(it.id), it);
  let doc = null; let connected = false;
  try { doc = await readGcal(db); connected = gcalConnected(doc); } catch { connected = false; }
  const seen = new Set();
  const out = [];
  for (const l of Array.isArray(lists) ? lists : []) {
    const items = [];
    for (const raw of l?.items || []) {
      const old = prev.get(String(raw.id)) || null;
      seen.add(String(raw.id));
      const it = { ...raw, gcalEventId: old?.gcalEventId || '', gcalPending: old?.gcalPending || '' };
      const want = wanted(it);
      const start = ms(it.due);
      if (it.gcalEventId && !want) {
        const r = connected ? await deleteEvent(db, it.gcalEventId, { notify: false }).catch(() => ({ ok: false })) : { ok: false };
        if (r.ok) { it.gcalEventId = ''; it.gcalPending = ''; } else it.gcalPending = 'cancel';
      } else if (want && !it.gcalEventId) {
        const r = connected ? await insertTaskEvent(db, { summary: String(it.text || 'Task').slice(0, 300), description: `Open the record: ${recordLink(leadId)}`, startMs: start, endMs: start + TASK_EVENT_MS }).catch(() => ({ ok: false })) : { ok: false };
        if (r.ok && r.event?.eventId) { it.gcalEventId = r.event.eventId; it.gcalPending = ''; } else it.gcalPending = 'create';
      } else if (want && it.gcalEventId && (ms(old?.due) !== start || it.gcalPending === 'move' || it.gcalPending === 'cancel')) {
        const r = connected ? await moveEvent(db, it.gcalEventId, { startMs: start, endMs: start + TASK_EVENT_MS, notify: false }).catch(() => ({ ok: false })) : { ok: false };
        it.gcalPending = r.ok ? '' : 'move';
      } else if (!want && !it.gcalEventId) it.gcalPending = '';
      items.push(it);
    }
    out.push({ ...l, items });
  }
  /* Deleted tasks: their events go too; a failed delete is owed, with any owed from before. */
  const owed = [];
  const gone = [...prev.values()].filter(it => !seen.has(String(it.id)) && it.gcalEventId).map(it => it.gcalEventId);
  for (const eventId of [...new Set([...(Array.isArray(before?.gcalTaskOwed) ? before.gcalTaskOwed : []), ...gone])].slice(0, 50)) {
    const r = connected ? await deleteEvent(db, eventId, { notify: false }).catch(() => ({ ok: false })) : { ok: false };
    if (!r.ok) owed.push(String(eventId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 200));
  }
  return { lists: out, owed };
}
