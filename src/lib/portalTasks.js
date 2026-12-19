/* Portal tasks (inline forms job, spec section 4; docs/INLINE-FORMS-DECISIONS.md): the pure half of /clients/:id/portal-tasks
 * (src/pages/AdminPortalTasks.jsx), where Rob decides which of his tasks show on the client's portal and whose they are.
 *
 * No second task system: a task is an item of a `checklists` list on a lead or a project (src/shared/taskRules.js), and "on
 * their portal" is the two flags that already exist, client (theirs, they tick it) and share (mine, they read it). Every write
 * here is a plain function from a record to the set its patch helper sends, built on checklistsPatch, so the next action and
 * Next up recompute the way every other task write does (src/lib/taskWrite.js). Only client, share and new tasks change.
 *
 * The account is read the way the portal builder reads it (accountOf): the home lead and the businesses linked under it, only
 * the shown ones (a hidden business has no portal to show a task on), each with its open projects (not archived, not delivered),
 * the same records the portal door's tasksOf reads (api/_lib/portalAccount.js). A business's layout with a tasks block marked
 * hideRob ("Show my tasks to them" off) hides every task of Rob's on that portal; the page says so and the preview follows. */
import { normalizeChecklists, patchTask, addTask } from '../shared/taskRules.js';
import { clientProjects } from '../shared/portalModules.js';
import { layoutOf } from '../shared/portalBlocks.js';
import { checklistsPatch, completePatch } from './taskWrite.js';
import { accountOf } from './portalBuilder.js';

/** The one checklist a new portal task lands on: found by this id, made once with this name. */
export const PORTAL_LIST_ID = 'portal';
export const PORTAL_LIST_NAME = 'Portal';
/** What a new portal task's text may hold (the composer's cap). */
export const PORTAL_TASK_MAX = 120;
/** The record caps normalizeChecklists keeps (ten lists, fifty items a list): a write past them would drop the task. */
const MAX_LISTS = 10;
const MAX_ITEMS = 50;

/** The three views (ListBar), On their portal first. */
/* `short` is the label where the list is narrow (a phone, and 1024 to 1279 beside the preview): three views with their counts fit only with "On portal". */
export const PT_VIEWS = [
  { id: 'on', label: 'On their portal', short: 'On portal' },
  { id: 'off', label: 'Not shown' },
  { id: 'from', label: 'From them' },
];
export const PT_VIEW_IDS = PT_VIEWS.map(v => v.id);

/** Who does a task on the portal, as the two flags: theirs (client), mine (share), off (neither). */
export const WHO_FLAGS = {
  theirs: { client: true, share: false },
  mine: { client: false, share: true },
  off: { client: false, share: false },
};

const sid = (v) => String(v ?? '');
const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const uid = () => `pt${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 7)}`;

/** The client's first name, from the contact on the home record; '' when there is none. */
export function firstNameOf(lead) {
  return oneLine(lead?.askFor).split(/[\s,]+/)[0] || oneLine(lead?.contactName).split(/[\s,]+/)[0] || '';
}

/** Whether a business's portal hides Rob's tasks: a tasks block with hideRob on its layout (the door's hidesRob, on the layout it reads). */
export function hidesRobOn(lead) {
  let layout = null;
  try { layout = layoutOf(lead); } catch { layout = null; }
  return (Array.isArray(layout?.tabs) ? layout.tabs : []).some(t => (Array.isArray(t?.blocks) ? t.blocks : []).some(b => b && b.type === 'tasks' && b.hideRob === true));
}

/** Who a task is on the portal: 'theirs', 'mine' or '' (not shown). The client flag wins, as the door reads it. */
export const whoOf = (it) => (it?.client ? 'theirs' : it?.share ? 'mine' : '');

/**
 * The page's model for a record: null when the record is not in the list (another client's id, a deleted one: the page's
 * not found state). { home, first, businesses: [{ id, name, hideRob }], hasMany, owners, rows }.
 * An owner is a record whose checklists show on a portal: { key, kind: 'lead' | 'project', id, bizId, name, record }.
 * A row is one task: { key, ownerKey, bizId, listId, listName, listIndex, order, groupKey, groupName, id, text, done, due,
 * pinned, client, share, fromClient, who }.
 */
