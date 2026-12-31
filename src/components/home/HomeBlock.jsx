import { useEffect, useRef, useState } from 'react';
import { Card, Button, ErrorState, SkeletonBlock, StageBar } from '../../ui';
import { readJSON, writeJSON } from '../../shell/storage';

/* One block of Home on a computer (desktop job, Part 5): a title with one short fact on its right, then flat rows with a hairline
 * between them. The first `cap` rows show and Show N more opens the rest in place. `right` is what a row ends in: 'text' (a number),
 * 'button' or 'bar' (where a job stands); a narrow block puts a button or a bar under the name, so a name is never cut for it.
 * States: loading (as many rows as it drew last time, so nothing under it moves), failed with Try again, empty (one line), loaded. */
const ROWS_KEY = 'vz_home_rows'; // how many rows each block drew last and how tall they came out (a long name takes two lines), by id
const lastRows = (id, cap) => { const [n, height] = [].concat(readJSON(ROWS_KEY, {})?.[id]).map(Number); return Number.isFinite(n) ? { n: Math.max(0, Math.min(cap, n)), height: height || undefined } : { n: Math.min(3, cap) }; };

export default function HomeBlock({ id, title, note, items, row, cap = 5, loading = false, empty = '', error = null, right = 'text', children }) {
  const [all, setAll] = useState(false);
  const shown = items ? (all ? items : items.slice(0, cap)) : null;
  const n = items && !loading && !error ? Math.min(cap, items.length) : null;
  const list = useRef(null);
  useEffect(() => { if (n !== null) writeJSON(ROWS_KEY, { ...readJSON(ROWS_KEY, {}), [id]: [n, list.current?.offsetHeight || 0] }); }, [id, n]);
  return (
    <Card as="section" className={`hb hb--${right}`} data-card={id} aria-label={title} aria-busy={loading || undefined}>
      <div className="hb-head"><h2 className="hb-h">{title}</h2>{!loading && note ? <span className="hb-note">{note}</span> : null}</div>
      {error ? <ErrorState title={error.title} onRetry={error.onRetry} /> : loading ? <SkelRows {...(items ? lastRows(id, cap) : { n: 1 })} right={right} /> : shown ? (
        shown.length ? <ul ref={list} className="hb-rows hb-in">{shown.map(row)}</ul> : <p className="hb-empty hb-in">{empty}</p>
      ) : children}
      {!loading && !error && items && items.length > cap && (
        <Button variant="ghost" size="md" icon={all ? 'ChevronUp' : 'ChevronDown'} aria-expanded={all} onClick={() => setAll(a => !a)} className="hb-more">{all ? 'Show fewer' : `Show ${items.length - cap} more`}</Button>
      )}
    </Card>
  );
}

/* The rows' own shape while they load: the tile, two lines and what sits on the right. None last time draws the one line. */
function SkelRows({ n, height, right }) {
  if (!n) return <p className="hb-empty" aria-hidden="true"><SkeletonBlock width={180} height={16} /></p>;
  return (
    <ul className="hb-rows" aria-hidden="true" style={{ minHeight: height }}>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="hb-row"><SkeletonBlock width={40} height={40} radius="var(--v-radius-md)" /><span className="hb-text"><SkeletonBlock width="60%" height={18} /><SkeletonBlock width="40%" height={14} /></span><span className="hb-right">{right === 'bar' ? <StageBar.Skeleton /> : right === 'button' ? <SkeletonBlock width={116} height={44} radius="var(--v-radius-md)" /> : <SkeletonBlock width={56} height={18} />}</span></li>
      ))}
    </ul>
  );
}

export const homeBlockStyles = `
  .v-card.hb { gap: var(--v-space-1); min-width: 0; border-radius: var(--v-radius-xl); container-type: inline-size; }
  .hb-head { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); min-height: var(--v-tap); min-width: 0; }
  .hb-h { margin: 0; min-width: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .hb-note { flex: 0 0 auto; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .hb-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; min-width: 0; }
  .hb-row { position: relative; display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; column-gap: var(--v-space-3); min-height: 64px; padding: var(--v-space-2) 0; box-sizing: border-box; border-top: 1px solid var(--v-border); }
  .hb-row > .v-stretch { border-radius: var(--v-radius-md); }
  .hb-row:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-md); }
  .hb-row > .v-stretch:focus-visible { outline: 0; }
  @media (hover: hover) { .hb-row:has(> .v-stretch:hover) .hb-name { color: var(--v-red-highlight); } }
  .hb-text { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
  .hb-name { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .hb-sub { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .hb-sub.is-red { color: var(--v-status-danger-text); }
  .hb-sub.is-yellow { color: var(--v-status-new-text); }
  .hb-right { display: flex; align-items: center; justify-content: flex-end; min-width: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); font-variant-numeric: tabular-nums; }
  .hb-right > .v-btn { position: relative; z-index: 1; }
  .hb--bar .hb-row { grid-template-columns: 40px minmax(0, 1fr) minmax(168px, 30%); }
  @container (max-width: 459px) {
    .hb--bar .hb-row { grid-template-columns: 40px minmax(0, 1fr); row-gap: var(--v-space-2); padding: var(--v-space-3) 0; }
    .hb--bar .hb-right { grid-column: 2; justify-content: stretch; }
  }
  @container (max-width: 319px) {
    .hb--button .hb-row { grid-template-columns: 40px minmax(0, 1fr); row-gap: var(--v-space-2); padding: var(--v-space-3) 0; }
    .hb--button .hb-right { grid-column: 2; justify-content: flex-start; }
  }
  .hb-empty { margin: 0; display: flex; align-items: center; min-height: var(--v-tap); border-top: 1px solid var(--v-border); font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); }
  .hb-failed { justify-content: space-between; gap: var(--v-space-3); }
  .hb-more { align-self: flex-start; margin-left: calc(-1 * var(--v-space-3)); }
  /* A line of the Money block: the words on the left, the number on the right, the whole line opens the invoices behind it. */
  .hb-line { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: 0; border: 0; border-top: 1px solid var(--v-border); background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-align: left; cursor: pointer; }
  .hb-line:hover { color: var(--v-text); }
  .hb-line:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .hb-line b { font-weight: var(--v-weight-bold); color: var(--v-text); font-variant-numeric: tabular-nums; }
  .hb-line.is-late, .hb-line.is-late b { color: var(--v-status-danger-text); }
  .hb-in { animation: lay-view-in var(--v-dur-base) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .hb-in { animation: none; } }
  [data-v-motion='reduce'] .hb-in { animation: none; }
`;
