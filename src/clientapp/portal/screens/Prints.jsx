import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, Card, ConfirmDialog, Icon, Textarea } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { usePortal } from '../parts';
import DoneScreen from '../DoneScreen';
import { hold, kept, orderNow, seen, subscribe, undo, watch } from '../printOrder';
import { Gone } from './Gone';
import '../../icons';

/* Order more prints (/prints, under You): pick, Order, one yes, then thirty seconds to undo before it goes. The order that waits is
 * held outside the screen, in portal/printOrder.js (decision 43): leaving Order more prints, or the whole page, still sends it, an app
 * closed inside the thirty seconds sends it on the way out, and Sign out sends it first. No money moves here: I send a payment link. */
const P = COPY.clientApp.pages;
const NOTE_MAX = 600;
const money = (n) => `$${n.toLocaleString()}`;

export default function Prints() {
  const { api, byId, post, toast, inert } = usePortal();
  const card = byId.reorder;
  const now = useSyncExternalStore(subscribe, orderNow, orderNow);
  const [form, setForm] = useState(() => kept.get(api) || { qty: {}, note: '' });
  const [asking, setAsking] = useState(false);
  const mine = now?.api === api ? now : null;
  /* Done was read: the next visit starts a new order. */
  useEffect(() => { watch(api); return () => { watch(''); seen(); }; }, [api]);
  if (mine?.state === 'sent') return <DoneScreen title={P.orderDone} line={P.orderDoneLine} icon="Printer" />;
  if (!card) return <Gone icon="Printer" line={COPY.clientApp.screens.noPrints} />;
  const change = (patch) => setForm(f => { const next = { ...f, ...patch }; kept.set(api, next); return next; });
  const picks = Array.isArray(card.picks) ? card.picks : [];
  const max = Number(card.maxQty) || 500;
  const count = (id) => Number(form.qty[id]) || 0;
  const step = (id, by) => change({ qty: { ...form.qty, [id]: Math.min(max, Math.max(0, count(id) + by)) } });
  const chosen = picks.filter(p => count(p.id) > 0).map(p => ({ ...p, qty: count(p.id) }));
  const total = money(chosen.reduce((n, p) => n + p.price * p.qty, 0));
  const list = chosen.map(p => P.orderTimes(p.qty, p.label)).join(', ');
  const order = async () => {
    setAsking(false);
    const body = { action: 'reorder', items: chosen.map(p => ({ id: p.id, qty: p.qty })), note: form.note.trim().slice(0, NOTE_MAX) };
    if (inert) { await post(body); return; } // Rob's preview: the toast at once, nothing waits, and the order stays as picked
    hold({ api, body, list, post, toast });
  };
  if (mine) {
    return (
      <div className="pa-stack pa-pg" data-page="prints" data-order={mine.state}>
        <Card as="section" className="pa-sec" aria-label={P.orderGoing}>
          <h2 className="pa-sec-h">{P.orderGoing}</h2>
          <p className="pa-say" role="status">{mine.list}</p>
          <p className="pa-line">{P.orderGoingLine}</p>
          <Button size="lg" full variant="secondary" onClick={() => undo(mine, toast)} loading={mine.state === 'sending'} data-action="undo">{P.undo}</Button>
        </Card>
      </div>
    );
  }
  return (
    <div className="pa-stack pa-pg" data-page="prints">
      <Card as="section" className="pa-sec" aria-label={P.prints} data-section="reorder">
        <p className="pa-lead">{P.pickLine}</p>
        <ul className="pa-list">
          {picks.map(p => (
            <li key={p.id} className="pa-pick" data-pick={p.id}>
              <span className="pa-row-text"><span className="pa-row-title" id={`pick-${p.id}`}>{p.label}</span><span className="pa-row-line">{P.each(p.priceText)}</span></span>
              <span className="pa-tally" role="group" aria-label={p.label}>
                <button type="button" className="pa-tally-btn" aria-label={P.less} aria-describedby={`pick-${p.id}`} aria-disabled={!count(p.id)} onClick={() => step(p.id, -1)}><Icon icon="Minus" size={16} /></button>
                <span className="pa-num pa-tally-n" aria-live="polite"><span aria-hidden="true">{count(p.id)}</span><span className="v-sr-only">{P.count(count(p.id))}</span></span>
                <button type="button" className="pa-tally-btn" aria-label={P.more} aria-describedby={`pick-${p.id}`} aria-disabled={count(p.id) >= max} onClick={() => step(p.id, 1)}><Icon icon="Plus" size={16} /></button>
              </span>
            </li>
          ))}
        </ul>
        {chosen.length > 0 && <Textarea label={P.noteLabel} rows={2} maxLength={NOTE_MAX} value={form.note} onChange={(e) => change({ note: e.target.value.slice(0, NOTE_MAX) })} placeholder={P.notePlaceholder} />}
      </Card>
      <Button size="lg" full disabled={!chosen.length} onClick={() => setAsking(true)} data-action="order">{P.order(chosen.length ? total : '')}</Button>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={order} title={P.orderAsk} body={P.orderBody(list, total)} confirmLabel={P.orderYes} cancelLabel={P.orderNo} className="pa-dialog" />
    </div>
  );
}
