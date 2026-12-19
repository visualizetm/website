import { getDb } from '../_lib/mongo.js';
import { sanitizeForm, formFromTemplate, formTemplateOf, FORM_TEMPLATES, answeredCount, FORM_CAPS } from '../_lib/formFields.js';
import { idOf, formView, setRequestStatus, firstNameOf, ensureFormIndexes, formSenders, placedFormIds, formOpenToClient } from '../_lib/forms.js';
import { CLIENT_APP_BASE } from '../_lib/portalModules.js';
import { adminForm, shareOp, shareView } from '../_lib/formShare.js';

/* Custom forms, Rob's side (custom forms job; docs/FORMS-CONTRACT.md). Admin only (route() guards it).
 *
 *   GET    ?leadId=<id>                 { forms } one client's forms, newest first, each with its counts
 *   GET    ?id=<id>                     { form, responses } one form and every answer to it
 *   GET    ?a=requests[&leadId=<id>]    { requests } every request (one client's, or everyone's), newest first
 *   GET    ?a=preview&id=<id>           { form, draft: null, prefill, pages, round, client } what the client's door answers
 *   GET    ?a=templates                 { templates } the seven, as stored
 *   POST   { leadId, templateId?, projectId? }   { form } a draft from a template or blank
 *   PATCH  { id, set }                  { form } $set through sanitizeForm (title, intro, mode, usesRound, allowRepeat, dueAt, fields)
 *   POST   ?a=sent { id, via }          { form } the link went out (LinkSend's tap: Messages opened or the share resolved)
 *   PATCH  ?a=request { responseId, requestId, status, question? }   { request } Rob's status change
 *   PATCH  ?a=move { id, leadId }       { form } Move to another business (portal fixes, M2): a draft never sent with no answers, between
 *                                        records of the same account only; writes the new leadId and nothing else of the form
 *   PATCH  ?a=share { id, op, value? }  { form, share } Share by link (portal fixes, M3): op on, off, pinRequired, manage (Let them
 *                                        manage it), link (a new link) or pin (a new PIN, typed or minted); the PIN's digits ride back
 *                                        to Rob here and on GET ?id only, the sealed pinEnc never
 *   PATCH  ?a=seen { id }               { seen } every link response on this form marked seen (Mark all seen)
 *   DELETE { id }                       soft delete
 *   POST   ?a=ask { leadId, question }  { form } an ask (portal asks job): one long question, stored sent at once (it shows inside her
 *                                        app, no link goes anywhere), one push to the client with no text of the question
 *   GET    ?a=responses&lead=<id>       { rows, forms, businesses } every response on the account (drafts and team ones included)
 *                                        and every ask still waiting, newest first, each row through responseRow's whitelist
 *   PATCH  ?a=seen { responseId }       { seen } that one response marked seen
 *   PATCH  ?a=notify { id }             { ok, delivered } Let them know (inline forms job): one push to the client that a form is in
 *                                        their app, no text of it; only for a form placed in her app and open to her; stamps nothing
 *
 * Placed (inline forms job): a form a block on her portal refers to is open to her (formOpenToClient); the lists and GET ?id carry
 * `placed` (open to her through a block, not sent) so the CRM reads In their app. Placing never marks a form sent.
 * Nothing here sends an email or a text. The pushes are Need more info's, an ask's and Let them know's, to the client, with no text. */
const STATUS = ['draft', 'sent', 'answered', 'closed'];
const VIA = ['sms', 'share', 'email', 'copy'];
const plain = (v, max) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max + 1);
export const ASK_MAX = 600;

/* The Responses page (portal asks job): the account a lead belongs to, its home first. Only leads the home lists and that point
 * back at it; anything else is the lead alone. */
