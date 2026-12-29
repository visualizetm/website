#!/usr/bin/env node
/* The walkthrough's memory (portal next, docs/portal-approved/SPEC.md sections 9 and 11; src/shared/portalTour.js) against the real
 * handlers with a fake database.
 *   1. the rule      the mirror, which steps a client has (Damian's seven, Sharon's six), what is stored, what is read, my one line
 *   2. the door      { action: 'tour' } with a step, finish or skip: each step saves, a wrong one is refused, finish and skip are
 *                    final and leave no key behind on any device, $set on its own keys only, no push, no activity, the limiter
 *   3. the account   two businesses share one memory on the home lead whatever biz says, another account is never touched, two
 *                    phones at once lose nothing
 *   4. my side       my own portal save keeps it (the real lead PATCH) and cannot forge it, Show it again brings it back, a linked
 *                    business is refused in words, my preview reads the same and writes nothing
 *   5. again         ?view=tour, which Show me around again reads: the steps as if not begun, whatever is stored, stamping nothing
 *   node scripts/portal-tour-test.mjs        (PORTAL_TOUR_ROOT=<copy> reads the code from a copy, for portal-tour-guard-proof.mjs) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = process.env.PORTAL_TOUR_ROOT ? path.resolve(process.env.PORTAL_TOUR_ROOT) : repoRoot;
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const section = (t) => console.log(`\n${t}`);
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (${JSON.stringify(a)})`);
const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, send(p) { this._body = p; this.headersSent = true; return this; }, end() { this.headersSent = true; return this; } });

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'ptour-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(ROOT, 'api'), apiDst, { recursive: true });
/* MongoDB keeps planner when a list read asks for planner.enabled; the fake's list read drops it, so this copy of the fake keeps it. */
const fake = fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8');
const nested = fake.replace("(k === '_id' || proj[k])", "(k === '_id' || proj[k] || Object.keys(proj).some(p => p.startsWith(`${k}.`)))");
if (nested === fake) { console.log('FAIL the fake database changed: look at how its list read projects a nested key'); process.exit(1); }
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), nested);
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__pushes ||= []).push({ to: 'rob', ...msg }); return { ok: true }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__pushes ||= []).push({ to: leadId, ...msg }); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'test-not-real'; delete process.env.VERCEL; delete process.env.CALENDLY_TOKEN; delete process.env.RESEND_API_KEY;
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _log, _reset } = await load('_lib/mongo.js');
const showcase = (await load('showcase.js')).default;
const adminIndex = (await load('admin/index.js')).default;
const { signSession } = await load('_lib/auth.js');
const T = await load('_lib/portalTour.js');
const signIn = clientSignIn({ load, stores: _stores });
const adminCookie = `vz_admin=${signSession()}`;

