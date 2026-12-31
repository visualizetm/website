/**
 * StageBar: where a job stands, as one bar cut into its steps with the words under it: "Build, step 4 of 5" (the desktop job). The
 * steps done are filled, the one it is on is brighter, the rest are the track. The words are always there, so the colour is never the
 * only sign. `jobOf(lead, projects)` in src/lib/clientStanding.js gives n, of and text.
 * States: a step; done (every step filled); loading (StageBar.Skeleton).
 * @param {object} props
 * @param {number} props.n the step it is on, 1 to `of`
 * @param {number} props.of how many steps
 * @param {string} props.text what it says
 * @param {string} [props.tone='progress'] a status tone
 * @param {boolean} [props.quiet] the bar alone, when the row already says the words beside it
 */
export default function StageBar({ n = 1, of = 5, text, tone = 'progress', quiet = false, className = '' }) {
  const total = Math.max(1, Math.min(12, Math.round(of) || 1)); const at = Math.max(0, Math.min(total, Math.round(n) || 0));
  return (
    <span className={`v-stage ${className}`.trim()} style={{ '--v-stage-c': `var(--v-status-${tone}-solid)` }} role={quiet ? 'img' : undefined} aria-label={quiet ? text : undefined}>
      <span className="v-stage-bar" aria-hidden="true">{Array.from({ length: total }, (_, i) => <span key={i} className={`v-stage-step${i + 1 < at ? ' is-done' : i + 1 === at ? ' is-now' : ''}`} />)}</span>
      {!quiet && <span className="v-stage-text">{text}</span>}
    </span>
  );
}
StageBar.Skeleton = function StageBarSkeleton() {
  return <span className="v-stage" aria-hidden="true"><span className="v-skel" style={{ height: 6, borderRadius: 'var(--v-radius-pill)' }} /><span className="v-stage-text"><span className="v-skel v-fbar-sk" style={{ width: '60%' }} /></span></span>;
};

export const stageBarStyles = `
  .v-stage { display: flex; flex-direction: column; gap: var(--v-space-2); width: 100%; min-width: 0; }
  .v-stage-bar { display: flex; gap: 3px; min-width: 0; }
  .v-stage-step { flex: 1 1 0; height: 6px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .v-stage-step.is-done { background: color-mix(in srgb, var(--v-stage-c) 55%, var(--v-surface-3)); }
  .v-stage-step.is-now { background: var(--v-stage-c); }
  .v-stage-text { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
`;
