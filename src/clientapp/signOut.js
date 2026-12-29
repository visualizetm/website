/* Sign out, the one way out of the client app (You, Settings, the planner only Settings and a form that is not theirs). What needs the
 * session goes first: a print order inside its thirty seconds is sent, and this phone stops getting pings, so whoever holds it next
 * never reads the last person's. Pings are best effort and take a second at most: Sign out never waits on a slow line for them.
 * No React here, so scripts/client-app-test.mjs loads it. */
import { appApi } from './appApi.js';
import { flushOrder } from './portal/printOrder.js';

const PINGS_MS = 1000;
/** This browser's row at `door` goes, and the browser's own subscription with it. */
async function pingsOff(door) {
  const reg = await globalThis.navigator?.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  const row = fetch(door, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'push_off', endpoint: sub.endpoint }) });
  await Promise.allSettled([row, sub.unsubscribe()]);
}

/** @param {string} door the door that holds their pings: /api/portal, or /api/planner for a client with no portal
 *  @returns {Promise<boolean>} false when their print order did not go: they stay signed in, its message says why, and what they
 *  picked is still there. A second tap signs out. */
export async function signOut(door = '/api/portal') {
  if (!await flushOrder()) return false;
  await Promise.race([pingsOff(door).catch(() => {}), new Promise(r => { setTimeout(r, PINGS_MS); })]);
  await appApi.signOut();
  return true;
}
