import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { getDb } from '../_lib/mongo.js';
import { route } from '../_lib/handler.js';
import { rateKey, rateState, rateHit, rateClear } from '../_lib/limit.js';
import { sessionSecret, meetingLink, adminOrigin } from '../_lib/config.js';
import { money } from '../_lib/pricing.js';
import { zoneDayKey, zoneDateAt } from '../_lib/zone.js';
import { addTask, normalizeChecklists } from '../_lib/taskRules.js';
import { sendPush } from '../_lib/notify.js';
import { nextMeetingOf, soonestMeeting } from '../_lib/meetings.js';
import { PORTAL_MODULE_IDS, portalStateOf, portalModuleOf, portalCards, portalClient, unseenPayment, reorderPicks, REORDER_MAX_QTY, SITE_CHANGE_MAX, SITE_CHANGE_PLANS, SITE_CHANGES_KEPT, activeRetainer, clientProjects, isWebProject, siteChangesOf, approvalsDone, tourHas } from '../_lib/portalModules.js';
import { safeUrl } from '../_lib/url.js';
import { toggleClientPush } from '../_lib/clientDevices.js';
import { sessionLead, signInFirst } from '../_lib/clientSession.js';
import { openTimes, slotBusyNow } from '../_lib/openTimes.js';
import { teamDoc } from '../_lib/team.js';
import { whenLine } from '../_lib/booking.js';
import { reviewLeadFor, submitReview } from './review-public.js';
import { formView, formsHome, saveDraft, submitForm, sendIsOut, replyToRequest, portalChangeRow, firstNameOf, idOf as formIdOf, formOpenToClient, openFormsOf } from '../_lib/forms.js';
import { accountLead, shownBusinesses, needsOf, ownTasksOpen, ownNeeds, projectNow, accountRead, blockData, holdsClientItem, clientTick, CHECK, tasksOf, hidesRob, MAX_BUSINESSES } from '../_lib/portalAccount.js';
import { TOUR_STEPS, sanitizeTour, tourPlan, tourRead } from '../_lib/portalTour.js';
import { layoutOf, lookOf } from '../_lib/portalBlocks.js';
import { shareOp, shareView, shareable } from '../_lib/formShare.js';
import { nextActionFor, resolveNextAction } from '../_lib/nextAction.js';
import { writeLists, notSaved } from '../_lib/listWrite.js';
import { testStamp } from '../_lib/testClient.js';

/* The client portal's public endpoint (client portal, prompt 1), served by
 * route from the existing public function: vercel.json rewrites /api/portal
 * to /api/showcase?r=portal and api/showcase.js hands the request here, the
 * ride the planner, the concepts and the review link take.
 *
 * The client app (client app job): the lead comes from the vz_client cookie (api/_lib/clientSession.js), never from a
 * token in the request. No valid session is 401 { error: 'sign in' }; a token on its own reads nothing. A signed in session
 * counts as unlocked for the sensitive cards (the code is stronger than the old PIN). The portal token only opens the code
 * door (api/_routes/app-public.js) and still keys this door's per client limiters.
 *
 *   GET  /api/portal
 *        Exactly { client: { firstName, business, logoUrl, brandHex },
 *        cards: [...] }: the cards the registry resolves for this client
 *        (api/_lib/portalModules.js), each stripped to its module's fields.
 *        A sensitive card comes locked unless `unlock` verifies. Counts a
 *        view at most once an hour per token (rate:pview).
 *   POST /api/portal   { action: 'pin', pin }
 *        Checks the four digits against the stored hash, five tries per
 *        fifteen minutes per token (rate:ppin), and answers { unlock }, a
 *        signed token the device keeps for thirty days and sends back as
 *        ?unlock= on GET. A client without a PIN answers { unlock: '' }.
 *
 * No session, a forged or expired cookie and one from before a Reset code are the same 401; a signed in client with no
 * portal (or a deleted record) is the same 404 body as before. The
 * page never receives a raw record: only what portalCards and portalClient
 * hand over leaves this file. */

const HOUR = 60 * 60 * 1000;
const UNLOCK_DAYS = 30;
const PIN_TRIES = 5;
const PIN_WINDOW = 15 * 60 * 1000;
const APPROVE_MAX = 20;
const APPROVE_WINDOW = 60 * 60 * 1000;
const REORDER_MAX = 5;
const SITE_MAX = 10;
const ACTIVITY_KEPT = 50; // the activity ring: views and taps per card, no PII (the CRM's Last 7 days)
const TAP_MAX = 120;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MESSAGE_MAX = 1000; // a message to Rob, 1 to 1000 characters (portal revamp)
export const MESSAGES_KEPT = 50; // portal.messages keeps the last fifty
const MESSAGE_RATE = 20; // a day per client (rate:pmsg)
const CALL_RATE = 5; // call requests a day per client (rate:pcall)
const TIMES_RATE = 60; // open time reads an hour per client (rate:ptimes)
const TOUR_RATE = 120; // walkthrough steps an hour per client (rate:ptour)
const notFound = (res) => res.status(404).json({ error: 'not found' });
const tokenStr = (v) => { const t = String(v ?? '').trim(); return /^[A-Za-z0-9_-]{16,64}$/.test(t) ? t : ''; };
/* The second half of the whitelist: what resolve may read at all (prompt 2 adds the money, project and brand fields). */
const PROJECTION = { business: 1, isTest: 1, askFor: 1, 'showcase.displayName': 1, 'showcase.logoUrl': 1, 'showcase.brand.logo': 1, 'showcase.published': 1, 'showcase.slug': 1, brand: 1, portal: 1, retainer: 1, checklists: 1, 'planner.enabled': 1, 'planner.token': 1, 'reviews.visualize.token': 1, 'reviews.nfcCard': 1, 'reviews.googleLink': 1, 'reviews.baseline': 1, 'reviews.latest': 1, 'reviews.testimonials.status': 1, 'reviews.testimonials.published': 1, 'links.website': 1, 'showcase.website.url': 1 };
const POST_PROJECTION = { leadId: 1, date: 1, kind: 1, status: 1, deleted: 1, archived: 1, reviewAt: 1, 'ad.startDate': 1 };
const NEED_FORM_PROJECTION = { title: 1, status: 1, sentAt: 1, dueAt: 1, estimateMin: 1, kind: 1, fields: 1 };
const ORDER_PROJECTION = { leadId: 1, status: 1, items: 1 };
const SET_PROJECTION = { leadId: 1, title: 1, round: 1, status: 1, archived: 1, deleted: 1, token: 1, approvedDirectionId: 1, updatedAt: 1, directions: 1 };
const PROJECT_PROJECTION = { leadId: 1, name: 1, kind: 1, packageId: 1, stage: 1, stages: 1, archived: 1, createdAt: 1, invoices: 1, schedule: 1, plan: 1, deliveredAt: 1, revisions: 1, deliverables: 1, links: 1, checklists: 1, stageNotes: 1 };
/* The PIN hash, the same salt and digest as api/_routes/call-leads.js hashPin. */
const hashPin = (pin) => createHash('sha256').update(`${sessionSecret()}:${pin}`).digest('base64url');
const hmac = (v) => createHmac('sha256', sessionSecret()).update(String(v)).digest('base64url');
/** An unlock token: the portal token and an expiry, signed; worthless after a regenerate because the token changes. */
const mintUnlock = (token) => { const exp = String(Date.now() + UNLOCK_DAYS * 86400000); return `${exp}.${hmac(`${token}:${exp}`)}`; };

