/* Custom forms, the audit fixtures (custom forms job; docs/FORMS-CONTRACT.md). One stateful store per page, the admin route's
 * answers (/api/admin/forms) and the door's form_* actions (/api/portal), built from the real schema module so a fixture form is
 * exactly what the server would store. Hooked into scripts/audit-fixtures.mjs's mockRoutes; the lead owns this file.
 *
 *   L11  Business 11 (a client with a web project): Website change request sent and answered (four requests: New, Working on
 *        it, Need more info, Done), Testimonials answered (two), Brand intake a draft.
 *   L12  the portal fixture client (PORTAL_TOKEN): Website change request sent (a saved draft), Testimonials sent, one answered
 *        change form with a request waiting on them (Need more info) and one Done. */
import { formFromTemplate, clientRequest, roundLine, prefillFor, answeredCount, FORM_TEMPLATES } from '../src/shared/formFields.js';

const DAY = 864e5;
const iso = (d) => new Date(Date.now() + d * DAY).toISOString();
const CLOUD = 'https://res.cloudinary.com/demo/image/upload/v1/fixture-shot.jpg';
const fieldOf = (form, type) => form.fields.find(f => f.type === type)?.id;

function mkForm(id, leadId, templateId, status, extra = {}) {
  const base = formFromTemplate(templateId);
  return { _id: id, id, leadId, projectId: '', templateId, ...base, status, sentAt: status === 'draft' ? '' : iso(-3), sentVia: status === 'draft' ? '' : 'sms', createdAt: iso(-4), updatedAt: iso(-1), deleted: false, ...extra };
}
const req = (id, title, page, priority, status, extra = {}) => ({ id, title, page, priority, text: `${title}. Please make it match the new van photos.`, files: id.endsWith('1') ? [CLOUD] : [], status, question: '', answer: '', taskId: `fr${id}`, createdAt: iso(-2), updatedAt: iso(-1), askedAt: '', answeredAt: '', doneAt: status === 'done' ? iso(-1) : '', ...extra });

