import { getDb } from '../_lib/mongo.js';
import { withoutCode } from '../_lib/clientSession.js';

/* GET /api/admin/backup: every collection as one JSON download named
 * visualize-backup-YYYY-MM-DD.json. push_subscriptions, raw Stripe payloads,
 * the rate limiter documents (rate:*) and the client error log are left
 * out: the backup is the data, not the plumbing. Restore is out of scope
 * (the file is for safekeeping). A client's code (portal.code) goes in as its status only, never the hash or the salt:
 * four digits behind a leaked hash are ten thousand guesses away (client app job). */
const COLLECTIONS = ['call_leads', 'submissions', 'projects', 'orders', 'concept_packs', 'docs', 'quotes', 'settings', 'stripe_events'];

export async function handler(req, res) {
  const db = await getDb();
  const out = { app: 'visualize-admin', version: 1, createdAt: new Date().toISOString(), collections: {} };
  for (const name of COLLECTIONS) {
    const rows = await db.collection(name).find({}).limit(20000).toArray();
    out.collections[name] = name === 'stripe_events' ? rows.map(r => { const { raw, ...rest } = r; return rest; }) : name === 'settings' ? rows.filter(r => !/^rate:/.test(String(r._id)) && r._id !== 'client-log' && r._id !== 'gcal') : name === 'call_leads' ? rows.map(withoutCode) : rows;
  }
  await db.collection('settings').updateOne({ _id: 'health' }, { $set: { lastBackupAt: new Date(), updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  const stamp = out.createdAt.slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="visualize-backup-${stamp}.json"`);
  return res.status(200).send(JSON.stringify(out));
}