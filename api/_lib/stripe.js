import crypto from 'crypto';
import { clientPushTick } from './clientPush.js';
import { asRead } from './listWrite.js';

/* Stripe, read only (Prompt 12). The secret key and the webhook secret come
 * from the environment and nowhere else. Every helper degrades to
 * { configured: false } when a key is missing; nothing throws for that. */

const API = 'https://api.stripe.com/v1';
export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;
export const webhookConfigured = () => !!process.env.STRIPE_WEBHOOK_SECRET;

const CACHE_MS = 5 * 60e3;
const cache = globalThis._vzStripeCache || (globalThis._vzStripeCache = new Map());

/** GET a Stripe list endpoint with a 5 minute cache keyed on the path and params. */
export async function stripeGet(path, params = {}) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { configured: false, data: [] };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) { if (Array.isArray(v)) v.forEach(x => qs.append(`${k}[]`, x)); else if (v !== undefined && v !== null) qs.append(k, String(v)); }
  const url = `${API}${path}?${qs}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return { configured: true, cached: true, ...hit.body };
  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { configured: true, error: body?.error?.message || `Stripe ${res.status}`, data: [] };
  cache.set(url, { at: Date.now(), body });
  return { configured: true, cached: false, ...body };
}

/** POST a Stripe endpoint (form encoded, the API's shape). { ok, body } or { ok: false, error }; never throws. */
export async function stripePost(path, params = {}) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { ok: false, configured: false, error: 'not configured' };
  const form = new URLSearchParams();
  const put = (k, v) => { if (v && typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => put(`${k}[${kk}]`, vv)); else if (v !== undefined && v !== null) form.append(k, String(v)); };
  Object.entries(params).forEach(([k, v]) => put(k, v));
  try {
    const res = await fetch(`${API}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/x-www-form-urlencoded' }, body: form.toString(), signal: AbortSignal.timeout(8000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, configured: true, error: body?.error?.message || `Stripe ${res.status}` };
    return { ok: true, configured: true, body };
  } catch (e) { return { ok: false, configured: true, error: String(e?.message || e) }; }
}

/** A live payment link for one invoice (client portal, prompt 2 fix): a price for the amount, then a payment link carrying the
 * invoice, lead and project ids in its metadata so the webhook matches it exactly. { url, id } or null when Stripe is not
 * configured or refused; the caller falls back to the studio link from Settings. */
export async function createPaymentLink({ amount, label, invoiceId, leadId, projectId = '' }) {
  const cents = Math.round(Number(amount) * 100);
  if (!stripeConfigured() || !(cents > 0) || !invoiceId) return null;
  const price = await stripePost('/prices', { currency: 'usd', unit_amount: cents, product_data: { name: String(label || 'Invoice').slice(0, 120) } });
  if (!price.ok || !price.body?.id) return null;
  const link = await stripePost('/payment_links', { 'line_items[0][price]': price.body.id, 'line_items[0][quantity]': 1, metadata: { invoiceId: String(invoiceId).slice(0, 40), leadId: String(leadId || '').slice(0, 40), projectId: String(projectId || '').slice(0, 40) } });
  if (!link.ok || !link.body?.url) return null;
  return { url: String(link.body.url).slice(0, 400), id: String(link.body.id || '').slice(0, 80) };
}
/** The invoice with its own link, made now if it has none. Never throws; an invoice without a link stays as it was. `test` is the lead's own
 *  isTest: the test client's invoices are pretend, so Stripe is never asked about one. */
export async function attachPaymentLink(invoice, { leadId, projectId = '', test = false } = {}) {
  if (!invoice || invoice.payUrl || test) return invoice;
  const made = await createPaymentLink({ amount: invoice.amount, label: invoice.label, invoiceId: invoice.id, leadId, projectId });
  return made ? { ...invoice, payUrl: made.url, paymentLinkId: made.id } : invoice;
}

