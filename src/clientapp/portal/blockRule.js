/* What a page of Rob's blocks draws, and in what order (portal next, docs/PORTAL-NEXT-DECISIONS.md, decisions 30 and 47 to 52): the
 * pure half of blocks.jsx. Nothing but blocks and what the door sent goes in and out, so node tests load it.
 *
 *   his order holds          a block is never moved
 *   the next thing leads     the frame's own copy tops his first tab, unless he put a Needs you there himself: then his draws as the
 *                            next thing, in his place (pageBlocks' `lead`)
 *   nothing twice            the same card, form or list a second time on a tab is left out. The next call and Book a call are one
 *                            card, so of the two the one that is true now stays
 *   the call card books      his Book a call button goes when a call card on the same tab already covers it
 *   no dead button           a button with nothing behind it is not drawn (buttonDraws) */
import { safeHref } from '../../lib/safeUrl.js';
export const isNextBlock = (b) => !!b && (b.type === 'needs' || (b.type === 'card' && b.ref === 'needs_you'));
export const isCallBlock = (b) => !!b && b.type === 'card' && (b.ref === 'meetings' || b.ref === 'book');
const isBookButton = (b) => b.type === 'button' && (b.action === 'calendly' || b.action === 'request');

/** What a block is a copy of, or '' for a block that may repeat (his words, a picture, a button). */
function sameAs(b) {
  if (isNextBlock(b)) return 'next';
  if (isCallBlock(b)) return 'call';
  if (b.type === 'card' || b.type === 'form') return `${b.type}:${b.ref}`;
  return ['tasks', 'projects', 'businesses'].includes(b.type) ? b.type : '';
}

/** A tab's blocks as it draws them. `first` is his first tab, `booked` a call on the books, `callCard` whether a call card would
 *  have anything to say. Returns { lead, blocks }: lead is whether the frame's own next thing goes above them. */
export function pageBlocks(all, { first = false, booked = false, callCard = false } = {}) {
  const list = (Array.isArray(all) ? all : []).filter(Boolean);
  const calls = list.filter(isCallBlock);
  const call = calls.find(b => b.ref === (booked ? 'meetings' : 'book')) || calls[0] || null;
  const seen = new Set();
  const blocks = list.filter(b => {
    if (isCallBlock(b)) return b === call;
    if (call && callCard && isBookButton(b)) return false;
    const key = sameAs(b);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { lead: first && !blocks.some(isNextBlock), blocks };
}

/* The card of his that already shows a thing of each kind. */
const SHOWN_BY = { pay: ['pay', 'invoices'], approval: ['approvals'], posts: ['planner'], review: ['review'] };
/** What the frame's own next thing counts on his page: the first thing always, and after it only what no block of his on this page shows
 *  already (SPEC section 7: the frame "drops its own copy of what his blocks already show"). A form he put there is its row, not
 *  "1 more thing" as well. All businesses keeps every one, since its list is about other pages. */
export function frameNeeds(needs, blocks, forms) {
  if (!Array.isArray(needs)) return needs;
  const list = Array.isArray(blocks) ? blocks : [];
  const drawn = new Set((Array.isArray(forms) ? forms : []).map(f => String(f?.id)));
  const shown = (n) => !n.biz && list.some(b => (b.type === 'form' ? (n.kind === 'form' || n.kind === 'ask') && String(n.ref) === String(b.ref) && drawn.has(String(b.ref))
    : b.type === 'card' && (SHOWN_BY[n.kind] || []).includes(b.ref)));
  return needs.filter((n, i) => i === 0 || !shown(n));
}

/** Their own list on a page: what they wrote, and what I gave them that is ticked already. One of mine that still waits is the
 *  next thing or a row in Needs you, so it is not here too, unless that list does not hold it. */
export function listTasks(mine, needs) {
  const above = new Set((Array.isArray(needs) ? needs : []).filter(n => n?.kind === 'task').map(n => String(n.itemId)));
  return (Array.isArray(mine) ? mine : []).filter(t => t && (t.addedBy === 'client' || t.done || !above.has(String(t.itemId))));
}

/** The form a form block or an Open a form button names, as the door sent it. */
export const formOf = (b, data) => (data?.forms || []).find(x => x.id === b.ref);
export const canPay = (byId) => !!(byId.pay && !byId.pay.locked);
/** The one approval a button of his opens: the first in the list, else the first on the card. */
export const nextApproval = ({ needs, byId }) => (needs || []).find(n => n.kind === 'approval')
  || (byId.approvals?.items || []).filter(a => a.status === 'pending').map(a => ({ kind: 'approval', ref: a.id }))[0] || null;

/** Whether a button block draws at all: ButtonBlock's own conditions. A form that is closed or deleted is not among the page's forms, so
 *  its button goes. All businesses is sent no forms at all: there the button stays, and the form screen says it when it is not open. */
export function buttonDraws(b, ctx) {
  const { byId, data } = ctx;
  switch (b.action) {
    case 'calendly': return !!(safeHref(b.url) || safeHref(byId.book?.url) || byId.book?.live);
    case 'link': return !!safeHref(b.url);
    case 'form': return !Array.isArray(data?.forms) || !!formOf(b, data);
    case 'message': case 'upload': return true;
    case 'pay': return canPay(byId);
    case 'call': case 'text': return !!(b.ref || byId.contact?.sms);
    case 'request': return !!byId.book?.live;
    case 'review': return !!byId.review;
    case 'approve': return !!nextApproval(ctx);
    case 'business': return (data?.account?.businesses || []).some(x => x.id === b.ref);
    default: return false;
  }
}
