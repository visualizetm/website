import { ObjectId } from 'mongodb';
import { adminOrigin } from './_lib/config.js';
import { portalPath, portalLogo, portalFirstName, CLIENT_APP_BASE } from './_lib/portalModules.js';
import { getDb } from './_lib/mongo.js';
import { route } from './_lib/handler.js';
import { rateKey, rateState, rateHit, rateTake } from './_lib/limit.js';
import { safeUrl } from './_lib/url.js';
import { sendPush } from './_lib/notify.js';
import { SUGGESTION_KIND_IDS, SUGGESTION_GOAL_IDS } from './_semantics.js';
import { zoneDayKey, zoneMonthKey, zoneDateAt, keyAddDays } from './_lib/zone.js';
import { toggleClientPush, appBase } from './_lib/clientDevices.js';
import { monthApprovedPush, plannerOpen } from './_lib/plannerPush.js';
import { accountLead } from './_lib/portalAccount.js';
import { staleReview, weekOf } from './_lib/portalNeeds.js';
import { addTask, allTasks, setTaskDone } from './_lib/taskRules.js';
import { writeLists } from './_lib/listWrite.js';
import { sessionLead, signInFirst } from './_lib/clientSession.js';
import { slidesOf } from './_lib/slides.js';
import { testStamp } from './_lib/testClient.js';

/* The Content Planner's public endpoint (planner prompt 1, part 3). The one
 * new function this feature adds, taking the count from 9 to 10.
 *
 * The client app (client app job): the lead comes from the vz_client cookie (api/_lib/clientSession.js), never from a
 * token in the request. No valid session is 401 { error: 'sign in' }; a token on its own reads nothing. The planner token
 * only opens the code door (api/_routes/app-public.js) and still keys this door's per client limiters.
 *
 *   GET  /api/planner?month=YYYY-MM[&biz=][&post=]
 *        The client's own month: who they are, and every live post in it.
 *        Month defaults to the current one in New York. A month with nothing
 *        in it is an empty posts array, not a 404. Beside the month, two lists
 *        that do not stop at its edge, whole posts through the same whitelist:
 *        waiting, every post in review in any month, soonest first (the review
 *        queue's own rule, src/lib/plannerView.js reviewQueue); near, every
 *        post from Monday of this New York week through 45 days on, and on a
 *        Monday the week before it too, because a client west of New York is
 *        still in it. ?post=<id> with no month answers the month that post is
 *        in, so a push opens on the right one; an id that is not theirs is
 *        simply today's month.
 *
 *   POST /api/planner   { postId, action, note[, biz] }
 *        action 'approve'        review -> approved (a post or an ad)
 *        action 'request-change' review -> making, with their note and an optional reason
 *                                (photo, words, date, other; anything else is dropped)
 *        action 'posted'         an approved post (kind post) -> posted, postedBy client,
 *                                and a push to Rob (category client) that never names the caption
 *        Every decision (approve, request-change, posted) stamps decidedAt (Planner v2). The status it needs is in the write's
 *        own filter, so of two decisions sent at once the first stands and the other is told it is not waiting any more.
 *        action 'push_on' | 'push_off'  this device for the client's pushes (api/_lib/clientDevices.js, the portal's own door,
 *                                ten a day per token under the planner's key). The device is the person's, so it always sits on
 *                                the account's home lead, whichever business they are looking at
 *        action 'alerts'         { alerts: { review, today, ideas } }, booleans only: which pushes they want
 *        action 'suggest'        { kind, subject, goal, details, preferredDate, link, photos }
 *                                writes a suggestion (the Ideas tab), one every 20 seconds and
 *                                15 a day per token, every field capped, photos only on our own
 *                                Cloudinary cloud, the link through safeUrl; pushes Rob a
 *                                notification when the Client ideas toggle is on and adds a
 *                                "New idea" task to the client's Ideas checklist
 *
 * One client, several businesses (docs/PORTAL-DESIGN.md, "The builder"): biz, in the query or the body, names one of the
 * businesses on the signed in account, through accountLead (api/_lib/portalAccount.js) and nothing else. No biz is the home
 * lead, as always. The query wins over the body, and an empty one there says nothing, so the body's still counts. It is
 * resolved before any planner is looked at, so a home with no planner of its own still opens a linked business's. Every read,
 * write and limiter below then belongs to that business and never to the home.
 *
 * The session is the credential, so the rules around it are the security
 * model:
 *
 *   - No session, a forged or expired cookie, and a cookie from before the
 *     code was reset all answer the same 401 { error: 'sign in' }. A signed in
 *     client whose planner is switched off (or never had one) is the same
 *     404 { error: 'not found' } as before, and so is a biz that is hidden,
 *     somebody else's, not an id at all, or whose planner is off, deleted or
 *     switched off on its portal: one body, before anything is read or
 *     counted for it.
 *   - A postId that belongs to somebody else is the same 404. That is the
 *     check that stops a client with a perfectly valid token from touching
 *     another client's posts, or one of their businesses' from another's.
 *   - Nothing else is writable. There is no path through this file that
 *     creates, deletes, reschedules, or rewrites a post, or that answers any
 *     lead field beyond the ones in the response whitelist (publicClient).
 *     A post in none of their lists (deleted or archived) is the 404 too.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ACTIONS_PER_HOUR = 30;
const SUGGEST_GAP_MS = 20 * 1000;
const SUGGESTS_PER_DAY = 15;
/* Photos on a suggestion must be https on our own Cloudinary cloud. The cloud name is the same variable the browser
 * build uses (Vercel exposes it at runtime too); with it unset, the host alone is required. */
