#!/usr/bin/env node
/* The client app's code door (client app job, milestone 2), against the real handlers on the shared in-memory Mongo
 * (scripts/fake-mongo.js): the weak code rule and its mirror, the setup link's step, setting a code, signing in by the
 * link, a phone or an email, the one 401 for no match, two matches and a wrong code, the lockouts at five and ten and
 * Rob's one push, the per IP limiter, the vz_client cookie (its attributes, its signature over the version, tampering,
 * expiry), Rob's Reset code signing every device out, and no response carrying any part of portal.code. The CRM reads
 * the code's status only, a save carries the code forward, and the backup holds no hash. And the app's own Sign out: a waiting
 * print order goes first, this phone's pings stop, and nothing they typed stays for the next person.
 *
 *   node scripts/client-app-test.mjs
 *   API_SRC=/a/cut/copy/of/api node scripts/client-app-test.mjs   (scripts/client-app-guard-proof.mjs) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpBase = path.join(repoRoot, '.tmp-verify');
fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'clientapp-'));
const apiDst = path.join(tmp, 'api');
fs.cpSync(process.env.API_SRC || path.join(repoRoot, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), `export const _sent = { rob: [], client: [] };
export async function sendPush(db, m, o) { _sent.rob.push({ ...m, now: o?.now }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }
export async function sendClientPush(db, leadId, m) { _sent.client.push({ leadId: String(leadId), ...m }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }
export const ownerSubs = (db) => db.collection('push_subscriptions').find({ role: { $ne: 'client' } }).toArray();
export const clientSubs = (db, leadId) => db.collection('push_subscriptions').find({ role: 'client', leadId: String(leadId) }).toArray();
`);

let fails = 0; let passes = 0;
const failed = [];
const ok = (c, m, id = '') => { if (c) { passes++; console.log(`ok   ${m}`); } else { fails++; failed.push(id || m); console.log(`FAIL ${id ? `[${id}] ` : ''}${m}`); } };
process.env.SESSION_SECRET = 'test-secret-not-real';
delete process.env.VERCEL;

const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _reset, _log } = await load('_lib/mongo.js');
const { _sent } = await load('_lib/notify.js');
const door = (await load('_routes/app-public.js')).handler;
const showcase = (await load('showcase.js')).default;
const reset = (await load('_routes/client-app.js')).handler;
const callLeads = (await load('_routes/call-leads.js')).handler;
const backup = (await load('_routes/backup.js')).handler;
const plannerDoor = (await load('planner.js')).default;
const portalDoor = (await load('_routes/portal-public.js')).handler;
const adminIndex = (await load('admin/index.js')).default;
const { resolveVars } = await load('_lib/email/vars.js');
const portalMods = await load('_lib/portalModules.js');
const plannerPush = await load('_lib/plannerPush.js');
const session = await load('_lib/clientSession.js');
const codeLib = await load('_lib/clientCode.js');

const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, send(b) { this._body = b; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, end() { return this; } });
let ipN = 1;
const freshIp = () => `198.51.100.${ipN++}`;
let IP = freshIp();
async function call(fn, method, { query = {}, body, cookie = '', ip = IP, headers = {} } = {}) {
  const res = fakeRes();
  try { await fn({ method, query, body, headers: { 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}), ...headers }, url: '/api/app', socket: {} }, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.stack || e) }; }
  return res;
}
const app = (method, a, opts = {}) => call(door, method, { ...opts, query: { ...(opts.query || {}), a } });
const cookieOf = (res) => { const c = String(res._headers['Set-Cookie'] || ''); const m = /^vz_client=([^;]*)/.exec(c); return m ? `vz_client=${m[1]}` : ''; };

/* Every door response is kept, and scanned at the end for any part of portal.code. */
const seen = [];
const keep = (r) => { seen.push(r._json); return r; };
const keysDeep = (v, out = new Set()) => { if (Array.isArray(v)) v.forEach(x => keysDeep(x, out)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); } return out; };

const PORTAL = 'prtl_app_token_abcdefghijklmn';
const PLANNER = 'plnr_app_token_abcdefghijklmn';
const PLANNER_ONLY = 'plnr_only_token_abcdefghijklm';
const LEAD = '507f1f77bcf86cd799439051', PLAN = '507f1f77bcf86cd799439052', TWIN_A = '507f1f77bcf86cd799439053', TWIN_B = '507f1f77bcf86cd799439054', OFF = '507f1f77bcf86cd799439055';
const lead = (id) => _stores.call_leads.find(l => String(l._id) === id);
function seed() {
  _reset();
  _sent.rob.length = 0;
  _stores.call_leads = [
    { _id: LEAD, business: 'Kims Cafe', askFor: 'Kim Lee', phone: '(555) 201-3344', email: 'Kim@KimsCafe.example', stage: 'client', showcase: { displayName: 'Kims Cafe' }, portal: { token: PORTAL, views: 0 }, planner: { enabled: true, token: PLANNER } },
    { _id: PLAN, business: 'Plan Only Co', askFor: 'Pat Doe', phone: '555-777-1000', email: 'pat@plan.example', stage: 'client', planner: { enabled: true, token: PLANNER_ONLY } },
    { _id: TWIN_A, business: 'Twin A', askFor: 'Ann', phone: '555 909 1212', email: 'a@twin.example', stage: 'client', portal: { token: 'prtl_twin_a_token_abcdefghijk' } },
    { _id: TWIN_B, business: 'Twin B', askFor: 'Bea', phone: '+1 555 909 1212', email: 'b@twin.example', stage: 'client', portal: { token: 'prtl_twin_b_token_abcdefghijk' } },
    { _id: OFF, business: 'Off Co', askFor: 'Oz', phone: '555 000 1111', stage: 'client', planner: { enabled: false, token: 'plnr_off_token_abcdefghijklm' } },
  ];
  _stores.settings = [];
  _stores.push_subscriptions = [];
}
const setCode = async (token, code, ip = IP) => keep(await app('POST', 'set', { body: { token, code, again: code }, ip }));

console.log('\n1. the weak code rule and its mirror');
{
  ok(fs.readFileSync(path.join(repoRoot, 'src/shared/clientCode.js'), 'utf8') === fs.readFileSync(path.join(apiDst, '_lib/clientCode.js'), 'utf8'), 'api/_lib/clientCode.js is src/shared/clientCode.js byte for byte', 'mirror');
  const repeats = Array.from({ length: 10 }, (_, d) => String(d).repeat(4));
  const up = Array.from({ length: 7 }, (_, d) => [0, 1, 2, 3].map(i => d + i).join(''));
  const down = Array.from({ length: 7 }, (_, d) => [3, 2, 1, 0].map(i => d + i).join(''));
  const list = ['1212', '1004', '2000', '2001', '1010', '1122', '1313', '6969', '2580', '0852'];
  ok(up[0] === '0123' && up[6] === '6789' && down[0] === '3210' && down[6] === '9876', 'the runs are 0123 to 6789 and 3210 to 9876');
  const weak = [...repeats, ...up, ...down, ...list];
  ok(weak.every(c => codeLib.isWeakCode(c)), `every weak code is refused (${weak.length}: four of one digit, the runs both ways, the list)`, 'weak-rule');
  const fine = ['4831', '0247', '9051', '1357', '2468', '7359', '0129', '8642'];
  ok(fine.every(c => !codeLib.isWeakCode(c)), `a code that is none of those is allowed (${fine.join(', ')})`);
  ok(['', '123', '12345', 'abcd', '12 4', null, undefined, 1234].every(c => codeLib.isWeakCode(c)), 'anything that is not four digits is refused as well');
  ok(codeLib.phoneKey('(555) 201-3344') === '5552013344' && codeLib.phoneKey('+1 555 201 3344') === '5552013344' && codeLib.phoneKey('201-3344') === '', 'a phone is its last ten digits, and fewer than ten is no phone');
  ok(codeLib.emailKey('  Kim@KimsCafe.Example ') === 'kim@kimscafe.example' && codeLib.emailKey('not an email') === '', 'an email is lowercased and trimmed');
  ok(codeLib.identifierOf('kim@kimscafe.example')?.kind === 'email' && codeLib.identifierOf('555.201.3344')?.kind === 'phone' && codeLib.identifierOf('hello') === null, 'an identifier is an email with an @, else a phone of ten digits');
}

