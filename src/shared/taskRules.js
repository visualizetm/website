/* Tasks (the planner dashboard and task system): the pure rules over the
 * checklists a lead or a project carries. Mirrored byte for byte below this
 * header in api/_lib/taskRules.js (a serverless function cannot import src/);
 * scripts/tasks-test.mjs asserts the two match. No imports, no clock: every
 * function takes `now`.
 *
 * The shape: record.checklists[] { id, name, templateId, items[] { id, text, done, doneAt, due, note, order, pinned,
 * remindAt, notifiedAt, source, suggestionId, share, client, url, emailId, gcal, gcalEventId, gcalPending, addedBy } }. Items written before this existed carry only text and done; every
 * reader here tolerates that and normalizeChecklists() stamps the rest on the next write. */
const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const ms = (v) => { const t = Date.parse(v || ''); return Number.isNaN(t) ? 0 : t; };

/** Every checklist, with ids on every list and item, order filled in, and nothing else changed. */
export function normalizeChecklists(lists) {
  if (!Array.isArray(lists)) return [];
  /* A list or an item written before ids existed gets one from its position (list0, list0item3): the same id on every read until the next
   * write stores it, so a tick lands on the row that was ticked. A new list or task gets a random one (addTask, applyTemplate). */
  return lists.slice(0, 10).map((l, li) => ({
    id: str(l?.id, 24) || `list${li}`, name: str(l?.name, 80), templateId: str(l?.templateId, 40),
    items: (Array.isArray(l?.items) ? l.items : []).slice(0, 50).map((it, ii) => ({
      id: str(it?.id, 24) || `list${li}item${ii}`, text: str(it?.text, 300), done: !!it?.done, doneAt: str(it?.doneAt, 40), due: str(it?.due, 40), note: str(it?.note, 300),
      order: Number.isFinite(Number(it?.order)) ? Number(it.order) : ii, pinned: !!it?.pinned, remindAt: str(it?.remindAt, 40), notifiedAt: str(it?.notifiedAt, 40),
      source: ['manual', 'template', 'suggestion'].includes(it?.source) ? it.source : 'manual', suggestionId: str(it?.suggestionId, 64),
      /* Client portal (prompt 2): an item the client has to do shows on their Needs you card, with a link when one is set (https only). */
      /* The portal builder: share puts one of my tasks on the client's Tasks block, read only (Up next, In progress, Done). */
      share: !!it?.share,
      client: !!it?.client, url: /^https:\/\/[^\s]+$/i.test(String(it?.url || '')) ? String(it.url).slice(0, 400) : '',
      /* The email system (milestone 8): a task written for a drafted or failed email carries its log entry, so Next up can send it or open it. */
      emailId: str(it?.emailId, 40),
      /* Task to Google (Calendar job): gcal is Rob's switch in the composer; the event id and what Google is still owed are the
         server's (api/_lib/taskGcal.js carries them forward by task id and never takes them from a request). */
      gcal: !!it?.gcal, gcalEventId: str(it?.gcalEventId, 200).replace(/[^A-Za-z0-9_-]/g, ''), gcalPending: ['create', 'move', 'cancel'].includes(it?.gcalPending) ? it.gcalPending : '',
      /* Portal asks job: a task the client added from her app (task_add) says so; written only when it is 'client'. */
      ...(it?.addedBy === 'client' ? { addedBy: 'client' } : {}),
    })),
  }));
}

/** Every task on a record, flat, each with its checklist's position and name. */
export function allTasks(record) {
  const out = [];
  (record?.checklists || []).forEach((l, li) => (l?.items || []).forEach((it, ii) => out.push({ ...it, listId: l.id, listName: l.name, listIndex: li, index: Number.isFinite(Number(it?.order)) ? Number(it.order) : ii })));
  return out;
}
export const openTasks = (record) => allTasks(record).filter(t => !t.done);
export const taskCounts = (record) => { const all = allTasks(record); const done = all.filter(t => t.done).length; return { done, total: all.length, open: all.length - done, pct: all.length ? Math.round((done / all.length) * 100) : 0 }; };
/** The open items the client has to do (client: true), the count a list head shows as a chip. */
export const clientOpenCount = (list) => (list?.items || []).filter(t => t.client && !t.done).length;
export const listCounts = (list) => { const all = list?.items || []; const done = all.filter(t => t.done).length; return { done, total: all.length, pct: all.length ? Math.round((done / all.length) * 100) : 0 }; };

