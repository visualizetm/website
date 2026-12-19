import { apiFetch } from '../shared/api';

/* Custom forms, the CRM's calls to its one admin route (api/_routes/forms.js; docs/FORMS-CONTRACT.md). Every call answers
 * apiFetch's { ok, status, data }. Nothing here sends: `markSent` is called only from LinkSend's onSent (Messages opened or the
 * share sheet resolved), and the email goes through the Drafts rule like every other draft. */
const URL_ = '/api/admin/forms';
const q = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

export const formsApi = {
  /** { forms: [{ ...form, id, answers, requestsOpen, requestsNeedInfo }] } for one client, or every client when leadId is empty. */
  list: (leadId) => apiFetch(`${URL_}${leadId ? `?${q({ leadId })}` : ''}`, { fresh: true }),
  /** { form, responses } */
  get: (id) => apiFetch(`${URL_}?${q({ id })}`, { fresh: true }),
  /** { templates: [{ id, title, mode, intro, count }] } */
  templates: () => apiFetch(`${URL_}?a=templates`),
  /** { form, draft: null, prefill, pages, round, client }: what the client's door would answer, for /preview/forms/:id. */
  preview: (id) => apiFetch(`${URL_}?${q({ a: 'preview', id })}`, { fresh: true }),
  /** { requests: [{ ...request, responseId, formId, formTitle, leadId, business, firstName, submittedAt }] } */
  requests: (leadId) => apiFetch(`${URL_}?${q({ a: 'requests', leadId })}`, { fresh: true }),
  /** { form } a new draft, from a template id or blank. */
  create: (leadId, templateId, projectId) => apiFetch(URL_, { method: 'POST', body: { leadId, ...(templateId ? { templateId } : {}), ...(projectId ? { projectId } : {}) } }),
  /** { form } set: any of title, intro, mode, usesRound, allowRepeat, dueAt, fields; status only 'closed' or 'sent' from closed. */
  patch: (id, set) => apiFetch(URL_, { method: 'PATCH', body: { id, set } }),
  /** { form } the link went out: via is sms, share, email or copy. */
  /* keepalive: Text it hands the phone to Messages straight after the tap, so the stamp must outlive the app being put away. */
  markSent: (id, via) => apiFetch(`${URL_}?a=sent`, { method: 'POST', body: { id, via }, keepalive: true }),
  /** { request } status: new, working, need_info (with question), done. */
  setRequest: (responseId, requestId, status, question) => apiFetch(`${URL_}?a=request`, { method: 'PATCH', body: { responseId, requestId, status, ...(question ? { question } : {}) } }),
  /** { form } Move to another business of the same account: a draft never sent with no answers (portal fixes, M2). */
  move: (id, leadId) => apiFetch(`${URL_}?a=move`, { method: 'PATCH', body: { id, leadId } }),
  /** { form, share } Share by link (portal fixes): op on, off, pinRequired, manage (value a boolean), link or pin (each a new version). */
  share: (id, op, value) => apiFetch(`${URL_}?a=share`, { method: 'PATCH', body: { id, op, ...(value !== undefined ? { value } : {}) } }),
  /** { ok, delivered } Let them know (inline forms job): one push that a placed form is in their app, no text of it. Only from the
   *  builder's confirm; it never marks the form sent. */
  notify: (id) => apiFetch(`${URL_}?a=notify`, { method: 'PATCH', body: { id } }),
  /** { seen } every link answer on the form marked seen. */
  seen: (id) => apiFetch(`${URL_}?a=seen`, { method: 'PATCH', body: { id } }),
  remove: (id) => apiFetch(URL_, { method: 'DELETE', body: { id } }),
};
