/* The portal builder's blocks (portal builder job, docs/PORTAL-DESIGN.md "The builder"). Mirrored byte for byte in
 * api/_lib/portalBlocks.js (a serverless function cannot import src/; the one import below resolves to the portal registry
 * beside each copy); scripts/portal-blocks-test.mjs asserts it.
 *
 * A portal is a layout: { tabs: [{ id, name, icon, blocks: [block] }] }, at most four tabs and thirty blocks a tab. A block is
 * always the one shape { id, type, title, text, label, action, url, ref }, every field a string, the unused ones ''.
 *
 *   Your blocks   heading, text, button, picture, divider: words and links Rob writes
 *   Live blocks   card (ref: a module id: that module's card, Rob's title and text over it when set), form (ref: a form id of
 *                 this lead), tasks, projects; and on the Main portal only, needs and businesses
 *
 * sanitizeLayout() is the only way a layout gets in (the same pattern as docBlocks and formFields): an unknown type, an unknown
 * button action, a link that is not safe and a picture off the studio's cloud are dropped, never stored. The one thing this file
 * cannot know (whether a link or an upload is safe) is handed in by the caller as `check: { url, file }`.
 *
 * Tips (inline forms job, docs/INLINE-FORMS-DECISIONS.md): any block may carry `tip`, Rob's own line above it (140 characters at
 * most), kept only when he wrote one; none means the stock tip for that kind of block (tipKeyOf, the words in COPY.clientApp.tips).
 * Show tips is `tipsOn` on a business's look and on the Main portal, stored only as false (off), so on is the default.
 *
 * Start open (portal next, docs/portal-approved/SPEC.md section 7): a form block is one closed row on her page (its title, how many
 * are answered, Continue) and opens in place; `startOpen: true` on a form block, and on nothing else, starts it open.
 *
 * A lead with no portal.layout draws defaultLayout(lead): today's four tabs (Home, Project, Money, Files) as card blocks from its
 * modules, so nobody sees a change until Rob edits. Reset to default is an unset of portal.layout and nothing else. */
import { PORTAL_MODULES, portalStateOf, portalBusiness, portalBrandHex } from './portalModules.js';

export const LAYOUT_CAPS = { tabs: 4, blocks: 30, tabName: 20, title: 80, text: 400, label: 40, url: 600, ref: 64, greet: 80, intro: 200, short: 40, initials: 3, status: 80, templates: 20, templateName: 60, steps: 8, stepsMin: 2, step: 40, stepLine: 160, tip: 140 };
export const TAB_ICONS = ['home', 'tasks', 'money', 'files', 'calls', 'project', 'star'];
/** The Untitled UI glyph each tab icon draws. */
export const TAB_ICON_GLYPH = { home: 'Home02', tasks: 'CheckSquare', money: 'CurrencyDollar', files: 'Folder', calls: 'PhoneCall01', project: 'Briefcase01', star: 'Star01' };

export const BLOCK_TYPES = [
  { id: 'heading', group: 'yours', label: 'Heading', icon: 'Heading01', line: 'A title for a part of the page' },
  { id: 'text', group: 'yours', label: 'Text', icon: 'AlignLeft', line: 'A few lines in your words' },
  { id: 'button', group: 'yours', label: 'Button', icon: 'CursorClick01', line: 'One tap: book, pay, a link, a form' },
  { id: 'picture', group: 'yours', label: 'Picture', icon: 'Image01', line: 'An image from your uploads' },
  { id: 'divider', group: 'yours', label: 'Divider', icon: 'Minus', line: 'A line between parts' },
  { id: 'steps', group: 'yours', label: 'Steps', icon: 'CheckDone01', line: 'Where they are: step 2 of 5, and what it is' },
  { id: 'card', group: 'live', label: 'Card', icon: 'LayersThree01', line: 'A live card: payment, next call, files and more' },
  { id: 'form', group: 'live', label: 'Form', icon: 'ClipboardCheck', line: 'One of this client\'s forms, with its progress' },
  { id: 'tasks', group: 'live', label: 'Tasks', icon: 'CheckSquare', line: 'Their tasks to tick, and what you are on' },
  { id: 'projects', group: 'live', label: 'Projects', icon: 'Briefcase01', line: 'Each project and where it stands' },
  { id: 'needs', group: 'live', label: 'Needs you', icon: 'Bell01', line: 'Everything waiting on them, every business', main: true },
  { id: 'businesses', group: 'live', label: 'Businesses', icon: 'Grid01', line: 'A card for each business', main: true },
];
export const BLOCK_TYPE_IDS = BLOCK_TYPES.map(t => t.id);
export const MAIN_ONLY = BLOCK_TYPES.filter(t => t.main).map(t => t.id);
export const blockTypeOf = (id) => BLOCK_TYPES.find(t => t.id === id) || null;

