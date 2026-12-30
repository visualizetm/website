/* The link a client opens their posts with (portal next, SPEC section 2). A client with a portal reads their posts inside it, so
 * the link Rob texts and the one an email carries open Posts in their app. A planner with no portal keeps its own address.
 * One rule for both: src/pages/AdminPlanner.jsx reads src/shared/plannerLinks.js and the email's {{plannerLink}} reads
 * api/_lib/plannerLinks.js, the same file byte for byte (scripts/forms-link-lib-test.mjs asserts it). The link to the app itself
 * ({{portalLink}} and the portal sheet's) is portalSendLink below, by the same rule.
 *
 * The shape is formSendLink's (src/lib/formLink.js): with a code set the link is the app and carries no token; before one is set it is
 * the setup link with the screen as its `next` path, which the app reads through the same allowlist as sign in (src/clientapp/nextPath.js). */
import { CLIENT_APP_BASE, clientAppLink, codeIsSet, portalStateOf, portalUrl } from './portalModules.js';

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const NONE = { url: '', setup: false, inApp: false };

/** Posts in the client's app: the app's own path, under /b/ for a business linked to another client. */
export const postsPathOf = (lead) => (lead?.portal?.homeId ? `/b/${encodeURIComponent(String(lead?._id || ''))}/posts` : '/posts');

/** The client whose app shows this lead's posts, or null when no portal does: the lead itself, or the home a linked business
 *  (portal.homeId) signs in with, handed in as `home`. A business that is not shown in the app is in nobody's. */
export function postsAccount(lead, home = null) {
  const homeId = String(lead?.portal?.homeId || '');
  const acct = !homeId ? lead : lead.portal.shown === true && home && String(home._id) === homeId ? home : null;
  return TOKEN.test(String(acct?.portal?.token || '')) ? acct : null;
}

/** { url, setup, inApp }: url '' when there is no link to send; setup when it sets the code first; inApp when it opens Posts in
 *  their portal. A linked business with no app to show in has no link: its own token opens nothing. Nor has a planner Rob switched
 *  off on their portal, whose door then answers as if it were not there. */
export function plannerSendLink(lead, home = null) {
  const own = clientAppLink(lead, 'planner');
  const acct = postsAccount(lead, home);
  if (!own || (!acct && lead.portal?.homeId)) return NONE; // the planner is off or has no link of its own yet, or nothing they could open
  if (acct && portalStateOf(lead, 'planner') === 'off') return NONE;
  if (!acct) return { url: own, setup: !codeIsSet(lead), inApp: false };
  const path = postsPathOf(lead);
  if (codeIsSet(acct)) return { url: `${CLIENT_APP_BASE}${path}`, setup: false, inApp: true };
  return { url: `${portalUrl(acct)}?next=${encodeURIComponent(path)}`, setup: true, inApp: true };
}

/** The link to the client's app itself: what an email's {{portalLink}} and the portal sheet's link carry. { url, setup }, the same shape.
 *  A business linked to another client opens under that client's sign in: its own page when it is shown, the app when it is not. Its
 *  own token opens nothing, so it is never in a link, and a home with no portal is no link. */
export function portalSendLink(lead, home = null) {
  const homeId = String(lead?.portal?.homeId || '');
  if (!homeId) { const url = clientAppLink(lead, 'portal'); return { url, setup: !!url && !codeIsSet(lead) }; }
  if (!home || String(home._id) !== homeId || !TOKEN.test(String(home.portal?.token || ''))) return { url: '', setup: false };
  const path = lead.portal.shown === true ? `/b/${encodeURIComponent(String(lead._id || ''))}` : '/';
  if (codeIsSet(home)) return { url: `${CLIENT_APP_BASE}${path}`, setup: false };
  return { url: path === '/' ? portalUrl(home) : `${portalUrl(home)}?next=${encodeURIComponent(path)}`, setup: true };
}
