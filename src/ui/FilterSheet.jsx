import Check from '@untitled-ui/icons-react/build/esm/Check';
import Sheet from './Sheet';
import Button from './Button';
import { filterCount } from './filterCount';
export { filterCount };
/**
 * FilterSheet: the one place a list's filters live (Less Clutter, rule 1: nothing above the list that is not about the list). It
 * replaces every chip wall: the list keeps a Filter button with the number of active filters, and the choices are here.
 * Built on Sheet: X, the title, a check. Then groups; each option is a 52px row with its count on the right and a check when it is
 * chosen. A group is multi choice unless `single` (Sort is a single choice group). The footer is Clear and "Show N <noun>".
 * The sheet edits the list's own state as rows are tapped (the count in the footer follows), so the check and the footer button
 * both just close it; Clear resets every group.
 * States: closed, open, an option chosen, nothing chosen (Clear disabled), a result count of 0 ("No <noun> match").
 * @param {object} props
 * @param {boolean} props.open
 * @param {Function} props.onClose
 * @param {string} [props.title='Filter']
 * @param {Array<{id: string, label: string, single?: boolean, options: Array<{id: string, label: string, count?: number}>}>} props.groups
 * @param {Object<string, string[]|string>} props.value  the chosen ids per group (an array, or one id for a single group)
 * @param {(groupId: string, next: string[]|string) => void} props.onChange
 * @param {Function} props.onClear
 * @param {number} [props.resultCount] how many rows the list shows with these filters
 * @param {string} [props.noun='results'] "Show 12 leads"
 */
export default function FilterSheet({ open, onClose, title = 'Filter', groups = [], value = {}, onChange, onClear, resultCount, noun = 'results', className = '' }) {
  const chosen = (g, id) => (g.single ? value?.[g.id] === id : (value?.[g.id] || []).includes(id));
  const toggle = (g, id) => {
    if (g.single) { onChange(g.id, id); return; }
    const cur = value?.[g.id] || [];
    onChange(g.id, cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  };
  const active = filterCount(groups, value);
  const show = typeof resultCount === 'number' ? (resultCount === 0 ? `No ${noun} match` : `Show ${resultCount} ${noun}`) : 'Done';
  return (
    <Sheet open={open} onClose={onClose} title={title} confirm={{ label: 'Done', onClick: onClose }} className={`v-fsheet ${className}`.trim()}
      footer={<><Button variant="ghost" onClick={onClear} disabled={!active} className="v-fsheet-clear">Clear</Button><Button onClick={onClose} className="v-fsheet-show">{show}</Button></>}>
      {groups.map(g => (
        <section key={g.id} className="v-fsheet-group" aria-label={g.label}>
          <h3 className="v-fsheet-h">{g.label}</h3>
          <ul className="v-fsheet-list" role={g.single ? 'radiogroup' : 'group'} aria-label={g.label}>
            {g.options.map(o => {
              const on = chosen(g, o.id);
              return (
                <li key={o.id} role="none">
                  <button type="button" className={`v-fsheet-opt${on ? ' is-on' : ''}`} role={g.single ? 'radio' : 'checkbox'} aria-checked={on} onClick={() => toggle(g, o.id)} data-opt={`${g.id}:${o.id}`}>
                    <span className="v-fsheet-label">{o.label}</span>
                    {typeof o.count === 'number' && <span className="v-fsheet-n">{o.count}</span>}
                    <span className="v-fsheet-check" aria-hidden="true">{on && <Check width={18} height={18} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}

export const filterSheetStyles = `
  .v-fsheet-group { display: flex; flex-direction: column; }
  .v-fsheet-group + .v-fsheet-group { margin-top: var(--v-space-4); }
  .v-fsheet-h { margin: 0 0 var(--v-space-1); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .v-fsheet-list { list-style: none; margin: 0; padding: 0; }
  .v-fsheet-opt { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-row, 52px); padding: var(--v-space-2) 0; border: 0; border-bottom: 1px solid var(--v-border); background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-align: left; cursor: pointer; }
  .v-fsheet-list > li:last-child .v-fsheet-opt { border-bottom-color: transparent; }
  .v-fsheet-opt:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .v-fsheet-label { flex: 1; min-width: 0; }
  .v-fsheet-opt.is-on .v-fsheet-label { font-weight: var(--v-weight-semibold); }
  .v-fsheet-n { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); font-variant-numeric: tabular-nums; }
  .v-fsheet-check { flex: 0 0 18px; display: inline-flex; color: var(--v-red-highlight); }
`;