console.log('\n2. the setup link');
{
  seed();
  const dead = keep(await app('GET', 'token', { query: { token: 'nope_not_a_real_token_00000' } }));
  const bad = keep(await app('GET', 'token', { query: { token: 'x<script>' } }));
  const none = keep(await app('GET', 'token', {}));
  const off = keep(await app('GET', 'token', { query: { token: 'plnr_off_token_abcdefghijklm' } }));
  const bodies = [dead, bad, none, off].map(r => `${r._status} ${JSON.stringify(r._json)}`);
  ok(bodies.every(b => b === '404 {"error":"not found"}'), `an unknown, a malformed, a missing and a switched off token are the same 404 (${[...new Set(bodies)].join(' | ')})`);
  const p = keep(await app('GET', 'token', { query: { token: PORTAL } }));
  const q = keep(await app('GET', 'token', { query: { token: PLANNER_ONLY } }));
  ok(p._status === 200 && p._json.step === 'set' && q._json?.step === 'set', 'a portal link and a planner link with no code yet say set');
  ok(JSON.stringify(Object.keys(p._json).sort()) === '["lock","step"]' && !JSON.stringify(p._json).includes('Kim'), `a token alone says only the step and the lock, nothing about the client (${Object.keys(p._json).join(', ')})`, 'token-data');
  ok(p._headers['Cache-Control'] === 'no-store', 'the door is no-store');
  /* A business linked under another client signs in with that client's code: neither of its own old links opens, or could give it a code. */
  const TRUCK = '507f1f77bcf86cd799439056'; const T_PORTAL = 'prtl_truck_token_abcdefghijk', T_PLAN = 'plnr_truck_token_abcdefghijk';
  _stores.call_leads.push({ _id: TRUCK, business: 'Kims Truck', askFor: 'Kim Lee', stage: 'client', portal: { token: T_PORTAL, homeId: LEAD, shown: true }, planner: { enabled: true, token: T_PLAN } });
  const old = []; for (const token of [T_PLAN, T_PORTAL]) { old.push(keep(await app('GET', 'token', { query: { token } })), await setCode(token, '4831', freshIp()), keep(await app('POST', 'signin', { body: { token, code: '4831' }, ip: freshIp() }))); }
  ok(old[0]._status === 404 && old[3]._status === 404 && old.every(r => r._status >= 400 && !cookieOf(r)) && !lead(TRUCK).portal.code, `a linked business's old planner link and portal link open nothing and set no code (${old.map(r => r._status).join(' ')})`, 'linked-link');
  const routed = keep(await call(showcase, 'GET', { query: { r: 'app', a: 'token', token: PORTAL } }));
  ok(routed._status === 200 && routed._json?.step === 'set', 'api/showcase.js hands r=app to the code door (the /api/app/:action rewrite)');
}

console.log('\n3. setting a code');
{
  seed();
  for (const c of ['1111', '1234', '9876', '2580', '0852']) {
    const r = keep(await app('POST', 'set', { body: { token: PORTAL, code: c, again: c }, ip: freshIp() }));
    ok(r._status === 400 && r._json?.error === 'weak' && !lead(LEAD).portal.code, `${c} is refused as weak and nothing is written`, 'set-weak');
  }
  const mism = keep(await app('POST', 'set', { body: { token: PORTAL, code: '4831', again: '4832' } }));
  ok(mism._status === 400 && mism._json?.error === 'mismatch' && !lead(LEAD).portal.code, 'the second four must be the first four');
  const shape = keep(await app('POST', 'set', { body: { token: PORTAL, code: '48a1', again: '48a1' } }));
  ok(shape._status === 400 && shape._json?.error === 'four digits', 'a code that is not four digits is a 400');
  const unknown = keep(await app('POST', 'set', { body: { token: 'nope_not_a_real_token_00000', code: '4831', again: '4831' } }));
  ok(unknown._status === 404, 'an unknown link cannot set a code');
  const good = await setCode(PORTAL, '4831');
  const stored = lead(LEAD).portal.code || {};
  ok(good._status === 200 && good._json?.ok && good._json.home === 'portal' && good._json.portal === true && good._json.planner === true, 'a good code signs this device in and lands on the portal');
  ok(stored.hash && stored.salt && stored.hash !== '4831' && !JSON.stringify(stored).includes('4831') && stored.version === 1 && stored.fails === 0 && stored.locked === false && stored.lockedUntil === '' && !!stored.setAt, 'portal.code is a scrypt hash and a salt, version 1, no fails, unlocked, never the digits');
  const sc = String(good._headers['Set-Cookie'] || '');
  ok(/^vz_client=[^;]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000$/.test(sc) && !/Domain=/i.test(sc), `the cookie is vz_client, HttpOnly, Secure, SameSite=Lax, Path=/, host only, 365 days (${sc.replace(/=[^;]+;/, '=...;')})`, 'cookie-attrs');
  const again = keep(await app('POST', 'set', { body: { token: PORTAL, code: '7359', again: '7359' } }));
  ok(again._status === 409 && codeLibMatches(lead(LEAD).portal.code, '4831'), 'a client who has a code cannot be given another through the link (409, the first code stands)', 'set-once');
  const step = keep(await app('GET', 'token', { query: { token: PLANNER } }));
  ok(step._json?.step === 'signin', 'the planner link of the same client now says sign in');
  const plan = await setCode(PLANNER_ONLY, '0247');
  ok(plan._status === 200 && plan._json.home === 'planner' && plan._json.portal === false, 'a planner only client lands on the planner');
}
function codeLibMatches(stored, code) { return session.codeMatches(stored, code); }

