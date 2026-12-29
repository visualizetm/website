/* The client portal as an app (portal revamp, docs/PORTAL-DESIGN.md): the pure half of src/clientapp/PortalApp.jsx.
 *
 * The registry (src/shared/portalModules.js) stays the one source of what a client may see: the door resolves the cards and
 * this file only groups the ones it was handed into the four tabs and You, and reads the few numbers a screen draws from
 * them. A card the door did not send does not exist here. scripts/portal-app-test.mjs holds every function below. */

/* The four tabs, each a path in the app's back tree (src/shell/backTree.js, portalParentOf). You is a sub screen of Home. */
export const PORTAL_TABS = [
  { id: 'home', label: 'Home', icon: 'Home02', path: '/' },
  { id: 'project', label: 'Project', icon: 'Briefcase01', path: '/project' },
  { id: 'money', label: 'Money', icon: 'CurrencyDollar', path: '/money' },
  { id: 'files', label: 'Files', icon: 'Folder', path: '/files' },
];
export const PORTAL_TAB_IDS = PORTAL_TABS.map(t => t.id);

/* Where each module's card lives: src/shared/portalCards.js holds the one map (the builder's default layout reads it too). */
import { CARD_TAB } from '../shared/portalCards.js';
export { CARD_TAB };
/** The tab a card belongs to; a card this page does not know goes to You, never dropped. */
export const tabOfCard = (id) => CARD_TAB[id] || 'you';

/** The resolved cards grouped by tab, each group in the door's order: { home, project, money, files, you, sheet, byId }. */
export function cardsByTab(cards) {
  const out = { home: [], project: [], money: [], files: [], you: [], sheet: [], byId: {} };
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c || typeof c.id !== 'string') continue;
    out[tabOfCard(c.id)].push(c);
    out.byId[c.id] = c;
  }
  return out;
}

/** Next up from you (Home): what waits on the client, each with one button. An approval waiting, an unpaid invoice (the pay
 *  card, unless it is locked), an open task from needs_you. */
export function nextUpFrom(byId = {}) {
  const items = [];
  const appr = Array.isArray(byId.approvals?.items) ? byId.approvals.items.filter(a => a && a.status === 'pending') : [];
  for (const a of appr) items.push({ key: `ap-${a.id}`, kind: 'approval', title: `Approve: ${a.label}`, action: 'Review', id: a.id });
  const pay = byId.pay;
  if (pay && !pay.locked && pay.amountText) items.push({ key: 'pay', kind: 'pay', title: /deposit/i.test(String(pay.label || '')) ? `Pay the ${pay.amountText} deposit` : `Pay: ${pay.label || 'your invoice'}`, action: `Pay ${pay.amountText}`, pastDue: !!pay.pastDue });
  for (const t of Array.isArray(byId.needs_you?.items) ? byId.needs_you.items : []) if (t && t.text) items.push({ key: `t-${t.id || t.text}`, kind: 'task', title: t.text, owner: t.owner || '', action: t.url ? 'Open' : '', url: t.url || '' });
  return items;
}

/** The project's bar: one segment per stage (done, now, next), "Now: <stage>" and a percent (delivered is 100). */
export function projectBar(progress) {
  const stages = Array.isArray(progress?.stages) ? progress.stages.filter(s => s && s.id) : [];
  if (!stages.length) return null;
  const at = Math.max(0, stages.findIndex(s => s.id === progress.stage));
  const last = stages.length - 1;
  const pct = last <= 0 ? 100 : Math.round((at / last) * 100);
  return {
    segments: stages.map((s, i) => ({ id: s.id, label: s.label || s.id, state: i < at ? 'done' : i === at ? 'now' : 'next', line: lineOf(s.line), at: stampOf(s.at) })),
    now: stages[at]?.label || '', at, pct,
  };
}
/* A stage's line and its date come from the card as the door sent them: the line is Rob's plain text for that stage (the card's
   `line`; a card payload never carries a `note`), the date a stamp already on the project (createdAt for the first stage,
   deliveredAt for delivered). Anything that is not a real date is '' and never replaced. */
const lineOf = (v) => (typeof v === 'string' ? v.trim() : '');
const stampOf = (v) => (typeof v === 'string' && v && !Number.isNaN(Date.parse(v)) ? v : '');

/** The panel under the bar for one tapped stage: { id, label, state, text, at }, or null for a stage the bar does not have.
 *  text is that stage's own line; at is that stage's own stamp only, never another stage's date and never today. */
export function stagePanel(progress, stageId) {
  const bar = projectBar(progress);
  const s = bar && bar.segments.find(x => x.id === stageId);
  return s ? { id: s.id, label: s.label, state: s.state, text: s.line, at: s.at } : null;
}

