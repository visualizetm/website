import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ErrorBoundary } from '../ui';
import { appUiStyles } from '../ui/appStyles';
import { APP_BASE, appPath } from '../lib/adminPaths';
import { greetingOf, partKey } from '../lib/portalApp';
import { useHead } from '../marketing/useHead';
import { appApi } from './appApi';
import { DoorSkeleton, Expired, Failed, SetCode, SignIn } from './Door';
import { appStyles } from './app.styles';
import { relOf, rememberNext, safeNext, takeNext } from './nextPath';
import { postsPathFor, oldPickOf } from './oldLinks';
import { forget } from './memory';
import { clearFrame, drew, dropEarly, landed, onFrameChange, readFrame, useWait, warm, welcome } from './open';
import { later } from './later';
import { isPortalPath } from './portal/routes';
import { useTextSize } from './textSize';

/* The client app (client app job): app.visualizeclients.com, one Home Screen app for every client. Its own lazy chunk; the
 * marketing site, the admin and the Call Room never mount here. "Panel" is the portal and the planner behind one sign in.
 *
 *   /                 the panel when this device is signed in (the portal app's Home, or the planner for a planner only
 *                     client), else Sign in (phone or email, kept on the device, and the four digits)
 *   every portal path the portal app's pages and screens, one table: src/clientapp/portal/routes.js (/posts, /money, /needs ...)
 *   /c/:token         a setup link: Set your code when the client has none, Sign in with only the code when they do,
 *                     straight in when this device is already that client; a token alone never shows any client data.
 *                     ?next=/forms/:id (the form's Send sheet for a client with no code) opens that form after, through
 *                     the same allowlist
 *   /planner/:token   the same door for the planner's old link; it lands on Posts
 *   /planner          the planner's old address, ?review=1, ?post= and ?tab=ideas included: the matching Posts screen
 *                     (src/clientapp/oldLinks.js). A client with a planner and no portal keeps the planner page here
 *   /settings         a screen of the portal, under You; the panel's own settings page for a client with only a planner
 *   /f/:token         a form shared by link (portal fixes): the client's team answers it with a PIN, no session and no sign in
 *   /b/:biz/...       one business on a Main portal (portal builder): its own portal app over /api/portal?biz=, the same
 *                     tabs, forms and You under its own base, and Back to All businesses
 * Anything else goes to /. On localhost every path sits under /app (APP_BASE). The data doors read the vz_client cookie;
 * a 401 from either sends the device back to Sign in. A page or a screen opened signed out, or open when the session ends, is
 * kept (src/clientapp/nextPath.js, an allowlist of paths, never a URL) and opened again once the code is in. What the app
 * remembers in memory (src/clientapp/memory.js) is emptied on Sign out, on a 401 and when another person signs in. */
const PortalApp = later(() => import('./portal/PortalApp'));
const Planner = later(() => import('../pages/Planner'));
const Settings = later(() => import('./Settings'));
const SharePage = later(() => import('./share/SharePage'));
/* Opened on a page of the portal by someone this device knows, or whom the door has already named: its files are waited for before the
 * first draw (src/App.jsx, appReady), the page's own one too when the answer is here to say which that is. */
const knows = () => !!readFrame() || !!landed('/api/app/me')?.data?.portal;
const firstDraw = async () => {
  await null; // a turn later: the early answers are read then
  if (!knows()) return;
  const [{ fileFor }] = await Promise.all([import('./portal/PortalApp'), PortalApp.load()]);
  const rel = relOf(window.location.pathname, APP_BASE); const biz = (/^\/b\/([^/]+)/.exec(rel) || [])[1];
  const got = landed(`/api/portal${biz ? `?biz=${biz}` : ''}`)?.data;
  const page = got && fileFor(rel, got);
  if (page && !page.here()) await page.load();
};
export const first = typeof window !== 'undefined' && isPortalPath(relOf(window.location.pathname, APP_BASE).replace(/^\/b\/[^/]+/, '') || '/') ? firstDraw().catch(() => {}) : null;
/* The page's own first markup (src/clientapp/appBoot.js) stands over #root until something of the app is drawn: whatever draws first
 * says so here, in the same paint. A part whose file is still on its way keeps it up. */
