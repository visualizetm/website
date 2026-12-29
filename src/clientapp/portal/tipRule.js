/* When a tip shows (portal next, docs/portal-approved/SPEC.md section 7), the pure half; Tip.jsx draws it and keeps what it knows
 * on this device. No imports, so node tests load it.
 *
 *   one on a screen      Rob's own words before a stock line, else the first in the page's order (pickTip)
 *   never done already   a form they sent, a task they ticked, a step they opened, an invoice they paid, a team link they shared
 *                        (tipDone)
 *   one new one a day    a tip this device has shown before may come back; a new one waits for a day with no other new one
 *                        (tipAllowed)
 *   none while the walkthrough is unfinished (the door sends `tour` until then), and none once they hide it
 *
 * The keys are the ones a hidden tip always had, so what they hid stays hidden: '1' is hidden, 'seen' is shown before. Rob's
 * preview keeps its own under preview:, so nothing he does there reaches theirs. */
export const TIP_PREFIX = 'vz-tip:';
export const TIP_DAY = 'vz-tip-day'; // the day the last new tip showed on this device
export const DID_PREFIX = 'vz-did:'; // what they have already done here, by a tip's kind
export const tipKey = (id, api = '', preview = false) => `${TIP_PREFIX}${preview ? 'preview:' : ''}${api || ''}:${id}`;
export const didKey = (kind, preview = false) => `${DID_PREFIX}${preview ? 'preview:' : ''}${kind}`;

/** Whether one tip may show: held is what this device keeps for it ('1', 'seen' or nothing), lastNew the day a new one last
 *  showed, today the day it is. `daily` false is Rob's preview, where nothing is new to him. */
export function tipAllowed({ held = '', done = false, lastNew = '', today = '', daily = true } = {}) {
  if (held === '1' || done) return false;
  return held === 'seen' || !daily || lastNew !== today;
}

/** The one tip of a page from its candidates in order ({ id, kind, own, done, held }), or null. */
export function pickTip(list, rest = {}) {
  const ok = (Array.isArray(list) ? list : []).filter(t => t && t.id && tipAllowed({ ...rest, held: t.held, done: t.done }));
  return ok.find(t => t.own) || ok[0] || null;
}

const some = (v, fn) => (Array.isArray(v) ? v : []).some(fn);
/** Whether they have already done what a kind of tip is about, or there is nothing it is true of right now. `form` is the
 *  form's row, `byId` the cards, `tasks` theirs, `did` what this device remembers for that kind. */
export function tipDone(kind, { form = null, byId = {}, tasks = null, did = false } = {}) {
  if (did) return true;
  if (kind === 'form' || kind === 'ask') return form?.state === 'sent' || Number(form?.collected?.count) > 0;
  if (kind === 'tasks') return some(tasks?.mine, t => t?.done);
  if (kind === 'call') return !byId?.meetings?.at; // it is about the call they have
  if (kind === 'pay') return !byId?.pay || !!byId.pay.locked || some(byId?.invoices?.rows, r => r?.status === 'paid');
  if (kind === 'files') return !byId?.files || !!byId.files.unlocked; // the line is about files still waiting on a payment
  return false;
}