/** The signed in client's lead, { signIn: true } without a session, or null when they have no portal (the 404). */
async function clientFor(db, req) {
  const lead = await sessionLead(db, req, PROJECTION);
  if (!lead) return { signIn: true };
  return tokenStr(lead.portal?.token) && lead.deleted !== true ? lead : null;
}

/** Every post that may need them in one business: waiting for their yes, whatever its month, or approved for today. The one read
 *  behind the list, Main's counts and the posts card, so a busy planner cannot push an old waiting post past a limit in one of them and
 *  not in the others. Whether the planner is on, and which of these still count, is needsOf's question and the card's. */
const waitingPosts = (db, lead) => db.collection('posts').find({ leadId: String(lead._id), deleted: { $ne: true }, $or: [{ status: 'review' }, { status: 'approved', date: zoneDayKey(Date.now()) }] }).project(POST_PROJECTION).limit(400).toArray();
/** What waits on them in one business (portal next): the open forms and asks with how far they are, their waiting posts, and
 *  everything needsOf reads off the record. One list for that business's Home, for Main and for the counts. waiting is
 *  waitingPosts, when the caller has it already. */
async function needsFor(db, lead, { projects, settings, waiting = null }) {
  const forms = await openFormsOf(db, lead, { answered: false, projection: NEED_FORM_PROJECTION }); // inline forms job: a placed draft is on Needs you too
  const [drafts, mine] = await Promise.all([
    forms.length ? db.collection('form_responses').find({ leadId: String(lead._id), draft: true, formId: { $in: forms.map(f => String(f._id)) } }).project({ formId: 1, answers: 1 }).toArray() : [],
    waiting || waitingPosts(db, lead),
  ]);
  return needsOf(lead, { projects, settings, forms, drafts, posts: mine });
}

/** What GET answers for one client, exactly (client app job): the signed in client's read, and Rob's read only preview
 *  (api/_routes/client-app.js, preview: true), which stamps nothing: no view, no activity, no paid thanks moved. */
export async function portalRead(db, lead, { preview = false, token = lead.portal?.token, look = false, meeting: given, needs: own = true, home = lead } = {}) {
    const [profile, projects, waiting, others, sets, orders] = await Promise.all([
      db.collection('settings').findOne({ _id: 'profile' }),
      db.collection('projects').find({ leadId: String(lead._id) }).project(PROJECT_PROJECTION).limit(50).toArray(),
      waitingPosts(db, lead),
      db.collection('posts').find({ leadId: String(lead._id), status: { $ne: 'review' }, deleted: { $ne: true } }).project(POST_PROJECTION).sort({ date: -1 }).limit(400).toArray(), // newest first, so the cap only ever drops old ones
      db.collection('concept_sets').find({ leadId: String(lead._id), deleted: { $ne: true } }).project(SET_PROJECTION).limit(40).toArray(),
      db.collection('orders').find({ leadId: String(lead._id), archived: { $ne: true } }).project(ORDER_PROJECTION).limit(100).toArray(),
    ]);
    /* Prompt 3: what the token page cards read, beside the records: this client's posts and concept sets, today's key in the studio's
     * zone, and the next Calendly call under their email (read apart, so the record resolve sees never carries the email). */
    /* Portal fixes M1: the next meeting is one rule, nextMeetingOf (the CRM's own meeting, else Calendly by email, the sooner
     * wins); the Main portal passes the soonest across its businesses instead. */
    const meeting = given !== undefined ? given : await nextMeetingOf(db, lead);
    const ctx = { posts: [...waiting.filter(p => p.status === 'review'), ...others], sets, orders, todayKey: zoneDayKey(Date.now()), meeting, devices: Number(home.portal?.pushDevices) || 0, bookLive: true }; // devices: the account's, on the home lead. bookLive: the app's Book a call sheet reads the open times through this door
    const key = rateKey('pview', lead.portal?.token ? lead.portal.token : `${token}:${String(lead._id)}`); // a linked business has no token of its own: the home's, with its id
    const st = preview ? { exceeded: true } : await rateState(db, key, { max: 1, windowMs: HOUR });
    if (!st.exceeded) {
      await rateHit(db, key, st.hits);
      await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { 'portal.views': (Number(lead.portal?.views) || 0) + 1, 'portal.lastViewedAt': new Date().toISOString() }, $push: { 'portal.activity': { $each: [{ t: 'view', at: new Date().toISOString() }], $slice: -ACTIVITY_KEPT } } });
    }
    const unlocked = true; // a signed in session counts as unlocked (the client's own code is stronger than the old PIN); Rob's preview sees what they see
    const settings = { profile: profile || {}, meetingLink: meetingLink() };
    /* Prompt 2: a payment landed since the last read (the webhook or Rob marking it): the page thanks them once, and the stamp moves so it never repeats. Server owned. */
    const paidAt = unseenPayment(lead, projects, home.portal?.createdAt);
    if (paidAt && !preview) await db.collection('call_leads').updateOne({ _id: lead._id }, { $set: { 'portal.lastPaidSeenAt': paidAt } });
    /* The portal builder: a layout Rob saved rides along with what its live blocks read (forms, tasks, projects); a lead with no
     * layout answers exactly as before and draws today's four tabs. A business on an account also carries its look. */
    const needs = own ? ownNeeds(await needsFor(db, lead, { projects, settings, waiting })) : null; // Main has the pool instead (account.needs)
    const tasksOpen = own ? ownTasksOpen(lead, projects, needs) : 0; // the small row on Home; no key when their list has nothing open
    /* Things they approved (portal next): every answer they gave, whatever its age, while Approvals is on for them. No key without one. */
    const answers = portalStateOf(lead, 'approvals') === 'off' ? [] : approvalsDone(lead);
    const lay = layoutOf(lead, { check: CHECK });
    const extra = lay.custom ? { layout: { tabs: lay.tabs }, ...(await blockData(db, lead, projects, lay)) } : {};
    if (look || lay.custom) extra.look = lookOf(lead); // a custom layout draws the business header, so it carries the look
    else if (lead.portal?.look?.tipsOn === false) extra.tipsOn = false; // inline forms job: Show tips off reaches today's four tabs too
    return { client: portalClient(lead), cards: portalCards(lead, projects, settings, { unlocked, ctx }), pinned: !!lead.portal?.pin, unlocked, paid: !!paidAt, ...(needs ? { needs } : {}), ...(tasksOpen ? { tasksOpen } : {}), ...(answers.length ? { approvalsDone: answers } : {}), ...extra };
}
/** What GET answers, the client's door and Rob's preview alike: what answerFor reads, and the walkthrough while it is unfinished.
 *  Once it is finished there is no tour key at all, on any device, for any business of the account. */
export async function portalAnswer(db, home, biz, { preview = false } = {}) {
  const answer = await answerFor(db, home, biz, { preview });
  const tour = answer ? await tourOf(db, home) : null;
  return tour ? { ...answer, tour } : answer;
}
/** The walkthrough as they read it: one memory for the account, on the home lead, over its shown businesses. null once finished,
 *  and then nothing is read for it. */