/** Stripe-Signature: t=<ts>,v1=<hex>. Signed payload is `${t}.${rawBody}`. */
export function verifyStripeSignature(rawBody, header, secret, toleranceSec = 300) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map(p => p.split('=').map(x => x.trim())).filter(p => p.length === 2));
  const t = Number(parts.t); const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected); const b = Buffer.from(v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ── Matching (mirrors src/lib/events.js matchCalendly order, minus the uri) ── */
const STOP = new Set(['the', 'and', 'of', 'llc', 'inc', 'co', 'company', 'a']);
export const normName = (v) => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w && !STOP.has(w)).join(' ');
export const last10 = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };

/** Email, then phone, then normalized business or contact name. Clients first, then any live lead. */
export async function matchClient(db, { email, phone, name }) {
  const col = db.collection('call_leads');
  const live = { deleted: { $ne: true } };
  const e = String(email || '').trim().toLowerCase();
  if (e) {
    const rows = await col.find({ ...live, $or: [{ email: new RegExp(`^${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }, { 'afterCall.email': new RegExp(`^${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] }).limit(5).toArray();
    const hit = rows.find(r => r.stage === 'client') || rows[0];
    if (hit) return hit;
  }
  const p = last10(phone);
  if (p) {
    const rows = await col.find({ ...live, phone: { $exists: true, $ne: '' } }).project({ phone: 1, stage: 1, business: 1 }).limit(2000).toArray();
    const hit = rows.filter(r => last10(r.phone) === p).sort((a, b) => (a.stage === 'client' ? 0 : 1) - (b.stage === 'client' ? 0 : 1))[0];
    if (hit) return col.findOne({ _id: hit._id });
  }
  const n = normName(name);
  if (n) {
    const rows = await col.find({ ...live, stage: { $in: ['client', 'won'] } }).project({ business: 1, askFor: 1, stage: 1 }).limit(2000).toArray();
    const hit = rows.find(r => normName(r.business) === n || normName(r.askFor) === n);
    if (hit) return col.findOne({ _id: hit._id });
  }
  return null;
}

/* ── Normalizing Stripe objects into stripe_events rows ─────────── */
const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const trim = (o) => { try { const s = JSON.stringify(o); return s.length > 4000 ? s.slice(0, 4000) : s; } catch { return ''; } };

/** { id, type, amount, currency, customerEmail, customerName, description, subscriptionId, paymentLinkId, paymentIntentId, at, raw } from a Stripe event. */
export function normalizeEvent(ev) {
  const o = ev.data?.object || {};
  const details = o.billing_details || o.customer_details || {};
  const amountCents = o.amount_paid ?? o.amount_total ?? o.amount ?? o.amount_captured ?? 0;
  const lineName = o.lines?.data?.[0]?.description || o.lines?.data?.[0]?.price?.nickname || o.line_items?.data?.[0]?.description || '';
  return {
    id: ev.id, type: ev.type,
    amount: Math.round(Number(amountCents) || 0) / 100, currency: String(o.currency || 'usd').toLowerCase(),
    customerEmail: String(o.customer_email || details.email || o.receipt_email || '').toLowerCase().slice(0, 200),
    customerName: String(o.customer_name || details.name || o.shipping?.name || '').slice(0, 200),
    customerPhone: String(details.phone || o.customer_phone || '').slice(0, 60),
    description: String(o.description || lineName || o.statement_descriptor || '').slice(0, 200),
    subscriptionId: String(o.subscription || (o.object === 'subscription' ? o.id : '') || '').slice(0, 80),
    paymentLinkId: String(o.payment_link || '').slice(0, 80),
    paymentIntentId: String(o.payment_intent?.id || o.payment_intent || '').slice(0, 80),
    at: new Date((ev.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    raw: trim(o),
  };
}

export const PAYMENT_TYPES = ['charge.succeeded', 'invoice.paid', 'checkout.session.completed'];
export const ALL_TYPES = [...PAYMENT_TYPES, 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'];

import { invoicesOf } from './invoices.js';
/* Stripe tells of one payment two or three times: the checkout session, the charge and the invoice, each an event of its own and in any
 * order. The payment intent is the payment, so the same intent is the same payment, and two intents are two payments however alike they
 * look (a second payment of the same amount, or one made again after a refund). An event with no intent (Stripe's newer invoices) is
 * the payment beside it when the client and the amount are the same, it is within half an hour, and that payment has not had an event
 * of its kind yet. */
const SAME_PAYMENT_MS = 30 * 60e3;
const TURNS = 8; // as the client's doors: read, ask for exactly what was read, and take another turn when it moved
async function samePayment(db, row, purchases) {
  const held = purchases.filter(p => p?.stripeEventId);
  if (!held.length) return null;
  const events = (await db.collection('stripe_events').find({ $or: [{ id: { $in: held.map(p => String(p.stripeEventId)) } }, { ledgerId: { $in: held.map(p => String(p.id)) } }] }).project({ id: 1, type: 1, at: 1, ledgerId: 1, paymentIntentId: 1 }).toArray()).filter(e => e.id !== row.id);
  const all = held.map(p => ({ p, evs: events.filter(e => e.id === p.stripeEventId || e.ledgerId === p.id) }));
  const intent = row.paymentIntentId || '';
  const known = intent ? all.find(({ evs }) => evs.some(e => e.paymentIntentId === intent)) : null;
  if (known) return known.p;
  const near = (e) => Math.abs(Date.parse(e.at) - Date.parse(row.at)) <= SAME_PAYMENT_MS;
  return all.find(({ p, evs }) => Math.abs(Number(p.amount) - row.amount) < 0.01 && evs.some(near) && evs.every(e => e.type !== row.type) && !(intent && evs.some(e => e.paymentIntentId)))?.p || null;
}
const open = (s) => s.status !== 'paid' && !s.ledgerId;
/* Which line this payment pays (client portal, prompt 2 fix), in order: the line whose own payment link was used; a
 * line with the same amount, due or past due; else the oldest open line Rob has sent, with the mismatch written on
 * it so the Money section says what happened. The ledger entry is written either way. */
function pickLine(row, mine) {
  const today = dayKey(new Date());
  let pick = null;
  if (row.paymentLinkId) for (const p of mine) { const item = invoicesOf(p).find(s => open(s) && s.paymentLinkId === row.paymentLinkId); if (item) { pick = { p, item }; break; } }
  if (!pick) for (const p of mine) { const item = invoicesOf(p).find(s => open(s) && Math.abs(Number(s.amount) - row.amount) < 0.01 && String(s.dueAt) <= today); if (item) { pick = { p, item }; break; } }
  if (!pick) {
    const sent = [];
    for (const p of mine) for (const s of invoicesOf(p)) if (open(s) && s.sentAt) sent.push({ p, item: s });
    sent.sort((a, b) => String(a.item.dueAt || '9999').localeCompare(String(b.item.dueAt || '9999')) || String(a.item.sentAt).localeCompare(String(b.item.sentAt)));
    if (sent[0]) pick = { ...sent[0], mismatch: `Paid $${row.amount} against $${Number(sent[0].item.amount) || 0} (${row.id})` };
  }
  return pick;
}
const openAgain = (s) => ({ ...s, status: s.sentAt ? 'sent' : 'draft', ledgerId: '', paidAt: '', stripeMismatch: '' });
/** One payment, one line, when two of its events each marked one at the same moment (on two projects neither write can see the other).
 *  Each looks again after its own write: the event that names the line (`linked`) keeps it and opens the other, the one that went by the
 *  amount opens its own. Answers '' when this line stands, else the project the payment is on. */
async function otherLine(projects, leadId, ledgerId, itemId, linked) {
  let elsewhere = '';
  for (let turn = 0; turn < TURNS; turn += 1) {
    const on = (await projects.find({ leadId, archived: { $ne: true } }).toArray()).flatMap(p => invoicesOf(p).filter(s => s.ledgerId === ledgerId).map(s => ({ p, id: s.id })));
    const other = on.find(x => x.id !== itemId);
    if (!other) break;
    if (!linked) elsewhere = String(other.p._id);
    const lose = linked ? other : on.find(x => x.id === itemId);
    if (!lose) break;
    await projects.updateOne({ _id: lose.p._id, ...asRead(lose.p, ['invoices']) }, { $set: { invoices: invoicesOf(lose.p).map(s => (s.id === lose.id ? openAgain(s) : s)), updatedAt: new Date() } });
  }
  return elsewhere;
}
/** The line this payment pays, marked with its ledger entry. With `linked` it is only the line whose own link was used, and the line
 *  the payment had been put on by its amount is open again. Lines are written over exactly the ones that were read. */
async function markLine(db, row, lead, ledgerId, linked = false) {
  const projects = db.collection('projects'); const leads = db.collection('call_leads');
  for (let turn = 0; turn < TURNS; turn += 1) {
    const mine = await projects.find({ leadId: String(lead._id), archived: { $ne: true } }).toArray();
    const pick = pickLine(row, mine);
    if (!pick || (linked && pick.item.paymentLinkId !== row.paymentLinkId)) return null;
    const { p, item, mismatch } = pick;
    const reopen = (s) => (linked && s.ledgerId === ledgerId ? openAgain(s) : s);
    const lines = invoicesOf(p).map(reopen);
    const took = await projects.updateOne({ _id: p._id, ...asRead(p, ['invoices']) }, { $set: { invoices: lines.map(s => (s.id === item.id ? { ...s, status: 'paid', ledgerId, paidAt: row.at, ...(mismatch ? { stripeMismatch: mismatch } : {}) } : s)), updatedAt: new Date() } });
    if (!took.matchedCount) continue;
    const onProject = (id) => leads.updateOne({ _id: lead._id, 'purchases.id': ledgerId }, { $set: { 'purchases.$.projectId': id } });
    await onProject(String(p._id));
    const elsewhere = await otherLine(projects, String(lead._id), ledgerId, item.id, linked);
    if (elsewhere) { await onProject(elsewhere); return null; }
    /* The email system (milestone 6): the paid event drafts the payment received email for Rob; loaded here, not at the top, since the send pipeline imports this file. */
    try { const { draftEmail } = await import('./email/drafts.js'); await draftEmail(db, { recordId: String(lead._id), projectId: String(p._id), invoiceId: item.id, templateId: 'payment_received' }); } catch { /* the ledger is written; the draft can be made from the record */ }
    if (p.kind === 'retainer' && lead.retainer) {
      const next = lines.filter(s => s.id !== item.id && open(s)).sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)))[0];
      await leads.updateOne({ _id: lead._id }, { $set: { 'retainer.nextBillAt': next?.dueAt || '' } });
    }
    return { projectId: String(p._id), itemId: item.id, mismatch: mismatch || '' };
  }
  return null;
}

/** Append the payment to the client's ledger and mark a matching invoice paid. Once per payment, however many events tell of it and
 *  however close together they land: the ledger entry is the claim, written over exactly the ledger that was read, and only the event
 *  that wrote it marks a line. A later event of the same payment adds nothing, except the one that names the line whose link was used:
 *  that moves the payment there when it had been put on another line by its amount. */
export async function applyPayment(db, row, lead) {
  const leads = db.collection('call_leads');
  for (let turn = 1; ; turn += 1) {
    const fresh = await leads.findOne({ _id: lead._id });
    const purchases = Array.isArray(fresh.purchases) ? fresh.purchases : [];
    const own = purchases.find(p => p?.stripeEventId === row.id);
    if (own) return { ledgerId: own.id, already: true };
    const had = await samePayment(db, row, purchases);
    if (had) {
      const moved = row.paymentLinkId ? await markLine(db, row, fresh, had.id, true) : null;
      return { ledgerId: had.id, already: true, ...(moved ? { marked: moved } : {}) };
    }
    const ledgerId = crypto.randomBytes(5).toString('hex');
    const entry = { id: ledgerId, label: row.description || `Stripe ${row.type.split('.')[0]}`, amount: row.amount, at: dayKey(row.at), notes: '', source: 'stripe', stripeEventId: row.id };
    /* Out of turns it is written all the same: money that came in is never left out of the ledger. */
    const last = turn === TURNS;
    const took = await leads.updateOne({ _id: lead._id, ...(last ? {} : asRead(fresh, ['purchases'])) }, { $push: { purchases: entry }, $set: { updatedAt: new Date() } });
    if (!took.matchedCount && !last) continue;
    const marked = await markLine(db, row, fresh, ledgerId);
    try { await clientPushTick(db, lead._id); } catch { /* the ledger is written; the sweep tries again */ }
    return { ledgerId, marked };
  }
}

/** Store (once) and try to match one event. Returns the stored row.
 * Idempotency (Prompt 15): the row is inserted first as a claim under the
 * unique index on id, before any ledger write. A retry that lands while the
 * first delivery is still running hits the duplicate key and returns
 * duplicate: true with no side effects; applyPayment also refuses a second
 * ledger entry for the same event id, and for another event of the same
 * payment. */
export async function ingestEvent(db, ev) {
  const col = db.collection('stripe_events');
  try { await col.createIndex({ id: 1 }, { unique: true }); } catch { /* exists */ }
  const row = { ...normalizeEvent(ev), matchedLeadId: '', ledgerId: '', receivedAt: new Date(), processedAt: null };
  try { await col.insertOne(row); } catch (e) { if (e?.code === 11000) return { row: await col.findOne({ id: row.id }), duplicate: true }; throw e; }
  const set = {};
  let matched = null;
  if (PAYMENT_TYPES.includes(row.type)) {
    const lead = await matchClient(db, { email: row.customerEmail, phone: row.customerPhone, name: row.customerName });
    if (lead) { const r = await applyPayment(db, row, lead); matched = lead; row.matchedLeadId = set.matchedLeadId = String(lead._id); row.ledgerId = set.ledgerId = r.ledgerId; }
  }
  if (row.type === 'customer.subscription.deleted' && row.subscriptionId) {
    const leads = db.collection('call_leads');
    const lead = await leads.findOne({ 'retainer.stripeSubscriptionId': row.subscriptionId });
    if (lead) { await leads.updateOne({ _id: lead._id }, { $set: { 'retainer.status': 'cancelled', 'retainer.nextBillAt': '', 'retainer.stripeCancelledAt': row.at, updatedAt: new Date() } }); row.matchedLeadId = set.matchedLeadId = String(lead._id); }
    const projects = db.collection('projects');
    const p = await projects.findOne({ 'plan.stripeSubscriptionId': row.subscriptionId });
    if (p) { await projects.updateOne({ _id: p._id }, { $set: { 'plan.stripeCancelled': true, 'plan.stripeCancelledAt': row.at, updatedAt: new Date() } }); if (!row.matchedLeadId) row.matchedLeadId = set.matchedLeadId = String(p.leadId); }
  }
  row.processedAt = set.processedAt = new Date();
  await col.updateOne({ id: row.id }, { $set: set });
  return { row, duplicate: false, lead: matched };
}

/** Health counters for the settings 'health' document and the Integrations card. */
export async function stripeHealth(db) {
  const col = db.collection('stripe_events');
  const [last, unmatched] = await Promise.all([
    col.find({}).sort({ receivedAt: -1 }).limit(1).toArray(),
    col.countDocuments({ type: { $in: PAYMENT_TYPES }, matchedLeadId: '' }),
  ]);
  return { configured: stripeConfigured(), webhookConfigured: webhookConfigured(), lastWebhookAt: last[0]?.receivedAt ? new Date(last[0].receivedAt).toISOString() : null, unmatched };
}
