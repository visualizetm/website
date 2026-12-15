import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { uiStyles, ToastProvider, useToast, Fab, IconButton, ErrorState, Card, EmptyState, Reveal } from '../../ui';
import TabBar, { tabBarStyles } from '../../shell/TabBar';
import { useEdgeBack, edgeBackStyles } from '../../shell/useEdgeBack';
import { portalParentOf, portalChromeOf, portalTabOf } from '../../shell/backTree';
import { useHead } from '../../marketing/useHead';
import { COPY } from '../../shared/copy';
import { PORTAL_TABS, cardsByTab } from '../../lib/portalApp';
import { PortalCtx, ScreenSkeleton } from './parts';
import { portalStyles } from './portal.styles';
import Home from './Home';
import Project from './Project';
import Money from './Money';
import Files from './Files';
import You from './You';
import FormScreen from '../forms/FormScreen';
import Sheets from './sheets';

/* The client portal as an app (portal revamp, docs/PORTAL-DESIGN.md). Dark only, the CRM's look and type (--v-* tokens under
 * this .lay-root with data-v-type="crm"), Rob in the first person.
 *
 *   Home   Project   Money   Files      four tabs in the CRM's floating glass pill (src/shell/TabBar.jsx), each a path
 *   You                                 a sub screen of Home (the round person button), focused: Back, no pill
 *   the Fab                             the kit's round red Fab beside the pill: Message Rob, on every tab
 *
 * One read feeds every screen: GET `api` (the client's door /api/portal, or Rob's preview read) answers { client, cards } and
 * src/lib/portalApp.js groups the cards the registry resolved; nothing here decides what a client may see. Every write goes
 * through `post` to the same door, and a 401 sends the device back to Sign in. Rob's preview (readOnly) draws the same
 * screens with no write control and no Fab, and stamps nothing. The sheets (Message Rob, Ask for a change, Book a call, Pay)
 * are sheets, never entries in the back stack. */
const C = COPY.clientApp.portal;
const LAST = new Map(); // the last answer per door, in memory: a repeat visit paints at once and reads again

export default function PortalApp(props) {
  return <ToastProvider><Portal {...props} /></ToastProvider>;
}

