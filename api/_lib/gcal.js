/* Google Calendar (the Google Calendar job). Every call the CRM makes to Google Calendar lives in this file, and only
 * bookMeeting (api/_lib/meetings.js) and the admin reads call it. The client never calls Google.
 *
 *   The connection   Rob's primary calendar, connected once through Google's consent screen (the same app as Draft into
 *                    Gmail: GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET, the same callback /api/settings/gmail/callback, told apart
 *                    by the state's gcal prefix), scope calendar.events only, offline access, consent forced. The refresh token
 *                    is its own, on its own settings document (settings _id 'gcal'), AES-256-GCM under a key derived from
 *                    SESSION_SECRET. It is never logged, never in a response, never in the backup.
 *   Each call        a short lived access token from the refresh token, used once; 8 seconds; one retry on a 5xx or a network
 *                    error, never on a 4xx; the token never in an error. A refusal is named (Needs reconnect, Calendar API is
 *                    not switched on, Google's own code for a scope or consent screen refusal) and kept on the document so
 *                    Settings can say it; a good call clears it.
 *   What is read     events: id, status, transparency, start, end, the self attendee's answer, summary and htmlLink (the last two
 *                    only for Rob's own Calendar screen, never stored). Busy intervals are kept as numbers, never titles.
 *   What is written  an event Rob's CRM made: summary, description, start, end, a Meet link. No attendee on create and
 *                    sendUpdates none, so creating, moving or deleting an uninvited event sends nothing. The invite is
 *                    invite() alone, behind Rob's tap. */
import crypto from 'node:crypto';
import { sessionSecret } from './config.js';
import { ZONE } from './zone.js';

export const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const GCAL_ID = 'gcal';
export const GCAL_CALLBACK_PATH = '/api/settings/gmail/callback';
export const GCAL_ENV = ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET'];
export const GCAL_TIMEOUT_MS = 8000;
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary';
const STATE_PREFIX = 'gcal-connect';
const env = (k) => String(process.env[k] || '').trim();
export const gcalAppConfigured = () => !!env('GMAIL_CLIENT_ID') && !!env('GMAIL_CLIENT_SECRET');

/* The token at rest: the same scheme as Gmail's, its own key. */
const key = () => crypto.createHash('sha256').update(`gcal:${sessionSecret()}`).digest();
export function encryptGcal(raw) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(String(raw), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64url')}.${enc.toString('base64url')}.${c.getAuthTag().toString('base64url')}`;
}
export function decryptGcal(stored) {
  try {
    const [v, iv, enc, tag] = String(stored || '').split('.');
    if (v !== 'v1' || !iv || !enc || !tag) return '';
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url')); d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}

/* The state: gcal.<an HMAC of the day under the session secret>, so the shared callback knows which connection came back and only
   this deployment's own consent screen lands. */
const hmacFor = (now) => crypto.createHmac('sha256', sessionSecret()).update(`${STATE_PREFIX}:${Math.floor(now / 864e5)}`).digest('base64url');
export const gcalState = (now = Date.now()) => `gcal.${hmacFor(now)}`;
export const isGcalState = (state) => String(state || '').startsWith('gcal.');
export const gcalStateOk = (state, now = Date.now()) => [0, 1].some(d => String(state || '') === gcalState(now - d * 864e5));
export function gcalConnectUrl(base, now = Date.now()) {
  if (!gcalAppConfigured()) return '';
  const q = new URLSearchParams({ client_id: env('GMAIL_CLIENT_ID'), redirect_uri: `${base}${GCAL_CALLBACK_PATH}`, response_type: 'code', scope: GCAL_SCOPE, access_type: 'offline', prompt: 'consent', state: gcalState(now) });
  return `${AUTH_URL}?${q.toString()}`;
}

/* The document. */
export async function readGcal(db) {
  try { return (await db.collection('settings').findOne({ _id: GCAL_ID })) || null; } catch { return null; }
}
const refreshOf = (doc) => decryptGcal(doc?.token || '');
export const gcalConnected = (doc) => gcalAppConfigured() && !!refreshOf(doc);
async function setProblem(db, problem, code = '') {
  try { await db.collection('settings').updateOne({ _id: GCAL_ID }, { $set: { problem: problem || '', problemCode: String(code || '').slice(0, 80), problemAt: problem ? new Date().toISOString() : '' } }); } catch { /* the status just stays stale */ }
}

/* What a refusal means, from Google's own error: Needs reconnect, the API not switched on, or the scope or consent screen by code. */
export function problemOf(status, body) {
  const err = body?.error;
  const text = typeof err === 'string' ? err : '';
  const reasons = [...(Array.isArray(err?.errors) ? err.errors.map(e => String(e?.reason || '')) : []), ...(Array.isArray(err?.details) ? err.details.map(d => String(d?.reason || '')) : [])];
  const message = String(err?.message || body?.error_description || '');
  if (text === 'invalid_grant' || text === 'unauthorized_client' || status === 401) return { problem: 'reconnect', code: text || 'unauthorized' };
  if (reasons.includes('accessNotConfigured') || reasons.includes('SERVICE_DISABLED') || /has not been used|is disabled/i.test(message)) return { problem: 'api-off', code: 'accessNotConfigured' };
  if (reasons.some(r => /insufficient|SCOPE/i.test(r)) || /insufficient.*scope/i.test(message)) return { problem: 'scope', code: reasons.find(r => /insufficient|SCOPE/i.test(r)) || 'insufficientPermissions' };
  if (text) return { problem: 'refused', code: text };
  return { problem: 'refused', code: String(status || 'error') };
}

/* One request: 8 seconds, one retry on a 5xx or a network error, never on a 4xx. Answers { ok, status, data } and never throws. */
async function call(url, init) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(GCAL_TIMEOUT_MS) });
      let data = null;
      try { data = r.status === 204 ? null : await r.json(); } catch { data = null; }
      if (r.status >= 500 && attempt === 0) continue;
      return { ok: r.ok, status: r.status, data };
    } catch {
      if (attempt === 0) continue;
      return { ok: false, status: 0, data: null };
    }
  }
  return { ok: false, status: 0, data: null };
}