const cloudName = () => String(process.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const ownPhoto = (u) => { const v = safeUrl(u, 600); const cloud = cloudName(); if (!/^https:\/\/res\.cloudinary\.com\//i.test(v)) return ''; if (cloud && !v.startsWith(`https://res.cloudinary.com/${cloud}/`)) return ''; return v; };
const dateStr = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '').trim()) ? String(v).trim() : '');
const VIEW_STAMP_EVERY = HOUR; // lastViewedAt is a "they looked today" signal, not an access log

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "the Dec 16 post", or "a post" with no date: a push names the day, never the caption. */
const postedLabel = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? `the ${MONTHS[Number(m[2]) - 1]} ${Number(m[3])} post` : 'a post'; };
const notFound = (res) => res.status(404).json({ error: 'not found' });
const monthStr = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v ?? '').trim()) ? String(v).trim() : '');
const tokenStr = (v) => {
  const t = String(v ?? '').trim();
  return /^[A-Za-z0-9_-]{16,64}$/.test(t) ? t : '';
};
/* The month it is where Rob and his clients are, not on the server: at 8 PM on the 31st in New York it is already the 1st in UTC. */
const thisMonth = (now = Date.now()) => zoneMonthKey(now);

/* Per token, through the shared limiter (api/_lib/limit.js): a rolling
 * hour of stamps in the settings collection under rate:planner:<sha256 of
 * the token>, so the token itself is written nowhere but the lead. */

/* The lead behind a token, or null. The projection is the second half of the
 * whitelist: the fields this file is allowed to see are the only ones it
 * ever loads, so a future edit cannot leak something by accident. */
const PROJECTION = { isTest: 1, deleted: 1, business: 1, askFor: 1, 'showcase.displayName': 1, 'showcase.brand.logo': 1, 'showcase.logoUrl': 1, 'planner.enabled': 1, 'planner.token': 1, 'planner.welcome': 1, 'planner.postsPerMonth': 1, 'planner.lastViewedAt': 1, 'planner.alerts': 1, 'planner.approvedMonths': 1, checklists: 1,
  /* Named one by one, never `portal`: a parent beside its own child is a path collision and the whole read fails. */
  'portal.token': 1, 'portal.homeId': 1, 'portal.shown': 1, 'portal.modules.planner': 1 };
/** The business `biz` names on this account with its planner open to the client, or null (the one 404). Anything but a string is
 *  refused here: a list of one id would otherwise read as that id once it is cast. */
async function businessFor(db, home, biz) {
  if (biz !== undefined && biz !== null && typeof biz !== 'string') return null;
  const lead = await accountLead(db, home, biz, PROJECTION);
  return lead && lead.deleted !== true && tokenStr(lead.planner?.token) && plannerOpen(lead) ? lead : null;
}
/** Who is asking and about which business: { signIn: true } without a session, null for the 404, else the account's home lead
 *  (the devices) and the lead everything else runs on. */