const Drawn = ({ children }) => { useLayoutEffect(() => { document.documentElement.dataset.vzApp = 'done'; drew(); }, []); return children; };
/* A page's file that did not come, or an app that broke as it opened: said on a card of its own, never a skeleton that stays. */
const broken = () => <Drawn><Failed onRetry={() => window.location.reload()} /></Drawn>;
/* The portal and the planner sit in the page's one main landmark, as they did as standalone pages. */
const InMain = ({ children }) => <main className="page-shell page-fade">{children}</main>;
const BIZ_ID = /^[A-Za-z0-9_-]{1,64}$/;
const homePath = (me) => appPath(me?.home === 'planner' || (me && !me.portal) ? '/planner' : '/');
/* Where to go once signed in: the kept path (a form or a tab), else Home. A planner only client's tab falls to the planner. */
const afterSignIn = (me) => { const n = takeNext(); return n && n !== '/' ? appPath(n) : homePath(me); };
/* Signed in and on their way to Home: the hello, in front of an app that is already there. The very first one is a screen of its own. */
const hello = (to) => {
  const d = landed('/api/portal')?.data;
  if (to === appPath('/') && d?.client && !(d.tour && !d.tour.started)) welcome.play({ hi: greetingOf(new Date(), d.client, d.account?.greet), part: partKey() });
  return to;
};
/* An old planner address as the screen it became, read before the path is kept or changed, while its query is still there. Any other
 * path is itself. */
const isPlannerRel = (rel) => /^\/planner(\/|$)/.test(rel);
const nowOf = (rel, search) => { if (!isPlannerRel(rel)) return rel; const p = postsPathFor(rel, search); return typeof p === 'string' && p.startsWith('/') ? p : '/posts'; };
const hereNext = () => (typeof window === 'undefined' ? '' : nowOf(relOf(window.location.pathname, APP_BASE), window.location.search));
/** Signed out on a page or a screen: keep the path, then Sign in. */
function ToSignIn() {
  const { pathname, search } = useLocation();
  rememberNext(nowOf(relOf(pathname, APP_BASE), search));
  return <Navigate to={appPath('/')} replace />;
}

/** A setup link: asks the door which step this token is at, then shows it. */
function TokenDoor({ me, onSignedIn }) {
  const { token = '' } = useParams();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  /* The planner's old link lands on Posts (or the screen its query names) for a client who has a portal. */
  const [posts] = useState(() => { const rel = relOf(pathname, APP_BASE); return isPlannerRel(rel) ? nowOf(rel, search) : ''; });
  const landing = useCallback((who) => (posts && who?.portal ? appPath(posts) : homePath(who)), [posts]);
  /* The link's own next path, checked like a kept one; it wins over a kept path, which is cleared either way. */
  const [linkNext] = useState(() => { try { return safeNext(new URLSearchParams(search).get('next') || ''); } catch { return ''; } });
  const dest = useCallback((who) => { const kept = takeNext(); const n = linkNext || kept; return n && n !== '/' ? appPath(n) : landing(who); }, [linkNext, landing]);
  const [step, setStep] = useState(null); // null loading | { step, lock } | 'expired' | 'failed'
  const ask = useCallback(async () => {
    setStep(null);
    const r = await appApi.token(token);
    if (r.status === 404) setStep('expired');
    else if (!r.ok) setStep('failed');
    else setStep(r.data);
  }, [token]);
  useEffect(() => { ask(); }, [ask]);
  const finish = useCallback(async (data) => { const next = await onSignedIn(data); navigate(hello(dest(next || data)), { replace: true }); }, [onSignedIn, navigate, dest]);
  if (step === null) return <DoorWait />;
  if (step === 'expired') return <Expired />;
  if (step === 'failed') return <Failed onRetry={ask} />;
  if (step.step === 'in') return <Navigate to={linkNext && linkNext !== '/' ? appPath(linkNext) : landing(me)} replace />;
  if (step.step === 'set') return <SetCode token={token} onDone={finish} onTaken={ask} onExpired={() => setStep('expired')} />;
  return <SignIn token={token} lock={step.lock} textRob={me?.textRob || ''} onDone={finish} />;
}

