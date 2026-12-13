#!/usr/bin/env node
/* Google Calendar (the Google Calendar job) against the real handlers, with Google stubbed. Nothing real is reached.
 *   1. the connection   the consent URL (scope calendar.events only, the gcal state prefix, offline, consent, the shared
 *                       callback), the state check, the callback storing an encrypted token on its own settings document, the
 *                       Gmail callback untouched, the status never carrying the token, Disconnect deleting the token only,
 *                       Check reading and writing nothing, expiry and a revoked token as Needs reconnect, the API not switched
 *                       on, a refused scope by Google's code, one retry on a 5xx and none on a 4xx, the backup without it
 *   (later sections: open times minus Google, bookMeeting, the Calendar screen's reads)
 *   node scripts/gcal-test.mjs        (GCAL_ROOT=<copy> reads the code from a copy, for scripts/gcal-guard-proof.mjs) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { registerHooks } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = process.env.GCAL_ROOT ? path.resolve(process.env.GCAL_ROOT) : repoRoot;
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const section = (t) => console.log(`\n${t}`);
const dump = (v) => JSON.stringify(v);
const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, send(p) { this._body = String(p); try { this._json = JSON.parse(this._body); } catch { this._json = null; } this.headersSent = true; return this; }, end() { return this; } });

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'gcal-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(ROOT, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__vzPushes ||= []).push({ ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush() { return { attempted: 0, delivered: 0, removed: 0, errors: [] }; }\nexport async function sendEmail() { return { ok: true }; }\n");
process.env.SESSION_SECRET = 'test-not-real'; process.env.CRON_SECRET = 'cron-test-secret'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
for (const k of ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN', 'CALENDLY_TOKEN', 'CALENDLY_PAT']) delete process.env[k];
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _reset, getDb } = await load('_lib/mongo.js');
const G = await load('_lib/gcal.js');
const adminIndex = (await load('admin/index.js')).default;
const { signSession } = await load('_lib/auth.js');
const cookie = `vz_admin=${signSession()}`;
const call = async (r, a, method = 'GET', body, query = {}) => { const req = { method, query: { r, ...(a ? { a } : {}), ...query }, body, headers: { cookie, 'x-forwarded-for': '203.0.113.9' }, url: `/api/admin/index?r=${r}${a ? `&a=${a}` : ''}`, socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
const email = (a, method, body, query) => call('email', a, method, body, query);
const db = await getDb(); // the later sections read and write through it

/* Google, stubbed. Every call recorded; switches on globalThis steer the answers. */
const RAW_REFRESH = '1//gcal-refresh-not-real';
const calls = [];
const G_ = globalThis; G_.__g = {};
globalThis.fetch = async (url, init = {}) => {
  const u = String(url); let body = null; try { body = init.body && String(init.body).startsWith('{') ? JSON.parse(init.body) : String(init.body || ''); } catch { body = null; }
  calls.push({ url: u, method: init.method || 'GET', body, auth: init.headers?.Authorization || '' });
  const json = (o, status = 200) => ({ ok: status < 300, status, json: async () => o });
  const g = G_.__g;
  if (g.network && g.network-- > 0) throw new Error('network');
  if (u.includes('oauth2.googleapis.com/token')) {
    if (g.tokenRefuse) return json({ error: g.tokenRefuse, error_description: 'Token has been expired or revoked.' }, 400);
    if (/grant_type=authorization_code/.test(String(body))) return /code=good-code/.test(String(body)) ? json({ access_token: 'ya29.gcal-access-not-real', refresh_token: RAW_REFRESH, expires_in: 3600 }) : json({ error: 'invalid_grant' }, 400);
    return json({ access_token: 'ya29.gcal-access-not-real', expires_in: 3600 });
  }
  if (u.startsWith('https://www.googleapis.com/calendar/v3/calendars/primary')) {
    if (g.serverErrors && g.serverErrors-- > 0) return json({ error: { code: 503, message: 'backend' } }, 503);
    if (g.apiOff) return json({ error: { code: 403, message: 'Google Calendar API has not been used in project 123 before or it is disabled.', errors: [{ reason: 'accessNotConfigured' }] } }, 403);
    if (g.scope) return json({ error: { code: 403, message: 'Request had insufficient authentication scopes.', errors: [{ reason: 'insufficientPermissions' }], details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } }, 403);
    if (g.badRequest) return json({ error: { code: 400, message: 'Bad request', errors: [{ reason: 'badRequest' }] } }, 400);
    const path = new URL(u).pathname.replace('/calendar/v3/calendars/primary', '');
    if (path === '' || path === '/') return json({ id: 'rob@visualize.example', summary: 'Rob' });
    if (path === '/events' && (init.method || 'GET') === 'GET') return json({ items: g.items || [] });
    if (path === '/events' && init.method === 'POST') return json(g.insertAnswer || { id: 'evt123abc', htmlLink: 'https://www.google.com/calendar/event?eid=evt123abc', conferenceData: { entryPoints: [{ entryPointType: 'video', uri: 'https://meet.google.com/abc-defg-hij' }] } });
    if (path.startsWith('/events/') && init.method === 'PATCH') return json({ id: path.slice(8), htmlLink: 'https://www.google.com/calendar/event?eid=x' });
    if (path.startsWith('/events/') && init.method === 'DELETE') return { ok: true, status: 204, json: async () => null };
  }
  return json({}, 404);
};
const gCalls = () => calls.filter(c => c.url.includes('calendar/v3'));
const writes = () => gCalls().filter(c => c.method !== 'GET');
const settingsDoc = (id) => (_stores.settings || []).find(x => x._id === id);
const seed = () => { _reset(); calls.length = 0; G_.__g = {}; globalThis.__vzPushes = []; _stores.settings = [{ _id: 'emails', sender: { name: 'Rob', address: 'contact@visualizeclients.com' }, gmail: { token: 'v1.gmail.stays.here', email: 'gmail@visualize.example', connectedAt: '2026-11-01T00:00:00Z' } }]; _stores.call_leads = []; _stores.projects = []; };
const connectNow = async () => { const r = await email('gmail-callback', 'GET', undefined, { code: 'good-code', state: G.gcalState() }); return r; };

