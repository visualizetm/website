/* The test client filled, started fresh and turned off (desktop job, Part 7): PATCH call-leads { action: 'test-reset', id }, admin only
 * behind route().
 *
 *   { make: true }   this lead becomes the test client and is filled. 409 while another one lives (it is named), and 409 on a lead with
 *                    real work: anything of its own in the collections below, money, a Stripe id, a code, a second business.
 *   nothing more     Start fresh: what was made for it goes and is made again. 409 on every other lead.
 *   { off: true }    a plain lead again: what was made for it goes, the switch with it.
 *
 * What goes is `deleteMany({ leadId, isTest: true })` over TEST_COLLECTIONS and nothing else: the id is cast, the list is fixed and no
 * filter ever comes from a request, so a real document on the same lead and anything of anybody else's stay. The lead keeps who it is
 * (its name, phone, email, notes, socials, brand and the devices that get its pushes); the rest goes back to the start. Every other
 * write is a $set. Nothing here sends, pushes or asks Stripe. */
import { randomBytes } from 'node:crypto';
import { leadKey, withoutCode } from './clientSession.js';
import { addMonthsKey, markPaid, newInvoice, uid } from './invoices.js';
import { bookMeeting } from './meetings.js';
import { CLIENT_APP_BASE, PORTAL_TEMPLATES, stagesFor } from './portalModules.js';
import { formFromTemplate } from './formFields.js';
import { keyAddDays, zoneDayKey } from './zone.js';
import { needsSync, syncTaskEvents } from './taskGcal.js';
import { nextActionFor } from './nextAction.js';
import { retainerOf } from './pricing.js';
import { sanitizeBlocks, searchTextOf } from './docBlocks.js';
import { takeOffLists } from './lists.js';
import { isTest } from './testClient.js';

/** Everything that is made for a client and carries its leadId. */
export const TEST_COLLECTIONS = ['projects', 'posts', 'quotes', 'docs', 'forms', 'form_responses', 'concept_sets', 'suggestions', 'orders', 'email_log'];
const DAY = 864e5;
const POSTS = 12;
const WAITING = [1, 4, 7, 10]; // four of the twelve wait for a yes, spread so Review is not one block
const CAPTIONS = [
  'A fresh coat makes the whole front look new.', 'Before and after, one afternoon apart.', 'Three small fixes that save a call later.', 'What to ask before you book anyone.',
  'Our week in one picture.', 'The question I get the most.', 'Small job, big difference.', 'How we leave a place when we go.',
  'Booking is open for next month.', 'A tip for a rainy week.', 'Thank you to everyone who sent a friend.', 'See you on the next one.',
];
const nameOf = (lead) => String(lead?.business || lead?.askFor || 'that client').trim().slice(0, 80);
const list = (v) => (Array.isArray(v) ? v : []);
const run = (t) => [{ t }];

/** Does this hold anything at all? Empty text, 0, false, and a list or an object of nothing but those do not. */
const holds = (v) => (Array.isArray(v) ? v.some(holds) : v && typeof v === 'object' ? (v instanceof Date || Object.values(v).some(holds)) : !!v);
/** The fields a new record has before Rob does anything with it (who it is, where it stands, what the app works out by itself). */
const NEW_RECORD = ['isTest', 'stage', 'clientStatus', 'clientSince', 'callStatus', 'listId', 'nextAction', 'cronRules', 'gcalTaskOwed'];

/**
 * Why this lead cannot become the test client: anything real on it. '' when it can. Filling it writes over every field of PLAIN() and
 * there is no Undo, so a record that holds something in ONE of them is refused, and so is one with a document of any kind of its own.
 */
async function realWork(db, lead) {
  const leadId = String(lead._id);
  for (const c of TEST_COLLECTIONS) if (await db.collection(c).countDocuments({ leadId, isTest: { $ne: true } })) return c;
  const { pushDevices, pushAt, pushSeen, ...portal } = lead.portal && typeof lead.portal === 'object' ? lead.portal : {}; // the phones that get its pushes are kept
  const has = { ...lead, portal };
  const field = Object.keys(PLAIN()).find(k => !NEW_RECORD.includes(k) && holds(has[k]));
  if (field) return field;
  if (lead.meeting?.date) return 'meeting';
  if (lead.nextAction?.auto === false && !lead.nextAction.doneAt) return 'nextAction';
  return '';
}

