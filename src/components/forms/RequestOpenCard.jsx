import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, IconTile, Button, SkeletonBlock, useDelayedLoading } from '../../ui';
import { usePushRel } from '../../shell/nav-history';
import { formsApi } from '../../lib/formsApi';
import { openCardOf, askName } from '../../lib/formRequests';

/* Custom forms, the Open requests card (docs/FORMS-CONTRACT.md), at the top of the record's Forms section: the count of open
 * requests and "{n} waiting on {first name}" (the Need more info ones); the whole card is one control and opens
 * /clients/:id/requests. A client who never sent a request gets nothing at all (the section stays quiet: its own forms list
 * and empty line say the rest); one whose requests are all done gets the one line, still opening the list. A slow load shows the
 * card's skeleton, a failed one a line with Retry. Props: { lead }. */
export default function RequestOpenCard({ lead }) {
  const pushRel = usePushRel();
  const id = lead?._id ? String(lead._id) : '';
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  /* A task ticked on the record (Done on a request's task) changes the count: refetch when the lead's request tasks move. */
  const tick = useMemo(() => (lead?.checklists || []).flatMap(l => l.items || []).filter(t => /^(fr|sc)/.test(String(t.id || ''))).map(t => `${t.id}${t.done ? 1 : 0}`).join(','), [lead?.checklists]);
  const load = useCallback(async () => {
    if (!id) return;
    setBusy(true);
    const r = await formsApi.requests(id);
    setBusy(false);
    if (r.ok) { setRows(Array.isArray(r.data?.requests) ? r.data.requests : []); setError(false); } else setError(true);
  }, [id]);
  useEffect(() => { load(); }, [load, tick]);
  const skel = useDelayedLoading(rows === null && !error && busy, 250);
  if (!id) return null;
  if (error && rows === null) {
    return (
      <div className="rqc rqc--err" data-forms="open-requests" role="status">
        <span className="rqc-sub">Requests did not load.</span>
        <Button variant="ghost" icon="RefreshCw01" onClick={load} loading={busy}>Retry</Button>
        <style>{rqcStyles}</style>
      </div>
    );
  }
  if (rows === null) return skel ? <div className="rqc-skel" aria-hidden="true"><SkeletonBlock height={68} radius="var(--v-radius-lg)" /><style>{rqcStyles}</style></div> : null;
  const card = openCardOf(rows, askName(rows[0] || {}, lead));
  if (!card) return null;
  const open = () => pushRel(`/clients/${encodeURIComponent(id)}/requests`);
  return (
    <Card padding={3} className="rqc" data-forms="open-requests">
      <button type="button" className="v-stretch" onClick={open} aria-label={`Open requests: ${card.line}, ${card.sub}`}>Open requests</button>
      <span className="rqc-row">
        <IconTile icon="ClipboardCheck" tone={card.waiting ? 'callback' : card.open ? 'new' : 'neutral'} size="sm" />
        <span className="rqc-text">
          <span className="rqc-line">{card.line}</span>
          <span className={`rqc-sub${card.waiting ? ' rqc-sub--wait' : ''}`}>{card.sub}</span>
        </span>
        <span className="rqc-go" aria-hidden="true">Open</span>
      </span>
      <style>{rqcStyles}</style>
    </Card>
  );
}

const rqcStyles = `
  .rqc { min-height: var(--v-tap); animation: rqc-in var(--v-dur-enter) var(--v-ease-out) both; }
  @keyframes rqc-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .rqc { animation: none; } }
  .rqc:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .rqc > .v-stretch:focus-visible { outline: 0; }
  .rqc-row { display: flex; align-items: center; gap: var(--v-space-3); min-width: 0; }
  .rqc-text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  .rqc-line { font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .rqc-sub { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .rqc-sub--wait { color: var(--v-status-callback-text); }
  .rqc-go { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); flex-shrink: 0; }
  .rqc--err { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-height: var(--v-tap); }
  .rqc-skel { display: block; }
`;
