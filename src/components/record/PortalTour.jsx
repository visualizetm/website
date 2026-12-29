import { useMemo, useState } from 'react';
import { Button, useConfirm, useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { apiFetch } from '../../shared/api';
import { tourOfAccount } from '../../lib/portalBuilder';

/* The walkthrough, as I see it on the record's Portal card (portal next, docs/portal-approved/SPEC.md section 11): one line, not
 * started, 3 of 7 done, finished or skipped and when, and Show it again, behind a confirm, once there is something to show again.
 * The walkthrough is the account's, so the line is on the home lead with a portal and nowhere else, and it counts the steps they
 * would be asked, over every business they see. Show it again clears portal.tour through call-leads' `action: 'portal'` ops (op
 * tour_reset); nothing is sent, and they see it the next time they open the app. No state of its own to wait for: the record is
 * already here. */
export default function PortalTour({ lead, readOnly = false, shell }) {
  const K = COPY.clientApp.crm;
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const leads = shell?.leads; const projects = shell?.projects;
  const tour = useMemo(() => tourOfAccount(leads, lead, projects), [leads, lead, projects]);
  if (!tour) return null;
  const again = async () => {
    if (!(await confirm({ title: K.tourTitle, body: K.tourBody, confirmLabel: K.tourAgain }))) return;
    setBusy(true);
    const r = await apiFetch('/api/admin/call-leads', { method: 'PATCH', body: { action: 'portal', op: 'tour_reset', id: String(lead._id) }, silent: true });
    setBusy(false);
    if (!r.ok) { toast.error(K.tourFailed); return; }
    shell?.leadOps?.applyLocal?.(lead._id, { portal: { ...(lead.portal || {}), tour: undefined } });
    toast.success(K.tourDone);
  };
  return (
    <div className="rc-ws-row rc-ws-tour">
      <p className="rc-ws-sub rc-ws-tour-line" role="status">{K.tour(tour.line)}</p>
      {!readOnly && tour.again && <Button variant="ghost" size="md" onClick={again} loading={busy} className="v-above rc-ws-tour-again">{K.tourAgain}</Button>}
      {confirmDialog}
    </div>
  );
}