/** What fills it. Pure but for the ids and the tokens: the lead's own fields, and its documents by collection. */
export function testFill(lead, now = Date.now()) {
  const leadId = String(lead._id);
  const at = new Date(now); const iso = at.toISOString(); const today = zoneDayKey(now);
  const own = { leadId, isTest: true };
  const dates = { createdAt: at, updatedAt: at };
  const ledgerId = uid();
  const stages = stagesFor('web');
  const project = {
    ...own, name: 'Website', kind: 'web', packageId: '', custom: { name: 'Website', total: 500 }, addonIds: [], stage: 'build', stages, total: 500,
    invoices: [
      markPaid(newInvoice({ label: 'Deposit', amount: 250, dueAt: today, status: 'sent', kind: 'deposit', now }), { paidAt: iso, ledgerId }, now),
      newInvoice({ label: 'Final payment', amount: 250, dueAt: keyAddDays(today, 7), status: 'sent', kind: 'final', now }),
    ],
    revisions: { max: 2, used: 0, log: [] }, plan: null, links: { drive: '' },
    deliverables: [], delivery: { driveShared: false, emailSent: false, pitchSent: false, reviewLinkSent: false, followUpLeadCallbackAt: '' }, monthly: [], archived: false, ...dates,
  };
  const posts = CAPTIONS.slice(0, POSTS).map((caption, i) => {
    const waiting = WAITING.includes(i); const date = keyAddDays(today, i * 2);
    return {
      ...own, kind: 'post', allowDownload: true, date, month: date.slice(0, 7), time: '10:00', platform: 'instagram', platforms: ['instagram'], format: 'portrait',
      imageUrl: `${CLIENT_APP_BASE}/test-client/post-${i + 1}.png`, caption, hashtags: '#sample #testclient', status: waiting ? 'review' : 'approved',
      note: '', clientNote: '', clientNoteAt: '', reviewAt: new Date(now - DAY).toISOString(), approvedAt: waiting ? '' : iso, decidedAt: waiting ? '' : iso, postedAt: '', order: 0, archived: false, ...dates,
    };
  });
  const form = (id) => ({ ...own, projectId: '', templateId: id, ...formFromTemplate(id), status: 'sent', sentAt: iso, sentVia: '', createdAt: iso, updatedAt: iso, deleted: false });
  const blocks = sanitizeBlocks([
    { type: 'h1', runs: run('What we are making') }, { type: 'p', runs: run('A pretend brief for the test client: a five page website and the posts that go with it.') },
    { type: 'h2', runs: run('Still to do') }, { type: 'check', checked: true, runs: run('Pick the pictures') }, { type: 'check', checked: false, runs: run('Write the About page') },
  ]);
  const doc = { ...own, template: false, projectId: '', type: 'brief', title: 'Website brief', pinned: false, blocks, text: searchTextOf(blocks), blockCount: blocks.length, deleted: false, ...dates };

  const devices = (o) => (o && typeof o === 'object' && o.pushDevices !== undefined ? { pushDevices: Number(o.pushDevices) || 0, pushAt: o.pushAt || '' } : {});
  const code = lead.portal?.code && typeof lead.portal.code === 'object' ? lead.portal.code : null;
  const plan = retainerOf('site-care');
  const set = {
    ...PLAIN(), isTest: true, stage: 'client', clientStatus: 'active', clientSince: String(lead.clientSince || '').trim() || iso, runsSocial: true,
    retainer: { projectId: '', planId: plan.id, amount: plan.price, status: 'active', startedAt: today, billDay: 1, nextBillAt: addMonthsKey(`${today.slice(0, 8)}01`, 1, 1), cancelAt: '', stripeSubscriptionId: '', stripeCancelledAt: '' },
    purchases: [{ id: ledgerId, label: 'Website, deposit', amount: 250, at: today, notes: '', projectId: '' }],
    planner: {
      enabled: true, postsPerMonth: POSTS, welcome: '', token: randomBytes(24).toString('base64url'), tokenCreatedAt: iso, lastViewedAt: '', sentAt: '', sentVia: '', hashtagSets: [],
      alerts: { review: true, today: true, ideas: true }, pushSeen: [], todayPushedOn: '', approvedMonths: [], ...devices(lead.planner),
    },
    portal: {
      token: randomBytes(18).toString('base64url'), createdAt: iso, regeneratedAt: '', sentAt: '', sentVia: '', views: 0, lastViewedAt: '', lastPaidSeenAt: '', pin: '',
      modules: { ...PORTAL_TEMPLATES.website, planner: 'auto' }, template: 'website', documents: [], hours: '', approvals: [], siteChanges: [], messages: [], callRequest: null, activity: [], pushSeen: [],
      ...devices(lead.portal),
      /* No code yet, and a phone signed in under the old one is out: the version moves on, the way Reset code does it. */
      ...(code ? { code: code.hash ? { hash: '', salt: '', setAt: '', version: (Math.round(Number(code.version)) || 0) + 1, fails: 0, lockedUntil: '', locked: false, resetAt: iso } : code } : {}),
    },
  };
  return { set, docs: { projects: [project], posts, forms: [form('website-change'), form('brand-intake')], docs: [doc] } };
}

