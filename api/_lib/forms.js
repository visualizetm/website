/* Custom forms, the server's half (custom forms job, milestone 1; docs/FORMS-CONTRACT.md). The admin route (api/_routes/forms.js),
 * the client door (api/_routes/portal-public.js, form_*), the lead PATCH's task sync and the reminders cron all go through here.
 *
 * The rules that hold: the schema is api/_lib/formFields.js (sanitizeForm, sanitizeAnswers, requestsFromAnswers) and nothing
 * else; a change request is always a task in the lead's Requests list (addTask), and the two stay in step both ways; a collect
 * form never makes a request and never uses a round; nothing here sends an email or a text; every push goes through
 * formSenders, carries no answer text, and a push failure never undoes a write. */
import { ObjectId } from 'mongodb';
import { addTask, setTaskDone, normalizeChecklists } from './taskRules.js';
import { sanitizeAnswers, requestsFromAnswers, requestTaskText, requestPatch, requestReply, clientRequest, REQUESTS_LIST, roundLine, prefillFor, answeredCount } from './formFields.js';
import { safeUrl } from './url.js';
import { zoneDayKey, zoneDateAt } from './zone.js';
import { EXTRA_ROUND, extraRoundFee } from './pricing.js';
import { newestActiveProject, revisionsUsed, revisionsMax, isWebProject } from './portalModules.js';
import { sendPush, sendClientPush } from './notify.js';
import { adminOrigin } from './config.js';
import { CLIENT_APP_BASE } from './portalModules.js';
import { accountLead, shownBusinesses } from './portalAccount.js';
import { appBase, deviceLeadId } from './clientDevices.js';
import { layoutOf, sanitizeMain } from './portalBlocks.js';
import { writeLists, asRead, NOT_SAVED } from './listWrite.js';
import { NOT_TEST, testStamp } from './testClient.js';

/* Swappable so a test can watch every push; nothing else sends from here. */
export const formSenders = { rob: sendPush, client: sendClientPush };

/** One push to a client about this business. It opens that business's own page (/b/<id> for a linked one), and it goes nowhere
 *  while Rob keeps the business hidden from them: what it would open is not theirs to see yet. `path` may be a function of the
 *  lead: a portal Rob built has no Project page of its own, so what lives there is on Needs you. `inside` says the path is a page
 *  only a business has: with two or more shown, the top of the app is All businesses, so the home's own page is under /b/ too. */
export async function tellClient(db, leadId, path, message, { inside = false } = {}) {
  const _id = idOf(leadId);
  const lead = _id ? await db.collection('call_leads').findOne({ _id, deleted: { $ne: true } }, { projection: { _id: 1, 'portal.homeId': 1, 'portal.shown': 1, 'portal.layout': 1, 'portal.businesses': 1 } }) : null;
  if (!lead || !deviceLeadId(lead)) return null;
  const at = appBase(lead) || (inside && (await shownBusinesses(db, lead, PLACE_PROJECTION)).length > 1 ? `/b/${encodeURIComponent(String(lead._id))}` : '');
  return formSenders.client(db, String(lead._id), { ...message, url: `${CLIENT_APP_BASE}${at}${typeof path === 'function' ? path(lead) : path}` });
}

export const RESPONSES_PER_FORM = 200;
export const oid = (v) => { if (v instanceof ObjectId) return v; try { return new ObjectId(String(v)); } catch { return null; } };
/** A lead or form id as stored: an ObjectId when it reads as one, else the string (tests and older records). */
export const idOf = (v) => { const s = String(v ?? '').trim(); if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) return null; return /^[0-9a-f]{24}$/i.test(s) ? oid(s) : s; };
const business = (lead) => String(lead?.business || lead?.askFor || 'A client').slice(0, 80);
export const firstNameOf = (lead) => String(lead?.askFor || lead?.contactName || '').trim().split(/\s+/)[0] || '';
const today5 = () => new Date(zoneDateAt(zoneDayKey(Date.now()), 17, 0)).toISOString();

