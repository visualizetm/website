import { memo } from '../memory.js';

/* The client's open forms and requests (the door's form_get {}), as last read. One place asks, so the page that waits for them
 * (Project, in portal/PortalApp.jsx) and the hook that draws them (useFormsList, formsData.jsx) make one request between them.
 * In memory only, per door; never in Rob's preview, which reads its own way and always fresh. */
const LIST = memo('forms');
const FLIGHT = memo('forms-flight'); // door -> the read under way
/* Whose reads these are, forgotten with the rest: one that set out before Sign out comes home to somebody else, and is not kept (the
 * posts do the same, posts/usePosts.js). */
const WHO = Symbol('who');
export const whose = () => { if (!FLIGHT.has(WHO)) FLIGHT.set(WHO, {}); return FLIGHT.get(WHO); };
/* The last answer paints at once and is read again only when the portal reloaded or it is older than half a minute (form_get is 120
 * an hour, and every tab change remounts the screen). */
export const FRESH_MS = 30000;
export const keptForms = (key) => LIST.get(key)?.body || null;
export const freshForms = (key, data) => { const hit = LIST.get(key); return !!hit && hit.data === data && Date.now() - hit.at < FRESH_MS; };
export const keepForms = (key, body, data) => { LIST.set(key, { body, at: Date.now(), data }); };
export const dropForms = () => LIST.clear();
export const formsBody = (d) => ({ forms: Array.isArray(d?.forms) ? d.forms : [], requests: Array.isArray(d?.requests) ? d.requests : [] });
/** The read under way, else a new one: the door's answer, kept when it is good. data is the portal answer it belongs to. */
export function askForms(key, post, data) {
  const under = FLIGHT.get(key); if (under) return under;
  const me = whose();
  const read = post({ action: 'form_get' }).then((r) => { if (FLIGHT.get(key) === read) FLIGHT.delete(key); if (r.ok && whose() === me) keepForms(key, formsBody(r.data), data); return r; });
  FLIGHT.set(key, read);
  return read;
}
