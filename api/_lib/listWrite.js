/* The one way a client's door writes a record's task lists (portal, forms, planner, review link, concepts).
 *
 * `checklists` is one array that is always written whole, and the doors, my own PATCH and the crons all write it. A door that read
 * it, took a moment and then wrote it back put the old list over whatever landed in between: a task, a tick, a message to answer.
 * So a write here asks for exactly the lists it was made from, and when they have moved it reads again and makes its change on what
 * is there now (the turn tour() takes in api/_routes/portal-public.js). The array itself is the question, not updatedAt: not every
 * writer moves that. MongoDB matches an array only value for value and in order, so `build` gets the lists as they are stored and
 * they are never tidied before they are asked for.
 *
 *   const w = await writeLists(col, id, (doc) => ({ $set: { checklists: addTask(doc.checklists, ...) } }), { first, also, projection });
 *
 * build(doc) answers the update, or { stop } to write nothing and hand that back (the thing is gone, or already answered); it runs
 * once a turn, so an id or a stamp that must not change is made outside it. `first` is a doc the door already holds, which saves a
 * read. `also` names other arrays the same write replaces ('portal.approvals'); `projection` is what a second read asks for.
 *
 * Answers { ok: true, doc, set } with what was read and written, { ok: false, stop } or { ok: false } when somebody else was first
 * every time: then nothing at all was stored, and the door says so (notSaved), never a loss nobody hears about. */
const TURNS = 8;
const at = (doc, path) => path.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), doc);
/** What a field must still be: missing is missing, anything else is itself. */
export const asRead = (doc, paths) => Object.fromEntries(paths.map(p => [p, at(doc, p) === undefined ? { $exists: false } : at(doc, p)]));

export async function writeLists(col, _id, build, { first = null, also = [], projection = { checklists: 1 } } = {}) {
  for (let turn = 0; turn < TURNS; turn += 1) {
    const doc = turn || !first ? await col.findOne({ _id }, { projection }) : first;
    if (!doc) return { ok: false, stop: 'gone' };
    const update = build(doc);
    if (update.stop !== undefined) return { ok: false, stop: update.stop };
    const r = await col.updateOne({ _id, ...asRead(doc, ['checklists', ...also]) }, update);
    if (r?.matchedCount) return { ok: true, doc, set: update.$set };
  }
  return { ok: false };
}
/** What a door says when its write never got a turn: nothing was stored, and what to do. */
export const NOT_SAVED = 'That did not save. Try again.';
export const notSaved = (res) => res.status(503).json({ error: NOT_SAVED });
