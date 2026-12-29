import { useSyncExternalStore } from 'react';
import { memo } from '../memory';
import { payKey } from '../../lib/portalApp';

/* The payments they went off to pay on this visit: the card button, Open on Venmo or Cash App, Copy on Zelle. The money moves outside
 * the app and lands here later, so until it does the Pay sheet, Home and Money say so (COPY.clientApp.now.paying), and the Done screen
 * does not send them straight back to pay it. It is only a note in memory: nothing is marked paid by it and nothing is sent. */
const WENT = memo('paying');
const hear = new Set();
const sub = (f) => { hear.add(f); return () => hear.delete(f); };
/** They opened a way to pay this one (biz is the business they are in, when the payment does not carry its own). */
export function wentToPay(pay, biz = '') { WENT.set(payKey(pay, biz), true); hear.forEach(f => f()); }
export const isPaying = (pay, biz = '') => WENT.has(payKey(pay, biz));
export const usePaying = (pay, biz = '') => useSyncExternalStore(sub, () => !!pay && isPaying(pay, biz));