section('1. the connection');
seed();
{
  let r = await email('gcal', 'GET');
  ok(r._status === 200 && r._json.state === 'not-configured' && r._json.connected === false && /GMAIL_CLIENT_ID/.test(r._json.line), `without the app's two variables: Not set up, the variables named (${dump(r._json)})`);
  r = await email('gcal', 'POST', { action: 'connect' });
  ok(r._status === 409, 'Connect before the variables is refused with the step');
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  r = await email('gcal', 'GET');
  ok(r._json.state === 'not-connected' && /Not connected/.test(r._json.line), 'with the variables and no token: Not connected');
  r = await email('gcal', 'POST', { action: 'connect' });
  const cu = new URL(r._json.url);
  ok(r._status === 200 && cu.hostname === 'accounts.google.com', 'Connect answers Google\'s consent URL');
  ok(cu.searchParams.get('scope') === 'https://www.googleapis.com/auth/calendar.events', `the scope is calendar.events and nothing else (${cu.searchParams.get('scope')})`);
  ok(cu.searchParams.get('access_type') === 'offline' && cu.searchParams.get('prompt') === 'consent', 'offline access and consent forced, so a refresh token comes back');
  ok(cu.searchParams.get('redirect_uri') === 'https://admin.visualizeclients.com/api/settings/gmail/callback', 'the same callback and redirect URI as Gmail');
  ok(/^gcal\./.test(cu.searchParams.get('state') || '') && G.gcalStateOk(cu.searchParams.get('state')), 'the state carries the gcal prefix and checks out');
  ok(!G.gcalStateOk(`gcal.${'x'.repeat(43)}`) && !G.gcalStateOk(''), 'a forged state does not');
  r = await email('gmail-callback', 'GET', undefined, { code: 'good-code', state: `gcal.${'x'.repeat(43)}` });
  ok(r._status === 302 && /gcal=failed/.test(r._headers.Location) && !settingsDoc('gcal'), `a forged gcal state lands on failed and stores nothing (${r._headers.Location})`);
  r = await connectNow();
  const doc = settingsDoc('gcal');
  ok(r._status === 302 && /\/settings\/emails\?gcal=connected$/.test(r._headers.Location), `the callback lands back on Settings, connected (${r._headers.Location})`);
  ok(doc && /^v1\./.test(doc.token) && !doc.token.includes(RAW_REFRESH) && G.decryptGcal(doc.token) === RAW_REFRESH, 'the refresh token is stored encrypted on its own settings document');
  ok(doc.email === 'rob@visualize.example', 'the address is the primary calendar\'s id');
  ok(settingsDoc('emails').gmail.token === 'v1.gmail.stays.here', 'the Gmail connection is untouched');
  r = await email('gcal', 'GET');
  const out = dump(r._json);
  ok(r._json.state === 'connected' && /Connected as rob@visualize\.example/.test(r._json.line), 'the status: Connected as the address');
  ok(!out.includes(RAW_REFRESH) && !out.includes(doc.token) && !out.includes('ya29') && !/"token"/.test(out), 'the status never carries the token, raw or stored');
  calls.length = 0;
  r = await email('gcal', 'POST', { action: 'check' }); G_.__g.items = [];
  ok(r._status === 200 && r._json.ok === true && typeof r._json.count === 'number' && writes().length === 0, `Check connection reads and writes nothing (${dump({ count: r._json.count, writes: writes().length })})`);
  G_.__g.items = [{ id: 'a', status: 'confirmed', start: { dateTime: '2026-12-15T14:00:00Z' }, end: { dateTime: '2026-12-15T15:00:00Z' } }, { id: 'b', status: 'cancelled' }];
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.count === 1, 'Check counts the events in the next 7 days, cancelled ones aside');
  const list = gCalls().find(c => c.method === 'GET' && c.url.includes('/events'));
  const lq = new URL(list.url).searchParams;
  ok(lq.get('singleEvents') === 'true' && !!lq.get('timeMin') && !!lq.get('timeMax'), 'events.list asks for single events over the window');
  ok(!dump(calls.map(c => c.url)).includes(RAW_REFRESH) && calls.filter(c => c.url.includes('oauth2')).every(c => !c.url.includes('refresh_token')), 'the refresh token travels only in a token request body, never a URL');
  r = await call('backup', '', 'GET');
  const backup = dump(r._json);
  ok(r._status === 200 && !backup.includes(doc.token) && !(r._json?.collections?.settings || []).some(x => x._id === 'gcal'), 'the backup leaves the calendar connection out');
  /* Calendar job, part A, fix 2: no stored secret rides in the backup. The Gmail token, a caller's passcode, and any token field
     planted anywhere in a record are scanned for by name and by value. */
  _stores.team = [{ _id: 'billy', name: 'Billy', passHash: 'hash-not-real', passSalt: 'salt-not-real', version: 1 }];
  _stores.call_leads.push({ _id: 'LSECRET', business: 'Secret Shop', integrations: { refreshToken: 'rt-planted-not-real', accessToken: 'at-planted-not-real', note: 'kept' } });
  r = await call('backup', '', 'GET');
  const b2 = dump(r._json);
  ok(r._status === 200 && !b2.includes('v1.gmail.stays.here') && settingsDoc('emails').gmail.token === 'v1.gmail.stays.here', 'the backup leaves the Gmail refresh token out (the stored one is untouched)');
  ok((r._json?.collections?.settings || []).find(x => x._id === 'emails')?.gmail?.email === 'gmail@visualize.example', 'the Gmail address and date still ride along, only the token goes');
  ok(!/"(refreshToken|refresh_token|accessToken|access_token|passHash|passSalt|token)"/.test(JSON.stringify(r._json.collections.settings)) && !/"(refreshToken|refresh_token|accessToken|access_token|passHash|passSalt)"/.test(b2), 'no refreshToken, accessToken, passHash or passSalt key anywhere in the backup');
  ok(!b2.includes('rt-planted-not-real') && !b2.includes('at-planted-not-real') && !b2.includes('hash-not-real') && !b2.includes('salt-not-real') && b2.includes('Secret Shop') && b2.includes('"note":"kept"'), 'a token planted in a record is dropped, the rest of the record kept');
  _stores.call_leads = _stores.call_leads.filter(x => x._id !== 'LSECRET'); delete _stores.team;
  r = await email('gcal', 'POST', { action: 'disconnect' });
  ok(r._status === 200 && !settingsDoc('gcal') && settingsDoc('emails').gmail.token === 'v1.gmail.stays.here' && r._json.state === 'not-connected', 'Disconnect deletes the token only (Gmail stays)');
  ok(writes().filter(c => c.method === 'DELETE').length === 0, 'Disconnect touches no event');
}