/* What a button does when it is tapped. `needs`: url (a link), form (one of this lead's forms), business (a linked business),
 * phone (optional: Rob's own number when it is empty). */
export const BUTTON_ACTIONS = [
  { id: 'calendly', label: 'Book a call on my calendar', word: 'Book a call', needs: 'url?' },
  { id: 'link', label: 'Open a link', word: 'Open', needs: 'url' },
  { id: 'form', label: 'Open a form', word: 'Start', needs: 'form' },
  { id: 'pay', label: 'Pay the oldest open invoice', word: 'Pay' },
  { id: 'message', label: 'Message me', word: 'Message Rob' },
  { id: 'call', label: 'Call me', word: 'Call Rob', needs: 'phone?' },
  { id: 'text', label: 'Text me', word: 'Text Rob', needs: 'phone?' },
  { id: 'request', label: 'Ask for a call time', word: 'Ask for a call' },
  { id: 'upload', label: 'Send me a file', word: 'Send a file' },
  { id: 'review', label: 'Leave a review', word: 'Leave a review' },
  { id: 'approve', label: 'Open approvals', word: 'Review and approve' },
  { id: 'business', label: 'Open a business', word: 'Open', needs: 'business' },
];
export const BUTTON_ACTION_IDS = BUTTON_ACTIONS.map(a => a.id);
export const buttonActionOf = (id) => BUTTON_ACTIONS.find(a => a.id === id) || null;

/* Where each module's card lives in the four tab app (portal revamp): Home if it asks the client to act, Project if it is about
 * the work, Money if it carries an amount, Files if it is a file, else You. contact is not a screen's card: it feeds the Message
 * Rob sheet. src/lib/portalApp.js reads this same map. */
export const CARD_TAB = {
  home: 'home', needs_you: 'home', planner: 'home', meetings: 'home', book: 'home',
  approvals: 'project', progress: 'project', revisions: 'project', concepts: 'project', site_changes: 'project',
  pay: 'money', plan: 'money', invoices: 'money', retainer: 'money',
  files: 'files', brand_kit: 'files', documents: 'files',
  review: 'you', referral: 'you', reorder: 'you', notifications: 'you', their_reviews: 'you', showcase: 'you',
  contact: 'sheet',
};
/** The modules a card block may show: every one but home (the header) and contact (the Message Rob sheet). */
export const CARD_REFS = PORTAL_MODULES.map(m => m.id).filter(id => id !== 'home' && id !== 'contact');
/** What Rob's builder calls a card: its own name, said the way he would. */
export const CARD_LABEL = { pay: 'Payment due', invoices: 'Paid so far', plan: 'Payment plan', retainer: 'Retainer', meetings: 'Next call', book: 'Book a call', progress: 'Project progress', revisions: 'Revisions', needs_you: 'Their to do', files: 'Files', brand_kit: 'Brand kit', approvals: 'Approvals', concepts: 'Concepts', planner: 'Content planner', review: 'Review ask', their_reviews: 'Their reviews', documents: 'Documents', reorder: 'Reorder print', site_changes: 'Site changes', referral: 'Referral', showcase: 'Showcase', notifications: 'Notifications' };

export const DEFAULT_TABS = [
  { id: 'home', name: 'Home', icon: 'home' },
  { id: 'project', name: 'Project', icon: 'project' },
  { id: 'money', name: 'Money', icon: 'money' },
  { id: 'files', name: 'Files', icon: 'files' },
];

