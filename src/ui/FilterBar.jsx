/**
 * FilterBar: the bar of totals above a list, where every total is also a filter (the desktop job). Two to five boxes, each a button
 * with a thin colour along its top, its name, its number and one short line under it. A tap keeps only the rows that box counts; a tap
 * on the one that is on clears it. It takes the place of a page's ListBar segment, never sits beside one.
 * The colour is never the only sign: the box that is on is outlined, says aria-pressed and shows a check.
 * States: none on; one on; a note missing (its line still holds its place, so the boxes keep one height); loading (FilterBar.Skeleton).
 * On a computer the boxes share one row; on a phone they sit two across, and an odd last one takes the whole row.
 * @param {object} props
 * @param {Array<{id: string, label: string, value: string|number, note?: string, tone?: string}>} props.items two to five; tone is a status tone (won, new, progress, booked, callback, danger, neutral)
 * @param {string|null} props.value the box that is on
 * @param {Function} props.onChange (id | null) => void
 * @param {string} props.label the group's name
 */
import { Icon } from './Icon';
export default function FilterBar({ items = [], value = null, onChange, label = 'Totals', className = '' }) {
  return (
    <div className={`v-fbar ${className}`.trim()} role="group" aria-label={label} style={{ '--v-fbar-n': items.length }}>
      {items.map(it => {
        const on = value === it.id;
        return (
          <button key={it.id} type="button" className={`v-fbar-box${on ? ' is-on' : ''}`} aria-pressed={on} data-box={it.id}
            style={{ '--v-fbar-c': `var(--v-status-${it.tone || 'neutral'}-solid)` }} onClick={() => onChange?.(on ? null : it.id)}>
            <span className="v-fbar-label">{it.label}{on && <Icon icon="Check" size="var(--v-icon-sm)" className="v-fbar-check" />}</span>
            <span className="v-fbar-value">{it.value}</span>
            <span className="v-fbar-note">{it.note || ' '}</span>
          </button>
        );
      })}
    </div>
  );
}
/** The bar while the list loads: the same boxes, the same height. */
FilterBar.Skeleton = function FilterBarSkeleton({ count = 5 }) {
  return (
    <div className="v-fbar" aria-hidden="true" style={{ '--v-fbar-n': count }}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="v-fbar-box is-skel">
          <span className="v-fbar-label"><span className="v-skel v-fbar-sk" style={{ width: '70%' }} /></span>
          <span className="v-fbar-value"><span className="v-skel v-fbar-sk" style={{ width: '40%' }} /></span>
          <span className="v-fbar-note"><span className="v-skel v-fbar-sk" style={{ width: '85%' }} /></span>
        </span>
      ))}
    </div>
  );
};

export const filterBarStyles = `
  .v-fbar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-2); min-width: 0; }
  .v-fbar > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .v-fbar-box { position: relative; display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; min-height: var(--v-tap-lg); margin: 0; padding: var(--v-space-3); padding-top: calc(var(--v-space-3) + 2px); text-align: left; font: inherit; color: var(--v-text); background: var(--v-surface-1); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); overflow: hidden; cursor: pointer; transition: background var(--v-dur-fast) var(--v-ease-out), border-color var(--v-dur-fast) var(--v-ease-out); }
  .v-fbar-box::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--v-fbar-c, var(--v-border-strong)); }
  .v-fbar-box.is-skel { cursor: default; }
  .v-fbar-box.is-skel .v-fbar-label { min-height: var(--v-lh-sm); }
  @media (hover: hover) { button.v-fbar-box:hover { background: var(--v-surface-2); } }
  .v-fbar-box:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .v-fbar-box.is-on { background: var(--v-surface-3); border-color: var(--v-text-2); }
  .v-fbar-label { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-1); min-width: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .v-fbar-box.is-on .v-fbar-label { color: var(--v-text); }
  .v-fbar-check { flex-shrink: 0; }
  .v-fbar-value { font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .v-fbar-note { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .v-fbar-sk { display: inline-block; height: 0.8em; border-radius: var(--v-radius-sm); vertical-align: middle; }
  @media (min-width: 768px) { .v-fbar { grid-template-columns: repeat(var(--v-fbar-n, 5), minmax(0, 1fr)); } .v-fbar > :last-child:nth-child(odd) { grid-column: auto; } .v-fbar-box { padding: var(--v-space-4); padding-top: calc(var(--v-space-4) + 2px); } }
`;