function Portal({ api = '/api/portal', base = '', readOnly = false, onSignIn, settingsPath = '', onSignedOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const rel = location.pathname.slice(base.length) || '/';
  const chrome = portalChromeOf(rel);
  const focused = chrome === 'focused';
  const tab = portalTabOf(rel);
  const [data, setData] = useState(() => LAST.get(api) || null);
  const [state, setState] = useState(() => (LAST.get(api) ? 'ready' : 'loading')); // loading | ready | expired | failed
  const [gen, setGen] = useState(0);
  const [sheet, setSheet] = useState(null); // { kind: 'message' | 'change' | 'book' | 'pay', ...options }
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => { const up = () => setOnline(true); const down = () => setOnline(false); window.addEventListener('online', up); window.addEventListener('offline', down); return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); }; }, []);
  useHead({ title: `${data?.client?.business || 'Your portal'} | Visualize.`, description: 'Everything about your work with Rob, in one place.', noindex: true });

  useEffect(() => {
    let live = true;
    const had = LAST.get(api);
    fetch(api, { cache: 'no-store' })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 401) { LAST.delete(api); if (onSignIn) onSignIn(); else setState('expired'); return; }
        if (r.status === 404) { LAST.delete(api); setState('expired'); return; }
        if (!r.ok) { if (!had) setState('failed'); return; }
        const d = await r.json(); LAST.set(api, d); setData(d); setState('ready');
      })
      .catch(() => { if (live && !had) setState('failed'); });
    return () => { live = false; };
  }, [api, gen, onSignIn]);
  /* A payment landed since the last read: thank them once (the server moved its stamp, so it never repeats). */
  useEffect(() => { if (data?.paid) toast.success(C.paidThanks); }, [data?.paid]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((to, { replace = false } = {}) => navigate(`${base}${to === '/' ? (base ? '' : '/') : to}` || '/', { replace, state: replace ? null : { pa: true } }), [navigate, base]);
  const parent = portalParentOf(rel);
  const back = useCallback(() => { if (location.state?.pa && window.history.length > 1) navigate(-1); else go(parent || '/', { replace: true }); }, [location.state, navigate, go, parent]);
  useEdgeBack({ enabled: focused, onBack: back, idx: 0, locKey: location.key });
  /* Escape on a computer is the same Back, on a focused screen with no sheet open. */
  useEffect(() => { if (!focused || sheet) return undefined; const k = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [focused, sheet, back]);

  const reload = useCallback(() => setGen(g => g + 1), []);
  /** One write to the door: { ok, status, data }. A 401 is the session gone. Never in Rob's preview. */
  const post = useCallback(async (body) => {
    if (readOnly) return { ok: false, status: 403, data: {} };
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { onSignIn?.(); return { ok: false, status: 401, data: d }; }
      return { ok: r.ok, status: r.status, data: d };
    } catch { return { ok: false, status: 0, data: {} }; }
  }, [api, readOnly, onSignIn]);
  const openSheet = useCallback((kind, opts = {}) => { if (!readOnly) setSheet({ kind, ...opts }); }, [readOnly]);
  const closeSheet = useCallback(() => setSheet(null), []);

  const groups = useMemo(() => cardsByTab(data?.cards), [data]);
  const ctx = useMemo(() => ({ api, data, client: data?.client || {}, groups, byId: groups.byId, readOnly, go, back, post, reload, openSheet, toast, settingsPath, onSignedOut, ready: state === 'ready' && !!data }),
    [api, data, groups, readOnly, go, back, post, reload, openSheet, toast, settingsPath, onSignedOut, state]);

  const title = { project: 'Project', money: 'Money', files: 'Files' }[tab];
  /* Custom forms: /forms/:id is the form screen, focused, backing to Home (src/clientapp/forms/). */
  const formRoute = decodeURIComponent((rel.match(/^\/forms\/([A-Za-z0-9_-]{1,64})\/?$/) || [])[1] || '');
  const focusTitle = formRoute ? 'Form' : 'You';
  let body;
  if (state === 'expired') body = <Card className="pa-sec" data-state="expired"><EmptyState icon="Link01" title={C.expired} description={C.expiredLine} /></Card>;
  else if (state === 'failed') body = <ErrorState title={C.failed} description={C.failedLine} onRetry={() => { setState('loading'); reload(); }} className="pa-error" />;
  else if (state === 'loading' || !data) body = <ScreenSkeleton hello={rel === '/'} blocks={3} />;
  else if (rel === '/you') body = <You />;
  else if (formRoute) body = <FormScreen id={formRoute} />;
  else if (tab === 'project') body = <Project />;
  else if (tab === 'money') body = <Money />;
  else if (tab === 'files') body = <Files />;
  else body = <Home />;

  return (
    <PortalCtx.Provider value={ctx}>
      <div className={`lay-root pa-root${focused ? ' is-focused' : ''}`} data-v-type="crm" data-v-theme="dark" data-chrome={chrome} data-tab={rel === '/you' ? 'you' : tab} data-preview={readOnly ? 'true' : undefined}>
        <div className="pa-col">
          {(focused || title) && (
            <header className="pa-top">
              {focused ? <IconButton icon="ChevronLeft" label="Back" onClick={back} className="pa-back" /> : <span className="pa-top-end" aria-hidden="true" />}
              <h1 className="pa-top-title">{focused ? focusTitle : title}</h1>
              <span className="pa-top-end" aria-hidden="true" />
            </header>
          )}
          {readOnly && <aside className="pa-preview" aria-label="Preview"><p className="pa-preview-text">{C.preview}</p></aside>}
          {!online && <p className="pa-offline" role="status">{C.offline}</p>}
          <main key={rel} className="pa-main" aria-label={focused ? focusTitle : title || 'Home'}>
            <Reveal className="pa-screen">{body}</Reveal>
          </main>
        </div>
        <TabBar tabs={PORTAL_TABS} activeId={tab} counts={{}} countsLoading={false} onGo={(id) => go(PORTAL_TABS.find(t => t.id === id)?.path || '/')} hidden={focused}
          fab={readOnly ? null : <Fab label="Message Rob" icon="MessageCircle01" className="pa-fab" onClick={() => openSheet('message')} />} />
        {!readOnly && <Sheets sheet={sheet} onClose={closeSheet} />}
        <style>{uiStyles + edgeBackStyles + tabBarStyles + portalStyles}</style>
      </div>
    </PortalCtx.Provider>
  );
}