/* The Next up rule, once: the pinned task wins; otherwise the earliest due open task, overdue first; ties break by checklist order then task order; tasks with no date only win when nothing has a date. */
export function taskNextUp(record, now = Date.now()) {
  const open = openTasks(record);
  if (!open.length) return null;
  const pinned = open.find(t => t.pinned);
  if (pinned) return pinned;
  const byOrder = (a, b) => a.listIndex - b.listIndex || a.index - b.index;
  const dated = open.filter(t => ms(t.due)).sort((a, b) => {
    const ao = ms(a.due) < now, bo = ms(b.due) < now;
    if (ao !== bo) return ao ? -1 : 1;
    return ms(a.due) - ms(b.due) || byOrder(a, b);
  });
  if (dated.length) return dated[0];
  return open.sort(byOrder)[0];
}

/** The next action a task becomes (auto true: the rule chose it; the pin writes auto false). */
export const taskAsAction = (t, auto = true) => (t ? { kind: 'custom', label: t.text, dueAt: t.due || '', auto, doneAt: '', remindAt: '', notifiedAt: '', taskId: t.id } : null);

/** One write that marks a task done (or not), stamping doneAt and clearing a pin. */
export function setTaskDone(lists, taskId, done, now = Date.now()) {
  return normalizeChecklists(lists).map(l => ({ ...l, items: l.items.map(it => (it.id === taskId ? { ...it, done, doneAt: done ? new Date(now).toISOString() : '', pinned: done ? false : it.pinned } : it)) }));
}
/** One write that pins one task (and unpins every other) or clears every pin. */
export function setTaskPinned(lists, taskId) {
  return normalizeChecklists(lists).map(l => ({ ...l, items: l.items.map(it => ({ ...it, pinned: !!taskId && it.id === taskId })) }));
}
export function patchTask(lists, taskId, set) {
  return normalizeChecklists(lists).map(l => ({ ...l, items: l.items.map(it => (it.id === taskId ? { ...it, ...set } : it)) }));
}
export function removeTask(lists, taskId) {
  return normalizeChecklists(lists).map(l => ({ ...l, items: l.items.filter(it => it.id !== taskId) }));
}
/** A new task appended to a list (by id), or to a list made for it. */
export function addTask(lists, listId, task) {
  const base = normalizeChecklists(lists);
  const item = normalizeChecklists([{ name: 'x', items: [{ ...task, id: str(task?.id, 24) || uid() }] }])[0].items[0];
  const i = base.findIndex(l => l.id === listId);
  if (i < 0) return [...base, { id: uid(), name: str(task.listName, 80) || 'Tasks', templateId: '', items: [{ ...item, order: 0 }] }];
  return base.map((l, j) => (j === i ? { ...l, items: [...l.items, { ...item, order: l.items.length }] } : l));
}

/* Checklist templates, seeded in code: each task's due day is an offset from the start date (working days are not
 * skipped; Rob picks the start). Applying one makes a list with templateId set and source 'template' on every task. */