section('1b. refusals read as a state, never a crash');
seed();
{
  await connectNow();
  G_.__g.tokenRefuse = 'invalid_grant';
  let r = await email('gcal', 'POST', { action: 'check' });
  ok(r._status === 200 && r._json.ok === false && r._json.problem === 'reconnect' && r._json.state === 'reconnect' && /Needs reconnect/.test(r._json.line), `an expired or revoked token reads as Needs reconnect (${dump({ problem: r._json.problem, state: r._json.state })})`);
  ok(!dump(r._json).includes(RAW_REFRESH) && !dump(r._json).includes('ya29'), 'the refusal carries no token');
  r = await email('gcal', 'GET');
  ok(r._json.state === 'reconnect', 'the state stays until a good call');
  G_.__g.tokenRefuse = '';
  G_.__g.apiOff = true;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.problem === 'api-off' && /Calendar API is not switched on/.test(r._json.line) && /APIs and Services, Library, Google Calendar API, Enable/.test(r._json.line), `the API not switched on is named with its one step (${r._json.line})`);
  G_.__g.apiOff = false; G_.__g.scope = true;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.problem === 'scope' && /insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(r._json.line) && /seven days/.test(r._json.testingNote), `a refused scope shows Google's code and the Testing mode note (${r._json.line})`);
  G_.__g.scope = false;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.ok === true && r._json.state === 'connected', 'a good call clears the kept refusal');
  calls.length = 0; G_.__g.serverErrors = 1;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.ok === true && gCalls().length === 2, `one retry on a 5xx (${gCalls().length} calendar calls)`);
  calls.length = 0; G_.__g.badRequest = true;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.ok === false && gCalls().length === 1, `no retry on a 4xx (${gCalls().length})`);
  G_.__g.badRequest = false; calls.length = 0; G_.__g.network = 1;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._json.ok === true, 'one retry on a network error');
  G_.__g.network = 5;
  r = await email('gcal', 'POST', { action: 'check' });
  ok(r._status === 200 && r._json.ok === false, 'Google down answers a plain not ok, never a 500');
  G_.__g.network = 0;
  r = await email('gmail-callback', 'GET', undefined, { code: 'bad-code', state: G.gcalState() });
  ok(r._status === 302 && /gcal=failed&reason=invalid_grant/.test(r._headers.Location), `a refused code lands on failed with Google's reason (${r._headers.Location})`);
}

/* Billy, signed in the way Rob sets him up, for the booking write. */
const cookieOf = (res) => String(res._headers['Set-Cookie'] || '').split(';')[0];
let billyCookie = '';
const billy = async (method, a, body) => { const req = { method, query: { r: 'caller', a }, body, headers: { cookie: billyCookie, 'x-forwarded-for': '198.51.100.7' }, url: '/api/admin/index?r=caller', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
async function billyIn() {
  _stores.team = []; _stores.team_activity = []; _stores.lists = []; _stores.email_log = []; _stores.concept_sets = [];
  await call('team', '', 'PATCH', { set: { email: 'billy@example.com', name: 'Billy' } });
  const reset = await call('team', '', 'POST', { action: 'reset-passcode' });
  const req = { method: 'POST', query: { r: 'caller-door', a: 'login' }, body: { email: 'billy@example.com', passcode: reset._json?.passcode || '' }, headers: { 'x-forwarded-for': '198.51.100.8' }, url: '/api/admin/index?r=caller-door', socket: {} };
  const res = fakeRes(); await adminIndex(req, res); billyCookie = cookieOf(res);
}
const O = await load('_lib/openTimes.js');
const LEAD_A = '64b000000000000000000a01'; const LEAD_B = '64b000000000000000000a02';
const leadSeed = (id, extra = {}) => ({ _id: id, business: id === LEAD_A ? 'Pat Bakery' : 'Lou Plumbing', askFor: id === LEAD_A ? 'Pat Gray' : 'Lou', email: id === LEAD_A ? 'pat@bakery.example' : '', phone: '(302) 555-0101', stage: 'new', callStatus: 'not-called', callLog: [], checklists: [], notes: 'Rob only: owes the old designer money', score: 82, source: 'scraper', ...extra });
const ev = (startIso, endIso, extra = {}) => ({ id: `e${Math.random().toString(36).slice(2, 8)}`, status: 'confirmed', start: { dateTime: startIso }, end: { dateTime: endIso }, summary: 'Dentist, private', ...extra });
const DAY = 864e5;

section('1c. the admin origin (a schemeless ADMIN_URL)');
{
  const { adminOrigin } = await load('_lib/config.js');
  const was = process.env.ADMIN_URL;
  const at = (v, req) => { if (v === undefined) delete process.env.ADMIN_URL; else process.env.ADMIN_URL = v; return adminOrigin(req); };
  ok(at('admin.visualizeclients.com') === 'https://admin.visualizeclients.com', 'admin.visualizeclients.com gets its https://');
  ok(at('https://admin.visualizeclients.com/') === 'https://admin.visualizeclients.com', 'a trailing slash is dropped');
  ok(at('') === 'https://admin.visualizeclients.com' && at(undefined) === 'https://admin.visualizeclients.com', 'empty falls back to the admin host');
  ok(at('', { headers: { host: 'admin.preview.example' } }) === 'https://admin.preview.example', 'empty with a request falls back to the request host, https');
  process.env.ADMIN_URL = 'admin.visualizeclients.com';
  let r = await email('gcal', 'POST', { action: 'connect' });
  const ru = r._json?.url ? new URL(r._json.url).searchParams.get('redirect_uri') : '';
  ok(ru === 'https://admin.visualizeclients.com/api/settings/gmail/callback', `with ADMIN_URL set without its scheme, the Calendar redirect_uri is still https (${ru})`);
  r = await email('gmail', 'POST', { action: 'connect' });
  const gu = r._json?.url ? new URL(r._json.url).searchParams.get('redirect_uri') : '';
  ok(gu === 'https://admin.visualizeclients.com/api/settings/gmail/callback', `and so is Gmail's (${gu})`);
  r = await email('gmail-callback', 'GET', undefined, { code: 'bad-code', state: G.gcalState() });
  ok(/^https:\/\/admin\.visualizeclients\.com\/settings\/emails\?gcal=/.test(r._headers.Location || ''), `the callback's Location is an absolute https URL (${r._headers.Location})`);
  const readers = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.js$/.test(e.name) && fs.readFileSync(p, 'utf8').includes('process.env.ADMIN_URL')) readers.push(path.relative(apiDst, p)); } };
  walk(apiDst);
  ok(readers.join() === '_lib/config.js', `adminOrigin is the one reader of ADMIN_URL (${readers.join(', ')})`);
  if (was === undefined) delete process.env.ADMIN_URL; else process.env.ADMIN_URL = was;
}

