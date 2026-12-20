import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { uiStyles, ToastProvider, useToast, Fab, IconButton, ErrorState, Card, EmptyState, Reveal, Spinner, useMediaQuery } from '../../ui';
import TabBar, { tabBarStyles } from '../../shell/TabBar';
import { useEdgeBack, edgeBackStyles } from '../../shell/useEdgeBack';
import { portalParentOf, portalChromeOf, portalTabOf } from '../../shell/backTree';
import { useHead } from '../../marketing/useHead';
import { COPY } from '../../shared/copy';
import { PORTAL_TABS, cardsByTab, brandPrimary, offlineLine, helloOf, initialsOf, PAGE_LINES, homeLine, crumbOf, needsCountOf } from '../../lib/portalApp';
import { PortalCtx, ScreenSkeleton, usePullRefresh, PULL_COMMIT, YouButton } from './parts';
import Side from './Side';
import Switcher from './Switcher';
import { portalStyles } from './portal.styles';
import { switcherStyles } from './switcher.styles';
import { homeStyles } from './home.styles';
import { pagesStyles } from './pages.styles';
import Home, { LayoutAsks } from './Home';
import { WelcomeTip, tipStyles } from './Tip';
import Project from './Project';
import Money from './Money';
import Files from './Files';
import You from './You';
import FormScreen from '../forms/FormScreen';
import Tasks from './Tasks';
import Sheets from './sheets';
import Blocks, { MainHead, layoutTabs } from './blocks';
import { previewVerbKey } from '../previewApi';

/* The client portal as an app (portal revamp, docs/PORTAL-DESIGN.md). Dark only, the CRM's look and type (--v-* tokens under
 * this .lay-root with data-v-type="crm"), Rob in the first person.
 *
 *   Home   Project   Money   Files      four tabs in the CRM's floating glass pill (src/shell/TabBar.jsx), each a path
 *   You                                 a sub screen of Home (the round person button), focused: Back, no pill
 *   the Fab                             the kit's round red Fab beside the pill: Message Rob, on every tab
 *
 * One read feeds every screen: GET `api` (the client's door /api/portal, or Rob's preview read) answers { client, cards } and
 * src/lib/portalApp.js groups the cards the registry resolved; nothing here decides what a client may see. Every write goes
 * through `post` to the same door, and a 401 sends the device back to Sign in. Rob's preview (readOnly, docs/PREVIEW-EXACT-
 * DECISIONS.md) draws exactly her screens, every control, the sheets and the Fab, and stamps nothing: there `post` never touches
 * the network, shows the preview toast and answers { preview: true }, every caller returns quietly on it, and every read is
 * fresh (no door cache). The sheets (Message Rob, Ask for a change, Book a call, Pay) are sheets, never entries in the back stack.
 *
 * The portal builder (docs/PORTAL-DESIGN.md "The builder"): when the read carries a layout (Rob built this portal) or an account
 * (the Main portal, two or more businesses), the screens are that layout's tabs of blocks: the first tab at the root, the rest at
 * /t/:id, the pill only with two or more. A business opens at /b/:id (base) with its 4px colour bar and, when there is a Main
 * portal (`hasMain`), the business switcher; `root` is the app's own root, for the Main portal and the other businesses.
 *
 * The page frame (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md): on a tab root, a top bar (on a computer the 64px bar with the
 * breadcrumb, the alerts bell and her avatar; under 1024 the business switcher and her avatar), then the page's one h1 (Home's
 * greeting, else the page's name) and one plain line under it. A focused screen (You, a form, Your tasks) keeps Back and its
 * centred title. On a computer the side menu (Side.jsx) holds the switcher, the pages, Needs you, From Rob, You and Message Rob. */
