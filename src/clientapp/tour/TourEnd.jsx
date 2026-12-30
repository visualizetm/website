/*
 * You're all set, /all-set: the walkthrough's last screen (portal next, SPEC section 9; docs/portal-approved/phone/walk-21-all-set.png).
 * It opens once, after Finish, so it is a file of its own. Its styles are the portal's rows, .dn and tourStyles (Tour.jsx).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Button, Card, Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { needsHomeScreenForPush, standalone } from '../device';
import { usePortal } from '../portal/parts';
import { HomeScreenRow } from '../portal/pageParts';
import { usePings } from '../portal/usePings';
import { WORDS as T } from './practice.js';

/* Alerts on this phone: one tap turns them on. An iPhone in Safari cannot until the app is on its Home Screen, so there it says that. */
function AlertsRow({ ios }) {
  const { on, busy, toggle, note } = usePings({ say: 'toast' });
  const [open, setOpen] = useState(false);
  const id = useId();
  const text = <span className="pa-row-text"><span className="pa-row-title">{T.end.alerts}</span><span className="pa-row-line">{on ? T.end.on : T.end.off}</span></span>;
  const tile = <span className="pa-row-icon" aria-hidden="true"><Icon icon="Bell01" size={18} /></span>;
  if (on) return <li data-section="alerts"><div className="pa-row pa-trow" role="group" aria-label={`${T.end.alerts}, ${T.end.on}`}>{tile}{text}<Icon icon="Check" size={18} className="tw-on" aria-hidden="true" /></div></li>;
  return (
    <li data-section="alerts">
      <button type="button" className="pa-row pa-trow" onClick={ios ? () => setOpen(o => !o) : toggle} aria-disabled={busy || undefined} {...(ios ? { 'aria-expanded': open, 'aria-controls': id } : {})} data-action="pings">
        {tile}{text}<Icon icon={open ? 'ChevronDown' : 'ChevronRight'} size={18} className="pa-chev" aria-hidden="true" />
      </button>
      {ios && <p id={id} className="pa-line pa-a2hs" hidden={!open}>{open && COPY.clientApp.pages.pingsIos}</p>}
      <p className={note ? 'pa-line pa-a2hs' : 'v-sr-only'} role="status" aria-live="polite">{note}</p>
    </li>
  );
}

/** The last screen: two things that are worth doing now. A row whose thing cannot be done here, or is done, is not drawn. */
export default function TourEnd() {
  const { goApp, inert, setTitle } = usePortal();
  const { supported } = usePings({ say: 'toast' });
  const head = useRef(null);
  const ios = !inert && needsHomeScreenForPush();
  const [home] = useState(() => !!inert || !standalone());
  const alerts = supported || ios;
  const n = (alerts ? 1 : 0) + (home ? 1 : 0);
  useEffect(() => { setTitle(T.end.bar); head.current?.focus({ preventScroll: true }); return () => setTitle(''); }, [setTitle]);
  return (
    <div className="pa-stack dn" data-page="all-set" data-tour="end">
      <div className="dn-h"><span className="dn-i" aria-hidden="true"><Icon icon="Check" size={30} /></span><h2 className="big-t" ref={head} tabIndex={-1}>{T.end.title}</h2><p className="lead">{n === 2 ? T.end.line : n ? T.end.one : T.end.none}</p></div>
      {n > 0 && <Card as="section" className="pa-sec" aria-label={T.end.now}><ul className="pa-list">{alerts && <AlertsRow ios={ios} />}{home && <HomeScreenRow />}</ul></Card>}
      <div className="stackb"><Button size="lg" full onClick={() => goApp('/', { replace: true })} data-action="tour-done">{T.end.done}</Button></div>
    </div>
  );
}