async function accountLeads(db, lead) {
  const L = db.collection('call_leads');
  const proj = { projection: { _id: 1, business: 1, askFor: 1, contactName: 1, portal: 1 } };
  const homeId = lead.portal?.homeId ? idOf(lead.portal.homeId) : null;
  const home = homeId ? await L.findOne({ _id: homeId, deleted: { $ne: true } }, proj) : lead;
  if (!home) return [lead];
  const listed = (Array.isArray(home.portal?.businesses) ? home.portal.businesses : []).map(String).filter(id => id !== String(home._id)).map(idOf).filter(Boolean).slice(0, 6);
  const others = listed.length ? await L.find({ _id: { $in: listed }, deleted: { $ne: true } }).project(proj.projection).toArray() : [];
  return [home, ...others.filter(o => String(o.portal?.homeId || '') === String(home._id))];
}
const answerValue = (v) => (Array.isArray(v) ? v.map(x => String(x)).join(', ') : String(v ?? ''));
/** One row as the page may read it: exactly these keys, the answers in field order, headings and empty answers left out. */
export function responseRow({ form, response, lead }) {
  const fields = Array.isArray(form?.fields) ? form.fields : [];
  const groups = response && Array.isArray(response.answers) ? response.answers : [];
  const answers = [];
  groups.forEach((g, gi) => fields.forEach(f => {
    if (f.type === 'heading' || !g || typeof g !== 'object') return;
    const value = answerValue(g[f.id]).slice(0, 2000);
    if (value.trim()) answers.push({ fieldId: String(f.id), label: String(f.label || ''), type: String(f.type), group: gi, value });
  }));
  const team = response?.via === 'link';
  const status = !response ? 'waiting' : response.draft ? 'progress' : 'sent';
  const at = !response ? (form.sentAt || form.updatedAt || '') : status === 'progress' ? (response.updatedAt || '') : (response.editedAt || response.submittedAt || '');
  const { answered, total } = answeredCount(form, groups);
  return {
    id: response ? String(response._id) : `ask-${String(form._id)}`, responseId: response ? String(response._id) : '', formId: String(form._id),
    title: String(form.title || response?.formTitle || ''), kind: form.kind === 'ask' ? 'ask' : 'form', mode: form.mode === 'change' ? 'change' : 'collect',
    bizId: String(lead?._id || ''), business: String(lead?.business || ''), who: team ? 'team' : 'client',
    whoName: team ? String(response.senderName || '').slice(0, 80) : firstNameOf(lead),
    status, answered, total, at: String(at), seenAt: String(response?.seenAt || ''), answers,
  };
}
const isoNow = () => new Date().toISOString();

/** Rob's placed flag per form: a form not sent that is open to her because a block on her portal refers to it. One placed read per
 *  lead on the list (at most twenty leads; a list of every client's forms beyond that reads false). */
async function placedFlags(db, forms) {
  const out = new Map();
  const leadIds = [...new Set(forms.filter(f => f.status !== 'sent' && f.status !== 'answered' && f.status !== 'closed').map(f => String(f.leadId)))].slice(0, 20);
  for (const id of leadIds) {
    const _id = idOf(id); if (!_id) continue;
    const lead = await db.collection('call_leads').findOne({ _id, deleted: { $ne: true } }, { projection: { _id: 1, portal: 1 } });
    if (!lead) continue;
    const placed = await placedFormIds(db, lead);
    for (const f of forms) if (String(f.leadId) === id && f.status !== 'sent' && f.status !== 'answered' && await formOpenToClient(db, lead, f, placed)) out.set(String(f._id), true);
  }
  return out;
}
async function counts(db, forms) {
  const placed = await placedFlags(db, forms);
  const ids = forms.map(f => String(f._id));
  const rows = ids.length ? await db.collection('form_responses').find({ formId: { $in: ids }, draft: { $ne: true } }).project({ formId: 1, requests: 1, via: 1, seenAt: 1 }).toArray() : [];
  return forms.map(f => {
    const mine = rows.filter(r => r.formId === String(f._id));
    const reqs = mine.flatMap(r => r.requests || []);
    return { ...adminForm(f), placed: placed.has(String(f._id)), answers: mine.length, newCount: mine.filter(r => r.via === 'link' && !r.seenAt).length, requestsOpen: reqs.filter(q => q.status !== 'done').length, requestsNeedInfo: reqs.filter(q => q.status === 'need_info').length };
  });
}

