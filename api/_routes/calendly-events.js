import { nextOpenSlots } from '../_lib/calendly.js';
import { meetingLink } from '../_lib/config.js';

// GET /api/admin/calendly/events?from=ISO&to=ISO  (Prompt 9)
// Reads the connected user's scheduled events through the Calendly API using
// CALENDLY_TOKEN (CALENDLY_PAT is accepted for the existing deployment). Responses
// are cached in memory for 5 minutes per range. Missing token: { configured: false }.
const CALENDLY_BASE = 'https://api.calendly.com';
const cache = new Map(); // key -> { at, data }
const TTL = 5 * 60e3;

const phoneOf = (inv) => {
  const q = (inv?.questions_and_answers || []).find(x => /phone|number|cell/i.test(x.question || ''));
  return q?.answer || inv?.text_reminder_number || '';
};

/* Rob's other Google events for the Calendar screen (the Google Calendar job): ?google=1&from=&to=. Read live, kept a minute in this
   function's memory only (never stored), the title shown to Rob alone, and the CRM's own meetings left out (they are the real
   controls). { connected, events: [{ id, title, start, end, allDay, link }] }; Google unable to say is { connected, events: [] }. */
const gcache = new Map();
const GTTL = 60e3;
async function googleEvents(req, res) {
  const { getDb } = await import('../_lib/mongo.js');
  const { readGcal, gcalConnected, listEvents, intervalOf } = await import('../_lib/gcal.js');
  const db = await getDb();
  res.setHeader('Cache-Control', 'private, no-store');
  const doc = await readGcal(db);
  if (!gcalConnected(doc)) return res.status(200).json({ connected: false, events: [] });
  const from = new Date(req.query?.from || Date.now() - 7 * 864e5).getTime();
  const to = new Date(req.query?.to || Date.now() + 30 * 864e5).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 62 * 864e5) return res.status(400).json({ error: 'bad range' });
  const key = `${Math.floor(from / 36e5)}|${Math.floor(to / 36e5)}`;
  const hit = gcache.get(key);
  let items = hit && Date.now() - hit.at < GTTL ? hit.items : null;
  if (!items) {
    const r = await listEvents(db, from, to, { doc });
    if (!r.ok) return res.status(200).json({ connected: true, events: [], problem: r.problem });
    items = r.items; gcache.set(key, { at: Date.now(), items });
  }
  const mine = new Set((await db.collection('call_leads').find({ deleted: { $ne: true }, 'meeting.gcal.eventId': { $exists: true } }).project({ meeting: 1 }).toArray()).map(l => String(l?.meeting?.gcal?.eventId || '')).filter(Boolean));
  const link = (u) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && (x.hostname === 'www.google.com' || x.hostname === 'calendar.google.com') ? x.toString().slice(0, 600) : ''; } catch { return ''; } };
  const events = items.filter(e => e && e.status !== 'cancelled' && !mine.has(String(e.id || ''))).map(e => { const i = intervalOf(e); return i ? { id: String(e.id || '').slice(0, 200), title: String(e.summary || 'Busy').slice(0, 200), start: new Date(i.s).toISOString(), end: new Date(i.e).toISOString(), allDay: i.allDay, link: link(e.htmlLink) } : null; }).filter(Boolean).slice(0, 400);
  return res.status(200).json({ connected: true, events });
}

export async function handler(req, res) {
  if (req.query?.google === '1') return googleEvents(req, res);
  const token = process.env.CALENDLY_TOKEN || process.env.CALENDLY_PAT;
  if (!token) return res.status(200).json({ configured: false, events: [], ...(req.query?.slots === '1' ? { slots: [] } : {}) });
  /* ?slots=1 (prompt 2 of 3): the next two open starts of the meeting event type, for the call stepper's two times; [] when slow. */
  if (req.query?.slots === '1') return res.status(200).json({ configured: true, slots: await nextOpenSlots({ n: 2, meetingLink: meetingLink() }) });
  const from = new Date(req.query?.from || Date.now() - 7 * 864e5);
  const to = new Date(req.query?.to || Date.now() + 30 * 864e5);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return res.status(400).json({ error: 'bad range' });
  const key = `${from.toISOString().slice(0, 13)}|${to.toISOString().slice(0, 13)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return res.status(200).json({ configured: true, cached: true, events: hit.data });
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    const meRes = await fetch(`${CALENDLY_BASE}/users/me`, { headers });
    if (!meRes.ok) return res.status(502).json({ configured: true, error: 'Calendly rejected the token', events: [] });
    const { resource: user } = await meRes.json();
    const params = new URLSearchParams({ user: user.uri, status: 'active', sort: 'start_time:asc', min_start_time: from.toISOString(), max_start_time: to.toISOString(), count: '100' });
    const evRes = await fetch(`${CALENDLY_BASE}/scheduled_events?${params}`, { headers });
    if (!evRes.ok) return res.status(502).json({ configured: true, error: 'Could not read Calendly events', events: [] });
    const { collection = [] } = await evRes.json();
    const events = await Promise.all(collection.map(async (ev) => {
      let inv = null;
      try { const r = await fetch(`${CALENDLY_BASE}/scheduled_events/${ev.uri.split('/').pop()}/invitees?count=1`, { headers }); if (r.ok) inv = (await r.json()).collection?.[0] || null; } catch { /* keep going */ }
      return { uri: ev.uri, at: ev.start_time, end: ev.end_time, name: inv?.name || '', email: inv?.email || '', phone: phoneOf(inv), eventType: ev.name || '', join: ev.location?.join_url || ev.location?.location || '' };
    }));
    cache.set(key, { at: Date.now(), data: events });
    return res.status(200).json({ configured: true, cached: false, events });
  } catch (e) {
    return res.status(502).json({ configured: true, error: 'Calendly request failed', events: [] });
  }
}