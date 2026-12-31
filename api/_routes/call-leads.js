import { withoutCode } from '../_lib/clientSession.js';
import { ObjectId } from 'mongodb';
import { draftEmail } from '../_lib/email/drafts.js';
import { invoicesOf } from '../_lib/invoices.js';
import { dealOf } from '../_lib/deal.js';
import { clientPushTick } from '../_lib/clientPush.js';
import { randomBytes, createHash } from 'node:crypto';
import { PORTAL_MODULE_IDS, PORTAL_STATE_IDS, PORTAL_TEMPLATE_IDS, PORTAL_TEMPLATES, DOCUMENT_KIND_IDS } from '../_lib/portalModules.js';
import { portalBuilder } from '../_lib/portalAccount.js';
import { sanitizeTemplates } from '../_lib/portalBlocks.js';
import { sessionSecret } from '../_lib/config.js';
import { getDb } from '../_lib/mongo.js';
import { sendJson } from '../_lib/handler.js';
import { safeUrl } from '../_lib/url.js';
import { QUOTE_STATUS_IDS } from '../_lib/quoteLines.js';
import { sanitizeNextAction, nextActionFor, resolveNextAction } from '../_lib/nextAction.js';
import { bookMeeting, retryMeeting, inviteLead, sanitizeGcal, settledRecord } from '../_lib/meetings.js';
import { openTimes, slotBusyNow } from '../_lib/openTimes.js';
import { teamDoc } from '../_lib/team.js';
import { zoneMeetingMs } from '../_lib/zone.js';
import { sanitizeChecklists } from '../_lib/checklists.js';
import { syncRequestsFromTasks } from '../_lib/forms.js';
import { needsSync, syncTaskEvents } from '../_lib/taskGcal.js';
import { isTest } from '../_lib/testClient.js';
import { otherTestClient, testReset } from '../_lib/testReset.js';
import { normalizeHashtags } from './posts.js';

