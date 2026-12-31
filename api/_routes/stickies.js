import { ObjectId } from 'mongodb';
import { getDb } from '../_lib/mongo.js';
import { meetingStartMs } from '../_lib/meetings.js';

/* Sticky notes (stickies job): Rob's quick private notes, loose or attached to a client or lead and, through it, to that
 * lead's meeting. Admin only (route() guards it). Nothing else in api/ reads this collection: no client door, no portal,
 * planner, showcase, concepts or review read, no caller view, email, push, export or log line carries a sticky or its text
 * (stickies-test's privacy wall). The backup carries it, admin only like every other collection there.
 *
 *   GET    ?view=all|attached|loose|done|deleted   (all: every note not deleted, done ones too; deleted: the last 30 days)
 *          &lead=<id>  &meeting=<ISO instant>      { items }, newest edit first
 *   POST   { text, color, leadId, meetingAt, pinned, place }   { ok, item }
 *   PATCH  { id, set: { text, color, leadId, meetingAt, pinned, done, place } }   $set only, sanitize() is the whitelist
 *   PATCH  ?a=restore { id, set: { pinned, place } }  brings a deleted note back, and to its place on the screen when set says so
 *   DELETE { id }                                   Recently Deleted (deletedAt); nothing here removes a document
 *
 * leadId is cast to an ObjectId, must name a lead that exists and is kept as its string. meetingAt is the lead's meeting
 * start as an ISO instant (New York wall time through api/_lib/zone.js, the same rule bookMeeting writes by) and is only
 * taken while it matches that lead's meeting now; once stored it stays when the meeting passes, moves or is cancelled, so
 * the note reads "from the call on <date>" and is never re-attached by anything. A new leadId with no meetingAt clears the
 * meeting (it belonged to the other lead); leadId '' or null makes the note loose.
 *
 * place is where a note floats on the screen (desktop job, part 6): { x, y, folded }, x and y from 0 to 1 of the free space, so it
 * fits any window, 1 and 1 being the bottom right corner. Anything that is not a number from 0 to 1 is the corner.
 * pinned is one thing: the note stays on the screen of every admin page. Five is the most there (a sixth is a 409 and writes
 * nothing), and a note marked done or deleted lets go of the screen in the same write, its place kept for the Undo. */
export const STICKY_COLORS = ['yellow', 'pink', 'blue', 'green', 'gray'];
export const MAX_TEXT = 2000;
export const MAX_PINNED = 5;
const MAX_LIVE = 3000;
const RESTORE_DAYS = 30;
const VIEWS = ['all', 'attached', 'loose', 'done', 'deleted'];

const oid = (v) => { try { return /^[a-f\d]{24}$/i.test(String(v)) ? new ObjectId(String(v)) : null; } catch { return null; } };
/** Plain text only: control characters other than a newline or a tab go, then trimmed and capped. */
export const cleanText = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, MAX_TEXT);
export const cleanColor = (v) => (STICKY_COLORS.includes(v) ? v : 'yellow');
/** { x, y, folded }: both numbers from 0 to 1, else the corner; folded only when it is true. Nothing else rides along. */
export function cleanPlace(v) {
  const ok = (n) => typeof n === 'number' && n >= 0 && n <= 1;
  const at = v && ok(v.x) && ok(v.y) ? { x: Math.round(v.x * 1e4) / 1e4, y: Math.round(v.y * 1e4) / 1e4 } : { x: 1, y: 1 };
  return { ...at, folded: v?.folded === true };
}
const isoOf = (v) => { const ms = Date.parse(String(v ?? '')); return Number.isFinite(ms) ? new Date(ms).toISOString() : null; };

/** The whitelist: the fields a request may write, and nothing else. leadId and meetingAt are checked against the database
 *  by the handler; done becomes the doneAt stamp. */
function sanitize(b) {
  const out = {};
  if (!b || typeof b !== 'object') return out;
  if ('text' in b) out.text = cleanText(b.text);
  if ('color' in b) out.color = cleanColor(b.color);
  if ('pinned' in b) out.pinned = b.pinned === true;
  if ('place' in b) out.place = cleanPlace(b.place);
  if ('done' in b) out.doneAt = b.done === true ? new Date() : null;
  if (b.done === true) out.pinned = false;
  if ('leadId' in b) out.leadId = b.leadId === null || b.leadId === '' ? null : String(b.leadId);
  if ('meetingAt' in b) out.meetingAt = b.meetingAt === null || b.meetingAt === '' ? null : String(b.meetingAt);
  return out;
}

