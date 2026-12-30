/*
 * What the client app remembers while it is open, in one place. Every answer kept in memory (the portal's, the forms', the posts')
 * lives in a Map made by memo(), so forget() can empty all of them at once: on Sign out, on a 401 and when the person changes.
 * Nothing here is stored: a full page load starts empty. The one thing the device keeps, the frame, is cleared with them.
 */
import { clearFrame, dropEarly } from './open.js';

const MAPS = new Map();
/** The one Map with this name: memo('portal'), memo('posts'). The same name always answers the same Map. */
export function memo(name) {
  if (!MAPS.has(name)) MAPS.set(name, new Map());
  return MAPS.get(name);
}
/* What waits outside a Map and is this person's too: an order's timer (portal/printOrder.js). */
const WAITING = new Set();
/** f runs each time the memory is emptied. */
export const onForget = (f) => { WAITING.add(f); };
/** Empty every Map, drop what was asked for early and clear the frame this device keeps (src/clientapp/open.js). The next screen
 *  reads again, and nobody sees the last person's page or their name. */
export function forget() { for (const m of MAPS.values()) m.clear(); for (const f of WAITING) f(); dropEarly(); clearFrame(); }
