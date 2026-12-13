/* Admin auth configuration (auth rebuild, tightened in the security audit).
 * The repo is private and this file is the single source of truth for the
 * admin password: nothing else in api/ reads a password. An ADMIN_PASSWORD
 * environment variable, when set in Vercel, overrides the constant;
 * otherwise the constant is the password.
 *
 * SESSION_SECRET signs the session cookie, and on Vercel it is required:
 * a deployment without it refuses every sign in (500, "SESSION_SECRET is
 * not set") rather than signing with a string anyone with the repo can
 * read. The fallback below exists for local development and the node tests
 * only, where nothing is reachable from the internet. Rotating
 * SESSION_SECRET (and redeploying) signs every device out; see
 * docs/RUNBOOK.md, "Rotate SESSION_SECRET". */

export const ADMIN_PASSWORD = 'VISLIVE';
// The studio meeting link the emails carry (CRM revamp, step 6); CALENDLY_MEETING_LINK in Vercel overrides it. Mirrors src/marketing/links.js CALENDLY_URL.
export const MEETING_LINK = 'https://calendly.com/contactvisualize/studio-meeting';
export const meetingLink = () => process.env.CALENDLY_MEETING_LINK || MEETING_LINK;
export const SESSION_DAYS = 30;
const DEV_ONLY_SESSION_SECRET = 'visualize-admin-local-dev-only';

export const adminPassword = () => process.env.ADMIN_PASSWORD || ADMIN_PASSWORD;
export const sessionSecret = () => {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  // VERCEL=1 on every Vercel build and runtime, production and preview alike.
  if (process.env.VERCEL) throw new Error('SESSION_SECRET is not set');
  return DEV_ONLY_SESSION_SECRET;
};

/* The admin's absolute origin for every link the server builds (pushes, emails, OAuth redirect_uri, the callbacks' Location).
 * ADMIN_URL in production was once set without its scheme and Google refused the Connect redirect: this is the one reader of
 * the variable. A value with no scheme gets https://, a trailing slash or path is dropped, and an empty value falls back to the
 * request's own host when there is one (else the production admin host). Always a clean "https://host" with no slash. */
export const ADMIN_DEFAULT_ORIGIN = 'https://admin.visualizeclients.com';
export function adminOrigin(req) {
  const clean = (v) => {
    let s = String(v || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
    try { const u = new URL(s); if (!u.hostname) return ''; return `${u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? 'http:' : 'https:'}//${u.host}`; } catch { return ''; }
  };
  const fromEnv = clean(process.env.ADMIN_URL);
  if (fromEnv) return fromEnv;
  const h = req?.headers || {};
  const host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim();
  return clean(host) || ADMIN_DEFAULT_ORIGIN;
}
