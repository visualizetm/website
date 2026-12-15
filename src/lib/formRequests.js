import { REQUEST_STATUSES, REQUEST_STATUS_LABEL, PRIORITIES, PRIORITY_LABEL } from '../shared/formFields.js';

/* Custom forms, the Requests screens' pure half (docs/FORMS-CONTRACT.md; the screens are src/components/forms/Request*.jsx).
 * A request row is what formsApi.requests answers: { ...request, responseId, formId, formTitle, leadId, business, firstName,
 * submittedAt }. Views (Less Clutter): Open (everything not done), All and Done, each with its count; a search looks across
 * every view (title, page, text, business, the form); the Filter sheet holds priority, status and, on every client's list, the
 * client. Order: Urgent first, then Soon, then Whenever, the oldest waiting first inside each; Done is newest done first.
 * scripts/form-prompt-test.mjs asserts it. */

export const REQUEST_VIEWS = [{ id: 'open', label: 'Open' }, { id: 'all', label: 'All' }, { id: 'done', label: 'Done' }];
export const REQUEST_VIEW_IDS = REQUEST_VIEWS.map(v => v.id);
/** The pill tone of each status (the kit's status tones). */
export const REQUEST_TONE = { new: 'new', working: 'progress', need_info: 'callback', done: 'booked' };

export const isOpenRequest = (r) => (r?.status || 'new') !== 'done';
export const statusOfRequest = (r) => (REQUEST_STATUSES.includes(r?.status) ? r.status : 'new');
export const priorityOfRequest = (r) => (PRIORITIES.includes(r?.priority) ? r.priority : 'normal');
export const statusLabel = (r) => REQUEST_STATUS_LABEL[statusOfRequest(r)];
export const priorityLabel = (r) => PRIORITY_LABEL[priorityOfRequest(r)];

export const inView = (r, view) => (view === 'done' ? !isOpenRequest(r) : view === 'open' ? isOpenRequest(r) : true);
/** { open, all, done } */
export function viewCounts(rows = []) {
  const all = rows.length; const open = rows.filter(isOpenRequest).length;
  return { open, all, done: all - open };
}

const fold = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
/** A search over the title, the page, what they wrote, the business and the form's title. Every word must match. */
export function matchRequest(r, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([r?.title, r?.page, r?.text, r?.business, r?.formTitle].join(' '));
  return words.every(w => hay.includes(w));
}

const RANK = { high: 0, normal: 1, low: 2 };
const at = (v) => { const t = Date.parse(v || ''); return Number.isNaN(t) ? 0 : t; };
/** Open first (Urgent, Soon, Whenever, the oldest first inside each), then done (newest done first). A copy. */
export function sortRequests(rows = []) {
  return [...rows].sort((a, b) => {
    const oa = isOpenRequest(a); const ob = isOpenRequest(b);
    if (oa !== ob) return oa ? -1 : 1;
    if (!oa) return (at(b.doneAt || b.updatedAt) - at(a.doneAt || a.updatedAt)) || String(a.id).localeCompare(String(b.id));
    return (RANK[priorityOfRequest(a)] - RANK[priorityOfRequest(b)]) || (at(a.createdAt || a.submittedAt) - at(b.createdAt || b.submittedAt)) || String(a.id).localeCompare(String(b.id));
  });
}

/** The rows a list shows: the view, the search, the Filter sheet's choices ('' is every). Sorted. */
export function filterRequests(rows = [], { view = 'open', q = '', priority = '', status = '', leadId = '' } = {}) {
  return sortRequests(rows.filter(r => inView(r, view) && matchRequest(r, q) && (!priority || priorityOfRequest(r) === priority)
    && (!status || statusOfRequest(r) === status) && (!leadId || String(r.leadId) === String(leadId))));
}

/** The Filter sheet's groups, counted over the rows of the view on screen. The Client group only on every client's list with more than one. */
export function requestFilterGroups(rows = [], { view = 'open', forClient = false } = {}) {
  const inV = rows.filter(r => inView(r, view));
  const statuses = REQUEST_STATUSES.filter(s => (view === 'open' ? s !== 'done' : view === 'done' ? s === 'done' : true));
  const groups = [
    { id: 'priority', label: 'Priority', single: true, base: '', options: [{ id: '', label: 'Every priority', count: inV.length }, ...['high', 'normal', 'low'].map(p => ({ id: p, label: PRIORITY_LABEL[p], count: inV.filter(r => priorityOfRequest(r) === p).length }))] },
  ];
  if (statuses.length > 1) groups.push({ id: 'status', label: 'Status', single: true, base: '', options: [{ id: '', label: 'Every status', count: inV.length }, ...statuses.map(s => ({ id: s, label: REQUEST_STATUS_LABEL[s], count: inV.filter(r => statusOfRequest(r) === s).length }))] });
  if (!forClient) {
    const names = new Map();
    for (const r of inV) if (!names.has(String(r.leadId))) names.set(String(r.leadId), r.business || 'Client');
    if (names.size > 1) groups.push({ id: 'client', label: 'Client', single: true, base: '', options: [{ id: '', label: 'Every client' }, ...[...names].map(([id, label]) => ({ id, label, count: inV.filter(r => String(r.leadId) === id).length })).sort((a, b) => a.label.localeCompare(b.label))] });
  }
  return groups;
}
/** The names of the filters that are on, for NoResults. */
export function filterNames({ priority = '', status = '', leadId = '' } = {}, rows = []) {
  return [priority ? PRIORITY_LABEL[priority] : '', status ? REQUEST_STATUS_LABEL[status] : '', leadId ? (rows.find(r => String(r.leadId) === String(leadId))?.business || 'One client') : ''].filter(Boolean);
}

