/*
 * What the client app remembers while it is open, in one place. Every answer kept in memory (the portal's, the forms', the posts')
 * lives in a Map made by memo(), so forget() can empty all of them at once: on Sign out, on a 401 and when the person changes.
 * Nothing here is stored: a full page load starts empty.
 */
import { dropEarly } from './open';

const MAPS = new Map();
/** The one Map with this name: memo('portal'), memo('posts'). The same name always answers the same Map. */
export function memo(name) {
  if (!MAPS.has(name)) MAPS.set(name, new Map());
  return MAPS.get(name);
}
/** Empty every Map, and drop what was asked for early. The next screen reads again, and nobody sees the last person's page. */
export function forget() { for (const m of MAPS.values()) m.clear(); dropEarly(); }
