import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, Card, Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { needWords, newYorkDay } from '../../shared/portalNeeds';
import { needPath, nextVerb } from '../../lib/portalApp';
import { needsHomeScreenForPush } from '../device';
import { usePortal } from './parts';
import { usePings } from './usePings';
import { isPaying } from './paying';
import { useGoHome, useOpenNeed } from './NextThing';

/* Done (portal next, SPEC section 5): the one screen after an approve, a payment or a send. What happened, what comes next only when
 * the app knows it, one filled button to the next thing that needs them, and Back to Home.
 *
 *   DoneScreen({ title, line, icon })           title is what happened ("Approved. I'll take it from here."); line is what comes
 *                                               next, or ''; icon is the kit's name, a check by default. Back to Home is
 *                                               useGoHome's one way (NextThing.jsx), for every screen
 *   fresh     the portal was read again already (a payment is told by that very read), so this does not read it again
 *   ask       false for a tick, which is not one of the moments that ask about pings (an approve, a payment, a send)
 *   children  a second thing to do that belongs to what just happened (Paste it on Google), above Back to Home
 *
 * It draws in the place of the screen that finished, so that screen's own path stays, and it reads the portal again as it opens: the
 * door's new list is where the next thing comes from. The thing just finished is this very path, so it is never offered again while
 * that read is on its way.
 * Once ever on this device, on the first of these, it asks about pings (never on open). On an iPhone in Safari it says how to put the
 * app on the Home Screen first, because pings only work from there. */
const C = COPY.clientApp.now;
const ASKED = 'vz-ping-asked';
let askedThisVisit = false;
const asked = () => { if (askedThisVisit) return true; try { return window.localStorage.getItem(ASKED) === '1'; } catch { return false; } };
const markAsked = () => { askedThisVisit = true; try { window.localStorage.setItem(ASKED, '1'); } catch { /* storage refused: once this visit */ } };

function PingCard() {
  const { on, busy, supported, toggle, note } = usePings({ say: 'toast' });
  const [closed, setClosed] = useState(false);
  const ios = needsHomeScreenForPush();
  const show = !closed && !on && (supported || ios);
  useEffect(() => { if (show) markAsked(); }, [show]);
  if (!show) return null;
  return (
    <Card as="section" className="pa-sec" aria-label={C.ping} data-ping-ask="true">
      <div className="pingrow"><span className="pa-ftile" aria-hidden="true"><Icon icon="Bell01" size={18} /></span><div className="pa-row-text"><p className="nx-s">{C.ping}</p>{ios && <p className="pa-line">{C.pingIos} {COPY.clientApp.home.ios}</p>}</div></div>
      <div className="pa-actions">
        {ios ? <Button variant="secondary" onClick={() => setClosed(true)}>{C.pingOk}</Button>
          : <><Button variant="secondary" onClick={toggle} loading={busy} data-action="pings">{C.pingOn}</Button><Button variant="ghost" onClick={() => setClosed(true)}>{C.pingNo}</Button></>}
      </div>
      <p className={note ? 'pa-line' : 'v-sr-only'} role="status" aria-live="polite">{note}</p>
    </Card>
  );
}

export default function DoneScreen({ title, line = '', icon = 'Check', fresh = false, ask = true, children = null }) {
  const { needs, bizId, reload, setTitle, readOnly } = usePortal();
  const open = useOpenNeed();
  const home = useGoHome();
  const { pathname } = useLocation();
  const [first] = useState(() => ask && !readOnly && !asked()); // decided once, so the card does not go the moment it is marked
  const head = useRef(null);
  const again = useRef(reload); again.current = reload;
  useEffect(() => { setTitle(C.done); window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); return () => setTitle(''); }, [setTitle]); // Undo on a task puts its own title back
  useEffect(() => { if (!fresh) again.current(); }, [fresh]);
  const here = (n) => { const p = needPath(n); return !!p && p !== '/needs' && pathname.endsWith(p) && !(p === '/review' && pathname.endsWith('/posts/review')); };
  const next = (needs || []).find(n => !here(n) && !(n.kind === 'pay' && isPaying(n, bizId))) || null; // one they just went to pay waits for me, not for them
  const w = next ? needWords(next, { todayKey: newYorkDay(Date.now()) }) : null;
  return (
    <div className="pa-stack dn" data-done="true">
      <div className="dn-h"><span className="dn-i" aria-hidden="true"><Icon icon={icon} size={30} /></span><h2 className="big-t" ref={head} tabIndex={-1}>{title}</h2>{line && <p className="lead">{line}</p>}</div>
      <div className="stackb">
        {next && <Button size="lg" full onClick={() => open(next, { replace: true })} data-action="next" data-kind={next.kind}>{nextVerb(next, w)}</Button>}
        {children}
        <Button size={next ? 'md' : 'lg'} full variant={next ? 'ghost' : 'primary'} onClick={() => home()} data-action="home">{C.backHome}</Button>
      </div>
      {first && <PingCard />}
    </div>
  );
}
