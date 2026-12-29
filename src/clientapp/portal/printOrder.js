/* The print order that waits its thirty seconds (decision 43), outside the screen that made it: leaving Order more prints, or the
 * whole page, still sends it, and an app closed inside the thirty seconds sends it on the way out. It is this person's and nobody
 * else's: Sign out sends it first, while the door still knows them (../signOut.js), and whatever empties the memory (a 401, another
 * person) stops its timer, so it can never go out on somebody else's session. No React here, so scripts/portal-app-test.mjs loads it. */
import { CLIENT_COPY as COPY } from '../../shared/clientCopy.js';
import { memo, onForget } from '../memory.js';

const P = COPY.clientApp.pages;
const UNDO_S = 30;
/* What they picked, by business, so an order that did not go through is still picked. */
export const kept = memo('prints');

/* { api, body, list, state: 'waiting' | 'sending' | 'sent', go } or null. One at a time. */
let held = null;
const screens = new Set();
let watching = ''; // the business whose Order more prints is on screen
const put = (next) => { held = next; screens.forEach(f => f()); };
export const orderNow = () => held;
export const subscribe = (f) => { screens.add(f); return () => screens.delete(f); };
export const watch = (api) => { watching = api; };
/** Done was read: the next visit starts a new order. */
export const seen = () => { if (held?.state === 'sent') held = null; };

/** The app is closing: an order inside its thirty seconds goes now. */
function onClose() {
  if (held?.state !== 'waiting') return;
  const { api, body, timer } = held;
  clearTimeout(timer);
  try { navigator.sendBeacon(api, new Blob([JSON.stringify(body)], { type: 'application/json' })); } catch { /* nothing more to do */ }
  put(null);
}
export function hold({ api, body, list, post, toast }) {
  if (held?.state === 'waiting') held.go(); // one from another business is still waiting: it goes first
  const mine = { api, body, list, state: 'waiting' };
  const send = async () => {
    clearTimeout(mine.timer);
    if (held === mine) put({ ...mine, state: 'sending' });
    const r = await post(body);
    const here = held?.body === body; // no newer order took its place
    if (r.ok) {
      kept.delete(api);
      if (here && watching === api) put({ ...mine, state: 'sent' });
      else { if (here) put(null); toast.success(P.orderDone, { description: P.orderDoneLine }); }
      return true;
    }
    if (here) put(null);
    toast.error(r.status === 429 ? P.orderMany : P.failed);
    return false;
  };
  mine.go = () => { mine.sent ||= send(); return mine.sent; }; // once, whoever asks
  mine.timer = setTimeout(mine.go, UNDO_S * 1000);
  put(mine);
  window.addEventListener('pagehide', onClose); // the same function each time, so it is there once
  toast.undo(P.orderUndo(list), () => undo(mine, toast), { seconds: UNDO_S });
}
export function undo(mine, toast) {
  if (held !== mine) return;
  clearTimeout(mine.timer); put(null); toast.info(P.orderUndone);
}

/** Sign out: an order still here goes now, before the door forgets them. False when it did not go (its message has said so). */
export const flushOrder = async () => (held && held.state !== 'sent' ? held.go() : true);
/** The person is gone: nothing of theirs is sent after this. */
export function dropOrder() { if (!held) return; clearTimeout(held.timer); put(null); }
onForget(dropOrder);
