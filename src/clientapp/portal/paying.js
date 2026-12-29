import { useSyncExternalStore } from 'react';
import { memo } from '../memory';
import { payKey, stillPaying } from '../../lib/portalApp';

/* The payments they went off to pay: the card button, Open on Venmo or Cash App, Copy on Zelle. The money moves outside the app and
 * lands here later, so until it does the Pay sheet, Home, Needs you, Money and Files say so (COPY.clientApp.now.paying) over a quiet Pay button, and the
 * Done screen does not send them straight back to pay it. It is a note on this phone for three days, because coming back from Venmo can open the app from
 * nothing, and it goes with Sign out (src/clientapp/open.js). Nothing is marked paid by it and nothing is sent. */
const KEY = 'vz-paying';
const WENT = memo('paying'); // a phone that refuses storage remembers for this visit
const hear = new Set();
const sub = (f) => { hear.add(f); return () => hear.delete(f); };
const kept = () => { try { const m = JSON.parse(localStorage.getItem(KEY) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch { return {}; } };
/** They opened a way to pay this one (biz is the business they are in, when the payment does not carry its own). */
export function wentToPay(pay, biz = '') {
  const now = Date.now(); const k = payKey(pay, biz); WENT.set(k, now);
  try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(Object.entries(kept()).filter(([, at]) => stillPaying(at, now))), [k]: now })); } catch { /* storage off: this visit only */ }
  hear.forEach(f => f());
}
export const isPaying = (pay, biz = '') => { const k = payKey(pay, biz); return stillPaying(WENT.get(k) || kept()[k], Date.now()); };
export const usePaying = (pay, biz = '') => useSyncExternalStore(sub, () => !!pay && isPaying(pay, biz));
