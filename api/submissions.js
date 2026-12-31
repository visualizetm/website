import { getDb } from './_lib/mongo.js';
import { adminOrigin } from './_lib/config.js';
import { sendPush, sendEmail } from './_lib/notify.js';
import { orderFromSubmission } from './_lib/orders.js';
import { route, clientIp } from './_lib/handler.js';
import { rateKey, rateState, rateHit } from './_lib/limit.js';
import { tickFormReceived } from './_lib/deal-tick.js';

// Public endpoint: receives every form submission on the site
// (/start briefs, shop orders, and the review form at /review).

const HOUR = 60 * 60 * 1000;
const REVIEWS_PER_HOUR = 3;
const FORMS_PER_HOUR = 10; // start, contact, other: security audit, finding 4
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* Text from the public: trimmed, capped, and with control characters other
 * than newline and tab removed, so nothing that arrives here can carry a
 * CR, an escape sequence or a null into the database, the CSV or an email. */
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const REF_RE = /^[A-Za-z0-9_-]{3,80}$/;
const REF_PREFIX = 10;
/* The client a referral code names: a published showcase slug, else a portal token that starts with the code (ten characters
 * or more, so a short code never matches by prefix). Unknown: the code alone, so Rob still sees it came with one. */
async function resolveReferral(db, code) {
  const leads = db.collection('call_leads');
  const esc = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let lead = await leads.findOne({ deleted: { $ne: true }, 'showcase.published': true, 'showcase.slug': code }, { projection: { business: 1 } });
  if (!lead && code.length >= REF_PREFIX) lead = await leads.findOne({ deleted: { $ne: true }, 'portal.token': { $regex: `^${esc}` } }, { projection: { business: 1 } });
  return { code, leadId: lead ? String(lead._id) : '', business: lead ? String(lead.business || '').slice(0, 120) : '' };
}

/* The form's own answers. They used to be stored as whatever object the
 * request sent (any depth, 256KB of it). Now: at most 40 keys, each key up
 * to 60 characters of letters, digits, space, underscore, dot and hyphen,
 * every value a string of up to 3000 characters (an array joins with a
 * comma, anything else is stringified), so the Submissions screen, the CSV
 * export and the email always see flat text. */
const FIELDS_MAX = 40;
const FIELD_KEY = /^[A-Za-z0-9 _.\-]{1,60}$/;
export function normalizeFields(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= FIELDS_MAX) break;
    const key = String(k).trim();
    if (!FIELD_KEY.test(key)) continue;
    const text = Array.isArray(v) ? v.map(x => (typeof x === 'object' ? JSON.stringify(x) : String(x ?? ''))).join(', ')
      : v && typeof v === 'object' ? JSON.stringify(v)
      : String(v ?? '');
    out[key] = clean(text, 3000);
  }
  return out;
}