/** One business on her account: the same portal app, read through ?biz=, under /b/:biz. The door answers 404 for anything not hers. */
function BusinessApp({ signInAgain, signedOut, ...open }) {
  const { biz = '' } = useParams();
  if (!BIZ_ID.test(biz)) return <Navigate to={appPath('/')} replace />;
  return <PortalApp key={biz} api={`/api/portal?biz=${encodeURIComponent(biz)}`} base={appPath(`/b/${biz}`)} root={APP_BASE} hasMain {...open} onSignIn={signInAgain} settingsPath={appPath(`/b/${biz}/settings`)} onSignedOut={signedOut} />;
}

/** Nothing is known on this device: nothing for half a second, then the sign in card's shape, and why when it takes long. */
function DoorWait() { const phase = useWait(true, 'door'); return phase === 'quiet' ? null : <Drawn><DoorSkeleton slow={phase !== 'skeleton'} /></Drawn>; }

export default function ClientApp() {
  const [me, setMe] = useState(() => (landed('/api/app/me')?.ok ? landed('/api/app/me').data : null)); // null while the door answers, then { signedIn, ... }
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState(readFrame); // what this device kept of the last open: names, colours and the menu's words
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const inside = useRef(false); // signed in on this page: a session ends once, however many reads say so
  const frameRef = useRef(frame); frameRef.current = frame;
  const person = useRef(''); // who this page last answered, so another person never opens on what the last one read
  const [turn, setTurn] = useState(0); // how many times that changed while the app was open: the portal is drawn anew for the next person
  useTextSize(); // the phone's own text size, on <html> before the first words are painted
  useHead({ title: 'Your panel | Visualize.', description: 'Your portal and your posts.', noindex: true });
  /* The names on this device and what was asked for early, not what is in memory: a form's words that a 401 stopped are kept there. */
  const dropKept = useCallback(() => { clearFrame(); dropEarly(); setFrame(null); }, []);
  /* until: what the page after it needs, waited for before anything changes on screen (a sign in goes straight in, never by a blank). */
  const loadMe = useCallback(async (until = null) => {
    setFailed(false);
    const r = await appApi.me();
    if (!r.ok) { dropEarly(); setFailed(true); return null; } // Try again asks for the portal again too, not for the answer that failed beside this one
    if (until) await until;
    const d = r.data || {};
    const now = d.signedIn ? JSON.stringify([d.firstName || '', !!d.portal, !!d.planner, d.home || '']) : '';
    /* Nobody is signed in (they signed out elsewhere, or the code was reset), or it is someone else: nothing of the last one stays. A
     * client whose portal is off has no Home here, so nothing of one is kept for them either. */
    if (!now || !d.portal) dropKept();
    if (now && ((person.current && now !== person.current) || (d.firstName && frameRef.current && frameRef.current.first !== d.firstName))) { forget(); setFrame(null); setTurn(n => n + 1); }
    if (now) person.current = now;
    inside.current = !!d.signedIn;
    setMe(r.data);
    return r.data;
  }, [dropKept]);
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => onFrameChange(() => loadMe()), [loadMe]); // signed out in another tab: this one does not go on with the last person's page
  const signedIn = useCallback(async (data) => {
    dropKept(); // a new sign in never opens on the last one's name
    const who = await loadMe(data?.portal ? Promise.all([warm('/api/portal'), PortalApp.load()]).catch(() => {}) : null);
    if (!who) setMe(null); // the code was right and this read did not come: the page says so with Try again, and never asks for the code again
    return who;
  }, [dropKept, loadMe]);
  /* A data door answered 401: this device's session is gone (signed out elsewhere, or the code was reset). */
  const signInAgain = useCallback(() => { forget(); setFrame(null); if (!inside.current) return; inside.current = false; rememberNext(hereNext()); setMe(m => (m ? { signedIn: false, textRob: m.textRob || '' } : m)); navigate(appPath('/'), { replace: true }); loadMe(); }, [navigate, loadMe]);
  /* Signed out from a form (Not you? Sign out) keeps it for the right client; from You or Settings nothing is kept, so they come back to Home. */
  const signedOut = useCallback(() => { forget(); setFrame(null); inside.current = false; const at = hereNext(); if (/^(\/b\/[A-Za-z0-9_-]+)?\/forms\//.test(at || '')) rememberNext(at); setMe({ signedIn: false }); navigate(appPath('/'), { replace: true }); loadMe(); }, [navigate, loadMe]);

  const rel = relOf(pathname, APP_BASE);
  const biz = /^\/b\//.test(rel);
  const business = <BusinessApp key={turn} known={!!me} frame={frame} failed={!me && failed} onRetry={loadMe} signInAgain={signInAgain} signedOut={signedOut} />;
  /* The portal, before the door has answered on a device that keeps a frame: the same element, so nothing is drawn again when it does. */
  const early = !me && !!frame && isPortalPath(rel);
  const portalApp = me && !me.portal ? <Navigate to={appPath('/planner')} replace />
    : <PortalApp key={turn} api="/api/portal" base={APP_BASE} known={!!me} frame={frame} failed={!me && failed} onRetry={loadMe} onSignIn={signInAgain} settingsPath={appPath('/settings')} onSignedOut={signedOut} />;
  const gate = (el) => (me ? <Drawn>{el}</Drawn> : early ? <Drawn>{biz ? business : portalApp}</Drawn> : failed ? <Drawn><Failed onRetry={() => loadMe()} /></Drawn> : <DoorWait />);
  const home = !me?.signedIn
    ? <SignIn textRob={me?.textRob || ''} onDone={async (data) => { const next = await signedIn(data); navigate(hello(afterSignIn(next || data)), { replace: true }); }} />
    : portalApp;
  const tabRoute = (el) => gate(me?.signedIn ? el : <ToSignIn />);
  return (
    <>
      <style>{appUiStyles + appStyles}</style>
      <ErrorBoundary label="the client's app" fallback={broken}><Suspense fallback={null}>
        <Routes>
          <Route path={appPath('/')} element={gate(home)} />
          {/* The portal builder: one business on a Main portal, with every portal path under it. */}
          <Route path={appPath('/b/:biz/*')} element={tabRoute(!me?.portal ? <Navigate to={appPath('/planner')} replace /> : business)} />
          <Route path={`${APP_BASE}/f/:token`} element={<Drawn><SharePage /></Drawn>} />
          <Route path={`${APP_BASE}/c/:token`} element={gate(<TokenDoor me={me} onSignedIn={signedIn} />)} />
          <Route path={`${APP_BASE}/planner/:token`} element={gate(<TokenDoor me={me} onSignedIn={signedIn} />)} />
          {/* A client with a portal opens Posts; one with only a planner keeps its page. */}
          <Route path={`${APP_BASE}/planner`} element={tabRoute(me?.portal ? <Navigate to={appPath(nowOf('/planner', search))} replace state={oldPickOf(search)} /> : <InMain><Planner api="/api/planner" onSignIn={signInAgain} back="" settingsHref={appPath('/settings')} textRob={me?.textRob || ''} /></InMain>)} />
          <Route path={`${APP_BASE}/settings`} element={tabRoute(me?.portal ? portalApp : <Settings me={me} onSignedOut={signedOut} />)} />
          {/* Every other path the portal has (src/clientapp/portal/routes.js), the same portal app each time so nothing loads again. */}
          <Route path="*" element={isPortalPath(rel) ? tabRoute(portalApp) : <Navigate to={appPath('/')} replace />} />
        </Routes>
      </Suspense></ErrorBoundary>
    </>
  );
}