console.log('\n4. the session');
{
  seed();
  const set = await setCode(PORTAL, '4831');
  const ck = cookieOf(set);
  const me = keep(await app('GET', 'me', { cookie: ck }));
  ok(me._status === 200 && me._json?.signedIn === true && me._json.home === 'portal' && me._json.firstName === 'Kim', 'the cookie reads back as signed in, home the portal, first name Kim');
  const anon = keep(await app('GET', 'me', {}));
  ok(anon._status === 200 && anon._json?.signedIn === false && JSON.stringify(Object.keys(anon._json).sort()) === '["signedIn","textRob"]' && anon._json.textRob === '', 'no cookie is signed out, and nothing else (no number for Rob in Settings yet)');
  _stores.settings.push({ _id: 'profile', phone: '(555) 010-0100', email: 'rob@studio.example' });
  const anon2 = keep(await app('GET', 'me', {}));
  ok(anon2._json?.textRob === '5550100100' && !JSON.stringify(anon2._json).includes('studio.example'), "signed out, the sign in gets Rob's own number for the Forgot it text, and nothing else from Settings");
  const [id, v, exp, sig] = ck.slice('vz_client='.length).split('.');
  const tamperId = keep(await app('GET', 'me', { cookie: `vz_client=${PLAN}.${v}.${exp}.${sig}` }));
  const tamperExp = keep(await app('GET', 'me', { cookie: `vz_client=${id}.${v}.${Number(exp) + 1000}.${sig}` }));
  const tamperSig = keep(await app('GET', 'me', { cookie: `vz_client=${id}.${v}.${exp}.${sig.slice(0, -2)}xx` }));
  ok([tamperId, tamperExp, tamperSig].every(r => r._json?.signedIn === false), 'a cookie with another lead, another expiry or a broken signature is no session', 'cookie-tamper');
  const past = session.signClient(LEAD, 1, -1);
  ok((await app('GET', 'me', { cookie: `vz_client=${past}` }))._json?.signedIn === false, 'an expired cookie is no session');
  const asAdmin = keep(await app('GET', 'me', { cookie: `vz_admin=${exp}.${sig}` }));
  ok(asAdmin._json?.signedIn === false, "the admin's cookie is not a client session");
  ok(session.verifyClient({ headers: { cookie: ck } })?.leadId === LEAD, 'verifyClient reads the cookie with no database');
  const out = keep(await app('POST', 'signout', { cookie: ck }));
  ok(out._status === 200 && /^vz_client=; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=0$/.test(String(out._headers['Set-Cookie'])), 'sign out clears the cookie on this device');
}

console.log('\n5. signing in');
{
  seed();
  await setCode(PORTAL, '4831');
  await setCode('prtl_twin_a_token_abcdefghijk', '0247');
  await setCode('prtl_twin_b_token_abcdefghijk', '9051');
  IP = freshIp();
  const viaToken = keep(await app('POST', 'signin', { body: { token: PLANNER, code: '4831' } }));
  ok(viaToken._status === 200 && cookieOf(viaToken) && viaToken._json.home === 'portal', 'the right code on a setup link signs in');
  const viaPhone = keep(await app('POST', 'signin', { body: { identifier: '+1 555.201.3344', code: '4831' } }));
  ok(viaPhone._status === 200 && cookieOf(viaPhone), 'the right code with the phone, written another way, signs in (last ten digits)', 'signin-phone');
  const viaEmail = keep(await app('POST', 'signin', { body: { identifier: '  KIM@kimscafe.EXAMPLE ', code: '4831' } }));
  ok(viaEmail._status === 200 && cookieOf(viaEmail), 'the right code with the email, in any case and with spaces, signs in');
  const wrong = keep(await app('POST', 'signin', { body: { identifier: '5552013344', code: '7359' } }));
  const unknownPhone = keep(await app('POST', 'signin', { body: { identifier: '555 123 9999', code: '4831' } }));
  const unknownEmail = keep(await app('POST', 'signin', { body: { identifier: 'nobody@nowhere.example', code: '4831' } }));
  const twins = keep(await app('POST', 'signin', { body: { identifier: '5559091212', code: '0247' } }));
  const noCodeYet = keep(await app('POST', 'signin', { body: { identifier: '555-777-1000', code: '0247' } }));
  const junk = keep(await app('POST', 'signin', { body: { identifier: 'hello', code: '4831' } }));
  const answers = [wrong, unknownPhone, unknownEmail, twins, noCodeYet, junk].map(r => `${r._status} ${JSON.stringify(r._json)} ${r._headers['Set-Cookie'] ? 'cookie' : ''}`);
  ok(answers.every(a => a === answers[0]) && answers[0].startsWith('401 {"error":"did not match"}'), `a wrong code, an unknown phone, an unknown email, a phone two clients share, a client with no code and junk are one answer (${[...new Set(answers)].join(' | ')})`, 'same-401');
  /* The same work: a lookup that finds no one still pays for a scrypt. Medians of five, the miss at least 40% of the wrong code's time. */
  const time = async (body) => { const t = []; for (let i = 0; i < 5; i++) { const s = process.hrtime.bigint(); await app('POST', 'signin', { body, ip: freshIp() }); t.push(Number(process.hrtime.bigint() - s) / 1e6); } return t.sort((a, b) => a - b)[2]; };
  const tMiss = await time({ identifier: '555 123 9999', code: '4831' });
  const tWrong = await time({ token: 'prtl_twin_a_token_abcdefghijk', code: '7359' });
  ok(tMiss >= tWrong * 0.4, `no match costs the same scrypt as a wrong code (median ${tMiss.toFixed(1)} ms beside ${tWrong.toFixed(1)} ms)`, 'same-work');
  seed();
  await setCode(PORTAL, '4831');
  IP = freshIp();
  for (let i = 0; i < 3; i++) await app('POST', 'signin', { body: { token: PORTAL, code: '7359' } });
  ok(lead(LEAD).portal.code.fails === 3, 'three wrong codes count three');
  await app('POST', 'signin', { body: { token: PORTAL, code: '4831' } });
  ok(lead(LEAD).portal.code.fails === 0, 'a right code clears the count', 'fails-clear');
}

console.log('\n6. the lockouts');
{
  seed();
  await setCode(PORTAL, '4831');
  IP = freshIp();
  const wrongs = [];
  for (let i = 0; i < 4; i++) wrongs.push(keep(await app('POST', 'signin', { body: { identifier: '5552013344', code: '7359' } })));
  ok(wrongs.every(r => r._status === 401), 'four wrong in a row are four plain 401s');
  const fifth = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '7359' } }));
  const until = Date.parse(lead(LEAD).portal.code.lockedUntil || '') || 0;
  ok(fifth._status === 423 && fifth._json?.error === 'locked' && fifth._json.hard === false && fifth._json.minutes === 15 && until > Date.now() + 14 * 60000 && until <= Date.now() + 15 * 60000, `the fifth wrong in a row locks the code for fifteen minutes (${fifth._status} ${JSON.stringify(fifth._json)})`, 'soft-lock');
  const rightDuring = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '4831' } }));
  ok(rightDuring._status === 423 && !rightDuring._headers['Set-Cookie'], 'the right code during the lock does not sign in, and says how long', 'soft-lock-holds');
  const phoneWrong = keep(await app('POST', 'signin', { body: { identifier: '5552013344', code: '7359' } }));
  ok(phoneWrong._status === 401 && JSON.stringify(phoneWrong._json) === '{"error":"did not match"}' && lead(LEAD).portal.code.fails === 5, 'by phone, a wrong code during the lock is the same 401, and a try during a lock is not counted');
  const phoneRight = keep(await app('POST', 'signin', { body: { identifier: '5552013344', code: '4831' } }));
  ok(phoneRight._status === 423 && phoneRight._json.minutes >= 14, 'by phone, only the right code learns of the lock and the minutes left');
  const link = keep(await app('GET', 'token', { query: { token: PORTAL } }));
  ok(link._json?.step === 'signin' && link._json.lock?.hard === false && link._json.lock.minutes >= 14, 'the setup link says locked, with the minutes left');
  lead(LEAD).portal.code.lockedUntil = new Date(Date.now() - 1000).toISOString();
  let last = null;
  for (let i = 6; i <= 9; i++) last = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '7359' } }));
  ok(last._status === 401 && lead(LEAD).portal.code.fails === 9 && !lead(LEAD).portal.code.locked, 'once the fifteen minutes are up, wrong six to nine are counted and the code is still open');
  ok(_sent.rob.length === 0, 'no push to Rob before the tenth');
  const tenth = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '7359' } }));
  ok(tenth._status === 423 && tenth._json.hard === true && lead(LEAD).portal.code.locked === true, `the tenth wrong in a row locks it until Rob resets it (${tenth._status} ${JSON.stringify(tenth._json)})`, 'hard-lock');
  const push = _sent.rob[0] || {};
  ok(_sent.rob.length === 1 && push.category === 'client' && /Kims Cafe/.test(push.title) && /\/clients\//.test(push.url) && !/4831|7359/.test(JSON.stringify(push)), `Rob gets one push, category client, naming the client and no code (${push.title})`, 'hard-push');
  const rightAfter = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '4831' } }));
  const phoneAfter = keep(await app('POST', 'signin', { body: { identifier: 'kim@kimscafe.example', code: '7359' } }));
  ok(rightAfter._status === 423 && rightAfter._json.hard && phoneAfter._status === 401 && _sent.rob.length === 1, 'the right code does not open a hard lock, more tries push nothing more', 'hard-lock-holds');
}

