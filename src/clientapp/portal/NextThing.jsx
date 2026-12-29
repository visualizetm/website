/* LOCAL STUB, never committed: the Home builder's file replaces it. */
import { Button, Card } from '../../ui';
import { moreLine, needWords } from '../../shared/portalNeeds';
import { usePortal, BizBadge } from './parts';

export function useOpenNeed() { const { go, goApp, openSheet, data } = usePortal(); return (n) => { const to = data?.account ? (p) => goApp(`/b/${n.biz}${p}`) : go; if (n.kind === 'pay') openSheet('pay', { invoice: n }); else if (n.kind === 'form') to(`/forms/${n.ref}`); else to(`/${n.kind === 'approval' ? 'approve' : n.kind}/${n.ref || n.itemId}`); }; }
export function NeedRow({ item }) { const w = needWords(item, {}); return <button type="button" className="pa-row">{w.title}</button>; }
export function StatusCards() { return null; }
export function LatestFromMe() { return null; }
export default function NextThing({ items = [], quiet = false }) {
  const open = useOpenNeed();
  const top = items[0];
  if (!top) return <Card className="pa-sec" data-stub="caught-up">You're all caught up.</Card>;
  const w = needWords(top, {});
  return <Card className="pa-sec" data-stub="next">{top.biz && <BizBadge look={top} size={32} />}<p>{w.title}</p><p>{w.line}</p><Button full variant={quiet ? 'secondary' : 'primary'} onClick={() => open(top)}>{w.verb}</Button>{items.length > 1 && <p>{moreLine(items.length - 1)}</p>}</Card>;
}
