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

/* LATER SECTIONS */
void db;

console.log(`\n${passes} passed, ${fails} failed.`);
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* leave it */ }
process.exit(fails ? 1 : 0);