section('2. open times minus Google');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  const now = Date.now();
  const team = { openTimes: { source: 'hours' } };
  const base = await O.openTimes(db, team, now);
  ok(base.slots.length > 10 && base.google === 'not-checked' && gCalls().length === 0, `not connected: the open times as before, google not-checked, no call (${base.slots.length} slots)`);
  await connectNow(); calls.length = 0;
  const pick = (i) => new Date(base.slots[i]).getTime();
  const s0 = pick(0); const s3 = pick(3); const s6 = pick(6); const s8 = pick(8);
  const lastDay = base.slots.map(x => new Date(x).getTime()).filter(t => t > now + 9 * DAY);
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(lastDay[0]));
  G_.__g.items = [
    ev(new Date(s0).toISOString(), new Date(s0 + 45 * 60e3).toISOString()),                                   // busy: s0 and the slot after it go
    ev(new Date(s3).toISOString(), new Date(s3 + 30 * 60e3).toISOString(), { transparency: 'transparent' }),  // Free: s3 stays
    ev(new Date(s6).toISOString(), new Date(s6 + 30 * 60e3).toISOString(), { attendees: [{ self: true, responseStatus: 'declined' }] }), // declined: s6 stays
    ev(new Date(s8).toISOString(), new Date(s8 + 30 * 60e3).toISOString(), { status: 'cancelled' }),         // cancelled: s8 stays
    { id: 'allday', status: 'confirmed', start: { date: dayKey }, end: { date: new Date(new Date(`${dayKey}T12:00:00Z`).getTime() + DAY).toISOString().slice(0, 10) }, summary: 'Vacation' }, // all day, Busy
  ];
  const r = await O.openTimes(db, team, now);
  const has = (t) => r.slots.includes(new Date(t).toISOString());
  ok(r.google === 'checked', 'connected: google checked');
  ok(!has(s0) && !has(s0 + 30 * 60e3), 'a busy event removes every slot it overlaps (a 45 minute event takes two)');
  ok(has(s0 + 60 * 60e3) || !base.slots.includes(new Date(s0 + 60 * 60e3).toISOString()), 'a slot starting when the event ends stays');
  ok(has(s3), 'an event marked Free does not block');
  ok(has(s6), 'an event Rob declined does not block');
  ok(has(s8), 'a cancelled event does not block');
  ok(lastDay.filter(t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)) === dayKey).every(t => !has(t)), `an all day Busy event blocks its whole day (${dayKey})`);
  const lists = gCalls().filter(c => c.method === 'GET' && c.url.includes('/events')).length;
  const r2 = await O.openTimes(db, team, now + 60e3);
  ok(gCalls().filter(c => c.method === 'GET' && c.url.includes('/events')).length === lists && JSON.stringify(r2.slots) === JSON.stringify(r.slots.filter(x => new Date(x).getTime() >= now + 60e3 + 3600e3)), 'a second read inside five minutes uses the cache');
  const cache = (_stores.settings || []).find(x => /^rate:gcalbusy:/.test(String(x._id)));
  ok(cache && Array.isArray(cache.busy) && cache.busy.every(x => x.length === 2 && x.every(Number.isFinite)) && !dump(cache).includes('Dentist') && !dump(cache).includes('Vacation') && !/summary|title/i.test(Object.keys(cache).join()), 'the cache holds busy intervals as numbers, never a title');
  await O.openTimes(db, team, now + 6 * 60e3);
  ok(gCalls().filter(c => c.method === 'GET' && c.url.includes('/events')).length === lists + 1, 'after five minutes Google is read again');
  G_.__g.items = [{ id: 'free-all-day', status: 'confirmed', transparency: 'transparent', start: { date: dayKey }, end: { date: new Date(new Date(`${dayKey}T12:00:00Z`).getTime() + DAY).toISOString().slice(0, 10) } }];
  _stores.settings = _stores.settings.filter(x => !/^rate:gcalbusy:/.test(String(x._id)));
  const r3 = await O.openTimes(db, team, now);
  ok(lastDay.some(t => r3.slots.includes(new Date(t).toISOString())), 'an all day event marked Free blocks nothing');
  _stores.settings = _stores.settings.filter(x => !/^rate:gcalbusy:/.test(String(x._id)));
  G_.__g.network = 9;
  const down = await O.openTimes(db, team, now);
  G_.__g.network = 0;
  ok(down.google === 'not-checked' && JSON.stringify(down.slots) === JSON.stringify(base.slots), 'Google down: the open times exactly as without it, not-checked');
  G_.__g.apiOff = true;
  const off = await O.openTimes(db, team, now);
  G_.__g.apiOff = false;
  ok(off.google === 'not-checked' && JSON.stringify(off.slots) === JSON.stringify(base.slots), 'the API not switched on: the same, never an error');
}

section('2b. the clock changes: an all day event is the day in New York');
{
  const len = (d1, d2) => { const i = G.intervalOf({ start: { date: d1 }, end: { date: d2 } }); return i ? (i.e - i.s) / 3600e3 : NaN; };
  ok(len('2026-11-01', '2026-11-02') === 25, `November 1, 2026 (clocks go back) is 25 hours (${len('2026-11-01', '2026-11-02')})`);
  ok(len('2027-03-14', '2027-03-15') === 23, `March 14, 2027 (clocks go forward) is 23 hours (${len('2027-03-14', '2027-03-15')})`);
  ok(len('2026-12-14', '2026-12-15') === 24, 'an ordinary day is 24');
  const i = G.intervalOf({ start: { date: '2026-11-01' }, end: { date: '2026-11-02' } });
  ok(new Date(i.s).toISOString() === '2026-11-01T04:00:00.000Z' && new Date(i.e).toISOString() === '2026-11-02T05:00:00.000Z', 'midnight to midnight in New York on either side of the change');
  const nov = G.intervalOf({ start: { dateTime: '2026-11-01T01:30:00-05:00' }, end: { dateTime: '2026-11-01T02:30:00-05:00' } });
  ok(nov && nov.e - nov.s === 3600e3, 'a timed event across the change keeps its real length');
  ok(G.isBusy({ status: 'confirmed', start: { date: '2026-11-01' }, end: { date: '2026-11-02' } }) && !G.isBusy({ status: 'confirmed', transparency: 'transparent', start: { date: '2026-11-01' }, end: { date: '2026-11-02' } }), 'an all day event blocks when Busy, not when Free');
}

section('2c. the booking write checks Google again');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A), leadSeed(LEAD_B)];
  await billyIn();
  await connectNow();
  let open = await billy('GET', 'open-times');
  ok(open._status === 200 && Array.isArray(open._json.slots) && !('google' in open._json), 'Billy\'s open times say nothing about Google');
  const slot = open._json.slots[2];
  const ms = new Date(slot).getTime();
  G_.__g.items = [ev(new Date(ms - 10 * 60e3).toISOString(), new Date(ms + 20 * 60e3).toISOString())]; // Rob added it after the list was read
  let r = await billy('POST', 'book', { leadId: LEAD_A, at: slot, notes: 'Wants the truck wrapped' });
  ok(r._status === 409 && r._json.error === 'That time was just taken. Pick another.', `busy on Google at the write is the same 409 as a CRM overlap (${r._status} ${dump(r._json)})`);
  ok(!_stores.call_leads.find(l => l._id === LEAD_A).meeting, 'and nothing was written');
  G_.__g.items = []; G_.__g.network = 9;
  _stores.settings = _stores.settings.filter(x => !/^rate:gcalbusy:/.test(String(x._id)));
  open = await billy('GET', 'open-times');
  G_.__g.network = 9;
  r = await billy('POST', 'book', { leadId: LEAD_A, at: open._json.slots[2] });
  G_.__g.network = 0;
  ok(r._status === 200 && _stores.call_leads.find(l => l._id === LEAD_A).stage === 'booked', `Google unable to answer never blocks a booking (${r._status})`);
}

const lead = (id) => _stores.call_leads.find(l => String(l._id) === String(id));
const patchLead = (id, set, extra = {}) => call('call-leads', '', 'PATCH', { id, set, ...extra });
const evWrites = () => gCalls().filter(c => c.method !== 'GET');
const PRIVATE = ['owes the old designer money', '82', 'scraper', 'Rob only'];