async function clientFor(db, req) {
  const home = await sessionLead(db, req, PROJECTION);
  if (!home) return { signIn: true };
  if (home.deleted === true) return null;
  const asked = req.query?.biz;
  const lead = await businessFor(db, home, asked === undefined || asked === '' ? req.body?.biz : asked);
  return lead ? { home, lead } : null;
}

/** Exactly the fields a client may see about themselves. firstName is the first word of the contact (askFor, the field the CRM shows as the
 * person), never the business; logoUrl is the showcase logo through safeUrl (Planner v2). */
const publicClient = (lead) => ({
  displayName: lead.showcase?.displayName || lead.business || '',
  welcome: lead.planner?.welcome || '',
  postsPerMonth: Number(lead.planner?.postsPerMonth) || 8,
  logoUrl: safeUrl(portalLogo(lead), 600),
  firstName: portalFirstName(lead),
  alerts: alertsOf(lead),
});
/** The three pushes a client can switch (Planner v2, part 3), all on until they say otherwise. */
export const ALERT_KEYS = ['review', 'today', 'ideas'];
export const alertsOf = (lead) => { const a = lead?.planner?.alerts || {}; return { review: a.review !== false, today: a.today !== false, ideas: a.ideas !== false }; };
const CHANGE_REASONS = ['photo', 'words', 'date', 'other'];
/** The newest earlier version of a post (Planner v2), or null: what the client sees as the first draft. */
const previousOf = (p) => {
  const v = Array.isArray(p.versions) && p.versions.length ? p.versions[p.versions.length - 1] : null;
  return v && typeof v === 'object' ? { imageUrl: v.imageUrl || '', slides: publicSlides(v), caption: v.caption || '', note: v.note || '' } : null;
};

/** The ad fields a client may see: budget only when Rob chose to show it, results only once any is entered. */
const publicAd = (a) => {
  if (!a || typeof a !== 'object') return null;
  const r = a.results && typeof a.results === 'object' ? a.results : {};
  const hasResults = ['reach', 'clicks', 'messages', 'spend'].some(k => r[k] !== '' && r[k] != null && Number(r[k]) > 0);
  return {
    name: a.name || '', goal: a.goal || 'awareness', audience: a.audience || '', placements: Array.isArray(a.placements) ? a.placements : [],
    buttonText: a.buttonText || '', link: a.link || '', startDate: a.startDate || '', endDate: a.endDate || '',
    ...(a.showBudget && a.budget !== '' && a.budget != null ? { budget: Number(a.budget) || 0 } : {}),
    ...(hasResults ? { results: { reach: Number(r.reach) || 0, clicks: Number(r.clicks) || 0, messages: Number(r.messages) || 0, spend: Number(r.spend) || 0 } } : {}),
  };
};
/** A post's pictures in order (carousel job), through slidesOf: a legacy post is one slide, a post with no picture none. */
const publicSlides = (p) => slidesOf(p).map(x => ({ url: String(x?.url || ''), alt: String(x?.alt || '') })).filter(x => x.url);
/** Exactly the fields a client may see about one post (or ad). */
const publicPost = (p) => ({
  id: String(p._id),
  kind: p.kind === 'ad' ? 'ad' : 'post',
  date: p.date || '',
  time: p.time || '',
  /* An array, always: a post written before this existed carries a single
   * `platform` string and comes back as a one item list. */
  platforms: (Array.isArray(p.platforms) && p.platforms.length) ? p.platforms : [p.platform || 'instagram'],
  format: p.format === 'story' ? 'story' : p.format === 'video' ? 'video' : 'portrait',
  hashtags: p.hashtags || '',
  imageUrl: p.imageUrl || '',
  slides: publicSlides(p),
  caption: p.caption || '',
  status: p.status || 'making',
  note: p.note || '',
  clientNote: p.clientNote || '',
  allowDownload: p.allowDownload !== false,
  video: p.format === 'video' ? { url: p.video?.url || '', durationSec: Number(p.video?.durationSec) || 0, poster: p.video?.poster || '', concept: p.concept || '' } : null,
  ad: p.kind === 'ad' ? publicAd(p.ad) : null,
  postedAt: p.postedAt || '',
  postedBy: p.postedBy === 'client' || p.postedBy === 'rob' ? p.postedBy : '',
  changeReason: CHANGE_REASONS.includes(p.changeReason) ? p.changeReason : '',
  previous: previousOf(p),
});
/** Exactly the fields a client may see about one of their own ideas. */
const MADE_STATUSES = ['approved', 'posted', 'live', 'finished'];
/** made: the post the idea became has reached the client's yes or beyond (statusById is the lead's own posts, looked up by id). */
const publicSuggestion = (s, statusById = {}) => ({ id: String(s._id), kind: s.kind || 'post', subject: s.subject || '', goal: s.goal || 'other', status: s.status || 'new', note: s.status === 'declined' ? (s.note || '') : '', createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : '', seen: !!s.seenAt, made: !!(s.postId && MADE_STATUSES.includes(statusById[String(s.postId)])) });