/* One business with Posts, two businesses with none (a file to find), and somebody else's account. Made up, all of it. */
const SOLO = '507f1f77bcf86cd799439071'; const HOME = '507f1f77bcf86cd799439072'; const LINK = '507f1f77bcf86cd799439073'; const ELSE = '507f1f77bcf86cd799439074';
const TOKEN = { [SOLO]: 'soloTOKENabcdefghijklmnop', [HOME]: 'homeTOKENabcdefghijklmnop', [ELSE]: 'elseTOKENabcdefghijklmnop' };
const L = (id) => _stores.call_leads.find(l => String(l._id) === id);
const seed = () => {
  _reset(); globalThis.__pushes = [];
  _stores.call_leads = [
    { _id: SOLO, business: 'One Shop', stage: 'client', askFor: 'Sam', checklists: [], planner: { enabled: true, token: 'soloPLANNERabcdefghijklmn' }, portal: { token: TOKEN[SOLO], hours: 'Weekdays' }, updatedAt: 'before' },
    { _id: HOME, business: 'First Shop', stage: 'client', askFor: 'Ana', checklists: [], portal: { token: TOKEN[HOME], businesses: [HOME, LINK] }, updatedAt: 'before' },
    { _id: LINK, business: 'Second Shop', stage: 'client', askFor: 'Ana', checklists: [], portal: { homeId: HOME, shown: true, documents: [{ id: 'd1', label: 'Contract', url: 'https://drive.google.com/c', kind: 'pdf' }] }, updatedAt: 'before' },
    { _id: ELSE, business: 'Third Shop', stage: 'client', askFor: 'Lee', checklists: [], portal: { token: TOKEN[ELSE] }, updatedAt: 'before' },
  ];
  _stores.projects = [{ _id: 'p1', leadId: SOLO, name: 'Website', kind: 'website', stage: 'design', createdAt: '2026-12-01T00:00:00.000Z', invoices: [{ id: 'i1', label: 'Deposit', amount: 200, dueAt: '2026-12-20', status: 'sent', sentAt: '2026-12-10T00:00:00.000Z' }] }];
  _stores.settings = [{ _id: 'profile', name: 'Rob' }]; _stores.posts = []; _stores.forms = []; _stores.form_responses = []; _stores.concept_sets = []; _stores.orders = [];
};
let ip = 1;
const door = async (method, cookie, { body, query = {} } = {}) => { const req = { method, query: { r: 'portal', ...query }, body, headers: { 'x-forwarded-for': `203.0.113.${(ip++ % 250) + 1}`, ...(cookie ? { cookie } : {}) }, url: '/api/portal', socket: {} }; const res = fakeRes(); await showcase(req, res); return res; };
const read = (cookie, query) => door('GET', cookie, { query });
const tour = (cookie, body, query) => door('POST', cookie, { body: { action: 'tour', ...body }, query });
const admin = async (method, r, { query = {}, body, signedIn = true } = {}) => { const req = { method, query: { r, ...query }, body, headers: { 'x-forwarded-for': '203.0.113.9', ...(signedIn ? { cookie: adminCookie } : {}) }, url: '/api/admin/index', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
const preview = (id, biz) => admin('GET', 'client-app', { query: { view: 'portal', id, ...(biz ? { biz } : {}) } });
/* A second phone: its own sign in through the code door with the same code. */
const secondPhone = async (token) => {
  const req = { method: 'POST', query: { r: 'app', a: 'signin' }, body: { token, code: '4831' }, headers: { 'x-forwarded-for': `198.51.100.${(ip++ % 250) + 1}` }, url: '/api/app', socket: {} }; const res = fakeRes(); await showcase(req, res);
  return /^(vz_client=[^;]+)/.exec(String(res._headers['Set-Cookie'] || ''))?.[1] || '';
};
/* Every write to the lead records since a mark, and every write at all but a limiter's. */
const mark = () => _log.length;
const leadWrites = (from) => _log.slice(from).filter(x => x.collection === 'call_leads' && x.op !== 'findOne' && x.op !== 'find' && x.op !== 'count');
const anyWrites = (from) => _log.slice(from).filter(x => !['findOne', 'find', 'count'].includes(x.op));

section('1. The rule');
{
  const a = fs.readFileSync(path.join(ROOT === repoRoot ? repoRoot : ROOT, 'api/_lib/portalTour.js'), 'utf8'); const b = fs.readFileSync(path.join(repoRoot, 'src/shared/portalTour.js'), 'utf8');
  if (ROOT === repoRoot) ok(a === b, 'src/shared/portalTour.js and api/_lib/portalTour.js are byte for byte the same');
  eq(T.TOUR_STEPS, ['code', 'switch', 'needs', 'task', 'approve', 'idea', 'find', 'message'], 'the steps, in the order they run');
  eq(T.stepsFor({ businesses: 1, posts: true, money: true, files: false }), ['code', 'needs', 'task', 'approve', 'idea', 'find', 'message'], 'one business with Posts and a payment: seven, as Damian has');
  eq(T.stepsFor({ businesses: 2, posts: false, money: false, files: true }), ['code', 'switch', 'needs', 'task', 'find', 'message'], 'two businesses, no Posts, files: six, as Sharon has');
  eq(T.stepsFor(), ['code', 'needs', 'task', 'message'], 'nothing to show yet: the four everybody has');
  const steps = T.stepsFor({ posts: true, money: true });
  eq(T.tourLine(null, steps), 'Walkthrough: not started', 'my line before they begin');
  eq(T.tourLine({ v: 1, done: ['needs', 'task'], startedAt: '2026-12-29T15:00:00.000Z' }, steps), '3 of 7 done', 'my line on the way: the code counts, since it is set by then');
  eq(T.tourLine({ v: 1, done: ['needs', 'switch'], startedAt: '2026-12-29T15:00:00.000Z' }, steps), '2 of 7 done', 'a step they do not have is never counted');
  eq([T.tourLine({ v: 1, done: [], startedAt: 'x', finishedAt: '2026-12-30T02:00:00.000Z', how: 'done' }, steps), T.tourLine({ v: 1, done: [], finishedAt: '2026-12-30T02:00:00.000Z', how: 'skipped' }, steps)], ['Finished Dec 29', 'Skipped Dec 29'], 'my line at the end, on New York\'s day');
  eq(T.sanitizeTour({ v: 9, done: ['message', 'needs', 'needs', '__proto__', 7], startedAt: 'nonsense', how: 'done', extra: 'x' }), { v: 1, done: ['needs', 'message'], startedAt: '', finishedAt: '', how: '' }, 'what is stored is read as known steps once each, real stamps only, and no how before the end');
  eq([T.sanitizeTour(null), T.sanitizeTour([]), T.sanitizeTour('x')], [null, null, null], 'anything that is not one is none');
  eq(T.tourPlan([{ id: 'a' }, { id: 'b', posts: true }, { id: 'c', posts: true, files: true }]).on, { task: 'a', approve: 'b', idea: 'b', find: 'c' }, 'on is the first shown business that has what a step needs');
  eq(T.tourPlan([{ id: 'a', posts: true, money: true }]).on, { task: '', approve: '', idea: '', find: '' }, 'with one business there is nothing to choose');
  eq(T.tourRead({ v: 1, done: ['approve'], startedAt: '2026-12-29T15:00:00.000Z' }, T.tourPlan([{ id: 'a' }, { id: 'b' }])), { v: 1, steps: ['code', 'switch', 'needs', 'task', 'message'], done: ['code'], started: true, on: { task: 'a' } }, 'what they read never names a step they do not have');
}

section('2. The door');
seed();
{
  const phone = await signIn(TOKEN[SOLO]);
  let r = await read(phone);
  eq(r._json?.tour, { v: 1, steps: ['code', 'needs', 'task', 'approve', 'idea', 'find', 'message'], done: ['code'], started: false, on: {} }, 'before they begin: their own steps, the code done, not started');
  ok(!JSON.stringify(r._json.tour).includes(SOLO), 'on one business it names no record');
  let from = mark(); const rest = JSON.stringify(L(SOLO));
  r = await tour(phone, { step: 'needs' });
  const w = leadWrites(from);
  ok(r._status === 200 && JSON.stringify(r._json) === JSON.stringify({ ok: true, finished: false, done: ['code', 'needs'] }), `a step saves and answers { ok, finished, done } (${r._status} ${JSON.stringify(r._json)})`);
  const t1 = L(SOLO).portal.tour;
  ok(t1.v === 1 && JSON.stringify(t1.done) === '["needs"]' && !!t1.startedAt && !('finishedAt' in t1) && !('how' in t1), `it is stored as { v, done, startedAt } on the home lead (${JSON.stringify(t1)})`);
  ok(w.length === 1 && Object.keys(w[0].update).join(',') === '$set' && Object.keys(w[0].update.$set).every(k => k.startsWith('portal.tour.')), `one write, $set on portal.tour's own keys and nothing else (${JSON.stringify(w.map(x => Object.keys(x.update.$set || {})))})`);
  ok(JSON.stringify({ ...L(SOLO), portal: { ...L(SOLO).portal, tour: undefined } }) === rest && globalThis.__pushes.length === 0, 'the rest of the record stands to the letter, its last change and its activity too, and nobody is pushed');
  from = mark(); r = await tour(phone, { step: 'needs' });
  ok(r._status === 200 && r._json.ok && leadWrites(from).length === 0 && L(SOLO).portal.tour.startedAt === t1.startedAt, 'the same step again is ok and writes nothing to the record');
  for (const step of ['message', 'idea', 'code', 'find', 'approve', 'task']) await tour(phone, { step });
  eq(L(SOLO).portal.tour.done, ['code', 'needs', 'task', 'approve', 'idea', 'find', 'message'], 'every step saves, kept in the order they run whatever order they came in');
  ok(L(SOLO).portal.tour.startedAt === t1.startedAt, 'startedAt is the first one\'s and never moves');
  const other = await secondPhone(TOKEN[SOLO]);
  r = await read(other);
  ok(other && r._json?.tour?.started === true && r._json.tour.done.length === 7 && !('finishedAt' in r._json.tour), `a second phone picks up at the same place (${JSON.stringify(r._json?.tour?.done)})`);

  const before = JSON.stringify(L(SOLO).portal.tour);
  const wrong = [];
  for (const b of [{ step: 'switchh' }, { step: '' }, { step: { $ne: 'x' } }, { step: ['needs'] }, { step: 'toString' }, {}, { finish: false }, { finish: 'yes' }, { skip: 1 }, { step: 'needs', finish: true }, { finish: true, skip: true }, { finish: null }]) wrong.push((await tour(phone, b))._status);
  ok(wrong.every(x => x === 400) && JSON.stringify(L(SOLO).portal.tour) === before, `an unknown step, none of the three, two at once or a finish that is not true is a 400 and changes nothing (${wrong.join(' ')})`);
  r = await door('POST', '', { body: { action: 'tour', step: 'needs' } });
  ok(r._status === 401 && r._json.error === 'sign in', `with no session it is the one 401 (${r._status})`);

  r = await tour(phone, { finish: true });
  const end = L(SOLO).portal.tour;
  ok(r._status === 200 && JSON.stringify(r._json) === '{"ok":true,"finished":true}' && !!end.finishedAt && end.how === 'done', `finish stamps finishedAt and how (${JSON.stringify(end)})`);
  const settled = JSON.stringify(L(SOLO).portal.tour); from = mark();
  const later = [await tour(phone, { skip: true }), await tour(phone, { finish: true }), await tour(other, { step: 'switch' })];
  ok(later.every(x => x._status === 200 && x._json.finished === true) && JSON.stringify(L(SOLO).portal.tour) === settled && anyWrites(from).length === 0, 'after that a skip, a finish and a step all answer ok and write nothing anywhere');
  const reads = [await read(phone), await read(other), await read(await secondPhone(TOKEN[SOLO])), await preview(SOLO)];
  ok(reads.every(x => x._status === 200 && !('tour' in x._json)), 'and there is no tour key at all: this phone, a second one, one that signs in later, my preview');

  const third = await signIn(TOKEN[ELSE]);
  r = await tour(third, { skip: true });
  ok(r._json?.finished === true && L(ELSE).portal.tour.how === 'skipped' && L(ELSE).portal.tour.startedAt && JSON.stringify(L(ELSE).portal.tour.done) === '[]' && !('tour' in (await read(third))._json), `skip before the first step is final too (${JSON.stringify(L(ELSE).portal.tour)})`);
}
seed();
{
  const phone = await signIn(TOKEN[SOLO]); const third = await signIn(TOKEN[ELSE]);
  let last = 200; let n = 0;
  for (; n < 130 && last === 200; n += 1) last = (await tour(phone, { step: 'needs' }))._status;
  ok(last === 429 && n === 121, `a hundred and twenty an hour, then 429 (call ${n}: ${last})`);
  const r = await tour(third, { step: 'needs' });
  ok(r._status === 200, `counted for that client alone: somebody else still saves (${r._status})`);
}

section('3. The account');
seed();
{
  const phone = await signIn(TOKEN[HOME]);
  let r = await read(phone);
  eq(r._json?.tour, { v: 1, steps: ['code', 'switch', 'needs', 'task', 'find', 'message'], done: ['code'], started: false, on: { task: HOME, find: LINK } }, 'on All businesses: their six, and the business each one runs on');
  r = await tour(phone, { step: 'switch', biz: LINK });
  ok(r._status === 200 && JSON.stringify(L(HOME).portal.tour?.done) === '["switch"]' && !L(LINK).portal.tour, `with a business open it is still written on the home lead (${JSON.stringify(L(HOME).portal.tour?.done)}, ${JSON.stringify(L(LINK).portal.tour || null)})`);
  r = await tour(phone, { step: 'needs' }, { biz: ELSE });
  ok(r._status === 200 && JSON.stringify(L(HOME).portal.tour.done) === '["switch","needs"]' && !L(ELSE).portal.tour, 'a biz that is not theirs is never read: their own home lead again, and the other account untouched');
  const all = [await read(phone), await read(phone, { biz: LINK }), await read(phone, { biz: HOME })];
  ok(all.every(x => JSON.stringify(x._json?.tour) === JSON.stringify(all[0]._json.tour)) && all[0]._json.tour.done.join(',') === 'code,switch,needs', 'All businesses and each business read the one memory');
  L(LINK).planner = { enabled: true, token: 'linkPLANNERabcdefghijklmn' };
  r = await read(phone);
  ok(r._json.tour.steps.includes('approve') && r._json.tour.steps.includes('idea') && r._json.tour.on.approve === LINK && r._json.tour.on.idea === LINK, `Posts on the second business: approve and idea join, on that business (${JSON.stringify(r._json.tour.on)})`);
  L(LINK).portal.shown = false;
  r = await read(phone);
  ok(!r._json.tour.steps.includes('switch') && !r._json.tour.steps.includes('approve') && JSON.stringify(r._json.tour.on) === '{}', `a business I hid takes its steps with it (${r._json.tour.steps.join(',')})`);
  L(LINK).portal.shown = true;
  /* two phones at once */
  const other = await secondPhone(TOKEN[HOME]);
  await Promise.all([tour(phone, { step: 'task' }), tour(other, { step: 'find' }), tour(phone, { step: 'approve' })]);
  eq(L(HOME).portal.tour.done, ['switch', 'needs', 'task', 'approve', 'find'], 'three steps from two phones at once: none is lost');
  const both = await Promise.all([tour(phone, { finish: true }), tour(other, { skip: true }), tour(phone, { step: 'message' })]);
  const end = JSON.stringify(L(HOME).portal.tour); await tour(other, { skip: true });
  ok(both.every(x => x._status === 200) && JSON.stringify(L(HOME).portal.tour) === end && ['done', 'skipped'].includes(L(HOME).portal.tour.how), `finish and skip at once: one of them stands and stays (${L(HOME).portal.tour.how})`);
  ok(!('tour' in (await read(phone))._json) && !('tour' in (await read(phone, { biz: LINK }))._json), 'finished for the account: gone from every business');
  ok(!L(SOLO).portal.tour && !L(ELSE).portal.tour && !L(LINK).portal.tour, 'no other record ever got one');
}
seed();
{
  const phone = await signIn(TOKEN[SOLO]);
  const two = await Promise.all([tour(phone, { step: 'needs' }), tour(phone, { step: 'task' })]);
  ok(two.every(x => x._status === 200) && JSON.stringify(L(SOLO).portal.tour.done) === '["needs","task"]', `the first two steps at once: both are kept (${JSON.stringify(L(SOLO).portal.tour.done)})`);
}

section('4. My side');
seed();
{
  const phone = await signIn(TOKEN[SOLO]);
  await tour(phone, { step: 'needs' }); await tour(phone, { step: 'approve' });
  const had = JSON.stringify(L(SOLO).portal.tour);
  let r = await admin('PATCH', 'call-leads', { body: { id: SOLO, set: { portal: { hours: 'Weekdays 9 to 5' } } } });
  ok(r._status === 200 && L(SOLO).portal.hours === 'Weekdays 9 to 5' && JSON.stringify(L(SOLO).portal.tour) === had, `my own portal save keeps where they are (${JSON.stringify(L(SOLO).portal.tour?.done)})`);
  r = await admin('PATCH', 'call-leads', { body: { id: SOLO, set: { portal: { tour: { v: 1, done: [], finishedAt: '2026-01-01T00:00:00.000Z', how: 'done' } } } } });
  ok(r._status === 200 && JSON.stringify(L(SOLO).portal.tour) === had, 'and a tour sent through it is dropped');
  r = await admin('PATCH', 'call-leads', { body: { id: ELSE, set: { portal: { hours: 'Mornings' } } } });
  ok(r._status === 200 && !('tour' in L(ELSE).portal), 'a client who has not begun gets none from my save');

  /* my preview */
  const from = mark();
  const shown = await preview(SOLO); const mine = await read(phone);
  ok(shown._status === 200 && JSON.stringify(shown._json.tour) === JSON.stringify(mine._json.tour) && JSON.stringify(shown._json.needs) === JSON.stringify(mine._json.needs), `my preview reads the same walkthrough and the same list (${JSON.stringify(shown._json.tour?.done)})`);
  ok(leadWrites(from).filter(x => JSON.stringify(x.update).includes('tour')).length === 0, 'and reading it, theirs or mine, writes nothing to it');
  const quiet = mark(); await preview(SOLO); await preview(HOME); await preview(HOME, LINK);
  ok(anyWrites(quiet).length === 0, `my preview writes nothing at all (${anyWrites(quiet).length})`);
  const no = await admin('POST', 'client-app', { body: { action: 'tour', id: SOLO, step: 'task' } });
  ok(no._status === 400 && JSON.stringify(L(SOLO).portal.tour) === had, `and it has no door to write through (${no._status})`);

  /* Show it again */
  await tour(phone, { finish: true });
  const noAuth = await admin('PATCH', 'call-leads', { body: { action: 'portal', op: 'tour_reset', id: SOLO }, signedIn: false });
  ok(noAuth._status === 401 && !!L(SOLO).portal.tour.finishedAt, `without my session it is refused (${noAuth._status})`);
  const keep = JSON.stringify({ ...L(SOLO).portal, tour: undefined }); const at = mark();
  r = await admin('PATCH', 'call-leads', { body: { action: 'portal', op: 'tour_reset', id: SOLO } });
  const w = leadWrites(at);
  ok(r._status === 200 && JSON.stringify(r._json) === '{"ok":true}' && !('tour' in L(SOLO).portal) && JSON.stringify({ ...L(SOLO).portal, tour: undefined }) === keep, `Show it again clears it and nothing else (${r._status} ${JSON.stringify(r._json)})`);
  ok(w.length === 1 && Object.keys(w[0].update.$unset || {}).join(',') === 'portal.tour' && Object.keys(w[0].update.$set || {}).join(',') === 'updatedAt', 'one write: one $unset, of portal.tour');
  r = await read(phone);
  ok(r._json?.tour?.started === false && r._json.tour.done.join(',') === 'code', `and they are asked from the first step again (${JSON.stringify(r._json?.tour)})`);
  await tour(phone, { step: 'task' });
  eq(L(SOLO).portal.tour.done, ['task'], 'a step after that starts a new one');

  await tour(await signIn(TOKEN[HOME]), { step: 'switch' });
  r = await admin('PATCH', 'call-leads', { body: { action: 'portal', op: 'tour_reset', id: LINK } });
  ok(r._status === 409 && /client this business sits under/.test(r._json.error) && L(HOME).portal.tour?.done?.length === 1, `a business under another client is refused in words, and the account's stands (${r._status} ${r._json.error})`);
  const ghost = [await admin('PATCH', 'call-leads', { body: { action: 'portal', op: 'tour_reset', id: '507f1f77bcf86cd799439099' } }), await admin('PATCH', 'call-leads', { body: { action: 'portal', op: 'tour_reset', id: { $ne: null } } })];
  ok(ghost.every(x => x._status === 404) && !!L(HOME).portal.tour && !!L(SOLO).portal.tour, `a client that is not there, or an operator for an id, is a 404 and clears nobody (${ghost.map(x => x._status).join(', ')})`);
  ok(globalThis.__pushes.length === 0, `not one push from any of it (${globalThis.__pushes.length})`);
}

section('5. Show me around again');
seed();
{
  const phone = await signIn(TOKEN[HOME]); const fresh = { v: 1, steps: ['code', 'switch', 'needs', 'task', 'find', 'message'], done: ['code'], started: false, on: { task: HOME, find: LINK } };
  await tour(phone, { step: 'switch' }); await tour(phone, { finish: true });
  await read(phone); // the one read that may stamp the day, out of the way
  const whole = () => JSON.stringify([_stores.call_leads, _stores.projects]); const before = whole(); let from = mark();
  const r = await read(phone, { view: 'tour' });
  ok(r._status === 200 && JSON.stringify(r._json) === JSON.stringify(fresh) && whole() === before && anyWrites(from).length === 0 && !('tour' in (await read(phone))._json), `after finishing, ?view=tour answers their steps from the first one, writes nothing, and the plain read still has no tour key (${JSON.stringify(r._json)})`);
  from = mark();
  const part = (id, biz) => admin('GET', 'client-app', { query: { view: 'portal', part: 'tour', id, ...(biz ? { biz } : {}) } });
  const mine = [await part(HOME), await part(HOME, LINK)];
  ok(mine.every(x => x._status === 200 && JSON.stringify(x._json) === JSON.stringify(fresh)) && whole() === before && anyWrites(from).length === 0, `my preview's part=tour answers the same, with a business open too, and writes nothing (${mine.map(x => x._status).join(' ')})`);
  L(ELSE).portal.homeId = ''; L(LINK).portal.shown = false;
  const none = [await read(phone, { view: 'tour', biz: ELSE }), await read(phone, { view: 'tour', biz: LINK }), await part(HOME, ELSE), await door('GET', '', { query: { view: 'tour' } })];
  ok(none.map(x => x._status).join(' ') === '404 404 404 401' && none.every(x => !('steps' in (x._json || {}))), `a business of another client, or one I hid, is the one 404, and no session is the one 401 (${none.map(x => x._status).join(' ')})`);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