section('3. bookMeeting: the event, the move, the cancel');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A, { stage: 'booked', callStatus: 'booked' }), leadSeed(LEAD_B, { stage: 'booked' })];
  let r = await patchLead(LEAD_A, { meeting: { date: '2026-12-15', time: '10:00', type: 'call', location: '' } });
  ok(r._status === 200 && lead(LEAD_A).meeting.date === '2026-12-15' && !lead(LEAD_A).meeting.gcal && gCalls().length === 0, 'not connected: the meeting is written and Google is never called');
  await connectNow(); calls.length = 0;
  r = await patchLead(LEAD_A, { meeting: { date: '2026-12-16', time: '10:00', type: 'call', location: '', gcal: { eventId: 'forged', htmlLink: 'https://evil.example' } } });
  const ins = evWrites().find(c => c.method === 'POST');
  const iq = ins ? new URL(ins.url).searchParams : new URLSearchParams();
  ok(r._status === 200 && !!ins, `a new meeting creates one event (${evWrites().map(c => c.method).join(', ')})`);
  ok(iq.get('sendUpdates') === 'none' && iq.get('conferenceDataVersion') === '1', 'created with sendUpdates none and conferenceDataVersion 1');
  ok(ins && !('attendees' in ins.body), 'no attendee on create');
  ok(ins?.body?.conferenceData?.createRequest?.conferenceSolutionKey?.type === 'hangoutsMeet', 'a Google Meet link is asked for');
  ok(ins?.body?.start?.dateTime === '2026-12-16T15:00:00.000Z' && ins?.body?.end?.dateTime === '2026-12-16T15:30:00.000Z' && ins?.body?.start?.timeZone === 'America/New_York', `10:00 New York is 15:00 UTC in December, thirty minutes (${ins?.body?.start?.dateTime})`);
  ok(ins?.body?.summary === 'Pat Bakery intro call', `the title is the business and intro call (${ins?.body?.summary})`);
  const descPatch = evWrites().find(c => c.method === 'PATCH' && c.body?.description);
  const desc = `${ins?.body?.description || ''}\n${descPatch?.body?.description || ''}`;
  ok(/Pat Bakery/.test(desc) && /Hi Pat, I'm looking forward/.test(desc) && /https:\/\/meet\.google\.com\/abc-defg-hij/.test(descPatch?.body?.description || '') && new URL(descPatch.url).searchParams.get('sendUpdates') === 'none', 'the description is the business, a line from Rob and the Meet link');
  ok(PRIVATE.every(p => !desc.includes(p)) && !/\bwe\b/i.test(desc) && !/—/.test(desc), 'nothing private (no note, score or source), no "we", no em dash');
  const g = lead(LEAD_A).meeting.gcal;
  ok(g && g.eventId === 'evt123abc' && /^https:\/\/www\.google\.com\/calendar\//.test(g.htmlLink) && g.meetUrl === 'https://meet.google.com/abc-defg-hij' && g.eventId !== 'forged', `meeting.gcal is the event Google made, never the request's (${dump(g)})`);
  ok(r._json.meeting?.gcal?.eventId === 'evt123abc' && r._json.gcal === 'created', 'the answer carries the meeting as written');
  calls.length = 0;
  r = await patchLead(LEAD_A, { meeting: { ...lead(LEAD_A).meeting, location: 'Their shop' } });
  ok(r._status === 200 && evWrites().length === 0 && lead(LEAD_A).meeting.gcal.eventId === 'evt123abc', 'a change that is not the time calls Google not at all and keeps the event');
  r = await patchLead(LEAD_A, { meeting: { ...lead(LEAD_A).meeting, date: '2026-12-17', time: '14:30' } });
  const mv = evWrites().find(c => c.method === 'PATCH');
  ok(mv && mv.url.includes('/events/evt123abc') && new URL(mv.url).searchParams.get('sendUpdates') === 'none' && mv.body?.start?.dateTime === '2026-12-17T19:30:00.000Z' && !('attendees' in mv.body), `a moved meeting moves its event, sending nothing (${mv?.body?.start?.dateTime})`);
  calls.length = 0;
  r = await patchLead(LEAD_A, { meeting: null });
  const del = evWrites().find(c => c.method === 'DELETE');
  ok(r._status === 200 && del && del.url.includes('/events/evt123abc') && new URL(del.url).searchParams.get('sendUpdates') === 'none', 'a cancelled meeting deletes its event, sending nothing');
  ok(lead(LEAD_A).meeting.date === '' && !lead(LEAD_A).meeting.gcal, 'the meeting is cleared and so is its event');
  r = await call('call-leads', '', 'PATCH', { ids: [LEAD_A, LEAD_B], set: { meeting: { date: '2026-12-20', time: '09:00' } } });
  ok(r._status === 400, 'a bulk edit cannot carry a meeting (one record at a time, through bookMeeting)');
}

section('3b. the invite is Rob\'s tap, and the notices follow it');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A, { stage: 'booked' }), leadSeed(LEAD_B, { stage: 'booked' })];
  await connectNow();
  await patchLead(LEAD_A, { meeting: { date: '2026-12-16', time: '10:00', type: 'call', location: '' } });
  await patchLead(LEAD_B, { meeting: { date: '2026-12-16', time: '11:00', type: 'call', location: '' } });
  ok(gCalls().filter(c => c.method !== 'GET').every(c => !('attendees' in (c.body || {})) && new URL(c.url).searchParams.get('sendUpdates') !== 'all'), 'nothing so far has an attendee or sends');
  calls.length = 0;
  let r = await call('call-leads', '', 'PATCH', { action: 'gcal-invite', id: LEAD_B });
  ok(r._status === 400 && r._json.error === 'No email on file.' && gCalls().length === 0, 'no email on file: no invite, no call');
  r = await call('call-leads', '', 'PATCH', { action: 'gcal-invite', id: LEAD_A });
  const inv = evWrites()[0];
  ok(r._status === 200 && inv?.method === 'PATCH' && new URL(inv.url).searchParams.get('sendUpdates') === 'all' && dump(inv.body.attendees) === dump([{ email: 'pat@bakery.example' }]), 'Invite adds the lead as the one attendee and Google sends it');
  ok(!!lead(LEAD_A).meeting.gcal.invitedAt && r._json.to === 'pat@bakery.example', 'invitedAt is stamped');
  calls.length = 0;
  await patchLead(LEAD_A, { meeting: { ...lead(LEAD_A).meeting, time: '13:00' } });
  ok(new URL(evWrites()[0].url).searchParams.get('sendUpdates') === 'none', 'moving an invited meeting without Rob\'s confirm sends nothing');
  calls.length = 0;
  await patchLead(LEAD_A, { meeting: { ...lead(LEAD_A).meeting, time: '15:00' } }, { notify: true });
  ok(new URL(evWrites()[0].url).searchParams.get('sendUpdates') === 'all', 'with Rob\'s confirm, Google\'s own update goes to the invited lead');
  calls.length = 0;
  await patchLead(LEAD_B, { meeting: { ...lead(LEAD_B).meeting, time: '16:00' } }, { notify: true });
  ok(new URL(evWrites()[0].url).searchParams.get('sendUpdates') === 'none', 'notify on a lead never invited still sends nothing');
  calls.length = 0;
  await patchLead(LEAD_A, { meeting: null }, { notify: true });
  ok(evWrites()[0].method === 'DELETE' && new URL(evWrites()[0].url).searchParams.get('sendUpdates') === 'all', 'cancelling an invited meeting with Rob\'s confirm lets Google send its cancel notice');
}

