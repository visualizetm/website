import { getDb } from '../_lib/mongo.js';
import { sanitizeForm, formFromTemplate, formTemplateOf, FORM_TEMPLATES } from '../_lib/formFields.js';
import { idOf, formView, setRequestStatus, firstNameOf, ensureFormIndexes } from '../_lib/forms.js';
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
 *
 * Nothing here sends an email or a text. The only push is Need more info's, to the client, with no text. */
const STATUS = ['draft', 'sent', 'answered', 'closed'];
const VIA = ['sms', 'share', 'email', 'copy'];
const isoNow = () => new Date().toISOString();

async function counts(db, forms) {
  const ids = forms.map(f => String(f._id));
  const rows = ids.length ? await db.collection('form_responses').find({ formId: { $in: ids }, draft: { $ne: true } }).project({ formId: 1, requests: 1, via: 1, seenAt: 1 }).toArray() : [];
  return forms.map(f => {
    const mine = rows.filter(r => r.formId === String(f._id));
    const reqs = mine.flatMap(r => r.requests || []);
    return { ...adminForm(f), answers: mine.length, newCount: mine.filter(r => r.via === 'link' && !r.seenAt).length, requestsOpen: reqs.filter(q => q.status !== 'done').length, requestsNeedInfo: reqs.filter(q => q.status === 'need_info').length };
  });
}

export async function handler(req, res) {
  const db = await getDb();
  await ensureFormIndexes(db);
  const q = req.query || {};
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const forms = db.collection('forms');

  if (req.method === 'GET') {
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
      return res.status(200).json({ form: adminForm(form, { withPin: true }), responses: responses.map(r => ({ ...r, id: String(r._id) })) });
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

  if (req.method === 'PATCH' && q.a === 'seen') {
    const _id = idOf(b.id); if (!_id) return res.status(400).json({ error: 'bad id' });
    const r = await db.collection('form_responses').updateMany({ formId: String(_id), via: 'link', seenAt: '' }, { $set: { seenAt: isoNow() } });
    return res.status(200).json({ seen: r.modifiedCount || 0 });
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
