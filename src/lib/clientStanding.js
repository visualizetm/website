import { parseDate } from '../shared/dates.js';
import { projectStageOf } from '../shared/semantics.js';
import { projectsOf, activeProject, isActiveProject, isOnRetainer, clientStatusOf, stagesFor } from './projects.js';
import { retainerOf } from '../shared/pricing.js';
import { liveNextAction } from './nextAction.js';
import { livePosts } from './posts.js';
import { invoiceRows, isUnpaid } from './invoiceList.js';
import { isTest } from './testClient.js';

/* Who pays by the month, who I am working for now, who went quiet (desktop job, Part 3). Pure: nothing here reads the clock but `now`
 * and nothing writes. Every number and every section on the Clients page, the "Say hi to" list on Home and the last talked line on Today
 * and the record come from this module and nowhere else.
 *
 *   lastTalked   the newest time they and Rob were really in touch: a call that reached them, a contact log entry, a meeting that
 *                happened, a message, form answer, approval or post decision of theirs, a payment, a delivery. { at, how, text } or null.
 *   standingOf   'monthly' (isOnRetainer and nothing else), else 'active' (a live project, not on hold), else 'none'. One client, one place.
 *   quietOf      only a client with no job right now can be quiet: 30 days or more since we talked, or never logged.
 *                Level: 'fine' under 30 days, 'yellow' 30 to 89, 'red' 90 or more or never logged. Days are calendar days, so the
 *                answer is the same in every time zone and across a clock change. */
export const QUIET_DAYS = 30;
export const RED_DAYS = 90;
const DAY = 864e5;
const NOT_REACHED = ['', 'no-answer', 'wrong-number', 'not-called'];
const CONTACT_WORDS = { call: 'Call', meeting: 'Meeting', email: 'Email', text: 'Text', other: 'Talked' };
const ms = (v) => parseDate(v)?.getTime() || 0;
const arr = (v) => (Array.isArray(v) ? v : []);
const mineOf = (list, leadId) => arr(list).filter(x => x && String(x.leadId) === String(leadId));
const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayWords = (t, now) => { const d = new Date(t); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) }); };
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** { at (ms), how, text: "Call, Dec 2" } for the newest real contact, or null when nothing was ever logged. */
export function lastTalked(lead, projects = [], posts = [], now = Date.now()) {
  let best = null;
  const add = (value, how) => { const t = ms(value); if (t && t <= now && (!best || t > best.at)) best = { at: t, how }; };
  for (const c of arr(lead?.callLog)) if (c && !NOT_REACHED.includes(String(c.outcome || ''))) add(c.at, 'Call');
  for (const c of arr(lead?.contactLog)) if (c) add(c.at, CONTACT_WORDS[c.type] || 'Talked');
  const m = lead?.meeting;
  if (m?.date && !m.noShowAt) add(`${String(m.date).slice(0, 10)}T${m.time || '09:00'}`, 'Meeting');
  const portal = lead?.portal || {};
  for (const x of arr(portal.messages)) add(x?.at, 'Message');
  for (const x of arr(portal.siteChanges)) add(x?.at, 'Message');
  add(portal.callRequest?.at, 'Message');
  add(portal.lastAnswerAt, 'Answers');
  for (const a of arr(portal.approvals)) add(a?.respondedAt, 'Approval');
  for (const p of mineOf(posts, lead?._id)) if (!p.deleted) add(p.decidedAt, 'Posts');
  for (const p of arr(lead?.purchases)) if (p && Number(p.amount) > 0) add(p.at, 'Payment');
  for (const p of mineOf(projects, lead?._id)) { add(p.deliveredAt, 'Delivery'); add(p.releasedAt, 'Delivery'); }
  return best && { ...best, text: `${best.how}, ${dayWords(best.at, now)}` };
}

/** 'monthly', 'active' or 'none'. A client Rob set to Paused is on hold, so their open project does not count as work now. */
export function standingOf(lead, projects = []) {
  if (isOnRetainer(lead)) return 'monthly';
  return clientStatusOf(lead, projects) !== 'paused' && projectsOf(projects, lead?._id).some(isActiveProject) ? 'active' : 'none';
}

/** Whole calendar days since `last` (what lastTalked answered), or null when never logged. */
export const quietDays = (last, now = Date.now()) => (last ? Math.max(0, Math.round((midnight(now) - midnight(last.at)) / DAY)) : null);
export const levelOf = (days) => (days === null || days >= RED_DAYS ? 'red' : days >= QUIET_DAYS ? 'yellow' : 'fine');
/** "Quiet 3 months", "Talked 12 days ago", "Talked today", "Never logged". */
export function quietWords(days) {
  if (days === null) return 'Never logged';
  if (days === 0) return 'Talked today';
  if (days < QUIET_DAYS) return days === 1 ? 'Talked yesterday' : `Talked ${days} days ago`;
  return days >= 730 ? `Quiet ${plural(Math.floor(days / 365), 'year')}` : `Quiet ${plural(Math.min(23, Math.floor(days / 30)), 'month')}`;
}
/** { quiet, days, level, text, last }. */
export function quietOf(lead, projects = [], posts = [], now = Date.now()) {
  const last = lastTalked(lead, projects, posts, now);
  const days = quietDays(last, now);
  return { quiet: standingOf(lead, projects) === 'none' && levelOf(days) !== 'fine', days, level: levelOf(days), text: quietWords(days), last };
}
export const isQuiet = (lead, projects, posts, now = Date.now()) => quietOf(lead, projects, posts, now).quiet;

