/*
 * The portal app's pure half for the pages Home never draws: Project, Money, Files, You, and what opens over a page. The rest is
 * portalApp.js, which hands these on by the same names, so nobody has to know which file one lives in. They are apart because the
 * first open is Home and waits for none of them. No DOM, no network.
 */
import { payName } from '../shared/portalNeeds.js';
import { dayWords, projectBar } from './portalApp.js';
import { safeHref } from './safeUrl.js';

/** The panel under the bar for one tapped stage: { id, label, state, text, at }, or null for a stage the bar does not have.
 *  text is that stage's own line; at is that stage's own stamp only, never another stage's date and never today. */
export function stagePanel(progress, stageId) {
  const bar = projectBar(progress);
  const s = bar && bar.segments.find(x => x.id === stageId);
  return s ? { id: s.id, label: s.label, state: s.state, text: s.line, at: s.at } : null;
}

/** The deliverables count line: "3 of 6 done". */
export const doneLine = (items) => { const list = Array.isArray(items) ? items : []; return `${list.filter(d => d && d.done).length} of ${list.length} done`; };

/** A folder's name from the deliverable group (src/lib/projects.js DELIVERABLE_GROUPS: 01 brand, 02 web, 03 print, 04 source). */
const FOLDER = { '01': 'Brand Files', '02': 'Web Files', '03': 'Print Files', '04': 'Source Files', brand: 'Brand Files', web: 'Web Files', print: 'Print Files' };
export const folderName = (group) => FOLDER[String(group || '')] || 'Files';

/** Whether a link is a picture the page can draw (an approval's artwork): an image file, or a Cloudinary image. */
export const isImageUrl = (u) => /^(https?:\/\/|\/)[^\s]+\.(png|jpe?g|webp|gif|svg|avif)(\?[^\s]*)?$/i.test(String(u || '')) || /^https:\/\/res\.cloudinary\.com\/[^\s]+\/image\/upload\//i.test(String(u || ''));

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

/** "Approve your business card" with a small first letter, for the middle of a line; "NFC card" and "I need your logo" keep theirs. */
const lowerFirst = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** The Done screen's one filled button, "Next: pay $200": the thing's own verb when it says what happens, else its title. A title
 *  too long for a button is "one more thing", never half a sentence. words is what needWords answers. */
export function nextVerb(item, words) {
  const own = ['pay', 'review'].includes(item?.kind) || (item?.kind === 'posts' && /\d/.test(String(words?.verb || '')));
  const t = item?.kind === 'ask' ? 'answer my question' : item?.kind === 'form' && Number(item.answered) > 0 ? 'finish your questions' : lowerFirst(String((own ? words?.verb : words?.title) || '').replace(/[.!]+$/, ''));
  return `Next: ${t && t.length <= 44 ? t : 'one more thing'}`;
}

/** An approval's own name over its picture: "Approve your business card" says "Your business card". */
export const approvalName = (title) => { const t = String(title || '').replace(/^Approve\s+/, ''); return t ? t[0].toUpperCase() + t.slice(1) : 'What I made'; };

/** The question before a final yes: "Approve your business card?" A label that is a sentence of its own gets the plain one. */
export const approveAsk = (title) => { const t = String(title || '').replace(/[.!?]+$/, ''); return /^Approve\s+\S/.test(t) ? `${t}?` : 'Approve this one?'; };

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

/** Whether a payment that just landed may open Done by itself: at the Pay sheet, or on Home or the list with nothing open over it. In
 *  the middle of anything else it stays the message at the bottom (decision 86: never over something they are typing). */
export const paidMayOpen = ({ atPay = false, otherSheet = false, screen = '' } = {}) => atPay || (!otherSheet && (!screen || screen === 'home' || screen === 'needs'));

/** The payment they went to make is paid on this read, told by its own row: the same name and day, now paid. The door says `paid` once
 *  only, and an answer that a newer read overtook is never used, so the row is what stays true. */
export function nowPaid(pay, invoices) {
  return !!pay?.label && (Array.isArray(invoices?.rows) ? invoices.rows : []).some(r => r?.status === 'paid' && r.label === pay.label && String(r.due || '') === String(pay.due || ''));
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