/** The fields that go back to the start, empty. */
const PLAIN = () => ({
  isTest: false, stage: 'lead', clientStatus: '', clientSince: '', runsSocial: false, retainer: null, purchases: [], planner: {}, portal: {}, reviews: {}, showcase: {}, deal: null, checklists: [], gcalTaskOwed: [],
  callStatus: 'not-called', callbackAt: '', callLog: [], listId: '', nurture: null, declined: null, bookedOutcome: {}, nextAction: null, contactLog: [], docLog: [], cronRules: {},
});

/** Takes what was made for it away, its events in Rob's Google calendar first. Answers the event ids Google still owes. */
async function empty(db, lead) {
  const leadId = String(lead._id); const owed = [];
  const clear = async (rec) => { if (needsSync(rec, [])) owed.push(...list((await syncTaskEvents(db, rec, [], { leadId })).owed)); };
  await clear(lead);
  for (const p of await db.collection('projects').find({ leadId, isTest: true }).toArray()) await clear(p);
  if (lead.meeting?.date) await bookMeeting(db, lead, null, { write: (s) => db.collection('call_leads').updateOne({ _id: lead._id }, { $set: s }) });
  for (const c of TEST_COLLECTIONS) await db.collection(c).deleteMany({ leadId, isTest: true });
  await takeOffLists(db, [leadId]);
  return owed;
}

export async function testReset(db, b, res) {
  const col = db.collection('call_leads');
  const id = /^[A-Za-z0-9_-]{1,64}$/.test(String(b?.id ?? '')) ? String(b.id) : '';
  const lead = id ? await col.findOne({ _id: leadKey(id), deleted: { $ne: true } }) : null;
  if (!lead) return res.status(404).json({ error: 'not found' });
  if (!isTest(lead)) {
    const other = await otherTestClient(db, lead._id);
    if (b.make !== true) return res.status(409).json({ error: `${nameOf(lead)} is not your test client${other ? `, ${nameOf(other)} is` : ''}. Nothing was changed.` });
    if (other) return res.status(409).json({ error: `${nameOf(other)} is your test client. There can be one at a time, so turn that one off first.`, testId: String(other._id) });
    const why = await realWork(db, lead);
    if (why) return res.status(409).json({ error: `${nameOf(lead)} has real work on it. Make a new lead for your test client.`, why });
  }
  const now = Date.now();
  const owed = await empty(db, lead);
  const off = b.off === true && isTest(lead);
  const fill = off ? { set: PLAIN(), docs: {} } : testFill(lead, now);
  const made = {};
  for (const [c, docs] of Object.entries(fill.docs)) {
    if (c === 'projects') { const r = await db.collection(c).insertOne(docs[0]); fill.set.purchases[0].projectId = String(r.insertedId); } else await db.collection(c).insertMany(docs);
    made[c] = docs.length;
  }
  const set = { ...fill.set, ...(owed.length ? { gcalTaskOwed: owed } : {}), updatedAt: new Date(now) };
  const next = { ...lead, ...set };
  set.nextAction = nextActionFor(next, { projects: fill.docs.projects || [], sets: [] }, now);
  await col.updateOne({ _id: lead._id }, { $set: set });
  return res.status(200).json({ ok: true, off, made, item: withoutCode(await col.findOne({ _id: lead._id })) });
}

/** The test client there is besides this lead, or null. A deleted one does not count until it is restored (the restore asks this too). */
export async function otherTestClient(db, exceptId) {
  return db.collection('call_leads').findOne({ isTest: true, deleted: { $ne: true }, _id: { $ne: exceptId } }, { projection: { business: 1, askFor: 1 } });
}
