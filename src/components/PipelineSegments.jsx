import { SegmentedControl } from '../ui';
import { usePushRel } from '../shell/nav-history';

/* The Pipeline tab's one control (Less Clutter): Triage (with its count), Leads, Lists and Deals. The first three are sections of the
 * Calls hub (/calls?section=); Deals keeps its own route (/deals), so choosing it navigates and choosing one of the others from Deals
 * navigates back. The Pipeline tab stays lit on all four (tabOf in src/shell/nav.js). */
export const PIPELINE_SEGS = ['triage', 'leads', 'lists', 'deals'];
const LABEL = { triage: 'Triage', leads: 'Leads', lists: 'Lists', deals: 'Deals' };

export default function PipelineSegments({ value, counts = {}, onChoose }) {
  const go = usePushRel();
  const pick = (id) => {
    if (id === value) return;
    if (onChoose && id !== 'deals') { onChoose(id); return; }
    go(id === 'deals' ? '/deals' : `/calls?section=${id}`, { replace: true });
  };
  return (
    <SegmentedControl full label="Pipeline section" value={value} onChange={pick} className="ps-seg"
      options={PIPELINE_SEGS.map(id => ({ id, label: LABEL[id], count: id === 'triage' && counts.triage ? counts.triage : undefined }))} />
  );
}