console.log('\n7. the per IP limiter');
{
  seed();
  await setCode(PORTAL, '4831', freshIp());
  const ip = freshIp();
  let r = null;
  for (let i = 0; i < 20; i++) r = await app('POST', 'signin', { body: { identifier: `555 300 ${String(1000 + i)}`, code: '4831' }, ip });
  ok(r._status === 401, 'twenty tries from one address in an hour are answered');
  const over = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '4831' }, ip }));
  ok(over._status === 429 && over._headers['Retry-After'] && !over._headers['Set-Cookie'], 'the twenty first is a 429 with Retry-After, even with the right code', 'ip-limit');
  const other = keep(await app('POST', 'signin', { body: { token: PORTAL, code: '4831' }, ip: freshIp() }));
  ok(other._status === 200, 'another address is not held back');
  const sip = freshIp();
  for (let i = 0; i < 20; i++) await app('POST', 'set', { body: { token: 'nope_not_a_real_token_00000', code: '4831', again: '4831' }, ip: sip });
  const setOver = keep(await app('POST', 'set', { body: { token: PLANNER_ONLY, code: '0247', again: '0247' }, ip: sip }));
  ok(setOver._status === 429 && !lead(PLAN).portal?.code, 'the set door has the same twenty an hour per address', 'ip-limit-set');
  ok(_stores.settings.filter(d => /^rate:app(set|sign):/.test(String(d._id))).every(d => !JSON.stringify(d).includes('198.51.100')), 'the limiter keys hold a hash of the address, never the address');
}

/* Guesses sent at the same moment see each other: each one is counted as it is answered, so a burst gets no more than one after another
 * does. (The fake's reads are copies and every request here is in flight at once, so they really cross.) */
console.log('\n7b. many at once');
{
  const wrongCodes = Array.from({ length: 60 }, (_, i) => String(6000 + i * 7)); const code = () => lead(LEAD).portal.code;
  seed(); await setCode(PORTAL, '4831', freshIp());
  let ip = freshIp(); const by = (rs, n) => rs.filter(r => r._status === n).length;
  let rs = (await Promise.all(Array.from({ length: 60 }, (_, i) => app('POST', 'signin', { body: { identifier: `555 300 ${1000 + i}`, code: '7359' }, ip })))).map(keep);
  ok(by(rs, 401) === 20 && by(rs, 429) === 40 && rs.filter(r => r._status === 429).every(r => Number(r._headers['Retry-After']) > 3500), `sixty tries at once from one address: twenty are answered, the rest are a 429 with Retry-After (${by(rs, 401)}, ${by(rs, 429)})`, 'burst-ip');
  /* From sixty addresses, the right code the last of them: five are compared, then it is locked, and nobody is let in or told more. */
  rs = (await Promise.all([...wrongCodes.slice(0, 59), '4831'].map(c => app('POST', 'signin', { body: { identifier: '5552013344', code: c }, ip: freshIp() })))).map(keep);
  ok(code().fails === 5 && !code().locked && Date.parse(code().lockedUntil) > Date.now() && rs.every(r => r._status === 401 && !r._headers['Set-Cookie'] && JSON.stringify(r._json) === '{"error":"did not match"}'), `sixty codes at once by phone: five are counted, the code locks, and the right one among the rest is the same 401 (${code().fails}, ${[...new Set(rs.map(r => r._status))].join()})`, 'burst-code');
  code().lockedUntil = new Date(Date.now() - 1000).toISOString();
  rs = (await Promise.all(wrongCodes.map(c => app('POST', 'signin', { body: { token: PORTAL, code: c }, ip: freshIp() })))).map(keep);
  ok(code().fails === 10 && code().locked === true && by(rs, 401) + by(rs, 423) === 60 && by(rs, 200) === 0, `the next sixty: ten in all are counted and it is locked until I reset it (${code().fails}, ${code().locked})`, 'burst-hard');
  ok(_sent.rob.length === 1 && /locked/.test(_sent.rob[0].title), `and I hear about it once (${_sent.rob.length})`, 'burst-push');
  /* The right code beside wrong ones, under the limit: in, and the count is clear for whoever comes after. */
  seed(); await setCode(PORTAL, '4831', freshIp());
  rs = await Promise.all(['7359', '4831', '7360'].map(c => app('POST', 'signin', { body: { identifier: '5552013344', code: c }, ip: freshIp() })));
  ok(by(rs, 200) === 1 && by(rs, 401) === 2 && code().fails < 2 && !code().lockedUntil, `her own code beside two wrong ones still signs her in and clears the count (${rs.map(r => r._status).join()}, ${code().fails})`, 'burst-right');
  ip = freshIp();
  /* A reset in the middle: a code being checked while I reset it opens nothing. */
  { const L = _stores.call_leads; let n = 0; L.find = function find(...a) { if (!n && _log.at(-1)?.op === 'updateOne' && _log.at(-1).collection === 'call_leads') { n = 1; const l = Array.prototype.find.call(this, x => x._id === LEAD); l.portal.code = { ...l.portal.code, hash: '', salt: '', version: l.portal.code.version + 1, fails: 0 }; } return Array.prototype.find.apply(this, a); }; }
  const late = await app('POST', 'signin', { body: { token: PORTAL, code: '4831' }, ip }); delete _stores.call_leads.find;
  ok(late._status === 401 && !late._headers['Set-Cookie'], `a code being checked while I reset it opens nothing (${late._status})`, 'burst-reset');
}

/* The first code, set twice at the same moment (two taps, or two people with the link): one of them is the code, and the other is told
 * there is one already and is not let in. After a reset the same, over the empty code a reset leaves. */
console.log('\n7c. the first code, twice at once');
for (const reset of [false, true]) {
  seed(); if (reset) { await setCode(PORTAL, '7359', freshIp()); const l = lead(LEAD); l.portal.code = { ...l.portal.code, hash: '', salt: '', version: l.portal.code.version + 1 }; }
  const from = reset ? 2 : 0; const rs = (await Promise.all(['4831', '7360', '2946'].map(c => app('POST', 'set', { body: { token: PORTAL, code: c, again: c }, ip: freshIp() })))).map(keep);
  const won = ['4831', '7360', '2946'][rs.findIndex(r => r._status === 200)]; const c = lead(LEAD).portal.code;
  ok(rs.map(r => r._status).sort().join() === '200,409,409' && rs.every(r => (r._status === 200) === !!r._headers['Set-Cookie']) && c.version === from + 1, `${reset ? 'after a reset' : 'the first time'}: one is set and one is in (${rs.map(r => r._status).join()}, version ${c.version})`, 'set-burst');
  ok((await app('POST', 'signin', { body: { token: PORTAL, code: won || '4831' }, ip: freshIp() }))._status === 200, 'and it is the code of the one who got in', 'set-burst');
}