const blank = { id: '', type: '', title: '', text: '', label: '', action: '', url: '', ref: '' };
const line = (v, n) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const idOf = (v) => (/^[A-Za-z0-9_-]{1,32}$/.test(String(v ?? '')) ? String(v) : '');
const refOf = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v ?? '')) ? String(v) : '');
const phoneOf = (v) => { const d = String(v ?? '').replace(/[^\d+]/g, ''); return /^\+?\d{7,15}$/.test(d) ? d : ''; };
/** A colour as #rrggbb, or ''. */
export const hexColor = (v) => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v ?? '').trim()); return m ? `#${(m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1]).toLowerCase()}` : ''; };
/** Up to three letters or digits, upper case: what a business badge reads. */
export const initialsFrom = (name) => String(name || '').trim().split(/[\s&+/-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'V';

/** A card block for one module, as defaultLayout writes it. */
export const cardBlock = (ref) => ({ ...blank, id: `d-${ref}`.replace(/_/g, '-'), type: 'card', ref });

/** One block through the whitelist, or null (an unknown type, a Main portal block on a business, a button whose link is not safe). */
export function sanitizeBlock(raw, { kind = 'business', check = {} } = {}) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const type = BLOCK_TYPE_IDS.includes(b.type) ? b.type : '';
  if (!type) return null;
  if (MAIN_ONLY.includes(type) && kind !== 'main') return null;
  const tip = line(b.tip, LAYOUT_CAPS.tip);
  const out = { ...blank, id: idOf(b.id), type, title: line(b.title, LAYOUT_CAPS.title), text: para(b.text, LAYOUT_CAPS.text), ...(tip ? { tip } : {}) };
  const url = (v) => (typeof check.url === 'function' ? String(check.url(String(v ?? '').trim().slice(0, LAYOUT_CAPS.url)) || '') : '');
  const file = (v) => (typeof check.file === 'function' ? String(check.file(String(v ?? '').trim().slice(0, LAYOUT_CAPS.url)) || '') : '');
  if (type === 'heading') return out.title ? { ...out, text: '' } : null;
  if (type === 'text') return out.text ? { ...out, title: '' } : null;
  if (type === 'divider') return { ...out, title: '', text: '' };
  if (type === 'picture') { const u = file(b.url); return u ? { ...out, url: u } : null; }
  if (type === 'card') { const ref = String(b.ref ?? ''); return CARD_REFS.includes(ref) ? { ...out, ref } : null; }
  /* Start open (portal next): a form block is one closed row on her page unless Rob turns this on; stored only when true. */
  if (type === 'form') { const ref = refOf(b.ref); return ref ? { ...out, ref, ...(b.startOpen === true ? { startOpen: true } : {}) } : null; }
  /* Steps (portal fixes, M2): two to eight labels of forty characters and the step they are on (0 based, kept inside the list). */
  if (type === 'steps') {
    /* Preview exact job: an optional line per step (lines, aligned to steps, LAYOUT_CAPS.stepLine each), kept only when one is set. */
    const rawLines = Array.isArray(b.lines) ? b.lines : [];
    const pairs = (Array.isArray(b.steps) ? b.steps : []).map((x, i) => [line(x, LAYOUT_CAPS.step), line(rawLines[i], LAYOUT_CAPS.stepLine)]).filter(pr => pr[0]).slice(0, LAYOUT_CAPS.steps);
    const steps = pairs.map(pr => pr[0]); const lines = pairs.map(pr => pr[1]);
    if (steps.length < LAYOUT_CAPS.stepsMin) return null;
    const n = Math.trunc(Number(b.current));
    return { ...out, text: '', steps, ...(lines.some(Boolean) ? { lines } : {}), current: Number.isFinite(n) ? Math.min(Math.max(n, 0), steps.length - 1) : 0 };
  }
  /* Portal asks job: "Show my tasks to them" is on unless Rob turns it off, stored inverted and only when true. */
  if (type === 'tasks') return b.hideRob === true ? { ...out, hideRob: true } : out;
  if (type !== 'button') return out; // projects, needs, businesses: a title and words over them, nothing else
  const act = buttonActionOf(b.action);
  if (!act) return null;
  const btn = { ...out, action: act.id, label: line(b.label, LAYOUT_CAPS.label) || act.word };
  if (act.needs === 'url') { const u = url(b.url); return u ? { ...btn, url: u } : null; }
  if (act.needs === 'url?') return { ...btn, url: b.url ? url(b.url) : '' };
  if (act.needs === 'form' || act.needs === 'business') { const ref = refOf(b.ref); return ref ? { ...btn, ref } : null; }
  if (act.needs === 'phone?') return { ...btn, ref: phoneOf(b.ref) };
  return btn;
}

/** A layout through the whitelist: at most four tabs, thirty blocks a tab, ids unique; null when no tab survives. */
export function sanitizeLayout(raw, { kind = 'business', check = {} } = {}) {
  const tabsIn = Array.isArray(raw?.tabs) ? raw.tabs.slice(0, LAYOUT_CAPS.tabs) : [];
  const tabIds = new Set(); const blockIds = new Set();
  const tabs = tabsIn.filter(t => t && typeof t === 'object').map((t, i) => {
    let id = idOf(t.id) || `t${i + 1}`;
    while (tabIds.has(id)) id = `${id.slice(0, 28)}-${i + 1}`;
    tabIds.add(id);
    const blocks = (Array.isArray(t.blocks) ? t.blocks.slice(0, LAYOUT_CAPS.blocks * 2) : []).map(b => sanitizeBlock(b, { kind, check })).filter(Boolean).slice(0, LAYOUT_CAPS.blocks).map((b, j) => {
      let bid = b.id || `b${i + 1}-${j + 1}`;
      while (blockIds.has(bid)) bid = `${bid.slice(0, 26)}-${j + 1}`;
      blockIds.add(bid);
      return { ...b, id: bid };
    });
    return { id, name: line(t.name, LAYOUT_CAPS.tabName) || (i === 0 ? 'Home' : `Tab ${i + 1}`), icon: TAB_ICONS.includes(t.icon) ? t.icon : 'home', blocks };
  });
  return tabs.length ? { tabs } : null;
}

/** A business's look: the short name, the badge's letters, its colour and the status line she reads. */
export function sanitizeLook(raw) {
  const l = raw && typeof raw === 'object' ? raw : {};
  return { short: line(l.short, LAYOUT_CAPS.short), initials: String(l.initials ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, LAYOUT_CAPS.initials), color: hexColor(l.color), status: line(l.status, LAYOUT_CAPS.status), ...(l.tipsOn === false ? { tipsOn: false } : {}) };
}

/** The Main portal: the greeting, the line under it and its own layout (needs and businesses allowed). */
export function sanitizeMain(raw, { check = {} } = {}) {
  const m = raw && typeof raw === 'object' ? raw : {};
  return { greet: line(m.greet, LAYOUT_CAPS.greet), intro: line(m.intro, LAYOUT_CAPS.intro), layout: mainUntouched(m.layout) ? defaultMain().layout : sanitizeLayout(m.layout, { kind: 'main', check }) || defaultMain().layout, ...(m.tipsOn === false ? { tipsOn: false } : {}) };
}

/** Saved portals Rob reuses: copied onto a portal, never linked. */
export function sanitizeTemplates(list, { check = {} } = {}) {
  const out = []; const ids = new Set();
  for (const t of (Array.isArray(list) ? list : []).slice(0, LAYOUT_CAPS.templates * 2)) {
    const kind = t?.kind === 'main' ? 'main' : 'business';
    const name = line(t?.name, LAYOUT_CAPS.templateName);
    const layout = sanitizeLayout(t?.layout, { kind, check });
    if (!name || !layout) continue;
    let id = idOf(t?.id) || `tpl${out.length + 1}`;
    while (ids.has(id)) id = `${id.slice(0, 28)}-${out.length + 1}`;
    ids.add(id);
    out.push({ id, name, kind, layout });
    if (out.length >= LAYOUT_CAPS.templates) break;
  }
  return out;
}

/** Today's four tab app as card blocks: each module the lead does not have off, on the tab it lives on, in the registry's order. */
export function defaultLayout(lead) {
  const tabs = DEFAULT_TABS.map(t => ({ ...t, blocks: [] }));
  for (const m of [...PORTAL_MODULES].sort((a, b) => a.order - b.order)) {
    const tab = tabs.find(t => t.id === CARD_TAB[m.id]);
    if (!tab || m.id === 'home' || portalStateOf(lead, m.id, m) === 'off') continue;
    tab.blocks.push(cardBlock(m.id));
  }
  return { tabs };
}

const mainTab = (blocks) => ({ tabs: [{ id: 'main', name: 'Home', icon: 'home', blocks }] });
const mainStart = () => [{ ...blank, id: 'm-needs', type: 'needs' }, { ...blank, id: 'm-businesses', type: 'businesses' }];
/** The Main portal before Rob writes one: the next thing and the businesses. */
export const defaultMain = () => ({ greet: '', intro: '', layout: mainTab(mainStart()) });
/** Whether a stored Main layout is one Rob never touched. The page used to start with the next call and a Book a call button as well,
 *  and saving only a greeting stored all four, so those four, unchanged, are the start and not his choice. A call card or a button he
 *  adds himself has its own id, so his stays. */
export function mainUntouched(layout) {
  if (!layout) return true;
  const same = (v) => String(v || '');
  const was = mainTab([...mainStart(), cardBlock('meetings'), { ...blank, id: 'm-book', type: 'button', action: 'calendly', label: 'Book a call' }]);
  return JSON.stringify(sanitizeLayout(layout, { kind: 'main', check: { url: same, file: same } })) === JSON.stringify(was);
}

/** The layout a lead draws: its own when Rob saved one, else today's tabs. `custom` says which. */
export function layoutOf(lead, { check = {} } = {}) {
  const own = lead?.portal?.layout ? sanitizeLayout(lead.portal.layout, { kind: 'business', check }) : null;
  return own ? { ...own, custom: true } : { ...defaultLayout(lead), custom: false };
}

/** The short name when Rob set none (portal fixes, M2): the business name with ", Inc.", ", LLC" and anything after " & " taken off. */
export function shortNameOf(name) {
  let n = String(name || '').trim();
  const amp = n.indexOf(' & '); if (amp > 0) n = n.slice(0, amp);
  n = n.replace(/,?\s+(Inc\.?|LLC|L\.L\.C\.)$/i, '').replace(/,\s*$/, '').trim();
  return n.slice(0, LAYOUT_CAPS.short).trim();
}

/** A business as her app shows it: the look Rob set, else the record's own name made short, and its brand colour. */
export function lookOf(lead) {
  const l = sanitizeLook(lead?.portal?.look);
  const short = l.short || shortNameOf(portalBusiness(lead)) || 'Your business';
  /* The badge's logo (portal UX fixes): the lead's brand.logoLink, an https link only (the write ran it through safeUrl; the
     render runs safeHref again), else none and the initials show. */
  const logo = /^https:\/\/[^\s"'<>]+$/i.test(String(lead?.brand?.logoLink || '')) ? String(lead.brand.logoLink).slice(0, 600) : '';
  return { short, initials: l.initials || initialsFrom(short), color: l.color || portalBrandHex(lead) || '', status: l.status, ...(logo ? { logo } : {}), ...(l.tipsOn === false ? { tipsOn: false } : {}) };
}

/* Tips (inline forms job): which stock tip a block draws when Rob wrote none, or '' for none. A form that is an ask (kind 'ask',
   when the caller knows it) reads the ask's tip; the Testimonials team card's tip ('team') is drawn by that card itself. */
const CARD_TIP = { meetings: 'call', book: 'call', pay: 'pay', invoices: 'pay', plan: 'pay', files: 'files', progress: 'steps' };
export const TIP_KEYS = ['welcome', 'form', 'team', 'ask', 'tasks', 'steps', 'call', 'pay', 'files'];
export function tipKeyOf(b, { ask = false } = {}) {
  if (!b) return '';
  if (b.type === 'form') return ask ? 'ask' : 'form';
  if (b.type === 'tasks') return 'tasks';
  if (b.type === 'steps' || b.type === 'projects') return 'steps';
  if (b.type === 'card') return CARD_TIP[b.ref] || '';
  return '';
}

/** Rob's line for a block in his list: what it is, said plainly. */
export function blockKindLine(b) {
  if (!b) return '';
  if (b.type === 'card') return `Live card: ${CARD_LABEL[b.ref] || b.ref}`;
  if (b.type === 'button') return `Button: ${buttonActionOf(b.action)?.label || 'Does nothing yet'}`;
  if (b.type === 'steps' && Array.isArray(b.steps)) return `Steps: ${Math.min((Number(b.current) || 0) + 1, b.steps.length)} of ${b.steps.length}`;
  return `${blockTypeOf(b.type)?.group === 'live' ? 'Live' : 'Your'} block: ${blockTypeOf(b.type)?.label || b.type}`;
}