/** What they owe: every sent, unpaid invoice of theirs, the same rows Invoices calls Unpaid. { amount, late } */
export function owesOf(lead, projects = [], now = Date.now()) {
  const rows = invoiceRows([lead], mineOf(projects, lead?._id), now).filter(isUnpaid);
  return { amount: rows.reduce((n, r) => n + (Number(r.inv.amount) || 0), 0), late: rows.some(r => r.st === 'past-due') };
}

/** Their plan: { label, amount, text, unset } or null when they do not pay by the month. unset is "Set what they pay". */
export function monthlyOf(lead) {
  if (!isOnRetainer(lead)) return null;
  const amount = Number(lead.retainer.amount) || 0;
  return { label: retainerOf(lead.retainer.planId)?.label || 'Monthly plan', amount, unset: !(amount > 0), ending: lead.retainer.status === 'ending' };
}

/** Where the job is: { project, name, label: "Build", n: 4, of: 5, text: "Build, step 4 of 5" }, or null with no live project. */
export function jobOf(lead, projects = []) {
  const p = projectsOf(projects, lead?._id).find(isActiveProject);
  if (!p) return null;
  const steps = (arr(p.stages).length ? p.stages : stagesFor(p.kind)).filter(s => s !== 'delivered');
  const n = Math.max(1, steps.indexOf(p.stage) + 1); const label = projectStageOf(p.stage).label;
  return { project: p, name: p.name || 'Project', label, n, of: steps.length, text: `${label}, step ${n} of ${steps.length}` };
}
/** The newest project by name, for a client with no job right now ('' with none). */
export const lastJobOf = (lead, projects = []) => activeProject(projects, lead?._id)?.name || '';

/** The one next step across the client and their projects, soonest first; null is "No next step set". */
export function nextStepOf(lead, projects = [], now = Date.now()) {
  const mine = projectsOf(projects, lead?._id);
  const all = [lead, ...mine].map(r => ({ record: r, action: liveNextAction(r, { projects, leads: [lead] }, now) })).filter(x => x.action && !x.action.doneAt && x.action.label);
  const due = (x) => ms(x.action.dueAt) || Infinity;
  const first = all.sort((a, b) => due(a) - due(b))[0];
  if (!first) return null;
  const at = ms(first.action.dueAt);
  return { label: first.action.label, dueAt: first.action.dueAt || '', late: !!at && midnight(at) < midnight(now), action: first.action, record: first.record };
}

/** Their posts: how many wait on them, how many they approved, and up to `max` to show, the ones waiting first, then the soonest day. */
export function clientPosts(posts, leadId, max = 4) {
  const mine = livePosts(mineOf(posts, leadId));
  const waiting = mine.filter(p => p.status === 'review'); const approved = mine.filter(p => p.status === 'approved');
  const byDay = (a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999'));
  return { waiting: waiting.length, approved: approved.length, show: [...waiting.sort(byDay), ...approved.sort(byDay)].filter(p => p.imageUrl).slice(0, max) };
}

/* ── The page ───────────────────────────────────────────────────── */
/** Everything the page draws for one client, worked out once. */
export function clientFacts(lead, projects = [], posts = [], now = Date.now()) {
  const { last, ...quiet } = quietOf(lead, projects, posts, now);
  return {
    lead, id: String(lead._id), standing: standingOf(lead, projects), monthly: monthlyOf(lead), social: lead.runsSocial === true,
    job: jobOf(lead, projects), lastJob: lastJobOf(lead, projects), next: nextStepOf(lead, projects, now), last, quiet,
    owes: owesOf(lead, projects, now), posts: clientPosts(posts, lead._id),
  };
}
/** The five boxes: what each one counts is what tapping it leaves on the page. */
export const CLIENT_BOXES = ['monthly', 'social', 'working', 'quiet', 'owes'];
export function inBox(f, id) {
  switch (id) {
    case 'monthly': return f.standing === 'monthly';
    case 'social': return f.social;
    case 'working': return f.standing === 'active';
    case 'quiet': return f.quiet.quiet;
    case 'owes': return f.owes.amount > 0;
    default: return true;
  }
}
const real = (facts) => facts.filter(f => !isTest(f.lead)); // the test client is in no box and no section
export function clientBar(all) {
  const facts = real(all);
  const of = (id) => facts.filter(f => inBox(f, id)); const sum = (list, get) => list.reduce((n, f) => n + get(f), 0);
  const monthly = of('monthly'); const social = of('social'); const owes = of('owes');
  return {
    monthly: { count: monthly.length, total: sum(monthly, f => f.monthly.amount), unset: monthly.filter(f => f.monthly.unset).length },
    social: { count: social.length, waiting: sum(social, f => f.posts.waiting) },
    working: { count: of('working').length },
    quiet: { count: of('quiet').length, red: of('quiet').filter(f => f.quiet.level === 'red').length },
    owes: { count: owes.length, amount: sum(owes, f => f.owes.amount), late: owes.filter(f => f.owes.late).length },
  };
}
const longestQuiet = (a, b) => (b.quiet.days ?? Infinity) - (a.quiet.days ?? Infinity) || 0;
/** The three sections in the page's order. The first two keep the order they were given; the third is longest quiet first, never logged on top. */
export function clientSections(all) {
  const facts = real(all);
  const none = facts.filter(f => f.standing === 'none');
  return { monthly: facts.filter(f => f.standing === 'monthly'), working: facts.filter(f => f.standing === 'active'), none: [...none.filter(f => f.quiet.days === null), ...none.filter(f => f.quiet.days !== null).sort(longestQuiet)] };
}
/** "Say hi to": the quietest clients, longest first. */
export const sayHiTo = (facts, max = 3) => clientSections(facts).none.filter(f => f.quiet.quiet).slice(0, max);
