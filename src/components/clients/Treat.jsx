import { useEffect, useState } from 'react';
import { ChipGroup, Input, Select, Toggle } from '../../ui';
import { COPY } from '../../shared/copy';
import { MONTHLY_PLANS, money } from '../../shared/pricing';
import { monthlyOf } from '../../lib/clientStanding';
import { hasStripe } from '../../lib/clientMoves';
import { WarnLine } from './parts';

const C = COPY.clients;
const DAYS = Array.from({ length: 28 }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }));
const PLANS = [...MONTHLY_PLANS.map(p => ({ id: p.id, label: `${p.label}, ${money(p.price)}`, price: p.price })), { id: 'other', label: C.otherAmount }];
/* A plan is one of the three only while its price is what they pay; anything else is Other amount, so the number is never hidden. */
const planOf = (r) => (MONTHLY_PLANS.some(p => p.id === r?.planId && p.price === Number(r.amount)) ? r.planId : 'other');

/**
 * How I treat them (desktop job, Part 4): "Pays me every month", with what they pay for and the bill day under it while it is on, and "I run
 * their social". The one control for both, in the quick look and on the record. Every tap is one write with an Undo (useClientMoves).
 * Turning monthly on with no plan picked is "Set what they pay": nothing is billed until there is an amount.
 * @param {object} props
 * @param {object} props.lead
 * @param {object} props.moves what useClientMoves gave
 * @param {boolean} [props.readOnly]
 */
export default function Treat({ lead, moves, readOnly = false }) {
  const pays = monthlyOf(lead);
  const r = lead.retainer || {};
  const plan = planOf(r);
  const [other, setOther] = useState(false); // Other amount was tapped: the field shows before there is a number in it
  const [amount, setAmount] = useState('');
  useEffect(() => { setOther(false); setAmount(Number(r.amount) > 0 ? String(r.amount) : ''); }, [lead._id, r.amount, r.planId]);
  const picked = other ? 'other' : pays?.unset ? null : plan;
  const typing = !!pays && (other || pays.unset || plan === 'other');
  const pick = (id) => { if (id === 'other') { setOther(true); return; } setOther(false); if (id !== picked) moves.monthly(lead, { planId: id, amount: PLANS.find(p => p.id === id).price }); };
  const saveAmount = () => { const n = Number(amount); if (n > 0 && (n !== Number(r.amount) || plan !== 'other')) moves.monthly(lead, { planId: 'other', amount: n }); };
  return (
    <div className="cl-treat" role="group" aria-label={C.treat}>
      <Toggle label={C.paysMe} checked={!!pays} disabled={readOnly} onChange={(on) => (on ? moves.monthly(lead) : moves.monthlyOff(lead))} data-treat="monthly" />
      {pays && (
        <div className="cl-plan">
          {pays.unset && <WarnLine text={C.setPay} />}
          <ChipGroup label={C.plan} options={PLANS} value={picked} multi={false} allWhenEmpty={false} onChange={(id) => !readOnly && pick(id)} />
          <div className="cl-plan-row">
            {typing && <Input label={C.amount} leading="$" type="text" inputMode="numeric" value={amount} disabled={readOnly} data-treat="amount"
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} onBlur={saveAmount} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />}
            <Select label={C.billDay} options={DAYS} value={String(r.billDay || 1)} disabled={readOnly} onChange={(e) => moves.monthly(lead, { billDay: Number(e.target.value) })} data-treat="billday" />
          </div>
        </div>
      )}
      {!pays && hasStripe(lead) && <WarnLine text={C.stripeToo} />}
      <Toggle label={C.runsSocial} checked={lead.runsSocial === true} disabled={readOnly} onChange={(on) => moves.social(lead, on)} data-treat="social" />
    </div>
  );
}
