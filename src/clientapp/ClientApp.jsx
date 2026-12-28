import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { uiStyles, LogoSpinner } from '../ui';
import { APP_BASE, appPath } from '../lib/adminPaths';
import { useHead } from '../marketing/useHead';
import { appApi, homeCardSeen } from './appApi';
import { standalone } from './device';
import { DoorSkeleton, Expired, Failed, SetCode, SignIn, AddToHome } from './Door';
import { appStyles } from './app.styles';
import { relOf, rememberNext, safeNext, takeNext } from './nextPath';
import { useTextSize } from './textSize';

/* The client app (client app job): app.visualizeclients.com, one Home Screen app for every client. Its own lazy chunk; the
 * marketing site, the admin and the Call Room never mount here. "Panel" is the portal and the planner behind one sign in.
 *
 *   /                 the panel when this device is signed in (the portal app's Home, or the planner for a planner only
 *                     client), else Sign in (phone or email, kept on the device, and the four digits)
 *   /project /money /files /you   the portal app's other three tabs and You (portal revamp, src/clientapp/portal/)
 *   /c/:token         a setup link: Set your code when the client has none, Sign in with only the code when they do,
 *                     straight in when this device is already that client; a token alone never shows any client data.
 *                     ?next=/forms/:id (the form's Send sheet for a client with no code) opens that form after, through
 *                     the same allowlist
 *   /planner/:token   the same door for the planner's link
 *   /planner          the planner of the signed in client
 *   /settings         the panel's settings, Sign out at the bottom
 *   /f/:token         a form shared by link (portal fixes): the client's team answers it with a PIN, no session and no sign in
 *   /t/:tab           a tab of a portal Rob built (portal builder)
 *   /b/:biz/...       one business on a Main portal (portal builder): its own portal app over /api/portal?biz=, the same
 *                     tabs, forms and You under its own base, and Back to All businesses
 * Anything else goes to /. On localhost every path sits under /app (APP_BASE). The data doors read the vz_client cookie;
 * a 401 from either sends the device back to Sign in. A form or a tab opened signed out, or open when the session ends, is
 * kept (src/clientapp/nextPath.js, an allowlist of paths, never a URL) and opened again once the code is in. */
const PortalApp = lazy(() => import('./portal/PortalApp'));
const Planner = lazy(() => import('../pages/Planner'));
const Settings = lazy(() => import('./Settings'));
const SharePage = lazy(() => import('./share/SharePage'));
const Boot = () => <LogoSpinner layout="page" className="client-boot" />;
/* The portal and the planner sit in the page's one main landmark, as they did as standalone pages. */
const InMain = ({ children }) => <main className="page-shell page-fade">{children}</main>;
const PORTAL_PATHS = ['/project', '/money', '/files', '/you'];
const BIZ_ID = /^[A-Za-z0-9_-]{1,64}$/;
const homePath = (me) => appPath(me?.home === 'planner' || (me && !me.portal) ? '/planner' : '/');
/* Where to go once signed in: the kept path (a form or a tab), else Home. A planner only client's tab falls to the planner. */
const afterSignIn = (me) => { const n = takeNext(); return n && n !== '/' ? appPath(n) : homePath(me); };
const hereRel = () => (typeof window === 'undefined' ? '' : relOf(window.location.pathname, APP_BASE));
/** Signed out on a form or a tab: keep the path, then Sign in. */
function ToSignIn() {
  const { pathname } = useLocation();
  rememberNext(relOf(pathname, APP_BASE));
  return <Navigate to={appPath('/')} replace />;
}

/** A setup link: asks the door which step this token is at, then shows it. */
function TokenDoor({ me, onSignedIn }) {
  const { token = '' } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  /* The link's own next path, checked like a kept one; it wins over a kept path, which is cleared either way. */
  const [linkNext] = useState(() => { try { return safeNext(new URLSearchParams(search).get('next') || ''); } catch { return ''; } });
  const dest = useCallback((who) => { const kept = takeNext(); const n = linkNext || kept; return n && n !== '/' ? appPath(n) : homePath(who); }, [linkNext]);
  const [step, setStep] = useState(null); // null loading | { step, lock } | 'expired' | 'failed'
  const [justSet, setJustSet] = useState(null);
  const ask = useCallback(async () => {
    setStep(null);
    const r = await appApi.token(token);
    if (r.status === 404) setStep('expired');
    else if (!r.ok) setStep('failed');
    else setStep(r.data);
  }, [token]);
  useEffect(() => { ask(); }, [ask]);
  const finish = useCallback(async (data) => { const next = await onSignedIn(data); navigate(dest(next || data), { replace: true }); }, [onSignedIn, navigate, dest]);
  if (justSet) return <AddToHome onDone={() => finish(justSet)} />;
  if (step === null) return <DoorSkeleton />;
  if (step === 'expired') return <Expired />;
  if (step === 'failed') return <Failed onRetry={ask} />;
  if (step.step === 'in') return <Navigate to={linkNext && linkNext !== '/' ? appPath(linkNext) : homePath(me)} replace />;
  if (step.step === 'set') return <SetCode token={token} onDone={(data) => (standalone() || homeCardSeen() ? finish(data) : setJustSet(data))} onTaken={ask} onExpired={() => setStep('expired')} />;
  return <SignIn token={token} lock={step.lock} textRob={me?.textRob || ''} onDone={finish} />;
}