export function portalTasksModel(leads, projects, leadId) {
  const acct = accountOf(leads, leadId);
  if (!acct || acct.home?.deleted) return null;
  const shown = acct.businesses.filter(b => b.shown && !b.lead?.deleted);
  const hasMany = shown.length > 1;
  const businesses = shown.map(b => ({ id: b.id, name: oneLine(b.look?.short) || oneLine(b.lead?.business) || 'Business', hideRob: hidesRobOn(b.lead) }));
  const nameOf = new Map(businesses.map(b => [b.id, b.name]));
  const owners = [];
  for (const b of shown) {
    owners.push({ key: `l:${b.id}`, kind: 'lead', id: b.id, bizId: b.id, name: nameOf.get(b.id), record: b.lead });
    for (const p of clientProjects(b.lead, projects).filter(p => p.stage !== 'delivered')) owners.push({ key: `p:${sid(p._id)}`, kind: 'project', id: sid(p._id), bizId: b.id, name: oneLine(p.name) || 'Project', record: p });
  }
  const rows = [];
  owners.forEach((o, oi) => normalizeChecklists(o.record?.checklists || []).forEach((l, li) => l.items.forEach((it) => {
    if (!it.text) return;
    /* The group's name: the list, then whose record it is when that is not plain (a project, or a second business). */
    const suffix = o.kind === 'project' ? o.name : hasMany ? o.name : '';
    rows.push({
      key: `${o.key}:${it.id}`, ownerKey: o.key, ownerIndex: oi, bizId: o.bizId, listId: l.id, listName: l.name || 'Tasks', listIndex: li, order: it.order,
      groupKey: `${o.key}:${l.id}`, groupName: `${l.name || 'Tasks'}${suffix ? `, ${suffix}` : ''}`,
      id: it.id, text: it.text, done: !!it.done, pinned: !!it.pinned, due: it.due || '', client: !!it.client, share: !!it.share, fromClient: it.addedBy === 'client', who: whoOf(it),
    });
  })));
  return { home: acct.home, first: firstNameOf(acct.home), businesses, hasMany, owners, rows };
}

/** Which view a row belongs to: what she added is From them; any other task is on their portal or not shown. */
export const viewOf = (row) => (row.fromClient ? 'from' : row.client || row.share ? 'on' : 'off');

/** The filters a row passes (not the view, not the search): Business, Whose (it narrows only shown tasks) and Show done. */
export function passesFilters(row, { biz = [], whose = [], done = [] } = {}) {
  if (biz.length && !biz.includes(row.bizId)) return false;
  if (whose.length && row.who && !whose.includes(row.who)) return false;
  if (row.done && !done.includes('show')) return false;
  return true;
}
const matches = (row, q) => { const s = oneLine(q).toLowerCase(); return !s || row.text.toLowerCase().includes(s) || row.groupName.toLowerCase().includes(s); };

/** Each view with its count, under the filters (the search looks across every view, so it does not narrow the counts). */
export function ptViews(rows, filters = {}) {
  const ok = rows.filter(r => passesFilters(r, filters));
  return PT_VIEWS.map(v => ({ ...v, count: ok.filter(r => viewOf(r) === v.id).length }));
}

/**
 * The rows on view: one view (or every view while searching), the filters, the search; plus `stay`, the keys a write moved out
 * of this view since it opened, which stay in place until the view changes (a done task stays until reload: the page keeps it
 * in `stay` too). `fresh` keys (a task just added) lead their view.
 */
export function ptRows(rows, { view = 'on', q = '', filters = {}, stay = [], fresh = [] } = {}) {
  const searching = !!oneLine(q);
  const keep = new Set(stay);
  const out = rows.filter(r => (keep.has(r.key) || ((searching || viewOf(r) === view) && passesFilters(r, filters))) && matches(r, q));
  /* `fresh` is newest first, so the task added last leads (Infinity - Infinity is NaN, which falls through to the list order). */
  const rank = (k) => { const i = fresh.indexOf(k); return i < 0 ? Infinity : i; };
  return out.sort((a, b) => rank(a.key) - rank(b.key) || a.ownerIndex - b.ownerIndex || a.listIndex - b.listIndex || a.order - b.order);
}

/** Rows grouped by checklist, in the rows' order: [{ key, name, rows }]. A group holding a fresh row leads. */
export function ptGroups(rows) {
  const out = [];
  const at = new Map();
  for (const r of rows) {
    if (!at.has(r.groupKey)) { at.set(r.groupKey, out.length); out.push({ key: r.groupKey, name: r.groupName, rows: [] }); }
    out[at.get(r.groupKey)].rows.push(r);
  }
  return out;
}

/** What she sees, open tasks only: { total, theirs, yours }. Rob's shared tasks count only where his tasks are not hidden. */
export function seesCount(model) {
  if (!model) return { total: 0, theirs: 0, yours: 0 };
  const hidden = new Set(model.businesses.filter(b => b.hideRob).map(b => b.id));
  const open = model.rows.filter(r => !r.done);
  const theirs = open.filter(r => r.client).length;
  const yours = open.filter(r => !r.client && r.share && !hidden.has(r.bizId)).length;
  return { total: theirs + yours, theirs, yours };
}

/** The filter sheet's groups: Business only with more than one, Whose, Show done; each option with its count. */
export function ptFilterGroups(model, rows) {
  const groups = [];
  if (model?.hasMany) groups.push({ id: 'biz', label: 'Business', options: model.businesses.map(b => ({ id: b.id, label: b.name, count: rows.filter(r => r.bizId === b.id && !r.done).length })) });
  groups.push({ id: 'whose', label: 'Whose', options: [{ id: 'theirs', label: 'Theirs', count: rows.filter(r => r.who === 'theirs' && !r.done).length }, { id: 'mine', label: 'Mine', count: rows.filter(r => r.who === 'mine' && !r.done).length }] });
  groups.push({ id: 'done', label: 'Show done', options: [{ id: 'show', label: 'Done tasks', count: rows.filter(r => r.done).length }] });
  return groups;
}

