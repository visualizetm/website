/* Client pushes (portal prompt 4). One push per client at most every six hours, batched: whatever is new since the last push
 * goes out as one message (things to do, things to approve, files ready, the payment that waits). The keys of what has been pushed
 * live on the record as portal.pushSeen; a new key is a reason to push, a seen one never is. clientPushTick runs after the
 * writes that can add a key (a client task, an approval, an invoice sent, a payment, a project's deliverables) and the
 * reminders cron sweeps every client with a device, so a push held back by the six hour rule goes out on the next sweep. The sweep
 * keeps the client's quiet hours (9 PM to 8 AM New York, plannerPush.js): nobody is waiting on it, so what is new then goes out at 8.
 *
 * Several businesses on one account (the portal builder): the devices are the home lead's, so a linked business the client can see
 * asks the home lead whether there is one to ring and opens its own page, /b/<id>. What was pushed and when stays on the business,
 * so its six hours are its own. A business that is not shown pushes nothing. */
import { clientItems, approvalsOf, filesProject, paidInFull, portalPath, portalStateOf, CLIENT_APP_BASE } from './portalModules.js';
import { owedPayment } from './portalAccount.js';
import { sendClientPush } from './notify.js';
import { appBase, deviceLeadId } from './clientDevices.js';
import { leadKey } from './clientSession.js';
import { clientQuiet } from './plannerPush.js';
import { NOT_TEST } from './testClient.js';

export const CLIENT_PUSH_GAP_MS = 6 * 60 * 60 * 1000;
export const PUSH_SEEN_KEPT = 200;
/* The client app (client app job): a push opens the business's home on the app host, never a token. */
export const SITE = CLIENT_APP_BASE;
/* The sender, swappable so a test can watch it; nothing else writes here. */
export const senders = { client: sendClientPush };

/** Every key that could earn a push right now, from what the portal shows and nothing else: a card I switched off says nothing, a task
 *  they wrote for themselves is no news to them (clientItems leaves it out), and of the invoices it is the one payment Needs you asks
 *  for (owedPayment), so a plan's later payments each ping when their turn comes. */
export function clientPushKeys(lead, projects, now = Date.now()) {
  const keys = []; const on = (id) => portalStateOf(lead, id) !== 'off';
  if (on('needs_you')) for (const it of clientItems(lead, projects)) keys.push(`needs:${it.id}`);
  if (on('approvals')) for (const a of approvalsOf(lead, now)) if (a.status === 'pending') keys.push(`appr:${a.id}:${a.requestedAt || ''}`);
  const fp = on('files') ? filesProject(lead, projects) : null;
  if (fp && paidInFull(fp, now)) keys.push(`files:${String(fp._id)}`);
  const pay = owedPayment(lead, projects, {}, now);
  if (pay) keys.push(`inv:${pay._id}:${pay._sentAt}`);
  return keys;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** The one message for a set of fresh keys. */
export function clientPushMessage(lead, fresh) {
  const n = (prefix) => fresh.filter(k => k.startsWith(prefix)).length;
  const needs = n('needs:'); const appr = n('appr:'); const files = n('files:'); const inv = n('inv:');
  const parts = [];
  if (needs) parts.push(plural(needs, 'thing to do', 'things to do'));
  if (appr) parts.push(plural(appr, 'thing to approve', 'things to approve'));
  if (files) parts.push('your files are ready');
  if (inv) parts.push(plural(inv, 'payment to make', 'payments to make'));
  const onlyFiles = files && !needs && !appr && !inv;
  const body = parts.length ? parts.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : 'Open your portal.';
  const waiting = needs + appr + inv;
  return { title: onlyFiles ? 'Your files are ready' : `${plural(waiting, 'thing needs', 'things need')} you`, body, url: `${SITE}${appBase(lead) || '/'}` };
}

/** The lead whose portal and devices a push about this lead goes through: itself, the home lead for a linked business the client
 *  can see, or null (not shown, or a home that is gone). */
async function portalHolder(leads, lead) {
  const id = deviceLeadId(lead);
  if (!id) return null;
  return id === String(lead._id) ? lead : leads.findOne({ _id: leadKey(id), deleted: { $ne: true } }, { projection: { 'portal.token': 1, 'portal.pushDevices': 1 } });
}
/** Push this client once if something is new and six hours have passed since the last push. */
export async function clientPushTick(db, leadId, { now = Date.now() } = {}) {
  const leads = db.collection('call_leads');
  const lead = await leads.findOne({ _id: leadId, deleted: { $ne: true } }, { projection: { business: 1, portal: 1, checklists: 1 } });
  const holder = lead ? await portalHolder(leads, lead) : null;
  if (!holder || !(Number(holder.portal?.pushDevices) > 0) || !portalPath(holder)) return { sent: false, reason: 'no devices' };
  const projects = await db.collection('projects').find({ leadId: String(lead._id) }).project({ leadId: 1, name: 1, kind: 1, stage: 1, archived: 1, createdAt: 1, invoices: 1, schedule: 1, plan: 1, deliveredAt: 1, deliverables: 1, checklists: 1 }).limit(50).toArray();
  const keys = clientPushKeys(lead, projects, now);
  const seen = new Set(Array.isArray(lead.portal.pushSeen) ? lead.portal.pushSeen : []);
  const fresh = keys.filter(k => !seen.has(k));
  if (!fresh.length) return { sent: false, reason: 'nothing new' };
  const lastAt = lead.portal.lastClientPushAt;
  const last = Date.parse(lastAt || '') || 0;
  if (now - last < CLIENT_PUSH_GAP_MS) return { sent: false, reason: 'within six hours', pending: fresh.length };
  const msg = clientPushMessage(lead, fresh);
  /* Stamped before the send and only over the stamp just read, so a write and the cron at the same moment are one push. */
  const took = await leads.updateOne({ _id: lead._id, 'portal.lastClientPushAt': lastAt === undefined ? { $exists: false } : lastAt }, { $set: { 'portal.pushSeen': [...seen, ...fresh].slice(-PUSH_SEEN_KEPT), 'portal.lastClientPushAt': new Date(now).toISOString() } });
  if (!took.matchedCount) return { sent: false, reason: 'already pushed' };
  try { await senders.client(db, String(lead._id), msg); } catch { /* a dead device never earns a repeat; the next sweep carries new keys only */ }
  return { sent: true, fresh: fresh.length, message: msg };
}

/** The cron's sweep: every client with a device, one tick each, and one for each business linked and shown on their account. */
export async function clientPushSweep(db, now = Date.now()) {
  if (clientQuiet(now)) return { checked: 0, sent: 0 };
  const col = db.collection('call_leads');
  const homes = await col.find({ ...NOT_TEST, deleted: { $ne: true }, 'portal.pushDevices': { $gt: 0 } }).project({ _id: 1 }).limit(500).toArray();
  const linked = homes.length ? await col.find({ ...NOT_TEST, deleted: { $ne: true }, 'portal.homeId': { $in: homes.map(l => String(l._id)) }, 'portal.shown': true }).project({ _id: 1 }).limit(500).toArray() : [];
  const had = new Set(homes.map(l => String(l._id)));
  const leads = [...homes, ...linked.filter(l => !had.has(String(l._id)))];
  let sent = 0;
  for (const l of leads) { try { const r = await clientPushTick(db, l._id, { now }); if (r.sent) sent += 1; } catch { /* one client's failure never stops the sweep */ } }
  return { checked: leads.length, sent };
}