/* The side menu on a computer (portal asks, part 5): open (264px) or a 72px rail, kept on this device under one key. A storage
   that throws (private mode, blocked) reads open and writes nothing. */
export const SIDE_KEY = 'vz-portal-side';
/** 'rail' or 'open' (the default, and the answer on any error). */
export function readSide(storage) { try { return storage && storage.getItem(SIDE_KEY) === 'rail' ? 'rail' : 'open'; } catch { return 'open'; } }
/** Keeps the choice; never throws. */
export function writeSide(storage, v) { try { if (storage) storage.setItem(SIDE_KEY, v === 'rail' ? 'rail' : 'open'); } catch { /* the choice lasts this visit only */ } }

/** The deliverables count line: "3 of 6 done". */
export const doneLine = (items) => { const list = Array.isArray(items) ? items : []; return `${list.filter(d => d && d.done).length} of ${list.length} done`; };

/** A folder's name from the deliverable group (src/lib/projects.js DELIVERABLE_GROUPS: 01 brand, 02 web, 03 print, 04 source). */
const FOLDER = { '01': 'Brand Files', '02': 'Web Files', '03': 'Print Files', '04': 'Source Files', brand: 'Brand Files', web: 'Web Files', print: 'Print Files' };
export const folderName = (group) => FOLDER[String(group || '')] || 'Files';

/** Whether a link is a picture the page can draw (an approval's artwork): an image file, or a Cloudinary image. */
export const isImageUrl = (u) => /^(https?:\/\/|\/)[^\s]+\.(png|jpe?g|webp|gif|svg|avif)(\?[^\s]*)?$/i.test(String(u || '')) || /^https:\/\/res\.cloudinary\.com\/[^\s]+\/image\/upload\//i.test(String(u || ''));

