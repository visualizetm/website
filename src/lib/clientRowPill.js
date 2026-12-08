import { projectsOf, activeProject, isOnRetainer, clientStatusOf, nextDateFor, paidTotal, scheduleTotal, localDate } from './projects';
import { invoicesOf, invoicesPastDue } from './invoices';
import { projectStageOf } from '../shared/semantics';
import { money } from '../shared/format';

/* The one pill on a client row (UI simplification, part B). First match
 * wins: money past due, the next amount due, the retainer, delivered, the
 * active project's stage, or no project at all. It is the thing that
 * decides what Rob does next on the Clients screen. */
const fmtDayShort = (s) => { const d = localDate(s); return d ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''; };

export function clientRowPill(lead, projects = [], now = Date.now()) {
  const mine = projectsOf(projects, lead._id);
  const past = mine.flatMap(p => invoicesPastDue(invoicesOf(p), now)).reduce((n, s) => n + (Number(s.amount) || 0), 0);
  if (past > 0) return { id: 'past-due', label: `${money(past)} past due`, tone: 'danger' };
  const next = nextDateFor(lead, projects, now);
  if (next) return { id: 'due', label: `${money(next.amount)} due ${fmtDayShort(next.dueAt)}`, tone: 'new' };
  if (isOnRetainer(lead)) return { id: 'retainer', label: 'Retainer', tone: 'booked' };
  if (clientStatusOf(lead, projects) === 'delivered') return { id: 'delivered', label: 'Delivered', tone: 'neutral' };
  const p = activeProject(projects, lead._id);
  if (p) return { id: 'stage', label: projectStageOf(p.stage).label, tone: 'progress' };
  return { id: 'none', label: 'No project', tone: 'neutral' };
}

/** Line two of a client row: the package and the money, or no project yet. */
export function clientRowLine(lead, projects = []) {
  const p = activeProject(projects, lead._id);
  return p ? `${p.name} · ${money(paidTotal(p))} of ${money(scheduleTotal(p))}` : 'No project yet';
}

/* The Clients grid on a phone (Less Clutter): one status line per tile with a coloured dot, and the order that puts the clients who need
 * Rob first.
 *   red      money is late (past due), or a deposit is the next thing owed
 *   yellow   posts wait for the client's approval
 *   green    on a retainer (Site Care) and nothing late
 *   grey     everything else: the project's stage, delivered, or no project yet */
export function clientTileStatus(lead, projects = [], posts = [], now = Date.now()) {
  const mine = projectsOf(projects, lead._id);
  const past = mine.flatMap(p => invoicesPastDue(invoicesOf(p), now)).reduce((n, s) => n + (Number(s.amount) || 0), 0);
  if (past > 0) return { tone: 'red', text: `${money(past)} past due`, needs: true };
  const deposit = mine.map(p => invoicesOf(p).filter(s => s.status !== 'paid' && !s.paidAt && /deposit/i.test(String(s.label || ''))).sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)))[0]).find(Boolean);
  if (deposit) return { tone: 'red', text: `Deposit due${deposit.amount ? `, ${money(deposit.amount)}` : ''}`, needs: true };
  const review = (posts || []).filter(p => String(p.leadId) === String(lead._id) && p.status === 'review' && !p.deleted && !p.archived).length;
  if (review) return { tone: 'yellow', text: `${review} ${review === 1 ? 'post needs' : 'posts need'} approval`, needs: true };
  if (isOnRetainer(lead)) return { tone: 'green', text: 'Site Care, all good', needs: false };
  if (clientStatusOf(lead, projects) === 'delivered') return { tone: 'grey', text: 'Delivered', needs: false };
  const p = activeProject(projects, lead._id);
  return { tone: 'grey', text: p ? projectStageOf(p.stage).label : 'No project yet', needs: false };
}
const TONE_ORDER = { red: 0, yellow: 1, green: 2, grey: 2 };
/** The grid's order: red, then yellow, then the rest, each keeping the list's own order. Pure; `statusOf(lead)` gives the tile status. */
export const needsRobFirst = (leads, statusOf) => leads.map((l, i) => ({ l, i, t: TONE_ORDER[statusOf(l).tone] ?? 3 })).sort((a, b) => a.t - b.t || a.i - b.i).map(x => x.l);
