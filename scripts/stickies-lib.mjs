/* The sticky notes checks (stickies job; docs/SECURITY-AUDIT.md, the privacy wall): one module, two users, the same shape as
 * scripts/docs-lib.mjs.
 *   scripts/stickies-test.mjs          runs every check against the real api/
 *   scripts/stickies-guard-proof.mjs   runs the same checks against a copy of api/ with ONE guard cut and expects that
 *                                      guard's named check to fail
 * runStickies(apiSrc) copies apiSrc into a temp tree with _lib/mongo.js swapped for the in-memory fake and _lib/notify.js for
 * a recorder (every push any door or cron builds lands in it), loads the real dispatchers (api/admin/index.js, api/showcase.js,
 * api/planner.js) and returns [{ id, guard, desc, pass }].
 *
 * The route's rules: admin only, the whitelist and its caps, the colour enum, leadId cast and checked, meetingAt only as its
 * lead's meeting now (kept when the meeting moves), $set only, soft delete and restore, the views and filters, the backup.
 * The privacy wall: a note with a sentinel text on a client with a portal, a planner, a published showcase, a concept set, a
 * review link and a meeting (the email previews' fixture, scripts/email-preview.mjs), and on a lead Billy can call; then every
 * client and outside door is read (the portal and the app door, Rob's previews of them, the planner, the showcase, concepts,
 * review, the caller's every view), every email template is rendered for that client, the reminders cron and the client push
 * sweep build their pushes, the export and the log are read, and neither the text nor a note's id may appear anywhere, nor may
 * any of those doors touch the stickies collection at all. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';
import { seedPreviews, renderPreviews } from './email-preview.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
export const repoRoot = path.resolve(here, '..');

export const SECRET = 'STICKYSECRET-123';
const NOTIFY_STUB = `export const PUSH_DELIVERY = {};
export const ownerSubs = async () => [];
export const clientSubs = async () => [];
const rec = (kind, leadId, msg) => { (globalThis.__stickyPushes ||= []).push({ kind, leadId: leadId == null ? '' : String(leadId), msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; };
export async function sendPush(db, msg) { return rec('rob', '', msg); }
export async function sendClientPush(db, leadId, msg) { return rec('client', leadId, msg); }
export async function sendEmail(m) { (globalThis.__stickyPushes ||= []).push({ kind: 'email', leadId: '', msg: m }); return { ok: true }; }
`;

export async function runStickies(apiSrc = path.join(repoRoot, 'api')) {
  const tmpBase = path.join(repoRoot, '.tmp-verify');
  fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'stickies-'));
  const apiDst = path.join(tmp, 'api');
  fs.cpSync(apiSrc, apiDst, { recursive: true });
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
  fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), NOTIFY_STUB);
  process.env.SESSION_SECRET = 'test-not-real';
  for (const k of ['VERCEL', 'VAPID_PRIVATE_KEY', 'CALENDLY_MEETING_LINK', 'CALENDLY_TOKEN', 'CALENDLY_PAT', 'RESEND_API_KEY']) delete process.env[k];
  globalThis.__stickyPushes = [];

  /* Everything printed while the checks run is kept: a note's text may not reach a log line either. */
  const printed = [];
  const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(orig)) console[k] = (...a) => { printed.push(a.map(x => (typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).join(' ')); };

  const out = [];
  const check = (id, guard, desc, pass) => out.push({ id, guard, desc, pass: !!pass });
  let sectionNo = 0;
  const section = async (name, fn) => { sectionNo++; try { await fn(); } catch (e) { check(`section-${sectionNo}`, null, `${name}: the section ran to its end (${String(e?.stack || e).split('\n').slice(0, 2).join(' ').slice(0, 160)})`, false); } };

  try {
    const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
    const { _stores, _reset, _log, getDb } = await load('_lib/mongo.js');
    const db = await getDb();
    const adminIndex = (await load('admin/index.js')).default;
    const showcase = (await load('showcase.js')).default;
    const planner = (await load('planner.js')).default;
    const { signSession } = await load('_lib/auth.js');
    const { meetingStartMs } = await load('_lib/meetings.js');
    const cookie = `vz_admin=${signSession()}`;

    const fakeRes = () => ({ _status: 200, _json: null, _body: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = String(b); try { this._json = JSON.parse(this._body); } catch { /* text */ } this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; return this; }, getHeader(k) { return this._headers[k]; }, end(b) { if (b !== undefined) this._body = String(b); this.headersSent = true; return this; } });
    let ip = 1;
    const nextIp = () => `198.51.100.${(ip = (ip % 200) + 1)}`;
    const run = async (fn, req) => { const res = fakeRes(); try { await fn({ socket: {}, ...req, headers: { 'x-forwarded-for': nextIp(), ...(req.headers || {}) } }, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
    const adminCall = (r, method, { body, query = {}, withCookie = true, headers = {} } = {}) => run(adminIndex, { method, query: { r, ...query }, body, headers: { ...(withCookie ? { cookie } : {}), ...headers }, url: `/api/admin/index?r=${r}` });
    const st = (method, body, query = {}, opts = {}) => adminCall('stickies', method, { body, query, ...opts });
    const textOf = (res) => (res._body != null ? res._body : JSON.stringify(res._json ?? null));
    const S = (id) => (_stores.stickies || []).find(d => String(d._id) === String(id));
    const opsOn = (name) => _log.filter(e => e.collection === name);

    const LEAD = '507f1f77bcf86cd7994390a1'; const OTHER = '507f1f77bcf86cd7994390a2'; const NOBODY = '507f1f77bcf86cd7994390ff';
    const seed = () => {
      _reset();
      _stores.call_leads = [
        { _id: LEAD, business: 'Kims Cafe', stage: 'booked', meeting: { date: '2026-12-23', time: '19:30', type: 'video' } },
        { _id: OTHER, business: 'Other Co', stage: 'lead' },
      ];
      _stores.stickies = []; _stores.settings = [];
    };
    const meetAt = () => new Date(meetingStartMs(_stores.call_leads[0].meeting)).toISOString();

    /* ── Admin only ─────────────────────────────────────────────────────── */
    await section('admin only', async () => {
      seed();
      _stores.stickies = [{ _id: '507f1f77bcf86cd7994390b1', text: 'kept', color: 'yellow', leadId: null, meetingAt: null, pinned: false, doneAt: null, deletedAt: null, createdAt: new Date(), updatedAt: new Date() }];
      const s = [];
      let r = await st('GET', undefined, {}, { withCookie: false }); s.push(r._status, textOf(r).includes('kept'));
      r = await st('POST', { text: 'no cookie' }, {}, { withCookie: false }); s.push(r._status);
      r = await st('PATCH', { id: '507f1f77bcf86cd7994390b1', set: { text: 'changed' } }, {}, { withCookie: false }); s.push(r._status);
      r = await st('PATCH', { id: '507f1f77bcf86cd7994390b1' }, { a: 'restore' }, { withCookie: false }); s.push(r._status);
      r = await st('DELETE', { id: '507f1f77bcf86cd7994390b1' }, {}, { withCookie: false }); s.push(r._status);
      r = await st('GET', undefined, {}, { withCookie: false, headers: { cookie: 'vz_admin=1.forged' } }); s.push(r._status);
      const untouched = _stores.stickies.length === 1 && _stores.stickies[0].text === 'kept' && _stores.stickies[0].deletedAt === null;
      check('admin-only', 'admin-only', `every stickies method without the admin cookie (GET, POST, PATCH, restore, DELETE, a forged cookie) is 401, reads nothing and writes nothing (${s.join(' ')})`, s[0] === 401 && s[1] === false && s.slice(2).every(x => x === 401) && untouched);
      r = await st('PUT', { text: 'x' });
      check('methods', null, 'a method the route does not list is 405', r._status === 405);
      r = await st('POST', { text: 'x' }, {}, { headers: { 'content-length': String(17 * 1024) } });
      check('body-cap', null, 'a body over 16 KB is 413', r._status === 413);
    });

    /* ── Create, the whitelist and the caps ─────────────────────────────── */
    await section('the whitelist', async () => {
      seed();
      let r = await st('POST', { text: '  Ask about the Staples ZIP  ', color: 'pink', pinned: true });
      const a = S(r._json?.item?._id);
      check('create', null, 'a note is created with its text trimmed, its colour, pinned, loose, not done, not deleted and both stamps', r._status === 200 && a && a.text === 'Ask about the Staples ZIP' && a.color === 'pink' && a.pinned === true && a.leadId === null && a.meetingAt === null && a.doneAt === null && a.deletedAt === null && a.createdAt instanceof Date && a.updatedAt instanceof Date);
      const KNOWN = ['_id', 'text', 'color', 'leadId', 'meetingAt', 'pinned', 'doneAt', 'deletedAt', 'createdAt', 'updatedAt'].sort().join();
      r = await st('POST', { text: 'evil', evil: 1, html: '<b>x</b>', deletedAt: '2020-01-01', createdAt: '1999-01-01', updatedAt: '1999-01-01', doneAt: '2020-01-01', _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', owner: 'billy', share: true });
      const b = S(r._json?.item?._id);
      check('whitelist-post', 'whitelist', 'POST writes only the whitelist: an unknown field, a stamp or an id in the body is not stored', r._status === 200 && b && Object.keys(b).sort().join() === KNOWN && b.deletedAt === null && b.doneAt === null && String(b.createdAt.getFullYear()) !== '1999' && String(b._id) !== 'aaaaaaaaaaaaaaaaaaaaaaaa');
      const id = String(b?._id);
      r = await st('PATCH', { id, set: { text: 'still mine', evil: 1, deletedAt: '2020-01-01', createdAt: '1999-01-01', share: true, client: true } });
      const b2 = S(id);
      check('whitelist-patch', 'whitelist', 'PATCH writes only the whitelist: an unknown field or a stamp in set is not stored', r._status === 200 && b2.text === 'still mine' && Object.keys(b2).sort().join() === KNOWN && b2.deletedAt === null && String(b2.createdAt.getFullYear()) !== '1999');
      r = await st('PATCH', { id, set: { evil: 1, share: true } });
      check('whitelist-empty', 'whitelist', 'a PATCH with nothing the whitelist knows is 400 and writes nothing', r._status === 400 && Object.keys(S(id)).sort().join() === KNOWN);
      r = await st('PATCH', { id, text: 'top level', set: { color: 'blue' } });
      check('whitelist-set', null, 'only set is read on a PATCH: a field beside it is ignored', r._status === 200 && S(id).text === 'still mine' && S(id).color === 'blue');

      r = await st('POST', { text: `  ${'x'.repeat(2500)}  ` });
      check('text-cap', 'text-cap', 'the text is cut at 2,000 characters', S(r._json?.item?._id)?.text.length === 2000);
      r = await st('POST', { text: '\u0000a\u0007b\u001bc\r\nd\te\u007f ' });
      check('control-chars', 'control-chars', 'control characters are dropped and a newline and a tab are kept', S(r._json?.item?._id)?.text === 'abc\nd\te');
      r = await st('POST', { text: { $gt: '' } });
      check('text-is-text', null, 'a text that is not a string is stored as plain text, never as an object', typeof S(r._json?.item?._id)?.text === 'string');
      r = await st('POST', { text: 'c', color: 'purple' });
      const c1 = S(r._json?.item?._id)?.color;
      r = await st('POST', { text: 'c', color: { $ne: 1 } });
      const c2 = S(r._json?.item?._id)?.color;
      const okColors = [];
      for (const c of ['yellow', 'pink', 'blue', 'green', 'gray']) { const x = await st('POST', { text: c, color: c }); okColors.push(S(x._json?.item?._id)?.color === c); }
      await st('PATCH', { id, set: { color: 'red' } });
      check('color-enum', 'color-enum', 'a colour outside the five is yellow (POST and PATCH), and each of the five is kept', c1 === 'yellow' && c2 === 'yellow' && okColors.every(Boolean) && S(id).color === 'yellow');
      r = await st('POST', { text: 'p', pinned: 'yes' });
      check('pinned-bool', null, 'pinned is true only for true', S(r._json?.item?._id)?.pinned === false);
      const places = [];
      for (const v of [{ x: 0.25, y: 0.5, folded: true, z: 9, leadId: LEAD }, { x: 0, y: 1 }, { x: 1.2, y: 0.5 }, { x: '0.5', y: 0.5, folded: 'yes' }, { x: { $gt: 0 }, y: 0.5 }, { x: null, y: null, folded: true }, 'corner', null]) { const x = await st('POST', { text: 'p', place: v }); places.push(JSON.stringify(S(x._json?.item?._id)?.place)); }
      const corner = '{"x":1,"y":1,"folded":false}';
      check('place', 'place', `place keeps x and y from 0 to 1 and folded, nothing else, and anything it cannot read is the corner (${places.join(' ')})`, places.join('|') === ['{"x":0.25,"y":0.5,"folded":true}', '{"x":0,"y":1,"folded":false}', corner, corner, corner, '{"x":1,"y":1,"folded":true}', corner, corner].join('|'));
      const pl = await st('POST', { text: 'no place' }); const plId = String(pl._json?.item?._id);
      check('place-unset', null, 'a note made without a place carries none (older notes look the same)', !('place' in (S(plId) || { place: 1 })));
      const pp = await st('PATCH', { id: plId, set: { place: { x: 0.123456, y: 0.9, folded: false } } });
      check('place-patch', 'place', 'a PATCH writes place alone', pp._status === 200 && JSON.stringify(S(plId).place) === '{"x":0.1235,"y":0.9,"folded":false}' && S(plId).text === 'no place' && Object.keys(pp._json.set).sort().join() === 'place,updatedAt');
      r = await st('PATCH', { id: { $ne: '' }, set: { text: 'all of them' } });
      const r2 = await st('PATCH', { id: 'nope', set: { text: 'x' } });
      const r3 = await st('DELETE', { id: { $ne: '' } });
      check('id-cast', null, 'an id that is not an ObjectId (an operator, a word) is 400 on PATCH and DELETE and nothing changes', r._status === 400 && r2._status === 400 && r3._status === 400 && !_stores.stickies.some(s => s.text === 'all of them' || s.deletedAt));
    });

    /* ── leadId and meetingAt ───────────────────────────────────────────── */
    await section('the lead and the meeting', async () => {
      seed();
      let r = await st('POST', { text: 'a', leadId: LEAD });
      const a = S(r._json?.item?._id);
      check('lead-attach', null, 'a note attaches to a lead that exists, kept as the id string', r._status === 200 && a?.leadId === LEAD && typeof a.leadId === 'string');
      const bad = [];
      for (const v of ['123', NOBODY, { $ne: 1 }, { _id: LEAD }, 42, true]) { const x = await st('POST', { text: 'bad', leadId: v }); bad.push(x._status); }
      check('lead-exists', 'lead-exists', `a leadId that is not an id, an id no lead has, an operator, an object, a number or a boolean is 400 and nothing is stored (${bad.join(' ')})`, bad.every(s => s === 400) && !_stores.stickies.some(s => s.text === 'bad'));
      const sid = String(a?._id);
      r = await st('PATCH', { id: sid, set: { leadId: NOBODY } });
      check('lead-exists-patch', 'lead-exists', 'a PATCH to a lead that does not exist is 400 and the note keeps its lead', r._status === 400 && S(sid).leadId === LEAD);

      _log.length = 0;
      const g = [];
      for (const v of [{ $ne: 1 }, { $gt: '' }, 'nope', ['x']]) { const x = await st('GET', undefined, { lead: v }); g.push(x._status); }
      const opFilter = opsOn('stickies').some(e => e.filter && typeof e.filter.leadId === 'object' && e.filter.leadId !== null && !('$ne' in e.filter.leadId && e.filter.leadId.$ne === null));
      check('lead-cast', 'lead-cast', `a lead filter that is an operator, a word or an array is 400 and never reaches a stickies filter (${g.join(' ')})`, g.every(s => s === 400) && !opFilter);
      r = await st('GET', undefined, { lead: LEAD.toUpperCase() });
      check('lead-filter-case', null, 'a lead filter is cast, so the id in capitals reads the same note', r._status === 200 && r._json.items.length === 1);

      const at = meetAt();
      r = await st('POST', { text: 'wrong time', leadId: LEAD, meetingAt: new Date(Date.parse(at) + 3600e3).toISOString() });
      const w1 = r._status;
      r = await st('POST', { text: 'no lead', meetingAt: at }); const w2 = r._status;
      r = await st('POST', { text: 'other lead', leadId: OTHER, meetingAt: at }); const w3 = r._status;
      r = await st('POST', { text: 'not a date', leadId: LEAD, meetingAt: 'tomorrow-ish' }); const w4 = r._status;
      r = await st('POST', { text: 'operator', leadId: LEAD, meetingAt: { $ne: null } }); const w5 = r._status;
      check('meeting-check', 'meeting-check', `meetingAt is refused when it is not the lead's meeting now: another instant, no lead, a lead with no meeting, not a date, an operator (${[w1, w2, w3, w4, w5].join(' ')})`, [w1, w2, w3, w4, w5].every(s => s === 400) && !_stores.stickies.some(s => ['wrong time', 'no lead', 'other lead', 'not a date', 'operator'].includes(s.text)));
      r = await st('POST', { text: 'before the call', leadId: LEAD, meetingAt: '2026-12-23T19:30:00-05:00' });
      const m = S(r._json?.item?._id);
      check('meeting-ok', null, `the lead's own meeting is stored as its ISO instant (7:30 PM New York is ${at})`, r._status === 200 && m?.meetingAt === at && at === '2026-12-24T00:30:00.000Z');
      const mid = String(m?._id);
      r = await st('PATCH', { id: sid, set: { meetingAt: new Date(Date.parse(at) - 60e3).toISOString() } });
      check('meeting-check-patch', 'meeting-check', 'a PATCH to a meeting time the lead does not have is 400', r._status === 400 && !S(sid).meetingAt);

      /* The meeting moves: the note keeps its meetingAt (it reads "from the call on Dec 23"), and nothing re-attaches it. */
      _stores.call_leads[0].meeting = { date: '2026-12-28', time: '10:00', type: 'video' };
      r = await st('GET', undefined, { lead: LEAD });
      const kept = (r._json?.items || []).find(x => String(x._id) === mid);
      r = await st('PATCH', { id: mid, set: { text: 'before the call, edited', pinned: true } });
      check('meeting-kept', null, 'after the lead\'s meeting moves the note keeps its meetingAt, through a read and an edit of its text', kept?.meetingAt === at && r._status === 200 && S(mid).meetingAt === at && S(mid).text === 'before the call, edited');
      r = await st('PATCH', { id: mid, set: { meetingAt: at } });
      check('meeting-stale', 'meeting-check', 'the old instant cannot be written again once the meeting moved', r._status === 400 && S(mid).meetingAt === at);
      r = await st('PATCH', { id: mid, set: { leadId: OTHER } });
      check('lead-change-clears', null, 'moving a note to another lead clears its meeting (the meeting was the old lead\'s)', r._status === 200 && S(mid).leadId === OTHER && S(mid).meetingAt === null);
      r = await st('PATCH', { id: mid, set: { leadId: '' } });
      check('loose', null, 'leadId empty makes the note loose', r._status === 200 && S(mid).leadId === null && S(mid).meetingAt === null);
    });

    /* ── $set only, soft delete, restore ────────────────────────────────── */
    await section('$set only and the soft delete', async () => {
      seed();
      _log.length = 0;
      const ids = [];
      for (const t of ['one', 'two', 'three']) { const x = await st('POST', { text: t, leadId: LEAD }); ids.push(String(x._json?.item?._id)); }
      await st('PATCH', { id: ids[0], set: { text: 'one edited', color: 'green', pinned: true, done: true } });
      await st('PATCH', { id: ids[0], set: { done: false } });
      await st('PATCH', { id: ids[1], set: { leadId: '' } });
      let r = await st('DELETE', { id: ids[2] });
      const delOk = r._status === 200;
      const docStays = !!S(ids[2]) && (S(ids[2]) || {}).deletedAt instanceof Date && (S(ids[2]) || {}).text === 'three';
      r = await st('GET', undefined, { view: 'all' });
      const goneFromAll = !(r._json?.items || []).some(x => String(x._id) === ids[2]);
      r = await st('GET', undefined, { view: 'deleted' });
      const inDeleted = (r._json?.items || []).some(x => String(x._id) === ids[2]);
      check('soft-delete', 'soft-delete', 'DELETE stamps deletedAt, the document stays, it leaves all and shows in deleted', delOk && docStays && goneFromAll && inDeleted);
      r = await st('PATCH', { id: ids[2], set: { text: 'edit a deleted one' } });
      check('deleted-readonly', null, 'a deleted note cannot be edited (404)', r._status === 404 && (S(ids[2]) || {}).text === 'three');
      r = await st('DELETE', { id: ids[2] });
      check('delete-twice', null, 'deleting it again is 404', r._status === 404);
      r = await st('PATCH', { id: ids[2] }, { a: 'restore' });
      const back = await st('GET', undefined, { view: 'all' });
      check('restore', 'soft-delete', 'restore brings it back to all with deletedAt null', r._status === 200 && (S(ids[2]) || {}).deletedAt === null && (back._json?.items || []).some(x => String(x._id) === ids[2]));
      r = await st('PATCH', { id: ids[1] }, { a: 'restore' });
      check('restore-live', null, 'restoring a note that is not deleted is 404', r._status === 404);
      const writes = opsOn('stickies').filter(e => ['updateOne', 'updateMany'].includes(e.op));
      const onlySet = writes.length >= 6 && writes.every(e => e.update && Object.keys(e.update).join() === '$set');
      check('set-only', 'set-only', `every stickies update is $set alone, never $unset, $push or a replace (${writes.length} updates: ${[...new Set(writes.map(e => Object.keys(e.update || {}).join('+')))].join(', ')})`, onlySet);
      const removes = opsOn('stickies').filter(e => /^delete/.test(e.op));
      check('no-hard-delete', 'soft-delete', `nothing in the route removes a stickies document (deleteOne or deleteMany seen ${removes.length} times)`, removes.length === 0 && _stores.stickies.length === 3);
      const doneStamp = S(ids[0]) || {};
      check('done', null, 'done true stamps doneAt and done false sets it back to null', doneStamp.doneAt === null && doneStamp.color === 'green' && doneStamp.pinned === true);
    });

    /* ── The views and filters ──────────────────────────────────────────── */
    await section('the views', async () => {
      seed();
      const at = meetAt();
      const mk = async (body) => String((await st('POST', body))._json?.item?._id);
      const loose = await mk({ text: 'loose one' });
      const attached = await mk({ text: 'on Kims', leadId: LEAD });
      const meeting = await mk({ text: 'on the call', leadId: LEAD, meetingAt: at });
      const other = await mk({ text: 'on Other', leadId: OTHER });
      const done = await mk({ text: 'done one', leadId: LEAD }); await st('PATCH', { id: done, set: { done: true } });
      const looseDone = await mk({ text: 'loose done' }); await st('PATCH', { id: looseDone, set: { done: true } });
      const gone = await mk({ text: 'gone one', leadId: LEAD }); await st('DELETE', { id: gone });
      const empty = await mk({ text: '' }); await st('DELETE', { id: empty });
      const old = await mk({ text: 'deleted long ago' }); S(old).deletedAt = new Date(Date.now() - 40 * 864e5);
      const ids = async (query) => ((await st('GET', undefined, query))._json?.items || []).map(x => String(x._id)).sort().join();
      const set = (...a) => a.sort().join();
      check('view-all', null, 'all holds every note not deleted, done ones too', await ids({ view: 'all' }) === set(loose, attached, meeting, other, done, looseDone));
      check('view-default', null, 'no view, or one the route does not know, reads all', await ids({}) === set(loose, attached, meeting, other, done, looseDone) && await ids({ view: { $ne: 1 } }) === set(loose, attached, meeting, other, done, looseDone));
      check('view-attached', null, 'attached holds the notes on a lead that are not done', await ids({ view: 'attached' }) === set(attached, meeting, other));
      check('view-loose', null, 'loose holds the notes on no lead that are not done', await ids({ view: 'loose' }) === set(loose));
      check('view-done', null, 'done holds the done notes, loose or attached', await ids({ view: 'done' }) === set(done, looseDone));
      check('view-deleted', null, 'deleted holds the last 30 days of deleted notes with text (an empty note cleared and closed does not clutter it)', await ids({ view: 'deleted' }) === set(gone));
      check('filter-lead', null, 'lead filters to that client\'s notes (done ones too in all)', await ids({ lead: LEAD }) === set(attached, meeting, done) && await ids({ view: 'attached', lead: LEAD }) === set(attached, meeting));
      check('filter-meeting', null, 'meeting filters to the notes on that meeting instant, given in any offset', await ids({ meeting: at }) === set(meeting) && await ids({ lead: LEAD, meeting: '2026-12-23T19:30:00-05:00' }) === set(meeting));
      const bm = await st('GET', undefined, { meeting: 'soon' }); const bo = await st('GET', undefined, { meeting: { $ne: null } });
      check('filter-meeting-cast', 'lead-cast', 'a meeting filter that is not a date, or an operator, is 400', bm._status === 400 && bo._status === 400);
    });

    /* ── The backup ─────────────────────────────────────────────────────── */
    await section('the backup', async () => {
      seed();
      await st('POST', { text: 'BACKUP-ME', leadId: LEAD });
      const r = await adminCall('backup', 'GET');
      const rows = r._json?.collections?.stickies || [];
      check('backup', null, 'the backup (admin only) carries the stickies collection', r._status === 200 && rows.some(x => x.text === 'BACKUP-ME'));
      const nb = await adminCall('backup', 'GET', { withCookie: false });
      check('backup-admin', null, 'the backup without the admin cookie is 401', nb._status === 401 && !textOf(nb).includes('BACKUP-ME'));
    });

    /* ── The privacy wall ───────────────────────────────────────────────── */
    await section('the privacy wall', async () => {
      const CALLER_LEAD = '507f1f77bcf86cd7994390c1';
      let stickyIds = [];
      const seedWall = async () => {
        seedPreviews(_stores, _reset);
        const lead = _stores.call_leads[0];
        lead.stage = 'client'; lead.clientSince = '2026-11-01T00:00:00.000Z';
        lead.portal = { ...lead.portal, businesses: [String(lead._id)] };
        _stores.call_leads.push({ _id: CALLER_LEAD, business: 'Ziggy Barber', industry: 'Barber', area: 'Dover', phone: '(302) 555-0177', askFor: 'Ziggy', stage: 'lead', callStatus: 'not-called', callLog: [], socials: {}, intel: {}, score: 50, listId: '', createdAt: new Date() });
        _stores.lists = []; _stores.team = []; _stores.team_activity = []; _stores.posts = []; _stores.forms = []; _stores.form_responses = []; _stores.submissions = []; _stores.suggestions = [];
        _stores.settings.push({ _id: 'notifications', reminders: { meetings: true, callbacks: true, bills: true, reviews: true, tasks: true }, sentReminderKeys: [] });
        _stores.stickies = [];
        const at = new Date(meetingStartMs(lead.meeting)).toISOString();
        const made = [
          await st('POST', { text: `${SECRET} ask about the Staples ZIP`, color: 'pink', pinned: true, leadId: String(lead._id), meetingAt: at }),
          await st('POST', { text: `${SECRET} on the record`, leadId: String(lead._id) }),
          await st('POST', { text: `${SECRET} before Billy calls`, leadId: CALLER_LEAD }),
        ];
        stickyIds = made.map(x => String(x._json?.item?._id || ''));
        return { lead, at, made };
      };
      const { lead, made } = await seedWall();
      const LID = String(lead._id);
      check('wall-seeded', null, 'the wall\'s notes are written through the route: one on the client\'s meeting, one on the client, one on a lead Billy calls', made.every(x => x._status === 200) && stickyIds.every(id => /^[a-f\d]{24}$/i.test(id)) && _stores.stickies.length === 3);
      const leaks = (s) => { const t = String(s ?? ''); return t.includes(SECRET) || t.includes('STICKYSECRET') || stickyIds.some(id => t.includes(id)); };
      const wall = (id, guard, desc, responses) => {
        const bad = responses.filter(([, res]) => leaks(textOf(res)));
        const errors = responses.filter(([, res, want]) => res._status !== (want ?? 200));
        check(id, guard, `${desc} (${responses.length} reads${errors.length ? `; unexpected status: ${errors.map(([n, res]) => `${n} ${res._status}`).join(', ')}` : ''}${bad.length ? `; LEAK in ${bad.map(([n]) => n).join(', ')}` : ''})`, !bad.length && !errors.length);
      };
      const touched = (from) => _log.slice(from).filter(e => e.collection === 'stickies');

      /* The portal and the app door, signed in as the client through the real code door. */
      let mark = _log.length;
      const signIn = clientSignIn({ load, stores: _stores });
      const pcookie = await signIn(lead.portal.token);
      const portal = (method, query = {}, body) => run(showcase, { method, query: { r: 'portal', ...query }, body, headers: { cookie: pcookie }, url: '/api/portal' });
      const portalReads = [
        ['GET portal', await portal('GET')],
        ['GET portal biz', await portal('GET', { biz: LID })],
        ['GET ?view=tasks', await portal('GET', { view: 'tasks' })],
        ['GET ?view=times', await portal('GET', { view: 'times' })],
        ['POST form_get', await portal('POST', {}, { action: 'form_get' })],
        ['GET app me', await run(showcase, { method: 'GET', query: { r: 'app', a: 'me' }, headers: { cookie: pcookie }, url: '/api/app' })],
        ['GET app token', await run(showcase, { method: 'GET', query: { r: 'app', a: 'token', token: lead.portal.token }, headers: { cookie: pcookie }, url: '/api/app' })],
      ];
      const pBody = textOf(portalReads[0][1]);
      check('wall-portal-real', null, 'the portal read is the client\'s own answer (not an empty 404), so the wall reads something', !!pcookie && portalReads[0][1]._status === 200 && pBody.includes("Mike's Tacos"));
      wall('wall-portal', 'wall-portal', 'wall: the portal read, its tasks and times views, form_get and the app door answer no note text and no note id', portalReads);
      const pTouch = touched(mark);
      check('wall-portal-db', 'wall-portal', `wall: the portal and app doors never read the stickies collection (${pTouch.length} reads)`, pTouch.length === 0);

      /* Rob's previews of the client's app read the door's own functions. */
      mark = _log.length;
      const previews = [
        ['preview portal', await adminCall('client-app', 'GET', { query: { view: 'portal', id: LID } })],
        ['preview tasks', await adminCall('client-app', 'GET', { query: { view: 'tasks', id: LID } })],
        ['preview forms', await adminCall('client-app', 'GET', { query: { view: 'portal', part: 'forms', id: LID } })],
        ['preview planner', await adminCall('client-app', 'GET', { query: { view: 'planner', id: LID } })],
      ];
      wall('wall-preview', 'wall-portal', 'wall: Rob\'s previews of her portal, tasks, forms and planner answer no note', previews);
      check('wall-preview-db', 'wall-portal', 'wall: the previews never read the stickies collection', touched(mark).length === 0);

      /* The planner door. */
      mark = _log.length;
      const plcookie = await signIn(lead.planner.token);
      const pl = await run(planner, { method: 'GET', query: {}, headers: { cookie: plcookie }, url: '/api/planner' });
      const plMonth = await run(planner, { method: 'GET', query: { month: '2026-12' }, headers: { cookie: plcookie }, url: '/api/planner' });
      wall('wall-planner', 'wall-planner', 'wall: the planner door (this month and December) answers no note', [['GET planner', pl], ['GET planner month', plMonth]]);
      check('wall-planner-db', 'wall-planner', 'wall: the planner door never reads the stickies collection', touched(mark).length === 0);

      /* The public site's doors: the showcase, concepts, review. */
      mark = _log.length;
      const set = _stores.concept_sets[0];
      const pub = [
        ['showcase list', await run(showcase, { method: 'GET', query: {}, url: '/api/showcase' })],
        ['showcase client', await run(showcase, { method: 'GET', query: { slug: lead.showcase.slug }, url: '/api/showcase' })],
        ['concepts', await run(showcase, { method: 'GET', query: { r: 'concepts', token: set.token }, url: '/api/concepts' })],
        ['review', await run(showcase, { method: 'GET', query: { r: 'review', token: lead.reviews.visualize.token }, url: '/api/review' })],
      ];
      check('wall-public-real', null, 'the showcase reads the published client, so the wall reads something', textOf(pub[1][1]).includes("Mike's Tacos"));
      wall('wall-public', 'wall-public', 'wall: the showcase list and client page, the concepts page and the review page answer no note', pub);
      check('wall-public-db', 'wall-public', 'wall: the public doors never read the stickies collection', touched(mark).length === 0);

      /* Billy: every caller GET view, the lead card for the lead with a note on it among them. */
      mark = _log.length;
      await adminCall('team', 'PATCH', { body: { set: { email: 'billy@example.com', name: 'Billy' } } });
      const reset = await adminCall('team', 'POST', { body: { action: 'reset-passcode' } });
      const login = await adminCall('caller-door', 'POST', { query: { a: 'login' }, body: { email: 'billy@example.com', passcode: reset._json?.passcode || '' }, withCookie: false });
      const bcookie = String(login._headers['Set-Cookie'] || '').split(';')[0];
      const billy = (a, method = 'GET', body) => adminCall('caller', method, { query: { a }, body, withCookie: false, headers: { cookie: bcookie } });
      const home = await billy('home');
      const card = (home._json?.leads || []).find(l => JSON.stringify(l).includes('Ziggy Barber'));
      check('wall-caller-real', null, 'Billy signs in and his home carries the lead card for the lead with a note on it', /^vz_caller=/.test(bcookie) && home._status === 200 && !!card);
      const callerReads = [['session', await billy('session')], ['home', home], ['open-times', await billy('open-times')]];
      wall('wall-caller', 'wall-caller', 'wall: every caller view (session, home with its lead cards, open times) answers no note', callerReads);
      const asBilly = await adminCall('stickies', 'GET', { withCookie: false, headers: { cookie: bcookie } });
      check('wall-caller-route', 'admin-only', 'wall: Billy\'s cookie on the stickies route is 401 and reads nothing', asBilly._status === 401 && !leaks(textOf(asBilly)));
      check('wall-caller-db', 'wall-caller', 'wall: the caller views never read the stickies collection', touched(mark).length === 0);

      /* The pushes: the reminders cron at the meeting's heads-up and its start, and the client push sweep. */
      mark = _log.length;
      globalThis.__stickyPushes = [];
      const { runReminders } = await load('_routes/cron-reminders.js');
      const startMs = meetingStartMs(lead.meeting);
      await runReminders(db, startMs - 15 * 60e3);
      await runReminders(db, startMs + 60e3);
      try { const { clientPushSweep } = await load('_lib/clientPush.js'); await clientPushSweep(db, startMs); } catch { /* optional */ }
      const pushes = globalThis.__stickyPushes.slice();
      const forLead = pushes.filter(p => JSON.stringify(p).includes("Mike's Tacos") || p.leadId === LID);
      const pushLeak = pushes.filter(p => leaks(JSON.stringify(p)));
      check('wall-push', 'wall-push', `wall: no push built for that client carries a note (${pushes.length} pushes, ${forLead.length} about that client${pushLeak.length ? `; LEAK: ${pushLeak.map(p => p.msg?.title).join(', ')}` : ''})`, forLead.length > 0 && pushLeak.length === 0);
      check('wall-push-db', 'wall-push', 'wall: the crons that push never read the stickies collection', touched(mark).length === 0);

      /* The export and the log, both admin. */
      mark = _log.length;
      const exp = [
        ['export csv', await adminCall('export', 'GET')],
        ['export json', await adminCall('export', 'GET', { query: { format: 'json' } })],
        ['export orders', await adminCall('export', 'GET', { query: { type: 'orders', format: 'json' } })],
        ['log', await adminCall('log', 'GET')],
      ];
      wall('wall-export', 'wall-export', 'wall: the export (csv, json, orders) and the log answer no note', exp);
      check('wall-export-db', 'wall-export', 'wall: the export and the log never read the stickies collection', touched(mark).length === 0);

      /* Every email the system renders, for that client (its last step: renderPreviews reseeds per template, so the notes are put back each time). */
      const keepStickies = _stores.stickies.map(s => ({ ...s }));
      let emailTouch = 0;
      const wrappedReset = () => { emailTouch += _log.filter(e => e.collection === 'stickies').length; _reset(); _stores.stickies = keepStickies.map(s => ({ ...s })); };
      _log.length = 0;
      const emails = await renderPreviews({ load, db, _stores, _reset: wrappedReset });
      const emailLeak = emails.filter(e => leaks(`${e.subject}\n${e.preheader}\n${e.text}\n${e.html}`));
      const rendered = emails.filter(e => e.html && e.subject);
      check('wall-email', 'wall-email', `wall: every email template rendered for that client carries no note (${rendered.length} of ${emails.length} rendered${emailLeak.length ? `; LEAK in ${emailLeak.map(e => e.file).join(', ')}` : ''})`, rendered.length >= 30 && emailLeak.length === 0);
      emailTouch += _log.filter(e => e.collection === 'stickies').length;
      check('wall-email-db', 'wall-email', `wall: rendering the emails never reads the stickies collection (${emailTouch} reads)`, emailTouch === 0);
    });
  } finally {
    for (const [k, fn] of Object.entries(orig)) console[k] = fn;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const logLeak = printed.filter(l => l.includes(SECRET));
  check('wall-log-lines', 'wall-log', `wall: nothing printed while the checks ran carries a note's text (${printed.length} lines)`, logLeak.length === 0);
  return out;
}
