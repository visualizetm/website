/* Where a client was going (forms link fix, docs/FORMS-DECISIONS.md 29): a form link opened signed out, or a session that ends
 * mid form, comes back to that path after the code. Only a path is kept, never a URL: the allowlist below is the one door, so
 * a full URL, a //host path, a path with .. or anything outside the client app's tabs, forms, Needs you, Posts and Alerts is
 * dropped and the client lands on Home. The form id is the same pattern PortalApp's form route reads. Kept in sessionStorage
 * for this tab, read once.
 * No import, so scripts/forms-link-lib-test.mjs loads it in node. */
export const NEXT_KEY = 'vz_app_next';
const FORM_PATH = /^\/forms\/[A-Za-z0-9_-]{1,64}$/;
const TAB_PATHS = ['/', '/project', '/money', '/files', '/you'];
/* The portal builder: a built tab, and the same paths under one business on a Main portal (/b/:id, its tabs, a form). */
const BUILT_TAB = /^\/t\/[A-Za-z0-9_-]{1,32}$/;
const BIZ_PATH = /^\/b\/[A-Za-z0-9_-]{1,64}(\/(project|money|files|you)|\/t\/[A-Za-z0-9_-]{1,32}|\/forms\/[A-Za-z0-9_-]{1,64})?$/;

/* Portal next (docs/PORTAL-NEXT-DECISIONS.md, "Old links"): Needs you, Posts and Alerts, plain and under one business. A business or a
 * post is a record id here, 24 lowercase hex characters and nothing else. /tasks is the old name of Needs you, so it answers /needs. */
const NEEDS_PATH = /^(\/b\/[a-f0-9]{24})?\/(needs|tasks)$/;
const POSTS_PATH = /^(\/b\/[a-f0-9]{24})?\/(alerts|posts(\/(review|ideas|[a-f0-9]{24}))?)$/;

/** The path when it is one the client app may go to after sign in, else ''. Exact match only: no query, no hash, no host.
 *  One path answers another: /tasks is Needs you. */
export function safeNext(p) {
  if (typeof p !== 'string' || p.length > 160) return '';
  const needs = NEEDS_PATH.exec(p);
  if (needs) return `${needs[1] || ''}/needs`;
  return FORM_PATH.test(p) || TAB_PATHS.includes(p) || BUILT_TAB.test(p) || BIZ_PATH.test(p) || POSTS_PATH.test(p) ? p : '';
}

/** A pathname inside the client app (under APP_BASE on localhost) as the app's own relative path; '' when it is not one. */
export function relOf(pathname, base = '') {
  const p = String(pathname || '');
  if (!base) return p || '/';
  if (p === base || p === `${base}/`) return '/';
  return p.startsWith(`${base}/`) ? p.slice(base.length) : '';
}

const store = (s) => s || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
/** Keep a path for after sign in; a path off the allowlist clears whatever was kept, so a stale form never wins. */
export function rememberNext(p, s) {
  try { const st = store(s); const v = safeNext(p); if (!st) return; if (v) st.setItem(NEXT_KEY, v); else st.removeItem(NEXT_KEY); } catch { /* storage off: Home after sign in */ }
}
/** The kept path, once: read, cleared, and checked again (storage is the page's, so it is checked on the way out too). */
export function takeNext(s) {
  try { const st = store(s); if (!st) return ''; const v = st.getItem(NEXT_KEY) || ''; st.removeItem(NEXT_KEY); return safeNext(v); } catch { return ''; }
}