/** When the New idea task is due, as an ISO instant: 9:00 AM New York the day before the preferred date when there is one (and that is still ahead),
 * else 9:00 AM New York two working days from now. Both read the zone helpers (api/_lib/zone.js), never a fixed UTC hour: 13:00Z is 9:00 AM
 * only while daylight time lasts, and from Sunday November 1 it is 8:00 AM. Days are New York days, so an evening after 8 PM there (already
 * tomorrow in UTC) is still today. */
export function suggestionDue(preferredDate, nowMs) {
  const at9 = (key) => new Date(zoneDateAt(key, 9, 0)).toISOString();
  if (preferredDate) { const before = keyAddDays(preferredDate, -1); if (zoneDateAt(before, 9, 0) > nowMs) return at9(before); }
  let key = zoneDayKey(nowMs); let left = 2;
  while (left > 0) { key = keyAddDays(key, 1); const dow = new Date(`${key}T12:00:00Z`).getUTCDay(); if (dow !== 0 && dow !== 6) left--; }
  return at9(key);
}

const NEAR_DAYS = 45;
const isAd = (p) => (p.kind || 'post') === 'ad';
/* The day a post is on and the order the review queue keeps: src/lib/plannerView.js whenOf and byWhen, asserted by
 * planner-endpoint-test. An ad goes by the day it starts; one with no day at all comes last. */
const whenOf = (p) => String((isAd(p) ? p.ad?.startDate || p.date : p.date) || '');
const byWhen = (a, b) => (whenOf(a) || '9999').localeCompare(whenOf(b) || '9999') || String(a.time || '').localeCompare(String(b.time || ''));

/** What GET answers for one client's month, exactly (client app job): the signed in client's read, and Rob's read only
 *  preview (api/_routes/client-app.js, preview: true), which stamps nothing (no lastViewedAt). `lead` is the business the read
 *  is for, already resolved. */