/** The small line over a row's title: the client (every client's list only), the page, the form. */
export const rowMeta = (r, { forClient = false } = {}) => [forClient ? '' : r?.business, r?.page, r?.formTitle].map(s => String(s || '').trim()).filter(Boolean).join(' · ');
/** A row's title, never blank. */
export const requestTitleOf = (r) => String(r?.title || '').trim() || String(r?.page || '').trim() || 'A change';
/** Who Rob is asking: the client's first name, else the business, else "them". */
export const askName = (r, lead) => String(r?.firstName || '').trim() || String(lead?.askFor || '').trim().split(/[\s,]+/)[0] || String(r?.business || lead?.business || '').trim() || 'them';
/** "Ask Maria" */
export const askLabel = (name) => `Ask ${name}`;
/** A request that came back with an answer to Rob's question. */
export const hasAnswer = (r) => !!String(r?.answer || '').trim();

/** The meta line: "3 open, 1 waiting on Maria" or "No open requests, 4 done". No name (every client's list): "a client" or "clients". */
export function metaLine(rows = [], name = '') {
  const c = viewCounts(rows);
  const waiting = rows.filter(r => statusOfRequest(r) === 'need_info').length;
  const head = c.open ? `${c.open} open` : 'No open requests';
  const who = name || (waiting === 1 ? 'a client' : 'clients');
  const tail = waiting ? `${waiting} waiting on ${who}` : c.done ? `${c.done} done` : '';
  return tail ? `${head}, ${tail}` : head;
}

/** The Open requests card on the record: { open, waiting, line, sub } or null when the client never sent one (the card renders nothing then). */
export function openCardOf(rows = [], firstName = '') {
  if (!rows.length) return null;
  const open = rows.filter(isOpenRequest).length;
  const waiting = rows.filter(r => statusOfRequest(r) === 'need_info').length;
  const name = String(firstName || '').trim() || 'them';
  return {
    open, waiting,
    line: open ? `${open} open ${open === 1 ? 'request' : 'requests'}` : 'No open requests',
    sub: waiting ? `${waiting} waiting on ${name}` : open ? 'Nothing waiting on them' : `${rows.length} done`,
  };
}

/** A file a client sent: an image draws as a thumbnail, anything else is a link. By the path's extension or Cloudinary's image path. */
export const isImageUrl = (u) => /\.(png|jpe?g|gif|webp|avif|heic|svg)(\?|#|$)/i.test(String(u || '')) || /res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(String(u || ''));
/** The file's last path part, for a link's words. */
export const fileName = (u) => { const s = String(u || '').split(/[?#]/)[0]; const p = s.split('/').filter(Boolean).pop() || 'File'; try { return decodeURIComponent(p); } catch { return p; } };

/** The four status buttons, in order, with their labels. */
export const STATUS_BUTTONS = REQUEST_STATUSES.map(id => ({ id, label: REQUEST_STATUS_LABEL[id] }));

/** The request with a new status applied locally, after the server said yes. */
export function withStatus(r, status, { question = '', now = Date.now() } = {}) {
  const iso = new Date(now).toISOString();
  return { ...r, status, updatedAt: iso, ...(status === 'need_info' ? { question, askedAt: iso, answer: '', answeredAt: '' } : {}), doneAt: status === 'done' ? (r.doneAt || iso) : '' };
}

/** Does the loaded lead still hold the request's task? (Done goes through completePatch only then.) */
export const leadHasTask = (lead, taskId) => !!taskId && (lead?.checklists || []).some(l => (l.items || []).some(t => t.id === taskId));

/** The copy of every Requests state (the screen addresses Rob). */
export const REQUESTS_COPY = {
  emptyClient: { title: 'No requests yet', description: 'When they send a change form, each change lands here as a request with its task.' },
  emptyAll: { title: 'No requests yet', description: 'Changes your clients send through a form land here, one row each.' },
  noClient: { title: 'This client is not here', description: 'They may have been deleted.' },
  error: { title: 'Requests did not load', description: 'Nothing was lost. Try again.' },
};