export async function handler(req, res) {
  const db = await getDb();
  await ensureFormIndexes(db);
  const q = req.query || {};
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const forms = db.collection('forms');

  if (req.method === 'GET') {
    if (q.a === 'responses') {
      const l = typeof q.lead === 'string' ? idOf(q.lead) : null;
      if (!l) return res.status(400).json({ error: 'bad lead' });
      const lead = await db.collection('call_leads').findOne({ _id: l, deleted: { $ne: true } }, { projection: { _id: 1, business: 1, askFor: 1, contactName: 1, portal: 1 } });
      if (!lead) return res.status(404).json({ error: 'not found' });
      const leads = await accountLeads(db, lead);
      const ids = leads.map(x => String(x._id));
      const byLead = new Map(leads.map(x => [String(x._id), x]));
      const list = await forms.find({ leadId: { $in: ids }, deleted: { $ne: true } }).sort({ updatedAt: -1 }).limit(300).toArray();
      const byForm = new Map(list.map(f => [String(f._id), f]));
      const resp = list.length ? await db.collection('form_responses').find({ formId: { $in: [...byForm.keys()] }, leadId: { $in: ids } }).sort({ updatedAt: -1 }).limit(1000).toArray() : [];
      const rows = resp.map(r => responseRow({ form: byForm.get(String(r.formId)), response: r, lead: byLead.get(String(r.leadId)) }));
      /* An ask she has not touched yet reads Waiting on them; once she types, her draft row reads In progress instead. */
      for (const f of list) if (f.kind === 'ask' && f.status === 'sent' && !resp.some(r => String(r.formId) === String(f._id))) rows.push(responseRow({ form: f, response: null, lead: byLead.get(String(f.leadId)) }));
      rows.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
      return res.status(200).json({ rows, forms: list.map(f => ({ id: String(f._id), title: String(f.title || ''), kind: f.kind === 'ask' ? 'ask' : 'form' })), businesses: leads.map(x => ({ id: String(x._id), name: String(x.business || '') })) });
    }
    if (q.a === 'templates') return res.status(200).json({ templates: FORM_TEMPLATES.map(t => ({ id: t.id, title: t.title, mode: t.mode, intro: t.intro, count: t.fields.length })) });
    if (q.a === 'requests') {
      const filter = { draft: { $ne: true } };
      if (q.leadId) { const l = idOf(q.leadId); if (!l) return res.status(400).json({ error: 'bad lead' }); filter.leadId = String(l); }
      const rows = await db.collection('form_responses').find(filter).sort({ submittedAt: -1 }).limit(500).toArray();
      const leadIds = [...new Set(rows.map(r => r.leadId))].map(idOf).filter(Boolean);
      const leads = leadIds.length ? await db.collection('call_leads').find({ _id: { $in: leadIds } }).project({ business: 1, askFor: 1 }).toArray() : [];
      const who = new Map(leads.map(l => [String(l._id), l]));
      const requests = rows.flatMap(r => (r.requests || []).map(x => ({ ...x, responseId: String(r._id), formId: r.formId || '', formTitle: r.formTitle || '', leadId: r.leadId, business: who.get(r.leadId)?.business || '', firstName: firstNameOf(who.get(r.leadId)), submittedAt: r.submittedAt })));
      return res.status(200).json({ requests });
    }
    if (q.a === 'preview' || q.id) {
      const _id = idOf(q.id); if (!_id) return res.status(400).json({ error: 'bad id' });
      const form = await forms.findOne({ _id });
      if (!form) return res.status(404).json({ error: 'not found' });
      if (q.a === 'preview') {
        const lead = await db.collection('call_leads').findOne({ _id: idOf(form.leadId) });
        if (!lead) return res.status(404).json({ error: 'not found' });
        return res.status(200).json(await formView(db, lead, form, { preview: true }));
      }
      const responses = await db.collection('form_responses').find({ formId: String(form._id), draft: { $ne: true } }).sort({ submittedAt: -1 }).limit(200).toArray();
      const placed = await placedFlags(db, [form]);
      return res.status(200).json({ form: { ...adminForm(form, { withPin: true }), placed: placed.has(String(form._id)) }, responses: responses.map(r => ({ ...r, id: String(r._id) })) });
    }
    const l = idOf(q.leadId);
    const filter = { deleted: { $ne: true }, ...(l ? { leadId: String(l) } : {}) };
    const list = await forms.find(filter).sort({ updatedAt: -1 }).limit(300).toArray();
    return res.status(200).json({ forms: await counts(db, list) });
  }

  if (req.method === 'POST' && q.a === 'sent') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const form = await forms.findOne({ _id, deleted: { $ne: true } });
    if (!form) return res.status(404).json({ error: 'not found' });
    if (!form.fields?.length) return res.status(400).json({ error: 'add a question first' });
    const at = isoNow();
    const via = b.via === 'text' ? 'sms' : b.via; // LinkSend's Text it reports 'text'
    const set = { sentAt: at, sentVia: VIA.includes(via) ? via : 'share', updatedAt: at, ...(form.status === 'draft' || form.status === 'closed' ? { status: 'sent' } : {}) };
    await forms.updateOne({ _id }, { $set: set });
    return res.status(200).json({ form: adminForm({ ...form, ...set, _id }) });
  }

  if (req.method === 'POST' && q.a === 'ask') {
    const l = typeof b.leadId === 'string' ? idOf(b.leadId) : null; if (!l) return res.status(400).json({ error: 'pick a client' });
    const question = plain(b.question, ASK_MAX);
    if (!question) return res.status(400).json({ error: 'Type the question.' });
    if (question.length > ASK_MAX) return res.status(400).json({ error: `Keep it to ${ASK_MAX} characters.` });
    const lead = await db.collection('call_leads').findOne({ _id: l, deleted: { $ne: true } }, { projection: { _id: 1, portal: 1 } });
    if (!lead) return res.status(404).json({ error: 'not found' });
    const at = isoNow();
    const base = sanitizeForm({ kind: 'ask', title: question.slice(0, 80), intro: '', mode: 'collect', usesRound: false, allowRepeat: false, fields: [{ id: 'a1', type: 'long', label: question.slice(0, FORM_CAPS.label), required: false }] });
    const doc = { leadId: String(lead._id), projectId: '', templateId: '', ...base, status: 'sent', sentAt: at, sentVia: 'app', createdAt: at, updatedAt: at, deleted: false };
    const ins = await forms.insertOne(doc);
    const id = String(ins.insertedId);
    const askUrl = lead.portal?.homeId ? `${CLIENT_APP_BASE}/b/${encodeURIComponent(String(lead._id))}` : `${CLIENT_APP_BASE}/forms/${encodeURIComponent(id)}`;
    try { await formSenders.client(db, String(lead._id), { title: 'Rob asked you something', body: 'Open the app to answer it.', url: askUrl }); } catch { /* the ask is stored; her Home shows it */ }
    return res.status(200).json({ form: { ...doc, _id: ins.insertedId, id } });
  }

  if (req.method === 'POST') {
    const l = idOf(b.leadId); if (!l) return res.status(400).json({ error: 'pick a client' });
    const lead = await db.collection('call_leads').findOne({ _id: l, deleted: { $ne: true } }, { projection: { _id: 1 } });
    if (!lead) return res.status(404).json({ error: 'not found' });
    if (b.templateId && !formTemplateOf(String(b.templateId))) return res.status(400).json({ error: 'unknown template' });
    const base = formFromTemplate(b.templateId ? String(b.templateId) : '');
    const at = isoNow();
    const doc = { leadId: String(lead._id), projectId: String(b.projectId || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24), templateId: b.templateId ? String(b.templateId) : '', ...base, status: 'draft', sentAt: '', sentVia: '', createdAt: at, updatedAt: at, deleted: false };
    const ins = await forms.insertOne(doc);
    return res.status(200).json({ form: { ...doc, _id: ins.insertedId, id: String(ins.insertedId) } });
  }

  if (req.method === 'PATCH' && q.a === 'request') {
    const r = await setRequestStatus(db, b.responseId, b.requestId, { status: b.status, question: b.question });
    return r.ok ? res.status(200).json({ request: r.request }) : res.status(r.status).json({ error: r.error });
  }

  if (req.method === 'PATCH' && q.a === 'share') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const form = await forms.findOne({ _id, deleted: { $ne: true } });
    if (!form) return res.status(404).json({ error: 'not found' });
    const r = shareOp(form, String(b.op || ''), b.value, { who: 'rob' });
    if (!r.share) return res.status(r.status).json({ error: r.error });
    const set = { share: r.share, updatedAt: isoNow() };
    await forms.updateOne({ _id }, { $set: set });
    return res.status(200).json({ form: adminForm({ ...form, ...set, _id }, { withPin: true }), share: shareView(r.share, { withPin: true }) });
  }

  if (req.method === 'PATCH' && q.a === 'seen' && b.responseId !== undefined) {
    const rid = typeof b.responseId === 'string' ? idOf(b.responseId) : null; if (!rid) return res.status(400).json({ error: 'bad id' });
    const r = await db.collection('form_responses').updateOne({ _id: rid, draft: { $ne: true } }, { $set: { seenAt: isoNow() } });
    return res.status(200).json({ seen: r.modifiedCount || 0 });
  }
  if (req.method === 'PATCH' && q.a === 'seen') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const r = await db.collection('form_responses').updateMany({ formId: String(_id), via: 'link', seenAt: '' }, { $set: { seenAt: isoNow() } });
    return res.status(200).json({ seen: r.modifiedCount || 0 });
  }

  /* Let them know (inline forms job): the one push placing a form can make, and only when Rob taps it behind the builder's confirm.
     The form must be placed in her app (a block on her portal refers to it) and open to her; nothing is stamped, so it is never
     marked sent. No text of the form rides along. */
  if (req.method === 'PATCH' && q.a === 'notify') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const form = await forms.findOne({ _id, deleted: { $ne: true } });
    const lead = form && idOf(form.leadId) ? await db.collection('call_leads').findOne({ _id: idOf(form.leadId), deleted: { $ne: true } }, { projection: { _id: 1, portal: 1 } }) : null;
    if (!form || !lead) return res.status(404).json({ error: 'not found' });
    const placed = await placedFormIds(db, lead);
    if (!placed.has(String(form._id)) || !(await formOpenToClient(db, lead, form, placed))) return res.status(409).json({ error: 'Put this form on their portal first.' });
    const url = lead.portal?.homeId ? `${CLIENT_APP_BASE}/b/${encodeURIComponent(String(lead._id))}` : `${CLIENT_APP_BASE}/`;
    let sent = null;
    try { sent = await formSenders.client(db, String(lead._id), { title: 'Rob added a form to your app', body: 'Open the app to fill it in.', url, tag: `form-${String(form._id)}` }); } catch { sent = null; }
    return res.status(200).json({ ok: true, delivered: Number(sent?.delivered) || 0 });
  }

  if (req.method === 'PATCH' && q.a === 'move') {
    const _id = idOf(b.id); const to = idOf(b.leadId);
    if (!_id || !to) return res.status(400).json({ error: 'bad id' });
    const form = await forms.findOne({ _id, deleted: { $ne: true } });
    if (!form) return res.status(404).json({ error: 'not found' });
    if (form.status !== 'draft' || form.sentAt) return res.status(409).json({ error: 'A form that went out stays with its business.' });
    if (await db.collection('form_responses').countDocuments({ formId: String(_id) })) return res.status(409).json({ error: 'A form with answers stays with its business.' });
    const L = db.collection('call_leads');
    const proj = { projection: { _id: 1, portal: 1 } };
    const from = idOf(form.leadId) ? await L.findOne({ _id: idOf(form.leadId), deleted: { $ne: true } }, proj) : null;
    const target = await L.findOne({ _id: to, deleted: { $ne: true } }, proj);
    if (!from || !target) return res.status(404).json({ error: 'not found' });
    if (String(from._id) === String(target._id)) return res.status(409).json({ error: 'It is already on that business.' });
    const homeOf = (l) => String(l.portal?.homeId || l._id);
    const homeId = homeOf(from);
    const home = homeId === String(from._id) ? from : homeId === String(target._id) ? target : await L.findOne({ _id: idOf(homeId), deleted: { $ne: true } }, proj);
    const listed = (l) => String(l._id) === homeId || (Array.isArray(home?.portal?.businesses) && home.portal.businesses.map(String).includes(String(l._id)));
    if (!home || homeOf(target) !== homeId || !listed(from) || !listed(target)) return res.status(409).json({ error: 'A form only moves between the businesses of one client.' });
    const set = { leadId: String(target._id), projectId: '', updatedAt: isoNow() };
    await forms.updateOne({ _id }, { $set: set });
    return res.status(200).json({ form: adminForm({ ...form, ...set, _id }) });
  }

  if (req.method === 'PATCH') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const form = await forms.findOne({ _id, deleted: { $ne: true } });
    if (!form) return res.status(404).json({ error: 'not found' });
    const set = { ...sanitizeForm(b.set || {}, form), updatedAt: isoNow() };
    if (b.set && STATUS.includes(b.set.status) && (b.set.status === 'closed' || (b.set.status === 'sent' && form.status === 'closed'))) set.status = b.set.status;
    await forms.updateOne({ _id }, { $set: set });
    return res.status(200).json({ form: adminForm({ ...form, ...set, _id }) });
  }

  if (req.method === 'DELETE') {
    const _id = idOf(b.id || q.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    await forms.updateOne({ _id }, { $set: { deleted: true, deletedAt: isoNow(), updatedAt: isoNow() } });
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'method' });
}
