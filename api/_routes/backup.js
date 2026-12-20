import { getDb } from '../_lib/mongo.js';
import { withoutCode } from '../_lib/clientSession.js';

/* GET /api/admin/backup: every collection as one JSON download named
 * visualize-backup-YYYY-MM-DD.json. push_subscriptions, raw Stripe payloads,
 * the rate limiter documents (rate:*) and the client error log are left
 * out: the backup is the data, not the plumbing. Restore is out of scope
 * (the file is for safekeeping). A client's code (portal.code) goes in as its status only, never the hash or the salt:
 * four digits behind a leaked hash are ten thousand guesses away (client app job). */
/* Stored secrets never ride in the backup (Calendar job, part A): the Calendar connection's settings document is left out whole,
 * the Gmail connection keeps its address and date but loses its encrypted refresh token, and any key below that holds a secret
 * is dropped wherever it sits. A restore asks Rob to Connect again, which is the point. */
const SECRET_KEYS = new Set(['refreshToken', 'refresh_token', 'accessToken', 'access_token', 'passHash', 'passSalt', 'clientSecret', 'client_secret', 'pinEnc']); // pinEnc: a shared form's sealed PIN (portal fixes, M3)
export function withoutSecrets(v) {
  if (Array.isArray(v)) return v.map(withoutSecrets);
  if (!v || typeof v !== 'object' || v instanceof Date || v._bsontype || typeof v.toHexString === 'function') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!SECRET_KEYS.has(k)) out[k] = withoutSecrets(x);
  return out;
}
const settingsRow = (r) => { if (r?.gmail && typeof r.gmail === 'object') { const { token, ...gmail } = r.gmail; void token; return { ...r, gmail }; } return r; };
const COLLECTIONS = ['call_leads', 'submissions', 'projects', 'orders', 'concept_packs', 'docs', 'stickies', 'quotes', 'forms', 'form_responses', 'settings', 'stripe_events'];

export async function handler(req, res) {
  const db = await getDb();
  const out = { app: 'visualize-admin', version: 1, createdAt: new Date().toISOString(), collections: {} };
  for (const name of COLLECTIONS) {
    const rows = await db.collection(name).find({}).limit(20000).toArray();
    out.collections[name] = name === 'stripe_events' ? rows.map(r => { const { raw, ...rest } = r; return rest; }) : name === 'settings' ? rows.filter(r => !/^rate:/.test(String(r._id)) && r._id !== 'client-log' && r._id !== 'gcal').map(settingsRow) : name === 'call_leads' ? rows.map(withoutCode) : rows;
    out.collections[name] = withoutSecrets(out.collections[name]);
  }
  await db.collection('settings').updateOne({ _id: 'health' }, { $set: { lastBackupAt: new Date(), updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  const stamp = out.createdAt.slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="visualize-backup-${stamp}.json"`);
  return res.status(200).send(JSON.stringify(out));
}