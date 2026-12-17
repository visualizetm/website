/* The link a form goes out with (custom forms; forms link fix, docs/FORMS-DECISIONS.md 33). A client who has set a code opens
 * the form itself. A client with no code yet cannot sign in, so the form's link would be a dead end: the link is the client's
 * setup link with the form as its `next` path, which sets the code first and then opens the form (the app reads `next` through the
 * same allowlist as sign in, src/clientapp/nextPath.js). The setup link is the one the CRM already sends (portalUrl); nothing
 * here adds a code or a cookie, and once a code is set no form link carries a token. */
import { CLIENT_APP_BASE, codeIsSet, portalUrl } from '../shared/portalModules.js';

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const FORM_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The form in the client app. */
export const formLink = (formId) => `${CLIENT_APP_BASE}/forms/${encodeURIComponent(String(formId || ''))}`;

/** { url, setup, noApp }: setup when the link sets the code first; noApp when there is no setup link to send yet.
 *  The portal builder: a business linked under another client (portal.homeId) signs in with that client's code, so its form is
 *  /b/:lead/forms/:id in the app and the setup link is the home's; `home` is that client's record (no home, no link). */
export function formSendLink(lead, formId, home = null) {
  const id = String(formId || '');
  const homeId = String(lead?.portal?.homeId || '');
  const acct = homeId ? (home && String(home._id) === homeId ? home : null) : lead;
  const path = homeId ? `/b/${encodeURIComponent(String(lead?._id || ''))}/forms/${encodeURIComponent(id)}` : `/forms/${encodeURIComponent(id)}`;
  const plain = homeId ? `${CLIENT_APP_BASE}${path}` : formLink(formId);
  if (!acct) return { url: plain, setup: false, noApp: true };
  if (codeIsSet(acct)) return { url: plain, setup: false, noApp: false };
  if (!TOKEN.test(String(acct?.portal?.token || '')) || !FORM_ID.test(id)) return { url: plain, setup: false, noApp: true };
  return { url: `${portalUrl(acct)}?next=${encodeURIComponent(path)}`, setup: true, noApp: false };
}