/** A short lived access token, used once: { token } or { problem }. */
async function accessToken(db, doc) {
  if (!gcalAppConfigured()) return { problem: 'not-configured' };
  const refresh = refreshOf(doc);
  if (!refresh) return { problem: 'not-connected' };
  const body = new URLSearchParams({ client_id: env('GMAIL_CLIENT_ID'), client_secret: env('GMAIL_CLIENT_SECRET'), refresh_token: refresh, grant_type: 'refresh_token' });
  const r = await call(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (r.ok && typeof r.data?.access_token === 'string') return { token: r.data.access_token };
  if (!r.status) return { problem: 'down' };
  const p = problemOf(r.status, r.data);
  await setProblem(db, p.problem, p.code);
  return { problem: p.problem };
}

/** A call to the calendar: { ok, status, data, problem }. A refusal is named and kept; a good answer clears the kept one. */
async function api(db, method, path, { query = null, body = null, doc = null } = {}) {
  const d = doc || await readGcal(db);
  const t = await accessToken(db, d);
  if (!t.token) return { ok: false, problem: t.problem };
  const url = `${API}${path}${query ? `?${new URLSearchParams(query).toString()}` : ''}`;
  const r = await call(url, { method, headers: { Authorization: `Bearer ${t.token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (r.ok || (method === 'DELETE' && (r.status === 404 || r.status === 410))) {
    if (d?.problem) await setProblem(db, '');
    return { ok: true, status: r.status, data: r.data };
  }
  if (!r.status) return { ok: false, problem: 'down' };
  const p = problemOf(r.status, r.data);
  if (['reconnect', 'api-off', 'scope'].includes(p.problem)) await setProblem(db, p.problem, p.code);
  return { ok: false, status: r.status, problem: p.problem };
}

/* Settings: what the panel shows. Never the token. */
const PROBLEM_LINE = {
  reconnect: 'Needs reconnect: Google no longer accepts the sign in. Tap Connect again.',
  'api-off': 'Calendar API is not switched on. In Google Cloud: APIs and Services, Library, Google Calendar API, Enable. Then tap Check connection.',
  scope: 'Google refused the calendar scope. Add calendar.events on the OAuth consent screen (Data access), then Connect again.',
};
export const TESTING_NOTE = 'While the consent screen is in Testing mode, Google lets a sign in last seven days. Publish the app to keep it.';
export function gcalStatus(doc) {
  const configured = gcalAppConfigured();
  const connected = configured && !!refreshOf(doc);
  const problem = connected ? String(doc?.problem || '') : '';
  const state = !configured ? 'not-configured' : !connected ? 'not-connected' : problem === 'reconnect' ? 'reconnect' : problem === 'api-off' ? 'api-off' : problem === 'scope' ? 'scope' : 'connected';
  const line = state === 'not-configured' ? 'Add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Vercel, then tap Connect.'
    : state === 'not-connected' ? 'Not connected. Tap Connect and sign in to the Google account your calendar is on.'
      : state === 'connected' ? `Connected as ${String(doc?.email || 'your Google account')}.`
        : `${PROBLEM_LINE[state]}${doc?.problemCode ? ` (${String(doc.problemCode).slice(0, 80)})` : ''}`;
  return { configured, connected, state, email: connected ? String(doc?.email || '') : '', connectedAt: connected ? String(doc?.connectedAt || '') : '', line, testingNote: TESTING_NOTE, variables: GCAL_ENV };
}

/** The callback's half: the code for a refresh token, then the calendar's id (the address); { ok, token, email } or { ok: false, error }. */
export async function gcalExchange(code, base) {
  if (!gcalAppConfigured() || !code) return { ok: false, error: 'not-configured' };
  const body = new URLSearchParams({ code: String(code), client_id: env('GMAIL_CLIENT_ID'), client_secret: env('GMAIL_CLIENT_SECRET'), redirect_uri: `${base}${GCAL_CALLBACK_PATH}`, grant_type: 'authorization_code' });
  const r = await call(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (!r.ok) return { ok: false, error: problemOf(r.status, r.data).code };
  const token = typeof r.data?.refresh_token === 'string' ? r.data.refresh_token : '';
  if (!token) return { ok: false, error: 'no-refresh-token' };
  let email = '';
  if (typeof r.data?.access_token === 'string') {
    const p = await call(API, { method: 'GET', headers: { Authorization: `Bearer ${r.data.access_token}` } });
    if (p.ok) email = String(p.data?.id || '').slice(0, 200);
  }
  return { ok: true, token, email };
}
export async function storeGcal(db, { token, email }) {
  await db.collection('settings').updateOne({ _id: GCAL_ID }, { $set: { token: encryptGcal(token), email: String(email || '').slice(0, 200), connectedAt: new Date().toISOString(), problem: '', problemCode: '', problemAt: '', updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
}
/** Disconnect: the token goes, nothing else is touched (events already on the calendar stay). */
export async function forgetGcal(db) {
  await db.collection('settings').deleteOne({ _id: GCAL_ID });
}

/* Reading the calendar. */
const instant = (t) => { const ms = new Date(String(t || '')).getTime(); return Number.isFinite(ms) ? ms : NaN; };
/** An all day date (YYYY-MM-DD) as midnight in New York. */
function dayMs(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
  if (!m) return NaN;
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  let guess = want;
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  for (let i = 0; i < 3; i++) {
    const p = {}; for (const x of fmt.formatToParts(new Date(guess))) if (x.type !== 'literal') p[x.type] = Number(x.value);
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second);
    if (wall === want) break; guess += want - wall;
  }
  return guess;
}
/** An event's interval as instants (an all day event runs midnight to midnight in New York); null when it has none. */
export function intervalOf(ev) {
  const allDay = !!ev?.start?.date && !ev?.start?.dateTime;
  const s = allDay ? dayMs(ev.start.date) : instant(ev?.start?.dateTime);
  const e = allDay ? dayMs(ev?.end?.date) : instant(ev?.end?.dateTime);
  return Number.isFinite(s) && Number.isFinite(e) && e > s ? { s, e, allDay } : null;
}
/** Does this event make Rob busy: not cancelled, not marked Free (transparent), not one he declined. All day events follow the same
    Busy or Free mark (Google marks a new all day event Free unless Rob says Busy). */
export function isBusy(ev) {
  if (!ev || ev.status === 'cancelled') return false;
  if (ev.transparency === 'transparent') return false;
  const me = Array.isArray(ev.attendees) ? ev.attendees.find(a => a?.self) : null;
  if (me && me.responseStatus === 'declined') return false;
  return !!intervalOf(ev);
}

/** events.list over a window, every page (singleEvents, by start): { ok, items } or { ok: false, problem }. */
export async function listEvents(db, fromMs, toMs, { doc = null } = {}) {
  const items = []; let pageToken = '';
  for (let page = 0; page < 5; page++) {
    const query = { timeMin: new Date(fromMs).toISOString(), timeMax: new Date(toMs).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', fields: 'items(id,status,transparency,start,end,attendees(self,responseStatus),summary,htmlLink),nextPageToken' };
    if (pageToken) query.pageToken = pageToken;
    const r = await api(db, 'GET', '/events', { query, doc });
    if (!r.ok) return { ok: false, problem: r.problem };
    for (const ev of Array.isArray(r.data?.items) ? r.data.items : []) items.push(ev);
    pageToken = typeof r.data?.nextPageToken === 'string' ? r.data.nextPageToken : '';
    if (!pageToken) break;
  }
  return { ok: true, items };
}
/** Rob's busy intervals: numbers only, never a title. */
export async function busyIntervals(db, fromMs, toMs, opts = {}) {
  const r = await listEvents(db, fromMs, toMs, opts);
  if (!r.ok) return { ok: false, problem: r.problem };
  return { ok: true, busy: r.items.filter(isBusy).map(intervalOf).filter(Boolean).map(i => [i.s, i.e]) };
}

/* Writing the calendar (bookMeeting only). */
/** Create an event: no attendee, sendUpdates none, a Meet link. { ok, event: { eventId, htmlLink, meetUrl } } or { ok: false, problem }. */
export async function insertEvent(db, { summary, description, startMs, endMs, requestId }) {
  const body = { summary, description, start: { dateTime: new Date(startMs).toISOString(), timeZone: ZONE }, end: { dateTime: new Date(endMs).toISOString(), timeZone: ZONE }, conferenceData: { createRequest: { requestId: String(requestId || crypto.randomUUID()).slice(0, 60), conferenceSolutionKey: { type: 'hangoutsMeet' } } } };
  const r = await api(db, 'POST', '/events', { query: { conferenceDataVersion: '1', sendUpdates: 'none' }, body });
  if (!r.ok) return { ok: false, problem: r.problem };
  return { ok: true, event: eventFields(r.data) };
}
/** A task's event (Calendar job, task to Google): 30 minutes, no Meet link, no attendee, sendUpdates none. { ok, event } or { ok: false, problem }. */
export async function insertTaskEvent(db, { summary, description, startMs, endMs }) {
  const body = { summary, description, start: { dateTime: new Date(startMs).toISOString(), timeZone: ZONE }, end: { dateTime: new Date(endMs).toISOString(), timeZone: ZONE } };
  const r = await api(db, 'POST', '/events', { query: { sendUpdates: 'none' }, body });
  if (!r.ok) return { ok: false, problem: r.problem };
  return { ok: true, event: eventFields(r.data) };
}
/** Move an event: the new start and end. sendUpdates all only when the lead was invited (Rob confirmed that send). */
export async function moveEvent(db, eventId, { startMs, endMs, notify = false }) {
  const r = await api(db, 'PATCH', `/events/${encodeURIComponent(eventId)}`, { query: { sendUpdates: notify ? 'all' : 'none' }, body: { start: { dateTime: new Date(startMs).toISOString(), timeZone: ZONE }, end: { dateTime: new Date(endMs).toISOString(), timeZone: ZONE } } });
  return r.ok ? { ok: true, event: eventFields(r.data) } : { ok: false, problem: r.problem };
}
/** Delete an event: Google's own cancel notice only when the lead was invited and Rob confirmed it. */
export async function deleteEvent(db, eventId, { notify = false } = {}) {
  const r = await api(db, 'DELETE', `/events/${encodeURIComponent(eventId)}`, { query: { sendUpdates: notify ? 'all' : 'none' } });
  return r.ok ? { ok: true } : { ok: false, problem: r.problem };
}
/** The description, once the Meet link exists (sendUpdates none: an uninvited event has nobody to tell). */
export async function patchDescription(db, eventId, description) {
  const r = await api(db, 'PATCH', `/events/${encodeURIComponent(eventId)}`, { query: { sendUpdates: 'none' }, body: { description } });
  return r.ok ? { ok: true } : { ok: false, problem: r.problem };
}
/** The invite (Rob's tap, behind its own sheet): the lead as the one attendee, and Google sends the invite. */
export async function inviteToEvent(db, eventId, email) {
  const r = await api(db, 'PATCH', `/events/${encodeURIComponent(eventId)}`, { query: { sendUpdates: 'all' }, body: { attendees: [{ email: String(email).slice(0, 200) }] } });
  return r.ok ? { ok: true } : { ok: false, problem: r.problem };
}
/** What the CRM keeps of an event: the id, the link to open it, the Meet link. */
export function eventFields(ev) {
  const meet = Array.isArray(ev?.conferenceData?.entryPoints) ? ev.conferenceData.entryPoints.find(p => p?.entryPointType === 'video') : null;
  const okLink = (u, host) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && x.hostname.endsWith(host) ? x.toString().slice(0, 600) : ''; } catch { return ''; } };
  return { eventId: String(ev?.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 200), htmlLink: okLink(ev?.htmlLink, 'google.com'), meetUrl: okLink(meet?.uri || ev?.hangoutLink, 'meet.google.com') };
}
