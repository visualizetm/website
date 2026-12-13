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

/* Where each module's card lives, by the decision rule: Home if it asks the client to act, Project if it is about the work, Money
 * if it carries an amount, Files if it is a file, else You. contact is not a screen's card: it feeds the Message Rob sheet. */
export const CARD_TAB = {
  home: 'home', needs_you: 'home', planner: 'home', meetings: 'home', book: 'home',
  approvals: 'project', progress: 'project', revisions: 'project', concepts: 'project', site_changes: 'project',
  pay: 'money', plan: 'money', invoices: 'money', retainer: 'money',
  files: 'files', brand_kit: 'files', documents: 'files',
  review: 'you', referral: 'you', reorder: 'you', notifications: 'you', their_reviews: 'you', showcase: 'you',
  contact: 'sheet',
};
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
  for (const a of appr) items.push({ key: `ap-${a.id}`, kind: 'approval', title: `Your OK on ${a.label}`, action: 'Review', id: a.id });
  const pay = byId.pay;
  if (pay && !pay.locked && pay.amountText) items.push({ key: 'pay', kind: 'pay', title: `${pay.label || 'Invoice'}: ${pay.amountText}`, action: 'Pay', pastDue: !!pay.pastDue });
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
    segments: stages.map((s, i) => ({ id: s.id, label: s.label || s.id, state: i < at ? 'done' : i === at ? 'now' : 'next' })),
    now: stages[at]?.label || '', at, pct,
  };
}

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