export const CHECKLIST_TEMPLATES = [
  { id: 'onboarding', name: 'Onboarding', tasks: [['Intro email', 0], ['Client form', 2], ['Contract', 4], ['Deposit', 6], ['Client folder', 7]] },
  { id: 'brand', name: 'Brand project', tasks: [['Build concepts', 3], ['Present concepts', 5], ['Revision 1', 10], ['Revision 2', 15], ['Final payment', 18], ['Deliver files', 20], ['Retainer pitch', 23]] },
  { id: 'website', name: 'Website project', tasks: [['Collect content', 3], ['Design pages', 8], ['Build', 15], ['Revision 1', 19], ['Revision 2', 23], ['Launch', 27], ['Final payment', 28], ['Handover', 30]] },
  { id: 'content-month', name: 'Content month', tasks: [['Plan the month', 1], ['Make graphics', 7], ['Write captions', 9], ['Send for approval', 10], ['Chase approvals', 14], ['Report', 28]] },
  // Review links: the delivery walk as tasks, the review link its own step.
  { id: 'delivery', name: 'Delivery', tasks: [['Share the Drive folder', 0], ['Send the delivery email', 0], ['Send review link', 0], ['Retainer pitch', 3], ['Follow up', 6]] },
  { id: 'ads-launch', name: 'Meta ads launch', tasks: [['Creative ready', 2], ['Copy and button', 3], ['Audience and budget', 4], ['Client approval', 6], ['Launch', 7], ['Day 3 check', 10], ['Week 1 report', 14], ['Wrap up', 28]] },
];
export const templateOf = (id) => CHECKLIST_TEMPLATES.find(t => t.id === id) || null;
/** The list a template makes, given a start date (YYYY-MM-DD) and a zone offset function (dueAtFor(dateKey) => ISO). */
export function applyTemplate(template, startKey, dueAtFor) {
  const [y, m, d] = String(startKey || '').split('-').map(Number);
  const dayKey = (n) => { const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + n)); return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`; };
  const items = template.tasks.map(([text, offset], i) => ({ id: uid(), text, done: false, doneAt: '', due: y ? (dueAtFor ? dueAtFor(dayKey(offset)) : dayKey(offset)) : '', note: '', order: i, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' }));
  return { id: uid(), name: template.name, templateId: template.id, items };
}

/* ── The email system: which email fits a record right now ──────────────────────────────────────────────────────────
 * suggestEmail(record, ctx) answers one template id or null, read off the stage, the deal's checkpoints, the meeting, the
 * invoices and the project's stage; ctx: { project, lead (a project's owner), sets, sent: { [templateId]: lastSentAt },
 * todayKey, now }. Pure, no clock of its own. A template the log says went out inside a day is not suggested again, and
 * the record's own stamps (introSent, onboardingSent, delivery.emailSent) count the same way. The order is the process:
 * the booking, the deal's steps, the money, the project. The Compose chip and the picker read this; the cron's rules
 * (EMAIL_RULES) decide what goes out on their own. */
const DAY_MS = 864e5;
const tsOf = (v) => { const t = Date.parse(v || ''); return Number.isNaN(t) ? 0 : t; };
const dayKeyLocal = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const keyPlusDays = (key, n) => { const [y, m, d] = String(key).split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`; };
const linePaid = (l) => l?.status === 'paid' || !!l?.ledgerId;
const lineSent = (l) => l && !linePaid(l) && l.status === 'sent';
const linesOf = (rec) => (Array.isArray(rec?.invoices) ? rec.invoices : Array.isArray(rec?.schedule) ? rec.schedule : []);
const REMINDER_DAYS = 3;
/** The money's suggestion over a set of lines: past due first, then due inside three days, then a draft to send. */
function moneySuggestion(lines, todayKey, pick) {
  const soon = keyPlusDays(todayKey, REMINDER_DAYS);
  if (lines.some(l => lineSent(l) && String(l.dueAt || '') < todayKey)) return pick('invoice_past_due');
  if (lines.some(l => lineSent(l) && String(l.dueAt || '') >= todayKey && String(l.dueAt || '') <= soon)) return pick('invoice_reminder');
  if (lines.some(l => l && l.status === 'draft')) return pick('invoice');
  return null;
}
function projectSuggestion(p, ctx, now, todayKey, pick) {
  if (!p || p.archived) return null;
  const lead = ctx.lead || null;
  const lines = linesOf(p);
  const allPaid = lines.length > 0 && lines.every(linePaid);
  if (p.kind === 'retainer') return lead && lead.planner && lead.planner.enabled ? pick('retainer_month_ready') : null;
  const money = moneySuggestion(lines, todayKey, pick);
  if (money) return money;
  const used = Math.max(Number(p.revisions?.used) || 0, (Array.isArray(p.revisions?.log) ? p.revisions.log : []).filter(r => r && !r.extra).length);
  const drive = /^https?:\/\//i.test(String(p.links?.drive || ''));
  switch (p.stage) {
    case 'kickoff': return pick('kickoff');
    case 'revisions': return used === 0 ? pick('review_ready') : pick('revision_ready');
    case 'delivery': return allPaid && drive && !p.delivery?.emailSent ? pick('delivery') : null;
    case 'delivered': {
      if (!p.delivery?.emailSent && allPaid && drive) return pick('delivery');
      if (p.plan && p.plan.months && allPaid && !p.delivery?.emailSent) return pick('plan_complete');
      const base = tsOf(p.deliveredAt) || tsOf(p.releasedAt);
      if (base && now - base >= REMINDER_DAYS * DAY_MS && p.delivery && p.delivery.pitchSent === false) return pick('retainer_followup');
      const rel = tsOf(p.releasedAt) || base;
      if (rel && now - rel >= REMINDER_DAYS * DAY_MS && lead && !(Array.isArray(lead.reviews?.asks) && lead.reviews.asks.length)) return pick('review_request');
      return null;
    }
    default: return null;
  }
}
export function suggestEmail(record, ctx = {}) {
  if (!record || typeof record !== 'object') return null;
  const now = ctx.now || Date.now();
  const todayKey = ctx.todayKey || dayKeyLocal(now);
  const sent = ctx.sent && typeof ctx.sent === 'object' ? ctx.sent : {};
  const pick = (id) => (tsOf(sent[id]) + DAY_MS > now ? null : id);
  if ('leadId' in record && !('business' in record)) return projectSuggestion(record, ctx, now, todayKey, pick);
  const stage = record.stage || (record.callStatus === 'booked' ? 'booked' : '');
  if (stage === 'declined' || stage === 'lost' || record.deleted) return null;
  if (stage === 'client' || stage === 'won') return projectSuggestion(ctx.project, { ...ctx, lead: record }, now, todayKey, pick);
  const cp = record.deal && record.deal.checkpoints ? record.deal.checkpoints : {};
  const at = (id) => tsOf(cp[id] && cp[id].at);
  const meetingAt = record.meeting && record.meeting.date ? Date.parse(`${record.meeting.date}T${record.meeting.time || '09:00'}:00`) : 0;
  const booked = !!(record.calendlyEventUri || (meetingAt && meetingAt > now - DAY_MS));
  if (stage === 'booked' || stage === 'deal') {
    if (!at('callDone')) {
      if (record.meeting && record.meeting.noShowAt) return pick('missed_call');
      if (!at('introSent')) return pick('intro_call');
      if (!booked && at('introSent') + REMINDER_DAYS * DAY_MS <= now) return pick('booking_nudge');
      return null;
    }
    if (!at('onboardingSent')) return pick('onboarding');
    if (!at('formReceived')) return at('onboardingSent') + REMINDER_DAYS * DAY_MS <= now ? pick('form_nudge') : null;
    if (!at('contractSent')) return pick('contract');
    if (!at('contractAgreed')) return at('contractSent') + REMINDER_DAYS * DAY_MS <= now ? pick('contract_nudge') : null;
    const money = moneySuggestion(linesOf(record.deal), todayKey, pick);
    if (money) return money;
    if (!at('invoiceSent')) return pick('invoice');
    return null;
  }
  if (stage === 'lead' || stage === 'triage') {
    const sets = (Array.isArray(ctx.sets) ? ctx.sets : []).filter(s => s && String(s.leadId) === String(record._id) && !s.deleted && !s.archived && s.status && s.status !== 'draft');
    if (sets.length && !booked) return pick('concepts_ready');
    if (record.conceptsOffered && !booked) return pick('concepts_in_progress');
    return null;
  }
  if (stage === 'nurture') return record.nurture && record.nurture.until && record.nurture.until <= todayKey ? pick('nurture_checkin') : null;
  return null;
}