/** A short date for the feed and the rows: "Dec 12". */
export const shortDate = (iso, locale) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale, { month: 'short', day: 'numeric' }); };
/** A call time in the device's own zone: "Tue, Dec 15 at 5:30 PM". */
export const callTime = (iso, locale) => {
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}`;
};

/* ── The call card follows the clock (portal UX fixes) ─────────────────────────────────────────────────────────────────
 * One pure rule for the next call card: what it says, which button is the primary, when Join opens. Rob's zone is New York;
 * the device's own zone is used for the time, and its abbreviation is added only when it differs from New York. */
export const JOIN_OPENS_MS = 10 * 60e3; // Join opens ten minutes before the start
export const CALL_LIVE_MS = 60 * 60e3; // and stays the primary an hour past it (the server hides the card after that)
export const CALL_SOON_MS = 7 * 864e5; // on a phone's Main, a call this close moves up under Needs you
const ROB_ZONE = 'America/New_York';
const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const zoneAbbr = (d, zone, locale) => { try { return new Intl.DateTimeFormat(locale || 'en-US', { timeZone: zone || undefined, timeZoneName: 'short' }).formatToParts(d).find(x => x.type === 'timeZoneName')?.value || ''; } catch { return ''; } };
/** What kind of call a link is: Google Meet, Zoom, or a video call; no link is a phone call. */
export function callKind(meet) {
  if (!meet || meet.phoneCall || !meet.join) return { kind: 'phone', word: 'Phone call' };
  let host = ''; try { host = new URL(meet.join).hostname.toLowerCase(); } catch { host = ''; }
  if (host === 'meet.google.com') return { kind: 'meet', word: 'Google Meet' };
  if (host === 'zoom.us' || host.endsWith('.zoom.us')) return { kind: 'zoom', word: 'Zoom' };
  return { kind: 'video', word: 'Video call' };
}
/** callCardState(meeting, now, { zone, locale }): the card's whole state.
 *  phase: 'none' (no call), 'early' (more than 10 minutes out), 'live' (10 minutes before to an hour after), 'over'.
 *  primary: 'calendar' early (Join is drawn but disabled, "Opens 10 min before"), 'join' live with a link, null otherwise.
 *  line: "Google Meet · 30 min" (the duration only when the end is known), or "Phone call · I'll call you" with no link.
 *  when: "Wed, Dec 23 at 7:30 PM", plus the zone's abbreviation when the device is not on New York time.
 *  book: Book a call shows only with no call; another: "Need another time? Message me" shows with one. */
export function callCardState(meeting, now = Date.now(), { zone, locale } = {}) {
  const at = Date.parse(meeting?.at);
  if (!meeting || !Number.isFinite(at)) return { phase: 'none', primary: null, join: false, joinOpen: false, joinNote: '', line: '', when: '', book: true, another: false, soon: false, withinDay: false };
  const k = callKind(meeting);
  const end = Date.parse(meeting.end);
  const mins = Number.isFinite(end) && end > at ? Math.round((end - at) / 60e3) : 0;
  const line = k.kind === 'phone' ? 'Phone call · I\'ll call you' : `${k.word}${mins ? ` · ${mins} min` : ''}`;
  const z = zone === undefined ? deviceZone() : zone;
  const d = new Date(at);
  const opts = z ? { timeZone: z } : {};
  const base = `${d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', ...opts })} at ${d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', ...opts })}`;
  const when = z && z !== ROB_ZONE ? `${base} ${zoneAbbr(d, z, locale)}`.trim() : base;
  const phase = now < at - JOIN_OPENS_MS ? 'early' : now <= at + CALL_LIVE_MS ? 'live' : 'over';
  const join = k.kind !== 'phone';
  const joinOpen = join && phase === 'live';
  const primary = phase === 'early' ? 'calendar' : joinOpen ? 'join' : null;
  return { phase, primary, join, joinOpen, joinNote: join && phase === 'early' ? 'Opens 10 min before' : '', line, when, kind: k.kind, book: false, another: phase !== 'over',
    soon: at - now <= CALL_SOON_MS && phase !== 'over', withinDay: at - now <= 864e5 && phase !== 'over' };
}

/** A team link as the card shows it (portal UX fixes): never the raw URL, the host and the path's start, then the token's
 *  last four after an ellipsis, "app.visualizeclients.com/f/…Xy12". The Copy button copies the whole link. */
export function teamLinkText(link) {
  let u; try { u = new URL(String(link || '')); } catch { return ''; }
  const parts = u.pathname.split('/').filter(Boolean);
  const tail = parts.pop() || '';
  return `${u.host}/${parts.length ? `${parts.join('/')}/` : ''}…${tail.slice(-4)}`;
}

/** The hello: "Hi Damian", else the business, else "Hi". */
export const helloOf = (client) => (client?.firstName ? `Hi ${client.firstName}` : client?.business ? `Hi ${client.business}` : 'Hi');
/** Initials for the client mark when there is no logo: up to two letters from the business name. */
export const initialsOf = (name) => String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'V';

/** The status line under the hello: the home card's status, or what waits on them. */
export function statusLine(byId = {}, next = nextUpFrom(byId)) {
  if (next.length) return `${next.length} thing${next.length === 1 ? '' : 's'} need${next.length === 1 ? 's' : ''} you.`;
  return byId.home?.status ? `${byId.home.status}.` : 'All set.';
}

/** An area's name on its chip: "Your business card" is "Business card" there, a name with nothing after its "Your" stays whole. */
const areaName = (label) => { const t = String(label || '').replace(/^(your|the|my)\s+(?=\S)/i, ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
/** The change sheet's areas: each pending approval by name, Website when a site change can be asked, Posts when their posts are on, and
 *  Something else. A change to one post is asked for on that post; this one is a message about posts in general. */
export function changeAreas(byId = {}) {
  const out = [];
  for (const a of Array.isArray(byId.approvals?.items) ? byId.approvals.items : []) if (a && a.status === 'pending') out.push({ id: `ap:${a.id}`, label: areaName(a.label), kind: 'approval', approvalId: a.id });
  if (byId.site_changes) out.push({ id: 'website', label: 'Website', kind: 'website', via: 'site_change' });
  else if (byId.progress?.site) out.push({ id: 'website', label: 'Website', kind: 'website', via: 'message' });
  if (byId.planner) out.push({ id: 'posts', label: 'Posts', kind: 'posts', via: 'message' });
  out.push({ id: 'else', label: 'Something else', kind: 'else' });
  return out;
}
/** "This starts round n of max." when the revisions card is there and a round is left to start, else ''. */
export const roundLine = (rev) => { const used = Number(rev?.used); const max = Number(rev?.max); if (!Number.isFinite(used) || !(max > 0)) return ''; return used < max ? `This starts round ${used + 1} of ${max}.` : ''; };
/** The contact card's ready links, checked again at the render: an sms: with digits, a mailto: with one address, else ''. */
export const smsLink = (v) => (/^sms:\+?\d{3,20}$/.test(String(v || '')) ? String(v) : '');
export const mailLink = (v) => (/^mailto:[^\s@/?#]+@[^\s@/?#]+\.[^\s@/?#]+$/.test(String(v || '')) ? String(v) : '');

/* ── The app on a phone and a computer (portal fixes, M4; docs/PORTAL-DESIGN.md, "Sizes") ─────────────────────────────── */
import { normalizeBrandColor, luminance } from '../shared/color.js';
/** The business colour as the primary button, only when white text on it reaches 4.5:1; '' means the kit's own primary
 *  (Visualize Red Deep, --v-red-hover). White's luminance is 1, so the ratio is 1.05 over the colour's luminance plus 0.05. */
export function brandPrimary(color) {
  const hex = normalizeBrandColor(color).hex;
  if (!hex) return '';
  return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? hex : '';
}
/* On a computer a built portal reads in two columns, 8 and 4. The column is the block's type, never placed by hand: what she
   reads and ticks on the left, what she taps or waits for on the right. Rob's order holds inside each column. */
const RIGHT_CARDS = new Set(['meetings', 'book', 'pay', 'files', 'brand_kit', 'documents']);
const RIGHT_TYPES = new Set(['steps', 'button']);
/** 'right' or 'left' for one block. */
export const blockColumn = (b) => (RIGHT_TYPES.has(b?.type) || (b?.type === 'card' && RIGHT_CARDS.has(b.ref)) ? 'right' : 'left');
/** { left, right } in Rob's order. */
export function splitColumns(blocks) {
  const out = { left: [], right: [] };
  (Array.isArray(blocks) ? blocks : []).forEach(b => out[blockColumn(b)].push(b));
  return out;
}
/** The app's width band: 'phone' under 768, 'tablet' to 1023, 'computer' from 1024. */
export const sizeOf = (w) => (w >= 1024 ? 'computer' : w >= 768 ? 'tablet' : 'phone');
/** The offline line with the last read: "You're offline. Showing what was saved at 3:40 PM." */
export function offlineLine(at, locale) {
  const d = new Date(at || '');
  if (Number.isNaN(d.getTime())) return "You're offline. Showing what was saved.";
  return `You're offline. Showing what was saved at ${d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}.`;
}