export function formsStore() {
  const wc11 = mkForm('FM11a', 'L11', 'website-change', 'answered', { dueAt: iso(2), answeredAt: iso(-2) });
  /* Portal fixes, M4: the Testimonials form is shared by link (the admin read carries the PIN, the way adminForm withPin does) and
     two answers came in through it, one new and one Rob has seen. */
  const tm11 = mkForm('FM11b', 'L11', 'testimonials', 'answered', { answeredAt: iso(-5),
    share: { on: true, link: 'https://app.visualizeclients.com/f/shrTESTlegacyTestimon1', pinRequired: true, clientCanManage: true, createdAt: iso(-3), rotatedAt: '', pin: '4817' } });
  const bi11 = mkForm('FM11c', 'L11', 'brand-intake', 'draft');
  const wc12 = mkForm('FM12a', 'L12', 'website-change', 'sent', { dueAt: iso(1) });
  const tm12 = mkForm('FM12b', 'L12', 'testimonials', 'sent');
  const df12 = mkForm('FM12c', 'L12', 'design-feedback', 'answered', { answeredAt: iso(-3) });
  /* Forms link fix: a form of L12's Rob has closed, so the client's own closed form (409) is told apart from another client's (404). */
  const cl12 = mkForm('FM12d', 'L12', 'brand-intake', 'closed');
  /* Portal asks: one open ask on L12 (shown first on Home), one L11 ask she answered, and the trucking questions half done. */
  const askOf = (id, leadId, question, status) => ({ _id: id, id, leadId, projectId: '', templateId: '', kind: 'ask', title: question.slice(0, 80), intro: '', mode: 'collect', usesRound: false, allowRepeat: false,
    fields: [{ id: 'a1', type: 'long', label: question, hint: '', required: false, options: [] }], status, sentAt: iso(-1), sentVia: 'app', createdAt: iso(-1), updatedAt: iso(-1), deleted: false });
  const ak12 = askOf('FM12q', 'L12', 'What time do you want the shop phone to stop ringing through to your cell?', 'sent');
  const ak11 = askOf('FM11q', 'L11', 'Which van photo do you like best for the home page?', 'answered');
  const bq12 = mkForm('FM12t', 'L12', 'business-questions-trucking', 'sent', { dueAt: iso(5) });
  const forms = [ak12, wc11, tm11, bi11, ak11, wc12, tm12, df12, cl12, bq12];
  const t = (f, label) => f.fields.find(x => x.label === label)?.id;
  const responses = [
    { _id: 'FR11a', id: 'FR11a', formId: 'FM11a', leadId: 'L11', formTitle: wc11.title, mode: 'change', answers: [], draft: false, submittedAt: iso(-2), roundUsed: 2, extraRound: false,
      requests: [req('q111', 'Swap the hero photo for the new van', 'Home page', 'high', 'new'), req('q112', 'Update the opening hours', 'Contact page', 'normal', 'working'),
        req('q113', 'Fix the map on the footer', 'Contact page', 'low', 'need_info', { question: 'Which address should the map show?', askedAt: iso(-1) }), req('q114', 'Make the phone number bigger', 'Home page', 'normal', 'done')] },
    { _id: 'FR11b', id: 'FR11b', formId: 'FM11b', leadId: 'L11', formTitle: tm11.title, mode: 'collect', answers: [
      { [t(tm11, 'Name or initials to show')]: 'J.R.', [t(tm11, 'What changed for you?')]: 'The phone rings every day now.', [t(tm11, 'Which service?')]: 'Website', [t(tm11, 'Okay to post this on the website?')]: ['Yes, okay to post'], [t(tm11, 'Star rating')]: '5 stars' },
      { [t(tm11, 'Name or initials to show')]: 'Maria', [t(tm11, 'What changed for you?')]: 'People finally find us.', [t(tm11, 'Okay to post this on the website?')]: ['Yes, okay to post'] } ], draft: false, submittedAt: iso(-5), roundUsed: null, extraRound: false, requests: [] },
    { _id: 'FR11s', id: 'FR11s', formId: 'FM11b', leadId: 'L11', formTitle: tm11.title, mode: 'collect', via: 'link', senderName: 'Dana', seenAt: '', consent: true, answers: [
      { [t(tm11, 'Name or initials to show')]: 'Dana', [t(tm11, 'What changed for you?')]: 'They got my load there a day early.', [t(tm11, 'Okay to post this on the website?')]: ['Yes, okay to post'] }], draft: false, submittedAt: iso(-1), roundUsed: null, extraRound: false, requests: [] },
    { _id: 'FR11t', id: 'FR11t', formId: 'FM11b', leadId: 'L11', formTitle: tm11.title, mode: 'collect', via: 'link', senderName: 'Marcus', seenAt: iso(-1), consent: false, answers: [
      { [t(tm11, 'Name or initials to show')]: 'M.K.', [t(tm11, 'What changed for you?')]: 'Private note: only for Rob, not for the site.' }], draft: false, submittedAt: iso(-2), roundUsed: null, extraRound: false, requests: [] },
    { _id: 'FR12d', id: 'FR12d', formId: 'FM12a', leadId: 'L12', formTitle: wc12.title, mode: 'change', answers: [{ [fieldOf(wc12, 'page')]: 'Home page', [fieldOf(wc12, 'long')]: 'Bigger logo at the top' }], draft: true, submittedAt: '', roundUsed: null, requests: [], updatedAt: iso(-1) },
    { _id: 'FR12c', id: 'FR12c', formId: 'FM12c', leadId: 'L12', formTitle: df12.title, mode: 'change', answers: [], draft: false, submittedAt: iso(-3), roundUsed: 1, extraRound: false,
      requests: [req('q121', 'Try the logo in navy', '', 'normal', 'need_info', { question: 'Do you mean the dark navy from the van, or a lighter one?', askedAt: iso(-1) }), req('q122', 'Make the tagline shorter', '', 'normal', 'done')] },
    { _id: 'FR11q', id: 'FR11q', formId: 'FM11q', leadId: 'L11', formTitle: ak11.title, mode: 'collect', answers: [{ a1: 'The white one in front of the shop. It shows the logo best.' }], draft: false, submittedAt: iso(-0.2), roundUsed: null, extraRound: false, requests: [] },
    { _id: 'FR12t', id: 'FR12t', formId: 'FM12t', leadId: 'L12', formTitle: bq12.title, mode: 'collect', answers: [Object.fromEntries(bq12.fields.filter(x => x.type !== 'heading').slice(0, 5).map((x, i) => [x.id, ['Thomas Trucking', 'Sharon Thomas', '6 AM to 6 PM', 'Flatbed loads up and down the East Coast', 'Small builders and farms'][i]]))], draft: true, submittedAt: '', roundUsed: null, requests: [], updatedAt: iso(-0.5) },
  ];
  return { forms, responses };
}