const C = COPY.clientApp.portal;
const SW = COPY.clientApp.switcher;
const SD = COPY.clientApp.side;
const PV = COPY.clientApp.preview;
/** Reads her app makes through the door's POST: in Rob's preview they answer { preview: true } with no toast. */
const SILENT = new Set(['form_get', 'share_view_pin']);
const LAST = new Map(); // the last answer per door, in memory: a repeat visit paints at once and reads again (never in Rob's preview)
const LAST_AT = new Map(); // when that answer was read, for the offline line
/** The Main portal's door for a business read (?biz= dropped): the account's businesses for the sidebar. */
const mainApiOf = (api) => api.replace(/([?&])biz=[^&]*&?/, '$1').replace(/[?&]$/, '');
/** Her tasks read beside the door's (portal asks job): ?view=tasks on her door, view=tasks on Rob's preview read; biz carried. */
export const tasksApiOf = (api) => (/[?&]view=portal(&|$)/.test(api) ? api.replace(/([?&])view=portal(&|$)/, '$1view=tasks$2') : `${api}${api.includes('?') ? '&' : '?'}view=tasks`);

export default function PortalApp(props) {
  return <ToastProvider><Portal {...props} /></ToastProvider>;
}

function Portal({ api = '/api/portal', base = '', root = base, hasMain = false, readOnly = false, onSignIn, settingsPath = '', onSignedOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const rel = location.pathname.slice(base.length) || '/';
  const chrome = portalChromeOf(rel);
  const focused = chrome === 'focused';
  /* Rob's preview never paints from the door cache: every read there is fresh (Reload reloads the frame). */
  const cached = (key) => (readOnly ? undefined : LAST.get(key));
  const [data, setData] = useState(() => cached(api) || null);
  const [state, setState] = useState(() => (cached(api) ? 'ready' : 'loading')); // loading | ready | expired | failed
  const [gen, setGen] = useState(0);
  const [sheet, setSheet] = useState(null); // { kind: 'message' | 'change' | 'book' | 'pay', ...options }
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => { const up = () => setOnline(true); const down = () => setOnline(false); window.addEventListener('online', up); window.addEventListener('offline', down); return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); }; }, []);
  /* The portal builder: a layout (Rob's, or the Main portal's) draws its own tabs of blocks; no layout is today's four tabs. */
  const layout = data?.account ? data.main?.layout || null : data?.layout || null;
  const look = data?.look || null;
  const lTabs = useMemo(() => (layout ? layoutTabs(layout) : null), [layout]);
  const tabMatch = /^\/t\/([A-Za-z0-9_-]{1,32})\/?$/.exec(rel);
  const lTab = layout ? (layout.tabs.find(t => tabMatch && t.id === tabMatch[1]) || layout.tabs[0]) : null;
  const tab = layout ? (focused ? layout.tabs[0].id : lTab.id) : portalTabOf(rel);
  const tabs = lTabs || PORTAL_TABS;

  useEffect(() => {
    let live = true;
    const had = readOnly ? undefined : LAST.get(api);
    fetch(api, { cache: 'no-store', credentials: 'same-origin' })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 401) { LAST.delete(api); if (onSignIn) onSignIn(); else setState('expired'); return; }
        if (r.status === 404) { LAST.delete(api); setState('expired'); return; }
        if (!r.ok) { if (!had) setState('failed'); return; }
        const d = await r.json(); if (!readOnly) LAST.set(api, d); LAST_AT.set(api, new Date().toISOString()); setData(d); setState('ready');
      })
      .catch(() => { if (live && !had) setState('failed'); });
    return () => { live = false; };
  }, [api, gen, onSignIn, readOnly]);
  /* A payment landed since the last read: thank them once (the server moved its stamp, so it never repeats). */
  useEffect(() => { if (data?.paid) toast.success(C.paidThanks); }, [data?.paid]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((to, { replace = false } = {}) => navigate(`${base}${to === '/' ? (base ? '' : '/') : to}` || '/', { replace, state: replace ? null : { pa: true } }), [navigate, base]);
  /** Out of this portal to another place in the app: the Main portal ('/') or another business ('/b/:id'). */
  const goApp = useCallback((to) => navigate(`${root}${to === '/' ? (root ? '' : '/') : to}` || '/', { state: { pa: true } }), [navigate, root]);
  const parent = portalParentOf(rel);
  const back = useCallback(() => { if (location.state?.pa && window.history.length > 1) navigate(-1); else go(parent || '/', { replace: true }); }, [location.state, navigate, go, parent]);
  useEdgeBack({ enabled: focused, onBack: back, idx: 0, locKey: location.key });
  /* Escape on a computer is the same Back, on a focused screen with no sheet open. */
  useEffect(() => { if (!focused || sheet) return undefined; const k = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [focused, sheet, back]);

  const reload = useCallback(() => setGen(g => g + 1), []);
  /** Rob's preview: the toast a write control shows there (verb from previewVerbKey's keys), naming her by first name. */
  const first = data?.client?.firstName || '';
  const inert = useCallback((verb) => { toast.info(PV.toast(first, PV.verbs[verb] || PV.verbs.send)); }, [toast, first]);
  /** One write to the door: { ok, status, data }. A 401 is the session gone. In Rob's preview it never touches the network: the
   *  preview toast, and { preview: true } for the caller to return quietly on. A read made through the door's POST (form_get,
   *  share_view_pin) answers the same with no toast. */
  const post = useCallback(async (body) => {
    if (readOnly) {
      if (!SILENT.has(String(body?.action || ''))) inert(previewVerbKey(body?.action));
      return { ok: false, status: 0, data: {}, preview: true };
    }
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { onSignIn?.(); return { ok: false, status: 401, data: d }; }
      return { ok: r.ok, status: r.status, data: d };
    } catch { return { ok: false, status: 0, data: {} }; }
  }, [api, readOnly, onSignIn, inert]);
  const openSheet = useCallback((kind, opts = {}) => setSheet({ kind, ...opts }), []);
  const closeSheet = useCallback(() => setSheet(null), []);

  /* Her tasks (portal asks job): their own read, so the door's answer keeps its exact keys; merged into the data every screen reads.
     Not on the Main portal (its tasks live in each business). A custom layout's tasks block already carries them. */
  const [tasks, setTasks] = useState(null);
  const [tasksState, setTasksState] = useState('loading');
  const wantTasks = state === 'ready' && !!data && !data.account;
  useEffect(() => {
    if (!wantTasks) return undefined;
    let live = true;
    fetch(tasksApiOf(api), { cache: 'no-store', credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(d => { if (!live) return; if (d?.tasks) { setTasks(d.tasks); setTasksState('ready'); } else setTasksState('failed'); }).catch(() => { if (live) setTasksState('failed'); });
    return () => { live = false; };
  }, [api, gen, wantTasks]);
  const view = useMemo(() => (data && tasks && !data.account ? { ...data, tasks } : data), [data, tasks]);
  const groups = useMemo(() => cardsByTab(data?.cards), [data]);
  const ctx = useMemo(() => ({ api, data: view, door: data, client: data?.client || {}, groups, byId: groups.byId, readOnly, inert: readOnly ? inert : null, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, ready: state === 'ready' && !!data }),
    [api, view, data, groups, readOnly, inert, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, state]);

  /* A computer (1024 and up): the sidebar replaces the pill and the Fab, and a business shows the account's other businesses.
     A business read does not carry them, so the Main portal's read is used (the one already in memory, else one read). */
  const wide = useMediaQuery('(min-width: 1024px)');
  const mainApi = hasMain ? mainApiOf(api) : '';
  const [acct, setAcct] = useState(() => (mainApi ? cached(mainApi)?.account || null : null));
  /* The switcher lists the account's businesses at every width (the side menu on a computer, the sheet on a phone), so a business
     page reads the Main portal's door once whatever the width: the same read a computer always made. */
  const [acctTry, setAcctTry] = useState(0);
  useEffect(() => {
    if (!mainApi || acct) return undefined;
    let live = true;
    fetch(mainApi, { cache: 'no-store', credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(d => { if (live && d?.account) { if (!readOnly) LAST.set(mainApi, d); setAcct(d.account); } }).catch(() => {});
    return () => { live = false; };
  }, [mainApi, acct, readOnly, acctTry]);
  /* Opening the switcher before that read landed (or after it failed) asks once more; the menu still offers All businesses and the
     place she is on meanwhile, so it is never a dead end. */
  const retryAcct = useCallback(() => { if (mainApi && !acct) setAcctTry(n => n + 1); }, [mainApi, acct]);
  const account = data?.account || acct;
  const bizId = (/\/b\/([A-Za-z0-9_-]{1,64})/.exec(base) || [])[1] || '';
  /* The business colour drives the strip, the badge, the current tab and steps; the primary button only when white reads on it. */
  const brand = look?.color || '';
  const primary = brandPrimary(brand);
  /* Pull to refresh on every Home (a tab root at its first tab), in Rob's preview too (it only reads again). */
  const atHome = !focused && (layout ? lTab === layout.tabs[0] : tab === 'home');
  const pull = usePullRefresh(atHome && state === 'ready', reload);
  const firstTab = !layout || lTab === layout.tabs[0];
  /* Custom forms: /forms/:id is the form screen, focused, backing to Home (src/clientapp/forms/). */
  const formRoute = decodeURIComponent((rel.match(/^\/forms\/([A-Za-z0-9_-]{1,64})\/?$/) || [])[1] || '');
  const focusTitle = formRoute ? 'Form' : rel === '/tasks' ? 'Your tasks' : 'You';

  /* The place (the switcher, the breadcrumb, the page title): All businesses on the Main portal, else the business (its look; a
     single business with no look reads the client's own name, logo and colour, as its mark always has). */
  const atMain = !!data?.account;
  const multi = atMain || hasMain;
  const client = data?.client || {};
  const placeName = atMain ? SW.all : look?.short || client.business || 'Your portal';
  const place = atMain ? { all: true, name: placeName }
    : { name: placeName, look: look || { short: placeName, initials: initialsOf(client.business), color: client.brandHex || '', logo: client.logoUrl || '' } };
  const current = atMain ? 'all' : bizId;
  /* The page: Home on the first tab of any portal, else the tab's own name; its one plain line from PAGE_LINES (Project, Money,
     Files) or Home's status, none on a tab Rob named himself. */
  const pageId = layout ? lTab.id : tab;
  const tabLabel = layout ? lTab.name : (PORTAL_TABS.find(t => t.id === tab)?.label || 'Home');
  const isHome = atHome;
  const pageWord = focused ? focusTitle : isHome ? 'Home' : tabLabel;
  const pageTitle = isHome ? (data ? data.account?.greet || account?.greet || helloOf(client) : 'Home') : tabLabel;
  const pageLine = isHome ? (data ? homeLine(needsCountOf(data, groups.byId)) : '') : Object.prototype.hasOwnProperty.call(PAGE_LINES, pageId) ? PAGE_LINES[pageId] : '';
  /* While Home first loads, its skeleton draws the hello's shape; every other state draws the head. */
  const showHead = !focused && !(isHome && !data && state === 'loading');
  useHead({ title: `${pageWord} | ${placeName} | Visualize.`, description: 'Everything about your work with Rob, in one place.', noindex: true });
  let body;
  if (state === 'expired') body = <Card className="pa-sec" data-state="expired"><EmptyState icon="Link01" title={C.expired} description={C.expiredLine} /></Card>;
  else if (state === 'failed') body = <ErrorState title={C.failed} description={C.failedLine} onRetry={() => { setState('loading'); reload(); }} className="pa-error" />;
  else if (state === 'loading' || !data) body = <ScreenSkeleton hello={rel === '/'} blocks={3} />;
  else if (rel === '/you') body = <You />;
  else if (formRoute) body = <FormScreen id={formRoute} />;
  else if (rel === '/tasks' && !data.account) body = <Tasks />;
  else if (layout) body = <>{firstTab && <WelcomeTip />}{firstTab && data.account && <MainHead />}{firstTab && !data.account && <LayoutAsks />}<Blocks key={lTab.id} blocks={lTab.blocks} /></>;
  else if (tab === 'project') body = <Project />;
  else if (tab === 'money') body = <Money />;
  else if (tab === 'files') body = <Files />;
  else body = <><WelcomeTip /><Home /></>; // the welcome tip (inline forms job) tops Home until she hides it

  const rootStyle = { ...(brand ? { '--pa-brand': brand } : {}), ...(primary ? { '--pa-primary': primary } : {}) };
  return (
    <PortalCtx.Provider value={ctx}>
      <div className={`lay-root pa-root${focused ? ' is-focused' : ''}`} data-v-type="crm" data-v-theme="dark" data-chrome={chrome} data-tab={rel === '/you' ? 'you' : tab} data-preview={readOnly ? 'true' : undefined}
        data-portal={data?.account ? 'main' : look ? 'business' : undefined} data-tabs={tabs.length >= 2 ? undefined : 'one'} data-brand={brand ? 'true' : undefined} data-primary={primary ? 'brand' : 'kit'} style={rootStyle}>
        {wide && (
          <Side place={place} businesses={account?.businesses || []} current={current} multi={multi} onSwitchOpen={retryAcct} atYou={rel === '/you'} tabs={tabs} tab={tab}
            feed={groups.byId?.home?.feed?.[0] || null} go={go} goApp={goApp} onMessage={() => openSheet('message')} />
        )}
        <div className={`pa-col${look && hasMain ? ' pa-col--push' : ''}`} key={base}>
          {look && <div className="pa-bizbar" aria-hidden="true" />}
          {pull > 0 && <div className="pa-pull" style={{ height: `${pull}px` }} role="status" aria-label={pull >= PULL_COMMIT * 0.5 + 16 ? 'Release to refresh' : 'Pull to refresh'}><Spinner size={20} aria-hidden="true" /></div>}
          {!focused && wide && (
            <header className="pa-desk-top">
              <nav className="pa-crumb" aria-label="Breadcrumb" data-crumb={crumbOf(placeName, pageWord)}>
                <ol className="pa-crumb-list">
                  <li className="pa-crumb-place">{placeName}</li>
                  <li className="pa-crumb-sep" aria-hidden="true">/</li>
                  <li className="pa-crumb-page" aria-current="page">{pageWord}</li>
                </ol>
              </nav>
              <div className="pa-desk-end">
                <IconButton icon="Bell01" label={SD.alerts} title={SD.alerts} tooltip={false} onClick={() => go('/you')} className="pa-bell" data-desk="alerts" />
                <YouButton client={client} go={go} />
              </div>
            </header>
          )}
          {!focused && !wide && (
            <header className="pa-phone-top">
              <Switcher place={place} businesses={account?.businesses || []} current={current} multi={multi} onOpen={retryAcct} mode="sheet" goApp={goApp} className="pa-top-switch" />
              <YouButton client={client} go={go} />
            </header>
          )}
          {focused && (
            <header className="pa-top">
              <IconButton icon="ChevronLeft" label="Back" title="Back" onClick={back} className="pa-back" />
              <h1 className="pa-top-title">{focusTitle}</h1>
              <span className="pa-top-end" aria-hidden="true" />
            </header>
          )}
          {!online && <p className="pa-offline" role="status">{offlineLine(LAST_AT.get(api))}</p>}
          <main key={rel} className="pa-main" aria-label={pageWord}>
            {showHead && (
              <div className="pa-page-head" data-page={isHome ? 'home' : pageId}>
                <h1 className={`pa-page-title${isHome ? ' pa-hello' : ''}`}>{pageTitle}</h1>
                {pageLine && <p className={`pa-page-line${isHome ? ' pa-status' : ''}`}>{pageLine}</p>}
              </div>
            )}
            {readOnly ? <div className="pa-screen">{body}</div> : <Reveal className="pa-screen">{body}</Reveal>}
          </main>
        </div>
        <TabBar tabs={tabs.length >= 2 ? tabs : []} activeId={tab} counts={{}} countsLoading={false} onGo={(id) => go(tabs.find(t => t.id === id)?.path || '/')} hidden={focused || wide}
          fab={<Fab label="Message Rob" icon="MessageCircle01" className="pa-fab pa-msg" onClick={() => openSheet('message')} />} />
        <Sheets sheet={sheet} onClose={closeSheet} />
        <style>{uiStyles + edgeBackStyles + tabBarStyles + portalStyles + tipStyles + switcherStyles + homeStyles + pagesStyles}</style>
      </div>
    </PortalCtx.Provider>
  );
}