async function tourOf(db, home) {
  if (sanitizeTour(home.portal?.tour)?.finishedAt) return null;
  return tourRead(home.portal?.tour, await tourPlanOf(db, home));
}
/** The walkthrough this account has, as if nobody had begun it: { v, steps, done: ['code'], started: false, on }. What Show me around
 *  again in You reads (?view=tour, and part=tour in my preview), since a finished one leaves no key behind. It stamps nothing. */
async function tourPlanOf(db, home) {
  const businesses = await shownBusinesses(db, home, PROJECTION);
  const projects = await db.collection('projects').find({ leadId: { $in: businesses.map(b => String(b._id)) } }).project(PROJECT_PROJECTION).limit(50 * MAX_BUSINESSES).toArray();
  return tourRead(null, tourPlan(businesses.map(b => ({ id: String(b._id), ...tourHas(b, projects) }))));
}
/** No biz on an account of two or more shown businesses is the Main portal; a biz is that business's own read (accountLead, else
 *  null: the 404); no biz on one business is that business's read. */
async function answerFor(db, home, biz, { preview }) {
  const token = home.portal.token;
  const lead = await accountLead(db, home, biz, PROJECTION);
  if (!lead) return null;
  if (lead !== home || (biz !== undefined && biz !== '')) return portalRead(db, lead, { preview, token, look: true, home });
  const businesses = await shownBusinesses(db, home, PROJECTION);
  if (businesses.length < 2) return portalRead(db, home, { preview, token });
  const profile = await db.collection('settings').findOne({ _id: 'profile' });
  const settings = { profile: profile || {}, meetingLink: meetingLink() };
  const per = await Promise.all(businesses.map(async (b) => {
    const [projects, meeting] = await Promise.all([
      db.collection('projects').find({ leadId: String(b._id) }).project(PROJECT_PROJECTION).limit(50).toArray(),
      portalStateOf(b, 'meetings') === 'off' ? null : nextMeetingOf(db, b),
    ]);
    const look = lookOf(b);
    /* A payment that landed for a linked business is thanked here once, as in the business itself (portalRead does the home's own). */
    const paidAt = b === home ? '' : unseenPayment(b, projects, home.portal?.createdAt);
    if (paidAt && !preview) await db.collection('call_leads').updateOne({ _id: b._id }, { $set: { 'portal.lastPaidSeenAt': paidAt } });
    /* Preview exact job: the first delivered business's review card leads Main (the review module's own resolve, its switch respected). */
    let review = null;
    if (portalStateOf(b, 'review') !== 'off') { try { review = portalModuleOf('review').resolve(b, projects, settings); } catch { review = null; } }
    return { needs: await needsFor(db, b, { projects, settings }), paid: !!paidAt, project: projectNow(b, projects), review: review ? { ...review, biz: String(b._id), short: look.short, initials: look.initials, color: look.color } : null, meeting: meeting ? { meeting, biz: String(b._id), short: look.short, initials: look.initials, color: look.color } : null };
  }));
  const read = await portalRead(db, home, { preview, token, needs: false, meeting: soonestMeeting(per.map(x => x.meeting)) });
  const acc = await accountRead(db, home, businesses, per);
  /* contact feeds Message Rob, book and pay feed the Main portal's buttons (Book a call, Pay), notifications the switches in Alerts; the rest only when a card block shows them. */
  const refs = new Set(['contact', 'book', 'pay', 'meetings', 'notifications', ...acc.main.layout.tabs.flatMap(t => t.blocks.filter(x => x.type === 'card').map(x => x.ref))]);
  return { ...acc, client: read.client, cards: read.cards.filter(c => refs.has(c.id)), paid: read.paid || per.some(x => x.paid) };
}
/** Her Tasks screen's read (portal asks job): { tasks } for one business (accountLead, else null: the 404), the layout's "Show my
 *  tasks to them" applied. The client's door and Rob's preview read it the same way; it stamps nothing. The GET answer itself
 *  keeps its exact keys. */
export async function portalTasks(db, home, biz) {
  const lead = await accountLead(db, home, biz, PROJECTION);
  if (!lead) return null;
  const projects = await db.collection('projects').find({ leadId: String(lead._id) }).project(PROJECT_PROJECTION).limit(50).toArray();
  return { tasks: tasksOf(lead, projects, { showRob: !hidesRob(layoutOf(lead, { check: CHECK })) }) };
}
/* Preview exact job: the parts of her app Rob's preview reads through the admin route (api/_routes/client-app.js), each the same
 * function her door answers with, for the business accountLead resolves, stamping nothing and passing no limiter (admin only).
 *   forms  her form_get {}  (formsHome)
 *   form   her form_get { id }  (formView), the same 404 and 409 through formOf
 *   times  her ?view=times  ({ slots })
 *   tour   her ?view=tour  (the steps she has, as if not begun) */
export async function portalPreviewPart(db, home, biz, part, formId) {
  if (part === 'times') { const open = await openTimes(db, await teamDoc(db), Date.now()); return { status: 200, body: { slots: open.slots.slice(0, 80) } }; }
  const lead = await accountLead(db, home, biz, PROJECTION);
  if (!lead) return { status: 404, body: { error: 'not found' } };
  if (part === 'tour') return { status: 200, body: await tourPlanOf(db, home) };
  if (part === 'forms') return { status: 200, body: await formsHome(db, lead) };
  if (part !== 'form') return { status: 400, body: { error: 'unknown part' } };
  const form = await formOf(db, lead, formId);
  if (!form) return { status: 404, body: { error: 'not found' } };
  if (form === 'closed') return { status: 409, body: { error: 'closed' } };
  const facts = await db.collection('call_leads').findOne({ _id: lead._id }, { projection: FACTS_PROJECTION });
  return { status: 200, body: await formView(db, { ...lead, ...(facts || {}), _id: lead._id }, form) };
}
/** The lead a preview reads: the same projection the door reads, by id, with a portal. */
export async function portalLeadById(db, id) {
  const lead = await db.collection('call_leads').findOne({ _id: id, deleted: { $ne: true } }, { projection: PROJECTION });
  return lead && tokenStr(lead.portal?.token) ? lead : null;
}