/* Inline forms job: the form door for Sharon's account fixture (PORTAL_ACCT_TOKEN, ACCT_BIZ in audit-fixtures.mjs), its own store so
 * no count on L11 or L12 moves. Her trucking business (L41) draws its two form blocks inline, so the door must answer them the
 * way it answers the account's portal read: FM41 (the trucking questions, half done, a draft saved) and FM41t (Testimonials,
 * shared by link, answered and repeatable). Answered through formsDoorHandler with leadId set to the business (?biz=). */
export function acctFormsStore() {
  const fm41 = mkForm('FM41', 'L41', 'business-questions-trucking', 'sent', { title: 'Tell me about the trucks', dueAt: '2026-12-28T17:00:00.000Z' });
  const fm41t = mkForm('FM41t', 'L41', 'testimonials', 'answered', { answeredAt: iso(-5) });
  const draft = Object.fromEntries(fm41.fields.filter(x => x.type !== 'heading').slice(0, 6).map((x, i) => [x.id, ['Thomas Trucking', 'Sharon Thomas', '6 AM to 6 PM', 'Flatbed loads up and down the East Coast', 'Small builders and farms', 'Twelve trucks'][i]]));
  return { forms: [fm41, fm41t], responses: [{ _id: 'FR41d', id: 'FR41d', formId: 'FM41', leadId: 'L41', formTitle: fm41.title, mode: 'collect', answers: [draft], draft: true, submittedAt: '', roundUsed: null, requests: [], updatedAt: iso(-0.5) }] };
}

const LEADS = { L11: { business: 'Lead Business 11', firstName: 'Damian' }, L12: { business: 'Lead Business 12', firstName: 'Damian' } };
const counts = (store, f) => { const mine = store.responses.filter(r => r.formId === f.id && !r.draft); const reqs = mine.flatMap(r => r.requests); return { ...f, answers: mine.length, requestsOpen: reqs.filter(q => q.status !== 'done').length, requestsNeedInfo: reqs.filter(q => q.status === 'need_info').length }; };
/* The Responses page's row, the way api/_routes/forms.js responseRow builds it. */
const valueText = (v) => (Array.isArray(v) ? v.join(', ') : v === undefined || v === null ? '' : String(v));
function responseRowOf(form, r) {
  const groups = r ? r.answers || [] : [];
  const answers = [];
  groups.forEach((g, gi) => form.fields.forEach(x => { if (x.type === 'heading' || !g) return; const value = valueText(g[x.id]); if (value.trim()) answers.push({ fieldId: x.id, label: x.label, type: x.type, group: gi, value }); }));
  const team = r?.via === 'link'; const status = !r ? 'waiting' : r.draft ? 'progress' : 'sent';
  const at = !r ? form.sentAt : status === 'progress' ? r.updatedAt : (r.editedAt || r.submittedAt);
  const lead = LEADS[form.leadId] || { business: '', firstName: '' };
  return { id: r ? r.id : `ask-${form.id}`, responseId: r ? r.id : '', formId: form.id, title: form.title, kind: form.kind === 'ask' ? 'ask' : 'form', mode: form.mode === 'change' ? 'change' : 'collect',
    bizId: form.leadId, business: lead.business, who: team ? 'team' : 'client', whoName: team ? (r.senderName || '') : lead.firstName, status, ...answeredCount(form, groups), at: at || '', seenAt: r?.seenAt || '', answers };
}
const viewOf = (store, form, { preview = false } = {}) => {
  const draft = preview ? null : store.responses.find(r => r.formId === form.id && r.draft);
  const web = form.leadId === 'L11' || form.leadId === 'L12';
  const round = form.mode === 'change' && form.usesRound ? (() => { const used = form.leadId === 'L11' ? 2 : 1; const max = 2; return { projectId: 'P' + form.leadId, used, max, price: 75, over: used + 1 > max, line: roundLine({ used, max, price: 75 }) }; })() : null;
  return { form: { id: form.id, title: form.title, intro: form.intro, mode: form.mode, usesRound: form.usesRound, allowRepeat: form.allowRepeat, dueAt: form.dueAt || '', fields: form.fields, status: form.status },
    draft: draft ? { groups: draft.answers, savedAt: draft.updatedAt } : null, prefill: prefillFor(form, { business: LEADS[form.leadId]?.business || '', colors: '#1f6feb', hours: '', contact: '12 Main St' }),
    pages: web ? ['Home page', 'About page', 'Contact page'] : [], round, client: LEADS[form.leadId] || { firstName: '', business: '' } };
};

