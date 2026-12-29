import { useEffect, useId, useState } from 'react';
import { Button, Card, Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { newYorkDay } from '../../shared/portalNeeds';
import { dayWords } from '../../lib/portalApp';
import { homeCardSeen, markHomeCardSeen } from '../appApi';
import { signOut } from '../signOut';
import { isIOS, standalone, installPrompt } from '../device';
import { usePortal, RowLink } from './parts';

/* The pieces Project, Money, Files and You share (portal next, SPEC 6): a day in few words, a row that opens in place, the closed
 * card that holds such rows, the small underlined button, the row that opens a screen, the head of a screen that has its own, Add to
 * your Home Screen, and Sign out. Nothing here reads the door or writes to it. */
const P = COPY.clientApp.pages;
const HS = COPY.clientApp.home;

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

/** A row that opens a screen, or their own page elsewhere: the tile, its name, one line when there is one, and where it leads. */
export function GoRow({ id, icon, title, line = '', href = '', onClick, as: As = 'li', ...rest }) {
  return <As data-section={id}><RowLink className="pa-trow" icon={icon} title={title} line={line} href={href} onClick={onClick} trailing={<Icon icon={href ? 'LinkExternal01' : 'ChevronRight'} size={18} className="pa-chev" aria-hidden="true" />} {...rest} /></As>;
}

/** The head of a screen that has its own (Refer someone, Leave a review): what it asks, large, and one line under it. */
export const ScreenHead = ({ title, line, id }) => <div className="pa-shead"><h2 className="pa-shead-t" id={id}>{title}</h2>{line && <p className="pa-lead">{line}</p>}</div>;

/** Add to your Home Screen (decision 46), on Settings and on Alerts on an iPhone. A phone that can add it asks right away; any other
 *  opens the steps in place. Nothing once the app is open from the Home Screen. Rob's preview draws it as for her and never asks his
 *  own browser to install anything. */
export function HomeScreenRow({ as: As = 'li' }) {
  const { inert, toast } = usePortal();
  const [can, setCan] = useState(() => installPrompt.available());
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => installPrompt.subscribe(setCan), []);
  if (!inert && standalone()) return null;
  const tap = async () => {
    if (!can || inert) { setOpen(o => !o); if (!inert && !homeCardSeen()) markHomeCardSeen(); return; }
    markHomeCardSeen();
    if (await installPrompt.show()) toast.success(P.a2hsDone);
  };
  const steps = isIOS() || inert ? HS.ios : HS.other;
  return (
    <As data-section="a2hs">
      <button type="button" className="pa-row pa-trow" onClick={tap} {...(can && !inert ? {} : { 'aria-expanded': open, 'aria-controls': id })}>
        <span className="pa-row-icon" aria-hidden="true"><Icon icon="Download01" size={18} /></span>
        <span className="pa-row-text"><span className="pa-row-title">{P.a2hs}</span><span className="pa-row-line">{P.a2hsLine}</span></span>
        <Icon icon={open ? 'ChevronDown' : 'ChevronRight'} size={18} className="pa-chev" aria-hidden="true" />
      </button>
      <p id={id} className="pa-line pa-a2hs" hidden={!open}>{open && steps}</p>
    </As>
  );
}

/** Sign out, the quiet full width button at the foot of You and of Settings. Rob's preview shows its toast and signs no one out. */
export function SignOut() {
  const { inert, onSignedOut } = usePortal();
  const [busy, setBusy] = useState(false);
  const go = async () => { if (inert) { inert('signOut'); return; } setBusy(true); const out = await signOut(); setBusy(false); if (out) onSignedOut?.(); };
  return <Button variant="ghost" full onClick={go} loading={busy} data-action="sign-out">{busy ? P.signingOut : P.signOut}</Button>;
}
