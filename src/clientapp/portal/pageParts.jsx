import { useId, useState } from 'react';
import { Card, Icon } from '../../ui';
import { newYorkDay } from '../../shared/portalNeeds';
import { dayWords } from '../../lib/portalApp';

/* The pieces Project, Money, Files and You share (portal next, SPEC 6): a day in few words, a row that opens in place, the closed
 * card that holds such rows, and the small underlined button. Nothing here reads the door or writes. */

/** A day key from a day or a stamp, New York's day, else ''. A plain "2026-12-15" is already a day and never shifts. */
export function dayKeyOf(v) {
  const s = String(v || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const t = Date.parse(s);
  return Number.isNaN(t) ? '' : newYorkDay(t);
}
/** "Dec 15", or '' without a real day. */
export const shortDay = (v) => dayWords(dayKeyOf(v)).replace(/^\w+, /, '');

/** One row that opens what it holds, in place: the tile when it has one, its name, its count, and the chevron that says which way. */
export function FoldRow({ icon = '', title, count = 0, unit = '', children, as: As = 'div', ...rest }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <As className="pa-fold" data-open={open} {...rest}>
      <h2 className="pa-fold-h">
        <button type="button" className="pa-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
          {icon && <span className="pa-ftile" aria-hidden="true"><Icon icon={icon} size={18} /></span>}
          <span className="pa-row-text"><span className="pa-row-title">{title}</span></span>
          {count > 0 && <span className="pa-row-line pa-num">{count}{unit && <span className="v-sr-only"> {unit}</span>}</span>}
          <Icon icon={open ? 'ChevronUp' : 'ChevronDown'} size={18} className="pa-chev" aria-hidden="true" />
        </button>
      </h2>
      <div id={id} hidden={!open}>{open && children}</div>
    </As>
  );
}

/** The card around rows like these: tighter, so a closed one is one line tall. */
export function FoldCard({ label, children, className = '', ...rest }) {
  return <Card as="section" className={`pa-sec pa-foldcard ${className}`.trim()} style={{ padding: 'var(--v-space-1) var(--v-space-4)' }} aria-label={label} {...rest}>{children}</Card>;
}

/** The small underlined button under a list (Show all 7). */
export const QuietLink = ({ children, className = '', ...rest }) => <button type="button" className={`pa-qlink ${className}`.trim()} {...rest}>{children}</button>;

/** Whether the page I built (or the Main portal) has its own block for this card, so no other block has to draw it. */
export const hasBlock = (data, ref) => ((data?.account ? data.main?.layout : data?.layout)?.tabs || []).some(t => (t.blocks || []).some(b => b?.type === 'card' && b.ref === ref));