/* ---- The writes: each answers the set the record's own patch helper sends, or null when it is not one this page makes ---- */

const itemOf = (record, taskId) => { for (const l of normalizeChecklists(record?.checklists || [])) { const it = l.items.find(x => x.id === taskId); if (it) return it; } return null; };

/** Put a task on the portal as theirs or mine, or take it off ('off'): the two flags, nothing else on the task. */
export function whoPatch(record, taskId, who, ctx = {}) {
  const flags = WHO_FLAGS[who];
  if (!flags || !itemOf(record, taskId)) return null;
  return checklistsPatch(record, patchTask(record.checklists || [], taskId, flags), ctx);
}
/** Hide from portal: both flags false. */
export const hidePatch = (record, taskId, ctx = {}) => whoPatch(record, taskId, 'off', ctx);

/** Whether Rob may tick a task from this page: his own (not marked for her). Hers stay read only here. */
export const canTick = (row) => !!row && !row.client;
/** Rob's tick on one of his tasks (completePatch, the one done write); null for a task that is hers. */
export function tickPatch(record, taskId, done, ctx = {}, now = Date.now()) {
  const it = itemOf(record, taskId);
  if (!it || it.client) return null;
  return completePatch(record, taskId, done, ctx, now);
}

/**
 * A new portal task on a business's lead: { set, taskId } or { error }. It lands on the checklist with the stable id portal
 * (named Portal, made once and found by its id afterwards) through addTask, with the flags of who does it, the due instant when
 * one is given. error: 'text' (nothing to do), 'who', 'lists' (ten checklists already, none of them Portal), 'full' (fifty tasks).
 */
export function newPortalTaskPatch(record, { text = '', who = 'theirs', due = '' } = {}, ctx = {}, id = uid()) {
  const words = oneLine(text).slice(0, PORTAL_TASK_MAX);
  if (!words) return { error: 'text' };
  if (who !== 'theirs' && who !== 'mine') return { error: 'who' };
  let lists = normalizeChecklists(record?.checklists || []);
  /* Found by its id; a record whose Portal list the door made earlier (by name, with its own id: forms.js, portal-public.js) keeps
     that one list, so there is never a second list named Portal. */
  const has = lists.find(l => l.id === PORTAL_LIST_ID) || lists.find(l => l.name === PORTAL_LIST_NAME);
  if (!has && lists.length >= MAX_LISTS) return { error: 'lists' };
  if (has && has.items.length >= MAX_ITEMS) return { error: 'full' };
  if (!has) lists = [...lists, { id: PORTAL_LIST_ID, name: PORTAL_LIST_NAME, templateId: '', items: [] }];
  const next = addTask(lists, has ? has.id : PORTAL_LIST_ID, { id, text: words, due: String(due || ''), source: 'manual', ...WHO_FLAGS[who] });
  return { set: checklistsPatch(record, next, ctx), taskId: id };
}

/* ---- The mini preview: her Tasks block's data for one business, the shape the portal door's tasksOf answers ---- */

const dayOf = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '');
/** { mine, rob, showRob } for one business on the model, read off the same rows the page shows, so a switch moves it at once. */
export function previewTasks(model, bizId) {
  if (!model) return { mine: [], rob: [], showRob: true };
  const biz = model.businesses.find(b => b.id === bizId) || model.businesses[0];
  if (!biz) return { mine: [], rob: [], showRob: true };
  const showRob = !biz.hideRob;
  const owners = new Map(model.owners.map(o => [o.key, o]));
  const mine = []; const rob = [];
  for (const r of model.rows.filter(x => x.bizId === biz.id)) {
    const o = owners.get(r.ownerKey);
    const addedBy = r.fromClient ? 'client' : '';
    if (r.client) mine.push({ listId: r.listId, itemId: r.id, project: o?.kind === 'project' ? o.id : '', text: r.text.slice(0, 200), done: r.done, due: dayOf(r.due), owner: o?.kind === 'project' ? o.name : '', addedBy });
    else if (r.share && showRob) rob.push({ id: r.id, text: r.text.slice(0, 200), state: r.done ? 'done' : r.pinned ? 'progress' : 'next', addedBy });
  }
  return { mine: mine.slice(0, 50), rob: rob.slice(0, 30), showRob };
}

/** The record row's count ("On their portal n"): the open tasks marked for her or shared by Rob on this record and its open
 *  projects, the records the portal door reads for this business. */
export function onPortalCount(lead, projects) {
  if (!lead) return 0;
  const recs = [lead, ...clientProjects(lead, projects).filter(p => p.stage !== 'delivered')];
  return recs.reduce((n, rec) => n + normalizeChecklists(rec?.checklists || []).reduce((m, l) => m + l.items.filter(it => it.text && !it.done && (it.client || it.share)).length, 0), 0);
}