/** Rob's hashtag sets on the planner (Planner v2): at most ten, each { id, name (40), tags (500) }; one with no tags is dropped. */
export function sanitizeHashtagSets(v) {
  if (!Array.isArray(v)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of v.slice(0, 30)) {
    if (!raw || typeof raw !== 'object') continue;
    const tags = normalizeHashtags(raw.tags);
    if (!tags) continue;
    let id = String(raw.id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || `hs${out.length + 1}`;
    while (seen.has(id)) id = `${id.slice(0, 36)}${out.length}${seen.size}`;
    seen.add(id);
    out.push({ id, name: String(raw.name ?? '').trim().slice(0, 40), tags });
    if (out.length >= 10) break;
  }
  return out;
}
import { sanitizeInvoices } from '../_lib/invoices.js';
import { DEAL_CHECKPOINT_IDS, CRON_RULE_IDS } from '../_semantics.js';

import {
  CONCEPT_STATUS_IDS,
  CALL_STATUS_IDS as CALL_STATUSES, PRIORITY_IDS as PRIORITIES, STAGE_IDS as STAGES, DECLINE_REASON_IDS,
  MEETING_TYPE_IDS as MEETING_TYPES, PLAN_IDS, CONTACT_TYPE_IDS,
  RETAINER_STATUS_IDS, CLIENT_STATUS_IDS, REVIEW_CHANNEL_IDS, REVIEW_RESULT_IDS,
  TESTIMONIAL_SOURCE_IDS, TESTIMONIAL_STATUS_IDS,
} from '../_semantics.js';
const SOCIAL_KEYS = ['website', 'instagram', 'facebook', 'tiktok', 'google', 'yelp', 'linkedin', 'x', 'youtube'];
const TLDS = ['com','net','org','co','io','us','de','biz','app','shop','site','store','me','tv','xyz','info'];

// Server-side copy of the client normalizer (serverless can't import from src/).
function normalizeSocial(key, raw) {
  let v = String(raw ?? '').trim().replace(/^[<"'\s]+|[>"'\s]+$/g, '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^www\./i.test(v)) return 'https://' + v;
  const firstSeg = v.split('/')[0];
  const dot = firstSeg.lastIndexOf('.');
  const isDomain = dot >= 0 && TLDS.includes(firstSeg.slice(dot + 1).toLowerCase());
  if (v.includes('/') || isDomain) return 'https://' + v.replace(/^\/+/, '');
  const h = v.replace(/^@+/, '').replace(/^\/+/, '');
  switch (key) {
    case 'website':   return 'https://' + h;
    case 'instagram': return `https://instagram.com/${h}`;
    case 'facebook':  return `https://facebook.com/${h}`;
    case 'tiktok':    return `https://tiktok.com/@${h}`;
    case 'yelp':      return `https://yelp.com/biz/${h}`;
    case 'linkedin':  return `https://linkedin.com/company/${h}`;
    case 'x':         return `https://x.com/${h}`;
    case 'youtube':   return /^uc[\w-]{20,}$/i.test(h) ? `https://youtube.com/channel/${h}` : `https://youtube.com/@${h}`;
    case 'google':    return `https://www.google.com/maps/search/${encodeURIComponent(h)}`;
    default:          return 'https://' + h;
  }
}
function normalizeSocials(obj) {
  const out = {};
  if (obj && typeof obj === 'object') {
    for (const k of SOCIAL_KEYS) { const u = normalizeSocial(k, obj[k]); if (u) out[k] = u; }
  }
  return out;
}
export { normalizeSocials };

const str = (v, max = 400) => String(v ?? '').slice(0, max);
const oid = (v) => { try { return new ObjectId(String(v)); } catch { return null; } };

// Site Prompt 2: a-z0-9 and single hyphens, no leading/trailing hyphen.
function slugify(v) {
  return String(v ?? '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
// Every image and link field goes through safeUrl (api/_lib/url.js): http, https, or a root relative path, else ''.
const imgLink = (v) => safeUrl(v, 500);
const link = (v, max = 400) => safeUrl(v, max);
/* A quote's money: 0 to 100000, to the cent (a quote line may carry cents; a whole dollar stays a whole dollar). */
const quoteMoney = (v) => Math.max(0, Math.min(100000, Math.round((Number(v) || 0) * 100) / 100));
const QUOTE_LINE_KINDS = ['package', 'item', 'print', 'custom'];
/* Client portal: the PIN's hash, salted with the session secret so a dumped record never shows four digits. Mirrored in api/_routes/portal-public.js. */
const hashPin = (pin) => createHash('sha256').update(`${sessionSecret()}:${pin}`).digest('base64url');
function showcaseImageList(v, max) {
  return Array.isArray(v) ? v.slice(0, max).map(x => ({ link: imgLink(x?.link), caption: str(x?.caption, 200) })) : [];
}
// Site Prompt 2: the public showcase, additive on call_leads. All sub-fields
// get a concrete value (full replacement, same convention as brand above);
// published/slug uniqueness is enforced by the PATCH handler below, not here.
function sanitizeShowcase(sh) {
  const brand = sh.brand && typeof sh.brand === 'object' ? sh.brand : {};
  const website = sh.website && typeof sh.website === 'object' ? sh.website : {};
  const cards = sh.cards && typeof sh.cards === 'object' ? sh.cards : {};
  const print = sh.print && typeof sh.print === 'object' ? sh.print : {};
  const featured = sh.featured && typeof sh.featured === 'object' ? sh.featured : {};
  const instagram = sh.instagram && typeof sh.instagram === 'object' ? sh.instagram : {};
  return {
    published: !!sh.published,
    slug: slugify(sh.slug),
    displayName: str(sh.displayName, 200),
    type: str(sh.type, 80),
    blurb: str(sh.blurb, 200),
    cover: imgLink(sh.cover),
    year: str(sh.year, 10),
    /* Site Prompt 7, Part 5: one logo, not a light/dark pair. brand.logo
     * below still accepts the old shape for one release so existing
     * records keep serving; the editor writes this field and blanks that
     * pair, which is what makes the new value win at read time. */
    logoUrl: imgLink(sh.logoUrl),
    brand: {
      enabled: brand.enabled !== false,
      logo: { light: imgLink(brand.logo?.light), dark: imgLink(brand.logo?.dark) },
      images: showcaseImageList(brand.images, 12),
      notes: str(brand.notes, 600),
    },
    website: {
      enabled: website.enabled !== false,
      url: link(website.url),
      screenshots: showcaseImageList(website.screenshots, 8),
      notes: str(website.notes, 600),
    },
    cards: {
      enabled: cards.enabled !== false,
      front: imgLink(cards.front), back: imgLink(cards.back),
      notes: str(cards.notes, 600),
    },
    print: {
      enabled: print.enabled !== false,
      items: Array.isArray(print.items) ? print.items.slice(0, 12).map(x => ({ label: str(x?.label, 120), image: imgLink(x?.image), caption: str(x?.caption, 200) })) : [],
      notes: str(print.notes, 600),
    },
    /* Site Prompt 7, Part 2: additive. A client can showcase the account
     * that is often the only thing their customers ever look at. The
     * handle is stored without the @, the url defaults from the lead's own
     * socials.instagram when blank, and posts are capped at nine so the
     * public grid is always one clean 3 by 3. */
    instagram: {
      enabled: !!instagram.enabled,
      handle: str(instagram.handle, 60).replace(/^@+/, ''),
      url: link(instagram.url),
      profileImage: imgLink(instagram.profileImage),
      posts: Array.isArray(instagram.posts)
        ? instagram.posts.slice(0, 9).map(x => ({ link: link(x?.link), image: imgLink(x?.image), caption: str(x?.caption, 200) }))
        : [],
      /* Story highlights, additive: the row of circles at the top of an
       * Instagram profile. id is the editor's own row key, label is what
       * shows under the circle, link is optional (a highlight without one
       * is not interactive on the public page). Ten, which is more than
       * fits on one phone screen anyway. */
      highlights: Array.isArray(instagram.highlights)
        ? instagram.highlights.slice(0, 10).map(x => ({ id: str(x?.id, 40), label: str(x?.label, 40), image: imgLink(x?.image), link: link(x?.link) }))
        : [],
      notes: str(instagram.notes, 600),
    },
    featured: {
      landing: !!featured.landing, logoStrip: !!featured.logoStrip, work: !!featured.work,
      spotlight: !!featured.spotlight,
      order: Number.isFinite(Number(featured.order)) ? Math.round(Number(featured.order)) : 0,
    },
  };
}
/* Review links: a submission from /r/<token> carries name, role, business,
 * text, consent, status, pullQuote, createdAt and approvedAt beside the typed
 * testimonial's quote, author, published and order (api/_lib/reviewPublic.js
 * reads both). The text is never edited here, only carried; the pull quote is
 * the one line Rob writes. Approving needs consent: a status of approved on
 * a submission without consent true is stored as pending. */
const plainText = (v, max) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').trim().slice(0, max);
function sanitizeTestimonial(t) {
  const consent = t?.consent === true;
  const statusIn = TESTIMONIAL_STATUS_IDS.includes(t?.status) ? t.status : (t?.status === undefined || t?.status === '' ? '' : 'pending');
  const status = statusIn === 'approved' && !consent ? 'pending' : statusIn;
  return {
    id: str(t?.id, 40) || String(Math.random()).slice(2, 10),
    quote: str(t?.quote, 400),
    author: str(t?.author, 120),
    role: str(t?.role, 120),
    rating: t?.rating === null || t?.rating === undefined ? null : Math.max(1, Math.min(5, Math.round(Number(t.rating)) || 1)),
    source: TESTIMONIAL_SOURCE_IDS.includes(t?.source) ? t.source : 'text',
    published: !!t?.published,
    featured: !!t?.featured,
    order: Number.isFinite(Number(t?.order)) ? Math.round(Number(t.order)) : 0,
    at: str(t?.at, 40),
    ...(status || typeof t?.text === 'string' ? {
      name: str(t?.name, 120), business: str(t?.business, 120), text: plainText(t?.text, 2000), consent,
      status: status || 'pending', pullQuote: plainText(t?.pullQuote, 140),
      createdAt: str(t?.createdAt, 40), approvedAt: status === 'approved' ? (str(t?.approvedAt, 40) || new Date().toISOString()) : str(t?.approvedAt, 40),
    } : {}),
  };
}
const strArr = (v, max = 30) => Array.isArray(v) ? v.slice(0, max).map(x => str(x, 600)) : [];
const qaArr = (v, max = 12) => Array.isArray(v)
  ? v.slice(0, max).map(x => ({ say: str(x?.say, 300), respond: str(x?.respond, 800) }))
  : [];
// Call-session history, additive field. Each entry: when, what happened, and
// any note / booking details captured at log time.
const logArr = (v, max = 200) => Array.isArray(v)
  ? v.slice(-max).map(x => ({
      at: str(x?.at, 40),
      outcome: CALL_STATUSES.includes(x?.outcome) ? x.outcome : 'no-answer',
      note: str(x?.note, 1000),
      meeting: str(x?.meeting, 300),
      email: str(x?.email, 200),
      // Billy's Call Room: who made the call. Stamped by the caller route only; carried here so a later save of the log keeps it.
      ...(x?.by === 'billy' ? { by: 'billy' } : {}),
    }))
  : [];

// Normalize an incoming lead object to the stored shape (defense in depth, // the endpoint is admin-only, but bad shapes would break the notepad render).
/* Small counters and maps for the steppers: a count per objection id (the id capped, the count 0 to 999) or an ISO stamp per pillar. */
const num = (v, lo, hi) => (v === undefined || v === null || v === '' ? undefined : Math.max(lo, Math.min(hi, Math.round(Number(v)) || 0)));
const countMap = (m, stamps = false) => (m && typeof m === 'object' ? Object.fromEntries(Object.entries(m).slice(0, 12).filter(([k]) => /^[a-z-]{1,20}$/.test(k)).map(([k, v]) => [k, stamps ? String(v || '').slice(0, 40) : Math.max(0, Math.min(999, Math.round(Number(v)) || 0))])) : undefined);
function sanitize(b) {
  const s = b.script || {};
  const c = b.close || {};
  const a = b.afterCall || {};
  const i = b.intel || {};
  return {
    business: str(b.business, 200),
    industry: str(b.industry, 80),
    descriptor: str(b.descriptor, 400),
    phone: str(b.phone, 40),
    phoneNote: str(b.phoneNote, 200),
    email: str(b.email, 200),
    area: str(b.area, 160),
    serviceInterest: str(b.serviceInterest, 200),
    sourceId: b.sourceId ? str(b.sourceId, 120) : undefined,
    // CRM revamp, step 4: how the record arrived ('import', 'capture'; the scraper has sourceId, a brief has a linked submission). 'quote': Someone new on the Quotes page.
    source: b.source !== undefined ? (['import', 'capture', 'hand', 'quote'].includes(b.source) ? b.source : 'hand') : undefined,
    notes: str(b.notes, 3000),
    askFor: str(b.askFor, 200),
    bestWindow: str(b.bestWindow, 300),
    // Prompt 7: when the callback is due (ISO). Additive; read by the notifications drawer.
    callbackAt: b.callbackAt !== undefined ? str(b.callbackAt, 40) : undefined,
    priority: PRIORITIES.includes(b.priority) ? b.priority : 'warm',
    callStatus: CALL_STATUSES.includes(b.callStatus) ? b.callStatus : 'not-called',
    angle: str(b.angle, 1200),
    beforeYouDial: strArr(b.beforeYouDial),
    script: {
      confirm: str(s.confirm, 400),
      intro: str(s.intro, 600),
      homework: str(s.homework, 600),
      question: str(s.question, 400),
      likelyAnswers: qaArr(s.likelyAnswers),
      hook: str(s.hook, 800),
      ask: str(s.ask, 400),
    },
    objections: qaArr(b.objections),
    close: {
      lockIt: str(c.lockIt, 600),
      ifNo: str(c.ifNo, 600),
      noAnswer: str(c.noAnswer, 400),
    },
    /* The call stepper and the concept call (prompt 2 of 3) write here: every answer nested under afterCall, additive, strings capped. */
    afterCall: {
      meeting: str(a.meeting, 300),
      email: str(a.email, 200),
      whatTheySaid: str(a.whatTheySaid, 3000),
      nextAction: str(a.nextAction, 600),
      answered: ['owner', 'other', 'none'].includes(a.answered) ? a.answered : '',
      homework: ['landed', 'flat'].includes(a.homework) ? a.homework : '',
      goal: str(a.goal, 600),
      cell: str(a.cell, 40),
      partner: ['yes', 'no'].includes(a.partner) ? a.partner : '',
      objection: str(a.objection, 20),
      objections: countMap(a.objections),
      asks: num(a.asks, 0, 999),
      step: num(a.step, 0, 20),
      closer: a.closer && typeof a.closer === 'object' ? {
        why: str(a.closer.why, 600), goal: str(a.closer.goal, 600),
        label: ['yes', 'fix'].includes(a.closer.label) ? a.closer.label : '',
        pain: Array.isArray(a.closer.pain) ? a.closer.pain.slice(0, 8).map(r => ({ tried: str(r?.tried, 200), howLong: str(r?.howLong, 80), result: str(r?.result, 300) })) : [],
        pillars: countMap(a.closer.pillars, true),
        beliefs: { closer: a.closer.beliefs?.closer === true, trust: a.closer.beliefs?.trust === true, works: a.closer.beliefs?.works === true },
        asks: num(a.closer.asks, 0, 999),
        gap: a.closer.gap && typeof a.closer.gap === 'object' ? { now: str(a.closer.gap.now, 300), want: str(a.closer.gap.want, 300), missing: str(a.closer.gap.missing, 300) } : { now: '', want: '', missing: '' },
        step: num(a.closer.step, 0, 20),
        at: str(a.closer.at, 40),
      } : undefined,
    },
    intel: {
      accomplishments: strArr(i.accomplishments),
      gaps: strArr(i.gaps),
      dropLines: strArr(i.dropLines),
    },
    socials: normalizeSocials(b.socials),
    callLog: logArr(b.callLog),
    // ── Booked-pipeline fields (all additive, older leads simply lack them) ──
    stage: STAGES.includes(b.stage) ? b.stage : undefined,
    /* null cancels the meeting (the Google Calendar job). gcal is known here but never trusted: bookMeeting carries the stored
       event forward and only the server ever sets it. */
    meeting: b.meeting === null ? null : b.meeting && typeof b.meeting === 'object' ? {
      date: str(b.meeting.date, 10),
      time: str(b.meeting.time, 5),
      type: MEETING_TYPES.includes(b.meeting.type) ? b.meeting.type : 'call',
      location: str(b.meeting.location, 300), // Prompt 8: place or link
      noShowAt: str(b.meeting.noShowAt, 40), // the email system: Rob logged a no show, so the missed call email fits
      gcal: sanitizeGcal(b.meeting.gcal),
    } : undefined,
    // The email system (milestone 5): when Rob offered concepts before a booking; '' clears it.
    conceptsOffered: b.conceptsOffered !== undefined ? str(b.conceptsOffered, 40) : undefined,
    // Prompt 8 additive: street address, concepts list, services game plan.
    address: b.address !== undefined ? str(b.address, 300) : undefined,
    concepts: Array.isArray(b.concepts)
      ? b.concepts.slice(0, 30).map(c => ({
          id: str(c?.id, 40), label: str(c?.label, 120),
          status: CONCEPT_STATUS_IDS.includes(c?.status) ? c.status : 'planned',
          link: link(c?.link),
          // Prompt 11 additive: the concept pack it was linked from.
          ...(c?.packId ? { packId: str(c.packId, 64) } : {}),
        })) : undefined,
    gamePlan: Array.isArray(b.gamePlan)
      ? b.gamePlan.slice(0, 40).map(g => ({ serviceId: str(g?.serviceId, 60), checked: !!g?.checked, note: str(g?.note, 300) })) : undefined,
    servicesPlanned: Array.isArray(b.servicesPlanned)
      ? b.servicesPlanned.slice(0, 30).map(x => str(x, 60)) : undefined,
    // Pricing options: the Prompt 8 builder shape (id, packageId, addonIds, retainerId,
    // recommended, note) plus the older free-text fields (label, price, plan, retainer,
    // notes) so pre-existing options and the Clients screen keep reading. Additive.
    pricingOptions: Array.isArray(b.pricingOptions)
      ? b.pricingOptions.slice(0, 3).map(o => ({
          id: str(o?.id, 40),
          packageId: str(o?.packageId, 40),
          addonIds: Array.isArray(o?.addonIds) ? o.addonIds.slice(0, 12).map(x => str(x, 40)) : [],
          retainerId: str(o?.retainerId, 40),
          recommended: !!o?.recommended,
          note: str(o?.note, 600),
          label: str(o?.label, 80),
          price: Number.isFinite(Number(o?.price)) ? Math.max(0, Math.min(100000, Number(o.price))) : 0,
          plan: PLAN_IDS.includes(o?.plan) ? o.plan : 'full',
          retainer: str(o?.retainer, 200),
          notes: str(o?.notes, 600),
        })) : undefined,
    conceptsTracker: b.conceptsTracker && typeof b.conceptsTracker === 'object' ? {
      items: Array.isArray(b.conceptsTracker.items)
        ? b.conceptsTracker.items.slice(0, 20).map(i => ({ label: str(i?.label, 120), done: !!i?.done }))
        : [],
      demoUrl: link(b.conceptsTracker.demoUrl),
      driveUrl: link(b.conceptsTracker.driveUrl),
    } : undefined,
    prepNotes: b.prepNotes !== undefined ? str(b.prepNotes, 3000) : undefined,
    // Named task lists ("checklists"), additive, 10 lists of 50: the task system's shape (api/_lib/checklists.js).
    checklists: sanitizeChecklists(b.checklists),
    // Set when the first invoice is paid and the lead becomes a client.
    clientSince: b.clientSince !== undefined ? str(b.clientSince, 40) : undefined,
    // Prompt 6 merge: the losing duplicate points at the record it was folded into (additive).
    mergedInto: b.mergedInto !== undefined ? str(b.mergedInto, 64) : undefined,
    // Prompt 9: the Calendly scheduled event this lead was linked to (additive).
    calendlyEventUri: b.calendlyEventUri !== undefined ? str(b.calendlyEventUri, 200) : undefined,
    // What the client paid for, a purchases ledger. Additive.
    purchases: Array.isArray(b.purchases)
      ? b.purchases.slice(0, 200).map(p => ({
          label: str(p?.label, 160),
          amount: Number.isFinite(Number(p?.amount)) ? Math.max(0, Math.min(1000000, Number(p.amount))) : 0,
          at: str(p?.at, 40),
          notes: str(p?.notes, 400),
          // Prompt 10 additive: ledger id (schedule items point at it) and the project it paid for.
          ...(p?.id ? { id: str(p.id, 40) } : {}),
          ...(p?.projectId ? { projectId: str(p.projectId, 64) } : {}),
          // Prompt 12 additive: where the payment came from (stripe) and the Stripe event that wrote it.
          ...(p?.source ? { source: str(p.source, 20) } : {}),
          ...(p?.stripeEventId ? { stripeEventId: str(p.stripeEventId, 80) } : {}),
        }))
      : undefined,
    // Referral (portal prompt 4): who sent them, written by the public form and carried, never typed.
    referredBy: b.referredBy && typeof b.referredBy === 'object' ? { code: str(b.referredBy.code, 80), leadId: str(b.referredBy.leadId, 40), business: str(b.referredBy.business, 120) } : undefined,
    // ── Prompt 10 client fields (all additive) ──
    links: b.links && typeof b.links === 'object' ? {
      website: link(b.links.website), drive: link(b.links.drive), instagram: link(b.links.instagram),
    } : undefined,
    brand: b.brand && typeof b.brand === 'object' ? {
      primary: str(b.brand.primary, 20),
      colors: Array.isArray(b.brand.colors) ? b.brand.colors.slice(0, 4).map(c => str(c, 20)) : [],
      fontDisplay: str(b.brand.fontDisplay, 120), fontBody: str(b.brand.fontBody, 120),
      logoLink: link(b.brand.logoLink), notes: str(b.brand.notes, 600),
    } : undefined,
    // Site Prompt 2 additive: the public showcase. published/slug are only
    // ever changed through the PATCH handler's own logic below (slug
    // generation, uniqueness), never trusted verbatim from the client here.
    showcase: b.showcase && typeof b.showcase === 'object' ? sanitizeShowcase(b.showcase) : undefined,
    /* Content Planner (planner prompt 1), additive: the per client switch
     * for the private planner link. Only these three fields are writable
     * from a request. token, tokenCreatedAt and lastViewedAt are stamped
     * server side and carried forward by the PATCH handler below, which is
     * what makes a token impossible to set, read back, or wipe from here. */
    planner: b.planner && typeof b.planner === 'object' ? {
      enabled: !!b.planner.enabled,
      postsPerMonth: Math.max(0, Math.min(60, Math.round(Number(b.planner.postsPerMonth)) || 0)) || 8,
      welcome: str(b.planner.welcome, 300),
      /* Links in one tap (prompt 3 of 3): when the link was texted or shared, and how. Carried forward below when a save does not name them. */
      sentAt: b.planner.sentAt !== undefined ? str(b.planner.sentAt, 40) : undefined,
      sentVia: b.planner.sentVia !== undefined ? ['text', 'share'].includes(b.planner.sentVia) ? b.planner.sentVia : '' : undefined,
      /* Planner v2: Rob's hashtag sets, at most ten { id, name (40), tags (500, normalised like a post's) }. Carried forward below when a save does not name them. */
      hashtagSets: b.planner.hashtagSets !== undefined ? sanitizeHashtagSets(b.planner.hashtagSets) : undefined,
    } : undefined,
    retainer: b.retainer && typeof b.retainer === 'object' ? {
      projectId: str(b.retainer.projectId, 64), planId: str(b.retainer.planId, 40),
      amount: Number.isFinite(Number(b.retainer.amount)) ? Math.max(0, Math.min(100000, Number(b.retainer.amount))) : 0,
      status: RETAINER_STATUS_IDS.includes(b.retainer.status) ? b.retainer.status : 'active',
      startedAt: str(b.retainer.startedAt, 40),
      billDay: Math.max(1, Math.min(28, Math.round(Number(b.retainer.billDay)) || 1)),
      nextBillAt: str(b.retainer.nextBillAt, 40), cancelAt: str(b.retainer.cancelAt, 40),
      // Prompt 12 additive: the Stripe subscription behind this retainer, and when Stripe reported it cancelled.
      stripeSubscriptionId: str(b.retainer.stripeSubscriptionId, 80), stripeCancelledAt: str(b.retainer.stripeCancelledAt, 40),
    } : b.retainer === null ? null : undefined,
    /* Desktop job, Part 3: "I run their social", and the one test client (Part 7). Whether they pay by the month is the retainer above and nothing else. */
    runsSocial: b.runsSocial !== undefined ? b.runsSocial === true : undefined,
    isTest: b.isTest !== undefined ? b.isTest === true : undefined,
    clientStatus: b.clientStatus !== undefined ? (CLIENT_STATUS_IDS.includes(b.clientStatus) ? b.clientStatus : '') : undefined,
    /* Client portal (prompt 1): what the CRM may set. The token, the counts and the stamps are resolved in the PATCH handler below;
     * the PIN arrives as digits here and is stored as a hash there; documents are capped, every url through safeUrl. */
    portal: b.portal && typeof b.portal === 'object' ? {
      regenerate: b.portal.regenerate === true,
      sentAt: b.portal.sentAt !== undefined ? str(b.portal.sentAt, 40) : undefined,
      sentVia: b.portal.sentVia !== undefined ? ['text', 'share'].includes(b.portal.sentVia) ? b.portal.sentVia : '' : undefined,
      pin: b.portal.pin !== undefined ? (/^\d{4}$/.test(String(b.portal.pin)) ? String(b.portal.pin) : '') : undefined,
      modules: b.portal.modules && typeof b.portal.modules === 'object' ? Object.fromEntries(Object.entries(b.portal.modules).filter(([k, v]) => PORTAL_MODULE_IDS.includes(k) && k !== 'home' && PORTAL_STATE_IDS.includes(v))) : undefined,
      template: b.portal.template !== undefined ? (PORTAL_TEMPLATE_IDS.includes(b.portal.template) ? b.portal.template : '') : undefined,
      documents: Array.isArray(b.portal.documents) ? b.portal.documents.slice(0, 50).map(d => ({ id: str(d?.id, 40) || String(Math.random()).slice(2, 10), label: str(d?.label, 120), url: link(d?.url, 600), kind: DOCUMENT_KIND_IDS.includes(d?.kind) ? d.kind : 'link', addedAt: str(d?.addedAt, 40) || new Date().toISOString() })).filter(d => d.label && d.url) : undefined,
      hours: b.portal.hours !== undefined ? str(b.portal.hours, 120) : undefined,
      clearRequest: b.portal.clearRequest === true, // Book it and Not this time (portal revamp): the client's call request is cleared, never written, from here
      /* Prompt 3: the approval list Rob keeps per client; the client's answers come only through the public door. */
      approvals: Array.isArray(b.portal.approvals) ? b.portal.approvals.slice(0, 50).map(a => ({ id: str(a?.id, 40) || String(Math.random()).slice(2, 10), label: str(a?.label, 120), url: link(a?.url, 600), back: link(a?.back, 600), status: ['pending', 'approved', 'changes'].includes(a?.status) ? a.status : 'pending', note: str(a?.note, 400), requestedAt: str(a?.requestedAt, 40) || new Date().toISOString(), respondedAt: str(a?.respondedAt, 40) })).filter(a => a.label) : undefined,
    } : undefined,
    // Prompt 11 additive: Google reviews tracking.
    reviews: b.reviews && typeof b.reviews === 'object' ? {
      nfcCard: !!b.reviews.nfcCard, nfcGivenAt: str(b.reviews.nfcGivenAt, 40), googleLink: link(b.reviews.googleLink),
      baseline: b.reviews.baseline && typeof b.reviews.baseline === 'object' ? { count: Math.max(0, Math.round(Number(b.reviews.baseline.count)) || 0), rating: Math.max(0, Math.min(5, Number(b.reviews.baseline.rating) || 0)), at: str(b.reviews.baseline.at, 40) } : null,
      latest: b.reviews.latest && typeof b.reviews.latest === 'object' ? { count: Math.max(0, Math.round(Number(b.reviews.latest.count)) || 0), rating: Math.max(0, Math.min(5, Number(b.reviews.latest.rating) || 0)), at: str(b.reviews.latest.at, 40) } : null,
      asks: Array.isArray(b.reviews.asks) ? b.reviews.asks.slice(-200).map(a => ({ at: str(a?.at, 40), channel: REVIEW_CHANNEL_IDS.includes(a?.channel) ? a.channel : 'text', result: REVIEW_RESULT_IDS.includes(a?.result) ? a.result : 'asked', note: str(a?.note, 400) })) : [],
      // Site Prompt 2 additive: showcase testimonials, from an ask, a website
      // review submission, or entered by hand.
      testimonials: Array.isArray(b.reviews.testimonials) ? b.reviews.testimonials.slice(0, 100).map(sanitizeTestimonial) : [],
      // Review links: the Visualize review link. Only regenerate and sentAt are the caller's; the token, the counts and the stamps are resolved below.
      visualize: b.reviews.visualize && typeof b.reviews.visualize === 'object' ? { regenerate: b.reviews.visualize.regenerate === true, sentAt: str(b.reviews.visualize.sentAt, 40), sentVia: ['text', 'share'].includes(b.reviews.visualize.sentVia) ? b.reviews.visualize.sentVia : '' } : undefined,
    } : undefined,
    // Manual "I talked to them" log (calls/meetings outside the console).
    contactLog: Array.isArray(b.contactLog)
      ? b.contactLog.slice(-200).map(c => ({
          type: CONTACT_TYPE_IDS.includes(c?.type) ? c.type : 'other',
          at: str(c?.at, 40),
          note: str(c?.note, 600),
        }))
      : undefined,
    bookedOutcome: b.bookedOutcome && typeof b.bookedOutcome === 'object' ? {
      result: ['won', 'lost'].includes(b.bookedOutcome.result) ? b.bookedOutcome.result : 'lost',
      reason: str(b.bookedOutcome.reason, 600),
      at: str(b.bookedOutcome.at, 40),
    } : undefined,
    // The daily cron's rule keys (CRM revamp, step 7): which condition each rule already fired for.
    cronRules: b.cronRules && typeof b.cronRules === 'object' ? Object.fromEntries(CRON_RULE_IDS.filter(id => b.cronRules[id] !== undefined).map(id => [id, str(b.cronRules[id], 60)])) : undefined,
    // CRM revamp, step 5: the deal, from the meeting to the first payment; null clears it.
    deal: b.deal === null ? null : b.deal && typeof b.deal === 'object' ? {
      checkpoints: Object.fromEntries(DEAL_CHECKPOINT_IDS.map(id => { const c = b.deal.checkpoints?.[id]; return [id, c && typeof c === 'object' && c.at ? { at: str(c.at, 40), by: c.by === 'auto' ? 'auto' : 'rob' } : null]; })),
      packageId: str(b.deal.packageId, 40),
      addonIds: Array.isArray(b.deal.addonIds) ? b.deal.addonIds.slice(0, 12).map(x => str(x, 40)).filter(Boolean) : [],
      plan: b.deal.plan && typeof b.deal.plan === 'object' && Number(b.deal.plan.months) >= 1 ? { months: Math.max(1, Math.min(60, Math.round(Number(b.deal.plan.months)))), monthly: Math.max(0, Math.min(100000, Number(b.deal.plan.monthly) || 0)) } : null,
      invoices: sanitizeInvoices(b.deal.invoices) || [],
      contractLink: link(b.deal.contractLink),
      metAt: str(b.deal.metAt, 40),
      stalledSince: str(b.deal.stalledSince, 40),
      /* The quote (prompt 2 of 3): the lines Rob picked, each price his (editable) or free, the given free total, the deposit. */
      quote: b.deal.quote && typeof b.deal.quote === 'object' ? {
        /* The Quotes page adds to a line, never takes away: its kind, its quantity (price and listPrice are for one), and on a custom line Rob's own cost, supplier link and note. Prices keep their cents. */
        lines: Array.isArray(b.deal.quote.lines) ? b.deal.quote.lines.slice(0, 40).map(l => ({
          id: str(l?.id, 40), label: str(l?.label, 120), price: quoteMoney(l?.price), listPrice: quoteMoney(l?.listPrice), free: l?.free === true,
          ...(QUOTE_LINE_KINDS.includes(l?.kind) ? { kind: l.kind } : {}),
          ...(l?.qty !== undefined && Number.isFinite(Number(l.qty)) ? { qty: Math.max(1, Math.min(10000, Math.round(Number(l.qty)))) } : {}),
          ...(l?.kind === 'custom' && l.cost !== undefined && l.cost !== null && Number.isFinite(Number(l.cost)) ? { cost: quoteMoney(l.cost) } : {}),
          ...(l?.kind === 'custom' && link(l.supplierUrl) ? { supplierUrl: link(l.supplierUrl) } : {}),
          ...(l?.kind === 'custom' && str(l.note, 200).trim() ? { note: str(l.note, 200).trim() } : {}),
        })) : [],
        packageId: str(b.deal.quote.packageId, 40),
        retainerPitch: b.deal.quote.retainerPitch !== false,
        givenFree: quoteMoney(b.deal.quote.givenFree),
        total: quoteMoney(b.deal.quote.total),
        deposit: Math.max(0, Math.min(100000, Math.round(Number(b.deal.quote.deposit)) || 0)),
        at: str(b.deal.quote.at, 40),
        /* Which quote this is the summary of (the quotes collection), its number and where it stands. */
        ...(/^[0-9a-f]{24}$/i.test(String(b.deal.quote.quoteId || '')) ? { quoteId: String(b.deal.quote.quoteId) } : {}),
        ...(/^Q-\d{4,8}$/.test(String(b.deal.quote.number || '')) ? { number: String(b.deal.quote.number) } : {}),
        ...(QUOTE_STATUS_IDS.includes(b.deal.quote.status) ? { status: b.deal.quote.status } : {}),
      } : b.deal.quote === null ? null : undefined,
    } : undefined,
    // CRM revamp, step 4: parked until a day, with why; null clears it. And the score the rules computed.
    nurture: b.nurture === null ? null : b.nurture && typeof b.nurture === 'object' ? { until: /^\d{4}-\d{2}-\d{2}$/.test(String(b.nurture.until || '')) ? String(b.nurture.until) : '', reason: str(b.nurture.reason, 120) } : undefined,
    score: b.score !== undefined ? Math.max(0, Math.min(100, Math.round(Number(b.score)) || 0)) : undefined,
    // CRM revamp, step 3: the one open dial list this lead is on ('' when none).
    listId: b.listId !== undefined ? (b.listId === null ? '' : str(b.listId, 64)) : undefined,
    // CRM revamp, step 2: the one thing to do next (api/_lib/nextAction.js). null clears it.
    nextAction: sanitizeNextAction(b.nextAction, str),
    /* CRM revamp, step 1: why a lead was declined. null clears it (Bring
       back); an unknown reason reads as other. */
    declined: b.declined === null ? null : b.declined && typeof b.declined === 'object' ? {
      reason: DECLINE_REASON_IDS.includes(b.declined.reason) ? b.declined.reason : 'other',
      note: str(b.declined.note, 300),
      at: str(b.declined.at, 40),
    } : undefined,
  };
}

/* Every record the CRM opens with: whoever I work with first (client, won, deal, booked), so no number of imported leads can push
 * one out, then the rest newest first, LEADS_MAX in all. */
const LEADS_MAX = 2000;
const WORK_STAGES = ['client', 'won', 'deal', 'booked'];
async function everyLead(col) {
  const read = (stage, max) => (max > 0 ? col.find({ deleted: { $ne: true }, stage }).sort({ createdAt: -1 }).limit(max).toArray() : []);
  const [first, rest] = await Promise.all([read({ $in: WORK_STAGES }, LEADS_MAX), read({ $nin: WORK_STAGES }, LEADS_MAX)]);
  return [...first, ...rest].slice(0, LEADS_MAX);
}

export async function handler(req, res) {
  const db = await getDb();
  const col = db.collection('call_leads');

  if (req.method === 'GET') {
    /* The portal builder: my saved portals (settings.portal.templates), copied onto a portal, never linked. */
    if (req.query?.portalTemplates === '1') {
      const doc = await db.collection('settings').findOne({ _id: 'portal' });
      return res.status(200).json({ templates: sanitizeTemplates(doc?.templates, { check: { url: (v) => v, file: (v) => v } }) });
    }
    // Recently deleted view (?deleted=1): lazily purge anything older than
    // 30 days, then return what's still restorable.
    if (req.query?.deleted === '1') {
      const cutoff = new Date(Date.now() - 30 * 864e5);
      await col.deleteMany({ deleted: true, deletedAt: { $lt: cutoff } });
      const items = await col.find({ deleted: true }).sort({ deletedAt: -1 }).limit(200).toArray();
      return res.status(200).json({ items: items.map(withoutCode) });
    }
    /* The client app: a client's code leaves only as its status (set, when, the lock), never the hash or the salt. */
    const items = await everyLead(col);
    const sent = await sendJson(req, res, 200, { items: items.map(withoutCode) });
    console.log(`[call-leads] ${items.length} records, ${sent ? `${Math.round(sent / 1024)} KB gzipped` : 'not gzipped'}`); // a size, never what is in it
    return undefined;
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const raw = Array.isArray(body.leads) ? body.leads : [body];
    const docs = raw
      .map(sanitize)
      .filter(d => d.business)
      .map(d => {
        for (const k of Object.keys(d)) if (d[k] === undefined || k === 'isTest') delete d[k]; // the test client is only ever made by its own action below
        const now = new Date();
        // Created straight as a client (the Add client flow): clientSince is stamped here too.
        if ((d.stage === 'client' || d.stage === 'won') && !(typeof d.clientSince === 'string' && d.clientSince.trim())) d.clientSince = now.toISOString();
        // CRM revamp, step 4: every new lead lands in triage unless the caller says otherwise (Add client says client).
        return { stage: 'triage', ...d, createdAt: now, updatedAt: now };
      });
    if (!docs.length) return res.status(400).json({ error: 'business name required' });

    // Idempotent import: skip leads whose business name already exists, and
    // never revive a declined record, by name or by phone (step 1 of the revamp).
    const stored = await col.find({}, { projection: { business: 1, phone: 1, stage: 1 } }).toArray();
    const existing = new Set(stored.map(d => d.business));
    const tenDigits = (v) => { const x = String(v ?? '').replace(/\D/g, ''); return x.length === 11 && x.startsWith('1') ? x.slice(1) : x.slice(-10); };
    const declinedNames = new Set(stored.filter(d => d.stage === 'declined').map(d => String(d.business || '').trim().toLowerCase()));
    const declinedPhones = new Set(stored.filter(d => d.stage === 'declined' && tenDigits(d.phone)).map(d => tenDigits(d.phone)));
    const isDeclined = (d) => declinedNames.has(String(d.business || '').trim().toLowerCase()) || (tenDigits(d.phone) && declinedPhones.has(tenDigits(d.phone)));
    const declined = docs.filter(isDeclined).length;
    const fresh = docs.filter(d => !existing.has(d.business) && !isDeclined(d));
    /* A meeting on a new record is written by bookMeeting too (the Google Calendar job), once the record exists. */
    const meetings = fresh.filter(d => d.meeting && d.meeting.date).map(d => ({ business: d.business, meeting: d.meeting }));
    for (const d of fresh) delete d.meeting;
    if (fresh.length) await col.insertMany(fresh);
    for (const m of meetings) {
      const lead = await col.findOne({ business: m.business, deleted: { $ne: true } });
      if (lead) await bookMeeting(db, lead, m.meeting, { write: (s) => col.updateOne({ _id: lead._id }, { $set: s }) });
    }

    // Backfill: an existing lead with no socials yet gets them from a re-import.
    let backfilled = 0;
    for (const d of docs) {
      if (!existing.has(d.business) || isDeclined(d) || !Object.keys(d.socials || {}).length) continue;
      const r = await col.updateOne(
        { business: d.business, $or: [{ socials: { $exists: false } }, { socials: {} }] },
        { $set: { socials: d.socials, updatedAt: new Date() } },
      );
      backfilled += r.modifiedCount;
    }
    return res.status(200).json({ ok: true, inserted: fresh.length, backfilled, skipped: docs.length - fresh.length - backfilled, declined, skippedReasons: declined ? [{ count: declined, reason: 'declined, left alone' }] : [] });
  }

  if (req.method === 'PATCH') {
    // Restore from Recently deleted, clears the tombstone so the lead is
    // visible everywhere again (and import matching treats it as live).
    if (req.body?.action === 'restore') {
      const ids = (Array.isArray(req.body.ids) ? req.body.ids : [])
        .map(x => { try { return new ObjectId(String(x)); } catch { return null; } })
        .filter(Boolean);
      if (!ids.length) return res.status(400).json({ error: 'ids required' });
      /* One test client at a time: a deleted one does not come back beside another. */
      const test = (await col.find({ _id: { $in: ids } }).project({ isTest: 1 }).toArray()).find(isTest);
      if (test && await otherTestClient(db, test._id)) return res.status(409).json({ error: 'You already have a test client. Turn that one off first, then restore this one.' });
      await col.updateMany({ _id: { $in: ids } }, { $set: { deleted: false }, $unset: { deletedAt: '' } });
      return res.status(200).json({ ok: true, restored: ids.length });
    }

    /* Bulk edits (prompt 2 of 3, audit item 19): PATCH { ids: [...], set } is one request for every selected lead. The same
       sanitize, the same whitelist; a stage never rides on a bulk edit (the pipeline guard is per record and the bulk bar only
       sets a priority or a call status); each record gets its next action recomputed on the server mirror when the set touches
       the fields the rule reads, a manual action kept (resolveNextAction), like the daily cron. */
    if (Array.isArray(req.body?.ids) && req.body.set && typeof req.body.set === 'object') {
      const ids = [...new Set(req.body.ids.map(oid).filter(Boolean).map(String))].map(x => oid(x)).slice(0, 200);
      const set = req.body.set;
      if ('stage' in set || 'planner' in set || 'portal' in set || 'reviews' in set || 'meeting' in set) return res.status(400).json({ error: 'stage, planner, portal, reviews and meetings are edited one record at a time' });
      const clean = sanitize(set);
      delete clean.isTest;
      const allowed = {};
      for (const key of Object.keys(clean)) if (key in set && clean[key] !== undefined) allowed[key] = clean[key];
      if (!ids.length || !Object.keys(allowed).length) return res.status(400).json({ error: 'ids and set required' });
      const touches = Object.keys(allowed).some(k => ['callStatus', 'callbackAt', 'meeting', 'checklists', 'bookedOutcome', 'deal'].includes(k)); // the fields the next action rule reads that a bulk edit can carry
      let ctx = null;
      if (touches) {
        const [projects, sets] = await Promise.all([
          db.collection('projects').find({ archived: { $ne: true } }).project({ leadId: 1, stage: 1, schedule: 1, invoices: 1, delivery: 1, releasedAt: 1, deliveredAt: 1, revisions: 1, addonIds: 1, updatedAt: 1 }).toArray(),
          db.collection('concept_sets').find({ deleted: { $ne: true }, archived: { $ne: true } }).project({ leadId: 1 }).toArray(),
        ]);
        ctx = { projects, sets };
      }
      const docs = await col.find({ _id: { $in: ids }, deleted: { $ne: true } }).toArray();
      let updated = 0;
      for (const doc of docs) {
        const one = { ...allowed, updatedAt: new Date() };
        if (ctx) one.nextAction = resolveNextAction({ ...doc, ...allowed }, nextActionFor({ ...doc, ...allowed }, ctx, Date.now()));
        await col.updateOne({ _id: doc._id }, { $set: one }); updated++;
      }
      return res.status(200).json({ ok: true, updated, ids: docs.map(d => String(d._id)) });
    }

    /* Google Calendar (the Google Calendar job): Retry asks Google again for what the meeting still owes it; Invite is Rob's tap
       on the meeting card's sheet, the one path that adds an attendee. */
    /* Task to Google (Calendar job): Retry on a task row asks Google again for what that record's tasks still owe it. */
    /* The portal builder (portal builder job): a business's layout and look, the Main portal, linking a business under this
       client, hiding one, the order and the templates, each through portalBlocks.js's sanitizers (api/_lib/portalAccount.js). */
    if (req.body?.action === 'portal') return portalBuilder(db, req.body, res);
    /* The test client (desktop job, Part 7): made, started fresh or turned off, and nothing else ever writes isTest (api/_lib/testReset.js). */
    if (req.body?.action === 'test-reset') return testReset(db, req.body, res);
    if (req.body?.action === 'gcal-task-retry') {
      const lid = oid(req.body.id);
      const rec = lid ? await col.findOne({ _id: lid, deleted: { $ne: true } }) : null;
      if (!rec) return res.status(404).json({ error: 'not found' });
      const s = await syncTaskEvents(db, rec, rec.checklists || [], { leadId: lid });
      await col.updateOne({ _id: lid }, { $set: { checklists: s.lists, gcalTaskOwed: s.owed, updatedAt: new Date() } });
      const owed = s.lists.some(l => (l.items || []).some(it => it.gcalPending)) || s.owed.length > 0;
      return res.status(owed ? 502 : 200).json(owed ? { error: 'Google did not answer. Try again in a minute.', checklists: s.lists } : { ok: true, checklists: s.lists });
    }
    if (req.body?.action === 'gcal-retry' || req.body?.action === 'gcal-invite') {
      const lid = oid(req.body.id);
      const lead = lid ? await col.findOne({ _id: lid, deleted: { $ne: true } }) : null;
      if (!lead) return res.status(404).json({ error: 'not found' });
      if (req.body.action === 'gcal-invite') { const r = await inviteLead(db, lead); return res.status(r.status).json(r.body); }
      const r = await retryMeeting(db, lead);
      return res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true, gcal: r.gcal, meeting: r.meeting } : { error: r.error || 'Google did not answer. Try again in a minute.', meeting: r.meeting || lead.meeting || null });
    }
    const { id, set } = req.body || {};
    const oidOf = oid(id);
    if (!oidOf || !set || typeof set !== 'object') return res.status(400).json({ error: 'id and set required' });
    const clean = sanitize(set);
    delete clean.isTest; // only { action: 'test-reset' } turns the test client on or off
    /* The pipeline guard (stage regression fix). stage is the one field that
       says whether a record is a lead, booked, or a client, and once it is
       client or won it may only move backwards by an explicit user action:
       the request has to say so with explicit: true, which only the outcome
       dialogs send. A status change, an import, a merge or any other write
       that happens to carry a lower stage is refused with 409 and the
       record is left as it was. */
    /* A booking on a settled record (a client, won, or a linked business) keeps its stage: the pipeline keys ride along
       unwritten instead of turning the booking into a 409 (portal fixes, M2; bookMeeting holds the same rule). */
    if ('meeting' in set && (clean.stage !== undefined || clean.callStatus !== undefined)) {
      const cur = await col.findOne({ _id: oidOf }, { projection: { stage: 1, portal: 1 } });
      if (settledRecord(cur)) { delete clean.stage; delete clean.callStatus; }
    }
    if (clean.stage !== undefined && 'stage' in set) {
      const before = await col.findOne({ _id: oidOf }, { projection: { stage: 1 } });
      const was = before?.stage;
      if ((was === 'client' || was === 'won') && clean.stage !== was && clean.stage !== 'client' && req.body?.explicit !== true) {
        return res.status(409).json({ error: `${before.stage === 'won' ? 'Won' : 'Client'} records only leave that stage through an explicit action.`, stage: was });
      }
    }
    const allowed = {};
    for (const key of Object.keys(clean)) {
      // only fields the caller actually sent, and never write an undefined
      if (key in set && clean[key] !== undefined) allowed[key] = clean[key];
    }
    if (!Object.keys(allowed).length) return res.status(400).json({ error: 'nothing to update' });
    allowed.updatedAt = new Date();
    /* A client without clientSince should not be possible: whatever path
       moves a record to client or won (the Won dialog, Add client, a merge,
       anything) stamps the moment if the record does not carry one already.
       The daily cron backfills the records from before this rule. */
    if ((allowed.stage === 'client' || allowed.stage === 'won') && !(typeof allowed.clientSince === 'string' && allowed.clientSince.trim())) {
      const cur = await col.findOne({ _id: oidOf }, { projection: { clientSince: 1 } });
      if (!(typeof cur?.clientSince === 'string' && cur.clientSince.trim())) allowed.clientSince = new Date().toISOString();
    }

    /* Content Planner: the planner object is full replacement like every
     * other object here, so the token has to be carried forward rather than
     * trusted from the request. A token is minted the first time a client
     * gets a planner record and again only when the caller asks for
     * { planner: { regenerate: true } }, which is the revoke: the old link
     * stops resolving the moment the new token is stored. Turning enabled
     * off keeps the token, so switching it back on revives the same link. */
    /* Client portal (prompt 1): the portal object is merged, never replaced: the token is minted on the first
     * ask and on regenerate (which kills the old link), the PIN is hashed with the session secret as salt and
     * cleared by an empty string, module states and documents replace only what the caller sent; views,
     * lastViewedAt and createdAt are never taken from a request. */
    if (allowed.portal) {
      const before = await col.findOne({ _id: oidOf }, { projection: { portal: 1 } });
      const had = before?.portal || {};
      const asked = allowed.portal;
      const mint = asked.regenerate || !had.token;
      const now = new Date().toISOString();
      allowed.portal = {
        token: !mint ? had.token : randomBytes(18).toString('base64url'),
        createdAt: had.createdAt || now,
        regeneratedAt: asked.regenerate && had.token ? now : (had.regeneratedAt || ''),
        sentAt: asked.sentAt !== undefined ? asked.sentAt : (had.sentAt || ''),
        sentVia: asked.sentVia !== undefined ? asked.sentVia : (had.sentVia || ''),
        views: Number(had.views) || 0,
        lastViewedAt: had.lastViewedAt || '',
        lastPaidSeenAt: had.lastPaidSeenAt || '',
        pin: asked.pin === undefined ? (had.pin || '') : (asked.pin ? hashPin(asked.pin) : ''),
        modules: { ...(had.modules && typeof had.modules === 'object' ? had.modules : {}), ...(asked.modules || {}) },
        template: asked.template !== undefined ? asked.template : (had.template || ''),
        documents: asked.documents !== undefined ? asked.documents : (Array.isArray(had.documents) ? had.documents : []),
        hours: asked.hours !== undefined ? asked.hours : (had.hours || ''),
        approvals: asked.approvals !== undefined ? asked.approvals : (Array.isArray(had.approvals) ? had.approvals : []),
        siteChanges: Array.isArray(had.siteChanges) ? had.siteChanges : [], // written only by the public door
        messages: Array.isArray(had.messages) ? had.messages : [], // Message Rob (portal revamp): written only by the public door
        callRequest: asked.clearRequest ? null : (had.callRequest && typeof had.callRequest === 'object' ? had.callRequest : null), // the time they asked for: the door writes it, Book it and Not this time clear it
        activity: Array.isArray(had.activity) ? had.activity : [], // the ring of views and taps, written only by the public door
        pushDevices: Number(had.pushDevices) || 0, pushAt: had.pushAt || '', pushSeen: Array.isArray(had.pushSeen) ? had.pushSeen : [], lastClientPushAt: had.lastClientPushAt || '', // the client's devices and what they were pushed: the public door and clientPush.js write these
        ...(had.code && typeof had.code === 'object' ? { code: had.code } : {}), // the client's own code (client app job): written only by the code door and Reset code, never by a request
        /* The portal builder: written only by its own op (action: 'portal'), never by this merge; carried forward so a portal save here keeps them. */
        ...Object.fromEntries(['layout', 'look', 'main', 'businesses', 'homeId', 'shown', 'tour', 'lastAnswerAt'].filter(k => had[k] !== undefined).map(k => [k, had[k]])),
      };
      if (asked.template && PORTAL_TEMPLATES[asked.template]) allowed.portal.modules = { ...PORTAL_TEMPLATES[asked.template], ...(asked.modules || {}) };
    }
    /* Review links: reviews is a full replacement object, so the Visualize
     * link rides on the record and is carried forward here. A token is
     * minted when the caller sends reviews.visualize for the first time
     * (Generate review link) and again only on { regenerate: true }, which
     * kills the old link the moment the new token is stored; views,
     * lastViewedAt and createdAt are never taken from the request. */
    if (allowed.reviews) {
      const before = await col.findOne({ _id: oidOf }, { projection: { 'reviews.visualize': 1 } });
      const had = before?.reviews?.visualize || null;
      const asked = allowed.reviews.visualize;
      if (asked || had) {
        const mint = !!asked?.regenerate || !had?.token;
        const now = new Date().toISOString();
        allowed.reviews.visualize = {
          token: mint ? randomBytes(18).toString('base64url') : had.token,
          createdAt: had?.createdAt || now,
          regeneratedAt: asked?.regenerate && had?.token ? now : (had?.regeneratedAt || ''),
          views: Number(had?.views) || 0,
          lastViewedAt: had?.lastViewedAt || '',
          sentAt: asked?.sentAt || had?.sentAt || '',
          sentVia: asked?.sentAt ? (asked.sentVia || '') : (had?.sentVia || ''),
        };
      } else delete allowed.reviews.visualize;
    }
    if (allowed.planner) {
      const before = await col.findOne({ _id: oidOf }, { projection: { planner: 1 } });
      const had = before?.planner || {};
      const regenerate = !!set.planner?.regenerate;
      const mint = regenerate || !had.token;
      allowed.planner = {
        ...allowed.planner,
        token: mint ? randomBytes(24).toString('base64url') : had.token,
        tokenCreatedAt: mint ? new Date().toISOString() : (had.tokenCreatedAt || ''),
        lastViewedAt: had.lastViewedAt || '',
        sentAt: allowed.planner.sentAt !== undefined ? allowed.planner.sentAt : (had.sentAt || ''),
        sentVia: allowed.planner.sentVia !== undefined ? allowed.planner.sentVia : (had.sentVia || ''),
        hashtagSets: allowed.planner.hashtagSets !== undefined ? allowed.planner.hashtagSets : (Array.isArray(had.hashtagSets) ? had.hashtagSets : []),
        /* Planner v2, part 3: written only by the public door and the push helpers, never taken from a request (the same rule as the portal's). */
        alerts: had.alerts && typeof had.alerts === 'object' ? { review: had.alerts.review !== false, today: had.alerts.today !== false, ideas: had.alerts.ideas !== false } : { review: true, today: true, ideas: true },
        pushDevices: Number(had.pushDevices) || 0, pushAt: had.pushAt || '',
        pushSeen: Array.isArray(had.pushSeen) ? had.pushSeen : [], todayPushedOn: had.todayPushedOn || '',
        approvedMonths: Array.isArray(had.approvedMonths) ? had.approvedMonths : [],
      };
      // No early return: this only resolves the token, so a PATCH carrying
      // both planner and showcase still runs the slug logic below.
    }

    // Site Prompt 2: slug generation (first publish) and uniqueness among
    // OTHER published clients. showcase is a full-replacement object (same
    // convention as brand), so the caller always spreads the current
    // lead.showcase forward; this only needs to resolve slug itself.
    if (allowed.showcase) {
      const oid = oidOf;
      const existingLead = await col.findOne({ _id: oid }, { projection: { business: 1, showcase: 1 } });
      const hadSlug = existingLead?.showcase?.slug || '';
      let slug = allowed.showcase.slug;
      if (!slug && allowed.showcase.published) slug = slugify(allowed.showcase.displayName || existingLead?.business || '');
      if (!slug && hadSlug) slug = hadSlug; // never silently wipe an existing slug
      if (slug) {
        let candidate = slug; let n = 2;
        for (;;) {
          const clash = await col.findOne({ _id: { $ne: oid }, 'showcase.published': true, 'showcase.slug': candidate }, { projection: { _id: 1 } });
          if (!clash) break;
          if (allowed.showcase.slug && candidate === allowed.showcase.slug) return res.status(409).json({ error: 'That URL is already in use by another published client.' });
          candidate = `${slug}-${n++}`;
        }
        allowed.showcase.slug = candidate;
      }
      allowed.showcase.updatedAt = new Date();
      return res.status(200).json((await col.updateOne({ _id: oid }, { $set: allowed })) && { ok: true, slug: allowed.showcase.slug });
    }

    /* Task to Google (Calendar job): Rob's own write is the one that moves a task's Google event (api/_lib/taskGcal.js). */
    let syncedLists = null;
    if (allowed.checklists) {
      const tb = await col.findOne({ _id: oidOf }, { projection: { checklists: 1, gcalTaskOwed: 1, stage: 1 } });
      if (tb && needsSync(tb, allowed.checklists)) { const s = await syncTaskEvents(db, tb, allowed.checklists, { leadId: oidOf }); allowed.checklists = s.lists; allowed.gcalTaskOwed = s.owed; syncedLists = s.lists; }
    }
    /* The email system (milestone 6): a deal line marked paid by hand drafts the payment received email. */
    const paidBefore = allowed.deal && Array.isArray(allowed.deal.invoices) ? await col.findOne({ _id: oidOf }, { projection: { deal: 1 } }) : null;
    const wasPaid = paidBefore ? new Set(invoicesOf(dealOf(paidBefore)).filter(o => o.status === 'paid').map(o => o.id)) : null;
    /* A meeting is written by bookMeeting alone (the Google Calendar job): the rest of this write rides along in the same update. */
    let booked = null;
    if ('meeting' in allowed) {
      const before = await col.findOne({ _id: oidOf });
      if (!before) return res.status(404).json({ error: 'not found' });
      const { meeting, ...rest } = allowed;
      /* New meeting on the Calendar asks that its slot be checked at the write, like Billy's booking: still one of Rob's open times
         (the CRM's meetings and Google's busy times off), and free on Google right now. Google unable to say never blocks it. */
      if (req.body?.checkSlot === true && meeting?.date) {
        const at = zoneMeetingMs(meeting.date, meeting.time || '09:00');
        const open = await openTimes(db, await teamDoc(db), Date.now());
        if (!open.slots.includes(new Date(at).toISOString()) || await slotBusyNow(db, at) === true) return res.status(409).json({ error: 'That time was just taken. Pick another.', taken: true });
      }
      booked = await bookMeeting(db, before, meeting, { set: rest, notify: req.body?.notify === true, write: (s) => col.updateOne({ _id: oidOf }, { $set: s }) });
    } else await col.updateOne({ _id: oidOf }, { $set: allowed });
    if (paidBefore) { for (const n of allowed.deal.invoices) { if (n.status === 'paid' && !wasPaid.has(n.id)) { try { await draftEmail(db, { recordId: String(oidOf), invoiceId: n.id, templateId: 'payment_received' }); } catch { /* the line is paid; the draft can be made from the record */ } } } }
    /* Client push (prompt 4): a task for the client or an approval asked is a reason to ping them, six hours apart at most. */
    /* Custom forms: a ticked Requests task marks its request done, an unticked one working again (api/_lib/forms.js). */
    if (allowed.checklists) { try { await syncRequestsFromTasks(db, String(oidOf), allowed.checklists); } catch { /* the task write stands */ } }
    if (allowed.checklists || allowed.portal) { try { await clientPushTick(db, oidOf); } catch { /* the write is done; the sweep tries again */ } }
    return res.status(200).json({ ok: true, ...(booked ? { meeting: booked.meeting, gcal: booked.gcal } : {}), ...(syncedLists ? { checklists: syncedLists } : {}) });
  }

  if (req.method === 'DELETE') {
    // Manual purge of everything in Recently deleted (Settings action).
    if (req.query?.purgeDeleted === '1') {
      const r = await col.deleteMany({ deleted: true });
      return res.status(200).json({ ok: true, purged: r.deletedCount });
    }
    // Soft delete (single ?id= or bulk ?ids=a,b,c): keeps a tombstone so a
    // spreadsheet re-upload won't recreate it; restorable for 30 days.
    const raw = req.query?.ids ? String(req.query.ids).split(',') : (req.query?.id ? [req.query.id] : []);
    const ids = raw.map(x => { try { return new ObjectId(String(x).trim()); } catch { return null; } }).filter(Boolean);
    if (!ids.length) return res.status(400).json({ error: 'id required' });
    // Optional reason ('merged' from the duplicates merge); additive field, ignored otherwise.
    const reason = req.query?.reason === 'merged' ? 'merged' : undefined;
    await col.updateMany({ _id: { $in: ids } }, { $set: { deleted: true, deletedAt: new Date(), ...(reason ? { deletedReason: reason } : {}) } });
    return res.status(200).json({ ok: true, deleted: ids.length });
  }

  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return res.status(405).json({ error: 'method not allowed' });
}