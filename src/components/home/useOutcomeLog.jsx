import { useRef, useState } from 'react';
import { Button, Sheet, Stack, useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { OUTCOMES } from '../../shared/semantics';
import { useShell } from '../../shell/ShellContext';
import { callOutcomeSet, outcomeUndoSet } from '../../lib/callOutcome';
import { applyOutcome, outcomeRemoves, restoreLead } from '../../lib/lists';
import OutcomeSheet from '../OutcomeSheet';

/**
 * Log the outcome of a call from a list of tasks (Home's Next up, and Today on a computer): pick one of the five, then its own sheet
 * (src/components/OutcomeSheet.jsx), then the same write the Call Console makes (src/lib/callOutcome.js) with the dial list's rule on
 * the same beat, and an Undo. `ask(item)` opens it, `sheets` is drawn once by the screen.
 * @param {object} o
 * @param {Array} o.leads the newest leads, so an Undo a few seconds later writes over the newest copy
 * @param {(id: string, set: object) => Promise<boolean>} o.onPatchLead
 * @param {(item: object) => void} [o.onStart] the write is on its way
 * @param {(item: object) => void} [o.onBack] it did not save, or Rob undid it
 * @param {(item: object) => void} [o.onSaved]
 */
export default function useOutcomeLog({ leads, onPatchLead, onStart, onBack, onSaved }) {
  const shell = useShell();
  const toast = useToast();
  const [logging, setLogging] = useState(null); // { item, outcome | null }
  const latest = useRef({}); latest.current = { leads, shell };
  const fresh = (item) => (latest.current.leads || []).find(l => String(l._id) === String(item.lead._id)) || item.lead;
  const log = async (item, outcome, extra) => {
    const lead = fresh(item);
    const { set, prev } = callOutcomeSet(lead, outcome, extra);
    const listId = lead.listId ? String(lead.listId) : '';
    const list = listId ? (shell.lists || []).find(l => String(l._id) === listId) : null;
    const prevIndex = list ? (list.leadIds || []).map(String).indexOf(String(lead._id)) : -1;
    onStart?.(item);
    setLogging(null);
    const ok = await onPatchLead(lead._id, set);
    if (!ok) { onBack?.(item); toast.error(COPY.error.save); return false; }
    if (list && shell.listOps) { const next = applyOutcome(list.leadIds, lead._id, outcome); if (next) shell.listOps.applyOutcome(listId, lead._id, next, outcomeRemoves(outcome)); }
    onSaved?.(item);
    const label = OUTCOMES.find(o => o.id === outcome)?.label || outcome;
    toast.undo(`${label}: ${lead.business}`, async () => {
      onBack?.(item);
      const back = await onPatchLead(lead._id, outcomeUndoSet(prev));
      if (!back) { toast.error('Undo failed. Fix it on the lead.'); return; }
      const sh = latest.current.shell;
      if (list && prevIndex >= 0 && sh.listOps) { const cur = (sh.lists || []).find(l => String(l._id) === listId) || list; await sh.listOps.patchList(list._id, { leadIds: restoreLead(cur.leadIds, lead._id, prevIndex) }); }
      toast.success(`Undid ${label.toLowerCase()} for ${lead.business}.`);
    }, { seconds: 6 });
    return true;
  };
  const sheets = (
    <>
      {logging && !logging.outcome && (
        <Sheet open onClose={() => setLogging(null)} title="Log the outcome" description={logging.item.lead.business} label="Log the outcome" className="nh-pick">
          <Stack gap={2}>
            {OUTCOMES.map(o => <Button key={o.id} variant="secondary" full icon={o.icon} onClick={() => setLogging({ item: logging.item, outcome: o.id })}>{o.label}</Button>)}
          </Stack>
        </Sheet>
      )}
      {logging?.outcome && <OutcomeSheet key={`${logging.item.id}-${logging.outcome}`} outcome={logging.outcome} lead={fresh(logging.item)} onLog={(o, extra) => log(logging.item, o, extra)} onClose={() => setLogging(null)} />}
    </>
  );
  return { ask: (item) => setLogging({ item, outcome: null }), sheets };
}