export async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const db = await getDb();
  const home = await clientFor(db, req);
  if (home?.signIn) return signInFirst(res);
  if (!home) return notFound(res);
  const token = home.portal.token; // the per client limiter keys and the unlock token: the account's, whichever business is open
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  /* The portal builder: every read and action may name a business (biz) on this account; accountLead resolves it or it is the
   * same 404 as a client with no portal. Every action below then runs on that business's own record. The address wins; an empty
   * ?biz= names nothing, so the body's still counts and a write can never land on the home by a blank. */
  const asked = req.query?.biz;
  const biz = asked === undefined || asked === '' ? (b.biz ?? asked) : asked;

  if (req.method === 'GET') {
    if (req.query?.view === 'times') return times(db, token, res);
    if (req.query?.view === 'tasks') { const t = await portalTasks(db, home, biz); return t ? res.status(200).json(t) : notFound(res); }
    if (req.query?.view === 'tour') return (await accountLead(db, home, biz, PROJECTION)) ? res.status(200).json(await tourPlanOf(db, home)) : notFound(res);
    const answer = await portalAnswer(db, home, biz);
    return answer ? res.status(200).json(answer) : notFound(res);
  }
  /* The walkthrough is the account's, one memory on the home lead: whatever biz says is never read here. */
  if (b.action === 'tour') return tour(db, home, token, b, res);
  const lead = await accountLead(db, home, biz, PROJECTION);
  if (!lead) return notFound(res);

  if (b.action === 'approve') return approve(db, lead, token, b, res);
  if (b.action === 'reorder') return reorder(db, lead, token, b, res);
  if (b.action === 'site_change') return siteChange(db, lead, token, b, res);
  if (b.action === 'push_on' || b.action === 'push_off') return pushToggle(db, home, token, b, res); // her devices belong to the account, the home lead
  if (b.action === 'tap') return tap(db, lead, token, b, res);
  if (b.action === 'message') return message(db, lead, token, b, res);
  if (b.action === 'call_request') return callRequest(db, lead, token, b, res);
  if (b.action === 'review') return review(db, lead, b, res);
  if (b.action === 'form_get' || b.action === 'form_save' || b.action === 'form_submit' || b.action === 'form_reply') return formAction(db, lead, token, b, res);
  if (b.action === 'task_done') return taskDone(db, lead, token, b, res);
  if (b.action === 'task_add') return taskAdd(db, lead, token, b, res);
  if (b.action === 'share_toggle' || b.action === 'share_pin_new' || b.action === 'share_view_pin') return shareAction(db, lead, token, b, res);
  if (b.action !== 'pin') return res.status(400).json({ error: 'unknown action' });
  if (lead !== home) return notFound(res); // the old PIN is the home lead's alone
  if (!lead.portal?.pin) return res.status(200).json({ unlock: '' });
  const key = rateKey('ppin', token);
  const st = await rateState(db, key, { max: PIN_TRIES, windowMs: PIN_WINDOW });
  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); return res.status(429).json({ error: 'That is a few tries. Give it fifteen minutes.' }); }
  const pin = String(b.pin ?? '').trim();
  const a = Buffer.from(/^\d{4}$/.test(pin) ? hashPin(pin) : 'x'); const want = Buffer.from(lead.portal.pin);
  if (a.length !== want.length || !timingSafeEqual(a, want)) { await rateHit(db, key, st.hits); return res.status(401).json({ error: 'That PIN is not it.' }); }
  await rateClear(db, key);
  return res.status(200).json({ unlock: mintUnlock(token) });
}

/* One answer on one approval (prompt 3): { action: 'approve', id, decision: 'approved' | 'changes', note }. The item must be on this
 * token's own record and still pending; twenty answers an hour per token (rate:papp). The answer writes the item, a Next up task on
 * the client due today at five and a push to Rob; the response is the item as the card will show it. The answer and the task are one
 * write over what was read, so two phones at once are one answer: the second finds it answered, with no second task or push. */
const findApproval = (lead, id) => (Array.isArray(lead.portal?.approvals) ? lead.portal.approvals : []).find(a => a && a.id === id) || null;
async function approve(db, lead, token, b, res) {
  const key = rateKey('papp', token);
  const st = await rateState(db, key, { max: APPROVE_MAX, windowMs: APPROVE_WINDOW });
  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); return res.status(429).json({ error: 'That is a lot of answers. Give it an hour.' }); }
  const id = String(b.id || '').trim().slice(0, 40);
  const decision = b.decision === 'approved' ? 'approved' : b.decision === 'changes' ? 'changes' : '';
  const note = String(b.note || '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!id || !decision) return res.status(400).json({ error: 'id and decision required' });
  if (decision === 'changes' && !note) return res.status(400).json({ error: 'say what to change' });
  const item = findApproval(lead, id);
  if (!item) return res.status(404).json({ error: 'not found' });
  if (item.status !== 'pending') return res.status(409).json({ error: 'already answered' });
  await rateHit(db, key, st.hits);
  const now = new Date().toISOString();
  let next = null;
  const business = String(lead.showcase?.displayName || lead.business || 'A client').slice(0, 120);
  const label = String(item.label || 'it').slice(0, 120);
  const text = decision === 'approved' ? `${business} approved ${label}` : `${business} wants changes on ${label}: ${note}`;
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => {
    const mine = findApproval(doc, id);
    if (!mine) return { stop: 404 };
    if (mine.status !== 'pending') return { stop: 409 };
    next = { ...mine, status: decision, note: decision === 'changes' ? note : '', respondedAt: now };
    const lists = portalTask(doc, { text });
    return { $set: { 'portal.approvals': doc.portal.approvals.map(a => (a.id === id ? next : a)), checklists: lists, updatedAt: new Date() } };
  }, { first: lead, also: ['portal.approvals'], projection: { checklists: 1, 'portal.approvals': 1 } });
  if (saved.stop === 404) return res.status(404).json({ error: 'not found' });
  if (saved.stop === 409) return res.status(409).json({ error: 'already answered' });
  if (!saved.ok) return notSaved(res);
  try {
    const base = adminOrigin();
    await sendPush(db, { title: decision === 'approved' ? `${business} approved ${label}` : `${business} wants changes`, body: decision === 'approved' ? 'Signed off from their portal.' : `${label}: ${note}`.slice(0, 200), url: `${base}/clients?open=${String(lead._id)}`, category: 'client', test: lead.isTest === true });
  } catch { /* the answer is stored; a push failure must not undo that */ }
  return res.status(200).json({ ok: true, item: { id: next.id, label: String(next.label).slice(0, 120), status: next.status, note: next.note, respondedAt: next.respondedAt } });
}

/* A print reorder (prompt 4): { action: 'reorder', items: [{ id, qty }], note }. Every id must be one of this client's own picks
 * (recomputed here from their print history), every qty an integer from 1 to 500, the note 600 characters; five a day per token
 * (rate:prdr). It writes one Print Order with status new linked to the client, priced from pricing.js, a Next up task on the client
 * and a push to Rob. No payment here: Rob invoices from the CRM as today. */
