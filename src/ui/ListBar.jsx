import SegmentedControl from './SegmentedControl';
import Button from './Button';
import IconButton from './IconButton';
import useMediaQuery from './useMediaQuery';
/**
 * ListBar: the one row of controls above a list (Less Clutter). A segment of at most three views of the list, each with its
 * count, and, when the list has more to narrow by, one Filter button that names how many filters are on and opens the list's
 * FilterSheet. It replaces a chip wall: nothing else sits between the page's count line and its rows but a search.
 * States: a segment chosen; no Filter button (the list has no more filters); filters on (the button reads "Filter, 2").
 * @param {object} props
 * @param {Array<{id: string, label: string, count?: number}>} props.segments  two or three
 * @param {string} props.value
 * @param {Function} props.onChange (id) => void
 * @param {string} [props.label='Show']  the radiogroup's name
 * @param {{count?: number, onOpen: Function}|null} [props.filter]
 */
export default function ListBar({ segments = [], value, onChange, label = 'Show', filter = null, className = '' }) {
  const n = filter?.count || 0;
  const phone = useMediaQuery('(max-width: 767px)');
  return (
    <div className={`v-lbar ${className}`.trim()}>
      <SegmentedControl full label={label} options={segments} value={value} onChange={onChange} className="v-lbar-seg" />
      {/* On a phone the button is the icon with a count badge, so a three part segment keeps its room; a computer shows the word. */}
      {filter && (phone
        ? <IconButton icon="FilterLines" label={n ? `Filter, ${n} on` : 'Filter'} variant="secondary" onClick={filter.onOpen} badge={n || undefined} tooltip={false} className="v-lbar-filter" data-filters={n} />
        : <Button variant="secondary" icon="FilterLines" onClick={filter.onOpen} className="v-lbar-filter" aria-label={n ? `Filter, ${n} on` : 'Filter'} data-filters={n}>{n ? `Filter, ${n}` : 'Filter'}</Button>)}
    </div>
  );
}
/** The skeleton of a ListBar: the segment, and the Filter button when the list has one. */
/** `width`: the segment's width on a computer (it is as wide as its own labels there), so the skeleton lines up with the loaded bar. */
ListBar.Skeleton = function ListBarSkeleton({ filter = false, width }) {
  return <div className="v-lbar" aria-hidden="true"><span className="v-skel v-lbar-seg v-lbar-skel" style={width ? { '--v-lbar-skel-w': `${width}px` } : undefined} />{filter && <span className="v-skel v-lbar-skel v-lbar-skel--btn" />}</div>;
};

export const listBarStyles = `
  .v-lbar { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .v-lbar-seg { flex: 1 1 auto; min-width: 0; }
  .v-lbar-filter { flex: 0 0 auto; }
  .v-lbar-skel { display: block; height: calc(var(--v-tap) + 6px); border-radius: var(--v-radius-md); }
  .v-lbar-skel--btn { flex: 0 0 var(--v-tap); height: var(--v-control-h); }
  @media (min-width: 768px) { .v-lbar-skel--btn { flex-basis: 94px; } }
  @media (min-width: 768px) { .v-lbar-seg { flex: 0 1 auto; width: auto; max-width: 480px; } .v-lbar .v-seg--full { display: inline-flex; width: auto; } .v-lbar .v-seg--full .v-seg-opt { flex: 0 1 auto; } .v-lbar-skel.v-lbar-seg { width: var(--v-lbar-skel-w, 320px); flex: 0 0 auto; } }
`;
