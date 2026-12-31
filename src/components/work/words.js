import { COPY } from '../../shared/copy';

/* The few words the work pages share: a short day (Nov 26; a date with no hour is that day in Rob's own zone) and the next step as a
 * card says it, late from the day after it was due. */
const at = (v) => { const s = String(v || ''); return new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s); };
export const shortDay = (v) => { const d = at(v); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const dayStart = (v) => at(v).setHours(0, 0, 0, 0);
export function stepWords(action, now = Date.now()) {
  if (!action || action.doneAt || !action.label) return { text: COPY.clients.noNext, none: true };
  if (!action.dueAt) return { text: action.label };
  const late = dayStart(action.dueAt) < new Date(now).setHours(0, 0, 0, 0);
  return { text: `${action.label}, ${late ? 'was due' : 'due'} ${shortDay(action.dueAt)}`, late };
}
