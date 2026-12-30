import { useContext, useEffect, useState } from 'react';
import { Button, Card, Icon, Pill } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { RETAINERS, money } from '../../shared/pricing';
import { newYorkDay, payName, payOwed } from '../../shared/portalNeeds';
import { dayWords, monthlyOf } from '../../lib/portalApp';
import { usePortal, usePrimary, OverrideCtx, Section, BigMoney, SegBar } from './parts';
import { FoldCard, FoldRow, QuietLink, hasBlock, shortDay } from './pageParts';
import Tip from './Tip';
import { PayingLine } from './NextThing';
import { usePaying } from './paying';
import '../icons';

/* Money (portal next, SPEC 6): what they owe, once, with the page's one filled button; then anything else that is due (each row
 * opens its own Pay sheet), the payment plan, what they paid (the newest five, then Show all), what renews every month or is paused, and, closed,
 * what I can keep running after launch, its prices read from src/shared/pricing.js. Nothing here marks anything paid: there is no
 * "I paid". A paid row says its day only when the door sends one. A block on a page I built draws one card through `only`. */
const C = COPY.clientApp.portal;
const P = COPY.clientApp.pages;
const NEWEST = 5;

const nextDayKey = (key) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
/** The head of the owed card: "Due today", "Due Thu, Jan 28", "Was due Sun, Dec 20", or "Due now" when no day is known. */
function dueHead(due, late, today) {
  const day = dayWords(due);
  if (late) return day ? P.wasDue(day) : P.pastDue;
  return !day ? P.dueNow : due === today ? P.dueToday : due === nextDayKey(today) ? P.dueTomorrow : P.dueOn(day);
}
const lateOf = (x, today) => !!x && (x.pastDue === true || x.status === 'past-due' || (!!x.due && x.due < today));

/** Which open payment leads, and which come after it: { lead, also, later }. The pay card leads once it is owed (a plan's next one a
 *  week before its day); `later` is that payment while its day is still far off. The same invoice is never on the page twice. */
export function owedOf(pay, rows, today, plan = null) {
  /* A plan's later payments are the plan card's until a week before their day: sent long ago, owed on their day (decision 71). */
  const ahead = (r) => !!plan && /^Payment( \d+ of \d+)?$/.test(payName(r)) && !payOwed({ ...r, plan: true }, today);
  const open = rows.filter(r => r.status !== 'paid');
  const same = (r) => r.amountText === pay?.amountText && (r.due || '') === (pay?.due || '');
  const twin = pay ? open.find(r => same(r) && r.label === pay.label) || open.find(same) : null;
  const rest = open.filter(r => r !== twin && !ahead(r));
  if (payOwed(pay, today)) return { lead: { ...pay, what: payName(pay), row: null }, also: rest, later: null };
  const later = pay && /[1-9]/.test(String(pay.amountText || '')) ? pay : null;
  return rest.length ? { lead: { ...rest[0], what: payName(rest[0]), row: rest[0] }, also: rest.slice(1), later } : { lead: null, also: [], later };
}

/** What renews, in words: "Renews on the 15th.", or "Renews on Mon, Mar 15." when that is more than a month off, then how to cancel. The 1st is left out: the door says
 *  it both for a plan that renews on the 1st and for one with no day. */
const nthOf = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
export function retainerLine(ret, now = Date.now()) {
  const r = String(ret?.renews || '');
  const day = /^Renews (\d{4}-\d{2}-\d{2})/.exec(r); const nth = /^Renews on the (\d+(?:st|nd|rd|th))/.exec(r);
  const soon = day && Date.parse(`${day[1]}T12:00:00Z`) - now <= 32 * 864e5; // the next one, so its day of the month is the day it renews on
  const renews = day && dayWords(day[1]) ? P.renewsOn(soon ? `the ${nthOf(Number(day[1].slice(8)))}` : dayWords(day[1])) : nth && nth[1] !== '1st' ? P.renewsOn(`the ${nth[1]}`) : '';
  const notice = /^(\d+) day/.exec(String(ret?.notice || ''));
  return [renews, notice ? P.cancel(notice[1]) : ''].filter(Boolean).join(' ');
}