/** The admin route: { status, body }. `empty` answers every list empty. */
export function formsAdminHandler(store, method, query = {}, body = {}, { empty = false } = {}) {
  const ok = (b) => ({ status: 200, body: b });
  if (method === 'GET') {
    if (query.a === 'templates') return ok({ templates: FORM_TEMPLATES.map(t => ({ id: t.id, title: t.title, mode: t.mode, intro: t.intro, count: t.fields.length })) });
    if (query.a === 'requests') {
      if (empty) return ok({ requests: [] });
      const rows = store.responses.filter(r => !r.draft && (!query.leadId || r.leadId === query.leadId));
      return ok({ requests: rows.flatMap(r => r.requests.map(q => ({ ...q, responseId: r.id, formId: r.formId, formTitle: r.formTitle, leadId: r.leadId, business: LEADS[r.leadId]?.business || '', firstName: LEADS[r.leadId]?.firstName || '', submittedAt: r.submittedAt }))) });
    }
    if (query.a === 'responses') {
      if (typeof query.lead !== 'string' || !LEADS[query.lead]) return { status: 404, body: { error: 'not found' } };
      if (empty) return ok({ rows: [], forms: [], businesses: [] });
      const mine = store.forms.filter(f => f.leadId === query.lead && !f.deleted);
      const rows = [];
      for (const f of mine) {
        const rs = store.responses.filter(r => r.formId === f.id);
        if (!rs.length && f.kind === 'ask' && f.status === 'sent') rows.push(responseRowOf(f, null));
        for (const r of rs) rows.push(responseRowOf(f, r));
      }
      rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return ok({ rows, forms: mine.map(f => ({ id: f.id, title: f.title })), businesses: [{ id: query.lead, business: LEADS[query.lead].business }] });
    }
    if (query.id) {
      const f = store.forms.find(x => x.id === query.id && !x.deleted);
      if (!f) return { status: 404, body: { error: 'not found' } };
      if (query.a === 'preview') return ok(viewOf(store, f, { preview: true }));
      return ok({ form: f, responses: store.responses.filter(r => r.formId === f.id && !r.draft) });
    }
    if (empty) return ok({ forms: [] });
    return ok({ forms: store.forms.filter(f => !f.deleted && (!query.leadId || f.leadId === query.leadId)).map(f => counts(store, f)) });
  }
  if (method === 'POST' && query.a === 'ask') {
    const question = String(body.question || '').replace(/\s+/g, ' ').trim();
    if (!question) return { status: 400, body: { error: 'Type the question.' } };
    const id = `FMask${store.forms.length}`;
    const f = { _id: id, id, leadId: String(body.leadId || 'L11'), projectId: '', templateId: '', kind: 'ask', title: question.slice(0, 80), intro: '', mode: 'collect', usesRound: false, allowRepeat: false,
      fields: [{ id: 'a1', type: 'long', label: question, hint: '', required: false, options: [] }], status: 'sent', sentAt: new Date().toISOString(), sentVia: 'app', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), deleted: false };
    store.forms.unshift(f);
    return ok({ form: f });
  }
  if (method === 'PATCH' && query.a === 'seen' && body.responseId) {
    const r = store.responses.find(x => x.id === body.responseId && !x.draft);
    if (r && !r.seenAt) r.seenAt = new Date().toISOString();
    return ok({ seen: r ? 1 : 0 });
  }
  if (method === 'POST' && query.a === 'sent') {
    const f = store.forms.find(x => x.id === body.id); if (!f) return { status: 404, body: { error: 'not found' } };
    Object.assign(f, { status: f.status === 'draft' ? 'sent' : f.status, sentAt: new Date().toISOString(), sentVia: body.via || 'share' });
    return ok({ form: f });
  }
  if (method === 'POST') {
    const id = `FMnew${store.forms.length}`;
    const f = mkForm(id, String(body.leadId || 'L11'), body.templateId || '', 'draft');
    if (!body.templateId) Object.assign(f, { title: 'Untitled form', mode: 'collect', fields: [] });
    store.forms.unshift(f);
    return ok({ form: f });
  }
  /* Share by link (portal fixes, M3 and M4): the ops the route takes, the digits on a new PIN, the seen stamp on link answers. */
  if (method === 'PATCH' && query.a === 'share') {
    const f = store.forms.find(x => x.id === body.id); if (!f) return { status: 404, body: { error: 'not found' } };
    const sh = { ...(f.share || { pinRequired: true, clientCanManage: false, createdAt: new Date().toISOString(), rotatedAt: '', pin: '2741', link: 'https://app.visualizeclients.com/f/shrTESTnewLinkToken0001' }) };
    const op = String(body.op || '');
    if (op === 'on') sh.on = true; else if (op === 'off') sh.on = false; else if (op === 'pinRequired') sh.pinRequired = !!body.value; else if (op === 'manage') sh.clientCanManage = !!body.value;
    else if (op === 'link') { sh.link = 'https://app.visualizeclients.com/f/shrTESTrotatedLink00001'; sh.rotatedAt = new Date().toISOString(); }
    else if (op === 'pin') { sh.pin = '6153'; sh.rotatedAt = new Date().toISOString(); }
    else return { status: 400, body: { error: 'unknown share change' } };
    f.share = sh;
    return ok({ form: f, share: sh });
  }
  if (method === 'PATCH' && query.a === 'seen') {
    let n = 0; const at = new Date().toISOString();
    for (const r of store.responses) if (r.formId === body.id && r.via === 'link' && !r.seenAt) { r.seenAt = at; n++; }
    return ok({ seen: n });
  }
  if (method === 'PATCH' && query.a === 'request') {
    const r = store.responses.find(x => x.id === body.responseId); const q = r?.requests.find(x => x.id === body.requestId);
    if (!q) return { status: 404, body: { error: 'not found' } };
    if (body.status === 'need_info' && !body.question) return { status: 400, body: { error: 'ask a question' } };
    Object.assign(q, { status: body.status, ...(body.question ? { question: body.question, askedAt: new Date().toISOString() } : {}), doneAt: body.status === 'done' ? new Date().toISOString() : '' });
    return ok({ request: q });
  }
  if (method === 'PATCH') {
    const f = store.forms.find(x => x.id === body.id); if (!f) return { status: 404, body: { error: 'not found' } };
    const { status, ...set } = body.set || {};
    Object.assign(f, set, status === 'closed' ? { status } : {}, { updatedAt: new Date().toISOString() });
    return ok({ form: f });
  }
  if (method === 'DELETE') { const f = store.forms.find(x => x.id === body.id); if (f) f.deleted = true; return ok({ ok: true }); }
  return { status: 405, body: { error: 'method' } };
}

