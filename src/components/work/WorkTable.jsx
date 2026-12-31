import { useMemo, useState } from 'react';
import { LogoTile } from '../../ui';
import { logoOf } from '../../lib/clientLogo';

/* What the money tables share (Invoices, Quotes; desktop job): the client's cell with the logo, a cell of two lines, one action and the row's
 * menu, and a sort. Every cell wraps, so a name is whole; an amount sits on the right edge of its column in figures of one width. */
export function WhoCell({ lead, name, sub }) {
  return (
    <span className="wt-who">
      <LogoTile size="sm" src={logoOf(lead)} name={name} />
      <Lines top={name} sub={sub} strong />
    </span>
  );
}
export const Lines = ({ top, sub, strong = false, late = false }) => (
  <span className="wt-lines"><span className={strong ? 'wt-name' : 'wt-top'}>{top}</span>{sub && <span className={`wt-sub${late ? ' is-late' : ''}`}>{sub}</span>}</span>
);
export const Amount = ({ children }) => <span className="wt-amt">{children}</span>;

/** Room for a Sent column of its own; under it the day goes on the line under what it is for, and the names keep their room. */
export const SENT_COLUMN = '(min-width: 1180px)';

/** Rows in the order they came until a heading is pressed: by is { columnId: (row) => a number or a word }. Returns [rows, sort, setSort]. */
export function useSort(rows, by) {
  const [sort, setSort] = useState(null);
  const out = useMemo(() => {
    const key = sort && by[sort.id]; if (!key) return rows;
    const d = sort.dir === 'desc' ? -1 : 1;
    return [...rows].sort((a, b) => { const x = key(a); const y = key(b); return d * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x || '').localeCompare(String(y || ''))); });
  }, [rows, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  return [out, sort, setSort];
}

export const workTableStyles = `
  .wt .v-td { white-space: normal; max-width: 420px; padding-top: var(--v-space-3); padding-bottom: var(--v-space-3); }
  .wt .v-td--actions { overflow: visible; white-space: nowrap; padding: 0 var(--v-space-3) 0 var(--v-space-2); width: auto; }
  .wt .v-td--end .v-th-btn { flex-direction: row-reverse; } /* the arrow on the inside, so the heading ends where the figures end */
  .wt-who { display: flex; align-items: center; gap: var(--v-space-3); min-width: 0; }
  .wt-lines { display: flex; flex-direction: column; min-width: 0; }
  .wt-name, .wt-top { font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); overflow-wrap: break-word; }
  .wt-name { font-weight: var(--v-weight-semibold); }
  .wt-sub { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); overflow-wrap: break-word; }
  .wt-sub.is-late { color: var(--v-status-danger-text); }
  .wt-stand { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-1); }
  .wt-day { white-space: nowrap; color: var(--v-text-2); }
  .wt-amt { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .wt-acts { display: inline-flex; align-items: center; justify-content: flex-end; gap: var(--v-space-1); }
`;
