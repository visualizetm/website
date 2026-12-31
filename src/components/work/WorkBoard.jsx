import { Icon, SkeletonBlock, Stagger } from '../../ui';

/* The board of the work pages (desktop job, Part 5), one component for Deals and Projects. A column with cards shares the room with the
 * other full ones; a column with none is a slim strip with its 0 and its name down the side, so the room goes to the cards. In a wide
 * column the cards sit side by side. When every column is full and the screen is narrow the board scrolls sideways.
 *   columns      [{ id, label, items: [card] }], in the order they are drawn
 *   emptyLabel   (name) => what a screen reader hears for a strip
 * A card (WorkCard) is one button over its surface, with at most one control of its own above it. The name is never cut. */
export default function WorkBoard({ columns, emptyLabel, className = '' }) {
  return (
    <div className={`dl-board ${className}`.trim()}>
      {columns.map(c => (c.items.length ? (
        <section key={c.id} className="dl-col" data-col={c.id} aria-label={`${c.label}, ${c.items.length}`}>
          <div className="dl-col-head"><span className="dl-col-label">{c.label}</span><span className="dl-col-count">{c.items.length}</span></div>
          <Stagger className="dl-col-stack" cap={4}>{c.items}</Stagger>
        </section>
      ) : (
        <section key={c.id} className="dl-col is-empty" data-col={c.id} aria-label={emptyLabel(c.label)}><span className="dl-col-count">0</span><span className="dl-col-label">{c.label}</span></section>
      )))}
    </div>
  );
}

/**
 * @param {object} props
 * @param {string} props.name
 * @param {string} props.id the row Back lands on (data-row-id)
 * @param {Function} [props.onOpen]
 * @param {import('react').ReactNode} [props.logo] a LogoTile
 * @param {string} [props.sub] where they are, or the job
 * @param {string} [props.line] the package, or the kind of job
 * @param {{ text: string, late?: boolean, none?: boolean }} props.next the next step
 * @param {{ text: string, tone?: 'danger' }} [props.foot] how long it has sat, or what is owed
 * @param {import('react').ReactNode} [props.action] its one control
 */
export function WorkCard({ name, id, onOpen, logo, sub, line, next, foot, action, className = '' }) {
  return (
    <article className={`wb-card ${className}`.trim()} data-row-id={id}>
      {onOpen && <button type="button" className="v-stretch" onClick={onOpen} aria-label={`Open ${name}`}>{`Open ${name}`}</button>}
      <div className="wb-top">{logo}<div className="wb-names"><span className="wb-name">{name}</span>{sub && <span className="wb-sub">{sub}</span>}</div></div>
      {line && <p className="wb-line">{line}</p>}
      <p className={`wb-next${next.late ? ' is-late' : ''}${next.none ? ' is-none' : ''}`}>{!next.none && <Icon icon={next.late ? 'AlertTriangle' : 'ArrowRight'} size="var(--v-icon-sm)" />}<span>{next.text}</span></p>
      {(foot || action) && (
        <div className="wb-foot">
          <span className={`wb-sat${foot?.tone === 'danger' ? ' is-late' : ''}`}>{foot?.tone === 'danger' && <Icon icon="AlertTriangle" size="var(--v-icon-sm)" />}<span>{foot?.text}</span></span>
          {action && <span className="v-above wb-act">{action}</span>}
        </div>
      )}
    </article>
  );
}

/* The board remembers how many cards each column had, for this visit, so the skeleton draws the same strips and columns. */
export const rememberBoard = (key, columns) => { try { sessionStorage.setItem(key, JSON.stringify(columns.map(c => c.items.length))); } catch { /* the skeleton falls back to its own guess */ } };
const lastBoard = (key, fallback) => { try { const v = JSON.parse(sessionStorage.getItem(key)); return Array.isArray(v) && v.length === fallback.length && v.some(Boolean) ? v : fallback; } catch { return fallback; } };
WorkBoard.Skeleton = function WorkBoardSkeleton({ storageKey, fallback, logo = false }) {
  return (
    <div className="dl-board" aria-busy="true" aria-hidden="true">
      {lastBoard(storageKey, fallback).map((n, i) => (n ? (
        <div key={i} className="dl-col">
          <div className="dl-col-head"><SkeletonBlock width={90} height={14} /></div>
          <div className="dl-col-stack">{Array.from({ length: Math.min(n, 4) }, (_, j) => (
            <div key={j} className="wb-card">
              <div className="wb-top">{logo && <SkeletonBlock width={40} height={40} radius="var(--v-radius-md)" />}<div className="wb-names"><SkeletonBlock width="80%" height={20} /><SkeletonBlock width="50%" height={16} /></div></div>
              <SkeletonBlock width="60%" height={18} /><SkeletonBlock width="70%" height={18} />
              <div className="wb-foot"><SkeletonBlock width={90} height={18} /></div>
            </div>
          ))}</div>
        </div>
      ) : <div key={i} className="dl-col is-empty"><SkeletonBlock width={10} height={14} /><SkeletonBlock width={14} height={90} /></div>))}
    </div>
  );
};

export const workBoardStyles = `
  .dl-board { display: flex; gap: var(--v-space-2); align-items: stretch; overflow-x: auto; padding: 2px; margin: -2px; scrollbar-width: thin; }
  .dl-col { flex: 1 1 0; min-width: 160px; container-type: inline-size; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .dl-col-head { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-height: 28px; padding: 0 var(--v-space-1); }
  .dl-col-label { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .dl-col-count { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-3); font-variant-numeric: tabular-nums; }
  .dl-col-stack { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: var(--v-space-2); align-items: start; min-width: 0; }
  .dl-col.is-empty { flex: 0 0 var(--v-tap); min-width: 0; container-type: normal; min-height: 220px; align-items: center; padding: var(--v-space-3) 0; border: 1px solid var(--v-border); border-radius: var(--v-radius-md); }
  .dl-col.is-empty .dl-col-label { writing-mode: vertical-rl; color: var(--v-text-3); white-space: nowrap; }
  .wb-card { position: relative; display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; padding: var(--v-space-3); background: var(--v-surface-1); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); transition: border-color var(--v-dur-fast) var(--v-ease-out); }
  @media (hover: hover) { .wb-card:hover { border-color: var(--v-border-strong); } }
  .wb-card:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .wb-top { display: flex; align-items: flex-start; gap: var(--v-space-3); min-width: 0; }
  .wb-names { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .wb-name { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: break-word; text-wrap: pretty; }
  @container (max-width: 240px) { .wb-top { flex-direction: column; gap: var(--v-space-2); } .wb-top > .wb-names { width: 100%; } } /* a narrow column: the logo over the name, so no word is cut in two */
  .wb-sub, .wb-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .wb-next, .wb-sat { margin: 0; display: flex; align-items: flex-start; gap: var(--v-space-1); min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); overflow-wrap: anywhere; }
  .wb-next > svg, .wb-sat > svg, .wb-next > .v-icon, .wb-sat > .v-icon { flex-shrink: 0; margin-top: 3px; }
  .wb-next.is-none, .wb-sat { color: var(--v-text-3); }
  .wb-next.is-late, .wb-sat.is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .wb-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-height: var(--v-tap); margin-top: auto; }
  .wb-act { flex-shrink: 0; display: inline-flex; }
`;