/** One business on her account: the same portal app, read through ?biz=, under /b/:biz. The door answers 404 for anything not hers. */
function BusinessApp({ signInAgain, signedOut }) {
  const { biz = '' } = useParams();
  if (!BIZ_ID.test(biz)) return <Navigate to={appPath('/')} replace />;
  return <PortalApp key={biz} api={`/api/portal?biz=${encodeURIComponent(biz)}`} base={appPath(`/b/${biz}`)} root={APP_BASE} hasMain onSignIn={signInAgain} settingsPath={appPath('/settings')} onSignedOut={signedOut} />;
}

export default function ClientApp() {
  const [me, setMe] = useState(null); // null while the door answers, then { signedIn, ... }
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  useTextSize(); // the phone's own text size, on <html> before the first words are painted
  useHead({ title: 'Your panel | Visualize.', description: 'Your portal and your content planner.', noindex: true });
  const loadMe = useCallback(async () => {
    setFailed(false);
    const r = await appApi.me();
    if (!r.ok) { setFailed(true); return null; }
    setMe(r.data);
    return r.data;
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);
  const signedIn = useCallback(() => loadMe(), [loadMe]);
  /* A data door answered 401: this device's session is gone (signed out elsewhere, or the code was reset). */
  const signInAgain = useCallback(() => { rememberNext(hereRel()); setMe(m => (m ? { signedIn: false, textRob: m.textRob || '' } : m)); navigate(appPath('/'), { replace: true }); loadMe(); }, [navigate, loadMe]);
  /* Signed out from a form (Not you? Sign out) keeps it for the right client; from Settings nothing is kept. */
  const signedOut = useCallback(() => { rememberNext(hereRel()); setMe({ signedIn: false }); navigate(appPath('/'), { replace: true }); loadMe(); }, [navigate, loadMe]);

  const gate = (el) => (failed && !me ? <Failed onRetry={loadMe} /> : !me ? <DoorSkeleton /> : el);
  const portalApp = !me?.portal ? <Navigate to={appPath('/planner')} replace />
    : <PortalApp api="/api/portal" base={APP_BASE} onSignIn={signInAgain} settingsPath={appPath('/settings')} onSignedOut={signedOut} />;
  const home = !me?.signedIn
    ? <SignIn textRob={me?.textRob || ''} onDone={async (data) => { const next = await signedIn(data); navigate(afterSignIn(next || data), { replace: true }); }} />
    : portalApp;
  const tabRoute = (el) => gate(me?.signedIn ? el : <ToSignIn />);
  return (
    <>
      <Suspense fallback={<Boot />}>
        <Routes>
          <Route path={appPath('/')} element={gate(home)} />
          {PORTAL_PATHS.map(p => <Route key={p} path={appPath(p)} element={tabRoute(portalApp)} />)}
          {/* Custom forms: the form screen, inside the portal app (src/clientapp/forms/FormScreen.jsx). */}
          <Route path={appPath('/forms/:id')} element={tabRoute(portalApp)} />
          {/* The portal builder: a built tab, and one business on a Main portal with everything under it. */}
          <Route path={appPath('/t/:tab')} element={tabRoute(portalApp)} />
          <Route path={appPath('/b/:biz/*')} element={tabRoute(!me?.portal ? <Navigate to={appPath('/planner')} replace /> : <BusinessApp signInAgain={signInAgain} signedOut={signedOut} />)} />
          <Route path={`${APP_BASE}/f/:token`} element={<SharePage />} />
          <Route path={`${APP_BASE}/c/:token`} element={gate(<TokenDoor me={me} onSignedIn={signedIn} />)} />
          <Route path={`${APP_BASE}/planner/:token`} element={gate(<TokenDoor me={me} onSignedIn={signedIn} />)} />
          <Route path={`${APP_BASE}/planner`} element={gate(me?.signedIn ? <InMain><Planner api="/api/planner" onSignIn={signInAgain} back={me.portal ? appPath('/') : ''} settingsHref={appPath('/settings')} textRob={me.textRob || ''} /></InMain> : <Navigate to={appPath('/')} replace />)} />
          <Route path={`${APP_BASE}/settings`} element={gate(me?.signedIn ? <Settings me={me} onSignedOut={signedOut} /> : <Navigate to={appPath('/')} replace />)} />
          <Route path="*" element={<Navigate to={appPath('/')} replace />} />
        </Routes>
      </Suspense>
      <style>{uiStyles + appStyles}</style>
    </>
  );
}
