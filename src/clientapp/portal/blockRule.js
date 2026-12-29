/* What a page of Rob's blocks draws, and in what order (portal next, docs/PORTAL-NEXT-DECISIONS.md, decisions 30 and 47 to 52): the
 * pure half of blocks.jsx. Nothing but blocks goes in and out, so node tests load it.
 *
 *   his order holds          a block is never moved
 *   the next thing leads     the frame's own copy tops his first tab, unless he put a Needs you there himself: then his draws as the
 *                            next thing, in his place (pageBlocks' `lead`)
 *   nothing twice            the same card, form or list a second time on a tab is left out. The next call and Book a call are one
 *                            card, so of the two the one that is true now stays
 *   the call card books      his Book a call button goes when a call card on the same tab already covers it */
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

/** Their own list on a page: what they wrote, and what I gave them that is ticked already. One of mine that still waits is the
 *  next thing or a row in Needs you, so it is not here too, unless that list does not hold it. */
export function listTasks(mine, needs) {
  const above = new Set((Array.isArray(needs) ? needs : []).filter(n => n?.kind === 'task').map(n => String(n.itemId)));
  return (Array.isArray(mine) ? mine : []).filter(t => t && (t.addedBy === 'client' || t.done || !above.has(String(t.itemId))));
}