async function reorder(db, lead, token, b, res) {
  const key = rateKey('prdr', token);
  const st = await rateState(db, key, { max: REORDER_MAX, windowMs: DAY_MS });
  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); return res.status(429).json({ error: 'That is a few orders for one day. Message me and I will sort it.' }); }
  const [projects, orders, who] = await Promise.all([
    db.collection('projects').find({ leadId: String(lead._id) }).project(PROJECT_PROJECTION).limit(50).toArray(),
    db.collection('orders').find({ leadId: String(lead._id), archived: { $ne: true } }).project(ORDER_PROJECTION).limit(100).toArray(),
    db.collection('call_leads').findOne({ _id: lead._id }, { projection: { email: 1, phone: 1, askFor: 1 } }),
  ]);
  const picks = reorderPicks(lead, projects, orders);
  if (!picks.length) return res.status(404).json({ error: 'not found' });
  const wanted = Array.isArray(b.items) ? b.items.slice(0, 10) : [];
  const items = [];
  for (const w of wanted) {
    const pick = picks.find(p => p.id === String(w?.id || ''));
    const qty = Number(w?.qty);
    if (!pick) return res.status(400).json({ error: 'that is not one of your picks' });
    if (!Number.isInteger(qty) || qty < 1 || qty > REORDER_MAX_QTY) return res.status(400).json({ error: `quantity must be 1 to ${REORDER_MAX_QTY}` });
    if (items.some(i => i.productId === pick.id)) continue;
    items.push({ id: `${Date.now().toString(36)}${items.length}`, productId: pick.id, name: pick.label, label: pick.label, qty, options: {}, artworkLink: '', priceTotal: Math.round(pick.price * qty * 100) / 100, quote: false });
  }
  if (!items.length) return res.status(400).json({ error: 'pick at least one thing' });
  const note = String(b.note || '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\s+/g, ' ').trim().slice(0, 600);
  await rateHit(db, key, st.hits);
  const now = new Date();
  const business = String(lead.showcase?.displayName || lead.business || 'A client').slice(0, 120);
  const subtotal = Math.round(items.reduce((n, i) => n + i.priceTotal, 0) * 100) / 100;
  const order = { source: 'client', status: 'new', leadId: String(lead._id), ...await testStamp(db, lead._id), projectId: '', customer: { name: String(who?.askFor || business).slice(0, 200), email: String(who?.email || '').slice(0, 200), phone: String(who?.phone || '').slice(0, 60) }, items, subtotal, rush: false, dueAt: '', notes: note ? `From their portal: ${note}` : 'From their portal.', paid: null, createdAt: now, updatedAt: now };
  const summary = items.map(i => `${i.qty} x ${i.label}`).join(', ');
  /* The task first: when it does not save there is no order either, so trying again never makes two. */
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => ({ $set: { checklists: portalTask(doc, { text: `Print reorder from ${business}: ${summary}. Send the payment link` }), updatedAt: new Date() } }), { first: lead });
  if (!saved.ok) return notSaved(res);
  const r = await db.collection('orders').insertOne(order);
  try {
    const base = adminOrigin();
    await sendPush(db, { title: `Print reorder from ${business}`, body: `${summary} (${money(subtotal)}). Send the payment link.`, url: `${base}/orders?open=${String(r.insertedId)}`, category: 'client', test: lead.isTest === true });
  } catch { /* the order is stored; a push failure must not undo that */ }
  return res.status(200).json({ ok: true, summary, subtotalText: money(subtotal), line: "Got it. I'll send you a payment link." });
}

/* 64 KB: a form's answers (custom forms job; the caps in formFields.js hold each answer, this holds the request). */
export default route(handler, { methods: ['GET', 'POST'], admin: false, maxBody: 64 * 1024 });

/* A site change (prompt 4): { action: 'site_change', text, image }. Only a client on Site Care or Growth with a website project
 * (the gate recomputed here); the text 1 to 600 characters with tags stripped; the image optional and only on the studio's own
 * Cloudinary cloud; ten a day per token (rate:psite). It writes one task on the client's Portal list ("Site change: <first 60>",
 * the whole text in the note, the image as the link), one line in portal.siteChanges (the last ten) and a push to Rob. */
