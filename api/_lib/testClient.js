/* The test client (desktop job, Part 7): one lead with `isTest: true`, full of pretend data, that works for real and counts nowhere.
 *
 *   NOT_TEST               spread into every read that counts, lists, sweeps or publishes: `find({ ...NOT_TEST, stage: 'client' })`.
 *                          A record with no isTest is a real one, which every record written before this is.
 *   isTest(row)            a lead, or anything made for it (a project, post, quote, form, doc, concept set...), is the test client's.
 *   realOnly(rows)         a list without them (src/lib/testClient.js is the browser's half).
 *   testStamp(db, leadId)  what a route adds to a document it makes for a lead: { isTest: true } on the test client, else {}. Read
 *                          from the lead, never from the request.
 *   testMoved(db, leadId)  the same for a document that moves to another lead (a quote, a print order, a concept set): true or false.
 *   testLeadIds(db)        the test client's id as a string, for a read that only knows a lead by its id (submissions, dial lists).
 *
 * What fills it, empties it and turns it off is api/_lib/testReset.js. */
import { leadKey } from './clientSession.js';

export const NOT_TEST = { isTest: { $ne: true } };
export const isTest = (row) => !!row && typeof row === 'object' && row.isTest === true;
export const realOnly = (rows) => (Array.isArray(rows) ? rows.filter(r => !isTest(r)) : []);

export async function testStamp(db, leadId) {
  const id = String(leadId ?? '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return {};
  const lead = await db.collection('call_leads').findOne({ _id: leadKey(id) }, { projection: { isTest: 1 } });
  return isTest(lead) ? { isTest: true } : {};
}
export const testMoved = async (db, leadId) => ({ isTest: isTest(await testStamp(db, leadId)) });
export async function testLeadIds(db) {
  return (await db.collection('call_leads').find({ isTest: true }).project({ _id: 1 }).toArray()).map(l => String(l._id));
}
