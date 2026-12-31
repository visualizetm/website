import { useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { talkedPatch, monthlyPatch, monthlyOffPatch, socialPatch, undoOf, hasStripe } from '../../lib/clientMoves';

const C = COPY.clients;

/* What Rob does to a client from the Clients page, the quick look and the record (desktop job, Part 4). Each move is one write through the
 * shared lead patch helper (`onPatch`) and says what happened with an Undo that puts the same fields back as they were. Nothing here sends. */
export default function useClientMoves(onPatch) {
  const toast = useToast();
  const move = async (lead, patch, title, more) => {
    const undo = undoOf(lead, patch);
    if (!(await onPatch(lead._id, patch))) { toast.error(C.notSaved); return false; }
    toast.undo(title, async () => { if (!(await onPatch(lead._id, undo))) toast.error(C.notSaved); }, { label: C.undo, seconds: 6, ...more });
    return true;
  };
  return {
    talked: (lead) => move(lead, talkedPatch(lead), C.talkedDone(lead.business)),
    /** On, or its plan ({ planId }), amount ({ planId: 'other', amount }) or bill day ({ billDay }) changed. */
    monthly: (lead, choice = {}) => move(lead, monthlyPatch(lead, choice), C.monthlyOn(lead.business)),
    monthlyOff: (lead) => move(lead, monthlyOffPatch(lead), C.monthlyOff(lead.business), hasStripe(lead) ? { description: C.stripeToo } : {}),
    social: (lead, on) => move(lead, socialPatch(on), on ? C.socialOn(lead.business) : C.socialOff(lead.business)),
  };
}