console.log('\n8. Reset code');
{
  seed();
  const first = await setCode(PORTAL, '4831');
  const ck1 = cookieOf(first);
  const phone = keep(await app('POST', 'signin', { body: { identifier: '5552013344', code: '4831' } }));
  const ck2 = cookieOf(phone);
  lead(LEAD).portal.code.fails = 10; lead(LEAD).portal.code.locked = true;
  const r = await call(reset, 'POST', { body: { action: 'reset-code', id: LEAD } });
  const code = lead(LEAD).portal.code;
  ok(r._status === 200 && code.hash === '' && code.salt === '' && code.version === 2 && code.fails === 0 && code.locked === false, 'Reset code clears the code, unlocks it and bumps the version');
  ok(JSON.stringify(Object.keys(r._json.code).sort()) === '["fails","locked","lockedUntil","set","setAt"]' && r._json.code.set === false && !('hash' in r._json.code) && !('version' in r._json.code), 'its answer is the status, never the hash, the salt or the version');
  const [m1, m2] = [await app('GET', 'me', { cookie: ck1 }), await app('GET', 'me', { cookie: ck2 })];
  ok(m1._json?.signedIn === false && m2._json?.signedIn === false, 'every device signed in before is signed out', 'reset-signout');
  ok((await app('GET', 'token', { query: { token: PORTAL } }))._json?.step === 'set', 'the link says set again');
  const second = await setCode(PORTAL, '7359');
  const ck3 = cookieOf(second);
  ok(second._status === 200 && lead(LEAD).portal.code.version === 3 && (await app('GET', 'me', { cookie: ck3 }))._json?.signedIn === true && (await app('GET', 'me', { cookie: ck1 }))._json?.signedIn === false, 'the new code signs in at version 3 and the old cookie stays dead');
  /* The signature covers the version: an old cookie relabelled with the stored version must not verify. */
  const [id, , exp, sig] = ck1.slice('vz_client='.length).split('.');
  const relabelled = await app('GET', 'me', { cookie: `vz_client=${id}.3.${exp}.${sig}` });
  ok(relabelled._json?.signedIn === false, 'an old cookie with its version changed to the stored one does not verify (the version is signed)', 'cookie-version');
  /* A phone that is signed out gets no more pushes: her devices go with the code, and nobody else's do. */
  const row = (role, leadId, n) => ({ _id: n, role, leadId, subscription: { endpoint: `https://push.example/${n}` } });
  _stores.push_subscriptions = [row('client', LEAD, 'hers1'), row('client', LEAD, 'hers2'), row('client', PLAN, 'theirs'), { _id: 'robs', subscription: { endpoint: 'https://push.example/robs' } }];
  lead(LEAD).portal.pushDevices = 2; lead(PLAN).portal = { ...(lead(PLAN).portal || {}), pushDevices: 1 }; delete lead(LEAD).planner;
  await call(reset, 'POST', { body: { action: 'reset-code', id: LEAD } });
  ok(_stores.push_subscriptions.map(x => x._id).join() === 'theirs,robs' && lead(LEAD).portal.pushDevices === 0 && lead(PLAN).portal.pushDevices === 1 && !('planner' in lead(LEAD)), `Reset code forgets the phones that got her pushes, only hers, and makes no planner of its own (${_stores.push_subscriptions.map(x => x._id).join()}, ${lead(LEAD).portal.pushDevices})`, 'reset-pushes');
  lead(LEAD).planner = { token: 'planTOKEN0123456789abcdefgh', enabled: true, pushDevices: 1 };
  await call(reset, 'POST', { body: { action: 'reset-code', id: LEAD } });
  ok(lead(LEAD).planner.pushDevices === 0 && lead(LEAD).planner.enabled === true, "and her planner's count goes to none with it", 'reset-pushes');
  ok((await call(reset, 'POST', { body: { action: 'reset-code', id: 'nope' } }))._status === 404 && (await call(reset, 'POST', { body: { action: 'reset-code' } }))._status === 400, 'Reset code on no client is a 404, with no id a 400');
}

console.log('\n9. the CRM and the backup');
{
  seed();
  await setCode(PORTAL, '4831');
  const list = await call(callLeads, 'GET', {});
  const row = (list._json?.items || []).find(l => String(l._id) === LEAD);
  ok(row && row.portal.code && row.portal.code.set === true && !('hash' in row.portal.code) && !('salt' in row.portal.code) && !('version' in row.portal.code), 'the CRM reads the code as its status only: set, when, the lock', 'crm-read');
  const hash = lead(LEAD).portal.code.hash;
  await call(callLeads, 'PATCH', { body: { id: LEAD, set: { portal: { hours: 'Mon to Fri', code: { hash: 'x', salt: 'y', version: 99, locked: true } } } } });
  const after = lead(LEAD).portal.code || {};
  ok(after.hash === hash && after.version === 1 && after.locked === false && lead(LEAD).portal.hours === 'Mon to Fri', 'a portal save carries the code forward and never takes one from the request', 'crm-carry');
  const b = await call(backup, 'GET', {});
  const body = String(b._body || '');
  ok(b._status === 200 && body.includes('Kims Cafe') && !body.includes(hash) && !body.includes(lead(LEAD).portal.code.salt), 'the backup holds the status of a code, never its hash or salt', 'backup');
}

console.log('\n10. the data doors read the cookie (milestone 3)');
{
  seed();
  const set = await setCode(PORTAL, '4831');
  const ck = cookieOf(set);
  const inStep = keep(await app('GET', 'token', { query: { token: PLANNER }, cookie: ck }));
  ok(inStep._status === 200 && inStep._json?.step === 'in' && inStep._json.lock === null, "a setup link opened on a device already signed in as that client goes straight in ('in')");
  const otherStep = keep(await app('GET', 'token', { query: { token: PLANNER_ONLY }, cookie: ck }));
  ok(otherStep._json?.step === 'set', "another client's link on that device still asks for that client's code");
  const alonePlanner = keep(await call(plannerDoor, 'GET', { query: { token: PLANNER } }));
  const alonePortal = keep(await call(portalDoor, 'GET', { query: { token: PORTAL } }));
  const aloneWrite = keep(await call(plannerDoor, 'POST', { query: { token: PLANNER }, body: { action: 'alerts', alerts: { review: false } } }));
  ok([alonePlanner, alonePortal, aloneWrite].every(r => r._status === 401 && JSON.stringify(r._json) === '{"error":"sign in"}') && lead(LEAD).planner.alerts?.review !== false, 'a token alone reads and writes nothing on the planner or the portal: 401 { error: sign in }', 'token-alone');
  const withPlanner = keep(await call(plannerDoor, 'GET', { cookie: ck }));
  const withPortal = keep(await call(portalDoor, 'GET', { cookie: ck }));
  ok(withPlanner._status === 200 && withPlanner._json?.client?.firstName === 'Kim' && withPortal._status === 200 && withPortal._json?.client && withPortal._json.unlocked === true, 'the cookie alone reads the planner and the portal, unlocked');
  const otherSet = await setCode(PLANNER_ONLY, '0247');
  const ck2 = cookieOf(otherSet);
  const mixed = keep(await call(plannerDoor, 'GET', { query: { token: PLANNER }, cookie: ck2 }));
  ok(mixed._status === 200 && mixed._json?.client?.firstName === 'Pat', "the lead is the cookie's, never the token's: Pat's cookie with Kim's token reads Pat", 'cookie-wins');
  const noPortal = keep(await call(portalDoor, 'GET', { cookie: ck2 }));
  ok(noPortal._status === 404 && JSON.stringify(noPortal._json) === '{"error":"not found"}', "a signed in client with no portal is the portal's 404");
  lead(LEAD).deleted = true;
  const [gp, gq, gm] = [keep(await call(plannerDoor, 'GET', { cookie: ck })), keep(await call(portalDoor, 'GET', { cookie: ck })), keep(await app('GET', 'me', { cookie: ck }))];
  ok(gp._status === 404 && gq._status === 404 && gm._json?.signedIn === false, 'a deleted record is the same 404 on both doors, and the device reads as signed out');
  delete lead(LEAD).deleted;
  lead(LEAD).planner.enabled = false;
  ok(keep(await call(plannerDoor, 'GET', { cookie: ck }))._status === 404, 'a signed in client whose planner is switched off is the 404');
}

