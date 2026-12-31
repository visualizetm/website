import { parseDate, dayKey } from '../shared/dates.js';
import { addMonths } from './projects.js';
import { retainerOf } from '../shared/pricing.js';

/* The writes behind the Clients page and the quick look (desktop job, Part 4), as patches for the shared lead helper. Pure: each returns
 * what to send and nothing here sends it. Undo is always the field as it was (`undoOf`). */
const clampDay = (d) => Math.max(1, Math.min(28, Math.round(Number(d)) || 1));

/** "I talked to them": one entry on the contact log, now. */
export const talkedPatch = (lead, now = Date.now()) => ({ contactLog: [...(Array.isArray(lead?.contactLog) ? lead.contactLog : []), { type: 'other', at: new Date(now).toISOString(), note: 'I talked to them' }] });

/** The next bill day on or after today, YYYY-MM-DD. */
export function nextBillDay(billDay, now = Date.now()) {
  const today = dayKey(new Date(now)); const first = `${today.slice(0, 8)}01`;
  const here = addMonths(first, 0, clampDay(billDay));
  return here >= today ? here : addMonths(first, 1, clampDay(billDay));
}

/** "Pays me every month" on, or its plan, amount or bill day changed. An amount of 0 is "Set what they pay": no bill day is counted until there
 *  is one, so nothing is due, pushed or drafted. A plan that was cancelled starts again from today; one that runs keeps its start. */
export function monthlyPatch(lead, { planId, amount, billDay } = {}, now = Date.now()) {
  const had = lead?.retainer && typeof lead.retainer === 'object' ? lead.retainer : {};
  const running = ['active', 'ending', 'paused'].includes(had.status);
  const plan = retainerOf(planId || (running ? had.planId : '')) || retainerOf('other');
  const pay = Math.max(0, Math.min(100000, Number(amount ?? (running ? had.amount : plan.price)) || 0));
  const day = clampDay(billDay ?? (had.billDay || parseDate(now)?.getDate()));
  const keep = running && day === Number(had.billDay) && String(had.nextBillAt || '') >= dayKey(new Date(now));
  return { retainer: {
    ...had, planId: plan.id, amount: pay, billDay: day, status: running && had.status !== 'paused' ? had.status : 'active',
    startedAt: running && had.startedAt ? had.startedAt : dayKey(new Date(now)), nextBillAt: pay > 0 ? (keep ? had.nextBillAt : nextBillDay(day, now)) : '',
    ...(running ? {} : { cancelAt: '', projectId: '', stripeCancelledAt: '' }),
  } };
}
/** Off: cancelled, nothing left to bill. Their Stripe subscription is not touched, so `hasStripe` says to cancel it there too. */
export const monthlyOffPatch = (lead) => ({ retainer: { ...(lead?.retainer || {}), status: 'cancelled', nextBillAt: '' } });
export const hasStripe = (lead) => !!lead?.retainer?.stripeSubscriptionId && !lead.retainer.stripeCancelledAt;
/** "I run their social". */
export const socialPatch = (on) => ({ runsSocial: !!on });
/** What puts back what a patch changed: the same keys as they were (a plan that was not there is null, a log an empty list). */
export const undoOf = (lead, patch) => Object.fromEntries(Object.keys(patch).map(k => [k, lead?.[k] !== undefined ? lead[k] : k === 'retainer' ? null : k === 'contactLog' ? [] : k === 'runsSocial' ? false : '']));

/** The words of "Draft a text": a hello in Rob's voice, by first name. It says there was a last project and never its name, which is Rob's own label ("Website") and not a way to talk. Nothing sends. */
export function hiText(lead, lastJob = '') {
  const first = String(lead?.askFor || '').trim().split(/[\s,]+/)[0];
  return `Hey${first ? ` ${first}` : ''}, it's Rob. How is everything going${lastJob ? ' since our last project' : ''}? Is there anything you need from me?`;
}
