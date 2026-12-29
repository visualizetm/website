/* The walkthrough's memory (portal next, docs/portal-approved/SPEC.md sections 9 and 11): the eight steps, which of them one
 * client has, what is stored and what they read, and my one line about it. Mirrored byte for byte in api/_lib/portalTour.js (a
 * serverless function cannot import src/); scripts/portal-tour-test.mjs asserts it.
 *
 * Stored once an account, on the home lead, as portal.tour { v: 1, done: [step ids], startedAt, finishedAt, how }. how is 'done'
 * or 'skipped', and once finishedAt stands nothing changes it: only my Show it again clears the whole object. Pure: no clock, no
 * storage, and the days are New York's. */
import { newYorkDay } from './portalNeeds.js';

/** Every step there is, in the order they run. The ids are fixed: the door refuses any other. */
export const TOUR_STEPS = ['code', 'switch', 'needs', 'task', 'approve', 'idea', 'find', 'message'];
export const TOUR_HOW = ['done', 'skipped'];

/** The steps one client has. code, needs, task and message are everybody's; switch needs two shown businesses; approve and idea
 *  need Posts; find needs a payment or a file to find. Damian has seven and Sharon six. */
export function stepsFor({ businesses = 1, posts = false, money = false, files = false } = {}) {
  const has = { switch: Number(businesses) >= 2, approve: !!posts, idea: !!posts, find: !!money || !!files };
  return TOUR_STEPS.filter(id => has[id] !== false);
}

/** The walkthrough of one account, from its shown businesses in order, each { id, posts, money, files }: the steps it has, and on,
 *  the first business that has what a step needs ({ task, approve, idea, find }). With one business there is nothing to choose, so
 *  on is empty. */
export function tourPlan(businesses) {
  const list = Array.isArray(businesses) ? businesses.filter(Boolean) : [];
  const first = (has) => (list.length > 1 ? list.find(has)?.id || '' : '');
  return {
    steps: stepsFor({ businesses: list.length, posts: list.some(b => b.posts), money: list.some(b => b.money), files: list.some(b => b.files) }),
    on: { task: first(() => true), approve: first(b => b.posts), idea: first(b => b.posts), find: first(b => b.money || b.files) },
  };
}

const stamp = (v) => { const t = Date.parse(typeof v === 'string' || v instanceof Date ? v : ''); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
/** What is stored, read safely: { v: 1, done, startedAt, finishedAt, how } with known steps only, each once and in order, or null
 *  when there is nothing stored. how is only ever said once it is finished. */
export function sanitizeTour(tour) {
  if (!tour || typeof tour !== 'object' || Array.isArray(tour)) return null;
  const had = Array.isArray(tour.done) ? tour.done : [];
  const finishedAt = stamp(tour.finishedAt);
  return { v: 1, done: TOUR_STEPS.filter(id => had.includes(id)), startedAt: stamp(tour.startedAt), finishedAt, how: finishedAt ? (tour.how === 'skipped' ? 'skipped' : 'done') : '' };
}

/* Their code is set by the time they are in, so that step is checked before they begin. */
const doneOf = (tour, steps) => steps.filter(id => id === 'code' || !!tour?.done.includes(id));

/** What they read while it is unfinished: { v, steps, done, started, on }, or null once it is finished, which is no key at all in
 *  the answer. The plan is tourPlan's. */
export function tourRead(tour, { steps, on = {} }) {
  const t = sanitizeTour(tour);
  if (t?.finishedAt) return null;
  return { v: 1, steps, done: doneOf(t, steps), started: !!t?.startedAt, on: Object.fromEntries(Object.entries(on).filter(([id, biz]) => steps.includes(id) && biz)) };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayWords = (iso) => { const [, m, d] = newYorkDay(Date.parse(iso)).split('-').map(Number); return `${MONTHS[m - 1]} ${d}`; };
/** My line on the record: "Walkthrough: not started", "3 of 7 done", "Finished Dec 29" or "Skipped Dec 29". steps are stepsFor's. */
export function tourLine(tour, steps) {
  const t = sanitizeTour(tour);
  if (t?.finishedAt) return `${t.how === 'skipped' ? 'Skipped' : 'Finished'} ${dayWords(t.finishedAt)}`;
  if (!t?.startedAt) return 'Walkthrough: not started';
  const mine = Array.isArray(steps) && steps.length ? steps : TOUR_STEPS;
  return `${doneOf(t, mine).length} of ${mine.length} done`;
}