export async function plannerRead(db, lead, month, { preview = false } = {}) {
    const live = { leadId: String(lead._id), deleted: { $ne: true }, archived: { $ne: true } };
    const oldestFirst = { date: 1, order: 1, time: 1 };
    const today = zoneDayKey(Date.now());
    /* The week yesterday was in: this week's Monday on every day but a Monday, when it is still Sunday west of New York. */
    const from = weekOf(keyAddDays(today, -1)).fromKey; const to = keyAddDays(today, NEAR_DAYS);
    const [inMonth, review, around] = await Promise.all([db.collection('posts').find({
      ...live,
      month,
      /* Every live post in the month, `making` included. Hiding those would
       * be tidier for a half-built month, but it would also make a post
       * vanish the moment a client asked for a change on it, which is the
       * one time they are most likely to look again. status is in the
       * response so the page can say what is happening instead. */
    }).sort(oldestFirst).limit(200).toArray(),
    db.collection('posts').find({ ...live, status: 'review' }).sort(oldestFirst).limit(200).toArray(),
    db.collection('posts').find({ ...live, $or: [{ date: { $gte: from, $lte: to } }, { kind: 'ad', 'ad.startDate': { $gte: from, $lte: to } }] }).sort(oldestFirst).limit(200).toArray()]);
    /* A post that waited more than a week past its day leaves their app as one (staleReview): the month, the queue and the days near by. */
    const here = (p) => !staleReview(p, today);
    const posts = inMonth.filter(here);
    const waiting = review.filter(here).sort(byWhen);
    const near = around.filter(p => here(p) && whenOf(p) >= from && whenOf(p) <= to).sort((a, b) => whenOf(a).localeCompare(whenOf(b)));

    /* Stamp that they looked, at most once an hour, so a refresh does not
     * write on every load and the value still answers "have they seen this
     * month yet". Best effort: a failed stamp never fails their read. */
    const last = Date.parse(lead.planner?.lastViewedAt || '') || 0;
    if (!preview && Date.now() - last > VIEW_STAMP_EVERY) {
      try {
        await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { 'planner.lastViewedAt': new Date().toISOString() } });
      } catch { /* their read matters more than the stamp */ }
    }

    const suggestions = await db.collection('suggestions').find({ leadId: String(lead._id), deleted: { $ne: true } }).sort({ createdAt: -1 }).limit(50).toArray();
    /* made (Planner v2): the status of each post an idea became, read only from this lead's own posts. */
    const madeIds = [...new Set(suggestions.map(s => String(s.postId || '')).filter(Boolean))].map(id => { try { return new ObjectId(id); } catch { return null; } }).filter(Boolean);
    const statusById = {};
    if (madeIds.length) {
      const made = await db.collection('posts').find({ _id: { $in: madeIds }, leadId: String(lead._id), deleted: { $ne: true } }).limit(100).toArray();
      for (const p of made) statusById[String(p._id)] = p.status || 'making';
    }
    /* Client portal (prompt 3 fix): the way back to this client's own portal, resolved here, never carried in the URL. */
    return { client: publicClient(lead), month, posts: posts.map(publicPost), waiting: waiting.map(publicPost), near: near.map(publicPost),
      suggestions: suggestions.map(s => publicSuggestion(s, statusById)), back: appBase(lead) ? `${CLIENT_APP_BASE}${appBase(lead)}` : portalPath(lead) }; // back: this business's home on the app host, no token
}
/** The lead a preview reads: the account's home by id, then the same business rule as the door (biz as the request sent it). */
export async function plannerLeadById(db, id, biz) {
  const home = await db.collection('call_leads').findOne({ _id: id, deleted: { $ne: true } }, { projection: PROJECTION });
  return home ? businessFor(db, home, biz) : null;
}
/** The month a read answers: the one asked for; else, with ?post=, the month that post of this business is in; else this one. */
export async function plannerMonth(db, lead, query) {
  const asked = monthStr(query?.month);
  if (asked) return asked;
  if (typeof query?.post === 'string' && /^[a-f0-9]{24}$/i.test(query.post)) {
    const post = await db.collection('posts').findOne({ _id: new ObjectId(query.post), leadId: String(lead._id), deleted: { $ne: true }, archived: { $ne: true } }, { projection: { month: 1 } });
    if (monthStr(post?.month)) return monthStr(post.month);
  }
  return thisMonth();
}