console.log('\n11. links, pushes and Rob\'s previews (milestone 5)');
{
  seed();
  const L = () => lead(LEAD);
  ok(portalMods.CLIENT_APP_BASE === 'https://app.visualizeclients.com' && portalMods.portalUrl(L()) === `https://app.visualizeclients.com/c/${PORTAL}`, 'the setup link Rob sends is the app host plus the portal token');
  const before = resolveVars({ lead: L() });
  ok(before.portalLink === `https://app.visualizeclients.com/c/${PORTAL}` && before.plannerLink === `https://app.visualizeclients.com/c/${PORTAL}?next=%2Fposts`, 'an email before the client has a code carries the setup link (the only token an email ever carries), and the planner link is that link with Posts to open after it', 'email-setup-link');
  const alone = resolveVars({ lead: lead(PLAN) });
  ok(alone.portalLink === '' && alone.plannerLink === `https://app.visualizeclients.com/planner/${PLANNER_ONLY}`, "a planner with no portal keeps its own setup link", 'email-setup-link');
  await setCode(PORTAL, '4831');
  const after = resolveVars({ lead: L() });
  ok(after.portalLink === 'https://app.visualizeclients.com/' && after.plannerLink === 'https://app.visualizeclients.com/posts' && !JSON.stringify(after).includes(PORTAL) && !JSON.stringify(after).includes(PLANNER), 'once the code is set, an email carries the app itself and its Posts, no token', 'email-no-token');
  await setCode(PLANNER_ONLY, '7359');
  const aloneSet = resolveVars({ lead: lead(PLAN) });
  ok(aloneSet.plannerLink === 'https://app.visualizeclients.com/planner' && !JSON.stringify(aloneSet).includes(PLANNER_ONLY), 'and a planner with no portal is the planner, no token', 'email-no-token');
  ok(portalMods.portalPath(L()) === 'https://app.visualizeclients.com/' && portalMods.plannerLink(L()) === '/posts', "the way back is the panel's home and the portal's planner card is the app's own /posts, no token");
  ok(plannerPush.SITE === 'https://app.visualizeclients.com', 'the planner pushes open the app host');
  /* An email about a business linked under this client: the link opens at the code door, and the business's own old token never rides in it. */
  {
    const OWN = 'lnkdTESTtoken0123456789abcd'; const biz = { _id: '507f1f77bcf86cd7994390b1', business: 'Linked Co', portal: { homeId: LEAD, shown: true, token: OWN } };
    _stores.call_leads.push(biz);
    const set = resolveVars({ lead: biz, home: L() }).portalLink; const code = L().portal.code; delete L().portal.code;
    const setup = resolveVars({ lead: biz, home: L() }).portalLink; L().portal.code = code;
    const token = (new URL(setup).pathname.match(/^\/c\/([A-Za-z0-9_-]+)$/) || [])[1];
    const [own, theirs] = [keep(await app('GET', 'token', { query: { token: OWN }, ip: freshIp() })), keep(await app('GET', 'token', { query: { token }, ip: freshIp() }))];
    ok(set === `https://app.visualizeclients.com/b/${biz._id}` && setup === `https://app.visualizeclients.com/c/${PORTAL}?next=%2Fb%2F${biz._id}` && theirs._status === 200 && own._status !== 200, `an email about a linked business opens its page under its home's sign in; its own token opens nothing (${own._status}, ${theirs._status})`, 'email-linked');
    _stores.call_leads = _stores.call_leads.filter(l => l !== biz);
  }
  /* Rob's previews: the exact answer of the client's door, read by the admin, stamping nothing, never a client cookie. */
  const ck = cookieOf(await app('POST', 'signin', { body: { token: PORTAL, code: '4831' }, ip: freshIp() }));
  const own = keep(await call(portalDoor, 'GET', { cookie: ck }));
  const ownP = keep(await call(plannerDoor, 'GET', { cookie: ck }));
  _stores.settings = _stores.settings.filter(d => !/^rate:pview:/.test(String(d._id))); // the hour's view limit cleared, so a preview that stamped would show
  L().planner.lastViewedAt = '';
  const stamp = JSON.stringify({ v: L().portal.views, a: L().portal.activity, last: L().portal.lastViewedAt, paid: L().portal.lastPaidSeenAt, pl: L().planner.lastViewedAt });
  const adminCookie = `vz_admin=${(await load('_lib/auth.js')).signSession()}`;
  const viaAdmin = async (query, cookie = adminCookie) => { const res = { _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, end() { return this; } }; await adminIndex({ method: 'GET', query: { r: 'client-app', ...query }, headers: { cookie, 'x-forwarded-for': '203.0.113.5' }, url: '/api/admin/client-app', socket: {} }, res); return res; };
  const prev = await viaAdmin({ view: 'portal', id: LEAD });
  ok(prev._status === 200 && JSON.stringify(prev._json) === JSON.stringify({ ...own._json, paid: prev._json.paid }), "the portal preview is exactly the client's own answer", 'preview-same');
  const pp = await viaAdmin({ view: 'planner', id: LEAD });
  ok(pp._status === 200 && JSON.stringify(pp._json) === JSON.stringify(ownP._json), "the planner preview is exactly the client's own month");
  const stamp2 = JSON.stringify({ v: L().portal.views, a: L().portal.activity, last: L().portal.lastViewedAt, paid: L().portal.lastPaidSeenAt, pl: L().planner.lastViewedAt });
  ok(stamp2 === stamp, 'a preview stamps nothing: no view, no activity, no lastViewedAt, no paid thanks moved', 'preview-no-stamp');
  ok(!prev._headers['Set-Cookie'] && !pp._headers['Set-Cookie'] && prev._headers['Cache-Control'] === 'no-store', 'a preview never sets a cookie for Rob, and is no-store', 'preview-no-cookie');
  ok(!keysDeep([prev._json, pp._json]).has('hash') && !keysDeep([prev._json, pp._json]).has('salt'), 'a preview carries no part of the code');
  const anon = await viaAdmin({ view: 'portal', id: LEAD }, '');
  const asClient = await viaAdmin({ view: 'portal', id: LEAD }, ck);
  ok(anon._status === 401 && asClient._status === 401, "a preview needs the admin's cookie: none, or a client's, is 401", 'preview-admin');
  /* Preview exact job: the rest of her app's reads, each exactly her door's answer, stamping nothing and passing no limiter. */
  const ownForms = keep(await call(portalDoor, 'POST', { cookie: ck, body: { action: 'form_get' } }));
  const ownTimes = keep(await call(portalDoor, 'GET', { cookie: ck, query: { view: 'times' } }));
  const rateBefore = JSON.stringify(_stores.settings.filter(d => /^rate:(pfget|ptimes):/.test(String(d._id))));
  const pf = await viaAdmin({ view: 'portal', part: 'forms', id: LEAD });
  ok(pf._status === 200 && JSON.stringify(pf._json) === JSON.stringify(ownForms._json), "the preview's forms read is exactly her form_get {}", 'preview-forms');
  const pt = await viaAdmin({ view: 'portal', part: 'times', id: LEAD });
  ok(pt._status === 200 && JSON.stringify(pt._json) === JSON.stringify(ownTimes._json), "the preview's open times are exactly her ?view=times", 'preview-times');
  ok((await viaAdmin({ view: 'portal', part: 'form', form: 'nope', id: LEAD }))._status === 404 && (await viaAdmin({ view: 'portal', part: 'other', id: LEAD }))._status === 400, "a form that is not hers is the door's 404; an unknown part is a 400", 'preview-form-404');
  ok(JSON.stringify(_stores.settings.filter(d => /^rate:(pfget|ptimes):/.test(String(d._id)))) === rateBefore && JSON.stringify({ v: L().portal.views, a: L().portal.activity, last: L().portal.lastViewedAt, paid: L().portal.lastPaidSeenAt, pl: L().planner.lastViewedAt }) === stamp, 'the preview parts stamp nothing and touch no limiter', 'preview-parts-no-stamp');
  ok((await viaAdmin({ view: 'portal', part: 'forms', id: LEAD }, ''))._status === 401, "the preview parts need the admin's cookie", 'preview-parts-admin');
  ok((await viaAdmin({ view: 'portal', id: PLAN }))._status === 404 && (await viaAdmin({ view: 'planner', id: TWIN_A }))._status === 404 && (await viaAdmin({ view: 'other', id: LEAD }))._status === 400, "a client with no portal, or no planner, is the door's own 404; an unknown view is a 400");
}