const cloudName = () => String(process.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const ownImage = (u) => { const v = safeUrl(u, 600); const cloud = cloudName(); if (!/^https:\/\/res\.cloudinary\.com\//i.test(v)) return ''; if (cloud && !v.startsWith(`https://res.cloudinary.com/${cloud}/`)) return ''; return v; };
async function siteChange(db, lead, token, b, res) {
  const key = rateKey('psite', token);
  const st = await rateState(db, key, { max: SITE_MAX, windowMs: DAY_MS });
  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); return res.status(429).json({ error: 'That is a lot of changes for one day. Message me and I will sort it.' }); }
  const projects = await db.collection('projects').find({ leadId: String(lead._id) }).project(PROJECT_PROJECTION).limit(50).toArray();
  const ret = activeRetainer(lead);
  if (!ret || !SITE_CHANGE_PLANS.includes(ret.plan.id) || !clientProjects(lead, projects).some(isWebProject)) return res.status(404).json({ error: 'not found' });
  const text = String(b.text || '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\s+/g, ' ').trim();
  if (!text) return res.status(400).json({ error: 'say what to change' });
  if (text.length > SITE_CHANGE_MAX) return res.status(400).json({ error: `keep it to ${SITE_CHANGE_MAX} characters` });
  const image = b.image ? ownImage(b.image) : '';
  if (b.image && !image) return res.status(400).json({ error: 'that image did not upload' });
  await rateHit(db, key, st.hits);
  const business = String(lead.business || lead.askFor || 'A client').slice(0, 80);
  const taskId = `sc${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const entry = { id: taskId, taskId, text: text.slice(0, 80), image: !!image, at: now };
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => {
    const lists = portalTask(doc, { id: taskId, text: `Site change: ${text.slice(0, 60)}`, note: text.slice(0, 300), url: image });
    const log = [...(Array.isArray(doc.portal?.siteChanges) ? doc.portal.siteChanges : []), entry].slice(-SITE_CHANGES_KEPT);
    return { $set: { checklists: lists, 'portal.siteChanges': log, updatedAt: new Date() } };
  }, { first: lead, also: ['portal.siteChanges'], projection: { checklists: 1, 'portal.siteChanges': 1 } });
  if (!saved.ok) return notSaved(res);
  try {
    const base = adminOrigin();
    await sendPush(db, { title: `Site change from ${business}`, body: `${text.slice(0, 160)}${image ? ' (with a picture)' : ''}`, url: `${base}/clients/${encodeURIComponent(String(lead._id))}/tasks`, category: 'client', test: lead.isTest === true });
  } catch { /* the ask is stored; a push failure must not undo that */ }
  try { await portalChangeRow(db, lead, { text, image, taskId }); } catch { /* the task is the ask; the request row follows it */ }
  const recent = siteChangesOf({ ...lead, checklists: saved.set.checklists, portal: { ...(lead.portal || {}), siteChanges: saved.set['portal.siteChanges'] } });
  return res.status(200).json({ ok: true, recent, line: "Got it. I'll take a look and let you know when it's live." });
}

/* Notifications (prompt 4): { action: 'push_on', subscription } saves this device for this client (role client, the client's
 * id, one row per endpoint); { action: 'push_off', endpoint } removes it, and only this client's own row. Ten a day per token
 * (rate:ppsh). The record keeps the device count (portal.pushDevices, the CRM's bell) and the last subscribe time. */
/* The device toggle lives in api/_lib/clientDevices.js now (Planner v2): the planner's door uses the same one, under its own limiter key. */
function pushToggle(db, lead, token, b, res) {
  return toggleClientPush(db, lead, token, b, res, { limiter: 'ppsh', field: 'portal' });
}

/* A tap (prompt 4): { action: 'tap', card }, the card id only, one event in the ring; a hundred and twenty an hour per token. */
async function tap(db, lead, token, b, res) {
  const cardId = String(b.card || '');
  if (!PORTAL_MODULE_IDS.includes(cardId) && cardId !== 'pin') return res.status(400).json({ error: 'card required' });
  const key = rateKey('ptap', token);
  const st = await rateState(db, key, { max: TAP_MAX, windowMs: 60 * 60 * 1000 });
  if (st.exceeded) return res.status(200).json({ ok: true });
  await rateHit(db, key, st.hits);
  await db.collection('call_leads').updateOne({ _id: lead._id }, { $push: { 'portal.activity': { $each: [{ t: 'tap', card: cardId, at: new Date().toISOString() }], $slice: -ACTIVITY_KEPT } } });
  return res.status(200).json({ ok: true });
}

/* Portal revamp, the three door actions the app's sheets use. Each takes the lead from the session (above) and nothing else,
 * sits behind its own per client limiter, writes with $set (and $push with $slice for the capped list), adds one task on the
 * client's Portal list due today at five, and sends Rob one push in the client category; a push failure never undoes the write. */
const businessOf = (lead) => String(lead.business || lead.askFor || 'A client').slice(0, 80);
const plainText = (v) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
const todayFive = () => new Date(zoneDateAt(zoneDayKey(Date.now()), 17, 0)).toISOString();
const portalTask = (lead, t) => addTask(Array.isArray(lead.checklists) ? lead.checklists : [], (lead.checklists || []).find(l => l.name === 'Portal')?.id || '', { ...t, due: todayFive(), source: 'manual', listName: 'Portal' });
async function pushRob(db, lead, title, body) {
  try { await sendPush(db, { title, body, url: `${adminOrigin()}/clients/${encodeURIComponent(String(lead._id))}/tasks`, category: 'client', test: lead.isTest === true }); } catch { /* the write stands; a push failure must not undo it */ }
}
async function limited(db, name, token, max, windowMs, res, error) {
  const key = rateKey(name, token);
  const st = await rateState(db, key, { max, windowMs });
  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); res.status(429).json({ error }); return null; }
  return () => rateHit(db, key, st.hits);
}

/* Message Rob: { action: 'message', text }, 1 to 1000 characters with tags stripped, twenty a day. Kept in portal.messages (the
 * last fifty, newest last), a task "Reply to <business>" with the text as its note, and a push. */
async function message(db, lead, token, b, res) {
  const text = plainText(b.text);
  if (!text) return res.status(400).json({ error: 'say what you need' });
  if (text.length > MESSAGE_MAX) return res.status(400).json({ error: `keep it to ${MESSAGE_MAX} characters` });
  const hit = await limited(db, 'pmsg', token, MESSAGE_RATE, DAY_MS, res, 'That is a lot of messages for one day. Text me and I will sort it.');
  if (!hit) return undefined;
  await hit();
  const business = businessOf(lead);
  const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const at = new Date().toISOString();
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => {
    const lists = portalTask(doc, { text: `Reply to ${business}`, note: text.slice(0, 300) });
    return { $set: { checklists: lists, updatedAt: new Date() }, $push: { 'portal.messages': { $each: [{ id, text, at }], $slice: -MESSAGES_KEPT } } };
  }, { first: lead });
  if (!saved.ok) return notSaved(res);
  await pushRob(db, lead, `Message from ${business}`, text.slice(0, 160));
  return res.status(200).json({ ok: true, line: "Sent. I'll get back to you." });
}

/* The open times the Book a call sheet offers: { slots } (ISO start times) and nothing else, never a title, a source or whether
 * Google was checked; sixty reads an hour. */
async function times(db, token, res) {
  const hit = await limited(db, 'ptimes', token, TIMES_RATE, HOUR, res, 'Give it a minute and try again.');
  if (!hit) return undefined;
  await hit();
  const open = await openTimes(db, await teamDoc(db), Date.now());
  return res.status(200).json({ slots: open.slots.slice(0, 80) });
}

/* Ask for a call: { action: 'call_request', start }. The start must be one of Rob's open times, checked again here (and free on
 * Google right now, Google unable to say never blocking it); one request at a time, five a day. It stores portal.callRequest
 * { start, at }, a task "Confirm call with <business>" and a push. It never books, never writes Google and never invites: Rob
 * books it from the record (bookMeeting) and the invite stays his tap behind the Invite sheet. */
async function callRequest(db, lead, token, b, res) {
  const atMs = typeof b.start === 'string' ? Date.parse(b.start) : NaN;
  if (!Number.isFinite(atMs)) return res.status(400).json({ error: 'pick a time' });
  const now = Date.now();
  const waits = (doc) => { const had = doc.portal?.callRequest; return !!had?.start && Date.parse(had.start) > now; };
  const asked = () => res.status(409).json({ error: 'You already asked for a time. I will confirm it soon.', pending: true });
  if (waits(lead)) return asked();
  const hit = await limited(db, 'pcall', token, CALL_RATE, DAY_MS, res, 'That is a few asks for one day. Message me and I will sort it.');
  if (!hit) return undefined;
  const start = new Date(atMs).toISOString();
  const open = await openTimes(db, await teamDoc(db), now);
  if (!open.slots.includes(start) || await slotBusyNow(db, atMs) === true) return res.status(409).json({ error: 'That time was just taken. Pick another.', taken: true });
  await hit();
  const business = businessOf(lead);
  const when = whenLine(atMs);
  const taskId = `cr${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  /* Read again here: the open times and Google took a moment, and a tick or a second ask may have landed in it. */
  const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => {
    if (waits(doc)) return { stop: 409 };
    const lists = portalTask(doc, { id: taskId, text: `Confirm call with ${business}`, note: `They asked for ${when}. Book it from their record.` });
    return { $set: { 'portal.callRequest': { start, at: new Date(now).toISOString(), taskId }, checklists: lists, updatedAt: new Date() } };
  }, { projection: { checklists: 1, 'portal.callRequest': 1 } });
  if (saved.stop === 409) return asked();
  if (!saved.ok) return notSaved(res);
  await pushRob(db, lead, `${business} asked for a call`, `${when}. Book it or pick another time.`);
  return res.status(200).json({ ok: true, request: start, line: 'Asked. I confirm it, then Google emails you the invite with the Meet link.' });
}

/* How did I do?: { action: 'review', rating, text, consent }. The review link's own submit (api/_routes/review-public.js,
 * submitReview): the same honeypot, rating, length, consent gate and limiters keyed by the client's review token, on the record
 * read through that door's own projection. No review link on the record is the 404 the card already hides behind. The name is
 * the contact's, the business the record's. */
async function review(db, lead, b, res) {
  const rtoken = tokenStr(lead.reviews?.visualize?.token);
  const full = rtoken ? await reviewLeadFor(db, rtoken) : null;
  if (!full || String(full._id) !== String(lead._id)) return notFound(res);
  const name = String(full.askFor || '').trim().split(/[\s,]+/)[0] || businessOf(full);
  return submitReview(db, full, rtoken, { rating: b.rating, text: b.text, consent: b.consent, company: b.company, name, role: '', business: '' }, res);
}

/* Custom forms (custom forms job; docs/FORMS-CONTRACT.md): { action: 'form_get' | 'form_save' | 'form_submit' | 'form_reply' }.
 * The lead is the session's (clientFor above), never a token or an id in the body; a form must be this client's, open to her
 * (formOpenToClient: sent, answered, or placed in her app) and not deleted, or it is the same 404, except the client's own closed form, which is 409. Each action has its own limiter; the answers go through
 * sanitizeAnswers alone (api/_lib/forms.js); a push failure never undoes a write. */
/* Portal asks job: form_save is the autosave now (a second and a half after she stops typing), so 240 an hour; the screen still debounces. */
const FORM_LIMITS = { form_get: [120, HOUR, 'Give it a minute and try again.'], form_save: [240, HOUR, 'Give it a minute and try again.'], form_submit: [20, DAY_MS, 'That is a lot of forms for one day. Message me and I will sort it.'], form_reply: [30, DAY_MS, 'That is a lot of replies for one day. Message me and I will sort it.'] };
const FACTS_PROJECTION = { business: 1, askFor: 1, brand: 1, hours: 1, phone: 1, email: 1, address: 1, 'links.website': 1, 'showcase.website.url': 1, 'portal.hours': 1 };
/* A form this client may open, or 'closed' for one of the client's own that Rob has closed (the forms link fix: the screen then says closed
 * and only that; another client's form, a draft not placed in her app, a deleted form and an id that does not exist are all the one
 * null, the 404). Open is formOpenToClient and nothing else (inline forms job: a draft a block on her portal refers to is open). */
async function formOf(db, lead, id) {
  const _id = formIdOf(id);
  if (!_id) return null;
  const f = await db.collection('forms').findOne({ _id, leadId: String(lead._id), deleted: { $ne: true } });
  if (f && f.status === 'closed') return 'closed';
  return (await formOpenToClient(db, lead, f)) ? f : null;
}
async function formAction(db, lead, token, b, res) {
  const [max, windowMs, error] = FORM_LIMITS[b.action];
  const hit = await limited(db, b.action === 'form_get' ? 'pfget' : b.action === 'form_save' ? 'pfsave' : b.action === 'form_submit' ? 'pfsub' : 'pfreply', token, max, windowMs, res, error);
  if (!hit) return undefined;
  await hit();
  if (b.action === 'form_reply') {
    const text = plainText(b.text).slice(0, 1001);
    if (text.length > 1000) return res.status(400).json({ error: 'keep it to 1000 characters' });
    const r = await replyToRequest(db, lead, b.responseId, b.requestId, text);
    return r.ok ? res.status(200).json({ ok: true, request: r.request, line: 'Thanks. I will pick it up from here.' }) : res.status(r.status).json({ error: r.error });
  }
  if (b.action === 'form_get' && !b.id) return res.status(200).json(await formsHome(db, lead));
  const form = await formOf(db, lead, b.id);
  if (!form) return res.status(404).json({ error: 'not found' });
  if (form === 'closed') return res.status(409).json({ error: 'closed' });
  const facts = await db.collection('call_leads').findOne({ _id: lead._id }, { projection: FACTS_PROJECTION });
  const who = { ...lead, ...(facts || {}), _id: lead._id };
  if (b.action === 'form_get') return res.status(200).json(await formView(db, who, form));
  const groups = Array.isArray(b.groups) ? b.groups : [];
  /* Portal asks job, Send changes: a collect form she already sent takes her changes on the same response, only when the screen
     says so (resend: true). A plain second send stays the 409 (docs/FORMS-CONTRACT.md); a change form never resends. */
  const resend = b.action === 'form_submit' && b.resend === true && form.mode === 'collect' && form.status === 'answered' && !form.allowRepeat;
  if (form.status === 'answered' && !form.allowRepeat && !resend) return res.status(409).json({ error: 'I already have your answers. Message me to change one.' });
  if (sendIsOut(form)) return notSaved(res);
  if (b.action === 'form_save') return res.status(200).json({ ok: true, ...(await saveDraft(db, who, form, groups)) });
  const r = await submitForm(db, who, form, groups, Date.now(), { resend });
  return r.ok ? res.status(200).json(r) : res.status(r.status).json({ error: r.error, missing: r.missing || [] });
}

/* Let your team add some (portal fixes, M3): { action: 'share_toggle', id, on } | { action: 'share_pin_new', id } |
 * { action: 'share_view_pin', id }, on this business's own collect form, only while Rob lets them manage its link (clientCanManage);
 * any other form is the one 404. The digits come back to her session only; pinEnc never leaves the server. Thirty an hour. */
async function shareAction(db, lead, token, b, res) {
  const hit = await limited(db, 'pshare', token, 30, HOUR, res, 'Give it a minute and try again.');
  if (!hit) return undefined;
  const _id = formIdOf(b.id);
  const form = _id ? await db.collection('forms').findOne({ _id, leadId: String(lead._id), deleted: { $ne: true } }) : null;
  if (!form || form.mode !== 'collect' || !form.share?.clientCanManage) return res.status(404).json({ error: 'not found' });
  await hit();
  if (b.action === 'share_view_pin') return res.status(200).json({ pin: shareView(form.share, { withPin: true }).pin });
  const op = b.action === 'share_pin_new' ? 'pin' : b.on === true ? 'on' : 'off';
  const r = shareOp(form, op, undefined, { who: 'client' });
  if (!r.share) return res.status(r.status).json({ error: r.error });
  await db.collection('forms').updateOne({ _id }, { $set: { share: r.share, updatedAt: new Date().toISOString() } });
  const v = shareView(r.share, { withPin: op === 'pin' });
  return res.status(200).json({ share: { on: v.on, link: v.link, pinRequired: v.pinRequired, shareable: shareable(form) }, ...(op === 'pin' ? { pin: v.pin } : {}) });
}

/* A tick on one of her tasks (portal builder): { action: 'task_done', biz, listId, itemId, done }. Only an item marked for her
 * (client: true) on this business's record or one of its open projects, found by its list and its id; done and doneAt move
 * through the task rule's setTaskDone and nothing else in a checklist is writable from here. A tick that finishes the record's
 * pinned next action recomputes it on the same write. A done tick pushes me, the same push a form submit makes. A tick that asks for
 * what the task already is (a second tap, the other phone) answers how it stands and writes and pushes nothing. */
const TASK_RATE = 120; // ticks an hour per client (rate:ptask)
const shortId = (v) => (/^[A-Za-z0-9_-]{1,24}$/.test(String(v ?? '')) ? String(v) : '');
async function taskDone(db, lead, token, b, res) {
  const listId = shortId(b.listId); const itemId = shortId(b.itemId);
  if (!listId || !itemId || typeof b.done !== 'boolean') return res.status(400).json({ error: 'listId, itemId and done required' });
  const hit = await limited(db, 'ptask', token, TASK_RATE, HOUR, res, 'Give it a minute and try again.');
  if (!hit) return undefined;
  const col = db.collection('call_leads');
  const LEAD_TICK = { checklists: 1, nextAction: 1, business: 1, askFor: 1, stage: 1, meeting: 1, callStatus: 1, callbackAt: 1, deal: 1, bookedOutcome: 1 };
  const PROJECT_TICK = { checklists: 1, stage: 1, nextAction: 1, name: 1 };
  const full = await col.findOne({ _id: lead._id }, { projection: LEAD_TICK });
  let rec = holdsClientItem(full, listId, itemId) ? { col, doc: full, projection: LEAD_TICK } : null;
  if (!rec) {
    const projects = await db.collection('projects').find({ leadId: String(lead._id), archived: { $ne: true } }).project(PROJECT_TICK).limit(50).toArray();
    const p = projects.find(x => x.stage !== 'delivered' && holdsClientItem(x, listId, itemId));
    if (p) rec = { col: db.collection('projects'), doc: p, projection: PROJECT_TICK };
  }
  if (!rec) return res.status(404).json({ error: 'not found' });
  await hit();
  const now = Date.now();
  const itemOf = (lists) => lists.find(l => l && String(l.id) === listId)?.items.find(it => it && String(it.id) === itemId);
  const saved = await writeLists(rec.col, rec.doc._id, (doc) => {
    if (!holdsClientItem(doc, listId, itemId)) return { stop: 404 };
    const is = itemOf(doc.checklists);
    if (!!is.done === b.done) return { stop: { ok: true, done: !!is.done, doneAt: String(is.doneAt || '') } };
    const lists = clientTick(doc.checklists, listId, itemId, b.done, now);
    const set = { checklists: lists, updatedAt: new Date(now) };
    if (doc.nextAction?.taskId === itemId && b.done) { try { set.nextAction = resolveNextAction({ ...doc, checklists: lists, nextAction: null }, nextActionFor({ ...doc, checklists: lists }, {}, now)); } catch { /* the cron repairs it */ } }
    return { $set: set };
  }, { first: rec.doc, projection: rec.projection });
  if (saved.stop?.ok) return res.status(200).json(saved.stop);
  if (saved.stop) return res.status(404).json({ error: 'not found' });
  if (!saved.ok) return notSaved(res);
  const item = itemOf(saved.set.checklists);
  if (b.done) await pushRob(db, lead, `${businessOf(lead)} ticked a task`, String(item?.text || '').slice(0, 160));
  return res.status(200).json({ ok: true, done: !!item?.done, doneAt: item?.doneAt || '' });
}

/* Add a task from her app (portal asks job): { action: 'task_add', biz, title, who: 'me' | 'rob' }. The lead is the business
 * accountLead resolved for her session (the handler above), never an id in the body. The task lands in one list on that lead,
 * "From <first name>" with the stable id fromclient, made once, through the task rule's addTask. Hers is client: true, so she
 * can tick it; one for me is shared, never hers to tick, and pushes me once with no task text. Thirty a day per client. */
const TASK_ADD_RATE = 30;
export const FROM_CLIENT_LIST = 'fromclient';
export const TASK_TITLE_MAX = 120;
async function taskAdd(db, lead, token, b, res) {
  const title = typeof b.title === 'string' ? plainText(b.title).replace(/\s+/g, ' ').trim() : '';
  if (!title) return res.status(400).json({ error: 'Say what needs doing.' });
  if (title.length > TASK_TITLE_MAX) return res.status(400).json({ error: `Keep it to ${TASK_TITLE_MAX} characters.` });
  const who = b.who === 'me' || b.who === 'rob' ? b.who : '';
  if (!who) return res.status(400).json({ error: 'Pick who is doing it.' });
  const hit = await limited(db, 'ptaskadd', token, TASK_ADD_RATE, DAY_MS, res, 'That is a lot of tasks for one day. Message me and I will sort it.');
  if (!hit) return undefined;
  const col = db.collection('call_leads');
  const full = await col.findOne({ _id: lead._id }, { projection: { checklists: 1, business: 1, askFor: 1, contactName: 1 } });
  const first = firstNameOf(full || lead);
  /* Her list on this record, made once: the lists with room for one more on it, or null when there is none. */
  const room = (doc) => {
    let lists = normalizeChecklists(doc?.checklists || []);
    if (!lists.some(l => l.id === FROM_CLIENT_LIST)) {
      if (lists.length >= 10) return null;
      lists = [...lists, { id: FROM_CLIENT_LIST, name: `From ${first || 'them'}`.slice(0, 80), templateId: '', items: [] }];
    }
    return (lists.find(l => l.id === FROM_CLIENT_LIST)?.items || []).length >= 50 ? null : lists;
  };
  const isFull = () => res.status(409).json({ error: 'That list is full.' });
  if (!room(full)) return isFull();
  await hit();
  const itemId = `ct${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const task = { id: itemId, text: title, client: who === 'me', share: who === 'rob', addedBy: 'client', due: who === 'rob' ? todayFive() : '', source: 'manual' };
  const saved = await writeLists(col, lead._id, (doc) => { const lists = room(doc); return lists ? { $set: { checklists: addTask(lists, FROM_CLIENT_LIST, task), updatedAt: new Date() } } : { stop: 409 }; }, { first: full });
  if (saved.stop === 409) return isFull();
  if (!saved.ok) return notSaved(res);
  if (who === 'rob') await pushRob(db, lead, `${first || businessOf(lead)} added a task for you`, 'Open their tasks to see it.');
  return res.status(200).json({ ok: true, task: { listId: FROM_CLIENT_LIST, itemId, text: title, who, done: false }, line: who === 'me' ? 'Added. It is on your list.' : 'Added. I will see it on my list.' });
}

/* The walkthrough's memory (portal next, docs/portal-approved/SPEC.md section 9): { action: 'tour' } with exactly one of
 * { step: '<one of TOUR_STEPS>' }, { finish: true } or { skip: true }. Kept once an account, on the home lead, as portal.tour
 * { v, done, startedAt, finishedAt, how }, by $set on its own dotted keys and nothing else. startedAt lands with the first call;
 * finishedAt and how land once, and after that every call answers ok and writes nothing. The filters make it safe from two phones
 * at once: a step is only written over the list it was read with, a finish only where there is none, and whoever loses reads
 * again. Nothing practice comes here, and nothing here pushes, logs an activity or moves the record's updatedAt. */
async function tour(db, home, token, b, res) {
  const asked = ['step', 'finish', 'skip'].filter(k => b[k] !== undefined);
  if (asked.length !== 1) return res.status(400).json({ error: 'one of step, finish or skip' });
  const [what] = asked;
  if (what === 'step' ? !TOUR_STEPS.includes(b.step) : b[what] !== true) return res.status(400).json({ error: what === 'step' ? 'unknown step' : 'one of step, finish or skip' });
  const over = () => res.status(200).json({ ok: true, finished: true });
  const so = (done) => res.status(200).json({ ok: true, finished: false, done: TOUR_STEPS.filter(id => id === 'code' || done.includes(id)) });
  let raw = home.portal?.tour;
  if (sanitizeTour(raw)?.finishedAt) return over();
  const hit = await limited(db, 'ptour', token, TOUR_RATE, HOUR, res, 'Give it a few minutes, then carry on.');
  if (!hit) return undefined;
  await hit();
  const col = db.collection('call_leads');
  for (let turn = 0; turn < 5; turn += 1) {
    if (turn) raw = (await col.findOne({ _id: home._id }, { projection: { 'portal.tour': 1 } }))?.portal?.tour;
    const had = sanitizeTour(raw);
    if (had?.finishedAt) return over();
    if (what === 'step' && had?.done.includes(b.step)) return so(had.done);
    const at = new Date().toISOString();
    const done = what === 'step' ? TOUR_STEPS.filter(id => id === b.step || !!had?.done.includes(id)) : had?.done || [];
    const set = { 'portal.tour.v': 1, 'portal.tour.done': done, ...(had?.startedAt ? {} : { 'portal.tour.startedAt': at }), ...(what === 'step' ? {} : { 'portal.tour.finishedAt': at, 'portal.tour.how': what === 'skip' ? 'skipped' : 'done' }) };
    const mine = had ? { 'portal.tour.finishedAt': { $exists: false }, 'portal.tour.done': raw.done } : { 'portal.tour': { $exists: false } };
    const r = await col.updateOne({ _id: home._id, ...mine }, { $set: set });
    if (r?.matchedCount) return what === 'step' ? so(done) : over();
  }
  return res.status(503).json({ error: 'That did not save. Try again.' });
}