/* Uploads: only the studio's own Cloudinary cloud, the path site_change already uses. */
const cloudName = () => String(process.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
export const ownUpload = (u) => { const v = safeUrl(u, 600); const cloud = cloudName(); if (!/^https:\/\/res\.cloudinary\.com\//i.test(v)) return ''; if (cloud && !v.startsWith(`https://res.cloudinary.com/${cloud}/`)) return ''; return v; };
export const ANSWER_CHECK = { url: (v) => safeUrl(v, 600), file: ownUpload };

/* Placed forms (inline forms job, docs/FORMS-CONTRACT.md "Placed in her app"): a form a block on her portal refers to is open to
 * her, the same as a sent one. Placing is not sending: no sentAt, no status change, no push, no email; the form stays a draft in
 * the database and only what she reads says sent. The layouts read are the account's shown businesses' (the home's own, a linked
 * lead's only while its homeId is the home and shown is true, accountLead's rule) and, with two or more shown, the Main
 * portal's; the form must be one of those businesses' own. A form block or a form button is a reference. */
const PLACE_PROJECTION = { _id: 1, portal: 1 };
const formRefs = (layout) => (Array.isArray(layout?.tabs) ? layout.tabs : []).flatMap(t => (Array.isArray(t?.blocks) ? t.blocks : []).filter(b => b && b.ref && (b.type === 'form' || (b.type === 'button' && b.action === 'form'))).map(b => String(b.ref)));
/** The form ids the account's shown layouts place, for this lead; empty when the lead is not a shown business of its account. */
export async function placedFormIds(db, lead) {
  const out = new Set();
  if (!lead?._id) return out;
  const L = db.collection('call_leads');
  const me = lead.portal !== undefined ? lead : await L.findOne({ _id: lead._id, deleted: { $ne: true } }, { projection: PLACE_PROJECTION });
  if (!me) return out;
  const homeId = String(me.portal?.homeId || '');
  const home = homeId && homeId !== String(me._id) ? await L.findOne({ _id: idOf(homeId), deleted: { $ne: true } }, { projection: PLACE_PROJECTION }) : me;
  if (!home || !(await accountLead(db, home, String(me._id), PLACE_PROJECTION))) return out;
  const shown = await shownBusinesses(db, home, PLACE_PROJECTION);
  for (const b of shown) { const lay = layoutOf(b); if (lay.custom) formRefs(lay).forEach(id => out.add(id)); }
  if (shown.length >= 2) formRefs(sanitizeMain(home.portal?.main).layout).forEach(id => out.add(id));
  return out;
}
/** The one rule for what form a client may open (every form read and write on her door, her Home's lists, Main's Needs you, and
 *  Rob's placed flag): this lead's own form, not deleted and not closed, that went out (sent or answered) or is placed in her
 *  app. `placed` is placedFormIds(db, lead) when a caller already has it (a list), else it is read here. */
export async function formOpenToClient(db, lead, form, placed = null) {
  if (!form || !lead?._id || form.deleted === true || String(form.leadId) !== String(lead._id)) return false;
  if (form.status === 'sent' || form.status === 'answered') return true;
  if (form.status === 'closed') return false;
  return (placed || await placedFormIds(db, lead)).has(String(form._id));
}
/** What she reads of an open form's status: a placed draft is waiting on her, so it reads sent. */
export const asClientForm = (f) => (f && f.status !== 'sent' && f.status !== 'answered' && f.status !== 'closed' ? { ...f, status: 'sent', placed: true } : f);
/** This lead's open forms, newest sent first then the placed drafts, each through formOpenToClient and read as she sees it. */
export async function openFormsOf(db, lead, { answered = true, projection = null, limit = 20 } = {}) {
  const col = db.collection('forms');
  const proj = projection ? { ...projection, leadId: 1, status: 1, deleted: 1 } : null;
  const find = (filter, n) => { const c = col.find(filter); return (proj ? c.project(proj) : c).sort({ sentAt: -1 }).limit(n).toArray(); };
  const placed = await placedFormIds(db, lead);
  const ids = [...placed].map(idOf).filter(Boolean);
  const [went, drafts] = await Promise.all([
    find({ leadId: String(lead._id), deleted: { $ne: true }, status: { $in: answered ? ['sent', 'answered'] : ['sent'] } }, limit),
    ids.length ? find({ _id: { $in: ids }, leadId: String(lead._id), deleted: { $ne: true }, status: { $nin: ['sent', 'answered', 'closed'] } }, limit) : [],
  ]);
  const out = [];
  for (const f of [...went, ...drafts]) if (await formOpenToClient(db, lead, f, placed)) out.push(asClientForm(f));
  return out;
}

/** What a client may read of a form. */
export const clientForm = (f) => ({ id: String(f._id), title: f.title, intro: f.intro || '', mode: f.mode, kind: f.kind === 'ask' ? 'ask' : '', usesRound: !!f.usesRound, allowRepeat: !!f.allowRepeat, dueAt: f.dueAt || '', fields: Array.isArray(f.fields) ? f.fields : [], status: f.status });
/* Portal asks job: a collect form she sent shows on her Home as Look over your answers for two weeks after. */
export const SENT_SHOWN_MS = 14 * 24 * 60 * 60 * 1000;
/** Her newest sent answers on one form, or null. */
const sentRow = (db, form, lead) => db.collection('form_responses').find({ formId: String(form._id), leadId: String(lead._id), draft: { $ne: true }, via: { $ne: 'link' } }).sort({ submittedAt: -1 }).limit(1).toArray().then(r => r[0] || null);

/** The pages a change can name: the web project's deliverables, else the site link's pages, else none (free text). */
export function pagesFor(lead, projects, named = []) {
  const web = (Array.isArray(projects) ? projects : []).filter(p => !p.archived && isWebProject(p));
  const labels = [...new Set(web.flatMap(p => (Array.isArray(p.deliverables) ? p.deliverables : []).map(d => String(d?.label || '').trim()).filter(Boolean)))].slice(0, 20);
  if (labels.length) return labels;
  if (!(lead?.links?.website || lead?.showcase?.website?.url)) return [];
  /* The record keeps no crawl of the site (the door fetches nothing outside): the site's pages are the two every site has and
     the pages this client has already named on an earlier change. */
  const seen = (Array.isArray(named) ? named : []).map(x => String(x || '').trim()).filter(x => x && x.length <= 60);
  return [...new Set(['Home page', 'Whole site', ...seen])].slice(0, 20);
}
/** The pages this client has named on earlier changes, newest first. */
const namedPages = async (db, lead) => {
  const rows = await db.collection('form_responses').find({ leadId: String(lead._id), draft: { $ne: true } }).sort({ submittedAt: -1 }).limit(50).toArray();
  return rows.flatMap(r => (Array.isArray(r.requests) ? r.requests : []).map(q => q.page));
};
/** The facts a form may prefill from: { business, hours, colors, contact }. */
export const factsOf = (lead) => ({
  business: String(lead?.business || ''),
  hours: String(lead?.portal?.hours || lead?.hours || ''),
  colors: String(lead?.brand?.primary || (Array.isArray(lead?.brand?.colors) ? lead.brand.colors[0] : '') || ''),
  contact: String(lead?.address || lead?.phone || lead?.email || ''),
});
/** The round a change form would use: { used, max, price, line, over }. */
export function roundFor(projects, lead, form) {
  if (!form || form.mode !== 'change' || !form.usesRound) return null;
  const p = newestActiveProject(lead, projects);
  if (!p) return null;
  const used = revisionsUsed(p); const max = revisionsMax(p);
  const price = extraRoundFee(isWebProject(p) ? 'web' : 'design') || EXTRA_ROUND.design;
  return { projectId: String(p._id), used, max, price, over: max > 0 && used + 1 > max, line: roundLine({ used, max, price }) };
}

const PROJ = { leadId: 1, name: 1, kind: 1, packageId: 1, stage: 1, archived: 1, createdAt: 1, deliverables: 1, revisions: 1 };
const projectsOf = (db, lead) => db.collection('projects').find({ leadId: String(lead._id) }).project(PROJ).limit(50).toArray();

/** form_get's answer for one form: the form, the client's saved draft, the prefill, the pages and the round. */
export async function formView(db, lead, form, { preview = false } = {}) {
  const projects = await projectsOf(db, lead);
  const draft = preview ? null : await db.collection('form_responses').findOne({ formId: String(form._id), leadId: String(lead._id), draft: true });
  /* Portal asks job: a collect form she sent opens on what she sent (Send changes), unless a draft is waiting. */
  const sent = !preview && form.mode === 'collect' && form.status === 'answered' && !form.allowRepeat ? await sentRow(db, form, lead) : null;
  return {
    form: clientForm(asClientForm(form)), draft: draft ? { groups: draft.answers || [], savedAt: draft.updatedAt || '' } : null,
    sent: sent ? { groups: sent.answers || [], submittedAt: sent.editedAt || sent.submittedAt || '', responseId: String(sent._id) } : null,
    prefill: prefillFor(form, factsOf(lead)), pages: pagesFor(lead, projects, await namedPages(db, lead)), round: roundFor(projects, lead, form),
    client: { firstName: firstNameOf(lead), business: business(lead) },
  };
}

/** The open forms and every request for this client, for the Home card and Your requests. Portal asks job: each row also says
 *  whether it is an ask (with its question, its field and her saved answer, asks first), how far along it is and its state; a
 *  collect form she sent in the last two weeks stays as Look over your answers; an answered ask leaves. */
export async function formsHome(db, lead, now = Date.now()) {
  /* Inline forms job: the open forms are formOpenToClient's (a draft placed in her app reads sent), never a status filter here. */
  const forms = await openFormsOf(db, lead);
  const drafts = await db.collection('form_responses').find({ leadId: String(lead._id), draft: true }).project({ formId: 1, answers: 1 }).toArray();
  const draftOf = new Map(drafts.map(d => [String(d.formId), d]));
  const rows = await db.collection('form_responses').find({ leadId: String(lead._id), draft: { $ne: true } }).sort({ submittedAt: -1 }).limit(100).toArray();
  const sentOf = new Map(); for (const r of rows) if (r.via !== 'link' && !sentOf.has(String(r.formId))) sentOf.set(String(r.formId), r);
  const recentSent = (f) => f.mode === 'collect' && f.kind !== 'ask' && !f.allowRepeat && f.status === 'answered' && now - (Date.parse(f.answeredAt || '') || 0) < SENT_SHOWN_MS;
  const open = forms.filter(f => (f.kind === 'ask' ? f.status === 'sent' : f.status === 'sent' || (f.allowRepeat && f.status === 'answered') || recentSent(f)));
  const ordered = [...open.filter(f => f.kind === 'ask'), ...open.filter(f => f.kind !== 'ask')];
  const rowOf = (f) => {
    const d = draftOf.get(String(f._id)); const sentNow = recentSent(f);
    const groups = d ? d.answers : sentNow ? sentOf.get(String(f._id))?.answers : [];
    const ask = f.kind === 'ask'; const field = ask && Array.isArray(f.fields) ? f.fields[0] : null;
    const answer = ask && field && Array.isArray(groups) && typeof groups[0]?.[field.id] === 'string' ? groups[0][field.id] : '';
    return { ...answeredCount(f, groups || []), kind: ask ? 'ask' : '', question: field ? String(field.label || '') : '', fieldId: field ? String(field.id) : '', answer, state: sentNow ? 'sent' : d ? 'progress' : 'new' };
  };
  return {
    forms: ordered.map(f => ({ id: String(f._id), title: f.title, intro: f.intro || '', mode: f.mode, dueAt: f.status === 'answered' ? '' : (f.dueAt || ''), status: f.status, hasDraft: draftOf.has(String(f._id)), ...rowOf(f) })),
    requests: rows.flatMap(r => (Array.isArray(r.requests) ? r.requests : []).map(q => ({ ...clientRequest(q), responseId: String(r._id), formTitle: r.formTitle || '' }))),
  };
}

/** Save and finish later: one draft per form and client, answers loosely cleaned. */
export async function saveDraft(db, lead, form, groups, now = Date.now()) {
  const { groups: clean } = sanitizeAnswers(form, groups, { strict: false, check: ANSWER_CHECK });
  const at = new Date(now).toISOString();
  const col = db.collection('form_responses');
  const had = await col.findOne({ formId: String(form._id), leadId: String(lead._id), draft: true });
  if (had) await col.updateOne({ _id: had._id, draft: true }, { $set: { answers: clean, updatedAt: at } }); // never over answers sent a moment ago
  else await col.insertOne({ formId: String(form._id), leadId: String(lead._id), formTitle: form.title, mode: form.mode, answers: clean, draft: true, submittedAt: '', roundUsed: null, requests: [], ...await testStamp(db, lead._id), createdAt: at, updatedAt: at });
  return { groups: clean, savedAt: at };
}

/** Is a send of this form being written right now? One send holds it fifteen seconds at most (it takes well under one), so a send
 *  that died half way lets go by itself. The door asks before a save and a send: nobody knows yet whether that one was stored. */
export const sendIsOut = (form, now = Date.now()) => !form.allowRepeat && now - (Date.parse(form.sendingAt || '') || 0) < 15e3;
/** A send: { ok, status, error, missing, requests, line }. Change mode writes the requests and their tasks in one lead write,
 *  and the round on the project in one project write; collect mode writes one Read answers task and nothing else.
 *  A form taken once is claimed before anything else is written (sendingAt), so two phones sending at the same moment are one send and
 *  the other is told I have it. The tasks are saved next: when they are not, the form is given back and she is told nothing was saved.
 *  It turns answered only once her answers are stored: a send that dies half way leaves it hers to send again a moment later. */
export async function submitForm(db, lead, form, groups, now = Date.now(), { resend = false } = {}) {
  const a = sanitizeAnswers(form, groups, { strict: true, check: ANSWER_CHECK });
  if (!a.ok) return { ok: false, status: 400, error: 'answer the questions marked required', missing: a.missing };
  const at = new Date(now).toISOString();
  /* Portal asks job, Send changes: her changes land on the response she sent, $set only, no second Read answers task; one push to
     me with no answer text. The door allows it only on a collect form that is answered and not repeatable. */
  if (resend) {
    const had = await sentRow(db, form, lead);
    if (had) {
      await db.collection('form_responses').updateOne({ _id: had._id }, { $set: { answers: a.groups, editedAt: at, updatedAt: at } });
      try { await formSenders.rob(db, { title: `${business(lead)} changed their answers`.slice(0, 120), body: 'Open the record to read them.', url: `${adminOrigin()}/clients/${encodeURIComponent(String(lead._id))}/responses`, category: 'client', test: lead.isTest === true }); } catch { /* the answers are stored */ }
      return { ok: true, responseId: String(had._id), requests: [], extraRound: false, line: 'Thanks. I have your changes.' };
    }
  }
  const leadId = String(lead._id);
  const forms = db.collection('forms');
  const once = !form.allowRepeat;
  if (once) {
    const mine = await forms.updateOne({ _id: form._id, status: { $ne: 'answered' }, ...asRead(form, ['sendingAt']) }, { $set: { sendingAt: at } });
    if (!mine?.matchedCount) return { ok: false, status: 409, error: 'I already have your answers. Message me to change one.' };
  }
  const giveBack = async () => { try { if (once) await forms.updateOne({ _id: form._id }, { $set: { sendingAt: '' } }); } catch { /* it lets go by itself (sendIsOut) */ } };
  try {
    const r = await writeSend(db, lead, form, a.groups, now, at, leadId);
    if (!r.ok) await giveBack();
    return r;
  } catch (e) { await giveBack(); throw e; }
}
async function writeSend(db, lead, form, groups, now, at, leadId) {
  let requests = requestsFromAnswers(form, groups, { now, makeId: (p) => `${p}${now.toString(36)}${Math.random().toString(36).slice(2, 7)}` });
  let roundUsed = null; let extra = false; let round = null; let p = null;
  const tasks = [];
  if (form.mode === 'change') {
    requests = requests.map(r => { const taskId = `fr${r.id.slice(1)}`.slice(0, 24); tasks.push({ id: taskId, text: requestTaskText(r, business(lead)), note: r.text.slice(0, 300), url: r.files[0] || '', due: today5(), source: 'manual', listName: REQUESTS_LIST }); return { ...r, taskId }; });
    if (form.usesRound) {
      const projects = await projectsOf(db, lead);
      round = roundFor(projects, lead, form);
      if (round) { p = projects.find(x => String(x._id) === round.projectId); extra = round.over; roundUsed = round.used + 1; }
    }
  } else {
    tasks.push({ text: `Read ${form.title} answers`.slice(0, 300), due: today5(), source: 'manual', listName: 'Portal' });
  }
  const add = (lists, t) => addTask(lists, lists.find(l => l.name === t.listName)?.id || '', t);
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => ({ $set: { checklists: tasks.reduce(add, normalizeChecklists(doc.checklists || [])), 'portal.lastAnswerAt': at, updatedAt: new Date(now) } }));
  if (!saved.ok) return { ok: false, status: 503, error: NOT_SAVED };
  if (round) {
    const log = [...(Array.isArray(p.revisions?.log) ? p.revisions.log : []), { at, note: `Form: ${form.title}`.slice(0, 600), extra }].slice(-50);
    await db.collection('projects').updateOne({ _id: p._id }, { $set: { 'revisions.used': round.used + (extra ? 0 : 1), 'revisions.log': log, 'revisions.max': round.max, updatedAt: new Date(now) } });
  }
  const col = db.collection('form_responses');
  const doc = { formId: String(form._id), leadId, formTitle: form.title, mode: form.mode, answers: groups, draft: false, submittedAt: at, roundUsed, extraRound: extra, requests, ...await testStamp(db, leadId), updatedAt: at };
  /* $set only: a saved draft becomes the sent row; with none, a new row. */
  const had = await col.findOne({ formId: String(form._id), leadId, draft: true });
  let responseId;
  if (had) { await col.updateOne({ _id: had._id }, { $set: doc }); responseId = String(had._id); }
  else { const ins = await col.insertOne({ ...doc, createdAt: at }); responseId = String(ins.insertedId); }
  await db.collection('forms').updateOne({ _id: form._id }, { $set: { status: 'answered', answeredAt: at, updatedAt: at, ...(form.allowRepeat ? {} : { sendingAt: '' }) } });
  const n = requests.length;
  const title = form.mode === 'change' ? `${n} ${n === 1 ? 'change' : 'changes'} from ${business(lead)}` : `${business(lead)} answered ${form.title}`.slice(0, 120);
  try { await formSenders.rob(db, { title, body: extra ? 'An extra round. Open the record to read them.' : 'Open the record to read them.', url: `${adminOrigin()}/clients/${encodeURIComponent(leadId)}/requests`, category: 'client', test: lead.isTest === true }); } catch { /* the answers are stored */ }
  return { ok: true, responseId, requests: requests.map(clientRequest), extraRound: extra, line: form.mode === 'change' ? "Got it. I'll start on your changes." : 'Thanks. I have what I need.' };
}

/** One request on one response, found by ids. */
export async function findRequest(db, responseId, requestId) {
  const _id = idOf(responseId);
  if (!_id) return null;
  const r = await db.collection('form_responses').findOne({ _id, draft: { $ne: true } });
  const q = r && (r.requests || []).find(x => x.id === String(requestId || ''));
  return q ? { response: r, request: q } : null;
}
async function writeRequest(db, response, request) {
  const list = (response.requests || []).map(x => (x.id === request.id ? request : x));
  await db.collection('form_responses').updateOne({ _id: response._id }, { $set: { requests: list, updatedAt: new Date().toISOString() } });
  return list;
}
/** Rob's status change (the admin route). Done also finishes the task, and the task goes first: when it cannot be saved neither is
 *  the status, so the two never part. Need more info pushes the client once, with no text. */
export async function setRequestStatus(db, responseId, requestId, body, now = Date.now()) {
  const hit = await findRequest(db, responseId, requestId);
  if (!hit) return { ok: false, status: 404, error: 'not found' };
  const next = requestPatch(hit.request, body, now);
  if (!next) return { ok: false, status: 400, error: body?.status === 'need_info' ? 'ask a question' : 'unknown status' };
  if (next.taskId) {
    const isDone = next.status === 'done';
    const saved = await writeLists(db.collection('call_leads'), idOf(hit.response.leadId), (doc) => {
      const task = normalizeChecklists(doc.checklists).flatMap(l => l.items).find(t => t.id === next.taskId);
      return task && task.done !== isDone ? { $set: { checklists: setTaskDone(doc.checklists, next.taskId, isDone, now), updatedAt: new Date(now) } } : { stop: 'nothing to move' };
    });
    if (!saved.ok && !saved.stop) return { ok: false, status: 503, error: NOT_SAVED };
  }
  await writeRequest(db, hit.response, next);
  if (next.status === 'need_info') { try { await tellClient(db, hit.response.leadId, (l) => (l.portal?.layout?.tabs?.length ? '/needs' : '/project'), { title: 'Rob has a question', body: 'Open the app to answer it.' }, { inside: true }); } catch { /* the question is stored */ } }
  return { ok: true, request: next };
}
/** The client's reply (the door). Back to Working on it, and one push to Rob with no text. */
export async function replyToRequest(db, lead, responseId, requestId, text, now = Date.now()) {
  const hit = await findRequest(db, responseId, requestId);
  if (!hit || String(hit.response.leadId) !== String(lead._id)) return { ok: false, status: 404, error: 'not found' };
  const next = requestReply(hit.request, text, now);
  if (!next) return { ok: false, status: 400, error: hit.request.status === 'need_info' ? 'say something' : 'that one is not waiting on you' };
  await writeRequest(db, hit.response, next);
  try { await formSenders.rob(db, { title: `${business(lead)} answered your question`, body: 'Open the request to read it.', url: `${adminOrigin()}/clients/${encodeURIComponent(String(lead._id))}/requests`, category: 'client', test: lead.isTest === true }); } catch { /* the reply is stored */ }
  return { ok: true, request: clientRequest(next) };
}

/** The other way round (the lead PATCH): a request whose task was ticked is done, one unticked is working again. */
export async function syncRequestsFromTasks(db, leadId, checklists, now = Date.now()) {
  const tasks = normalizeChecklists(checklists).flatMap(l => l.items).filter(t => t.id.startsWith('fr') || t.id.startsWith('sc'));
  if (!tasks.length) return 0;
  const done = new Map(tasks.map(t => [t.id, t.done]));
  const rows = (await db.collection('form_responses').find({ leadId: String(leadId), draft: { $ne: true } }).sort({ submittedAt: -1 }).limit(500).toArray()).filter(r => (r.requests || []).some(q => done.has(q.taskId)));
  let moved = 0;
  for (const r of rows) {
    let changed = false;
    const list = (r.requests || []).map(q => {
      if (!done.has(q.taskId)) return q;
      const isDone = done.get(q.taskId);
      if (isDone && q.status !== 'done') { changed = true; moved++; return requestPatch(q, { status: 'done' }, now); }
      if (!isDone && q.status === 'done') { changed = true; moved++; return requestPatch(q, { status: 'working' }, now); }
      return q;
    });
    if (changed) await db.collection('form_responses').updateOne({ _id: r._id }, { $set: { requests: list, updatedAt: new Date(now).toISOString() } });
  }
  return moved;
}

/** The portal's Ask for a change, as a one change response row beside the task site_change already wrote. */
export async function portalChangeRow(db, lead, { text, image, taskId }, now = Date.now()) {
  const at = new Date(now).toISOString();
  const req = { id: `r${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`, title: String(text).replace(/\s+/g, ' ').trim().slice(0, 80), page: '', priority: 'normal', text: String(text).slice(0, 2000), files: image ? [image] : [], status: 'new', question: '', answer: '', taskId: String(taskId || ''), createdAt: at, updatedAt: at, askedAt: '', answeredAt: '', doneAt: '' };
  await db.collection('form_responses').insertOne({ formId: '', leadId: String(lead._id), formTitle: 'Ask for a change', mode: 'change', source: 'portal', answers: [], draft: false, submittedAt: at, roundUsed: null, requests: [req], ...await testStamp(db, lead._id), createdAt: at, updatedAt: at });
  return req;
}

/** The due reminder (the reminders cron): the day before a form is due, from 9:00 New York, one push per form, ever. The key is
 *  the form's own dueRemindedAt, set by a write that only lands when it is not set yet. */
export async function formDueTick(db, now = Date.now()) {
  const nyHour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(now)));
  if (nyHour < 9) return 0;
  const tomorrow = zoneDayKey(now + 24 * 60 * 60 * 1000);
  /* Only forms due from now to two days out, soonest first: a past due form never crowds a new one out of the limit. */
  const forms = await db.collection('forms').find({ ...NOT_TEST, status: 'sent', deleted: { $ne: true }, dueAt: { $gte: new Date(now).toISOString(), $lte: new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString() }, dueRemindedAt: { $exists: false } }).sort({ dueAt: 1 }).limit(200).toArray();
  let sent = 0;
  for (const f of forms) {
    if (!f.dueAt || zoneDayKey(Date.parse(f.dueAt)) !== tomorrow) continue;
    const claim = await db.collection('forms').updateOne({ _id: f._id, dueRemindedAt: { $exists: false } }, { $set: { dueRemindedAt: new Date(now).toISOString() } });
    if (!claim.modifiedCount) continue;
    try { if (await tellClient(db, f.leadId, `/forms/${encodeURIComponent(String(f._id))}`, { title: 'A form is due tomorrow', body: 'Open the app to finish it.' }) !== null) sent++; } catch { /* stamped; never twice */ }
  }
  return sent;
}

/** The indexes, made once per cold start. */
let indexed = false;
export async function ensureFormIndexes(db) {
  if (indexed) return; indexed = true;
  try {
    await db.collection('forms').createIndex({ leadId: 1, deleted: 1 });
    await db.collection('form_responses').createIndex({ formId: 1, leadId: 1 });
    await db.collection('form_responses').createIndex({ leadId: 1, submittedAt: -1 });
  } catch { indexed = false; }
}
