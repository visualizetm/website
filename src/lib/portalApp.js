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

/* Where each module's card lives: src/shared/portalBlocks.js holds the one map (the builder's default layout reads it too). */
import { CARD_TAB } from '../shared/portalBlocks.js';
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

/** The change sheet's areas: each pending approval by name, Website when a site change can be asked, and Something else. */
export function changeAreas(byId = {}) {
  const out = [];
  for (const a of Array.isArray(byId.approvals?.items) ? byId.approvals.items : []) if (a && a.status === 'pending') out.push({ id: `ap:${a.id}`, label: a.label, kind: 'approval', approvalId: a.id });
  if (byId.site_changes) out.push({ id: 'website', label: 'Website', kind: 'website', via: 'site_change' });
  else if (byId.progress?.site) out.push({ id: 'website', label: 'Website', kind: 'website', via: 'message' });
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