section('3c. a Google failure never undoes the CRM');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A, { stage: 'booked' })];
  await connectNow(); calls.length = 0;
  G_.__g.serverErrors = 9;
  let r = await patchLead(LEAD_A, { meeting: { date: '2026-12-18', time: '10:00', type: 'call', location: '' } });
  G_.__g.serverErrors = 0;
  const m = lead(LEAD_A).meeting || {};
  ok(r._status === 200 && m.date === '2026-12-18' && m.time === '10:00' && !m.gcal && m.gcalPending === 'create', `Google down: the meeting stands, marked to retry (${dump(m)})`);
  const task = (lead(LEAD_A).checklists || []).flatMap(l => l.items || []).find(t => /Google Calendar/.test(t.text || ''));
  ok(task && task.text === "Add Pat Bakery's meeting to my Google Calendar" && !task.done, `a task in Rob's words (${task?.text})`);
  r = await call('call-leads', '', 'PATCH', { action: 'gcal-retry', id: LEAD_A });
  ok(r._status === 200 && lead(LEAD_A).meeting.gcal?.eventId === 'evt123abc' && !lead(LEAD_A).meeting.gcalPending, 'Retry makes the event and clears the mark');
  ok((lead(LEAD_A).checklists || []).flatMap(l => l.items || []).find(t => t.id === task.id)?.done === true, 'and ticks the task');
  G_.__g.serverErrors = 9;
  r = await patchLead(LEAD_A, { meeting: { ...lead(LEAD_A).meeting, time: '11:30' } });
  G_.__g.serverErrors = 0;
  ok(r._status === 200 && lead(LEAD_A).meeting.time === '11:30' && lead(LEAD_A).meeting.gcalPending === 'move', 'a failed move: the new time stands, the move is owed');
  G_.__g.tokenRefuse = 'invalid_grant';
  r = await patchLead(LEAD_A, { meeting: null });
  G_.__g.tokenRefuse = '';
  ok(r._status === 200 && lead(LEAD_A).meeting.date === '' && lead(LEAD_A).meeting.gcalPending === 'cancel', 'a revoked token: the cancel stands in the CRM, the delete is owed, never a crash');
  const st = await email('gcal', 'GET');
  ok(st._json.state === 'reconnect', 'and Settings says Needs reconnect');
}

section('3d. Billy\'s booking lands on Rob\'s calendar, with no attendee, ever');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A), leadSeed(LEAD_B)];
  await billyIn();
  await connectNow(); calls.length = 0;
  const open = await billy('GET', 'open-times');
  const r = await billy('POST', 'book', { leadId: LEAD_A, at: open._json.slots[1], notes: 'Wants the truck wrapped', attendees: [{ email: 'pat@bakery.example' }], attendee: 'pat@bakery.example', invite: true, sendUpdates: 'all' });
  const ins = evWrites().find(c => c.method === 'POST');
  ok(r._status === 200 && !!ins && lead(LEAD_A).meeting.gcal?.eventId === 'evt123abc' && lead(LEAD_A).bookedBy?.who === 'billy', 'Billy\'s booking creates the event through bookMeeting');
  ok(evWrites().every(c => !('attendees' in (c.body || {})) && new URL(c.url).searchParams.get('sendUpdates') === 'none'), 'a caller request naming an attendee or sendUpdates gets neither');
  ok(!/Wants the truck wrapped/.test(dump(evWrites().map(c => c.body))), 'Billy\'s note stays out of the event');
  ok((globalThis.__vzPushes || []).some(p => /It is on your Google Calendar\./.test(p.body || '')), 'Rob\'s push says it is on his Google Calendar');
  const callerSrc = fs.readFileSync(path.join(ROOT, 'api', '_routes', 'caller.js'), 'utf8');
  ok(!/inviteLead|inviteToEvent|gcal\.js/.test(callerSrc) && !/attendees/.test(callerSrc), 'the caller route never names the invite or an attendee, and never imports gcal.js');
  const meetSrc = fs.readFileSync(path.join(ROOT, 'api', '_lib', 'meetings.js'), 'utf8');
  ok(!/attendees/.test(meetSrc.slice(0, meetSrc.indexOf('export async function inviteLead'))), 'bookMeeting itself has no attendee anywhere');
}

section('4. the Calendar\'s read of Rob\'s other Google events');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  const now = Date.now();
  const q = (extra = {}) => ({ google: '1', from: new Date(now).toISOString(), to: new Date(now + 14 * DAY).toISOString(), ...extra });
  let r = await call('calendly-events', '', 'GET', undefined, q());
  ok(r._status === 200 && r._json.connected === false && r._json.events.length === 0 && gCalls().length === 0, 'not connected: no events and no call to Google');
  await connectNow(); calls.length = 0;
  _stores.call_leads = [leadSeed(LEAD_A, { meeting: { date: '2026-12-20', time: '10:00', type: 'call', gcal: { eventId: 'crmEvt', htmlLink: '', meetUrl: '' } } })];
  const t = now + 2 * DAY;
  G_.__g.items = [
    ev(new Date(t).toISOString(), new Date(t + 36e5).toISOString(), { id: 'dent', summary: 'Dentist with Dr Ray', htmlLink: 'https://www.google.com/calendar/event?eid=dent', description: 'private words', location: '12 Elm St', attendees: [{ email: 'ray@dentist.example' }], creator: { email: 'rob@visualize.example' } }),
    ev(new Date(t + 3 * 36e5).toISOString(), new Date(t + 4 * 36e5).toISOString(), { id: 'crmEvt', summary: 'Pat Bakery intro call' }),
    ev(new Date(t + 5 * 36e5).toISOString(), new Date(t + 6 * 36e5).toISOString(), { id: 'evil', summary: 'Odd link', htmlLink: 'javascript:alert(1)' }),
    ev(new Date(t + 7 * 36e5).toISOString(), new Date(t + 8 * 36e5).toISOString(), { id: 'gone', status: 'cancelled' }),
  ];
  r = await call('calendly-events', '', 'GET', undefined, q());
  const evs = r._json.events || [];
  ok(r._status === 200 && r._json.connected === true && evs.some(e => e.id === 'dent' && e.title === 'Dentist with Dr Ray'), `connected: Rob's event with its title, for Rob (${evs.length})`);
  ok(evs.every(e => Object.keys(e).sort().join() === 'allDay,end,id,link,start,title'), 'each event is the whitelist: id, title, start, end, allDay, link');
  ok(!/private words|12 Elm St|ray@dentist|rob@visualize/.test(dump(r._json)), 'no description, location, attendee or creator rides along');
  ok(!evs.some(e => e.id === 'crmEvt'), 'a CRM meeting\'s own event is left out (the meeting is the real row)');
  ok(evs.find(e => e.id === 'evil')?.link === '' && !evs.some(e => e.id === 'gone'), 'a link that is not Google\'s is dropped, and a cancelled event is not shown');
  ok(r._headers['Cache-Control'] === 'private, no-store', 'the answer is private and never cached by a browser or the edge');
  ok(!/Dentist with Dr Ray/.test(dump(_stores)), 'the title is stored nowhere');
  const n = gCalls().length;
  await call('calendly-events', '', 'GET', undefined, q());
  ok(gCalls().length === n, 'a second read inside the minute asks Google nothing');
  r = await call('calendly-events', '', 'GET', undefined, q({ to: new Date(now + 90 * DAY).toISOString() }));
  ok(r._status === 400, 'a range past two months is refused');
  ok(gCalls().every(c => c.method === 'GET'), 'the read writes nothing to Google');
}

