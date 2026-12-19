import { apiFetch } from '../shared/api';

/* The Responses page and the Ask field, their calls to the one forms route (api/_routes/forms.js, admin only, route();
 * docs/PORTAL-ASKS-DECISIONS.md, C7). Every call answers apiFetch's { ok, status, data }. Nothing here sends: an ask shows
 * inside the client's own app and the server pushes her once, with no text of the question. */
const URL_ = '/api/admin/forms';

export const responsesApi = {
  /** { rows, forms, businesses } every response, draft and waiting ask of the client's account, newest first. */
  list: (leadId) => apiFetch(`${URL_}?a=responses&lead=${encodeURIComponent(String(leadId || ''))}`, { fresh: true }),
  /** { form } an ask: one long question, marked sent at once. */
  ask: (leadId, question) => apiFetch(`${URL_}?a=ask`, { method: 'POST', body: { leadId: String(leadId || ''), question } }),
  /** Marks one response seen. */
  seen: (responseId) => apiFetch(`${URL_}?a=seen`, { method: 'PATCH', body: { responseId: String(responseId || '') } }),
};