async function handler(req, res) {
  // A client's month is theirs: never a shared cache, never the back-forward cache with the token in the URL.
  res.setHeader('Cache-Control', 'no-store');
  const db = await getDb();
  const who = await clientFor(db, req);
  if (who?.signIn) return signInFirst(res);
  if (!who) return notFound(res);
  const { home, lead } = who; // the lead is the business; the home lead is only ever the devices
  const token = lead.planner.token; // the limiter keys: this business's own, so two businesses never share one

  if (req.method === 'GET') return res.status(200).json(await plannerRead(db, lead, await plannerMonth(db, lead, req.query)));

  if (req.method === 'POST') {
    const key = rateKey('planner', token);
    const limit = await rateState(db, key, { max: ACTIONS_PER_HOUR, windowMs: HOUR });
    if (limit.exceeded) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      return res.status(429).json({ error: 'That is a lot of changes in one hour. Give it a little while and try again.' });
    }
    await rateHit(db, key, limit.hits);

    const { postId, action } = req.body || {};

    /* This device for their pushes (Planner v2): the portal's own toggle, shared, under the planner's limiter key. The row is
     * upserted by its endpoint, so it is written on the home lead whichever business this is, or turning alerts on in one business
     * would take the phone away from the others. From a linked business the count goes where the app's own switch keeps it. */
    if (action === 'push_on' || action === 'push_off') return toggleClientPush(db, home, token, req.body || {}, res, { limiter: 'plpsh', field: String(lead._id) === String(home._id) ? 'planner' : 'portal' });

    /* Which pushes they want: { alerts: { review, today, ideas } }, booleans only. Any other key or value is a 400 and nothing is written. */
    if (action === 'alerts') {
      const a = req.body?.alerts;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return res.status(400).json({ error: 'alerts required' });
      const keys = Object.keys(a);
      if (!keys.length || keys.some(k => !ALERT_KEYS.includes(k) || typeof a[k] !== 'boolean')) return res.status(400).json({ error: 'alerts are on or off' });
      const set = Object.fromEntries(keys.map(k => [`planner.alerts.${k}`, a[k]]));
      await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { ...set, updatedAt: new Date() } });
      return res.status(200).json({ ok: true, alerts: alertsOf({ planner: { alerts: { ...(lead.planner?.alerts || {}), ...a } } }) });
    }

    /* An idea (the Ideas tab). Its own two limiters: one every 20 seconds, 15 a day. Plain text in, plain text out. */
    if (action === 'suggest') {
      const b = req.body || {};
      const subject = String(b.subject ?? '').trim().slice(0, 120);
      if (!subject) return res.status(400).json({ error: 'Say what it is about and I can make it.' });
      /* Taken before it is saved, by the database itself, so ideas sent at the same moment are held to one as well. A full day is looked at
       * first: it answers tomorrow, and does not start the twenty seconds. */
      const day = await rateState(db, rateKey('suggest-day', token), { max: SUGGESTS_PER_DAY, windowMs: DAY });
      const gap = day.exceeded ? { ok: true, retryAfter: 0 } : await rateTake(db, rateKey('suggest-gap', token), { max: 1, windowMs: SUGGEST_GAP_MS });
      if (day.exceeded || !gap.ok) {
        res.setHeader('Retry-After', String(Math.max(gap.retryAfter, day.retryAfter)));
        return res.status(429).json({ error: gap.ok ? 'That is a lot of ideas for one day. Send the rest tomorrow.' : 'Give it a moment, then send the next one.' });
      }
      await rateTake(db, rateKey('suggest-day', token), { max: SUGGESTS_PER_DAY, windowMs: DAY });
      const doc = {
        leadId: String(lead._id),
        kind: SUGGESTION_KIND_IDS.includes(b.kind) ? b.kind : 'post',
        subject,
        goal: SUGGESTION_GOAL_IDS.includes(b.goal) ? b.goal : 'other',
        details: String(b.details ?? '').trim().slice(0, 1000),
        preferredDate: dateStr(b.preferredDate),
        link: safeUrl(b.link, 600),
        photos: (Array.isArray(b.photos) ? b.photos : []).map(ownPhoto).filter(Boolean).slice(0, 3),
        status: 'new', postId: '', note: '', seenAt: '',
        ...await testStamp(db, lead._id), createdAt: new Date(), updatedAt: new Date(),
      };
      const r = await db.collection('suggestions').insertOne(doc);
      /* Rob's side of it, best effort: the "New idea" task (due in two working days, or the day before the preferred date) and the push. */
      try {
        const due = suggestionDue(doc.preferredDate, Date.now());
        await writeLists(db.collection('call_leads'), lead._id, (doc) => ({ $set: { checklists: addTask(doc.checklists || [], (doc.checklists || []).find(l => l.name === 'Ideas')?.id || '', { text: `New idea: ${subject}`, due, source: 'suggestion', suggestionId: String(r.insertedId), listName: 'Ideas' }), updatedAt: new Date() } }), { first: lead });
      } catch { /* the idea is saved; the task is a convenience */ }
      try {
        const notif = await db.collection('settings').findOne({ _id: 'notifications' });
        if (notif?.reminders?.ideas !== false) {
          const base = adminOrigin();
          await sendPush(db, { title: `New idea from ${lead.showcase?.displayName || lead.business}`, body: `${doc.kind === 'ad' ? 'An ad' : doc.kind === 'video' ? 'A video' : 'A post'}: ${subject}`, url: `${base}/clients/${lead._id}/planner?ideas=1`, category: 'client', test: lead.isTest === true });
        }
      } catch { /* a push that fails never fails their idea */ }
      return res.status(200).json({ ok: true, suggestion: publicSuggestion({ ...doc, _id: r.insertedId }) });
    }

    let _id = null;
    try { _id = new ObjectId(String(postId)); } catch { return notFound(res); }

    /* leadId is part of the query, not checked afterwards: a post that is
     * not theirs is simply not found, which is the same answer a made up id
     * gets. */
    const post = await db.collection('posts').findOne({ _id, leadId: String(lead._id), deleted: { $ne: true }, archived: { $ne: true } });
    if (!post) return notFound(res);
    const stale = () => res.status(409).json({ error: 'That post is not waiting for approval any more.' });

    if (action === 'approve') {
      if (post.status !== 'review') return stale();
      const at = new Date().toISOString();
      const took = await db.collection('posts').updateOne({ _id, leadId: String(lead._id), status: 'review' }, { $set: { status: 'approved', approvedAt: at, decidedAt: at, updatedAt: new Date() } });
      if (!took.matchedCount) return stale();
      /* The whole month approved (Planner v2, part 3): Rob's one push, once per month, best effort. */
      try { await monthApprovedPush(db, lead, post.month); } catch { /* the approval is saved */ }
      return res.status(200).json({ ok: true, status: 'approved' });
    }

    if (action === 'request-change') {
      if (post.status !== 'review') return stale();
      const note = String(req.body?.note ?? '').trim().slice(0, 500);
      if (!note) return res.status(400).json({ error: 'Tell me what to change and I will redo it.' });
      const at = new Date().toISOString();
      const set = { status: 'making', clientNote: note, clientNoteAt: at, decidedAt: at, updatedAt: new Date() };
      /* The reason (Planner v2) is one of four words; anything else is dropped, never an error, and never left over from an older request. */
      set.changeReason = CHANGE_REASONS.includes(req.body?.reason) ? req.body.reason : '';
      const took = await db.collection('posts').updateOne({ _id, leadId: String(lead._id), status: 'review' }, { $set: set });
      if (!took.matchedCount) return stale();
      return res.status(200).json({ ok: true, status: 'making' });
    }

    /* I posted it (Planner v2): only an approved post of kind post. An ad, a post still in review, anything else is the same 404 a
     * made up id gets, so the door says nothing about the post it refused. */
    if (action === 'posted') {
      if ((post.kind || 'post') !== 'post' || post.status !== 'approved') return notFound(res);
      const at = new Date().toISOString();
      const took = await db.collection('posts').updateOne({ _id, leadId: String(lead._id), status: 'approved' }, { $set: { status: 'posted', postedAt: at, postedBy: 'client', decidedAt: at, updatedAt: new Date() } });
      if (!took.matchedCount) return notFound(res);
      /* Rob's push, best effort, category client (his switch in Settings decides). It names the date, never the caption. */
      try {
        const base = adminOrigin();
        await sendPush(db, { title: `${lead.showcase?.displayName || lead.business} posted ${postedLabel(post.date)}`, body: 'Marked it posted from the planner.', url: `${base}/clients/${lead._id}/planner`, category: 'client', test: lead.isTest === true, tag: `planner-posted-${String(_id)}` });
      } catch { /* the post is marked; the push is a convenience */ }
      /* The loop into Next up (Planner v2, part 3): an open task written for this post (it carries the post's id) completes through the
         shared task rules. No task carries one today, and with none nothing is written. */
      try {
        await writeLists(db.collection('call_leads'), lead._id, (doc) => {
          const open = allTasks(doc).filter(t => !t.done && String(t.postId || '') === String(_id));
          return open.length ? { $set: { checklists: open.reduce((lists, t) => setTaskDone(lists, t.id, true, Date.now()), doc.checklists), updatedAt: new Date() } } : { stop: 'none' };
        }, { first: lead });
      } catch { /* the post is marked; the task is a convenience */ }
      return res.status(200).json({ ok: true, status: 'posted' });
    }

    return res.status(400).json({ error: 'unknown action' });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method not allowed' });
}

export default route(handler, { methods: ['GET', 'POST'], admin: false, maxBody: 16 * 1024 });