section('4b. Rob\'s New meeting checks the slot at the write');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A), leadSeed(LEAD_B)];
  _stores.team = [{ _id: 'team', openTimes: { source: 'hours' } }];
  await connectNow(); calls.length = 0;
  const O2 = await O.openTimes(db, { openTimes: { source: 'hours' } }, Date.now());
  const slot = O2.slots[2]; const ms = new Date(slot).getTime();
  const nyParts = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
  G_.__g.items = [ev(new Date(ms).toISOString(), new Date(ms + 30 * 60e3).toISOString())];
  _stores.settings = _stores.settings.filter(x => !/^rate:gcalbusy:/.test(String(x._id)));
  let r = await patchLead(LEAD_A, { meeting: { ...nyParts(ms), type: 'call' } }, { checkSlot: true });
  ok(r._status === 409 && r._json.error === 'That time was just taken. Pick another.' && !lead(LEAD_A).meeting, `a slot Google says is busy is the same 409, nothing written (${r._status})`);
  r = await patchLead(LEAD_A, { meeting: { date: nyParts(ms).date, time: '03:00', type: 'call' } }, { checkSlot: true });
  ok(r._status === 409 && !lead(LEAD_A).meeting, 'a time that is not one of the open times is refused');
  G_.__g.items = [];
  _stores.settings = _stores.settings.filter(x => !/^rate:gcalbusy:/.test(String(x._id)));
  const free = new Date(O2.slots[4]).getTime();
  r = await patchLead(LEAD_A, { meeting: { ...nyParts(free), type: 'call' }, prepNotes: 'Bring the truck photos', attendees: [{ email: 'pat@bakery.example' }] }, { checkSlot: true });
  ok(r._status === 200 && lead(LEAD_A).meeting?.gcal?.eventId === 'evt123abc', `an open slot books and lands on Google (${r._status})`);
  ok(evWrites().every(c => !('attendees' in (c.body || {})) && new URL(c.url).searchParams.get('sendUpdates') === 'none') && !/Bring the truck photos/.test(dump(evWrites().map(c => c.body))), 'no attendee, no notice, and the note stays out of the event');
  ok(!('attendees' in lead(LEAD_A)), 'an attendee in the request is not a field the lead knows');
}