console.log('\n11b. Sign out in the app: what is theirs goes with them');
{
  /* The app's own files, no React in them: the waiting print order, Sign out and what the app remembers. */
  const app = (f) => import(pathToFileURL(path.join(repoRoot, 'src/clientapp', f)).href);
  const { memo, forget } = await app('memory.js');
  const { hold, orderNow, kept } = await app('portal/printOrder.js');
  const { signOut } = await app('signOut.js');
  const did = []; const said = []; const timers = new Map(); let tick = 0; let sub = null; let slow = false;
  const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, fetch: globalThis.fetch, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  /* The thirty seconds are run by hand; the one second the pings get is the clock's own. */
  globalThis.setTimeout = (f, ms, ...a) => { if (ms < 30000) return real.setTimeout(f, ms, ...a); const id = `t${++tick}`; timers.set(id, f); return id; };
  globalThis.clearTimeout = (id) => { if (!timers.delete(id)) real.clearTimeout(id); };
  const thirty = async () => { for (const [id, f] of [...timers]) { timers.delete(id); await f(); } };
  globalThis.window = { addEventListener() {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) } } });
  globalThis.fetch = (url, init) => { const b = JSON.parse(init.body); did.push(`${url} ${b.action || ''}${b.endpoint ? ` ${b.endpoint}` : ''}`.trim()); return slow && b.action ? new Promise(() => {}) : Promise.resolve({ ok: true, status: 200, json: async () => ({}) }); };
  const toast = { undo: () => said.push('undo'), success: () => said.push('went in'), error: () => said.push('did not go'), info: () => {} };
  const order = (who, answer = { ok: true, status: 200 }) => { kept.set('/api/portal', { qty: { 'cards-250': 1 } }); hold({ api: '/api/portal', body: { action: 'reorder', who }, list: '250 cards', post: async (b) => { did.push(`reorder ${b.who}`); return answer; }, toast }); };

  order('A'); let out = await signOut();
  ok(out && did.join(', ') === 'reorder A, /api/app/signout' && said.includes('went in'), `an order inside its thirty seconds goes before the sign out, while the door still knows them (${did.join(', ')})`, 'signout-order');
  await thirty();
  ok(did.length === 2 && !orderNow(), 'and it goes once: nothing is left on a timer');
  did.length = 0; order('A'); forget(); await thirty();
  ok(!did.length && !orderNow() && !kept.size, 'a 401 or another person empties the memory, and the order with it: it can never go out on the next session', 'signout-order-dropped');
  did.length = 0; order('A', { ok: false, status: 0 }); out = await signOut();
  ok(out === false && did.join() === 'reorder A' && said.at(-1) === 'did not go' && kept.size === 1, 'an order that did not go stops the sign out: they are told, and what they picked is still there');
  did.length = 0; out = await signOut();
  ok(out === true && did.join() === '/api/app/signout', 'and the next tap signs out');

  let gone = 0; did.length = 0; sub = { endpoint: 'https://push.example/this-phone', unsubscribe: async () => { gone++; } };
  await signOut('/api/planner'); await signOut();
  ok(did.join(', ') === '/api/planner push_off https://push.example/this-phone, /api/app/signout, /api/portal push_off https://push.example/this-phone, /api/app/signout' && gone === 2, `pings on this phone stop before the session does, at the door that holds them (${did.join(', ')})`, 'signout-pings');
  did.length = 0; slow = true; const from = Date.now(); await signOut(); const took = Date.now() - from;
  ok(did.at(-1) === '/api/app/signout' && took < 2500, `a door that does not answer about pings holds Sign out for a second at most (${took} ms)`, 'signout-pings-slow');
  /* With no connection the door never hears it and the session is as open as it was: they are told, and they are still signed in. */
  const words = []; const online = globalThis.fetch; globalThis.fetch = async (url) => { did.push(url); throw new TypeError('Failed to fetch'); };
  did.length = 0; sub = null; slow = false; const offline = await signOut('/api/portal', (w) => words.push(w));
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) }); const down = await signOut('/api/portal', (w) => words.push(w)); globalThis.fetch = online;
  ok(offline === false && down === false && did.join() === '/api/app/signout' && words.length === 2 && words.every(w => /still signed in/.test(w)), `a sign out the door did not hear is not one: "${words[0]}"`, 'signout-offline');
  ok(await signOut('/api/portal', (w) => words.push(w)) === true && words.length === 2, 'the next tap, back online, signs out and says nothing more', 'signout-offline');
  globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; globalThis.fetch = real.fetch; delete globalThis.window;
  if (real.navigator) Object.defineProperty(globalThis, 'navigator', real.navigator); else delete globalThis.navigator;

  /* Everywhere they can sign out goes through that one way, and nothing they typed sits where forget() cannot reach it. */
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const files = walk(path.join(repoRoot, 'src/clientapp')).map(f => [path.relative(path.join(repoRoot, 'src/clientapp'), f), fs.readFileSync(f, 'utf8')]);
  ok(files.filter(([, s]) => /appApi\.signOut\(/.test(s)).map(([f]) => f).join() === 'signOut.js', 'no screen signs out by itself: they all go through signOut.js', 'signout-one-way');
  const ways = files.flatMap(([f, s]) => (s.match(/await signOut\([^)]*\)/g) || []).map(c => [f, c]));
  ok(ways.length === 3 && ways.every(([, c]) => /^await signOut\('\/api\/(portal|planner)', [\w.]+\)$/.test(c)), `and each of them has somewhere to say it did not go (${ways.map(w => w.join(': ')).join('; ')})`, 'signout-offline');
  const maps = files.filter(([f, s]) => f !== 'memory.js' && /^(?:export )?(?:const|let) \w+ = new Map\(/m.test(s)).map(([f]) => f).sort();
  ok(maps.join() === 'open.js,portal/Tip.jsx,posts/usePosts.js', `every other Map the app keeps outside a screen is made by memo(), so a review and the prints they picked go too (${maps.join(', ')}: the answers asked for early, which forget() drops, which tips this visit showed, and the screens listening)`, 'forget-everything');
  ok(memo('review') === memo('review') && memo('prints') === kept, 'the prints they picked are one of those');
  {
    const early = await import(pathToFileURL(path.join(repoRoot, 'src/clientapp/open.js')).href); const was = globalThis.fetch; const box = new Map([['vz_app_frame', '{}']]);
    globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } };
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ mine: 1 }) });
    await early.warm('/api/portal'); const held = !!early.landed('/api/portal');
    memo('typed').set('a', 'half a message'); memo('portal').set('b', {}); forget();
    ok(!memo('typed').size && !memo('portal').size, 'Sign out keeps none of it, not even what they typed', 'forget-keep');
    ok(held && !early.landed('/api/portal') && !box.size, 'nor an answer asked for early, nor the names this phone keeps for the next open', 'forget-early');
    /* A read of their forms still on its way when they sign out comes home to nobody: the next person never opens on it. */
    const { askForms, keptForms } = await app('forms/formsList.js'); let land; const door = '/api/portal';
    const late = askForms(door, () => new Promise(r => { land = r; }), {}); forget(); land({ ok: true, status: 200, data: { forms: [{ id: 'theirs' }] } }); await late;
    ok(keptForms(door) === null, 'nor a read that was on its way: it is dropped when it lands', 'forget-late');
    await askForms(door, async () => ({ ok: true, status: 200, data: { forms: [{ id: 'mine' }] } }), {}); ok(keptForms(door)?.forms[0].id === 'mine', 'and the next one is kept as ever', 'forget-late');
    /* What this phone keeps about tips names a business by its id, so it goes with the names. What is about the phone itself stays. */
    const { tipKey, didKey, TIP_DAY } = await app('portal/tipRule.js');
    const all = { [tipKey('b1', '/api/portal?biz=507f1f77bcf86cd799439071')]: '1', [tipKey('b2', '/api/portal')]: 'seen', [TIP_DAY]: '2026-12-28', [didKey('steps')]: '1', 'vz-ping-asked': '1', vz_app_id: '5552013344', vz_app_frame: '{}' };
    for (const [k, v] of Object.entries(all)) box.set(k, v);
    globalThis.localStorage = Object.defineProperties({ ...all }, { getItem: { value: (k) => box.get(k) ?? null }, removeItem: { value: (k) => { box.delete(k); } } });
    forget(); ok([...box.keys()].sort().join() === 'vz-ping-asked,vz_app_id', `and no business of theirs is named on it any more (left: ${[...box.keys()].join(', ')})`, 'forget-tips');
    globalThis.fetch = was; delete globalThis.localStorage;
  }
}