/** The door's form actions for the portal fixture client (L12): { status, body }. */
export function formsDoorHandler(store, body = {}, { leadId = 'L12', empty = false } = {}) {
  const ok = (b) => ({ status: 200, body: b });
  const mine = (id) => store.forms.find(f => f.id === id && f.leadId === leadId && !f.deleted && (f.status === 'sent' || f.status === 'answered'));
  if (body.action === 'form_get' && !body.id) {
    if (empty) return ok({ forms: [], requests: [] });
    const open = store.forms.filter(f => f.leadId === leadId && !f.deleted && (f.status === 'sent' || (f.kind !== 'ask' && f.allowRepeat && f.status === 'answered')));
    const ordered = [...open.filter(f => f.kind === 'ask'), ...open.filter(f => f.kind !== 'ask')];
    const rowOf = (f) => { const d = store.responses.find(r => r.formId === f.id && r.draft); const groups = d ? d.answers : []; const ask = f.kind === 'ask'; const field = ask ? f.fields[0] : null;
      return { ...answeredCount(f, groups), kind: ask ? 'ask' : '', question: field ? field.label : '', fieldId: field ? field.id : '', answer: ask && field && typeof groups[0]?.[field.id] === 'string' ? groups[0][field.id] : '', state: d ? 'progress' : 'new' }; };
    return ok({ forms: ordered.map(f => ({ id: f.id, title: f.title, intro: f.intro, mode: f.mode, dueAt: f.dueAt || '', status: f.status, hasDraft: store.responses.some(r => r.formId === f.id && r.draft), ...rowOf(f) })),
      requests: store.responses.filter(r => r.leadId === leadId && !r.draft).flatMap(r => r.requests.map(q => ({ ...clientRequest(q), responseId: r.id, formTitle: r.formTitle }))) });
  }
  const f = mine(body.id);
  if (body.action === 'form_reply') {
    const r = store.responses.find(x => x.id === body.responseId && x.leadId === leadId); const q = r?.requests.find(x => x.id === body.requestId);
    if (!q) return { status: 404, body: { error: 'not found' } };
    if (q.status !== 'need_info' || !String(body.text || '').trim()) return { status: 400, body: { error: 'say something' } };
    Object.assign(q, { status: 'working', answer: String(body.text).slice(0, 1000), answeredAt: new Date().toISOString() });
    return ok({ ok: true, request: clientRequest(q), line: 'Thanks. I will pick it up from here.' });
  }
  /* As the door (portal-public.js formOf): the client's own closed form is 409, anything else not open to them is the one 404. */
  if (!f && store.forms.some(x => x.id === body.id && x.leadId === leadId && !x.deleted && x.status === 'closed')) return { status: 409, body: { error: 'closed' } };
  if (!f) return { status: 404, body: { error: 'not found' } };
  if (body.action === 'form_get') { const sent = f.mode === 'collect' && !f.allowRepeat && f.status === 'answered' ? store.responses.find(r => r.formId === f.id && !r.draft && r.via !== 'link') : null;
    return ok({ ...viewOf(store, f), sent: sent ? { groups: sent.answers, submittedAt: sent.editedAt || sent.submittedAt, responseId: sent.id } : null }); }
  const groups = Array.isArray(body.groups) ? body.groups : [];
  if (body.action === 'form_save') {
    const had = store.responses.find(r => r.formId === f.id && r.draft);
    if (had) Object.assign(had, { answers: groups, updatedAt: new Date().toISOString() }); else store.responses.push({ _id: `FRd${f.id}`, id: `FRd${f.id}`, formId: f.id, leadId, formTitle: f.title, mode: f.mode, answers: groups, draft: true, requests: [], updatedAt: new Date().toISOString() });
    return ok({ ok: true, groups, savedAt: new Date().toISOString() });
  }
  if (body.action === 'form_submit') {
    const missing = [];
    groups.forEach((g, gi) => { for (const x of f.fields) { const v = g?.[x.id]; const blank = v === undefined || v === '' || (Array.isArray(v) && !v.length); if (x.required && blank) missing.push({ group: gi, field: x.id, label: x.label }); } });
    if (!groups.length || missing.length) return { status: 400, body: { error: 'answer the questions marked required', missing: missing.length ? missing : [{ group: 0, field: '', label: 'Answer at least one question' }] } };
    if (body.resend === true && f.mode === 'collect' && !f.allowRepeat && f.status === 'answered') { const had = store.responses.find(r => r.formId === f.id && !r.draft && r.via !== 'link'); if (had) { Object.assign(had, { answers: groups, editedAt: new Date().toISOString() }); return ok({ ok: true, responseId: had.id, requests: [], extraRound: false, line: 'Thanks. I have your changes.' }); } }
    store.responses = store.responses.filter(r => !(r.formId === f.id && r.draft));
    const requests = f.mode === 'change' ? groups.map((g, i) => ({ id: `qn${i}`, title: String(g[fieldOf(f, 'long')] || g[fieldOf(f, 'short')] || f.title).slice(0, 80), page: String(g[fieldOf(f, 'page')] || ''), priority: g[fieldOf(f, 'priority')] || 'normal', text: String(g[fieldOf(f, 'long')] || ''), files: [], status: 'new', question: '', answer: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })) : [];
    store.responses.push({ _id: `FRs${store.responses.length}`, id: `FRs${store.responses.length}`, formId: f.id, leadId, formTitle: f.title, mode: f.mode, answers: groups, draft: false, submittedAt: new Date().toISOString(), requests });
    f.status = 'answered';
    return ok({ ok: true, responseId: 'FRs', requests, extraRound: false, line: f.mode === 'change' ? "Got it. I'll start on your changes." : 'Thanks. I have what I need.' });
  }
  return { status: 400, body: { error: 'unknown action' } };
}