function Owed({ lead, today, soFar = '' }) {
  const { openSheet, bizId } = usePortal();
  const mayPrimary = usePrimary(); // one filled button per screen (portal UX fixes)
  const paying = usePaying(lead, bizId);
  const ov = useContext(OverrideCtx);
  const mine = ov?.ref === 'pay' ? ov : null; // my own title and words on a page I built
  const late = lateOf(lead, today);
  const head = dueHead(lead.due, late, today);
  const canPay = !lead.row || (Array.isArray(lead.methods) && lead.methods.length > 0);
  return (
    <Card as="section" className="pa-sec" aria-label={mine?.title || P.owe} data-section="summary">
      <div className="pa-sec-head">
        <h2 className="pa-sec-h">{mine?.title || head}</h2>
        {late && head !== P.pastDue && <Pill tone="danger" label={P.pastDue} size="sm" icon={false} />}
      </div>
      {mine?.text && <p className="pa-line pa-pre">{mine.text}</p>}
      <BigMoney text={lead.amountText} data-amount="due" />
      <p className="pa-line">{mine?.title ? `${lead.what}. ${head}.` : lead.what}</p>
      <PayingLine pay={lead} />
      {canPay && <Button size="lg" full variant={mayPrimary && !paying ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay', lead.row ? { invoice: lead.row } : undefined)}>{P.pay(lead.amountText)}</Button>}
      {soFar && <p className="pa-line" data-amount="so-far">{soFar}</p>}
    </Card>
  );
}

function Clear({ later, plan, soFar = '' }) {
  const { openSheet } = usePortal();
  const amount = later?.amountText || plan?.nextAmountText || '';
  return (
    <Card as="section" className="pa-sec" aria-labelledby="pa-clear-h" data-section="summary" data-amount="none">
      <div className="pa-cu">
        <span className="pa-ftile is-ok pa-cu-i" aria-hidden="true"><Icon icon="Check" size={22} /></span>
        <div>
          <h2 className="pa-cu-t" id="pa-clear-h">{P.clear}</h2>
          {amount && <p className="pa-line">{P.nextOne(amount, dayWords(later?.due || plan?.nextDue))}</p>}
          {soFar && <p className="pa-line">{soFar}</p>}
          {later && <QuietLink onClick={() => openSheet('pay')}>{P.payEarly}</QuietLink>}
        </div>
      </div>
    </Card>
  );
}

function OpenRow({ r, today }) {
  const { openSheet } = usePortal();
  const late = lateOf(r, today);
  return (
    <li className="pa-inv" data-status={r.status}>
      <span className={`pa-ftile${late ? ' is-late' : ''}`} aria-hidden="true"><Icon icon={late ? 'AlertTriangle' : 'Receipt'} size={18} /></span>
      <span className="pa-row-text"><span className="pa-row-title">{r.label}</span><span className={`pa-row-line${late ? ' pa-late' : ''}`}>{dueHead(r.due, late, today)}</span></span>
      <span className="pa-row-end"><span className="pa-row-amt">{r.amountText}</span></span>
      {Array.isArray(r.methods) && r.methods.length > 0 && <Button size="md" className="pa-inv-pay" variant="secondary" onClick={() => openSheet('pay', { invoice: r })} aria-label={P.payFor(r.label, r.amountText)}>{P.payRow}</Button>}
    </li>
  );
}

/** Paid: how much of the whole, then the payments, newest first, five until they ask for the rest. */
function Paid({ inv, rows }) {
  const [all, setAll] = useState(false);
  const sorted = rows.map((r, i) => ({ r, i })).sort((a, b) => String(b.r.paidAt || '').localeCompare(String(a.r.paidAt || '')) || b.i - a.i).map(x => x.r);
  return (
    <Section id="paid" title={P.paid} mod="invoices">
      <p className="pa-line" data-amount="paid">{P.paidOf(inv.paidText, inv.totalText)}. {inv.line}</p>
      <ul className="pa-list">
        {(all ? sorted : sorted.slice(0, NEWEST)).map(r => (
          <li key={r.id} className="pa-inv" data-status="paid">
            <span className="pa-ftile is-ok" aria-hidden="true"><Icon icon="CheckCircle" size={18} /></span>
            <span className="pa-row-text"><span className="pa-row-title">{r.label}</span>{shortDay(r.paidAt) && <span className="pa-row-line">{shortDay(r.paidAt)}</span>}</span>
            <span className="pa-row-end"><span className="pa-row-amt">{r.amountText}</span></span>
          </li>
        ))}
      </ul>
      {sorted.length > NEWEST && <QuietLink aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? P.showFewer : P.showAll(sorted.length)}</QuietLink>}
    </Section>
  );
}

function Plan({ plan, today, later = null }) {
  const { openSheet } = usePortal();
  const dots = Array.isArray(plan.dots) ? plan.dots : [];
  const paid = dots.filter(d => d === 'paid').length;
  const day = dayWords(plan.nextDue);
  const next = !plan.nextAmountText ? '' : plan.nextDue && plan.nextDue < today ? P.planLate(plan.nextAmountText, day) : payOwed({ plan: true, amountText: plan.nextAmountText, due: plan.nextDue }, today)
    ? P.planNext(plan.nextAmountText, plan.nextDue === today ? P.dueToday.toLowerCase() : day ? `due ${day}` : '') : P.nextOne(plan.nextAmountText, day);
  return (
    <Section id="plan" title={P.plan} mod="plan" action={<span className="pa-row-line pa-num">{P.planPaid(paid, dots.length)}</span>}>
      <SegBar segments={dots.map((d, i) => ({ id: `p${i}`, state: d === 'paid' ? 'done' : i === paid ? 'now' : 'next' }))} />
      {next && <p className="pa-say">{next}</p>}
      {plan.line && <p className="pa-line">{plan.line}</p>}
      {later && <QuietLink onClick={() => openSheet('pay')}>{P.payEarly}</QuietLink>}
    </Section>
  );
}

function AfterPlans({ plans }) {
  const { openSheet } = usePortal();
  return (
    <>
      <p className="pa-line">{P.afterLine}</p>
      <ul className="pa-list">
        {plans.map(r => (
          <li key={r.id} className="pa-plan" data-plan={r.id}>
            <span className="pa-row-text"><span className="pa-row-title">{r.label}: {money(r.price)} {P.aMonth}</span><span className="pa-row-line">{r.included.join(', ')}</span></span>
            <Button size="md" variant="secondary" onClick={() => openSheet('message', { text: C.askAbout(r.label) })}>{P.ask}</Button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Money({ only = null }) {
  const { byId, data, setTitle } = usePortal();
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const inv = byId.invoices && !byId.invoices.locked ? byId.invoices : null;
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  const plan = byId.plan && !byId.plan.locked ? byId.plan : null;
  const ret = byId.retainer;
  const { active, paused, offer } = monthlyOf(ret, byId.home?.delivered);
  const today = newYorkDay(Date.now());
  const rows = Array.isArray(inv?.rows) ? inv.rows : [];
  const paidRows = rows.filter(r => r.status === 'paid');
  const { lead, also, later } = owedOf(pay, rows, today, plan);
  const plans = !offer ? [] : ret?.mode === 'offer' && !ret.locked ? RETAINERS.filter(r => r.label === ret.name) : RETAINERS;
  /* The page's own line says where they stand. On a page I built the head is mine. */
  const owed = lead ? [lead, ...also] : [];
  const line = only || !(inv || pay || plan) ? '' : owed.length ? P.due(owed.length, owed.filter(x => lateOf(x, today)).length) : P.paidUp;
  useEffect(() => { if (line) setTitle?.('', line); }, [line, setTitle]);
  /* On a page I built, the owed card is the pay block's; a page with no pay block lists every open payment with the invoices. */
  const listed = !only || (show('invoices') && pay && hasBlock(data, 'pay')) ? also : show('invoices') ? rows.filter(r => r.status !== 'paid') : [];
  const soFar = inv && !paidRows.length && (!only || show('pay')) ? `${P.paidOf(inv.paidText, inv.totalText)}. ${inv.line}` : '';
  const cards = (
    <>
      {!only && lead && !paidRows.length && <Tip id="money" kind="pay" />}
      {(!only || (show('pay') && pay)) && (lead ? <Owed lead={lead} today={today} soFar={soFar} /> : <Clear later={later} plan={plan} soFar={soFar} />)}
      {listed.length > 0 && (
        <Section id="also" title={only ? P.open : P.alsoDue}>
          <ul className="pa-list">{listed.map(r => <OpenRow key={r.id} r={r} today={today} />)}</ul>
        </Section>
      )}
      {show('plan') && plan && <Plan plan={plan} today={today} later={later && (only ? !hasBlock(data, 'pay') : !!lead) ? later : null} />}
      {show('invoices') && inv && paidRows.length > 0 && <Paid inv={inv} rows={paidRows} />}
      {show('retainer') && active && (
        <Section id="after" title={P.monthly} mod="retainer">
          <p className="pa-pj-name">{active.name}: {active.priceText}</p>
          {retainerLine(active) && <p className="pa-line">{retainerLine(active)}</p>}
        </Section>
      )}
      {show('retainer') && paused && <Section id="after" title={P.monthly} mod="retainer"><p className="pa-line" data-paused="true">{P.paused(paused.name)}</p></Section>}
      {show('retainer') && plans.length > 0 && (only
        ? <Section id="after" title={P.after} mod="retainer"><AfterPlans plans={plans} /></Section>
        : <FoldCard label={P.after} data-section="after"><FoldRow title={P.after}><div className="pa-infold pa-sec"><AfterPlans plans={plans} /></div></FoldRow></FoldCard>)}
    </>
  );
  return <div className={`pa-stack pa-pg${only ? '' : ' pa-pg--full'}`} data-page="money">{cards}</div>;
}
