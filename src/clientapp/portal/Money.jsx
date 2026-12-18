import { Button, ProgressBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { RETAINERS, money } from '../../shared/pricing';
import { usePortal, usePrimary, Section, TabEmpty } from './parts';

/* Money (portal revamp): the summary (paid of total, a bar, one line, Pay when something is due), one row per invoice (Pay on an
 * unpaid one; no line carries a receipt link, so there is no Receipt button), the payment plan, and After launch: the active retainer, or the plans
 * and their prices read from src/shared/pricing.js with Ask about this. Nothing here marks anything paid: there is no "I paid". */
const C = COPY.clientApp.portal;
const STATUS_WORD = { paid: 'Paid', 'past-due': 'Past due', sent: 'Due', due: 'Due', draft: 'Not sent' };

export default function Money({ only = null }) {
  const { byId, openSheet, readOnly } = usePortal();
  const mayPrimary = usePrimary(); // one filled button per screen (portal UX fixes)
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
  if (!only && !inv && !pay && !plan && !ret && !plans.length) return <TabEmpty icon="CurrencyDollar" title={C.moneyEmpty} line={C.moneyEmptyLine} />;
  return (
    <div className="pa-stack">
      {show('invoices') && inv && (
        <Section id="summary" title="Summary" mod="invoices">
          <p className="pa-big">{inv.paidText} paid of {inv.totalText}</p>
          <ProgressBar value={Number(inv.pct) || 0} label={`${inv.paidText} paid of ${inv.totalText}`} />
          <p className="pa-line">{inv.line}</p>
          {pay && !readOnly && <div className="pa-actions"><Button variant={mayPrimary ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay')}>Pay {pay.amountText}</Button></div>}
        </Section>
      )}
      {show('pay') && (only || !inv) && pay && (
        <Section id="summary" title="Pay" mod="pay">
          <p className="pa-big">{pay.label}: {pay.amountText}</p>
          {!readOnly && <div className="pa-actions"><Button variant={mayPrimary ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay')}>Pay {pay.amountText}</Button></div>}
        </Section>
      )}
      {show('invoices') && rows.length > 0 && (
        <Section id="invoices" title="Invoices">
          <ul className="pa-list">
            {rows.map(r => {
              const open = r.status !== 'paid';
              /* A row's Pay is filled only when no Pay sits above it and it is the first open row. */
              const rowPrimary = mayPrimary && !pay && r === rows.find(x => x.status !== 'paid' && Array.isArray(x.methods) && x.methods.length > 0);
              return (
                <li key={r.id} className="pa-inv" data-status={r.status}>
                  <span className="pa-row-text"><span className="pa-row-title">{r.label}</span><span className="pa-row-line">{r.amountText}{r.due && open ? `, due ${r.due}` : ''}</span></span>
                  <span className={`pa-tag is-${r.status}`}>{STATUS_WORD[r.status] || 'Due'}</span>
                  {open && !readOnly && Array.isArray(r.methods) && r.methods.length > 0 && <Button size="md" variant={rowPrimary ? 'primary' : 'secondary'} onClick={() => openSheet('pay', { invoice: r })} aria-label={`Pay ${r.label}, ${r.amountText}`}>Pay</Button>}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {show('plan') && plan && (
        <Section id="plan" title={`Payment ${plan.n} of ${plan.of}`} mod="plan">
          {plan.nextDue && <p className="pa-line">{plan.nextAmountText} next, on {plan.nextDue}.</p>}
          <ol className="pa-dots" aria-label={`${(plan.dots || []).filter(d => d === 'paid').length} of ${(plan.dots || []).length} paid`}>{(plan.dots || []).map((d, i) => <li key={i} className={`pa-dotp${d === 'paid' ? ' is-paid' : ''}`} aria-hidden="true" />)}</ol>
          {plan.line && <p className="pa-line">{plan.line}</p>}
        </Section>
      )}
      {show('retainer') && active && (
        <Section id="after" title="Your plan" mod="retainer">
          <p className="pa-big">{active.name}: {active.priceText}</p>
          <p className="pa-line">{[active.renews, active.notice].filter(Boolean).join('. ')}.</p>
        </Section>
      )}
      {show('retainer') && plans.length > 0 && (
        <Section id="after" title="After launch" mod="retainer">
          <p className="pa-line">Keep it running once we launch. Cancel any time with 30 days notice.</p>
          <ul className="pa-list">
            {plans.map(r => (
              <li key={r.id} className="pa-plan" data-plan={r.id}>
                <span className="pa-row-text"><span className="pa-row-title">{r.label}: {money(r.price)} a month</span><span className="pa-row-line">{r.included.join(', ')}</span></span>
                {!readOnly && <Button size="md" variant="secondary" onClick={() => openSheet('message', { text: C.askAbout(r.label) })}>Ask about this</Button>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