console.log('\n11c. the code was right and the next read did not come');
{
  /* The app's own root, run in node (scripts/hook-run.mjs): what stands at / once Sign in or Set your code has answered yes. */
  const { hooks } = await import('./hook-run.mjs');
  const M = await hooks({ root: repoRoot, from: { 'src/clientapp/ClientApp.jsx': ['default as App'] }, stubs: { '^react-router-dom$': ['Routes', 'Route', 'Navigate', 'useLocation', 'useNavigate', 'useParams'], '/Door$': ['DoorSkeleton', 'Expired', 'Failed', 'SetCode', 'SignIn'], '/useHead$': ['useHead'], '^\\.\\./ui$': ['ErrorBoundary'],
    '/(PortalApp|Planner|SharePage|Settings)$': ['default'], '/textSize$': ['useTextSize'], '/appStyles$': ['appUiStyles'], '/app.styles$': ['appStyles'] } });
  const was = globalThis.fetch; let mine = { ok: true, status: 200, json: async () => ({ signedIn: false, textRob: '' }) }; const went = [];
  globalThis.fetch = async (u) => (u === '/api/app/me' ? mine : { ok: false, status: 0, json: async () => ({}) });
  globalThis.__stub = { useLocation: () => ({ pathname: '/app', search: '' }), useNavigate: () => (to) => went.push(to) };
  const all = (n, out = []) => { if (Array.isArray(n)) n.forEach(x => all(x, out)); else if (n && typeof n === 'object' && 'props' in n) { out.push(n); Object.values(n.props || {}).forEach(v => { if (v && typeof v === 'object') all(v, out); }); } return out; };
  const wait = () => new Promise(r => { setTimeout(r, 5); });
  const h = M.run(() => M.App({})); await wait();
  /* What the first page's route holds, by the props only it is given: Sign in takes onDone, the page that did not load takes a bare onRetry. */
  const at = () => { const el = all(h.out).filter(n => n.props.path && n.props.element)[0].props.element; const on = all(el); const door = on.find(n => n.props.onDone); const app = on.find(n => n.props.api === '/api/portal'); const bad = !app && on.find(n => n.props.onRetry); return { what: door ? 'sign in' : app ? 'the app' : bad ? 'did not load' : 'waiting', p: (door || app || bad)?.props }; };
  const seenAt = [at().what]; const { p } = at();
  mine = { ok: false, status: 500, json: async () => ({}) }; await p.onDone({ ok: true, firstName: 'Kim', portal: true, planner: false, home: 'portal' }); await wait(); seenAt.push(at().what);
  const again = at().p; mine = { ok: true, status: 200, json: async () => ({ signedIn: true, firstName: 'Kim', portal: true, planner: false, home: 'portal' }) }; await again.onRetry?.(); await wait(); seenAt.push(at().what);
  ok(seenAt.join(', ') === 'sign in, did not load, the app' && went.length === 1, `they are told it did not load, with Try again, never asked for the code again (${seenAt.join(', ')})`, 'signin-then-fail');
  h.unmount(); globalThis.fetch = was; delete globalThis.__stub;
}

console.log('\n12. nothing leaves with the code');
{
  const secret = ['hash', 'salt', 'version', 'fails', 'lockedUntil', 'locked'];
  ok(JSON.stringify(session.CODE_SECRET_KEYS) === JSON.stringify(secret), `the never-send list is ${secret.join(', ')}`);
  const found = [...keysDeep(seen)].filter(k => secret.includes(k));
  ok(seen.length > 40 && found.length === 0, `no response from the code door carries a key of portal.code (${seen.length} responses, ${found.join(', ') || 'none'})`, 'never-send');
  const text = JSON.stringify(seen);
  ok(!/"4831"|"7359"|"0247"/.test(text), 'no response carries a code');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed.${failed.length ? ` Failed: ${[...new Set(failed)].join(', ')}` : ''}`);
process.exit(fails ? 1 : 0);