section('5. a task with a time on Google (Calendar job)');
seed();
{
  process.env.GMAIL_CLIENT_ID = 'client-id-not-real.apps.googleusercontent.com'; process.env.GMAIL_CLIENT_SECRET = 'GOCSPX-not-real';
  _stores.call_leads = [leadSeed(LEAD_A, { stage: 'client', checklists: [{ id: 'l1', name: 'Tasks', items: [{ id: 'old1', text: 'Old task', done: false, due: '2026-12-20T14:00:00.000Z' }] }] })];
  await connectNow(); calls.length = 0;
  const T = (over = {}) => ({ id: 't1', text: 'Send the proof', done: false, due: '2026-12-16T14:00:00.000Z', gcal: true, ...over });
  const lists = (...items) => [{ id: 'l1', name: 'Tasks', items: [{ id: 'old1', text: 'Old task', done: false, due: '2026-12-20T14:00:00.000Z' }, ...items] }];
  const stored = (tid = 't1') => (lead(LEAD_A).checklists || []).flatMap(l => l.items).find(i => i.id === tid);
  let r = await patchLead(LEAD_A, { checklists: lists(T({ gcalEventId: 'forgedByTheRequest' })) });
  let w = evWrites();
  ok(r._status === 200 && w.length === 1 && w[0].method === 'POST', `a new task with the switch on makes one Google event (${w.map(x => x.method).join(',')})`);
  const body = w[0]?.body || {};
  const q = w[0] ? new URL(w[0].url).searchParams : new URLSearchParams();
  ok(body.summary === 'Send the proof' && /\/clients\/[^/]+\/tasks/.test(body.description || '') && /^https:\/\//.test(String(body.description || '').split(': ')[1] || ''), `the title is the task, the description links the record (${dump(body.description)})`);
  ok(new Date(body.end?.dateTime) - new Date(body.start?.dateTime) === 30 * 60e3 && body.start?.dateTime === '2026-12-16T14:00:00.000Z', 'thirty minutes at the task\'s time');
  ok(!body.attendees && !body.conferenceData && q.get('sendUpdates') === 'none' && !q.get('conferenceDataVersion'), 'nobody invited, no Meet link, sendUpdates none');
  ok(stored()?.gcalEventId === 'evt123abc' && !stored()?.gcalPending && Array.isArray(r._json.checklists), `the event id is the server's, the request's forged one dropped (${stored()?.gcalEventId})`);
  calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists(T({ text: 'Send the proof' })) });
  ok(evWrites().length === 0 && stored()?.gcalEventId === 'evt123abc', 'a write that changes nothing for Google sends nothing, and keeps the event id the request did not carry');
  r = await patchLead(LEAD_A, { checklists: lists(T({ due: '2026-12-17T15:30:00.000Z' })) });
  w = evWrites();
  ok(w.length === 1 && w[0].method === 'PATCH' && w[0].url.includes('/events/evt123abc') && w[0].body?.start?.dateTime === '2026-12-17T15:30:00.000Z' && new URL(w[0].url).searchParams.get('sendUpdates') === 'none', 'moving the time moves the event');
  calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists(T({ due: '2026-12-17T15:30:00.000Z', done: true })) });
  w = evWrites();
  ok(w.length === 1 && w[0].method === 'DELETE' && w[0].url.includes('/events/evt123abc') && !stored()?.gcalEventId, 'finishing the task deletes the event');
  calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists(T({ id: 't2', text: 'Call the printer' })) });
  r = await patchLead(LEAD_A, { checklists: lists(T({ id: 't2', text: 'Call the printer', due: '' })) });
  w = evWrites();
  ok(w.length === 2 && w[1].method === 'DELETE' && !stored('t2')?.gcalEventId, 'clearing the time deletes the event');
  r = await patchLead(LEAD_A, { checklists: lists(T({ id: 't3' })) }); calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists() });
  w = evWrites();
  ok(w.length === 1 && w[0].method === 'DELETE' && !stored('t3'), 'deleting the task deletes its event: none is left behind');
  calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists(T({ id: 't4', gcal: false })) });
  ok(evWrites().length === 0 && !stored('t4')?.gcalEventId, 'with the switch off nothing goes to Google');
  /* Google failing never blocks the task: Retry later. */
  G_.__g.apiOff = true; calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists(T({ id: 't5', text: 'Order the cards' })) });
  ok(r._status === 200 && stored('t5')?.text === 'Order the cards' && stored('t5')?.gcalPending === 'create' && !stored('t5')?.gcalEventId, `Google refusing leaves the task written and owed (${stored('t5')?.gcalPending})`);
  r = await call('call-leads', '', 'PATCH', { action: 'gcal-task-retry', id: LEAD_A });
  ok(r._status === 502 && stored('t5')?.gcalPending === 'create', 'Retry while Google still refuses says so and keeps it owed');
  G_.__g.apiOff = false;
  r = await call('call-leads', '', 'PATCH', { action: 'gcal-task-retry', id: LEAD_A });
  ok(r._status === 200 && stored('t5')?.gcalEventId === 'evt123abc' && !stored('t5')?.gcalPending, 'Retry once Google answers puts it on the calendar');
  G_.__g.apiOff = true; calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists() });
  ok(r._status === 200 && (lead(LEAD_A).gcalTaskOwed || []).includes('evt123abc'), 'a delete Google refuses is owed on the record, not forgotten');
  G_.__g.apiOff = false; calls.length = 0;
  r = await patchLead(LEAD_A, { checklists: lists() });
  ok(evWrites().some(x => x.method === 'DELETE' && x.url.includes('evt123abc')) && !(lead(LEAD_A).gcalTaskOwed || []).length, 'and Rob\'s next write to that record deletes it');
  /* A project's task, the same way. */
  _stores.projects = [{ _id: '507f1f77bcf86cd799439aa1', leadId: LEAD_A, name: 'Website', checklists: [] }]; calls.length = 0;
  r = await call('projects', '', 'PATCH', { id: '507f1f77bcf86cd799439aa1', set: { checklists: [{ id: 'p1', name: 'Tasks', items: [T({ id: 'pt1' })] }] } });
  const pt = (_stores.projects[0].checklists || []).flatMap(l => l.items).find(i => i.id === 'pt1');
  ok(r._status === 200 && evWrites().length === 1 && pt?.gcalEventId === 'evt123abc', 'a project task goes on Google the same way');
  /* No cron and no background job ever writes an event. */
  _stores.call_leads.push(leadSeed(LEAD_B, { stage: 'client', checklists: [{ id: 'c1', name: 'Tasks', items: [T({ id: 'cr1' }), T({ id: 'cr2', done: true, gcalEventId: 'evtLeftOnGoogle' }), T({ id: 'cr3', gcalPending: 'create' })] }] }));
  calls.length = 0;
  const cronHeaders = { authorization: 'Bearer cron-test-secret', 'x-forwarded-for': '203.0.113.9' };
  const ran = [];
  for (const name of ['_routes/cron-daily.js', '_routes/cron-reminders.js']) {
    const h = (await load(name)).handler; const res = fakeRes();
    try { await h({ method: 'GET', query: {}, headers: cronHeaders, url: '/api/cron', socket: {} }, res); ran.push(res._status); } catch (e) { ran.push(`threw ${String(e?.message || e).slice(0, 60)}`); }
  }
  ok(ran.every(x => x === 200), `both crons ran to the end (${ran.join(', ')})`);
  ok(evWrites().length === 0, `the crons write no Google event, whatever the tasks say (${evWrites().map(x => x.method).join(',') || 'none'})`);
}

section('5b. the Calendar\'s layers (src/lib/calendarLayers.js)');
{
  registerHooks({ resolve(specifier, context, next) { try { return next(specifier, context); } catch (e) { if (e?.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier)) return next(`${specifier}.js`, context); throw e; } } });
  const L = await import(pathToFileURL(path.join(ROOT, 'src', 'lib', 'calendarLayers.js')).href);
  const g = { id: 'g:1', kind: 'google', at: 1 };
  const m = { id: 'mt', kind: 'meeting', at: 2, lead: { meeting: { gcal: { eventId: 'e1' } } } };
  const cb = { id: 'cb', kind: 'callback', at: 3 }; const tk = { id: 'tk', kind: 'task', at: 4 }; const po = { id: 'po', kind: 'post', at: 5 }; const bill = { id: 'b', kind: 'bill', at: 6 }; const cal = { id: 'c', kind: 'calendly', at: 7 };
  const off = L.splitLayers([g, m, cb, tk, po, bill, cal], new Set());
  ok(off.main.map(e => e.id).join() === 'g:1,mt' && off.crm.length === 0, `layers off: the main view is the Google event and the booked meeting only (${off.main.map(e => e.id).join()})`);
  const on = L.splitLayers([g, m, cb, tk, po, bill, cal], new Set(['tasks', 'callbacks', 'posts']));
  ok(on.crm.map(e => e.id).join() === 'cb,tk,po' && on.crm.every(e => e.crm === true) && !on.main.some(e => ['callback', 'task', 'post', 'bill', 'calendly'].includes(e.kind)), 'layers on: callbacks, tasks and posts draw as CRM items, never on the main view; bills and Calendly never draw');
  const tasks = L.taskEvents([{ _id: 'L1', business: 'Kims', stage: 'client', checklists: [{ id: 'x', items: [{ id: 'a', text: 'On Google', due: '2026-12-16T14:00:00Z', gcal: true, gcalEventId: 'e9' }, { id: 'b', text: 'Not on Google', due: '2026-12-16T15:00:00Z' }] }] }], [], Date.parse('2026-12-10T00:00:00Z'));
  ok(tasks.map(t => t.title).join() === 'Not on Google', 'a task already on Google is not drawn again by the CRM layer');
  const store = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  L.writeLayers(new Set(['callbacks', 'nonsense']), store);
  ok([...L.readLayers(store)].join() === 'callbacks' && L.readLayers({ getItem() { throw new Error('private'); } }).size === 0, 'the switches are remembered on the device, unknown ids dropped, an unreadable store reads as all off');
  const chips = L.calendarChips({ main: [{ at: 10 }, { at: 20 }], crm: [{ at: 15, overdue: true }], layersOn: 0, from: 0, to: 100, now: 5 });
  ok(chips.meetings.count === 2 && chips.dueToday === null && chips.overdue === null, 'with the layer off the chips are meetings only');
}

/* LATER SECTIONS */

console.log(`\n${passes} passed, ${fails} failed.`);
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* leave it */ }
process.exit(fails ? 1 : 0);