/* ── The email rules (the email system, milestone 8): what goes out on its own ───────────────────────────────────────────────────────
 * Each rule names a template and says when it fits: { id, template, scope, cooldownDays, reason, when(record, ctx, now) }, ctx the shape
 * suggestEmail reads ({ project, sent, todayKey }) where `sent` holds the newest real send per template, and per template and invoice
 * as "template:invoiceId". `when` answers false, true, or { invoice } for a rule about one line; a project scoped rule runs once per
 * live project. The reminders cron runs them (api/_lib/email/rules.js) reading each template's Automation setting (Off, Draft for me,
 * Send for me), the cooldown counting from the newest send of that key to the record; the cron never touches Declined, Lost or
 * Recently Deleted. Pure, no clock. */
const stageOf = (r) => r.stage || (r.callStatus === 'booked' ? 'booked' : '');
const bookedOf = (r, now) => { const at = r.meeting && r.meeting.date ? Date.parse(`${r.meeting.date}T${r.meeting.time || '09:00'}:00`) : 0; return !!(r.calendlyEventUri || (at && at > now - DAY_MS)); };
const cpAt = (r, id) => tsOf(r.deal && r.deal.checkpoints && r.deal.checkpoints[id] && r.deal.checkpoints[id].at);
const sentLines = (rec) => linesOf(rec).filter(l => lineSent(l));
const dueKeyOf = (l) => String(l.dueAt || '').slice(0, 10);
export const EMAIL_RULES = [
  { id: 'booking_nudge', template: 'booking_nudge', scope: 'record', cooldownDays: 30, reason: 'Three days with nothing booked',
    when: (r, ctx, now) => { if (!['lead', 'triage', 'booked'].includes(stageOf(r)) || bookedOf(r, now)) return false; const last = Math.max(0, ...['intro_call', 'concepts_in_progress', 'concepts_ready'].map(id => tsOf(ctx.sent && ctx.sent[id]))); return last > 0 && last + REMINDER_DAYS * DAY_MS <= now; } },
  { id: 'missed_call', template: 'missed_call', scope: 'record', cooldownDays: 30, reason: 'A no show was logged',
    when: (r, ctx, now) => { const at = tsOf(r.meeting && r.meeting.noShowAt); if (!at || at > now) return false; const m = r.meeting && r.meeting.date ? Date.parse(`${r.meeting.date}T${r.meeting.time || '09:00'}:00`) : 0; return !(m && m > at); } },
  { id: 'nurture_checkin', template: 'nurture_checkin', scope: 'record', cooldownDays: 90, reason: 'The nurture date came',
    when: (r, ctx) => stageOf(r) === 'nurture' && !!(r.nurture && r.nurture.until) && r.nurture.until <= ctx.todayKey },
  { id: 'form_nudge', template: 'form_nudge', scope: 'record', cooldownDays: 7, reason: 'Three days with no form',
    when: (r, ctx, now) => ['booked', 'deal'].includes(stageOf(r)) && !!cpAt(r, 'onboardingSent') && !cpAt(r, 'formReceived') && cpAt(r, 'onboardingSent') + REMINDER_DAYS * DAY_MS <= now },
  { id: 'contract_nudge', template: 'contract_nudge', scope: 'record', cooldownDays: 7, reason: 'Three days with no I agree',
    when: (r, ctx, now) => ['booked', 'deal'].includes(stageOf(r)) && !!cpAt(r, 'contractSent') && !cpAt(r, 'contractAgreed') && cpAt(r, 'contractSent') + REMINDER_DAYS * DAY_MS <= now },
  { id: 'invoice_reminder', template: 'invoice_reminder', scope: 'project', cooldownDays: 7, reason: 'Due in three days',
    when: (r, ctx) => { const rec = ctx.project || r.deal; const soon = keyPlusDays(ctx.todayKey, REMINDER_DAYS); const hit = sentLines(rec || {}).find(l => dueKeyOf(l) === soon); return hit ? { invoice: hit } : false; } },
  { id: 'invoice_past_due', template: 'invoice_past_due', scope: 'project', cooldownDays: 3650, reason: 'A day past due',
    when: (r, ctx) => { const rec = ctx.project || r.deal; const hit = sentLines(rec || {}).find(l => dueKeyOf(l) && dueKeyOf(l) < ctx.todayKey); return hit ? { invoice: hit } : false; } },
  { id: 'plan_invoice', template: 'invoice', scope: 'project', cooldownDays: 3650, reason: 'The month came up',
    when: (r, ctx) => { const p = ctx.project; if (!p || !(p.plan && p.plan.months)) return false; const hit = linesOf(p).find(l => l && l.status === 'draft' && !l.extra && dueKeyOf(l) && dueKeyOf(l) <= ctx.todayKey); return hit ? { invoice: hit } : false; } },
  { id: 'retainer_followup', template: 'retainer_followup', scope: 'project', cooldownDays: 3650, reason: 'Three days after delivery',
    when: (r, ctx, now) => { const p = ctx.project; if (!p || !(p.delivery && p.delivery.emailSent) || (r.retainer && r.retainer.status === 'active')) return false; const base = tsOf(p.deliveredAt) || tsOf(p.releasedAt); return !!base && base + REMINDER_DAYS * DAY_MS <= now; } },
  { id: 'review_request', template: 'review_request', scope: 'project', cooldownDays: 3650, reason: 'Three days after the release',
    when: (r, ctx, now) => { const p = ctx.project; if (!p || (Array.isArray(r.reviews && r.reviews.asks) && r.reviews.asks.length)) return false; const base = tsOf(p.releasedAt) || (p.delivery && p.delivery.emailSent ? tsOf(p.deliveredAt) : 0); return !!base && base + REMINDER_DAYS * DAY_MS <= now; } },
  { id: 'plan_complete', template: 'plan_complete', scope: 'project', cooldownDays: 3650, reason: 'The last payment landed',
    when: (r, ctx) => { const p = ctx.project; if (!p || !(p.plan && p.plan.months)) return false; const lines = linesOf(p).filter(l => l && !l.extra); return lines.length >= Number(p.plan.months) && lines.every(linePaid); } },
];
export const EMAIL_RULE_IDS = EMAIL_RULES.map(r => r.id);
/** The newest real send per template, and per template and invoice, from a record's log entries (tests to Rob and failures do not count). */
export function sentKeys(entries) {
  const out = {};
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || e.toSelf || !['sent', 'test', 'queued'].includes(e.status)) continue;
    const at = e.sentAt || e.createdAt || '';
    for (const k of [e.templateId, e.invoiceId ? `${e.templateId}:${e.invoiceId}` : '']) { if (!k) continue; if (!out[k] || String(at) > String(out[k])) out[k] = at; }
  }
  return out;
}
