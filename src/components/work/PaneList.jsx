import { SkeletonBlock } from '../../ui';

/* The rows of a list and pane page: flat, the whole name (it wraps, it is never cut), one quiet line under it and one thing on the right.
 * One button over the row; the picked one is marked with a red edge, its own ground and aria-current. */
export function PaneRow({ id, name, sub, end, logo, menu, on, onPick, label, className = '', ...rest }) {
  return (
    <li className={`wp-row${on ? ' is-picked' : ''} ${className}`.trim()} data-row-id={id} {...rest}>
      <button type="button" className="v-stretch" aria-current={on || undefined} onClick={() => onPick(id)} aria-label={label || `Open ${name}`}>{label || `Open ${name}`}</button>
      {logo}
      <span className="wp-text"><span className="wp-name">{name}</span>{sub && <span className="wp-sub">{sub}</span>}</span>
      {end && <span className="wp-end">{end}</span>}
      {menu && <span className="v-above wp-menu">{menu}</span>}
    </li>
  );
}
export function PaneRowsSkeleton({ rows = 6, logo = false, end = true }) {
  return (
    <ul className="wp-list" aria-busy="true" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => <li key={i} className="wp-row">{logo && <SkeletonBlock width={40} height={40} radius="var(--v-radius-md)" />}<span className="wp-text"><SkeletonBlock width={i % 2 ? '60%' : '80%'} height={20} style={{ margin: '2px 0' }} /><SkeletonBlock width="50%" height={16} style={{ margin: '2px 0' }} /></span>{end && <SkeletonBlock width={44} height={24} radius="var(--v-radius-pill)" />}</li>)}
    </ul>
  );
}

export const paneListStyles = `
  .wp-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; min-width: 0; }
  .wp-row { position: relative; display: flex; align-items: center; gap: var(--v-space-3); min-width: 0; min-height: var(--v-tap-lg); padding: var(--v-space-3); border-bottom: 1px solid var(--v-border); }
  .wp-row:last-child { border-bottom: 0; }
  @media (hover: hover) { .wp-row:hover { background: var(--v-surface-1); } }
  .wp-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .wp-name { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .wp-sub { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); overflow-wrap: anywhere; }
  .wp-sub > .v-icon, .wp-sub > svg { vertical-align: -2px; margin-right: var(--v-space-1); }
  .wp-end { flex-shrink: 0; display: inline-flex; align-items: center; }
  .wp-menu { flex-shrink: 0; margin-right: calc(-1 * var(--v-space-2)); }
  /* The picked row, on any of the pages' own rows too: its own ground and a red edge. */
  .v-split .is-picked { background: var(--v-surface-2); border-radius: var(--v-radius-md); box-shadow: inset 3px 0 0 var(--v-red); }
  .wp-row:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-md); }
  .wp-row > .v-stretch:focus-visible { outline: 0; }
  /* The pane's own type: a title, a quiet line under it, facts and sections. */
  .wp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--v-space-3); min-width: 0; }
  .wp-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  .wp-under { margin: var(--v-space-1) 0 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); overflow-wrap: anywhere; }
  .wp-body { display: flex; flex-direction: column; gap: var(--v-space-5); min-width: 0; max-width: var(--v-content-w); }
  .wp-sec { min-width: 0; }
  .wp-sec-h { margin: 0 0 var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .wp-text-p { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); white-space: pre-wrap; overflow-wrap: anywhere; }
  .wp-acts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); }
  .wp-pick { margin: 0; font-size: var(--v-text-md); color: var(--v-text-3); }
  .wp-keys { margin: var(--v-space-2) 0 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
`;