/* ── The dashboard (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md) ──────────────────────────────────────────────────────
 * Pure helpers the page frame, the Home grid and the Money cards read. Presentation only: nothing here decides what she sees. */

/** The line under a page's title. Home says whether anything waits on her; Project, Money and Files each have one fixed line;
 *  a tab Rob named himself has none. */
export const PAGE_LINES = {
  project: 'Where your project stands, step by step.',
  money: "What you've paid and what's due.",
  files: 'Everything I made for you, in one place.',
};
export const homeLine = (n) => (Number(n) > 0 ? "Here's what needs you." : "You're all caught up.");
/** The breadcrumb on a computer: "Legacy Therapy / Home", "All businesses / Home". */
export const crumbOf = (place, page) => [place, page].filter(Boolean).join(' / ');
/** The account's businesses with their counts as of now. The account is read once and what they do inside a business is not in it, so a
 *  business read since then counts from its own answer: newer(id) is that business's list, or null when the account's read is the later one. */
export const countedNow = (businesses, newer) => (Array.isArray(businesses) ? businesses : []).map((b) => { const own = newer(b.id); return Array.isArray(own) && own.length !== b.needsCount ? { ...b, needsCount: own.length } : b; });
/** How many things wait on her on this Home: the Main portal's pooled needs, else Next up from you. */
export const needsCountOf = (data, byId = {}) => (data?.account ? (Array.isArray(data.account.needs) ? data.account.needs.length : 0) : nextUpFrom(byId).length);

/** An amount as the big money figure draws it: { whole: '$1,250', cents: '.00' }. Text that is not a dollar amount comes back
 *  whole with no cents; a whole dollar amount gets '.00' so every figure reads the same. */
export function splitMoney(text) {
  const t = String(text ?? '').trim();
  const m = /^(-?\$\s?[\d,]+)(\.\d{1,2})?$/.exec(t);
  if (!m) return { whole: t, cents: '' };
  return { whole: m[1], cents: m[2] ? m[2].padEnd(3, '0') : '.00' };
}

/* The Home grid on a computer: three columns, each block spanning what its type sets, never placed by hand. Rob's order holds; a
   type the grid does not know spans one column. On a phone every block is one column, in the same order. */
const TYPE_SPAN = { heading: 3, text: 3, divider: 3, businesses: 3, needs: 2, form: 2, picture: 2, steps: 1, button: 1, tasks: 1, projects: 1 };
/* Home's own cards read the same table by their own ref: an ask, the forms card, the quick actions and From Rob are one column
   each, so a review ask (two) and one ask fill a row. */
const CARD_SPAN = { needs_you: 2, approvals: 2, review: 2, meetings: 1, book: 1, pay: 1, invoices: 1, plan: 1, retainer: 1, progress: 1, planner: 1, files: 1, brand_kit: 1, documents: 1, home: 1,
  ask: 1, forms: 1, quick: 1, feed: 1 };
