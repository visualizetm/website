import { useMemo } from 'react';
import { PortalCtx, usePortal } from '../parts';
import Project from '../Project';
import { Gone } from './Gone';

/* One thing to approve (/approve/<id>, over Home). First version: Project's own approval, this one alone, with its Approve and
 * its Ask for a change; once answered, the line Project keeps for it. */
const ONLY = ['approvals'];
export default function Approve({ id }) {
  const ctx = usePortal();
  const card = ctx.byId.approvals;
  const item = (Array.isArray(card?.items) ? card.items : []).find(a => a && String(a.id) === id);
  const one = useMemo(() => (item ? { ...ctx, byId: { ...ctx.byId, approvals: { ...card, items: [item] } } } : null), [ctx, card, item]);
  if (!one) return <Gone />;
  return <PortalCtx.Provider value={one}><Project only={ONLY} /></PortalCtx.Provider>;
}
