import { useState } from 'react';
import { Button, Icon, SegmentedControl } from '../../ui';
import { COPY } from '../../shared/copy';
import { RETAINERS, money } from '../../shared/pricing';
import { usePortal, usePrimary, Section, TabEmpty, BigMoney, SegBar } from './parts';

/* Money (portal revamp 2): Paid and Due now as two cards (side by side on a computer), each a label and the big figure; Due now
 * carries Pay, which opens the pay sheet. Then Payments: All, Paid and Due over one row per sent invoice (its amount and state in
 * words at the right, Pay on an open one), the payment plan, and After launch: the active retainer, or the plans and their prices
 * read from src/shared/pricing.js with Ask about this. Nothing here marks anything paid: there is no "I paid". A row carries its
 * label, amount, state and due day only, so that is all it says: no paid date and no method is ever invented. */
const C = COPY.clientApp.portal;
const STATUS_WORD = { paid: 'Paid', 'past-due': 'Past due', sent: 'Due', due: 'Due', draft: 'Not sent' };

/** A due day ('YYYY-MM-DD') in words: "Mon, Dec 21". Anything else is ''. */
function dayWords(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
/** Urgency in words, the colour only backing it up: "Due Mon, Dec 21", "Past due since Mon, Dec 21". */
const dueWords = (ymd, late) => { const d = dayWords(ymd); return d ? (late ? `Past due since ${d}` : `Due ${d}`) : (late ? 'Past due' : ''); };
const TILE = { paid: 'CheckCircle', 'past-due': 'AlertTriangle' };

export default function Money({ only = null }) {
  const { byId, openSheet } = usePortal();
  const mayPrimary = usePrimary(); // one filled button per screen (portal UX fixes)
  const [filter, setFilter] = useState('all');
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const inv = byId.invoices && !byId.invoices.locked ? byId.invoices : null;
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  const plan = byId.plan && !byId.plan.locked ? byId.plan : null;
  const ret = byId.retainer && !byId.retainer.locked ? byId.retainer : null;
  const delivered = !!byId.home?.delivered;
  const rows = Array.isArray(inv?.rows) ? inv.rows : [];
  const offer = ret?.mode === 'offer' ? ret : null;
  const active = ret?.mode === 'active' ? ret : null;
  const plans = delivered && !active ? (offer ? RETAINERS.filter(r => r.label === offer.name) : RETAINERS) : [];
  if (!only && !inv && !pay && !plan && !ret && !plans.length) return <TabEmpty icon="CurrencyDollar" title={C.moneyEmpty} />;
  const paidRows = rows.filter(r => r.status === 'paid');
  const openRows = rows.filter(r => r.status !== 'paid');
  const showPaid = show('invoices') && !!inv;
  /* Due now: the pay card's invoice; "Nothing due right now" only when no sent invoice is open, never beside an open row. */
  const showDue = (!!pay && (show('pay') || showPaid)) || (showPaid && !openRows.length);
  /* The filter shows only when it can tell two kinds apart; with one kind every row is already on view. */
  const filtered = paidRows.length > 0 && openRows.length > 0;
  const view = filtered ? filter : 'all';
  const listed = view === 'paid' ? paidRows : view === 'due' ? openRows : rows;
  /* A row's Pay is filled only when no Pay sits above it and it is the first open row. */
  const firstPayable = rows.find(x => x.status !== 'paid' && Array.isArray(x.methods) && x.methods.length > 0);
  const paidOf = plan ? (plan.dots || []).filter(d => d === 'paid').length : 0;
  return (
    <div className="pa-stack" data-page="money">
      {(showPaid || showDue) && (
        <div className="pa-mtop">
          {showPaid && (
            <Section id="paid" title="Paid" mod="invoices">
              <BigMoney text={inv.paidText} data-amount="paid" />
              <p className="pa-line">Of {inv.totalText}. {inv.line}</p>
            </Section>
          )}
          {showDue && (
            <Section id="summary" title="Due now" mod="pay">
              {pay ? (
                <>
                  <BigMoney text={pay.amountText} data-amount="due" />
                  <p className={`pa-line${pay.pastDue ? ' pa-late' : ''}`}>{[pay.label, dueWords(pay.due, pay.pastDue)].filter(Boolean).join('. ')}</p>
                  <div className="pa-actions"><Button variant={mayPrimary ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay')}>Pay {pay.amountText}</Button></div>
                </>
              ) : <p className="pa-pj-name" data-amount="none">Nothing due right now</p>}
            </Section>
          )}
        </div>
      )}
      {show('invoices') && rows.length > 0 && (
        <Section id="invoices" title="Payments">
          {filtered && (
            <SegmentedControl className="pa-filter" label="Show payments" value={view} onChange={setFilter}
              options={[{ id: 'all', label: 'All', count: rows.length }, { id: 'paid', label: 'Paid', count: paidRows.length }, { id: 'due', label: 'Due', count: openRows.length }]} />
          )}
          <ul className="pa-list" data-filter={view}>
            {listed.map(r => {
              const open = r.status !== 'paid';
              const late = r.status === 'past-due';
              const rowPrimary = mayPrimary && !pay && r === firstPayable;
              const meta = open ? dueWords(r.due, late) : '';
              return (
                <li key={r.id} className="pa-inv" data-status={r.status}>
                  <span className={`pa-ftile${open ? '' : ' is-ok'}${late ? ' is-late' : ''}`} aria-hidden="true"><Icon icon={TILE[r.status] || 'Receipt'} size={18} /></span>
                  <span className="pa-row-text"><span className="pa-row-title">{r.label}</span>{meta && <span className="pa-row-line">{meta}</span>}</span>
                  <span className="pa-row-end"><span className="pa-row-amt">{r.amountText}</span><span className={`pa-tag is-${r.status}`}>{STATUS_WORD[r.status] || 'Due'}</span></span>
                  {open && Array.isArray(r.methods) && r.methods.length > 0 && <Button size="md" className="pa-inv-pay" variant={rowPrimary ? 'primary' : 'secondary'} onClick={() => openSheet('pay', { invoice: r })} aria-label={`Pay ${r.label}, ${r.amountText}`}>Pay</Button>}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {show('plan') && plan && (
        <Section id="plan" title={`Payment ${plan.n} of ${plan.of}`} mod="plan">
          <SegBar segments={(plan.dots || []).map((d, i) => ({ id: `p${i}`, state: d === 'paid' ? 'done' : i === paidOf ? 'now' : 'next' }))} />
          <p className="pa-line pa-num">{paidOf} of {(plan.dots || []).length} paid{plan.nextDue ? `. ${plan.nextAmountText} next, due ${dayWords(plan.nextDue) || plan.nextDue}.` : '.'}</p>
          {plan.line && <p className="pa-line">{plan.line}</p>}
        </Section>
      )}
      {show('retainer') && active && (
        <Section id="after" title="Your plan" mod="retainer">
          <p className="pa-pj-name">{active.name}: {active.priceText}</p>
          <p className="pa-line">{[active.renews, active.notice].filter(Boolean).join('. ')}.</p>
        </Section>
      )}
      {show('retainer') && plans.length > 0 && (
        <Section id="after" title="After launch" mod="retainer">
          <p className="pa-line">Keep it running after launch. Cancel any time with 30 days notice.</p>
          <ul className="pa-list">
            {plans.map(r => (
              <li key={r.id} className="pa-plan" data-plan={r.id}>
                <span className="pa-row-text"><span className="pa-row-title">{r.label}: <span className="pa-num">{money(r.price)}</span> a month</span><span className="pa-row-line">{r.included.join(', ')}</span></span>
                <Button size="md" variant="secondary" onClick={() => openSheet('message', { text: C.askAbout(r.label) })}>Ask about this</Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