/** 1, 2 or 3 columns for one block. */
export const blockSpan = (b) => {
  if (!b || typeof b !== 'object') return 1;
  const n = b.type === 'card' ? CARD_SPAN[b.ref] : TYPE_SPAN[b.type];
  return n === 2 || n === 3 ? n : 1;
};

/** A due day ('YYYY-MM-DD') in words, always en-US and read at local noon so no zone moves the day: "Mon, Dec 21". Else ''. */
export function dayWords(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
/** Urgency in words, the colour only backing it up (Home, Needs you and Money share it): "Due Mon, Dec 21", "Past due since
 *  Mon, Dec 21", "Past due" with no day, else ''. */
export const dueWords = (ymd, late = false) => { const d = dayWords(ymd); return d ? (late ? `Past due since ${d}` : `Due ${d}`) : (late ? 'Past due' : ''); };

/* ── Opening the app and Home (portal next, docs/portal-approved/SPEC.md sections 4 and 8) ────────────────────────────────────
 * The greeting by the clock in their hand, the small cards under the next thing, and the one true line of the welcome. Every
 * sentence is made from what the door sent; a fact it did not send is left out, never guessed. The list itself, its order and
 * its words are src/shared/portalNeeds.js. */
import { needWords, needsLine, newYorkDay, payName, payOwed } from '../shared/portalNeeds.js';
import { safeHref } from './safeUrl.js';

/** Morning is 5:00 to 11:59, afternoon 12:00 to 4:59 PM, evening 5:00 PM to 4:59 AM, by the device's own clock. */
export function partOfDay(date = new Date()) {
  const h = new Date(date).getHours();
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening';
}
/** The greeting: what Rob typed for a Main portal, else "Good evening, Damian", else the business, else "Good evening". */
export function greetingOf(date, client, typed = '') {
  const own = lineOf(typed);
  if (own) return own;
  const name = lineOf(client?.firstName) || lineOf(client?.business);
  return `Good ${partOfDay(date)}${name ? `, ${name}` : ''}`;
}
/** One name for one part of one day, "2026-12-28 evening": the welcome plays once for each. The evening runs past midnight, so
 *  1 AM belongs to the evening before it. */
export function partKey(date = new Date()) {
  const d = new Date(date);
  if (d.getHours() < 5) d.setDate(d.getDate() - 1);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${partOfDay(date)}`;
}

/* A call's day and time where they are, in English like the rest of the page. away is their zone's name when it is not New York. */
function callWords(call, now, zone) {
  const z = zone === undefined ? deviceZone() : zone;
  const d = new Date(call.at);
  const say = (o, t = d) => t.toLocaleString('en-US', { ...o, ...(z ? { timeZone: z } : {}) });
  const day = (t) => say({ year: 'numeric', month: 'numeric', day: 'numeric' }, t);
  return { time: say({ hour: 'numeric', minute: '2-digit' }), weekday: say({ weekday: 'short' }), date: say({ month: 'short', day: 'numeric' }),
    today: day(d) === day(new Date(now)), away: z && z !== ROB_ZONE ? zoneAbbr(d, z, 'en-US') : '' };
}
/** Whether the call is the next thing: from ten minutes before it to an hour after its start, the call card's own rule. */
export const callIsNext = (call, now = Date.now()) => callCardState(call, now).phase === 'live';
/** The call as the next thing card says it, or null when it is not: { kind, title, line, verb, join }. verb and join are '' for
 *  a phone call, because there is nothing to open. */
export function callNext(call, now = Date.now(), { zone } = {}) {
  const join = safeHref(call?.join);
  const s = callCardState(call ? { ...call, join } : null, now, { zone, locale: 'en-US' });
  if (s.phase !== 'live') return null;
  const w = callWords(call, now, zone);
  return { kind: 'call', title: `Our call ${now < Date.parse(call.at) ? 'is' : 'started'} at ${w.time}`, line: s.line, verb: s.joinOpen ? 'Join' : '', join: s.joinOpen ? join : '' };
}

/** The small cards under the next thing, three at most: { id, kind, icon, title, value, line, segments? }, no action in any (each
 *  card opens its page). In this order: the project's step, the next call within seven days, what goes out this week, and a
 *  payment that waits and is not already the next thing. When all four are true the posts go: they are approved, so they ask
 *  nothing of anyone, and Posts has its own place in the menu. A project, a call and money each lose more by being missed.
 *    nextKind  the kind of the next thing, or '' ('call' while the call leads)
 *    progress  the progress card        call  the next call        pay  the pay card
 *    posts     how many go out this week (postsGoingOut) */
export function homeCards({ nextKind = '', progress, call, posts = 0, pay, now = Date.now(), zone } = {}) {
  const out = [];
  const bar = projectBar(progress);
  const at = bar ? bar.segments.findIndex(s => s.id === progress.stage) : -1; // a step the track does not have is not a step
  if (at >= 0 && progress.stage !== 'delivered') {
    const name = lineOf(progress.name);
    out.push({ id: 'project', kind: 'project', icon: 'Briefcase01', title: 'Project', value: bar.segments[at].label, line: [`Step ${at + 1} of ${bar.segments.length}`, name !== 'Your project' && name].filter(Boolean).join(' · '),
      segments: bar.segments.map(({ id, state }) => ({ id, state })) });
  }
  const c = callCardState(call, now);
  if (nextKind !== 'call' && c.phase === 'early' && c.soon) {
    const w = callWords(call, now, zone);
    out.push({ id: 'call', kind: 'call', icon: 'PhoneCall01', title: 'Our call', value: `${w.today ? 'Today' : w.weekday}, ${w.time}`, line: [w.date, w.away].filter(Boolean).join(' · ') });
  }
  const going = Math.floor(Number(posts));
  if (going > 0 && Number.isFinite(going)) out.push({ id: 'posts', kind: 'posts', icon: 'Calendar', title: 'Posts', value: `${going} going out`, line: 'This week' });
  const today = newYorkDay(now);
  if (nextKind !== 'pay' && payOwed(pay, today)) {
    const late = needWords({ ...pay, kind: 'pay' }, { todayKey: today }).late;
    out.push({ id: 'pay', kind: 'pay', icon: 'CreditCard01', title: 'Payments', value: `${pay.amountText} ${late ? 'past due' : 'due'}`, line: payName(pay) });
  }
  return out.length > 3 ? out.filter(x => x.id !== 'posts') : out;
}

/** The welcome's one line. '' until the answer is in and holds a count, because the greeting alone is true and "nothing waits" may
 *  not be. Then what needs them, else a call today, else "You're all caught up." (Home, under it, says "Here's where things stand.") */
export function welcomeLine({ needs, call, known = false, now = Date.now(), zone } = {}) {
  const n = Array.isArray(needs) ? needs.length : needs;
  if (!known || typeof n !== 'number' || !Number.isFinite(n)) return '';
  if (n > 0) return needsLine(n);
  const phase = callCardState(call, now).phase;
  const w = phase === 'early' || phase === 'live' ? callWords(call, now, zone) : null;
  return w?.today ? `Your call with me is today at ${w.time}.` : "You're all caught up.";
}

const PAGE_WORDS = [['posts', 'posts'], ['money', 'payments'], ['files', 'files']];
/** The first welcome's sentence, naming only the pages they have: "Your posts, payments, files and anything I need from you are
 *  all here." pages are the menu's ids, or rows with one. A project is named only when it is all there is. */
export function pagesLine(pages) {
  const ids = (Array.isArray(pages) ? pages : []).map(p => (typeof p === 'string' ? p : p?.id));
  const named = PAGE_WORDS.filter(([id]) => ids.includes(id)).map(([, word]) => word);
  const list = named.length ? named : ids.includes('project') ? ['project'] : [];
  return list.length ? `Your ${list.join(', ')} and anything I need from you are all here.` : 'Anything I need from you shows up here.';
}

/** The pages a two business account has, for that sentence on All businesses, whose own menu is Home alone: what the walkthrough's
 *  steps say its businesses hold between them. */
export const pagesOfSteps = (steps) => { const has = (id) => Array.isArray(steps) && steps.includes(id); return [...(has('approve') ? ['posts'] : []), ...(has('find') ? ['money', 'files'] : [])]; };

/* ── What opens over Home (portal next, SPEC sections 4 and 5) ── */

const NEED_ICON = { pay: 'CreditCard01', form: 'File06', ask: 'MessageCircle01', posts: 'Calendar', approval: 'Image01', review: 'Star01', call: 'PhoneCall01' };
/** The icon of one thing that needs them, the same on the next thing and in the list. Anything else is a task. */
export const needIcon = (item) => NEED_ICON[item?.kind] || 'CheckCircle';

const PATH_ID = /^[A-Za-z0-9_-]{1,64}$/; // what the shell's routes match, so a path made here always opens a screen
/** Where one thing that needs them opens, inside its business when it carries one (All businesses): '/approve/<id>',
 *  '/b/<biz>/task/<id>'. '' for a payment, which opens as a sheet over the page. With no usable id, the list itself. */
export function needPath(item) {
  const at = (base, id) => (PATH_ID.test(String(id || '')) ? `${base}/${id}` : '/needs');
  let path = '/needs';
  switch (item?.kind) {
    case 'pay': return '';
    case 'approval': path = at('/approve', item.ref); break;
    case 'form': path = at('/forms', item.ref); break;
    case 'ask': path = at('/ask', item.ref); break;
    case 'task': path = at('/task', item.itemId); break;
    case 'posts': path = '/posts/review'; break;
    case 'review': path = '/review'; break;
    default: break;
  }
  return item?.biz && PATH_ID.test(String(item.biz)) ? `/b/${item.biz}${path}` : path;
}

/** "Approve your business card" with a small first letter, for the middle of a line; "NFC card" and "I need your logo" keep theirs. */
const lowerFirst = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** The Done screen's one filled button, "Next: pay $200": the thing's own verb when it says what happens, else its title. A title
 *  too long for a button is "one more thing", never half a sentence. words is what needWords answers. */
export function nextVerb(item, words) {
  const own = ['pay', 'review'].includes(item?.kind) || (item?.kind === 'posts' && /\d/.test(String(words?.verb || '')));
  const t = item?.kind === 'ask' ? 'answer my question' : item?.kind === 'form' && Number(item.answered) > 0 ? 'finish your questions' : lowerFirst(String((own ? words?.verb : words?.title) || '').replace(/[.!]+$/, ''));
  return `Next: ${t && t.length <= 44 ? t : 'one more thing'}`;
}

/** One line of Latest from me as I would say it. The door builds its lines around the names I typed, so "I sent Your business card for
 *  your OK.", "I started Website." and "You approved Home page design." become "your business card", "your website" and "your home page design" (the name the ask itself
 *  gives it), and money that landed gets a thank you. Any line that is not one of these is said as it came. */
export function feedWords(e) {
  const t = lineOf(e?.text);
  const paid = /^Payment received: (\$[\d,.]*\d)\.$/.exec(t);
  if (paid) return `I got your payment of ${paid[1]}. Thank you.`;
  const said = /^(I sent|I started|You approved|You asked for changes on) (.+?)( for your OK)?\.$/.exec(t);
  const name = said && /^Approve (\S.*)$/.exec(needWords({ kind: 'approval', label: said[2] }).title);
  return name ? `${said[1]} ${name[1]}${said[3] || ''}.` : t;
}

/** An approval's own name over its picture: "Approve your business card" says "Your business card". */
export const approvalName = (title) => { const t = String(title || '').replace(/^Approve\s+/, ''); return t ? t[0].toUpperCase() + t.slice(1) : 'What I made'; };
/** The question before a final yes: "Approve your business card?" A label that is a sentence of its own gets the plain one. */
export const approveAsk = (title) => { const t = String(title || '').replace(/[.!?]+$/, ''); return /^Approve\s+\S/.test(t) ? `${t}?` : 'Approve this one?'; };

const DOING = new Set(['kickoff', 'design', 'build', 'delivery']); // the stages whose own line says what I am on
/** What I am on now, for the caught up card: "I'm on round 2 of your website changes now.", "I'm building it out." '' when the project is
 *  delivered, when the round is not counted yet and when the stage is not one I know: a line that is not true is not said. */
export function doingLine(progress, revisions) {
  const stage = progress?.stage;
  if (stage === 'revisions') { const used = Number(revisions?.used); const site = (Array.isArray(progress.stages) ? progress.stages : []).some(s => s?.id === 'build') ? 'website ' : ''; return Number.isInteger(used) && used > 0 ? `I'm on round ${used} of your ${site}changes now.` : ''; } // only a website has pages to build
  const line = String(progress?.line || '').trim().replace(/[.\s]+$/, '');
  return DOING.has(stage) && line ? `${line}.` : '';
}

/** The line under the amount on the Pay sheet: "Payment 3 of 6. Due today.", "Deposit. Was due Sun, Dec 20.", or only its name. A
 *  day behind them is said whole, and the money owed on a day that is not known is "Past due" only when the server says so. */
export function payLine(pay, todayKey = '') {
  if (!pay) return '';
  const day = dayWords(pay.due);
  const due = String(pay.due || '').slice(0, 10);
  const days = day && dayWords(todayKey) ? Math.round((Date.parse(due) - Date.parse(String(todayKey).slice(0, 10))) / 864e5) : NaN;
  const late = Number.isNaN(days) || days === 0 ? !!pay.pastDue : days < 0;
  const when = !day ? (late ? 'Past due' : '') : late ? `Was due ${days === 0 ? 'today' : day}` : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due ${day}`;
  return [payName(pay), when].filter(Boolean).map(t => `${t}.`).join(' ');
}
/** What a payment that just landed was, on a plan only: "That's 3 of 6. The next one is $200 on Thu, Jan 28.", and on the last one
 *  "That's all 6." The next one is said only when plan (the read that says it landed) names it: the one after this, with its day. */
export function paidLine(pay, plan) {
  const n = Number(pay?.n); const of = Number(pay?.of);
  if (!Number.isInteger(n) || !Number.isInteger(of) || n < 1 || of < 2 || n > of) return '';
  const day = Number(plan?.n) === n + 1 && Number(plan?.of) === of && plan.nextAmountText ? dayWords(plan.nextDue) : '';
  return n === of ? `That's all ${of}.` : `That's ${n} of ${of}.${day ? ` The next one is ${plan.nextAmountText} on ${day}.` : ''}`;
}

/** The payment that waits: the one on their list. The pay card can hold another (a plan's next payment, while an extra round is past
 *  due), so it is only read when the list has none. */
export const payWaiting = (needs, card) => (Array.isArray(needs) ? needs : []).find(n => n?.kind === 'pay') || card || null;
/** The Pay sheet for a payment on the list: its own amount, day and ways to pay, so the sheet says what the button said. */
export const payInvoice = ({ label, amountText, methods, due, pastDue, short, n, of, biz } = {}) => ({ label, amountText, methods, due, pastDue, short, n, of, biz });
/** One payment, the same wherever it is said: its business, its name, its amount and its day. */
export const payKey = (pay, biz = '') => [pay?.biz || biz || '', pay?.label || '', pay?.amountText || '', String(pay?.due || '').slice(0, 10)].join('|');
/** How long the note that they went to pay it stands: three days, then Pay stands alone again. */
export const stillPaying = (at, now) => Number.isFinite(at) && now - at < 3 * 86400000 && now - at > -60000;
/** Whether a payment that just landed may open Done by itself: at the Pay sheet, or on Home or the list with nothing open over it. In
 *  the middle of anything else it stays the message at the bottom (decision 86: never over something they are typing). */
export const paidMayOpen = ({ atPay = false, otherSheet = false, screen = '' } = {}) => atPay || (!otherSheet && (!screen || screen === 'home' || screen === 'needs'));

/** The payment they went to make is paid on this read, told by its own row: the same name and day, now paid. The door says `paid` once
 *  only, and an answer that a newer read overtook is never used, so the row is what stays true. */
export function nowPaid(pay, invoices) {
  return !!pay?.label && (Array.isArray(invoices?.rows) ? invoices.rows : []).some(r => r?.status === 'paid' && r.label === pay.label && String(r.due || '') === String(pay.due || ''));
}

const theirs = (t) => t?.addedBy === 'client';
/** The rows of Your tasks on Needs you: the ones they wrote, then any I gave them that are already ticked (so a wrong tick can be
 *  undone), what is open first. One I gave them that still waits is in the list above, so it is left out here, unless that list does
 *  not hold it (it stops at forty, and it can fail to load): a task is never in neither place. */
export function ownTasks(mine, needs) {
  const above = new Set((Array.isArray(needs) ? needs : []).filter(n => n?.kind === 'task').map(n => String(n.itemId)));
  const rows = (Array.isArray(mine) ? mine : []).filter(t => t && (theirs(t) || t.done || !above.has(String(t.itemId))));
  const rank = (t) => (t.done ? 2 : 0) + (theirs(t) ? 0 : 1);
  return rows.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map(x => x.t);
}

/** The files by group, each behind its own project's lock: files already paid for stay open while another project's are not. A group
 *  that does not say goes by the card's own word. A link is only ever there once its group is open. */
export function fileGroups(files) {
  return (Array.isArray(files?.groups) ? files.groups : []).filter(Boolean).map(g => {
    const open = typeof g.unlocked === 'boolean' ? g.unlocked : files.unlocked === true;
    return { group: g.group, open, items: (Array.isArray(g.items) ? g.items : []).map(it => ({ label: it.label, href: open && it.url ? safeHref(it.url) : '' })) };
  });
}

/** Whether they have Alerts: pings for this phone, or Posts, whose three switches are nowhere else. All businesses always does. */
export const hasAlerts = (byId, main = false) => !!(main || byId?.notifications || byId?.planner);
/** Whether Tell me when shows under the ping switch: once a phone of theirs gets pings, this one or another. With my Notifications card
 *  off nothing says how many do, so it shows. */
export const tellsWhen = (on, card, main = false) => !!on || Number(card?.devices) > 0 || (!card && !main);

/** What renews on Payments: { active, paused, offer }, one at a time. A plan that is paused is still theirs, so it is named and never
 *  offered as if it were new; `offer` is whether After launch shows (a delivered project and no plan of theirs). */
export function monthlyOf(ret, delivered = false) {
  const r = ret && !ret.locked ? ret : null;
  const active = r?.mode === 'active' ? r : null; const paused = r?.mode === 'paused' ? r : null;
  return { active, paused, offer: !!delivered && !active && !paused };
}
