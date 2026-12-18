/* The audits' clock (portal builder job, decision 46): an audit that compares one load with another, like the feel audit's fit
 * check, must not depend on the hour it runs at. The fixtures date everything from now (a callback in two hours, a task due at
 * nine, a meeting at half past four), so what Home's Next up holds, and how tall it is, moved with the time of day.
 *
 * Import this module before audit-fixtures.mjs (ES modules run in import order). It moves the Node clock to today at a fixed
 * time, 15:00 UTC (10:00 in New York in winter, 11:00 in summer), keeping the date and letting time run, and `clockInit` does
 * the same in every page through context.addInitScript, with the same offset, so the fixtures and the app agree.
 *
 *   AUDIT_CLOCK=15:00   the default: today at that UTC time
 *   AUDIT_CLOCK=HH:MM   another fixed time, to sweep the hours
 *   AUDIT_CLOCK=real    the real clock, as before
 */
const RealDate = Date;
const spec = process.env.AUDIT_CLOCK || '15:00';
const at = (() => {
  if (spec === 'real') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(spec);
  if (!m) throw new Error(`AUDIT_CLOCK must be HH:MM or real, not "${spec}"`);
  const d = new RealDate(RealDate.now());
  d.setUTCHours(Number(m[1]), Number(m[2]), 0, 0);
  return d.getTime();
})();
export const CLOCK_OFFSET = at === null ? 0 : at - RealDate.now();
export const CLOCK_LABEL = at === null ? 'the real clock' : `${spec} UTC today`;

/* The same shift as a script for the page: `new Date()` and Date.now() read the pinned time, everything else is the real Date. */
const shift = (off) => {
  if (!off) return;
  const R = Date;
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }
  globalThis.Date = D;
};
shift(CLOCK_OFFSET);
export const clockInit = { content: `(${shift.toString()})(${CLOCK_OFFSET});` };