/** Resolves leadId and meetingAt in place: { error } when either is refused. */
async function checkAttach(db, out, cur) {
  if ('leadId' in out && out.leadId !== null) {
    const _id = oid(out.leadId);
    const lead = _id ? await db.collection('call_leads').findOne({ _id }, { projection: { meeting: 1 } }) : null;
    if (!lead) return { error: 'that client was not found' };
    out.leadId = String(lead._id);
  }
  const leadId = 'leadId' in out ? out.leadId : cur?.leadId || null;
  if ('leadId' in out && out.leadId !== (cur?.leadId || null) && !('meetingAt' in out)) out.meetingAt = null;
  if (leadId === null && 'leadId' in out) out.meetingAt = null;
  if ('meetingAt' in out && out.meetingAt !== null) {
    if (!leadId) return { error: 'a meeting needs its client' };
    const at = isoOf(out.meetingAt);
    const lead = await db.collection('call_leads').findOne({ _id: oid(leadId) }, { projection: { meeting: 1 } });
    const start = meetingStartMs(lead?.meeting);
    if (!at || !Number.isFinite(start) || Date.parse(at) !== start) return { error: 'that is not this client\'s meeting' };
    out.meetingAt = at;
  }
  return {};
}

/** Is the screen full (five other notes on it)? */
const screenFull = async (col, but) => (await col.find({ deletedAt: null, doneAt: null, pinned: true }).limit(200).toArray()).filter(s => String(s._id) !== String(but || '')).length >= MAX_PINNED;
const FULL = { error: 'five is the most on screen' };

export async function handler(req, res) {
  const db = await getDb();
  const col = db.collection('stickies');
  const q = req.query || {};

  if (req.method === 'GET') {
    const view = VIEWS.includes(q.view) ? q.view : 'all';
    const filter = view === 'deleted'
      ? { deletedAt: { $gte: new Date(Date.now() - RESTORE_DAYS * 864e5) }, text: { $ne: '' } }
      : { deletedAt: null };
    if (view === 'attached') { filter.leadId = { $ne: null }; filter.doneAt = null; }
    if (view === 'loose') { filter.leadId = null; filter.doneAt = null; }
    if (view === 'done') filter.doneAt = { $ne: null };
    if (q.lead !== undefined) {
      const _id = oid(q.lead);
      if (!_id) return res.status(400).json({ error: 'bad lead' });
      filter.leadId = String(_id);
    }
    if (q.meeting !== undefined) {
      const at = isoOf(q.meeting);
      if (!at) return res.status(400).json({ error: 'bad meeting' });
      filter.meetingAt = at;
    }
    const items = await col.find(filter).sort({ updatedAt: -1 }).limit(view === 'deleted' ? 500 : MAX_LIVE).toArray();
    return res.status(200).json({ items });
  }

  if (req.method === 'POST') {
    const out = sanitize(req.body || {});
    const bad = await checkAttach(db, out, null);
    if (bad.error) return res.status(400).json({ error: bad.error });
    if (await col.countDocuments({ deletedAt: null }) >= MAX_LIVE) return res.status(400).json({ error: 'too many notes' });
    if (out.pinned && await screenFull(col)) return res.status(409).json(FULL);
    const now = new Date();
    const item = {
      text: out.text || '', color: out.color || 'yellow', leadId: out.leadId || null, meetingAt: out.meetingAt || null,
      pinned: !!out.pinned, ...(out.place ? { place: out.place } : {}), doneAt: out.doneAt || null, deletedAt: null, createdAt: now, updatedAt: now,
    };
    const r = await col.insertOne(item);
    return res.status(200).json({ ok: true, item: { ...item, _id: r.insertedId } });
  }

  if (req.method === 'PATCH') {
    const b = req.body || {};
    const _id = oid(b.id);
    if (!_id) return res.status(400).json({ error: 'id required' });
    if (q.a === 'restore') {
      const back = {};
      if (b.set?.place) back.place = cleanPlace(b.set.place);
      if (b.set?.pinned === true && !(await screenFull(col, _id))) back.pinned = true;
      const r = await col.updateOne({ _id, deletedAt: { $ne: null } }, { $set: { ...back, deletedAt: null, updatedAt: new Date() } });
      return r.matchedCount ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'not found' });
    }
    const cur = await col.findOne({ _id, deletedAt: null });
    if (!cur) return res.status(404).json({ error: 'not found' });
    const allowed = sanitize(b.set);
    if (!Object.keys(allowed).length) return res.status(400).json({ error: 'nothing to update' });
    const bad = await checkAttach(db, allowed, cur);
    if (bad.error) return res.status(400).json({ error: bad.error });
    if (allowed.pinned && !cur.pinned && await screenFull(col, _id)) return res.status(409).json(FULL);
    allowed.updatedAt = new Date();
    await col.updateOne({ _id, deletedAt: null }, { $set: allowed });
    return res.status(200).json({ ok: true, set: allowed });
  }

  if (req.method === 'DELETE') {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const _id = oid(b.id || q.id);
    if (!_id) return res.status(400).json({ error: 'id required' });
    const r = await col.updateOne({ _id, deletedAt: null }, { $set: { deletedAt: new Date(), pinned: false, updatedAt: new Date() } });
    return r.matchedCount ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'not found' });
  }

  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return res.status(405).json({ error: 'method not allowed' });
}