async function handler(req, res) {

  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  const isReview = b.type === 'review';
  const name = clean(b.name, 200);
  const email = clean(b.email, 200);

  /* The review form asks for an email only if they want a reply, so it is
   * optional there and validated only when it is filled in. Every other
   * form still requires a real address; that is how Rob answers them. */
  if (!name) return res.status(400).json({ error: 'name required' });
  if (isReview ? (email && !isEmail(email)) : !isEmail(email)) {
    return res.status(400).json({ error: isReview ? 'that email address is not valid' : 'name and valid email required' });
  }

  if (isReview) {
    const rating = Math.round(Number(b.rating ?? 0));
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'a rating of 1 to 5 is required' });
    if (!String(b.text || '').trim()) return res.status(400).json({ error: 'the review itself is required' });
  }

  const doc = {
    // Prompt 11: 'review' is the website review form (name, rating, text, business), additive.
    type: ['start', 'shop-order', 'contact', 'review'].includes(b.type) ? b.type : 'other',
    projectType: clean(b.projectType, 60),
    name,
    business: clean(b.business, 200),
    email,
    phone: clean(b.phone, 60),
    fields: normalizeFields(b.fields),
    status: 'new',
    read: false,
    notes: '',
    createdAt: new Date(),
  };

  /* Referral (portal prompt 4): a brief may carry the code from a client's referral link (their showcase slug, or the first
   * ten characters of their portal token). The code is kept as sent; the client it names is resolved below, once. */
  const refCode = doc.type === 'start' && REF_RE.test(String(b.referredBy ?? '').trim()) ? String(b.referredBy).trim() : '';

  if (doc.type === 'review') {
    /* The review form's own fields. slug is the published client's showcase
     * slug from /review/<slug>, which is what lets the Reviews screen offer
     * the matching client in one tap. Additive: an older review simply has
     * no slug. */
    doc.fields = {
      ...doc.fields,
      rating: Math.max(1, Math.min(5, Math.round(Number(b.rating ?? doc.fields.rating) || 0))),
      text: clean(b.text ?? doc.fields.text, 3000),
      slug: clean(b.slug || doc.fields.slug, 100).replace(/[^a-z0-9-]/gi, ''),
    };
  }

  /* The honeypot: a field positioned off screen and out of the tab order,
   * so only something filling the form programmatically ever puts anything
   * in it. Answer exactly as a success answers, store nothing, and do not
   * even open a database connection over it. */
  if (String(b.company || '').trim()) return res.status(200).json({ ok: true });

  const db = await getDb();

  /* Every form is rate limited per sender now, not only reviews: ten an
   * hour for a brief or a contact, three for a review, the IP hashed into
   * the key, the window rolling. */
  const key = rateKey(doc.type === 'review' ? 'review' : 'form', clientIp(req));
  const limit = await rateState(db, key, { max: doc.type === 'review' ? REVIEWS_PER_HOUR : FORMS_PER_HOUR, windowMs: HOUR });
  if (limit.exceeded) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: doc.type === 'review' ? 'That is a few reviews in one hour. Give it a little while and try again.' : 'That is a lot of messages in one hour. Give it a little while and try again.' });
  }
  await rateHit(db, key, limit.hits);
  if (refCode) doc.referredBy = await resolveReferral(db, refCode);
  const { insertedId } = await db.collection('submissions').insertOne(doc);
  const id = insertedId.toString();

  /* CRM revamp, step 4: a brief or a contact is a lead. Match an existing
     record by email, then by the last ten digits of the phone; link the
     submission to it and leave its stage alone (a nurture or a declined
     record stays where Rob put it). No match: a new record in triage, with
     the submission linked, so the pile sorts it like any other. */
  let fromTest = false; // it came from the test client: Rob's push says so
  if (doc.type === 'start' || doc.type === 'contact') {
    try {
      const leadsCol = db.collection('call_leads');
      const digits = String(doc.phone || '').replace(/\D/g, '');
      const last10 = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.slice(-10);
      const emailRx = doc.email ? new RegExp(`^${doc.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') : null;
      let lead = emailRx ? await leadsCol.findOne({ deleted: { $ne: true }, $or: [{ email: emailRx }, { 'afterCall.email': emailRx }] }, { projection: { _id: 1, isTest: 1 } }) : null;
      if (!lead && last10.length === 10) {
        const byPhone = await leadsCol.find({ deleted: { $ne: true }, phone: { $regex: last10.slice(-4) + '$' } }).project({ _id: 1, phone: 1, isTest: 1 }).limit(50).toArray();
        lead = byPhone.find(l => { const d = String(l.phone || '').replace(/\D/g, ''); return (d.length === 11 && d.startsWith('1') ? d.slice(1) : d.slice(-10)) === last10; }) || null;
      }
      if (!lead) {
        const now = new Date();
        const r = await leadsCol.insertOne({ business: doc.business || doc.name, askFor: doc.name, email: doc.email, phone: doc.phone, stage: 'triage', callStatus: 'not-called', priority: 'warm', socials: {}, callLog: [], notes: '', createdAt: now, updatedAt: now });
        lead = { _id: r.insertedId };
      }
      fromTest = lead.isTest === true;
      await db.collection('submissions').updateOne({ _id: insertedId }, { $set: { linkedLeadId: String(lead._id) } });
      /* Referred by lands on the lead too, new or matched, unless it already says who sent them; never on the referrer's own record. */
      if (doc.referredBy && String(doc.referredBy.leadId || '') !== String(lead._id)) await leadsCol.updateOne({ _id: lead._id, referredBy: { $exists: false } }, { $set: { referredBy: doc.referredBy } });
      if (doc.type === 'start') await tickFormReceived(leadsCol, lead._id);
    } catch { /* the submission is the record; the link is a convenience */ }
  }

  // Prompt 11: a shop order is also a print order (orders collection), so the
  // Print Orders screen fills itself in. Best effort; the submission is the record.
  if (doc.type === 'shop-order') {
    try { await db.collection('orders').insertOne(orderFromSubmission({ ...doc, _id: insertedId })); } catch { /* backfilled from the Orders screen */ }
  }

  const kind = doc.type === 'shop-order' ? 'Shop order' : doc.type === 'review' ? 'Review' : `${doc.projectType || 'Project'} inquiry`;
  const who = doc.business || doc.name;

  // Notifications are best-effort, never fail the client's submit over them.
  // Owner preferences (Settings → Notifications) can switch either channel off.
  let prefs = {};
  try { prefs = await db.collection('settings').findOne({ _id: 'prefs' }) || {}; } catch { /* default on */ }
  try {
    await Promise.allSettled([
      prefs.pushEnabled === false ? Promise.resolve() : sendPush(await getDb(), {
        title: `New ${kind}: ${who}`,
        body: `${doc.name} · ${doc.email}`,
        url: `${adminOrigin()}/?submission=${id}`,
        kind: 'event',
        category: doc.type === 'review' ? 'client' : 'leads',
        test: fromTest,
      }),
      prefs.emailEnabled === false ? Promise.resolve() : sendEmail({
        subject: `New ${kind}: ${who}`,
        fromName: doc.name,
        replyTo: doc.email,
        fields: {
          Name: doc.name,
          Business: doc.business || 'n/a',
          Email: doc.email,
          Phone: doc.phone || 'n/a',
          Type: doc.type,
          ...doc.fields,
          'Open in Admin': `${adminOrigin()}/?submission=${id}`,
        },
      }),
    ]);
  } catch { /* stored, that's what matters */ }

  return res.status(200).json({ ok: true, id });
}
export default route(handler, { methods: ['POST'], admin: false, maxBody: 128 * 1024 });
