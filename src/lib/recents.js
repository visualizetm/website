/* Recent records (Less Clutter: Home's Recent row). The ids of the last records Rob opened, newest first, kept on this device
 * only. A record that has since been deleted simply does not resolve; the row falls back to the clients touched last. */
const KEY = 'vz_recent_records';
export const RECENT_MAX = 8;

export const readRecent = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.map(String).slice(0, RECENT_MAX) : []; } catch { return []; } };
/** The list after opening `id`: it moves to the front, once, and the list keeps its cap. Pure. */
export const withRecent = (ids, id) => [String(id), ...(ids || []).map(String).filter(x => x !== String(id))].slice(0, RECENT_MAX);
export const rememberRecent = (id) => { if (!id) return; try { localStorage.setItem(KEY, JSON.stringify(withRecent(readRecent(), id))); } catch { /* private mode or full */ } };

const stamp = (l) => Date.parse(l?.updatedAt || l?.clientSince || l?.createdAt || '') || 0;
/** The records for the row: the ones opened last, then (to fill it) the clients touched last. Pure: pass the ids. */
export function recentRecords(leads = [], ids = [], isClient = () => false, max = RECENT_MAX) {
  const byId = new Map(leads.map(l => [String(l._id), l]));
  const out = ids.map(id => byId.get(String(id))).filter(Boolean);
  const seen = new Set(out.map(l => String(l._id)));
  const fill = leads.filter(l => isClient(l) && !seen.has(String(l._id))).sort((a, b) => stamp(b) - stamp(a));
  return [...out, ...fill].slice(0, max);
}
