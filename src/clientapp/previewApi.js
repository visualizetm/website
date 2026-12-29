/* Preview exact job (docs/PREVIEW-EXACT-DECISIONS.md): the reads Rob's preview makes, beside the portal read itself. Every one is
 * the admin route's GET (api/_routes/client-app.js) with a part, the same function her door answers with, preview on, nothing
 * stamped; every one is cache: 'no-store'. And the build the frame page names. */

/** The admin read for one part of her app: `part` forms (her form_get {}), form (her form_get { id }), times (her ?view=times)
 *  or tour (her ?view=tour), on the same id and biz as the preview's own portal read. */
export function previewPartUrl(api, part, extra = {}) {
  const u = new URL(String(api || ''), 'http://x');
  u.searchParams.set('view', 'portal');
  u.searchParams.set('part', part);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  return `${u.pathname}${u.search}`;
}

/** One preview read: GET, no-store, credentials, the JSON or null; { ok, status, data } like the door's post. */
export async function previewGet(url) {
  try {
    const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: {} }; }
}

/* Vite's define (vite.config.js) puts the short commit from VERCEL_GIT_COMMIT_SHA here at build time; a local build says local. */
// eslint-disable-next-line no-undef
const SHA = typeof __BUILD_SHA__ === 'string' ? __BUILD_SHA__ : '';
export const BUILD = SHA && SHA !== 'dev' ? SHA : 'local';

/** The verb a write shows in the preview toast, from the door action it would have posted. */
const VERB = { approve: 'send', message: 'send', call_request: 'book', review: 'send', task_add: 'task', task_done: 'tick', form_save: 'send', form_submit: 'send', form_reply: 'send', site_change: 'send', reorder: 'send', share_toggle: 'send', share_pin_new: 'send', share_view_pin: 'send', push_on: 'send', push_off: 'send', pay: 'pay' };
export const previewVerbKey = (action) => VERB[String(action || '')] || 'send';
