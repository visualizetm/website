/* Every /api/admin/* endpoint except login, logout, and session in one Vercel
 * function, to keep the deployment's function count low. No dynamic path segment: the route
 * name arrives as ?r=<name>, put there by one vercel.json rewrite per URL
 * (/api/admin/call-leads -> /api/admin/index?r=call-leads), so every URL the
 * client already calls keeps working and the rest of the query string
 * (?id=..., ?days=...) still lands on req.query.
 *
 * Each entry is wrapped in route() (method allow list, admin guard via the
 * new requireAdmin, body cap, one try/catch) exactly as when each route was
 * its own file; the logic lives in api/_routes/<name>.js. Adding an endpoint
 * is a new file there, one line here, and one rewrite in vercel.json. */
import { route } from '../_lib/handler.js';
import { handler as analytics } from '../_routes/analytics.js';
import { handler as backup } from '../_routes/backup.js';
import { handler as calendlyEvents } from '../_routes/calendly-events.js';
import { handler as caller, door as callerDoor } from '../_routes/caller.js';
import { handler as callLeads } from '../_routes/call-leads.js';
import { handler as clientApp } from '../_routes/client-app.js';
import { handler as conceptPacks } from '../_routes/concept-packs.js';
import { handler as conceptSets } from '../_routes/concept-sets.js';
import { handler as docs } from '../_routes/docs.js';
import { handler as stickies } from '../_routes/stickies.js';
import { handler as forms } from '../_routes/forms.js';
import { handler as email } from '../_routes/email.js';
import { handler as exportHandler } from '../_routes/export.js';
import { handler as leadsImport } from '../_routes/leads-import.js';
import { handler as lists } from '../_routes/lists.js';
import { handler as log } from '../_routes/log.js';
import { handler as orders } from '../_routes/orders.js';
import { handler as posts } from '../_routes/posts.js';
import { handler as projects } from '../_routes/projects.js';
import { handler as pushSubscribe } from '../_routes/push-subscribe.js';
import { handler as quotes } from '../_routes/quotes.js';
import { handler as sendEmail } from '../_routes/send-email.js';
import { handler as settings } from '../_routes/settings.js';
import { handler as stripeEvents } from '../_routes/stripe-events.js';
import { handler as stripeReconcile } from '../_routes/stripe-reconcile.js';
import { handler as submissions } from '../_routes/submissions.js';
import { handler as suggestions } from '../_routes/suggestions.js';
import { handler as team } from '../_routes/team.js';

const ROUTES = {
  'analytics': route(analytics, { methods: ['GET'] }),
  'backup': route(backup, { methods: ['GET'] }),
  'calendly-events': route(calendlyEvents, { methods: ['GET'] }),
  /* Billy's Call Room: every caller endpoint is this one route behind the caller guard (role: 'caller', never the admin cookie); the door is its sign in and sign out, public and rate limited. The action is ?a= from the rewrite (/api/caller/<action>). */
  'caller': route(caller, { role: 'caller', methods: ['GET', 'POST'], maxBody: 64 * 1024 }),
  'caller-door': route(callerDoor, { role: 'public', methods: ['POST'], maxBody: 4 * 1024 }),
  'client-app': route(clientApp, { methods: ['GET', 'POST'], maxBody: 4 * 1024 }),
  'call-leads': route(callLeads, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 1024 * 1024 }),
  'concept-packs': route(conceptPacks, { methods: ['GET', 'POST', 'PATCH'] }),
  'concept-sets': route(conceptSets, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 512 * 1024 }),
  'docs': route(docs, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 512 * 1024 }),
  'stickies': route(stickies, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 16 * 1024 }),
  'forms': route(forms, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 64 * 1024 }),
  /* The email system: one route, the action in ?a= from the rewrite (/api/admin/email/<action>); the route file holds each action's own method list. */
  'email': route(email, { methods: ['GET', 'POST', 'PUT'], maxBody: 256 * 1024 }),
  'export': route(exportHandler, { methods: ['GET'] }),
  'lists': route(lists, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 256 * 1024 }),
  'suggestions': route(suggestions, { methods: ['GET', 'PATCH'] }),
  'leads-import': route(leadsImport, { methods: ['POST'], maxBody: 2 * 1024 * 1024 }),
  'log': route(log, { methods: ['GET', 'POST', 'DELETE'], maxBody: 16 * 1024 }),
  'send-email': route(sendEmail, { methods: ['POST'], maxBody: 16 * 1024 }),
  'orders': route(orders, { methods: ['GET', 'POST', 'PATCH'] }),
  'posts': route(posts, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 256 * 1024 }),
  'projects': route(projects, { methods: ['GET', 'POST', 'PATCH'] }),
  'push-subscribe': route(pushSubscribe, { methods: ['POST'], maxBody: 8 * 1024 }),
  /* The Quotes page: one document per quote (api/_routes/quotes.js). */
  'quotes': route(quotes, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxBody: 256 * 1024 }),
  'settings': route(settings, { methods: ['GET', 'POST', 'PATCH'], maxBody: 64 * 1024 }),
  'stripe-events': route(stripeEvents, { methods: ['GET'] }),
  'stripe-reconcile': route(stripeReconcile, { methods: ['POST'], maxBody: 4 * 1024 }),
  'submissions': route(submissions, { methods: ['GET', 'PATCH', 'DELETE'] }),
  /* Rob's side of Billy: the access page and Billy's day (admin only). */
  'team': route(team, { methods: ['GET', 'PATCH', 'POST'], maxBody: 16 * 1024 }),
};

function routeName(req) {
  const q = req.query?.r;
  if (typeof q === 'string' && q) return q;
  if (Array.isArray(q) && q[0]) return q[0];
  try { return new URL(req.url, 'http://localhost').searchParams.get('r') || ''; } catch { return ''; }
}

export default function handler(req, res) {
  const fn = ROUTES[routeName(req)];
  if (!fn) return res.status(404).json({ error: 'not found' });
  return fn(req, res);
}
