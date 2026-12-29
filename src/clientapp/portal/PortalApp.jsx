import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ToastProvider, useToast, Button, Fab, IconButton, ErrorBoundary, ErrorState, Card, EmptyState, Reveal, Sheet, Spinner, useMediaQuery } from '../../ui';
import { appUiStyles } from '../../ui/appStyles';
import TabBar, { tabBarStyles } from '../../shell/TabBar';
import { useEdgeBack, edgeBackStyles } from '../../shell/useEdgeBack';
import { useHead } from '../../marketing/useHead';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { needsLine } from '../../shared/portalNeeds';
import { layoutTabs } from '../../shared/portalCards';
import { PORTAL_TABS, cardsByTab, brandPrimary, offlineLine, greetingOf, initialsOf, PAGE_LINES, crumbOf, needsCountOf } from '../../lib/portalApp';
import { memo, forget } from '../memory';
import { matchPortal, cleanRel, YOU_SCREENS } from './routes';
import { BarSlotCtx } from './ScreenBar';
import { PortalCtx, ScreenSkeleton, usePullRefresh, PULL_COMMIT, YouButton, countIcon } from './parts';
import Side from './Side';
import Switcher from './Switcher';
import { portalStyles } from './portal.styles';
import { switcherStyles } from './switcher.styles';
import { homeStyles } from './home.styles';
import { pagesStyles } from './pages.styles';
import Home from './Home';
import { tipStyles } from './Tip';
import { previewVerbKey } from '../previewApi';
import { answerPractice, isPractice } from '../tour/practice';
import { useTour } from '../tour/useTour';
import { PracticeTask, TourBar, tourStyles } from '../tour/Tour';

/* The client portal as an app: the one shell every page of it sits in (docs/portal-approved/SPEC.md, docs/PORTAL-DESIGN.md). Dark
 * only, the CRM's look and type (--v-* tokens under this .lay-root with data-v-type="crm"), Rob in the first person.
 *
 *   Pages            Home, Posts, Project, Money, Files, or the pages Rob built with Posts second. The CRM's floating glass pill
 *                    (src/shell/TabBar.jsx) on a phone, the side menu (Side.jsx) on a computer. One page and no Posts: no pill,
 *                    Message Rob alone.
 *   Focused screens  whatever opens over a page (Needs you, an approval, a post, a form, You and what is under it): Back and a
 *                    title, no menu, and a bar at the bottom when the screen has one (ScreenBar.jsx draws it in this shell's slot).
 *   Message Rob      the kit's round red Fab beside the pill, on every page; in the side menu on a computer.
 *
 * Which path is which is one table, routes.js, and which component draws it is SCREENS below: a new screen is a row in each.
 *
 * One read feeds every screen: GET `api` (the client's door /api/portal, or Rob's preview read) answers { client, cards, needs } and
 * src/lib/portalApp.js groups the cards the registry resolved; nothing here decides what a client may see. Every write goes
 * through `post` to the same door, and a 401 empties what is remembered and sends the device back to Sign in. Rob's preview
 * (readOnly, docs/PREVIEW-EXACT-DECISIONS.md) draws exactly her screens, every control, the sheets and the Fab, and stamps nothing:
 * there `post` never touches the network, shows the preview toast and answers { preview: true }, every caller returns quietly on
 * it, and every read is fresh (no door cache). The sheets (Message Rob, Ask for a change, Book a call, Pay) are sheets, never
 * entries in the back stack.
 *
 * The portal builder (docs/PORTAL-DESIGN.md "The builder"): when the read carries a layout (Rob built this portal) or an account
 * (the Main portal, two or more businesses), the pages are that layout's tabs of blocks: the first at the root, the rest at
 * /t/:id. Posts is this app's own page beside them, never one of his four. A business opens at /b/:id (base) with its 4px colour
 * strip and, when there is a Main portal (`hasMain`), the business switcher; `root` is the app's own root, for the Main portal and
 * the other businesses.
 *
 * The page frame: on a page, the top bar (on a computer the 64px bar with the breadcrumb, the alerts bell and her avatar; under
 * 1024 the switcher and her avatar), then the page's one h1 (Home's greeting, else the page's name) and one plain line under it.
 * On a computer the 64px bar stays over a focused screen too, and Back sits over its title in a 640px column. */
const C = COPY.clientApp.portal;
const SW = COPY.clientApp.switcher;
const SD = COPY.clientApp.side;
const S = COPY.clientApp.screens;
const PV = COPY.clientApp.preview;
/** Reads her app makes through the door's POST: in Rob's preview they answer { preview: true } with no toast. */
const SILENT = new Set(['form_get', 'share_view_pin']);
const LAST = memo('portal'); // the last answer per door, in memory: a repeat visit paints at once and reads again (never in Rob's preview)
const LAST_AT = memo('portal-at'); // when that answer was read, for the offline line
/** The Main portal's door for a business read (?biz= dropped): the account's businesses for the sidebar. */
const mainApiOf = (api) => api.replace(/([?&])biz=[^&]*&?/, '$1').replace(/[?&]$/, '');
/** Her tasks read beside the door's (portal asks job): ?view=tasks on her door, view=tasks on Rob's preview read; biz carried. */
export const tasksApiOf = (api) => (/[?&]view=portal(&|$)/.test(api) ? api.replace(/([?&])view=portal(&|$)/, '$1view=tasks$2') : `${api}${api.includes('?') ? '&' : '?'}view=tasks`);

/** Rob's preview reads the planner through his own read; a client through the planner's door, the business named the same way. */
const plannerApiOf = (api, bizId, readOnly) => (readOnly ? api.replace(/([?&])view=portal(&|$)/, '$1view=planner$2') : `/api/planner${bizId ? `?biz=${encodeURIComponent(bizId)}` : ''}`);
/** What follows the finger on the edge swipe back: the page's column, and a screen's own bar with it (src/shell/useEdgeBack.js). */
const FRAME = { col: '.pa-root', content: '.pa-col', along: '.pa-bar-slot' };

/* Every screen by the name routes.js gives it. Only Home comes with the shell, so the first open waits for nothing else; every other
 * page, what opens over a page, the pages Rob built and the sheets are each a chunk of their own (docs/PORTAL-NEXT-PLAN-OPENING.md). */
const PAGES = { project: lazy(() => import('./Project.jsx')), money: lazy(() => import('./Money.jsx')), files: lazy(() => import('./Files.jsx')) };
const Blocks = lazy(() => import('./blocks.jsx'));
const Sheets = lazy(() => import('./sheets.jsx'));
const Posts = lazy(() => import('../posts/index.jsx'));
const SCREENS = {
  form: lazy(() => import('../forms/FormScreen.jsx')), you: lazy(() => import('./You.jsx')),
  posts: Posts, 'posts-review': Posts, post: Posts, 'posts-ideas': Posts,
  needs: lazy(() => import('./screens/Needs.jsx')), approve: lazy(() => import('./screens/Approve.jsx')), task: lazy(() => import('./screens/Task.jsx')),
  ask: lazy(() => import('./screens/Ask.jsx')), call: lazy(() => import('./screens/Call.jsx')), updates: lazy(() => import('./screens/Updates.jsx')),
  alerts: lazy(() => import('./screens/Alerts.jsx')), prints: lazy(() => import('./screens/Prints.jsx')), refer: lazy(() => import('./screens/Refer.jsx')),
  review: lazy(() => import('./screens/Review.jsx')), settings: lazy(() => import('./screens/Settings.jsx')),
  'posts-practice': Posts, 'tour-end': lazy(() => import('../tour/TourEnd.jsx')),
};
/** A screen that did not load, or broke, says so in its own place; the menu and Back stay. Try again loads the page again, which is
 *  the only way to ask for a chunk that failed. */
const broken = () => <ErrorState title={C.failed} description={C.failedLine} onRetry={() => window.location.reload()} className="pa-error" />;

/** The same for the sheets: the one they asked for says it did not load, over the page they are on. */
const SheetFailed = ({ open, onClose }) => (
  <Sheet open={open} onClose={onClose} title={C.failed} className="pa-sheet">
    <p className="pa-line">{C.failedLine}</p>
    <Button size="lg" full onClick={() => window.location.reload()}>{COPY.clientApp.now.tryAgain}</Button>
  </Sheet>
);

export default function PortalApp(props) {
  return <ToastProvider max={1}><Portal {...props} /></ToastProvider>;
}

function Portal({ api = '/api/portal', base = '', root = base, hasMain = false, readOnly = false, onSignIn, settingsPath = '', onSignedOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const navType = useNavigationType();
  const rel = location.pathname.slice(base.length) || '/';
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
  const groups = useMemo(() => cardsByTab(data?.cards), [data]);
  /* Posts is a page while this business's planner is on (its card is in the read); never on All businesses. */
  const planner = (!data?.account && groups.byId.planner) || null;
  const waiting = Array.isArray(planner?.waiting) ? planner.waiting.length : Math.max(0, Number(planner?.waiting ?? planner?.needYou) || 0);
  const tabs = useMemo(() => {
    const own = layout ? layoutTabs(layout) : PORTAL_TABS;
    return planner ? [own[0], { id: 'posts', label: 'Posts', icon: 'Calendar', path: '/posts', count: waiting, say: waiting ? SD.postsWaiting(waiting) : 'Posts' }, ...own.slice(1)] : own;
  }, [layout, planner, waiting]);
  /* The path, read against the table. A Posts path with no planner behind it shows the first page, like any path nobody has. */
  const asked = matchPortal(rel, { layout });
  const route = data && asked.page === 'posts' && !planner ? matchPortal('/', { layout }) : asked;
  const focused = route.focused;
  const tab = tabs.some(t => t.id === route.page) ? route.page : route.page === 'posts' && !data ? 'posts' : tabs[0].id;
  const lTab = layout ? layout.tabs.find(t => t.id === tab) || layout.tabs[0] : null;
  const atYou = YOU_SCREENS.includes(route.screen);
  /* All businesses has no Posts of its own: the path opens the person's own business, the first one the account lists (decision 67). */
  const postsAt = data?.account && asked.page === 'posts' ? data.account.businesses?.[0]?.id || '' : '';
  useEffect(() => { if (postsAt) navigate(`${root}/b/${postsAt}${rel}`, { replace: true, state: location.state }); }, [postsAt, navigate, root, rel, location.state]);
  useEffect(() => { if (route.replace) navigate(`${base}${route.replace}`, { replace: true, state: location.state }); }, [route.replace, navigate, base, location.state]);
  /* A screen opened by a tap starts at its top; the browser puts the scroll back itself on a Back. */
  useLayoutEffect(() => { if (navType !== 'POP') window.scrollTo(0, 0); }, [location.key, navType]);
  useEffect(() => { if (navType === 'POP') setSheet(null); }, [location.key, navType]); // Back leaves a page with the sheet that was open on it

  /* The control they pressed left with its page: focus goes to the new page, so a screen reader says where they are and Tab starts there.
     A screen that puts the focus somewhere itself has done it by now. */
  const was = useRef(rel);
  useEffect(() => {
    if (was.current === rel) return;
    was.current = rel;
    if (!document.activeElement || document.activeElement === document.body) document.querySelector('.pa-main')?.focus({ preventScroll: true });
  }, [rel]);

  /* The session is gone (a 401 from any read or write): nothing this person read stays in memory, then Sign in. */
  const signedOff = useCallback(() => { forget(); if (onSignIn) onSignIn(); else setState('expired'); }, [onSignIn]);
  /* A payment landed since their last visit: thank them as the answer that says so arrives, never from the kept copy on the way
     back (the server moved its stamp on this read, so it says it once). When they paid from the Pay sheet, its Done screen says it. */
  const thank = useCallback((d) => { if (d?.paid && !memo('paid').get('ready')) toast.success(C.paidThanks); }, [toast]);
  useEffect(() => {
    let live = true;
    const had = readOnly ? undefined : LAST.get(api);
    fetch(api, { cache: 'no-store', credentials: 'same-origin' })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 401) { signedOff(); return; }
        if (r.status === 404) { LAST.delete(api); setState('expired'); return; }
        if (!r.ok) { if (!had) setState('failed'); return; }
        const d = await r.json(); if (!live) return; if (!readOnly) LAST.set(api, d); LAST_AT.set(api, new Date().toISOString()); setData(d); setState('ready'); thank(d);
      })
      .catch(() => { if (live && !had) setState('failed'); });
    return () => { live = false; };
  }, [api, gen, signedOff, thank, readOnly]);

  const go = useCallback((to, { replace = false } = {}) => navigate(`${base}${to === '/' ? (base ? '' : '/') : to}` || '/', { replace, state: replace ? null : { pa: true } }), [navigate, base]);
  /** Out of this portal to another place in the app: the Main portal ('/') or another business ('/b/:id'). A step of the walkthrough
   *  travels in the entry it opens (`tour`), and only there. */
  const goApp = useCallback((to, { replace = false, tour: step = '' } = {}) => {
    const keep = { ...(replace ? {} : { pa: true }), ...(step ? { tour: step } : {}) };
    navigate(`${root}${to === '/' ? (root ? '' : '/') : to}` || '/', { replace, state: replace && !step ? null : keep });
  }, [navigate, root]);
  const parent = route.parent;
  const back = useCallback(() => { if (location.state?.pa && window.history.length > 1) navigate(-1); else go(parent || '/', { replace: true }); }, [location.state, navigate, go, parent]);
  useEdgeBack({ enabled: focused, onBack: back, idx: 0, locKey: location.key, frame: FRAME });
  /* Escape on a computer is the same Back, on a focused screen with no sheet open. */
  useEffect(() => { if (!focused || sheet) return undefined; const k = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [focused, sheet, back]);

  const reload = useCallback(() => setGen(g => g + 1), []);
  const [pulls, setPulls] = useState(0); // pulls to refresh, for a page that reads a door of its own (Posts)
  /** Rob's preview: the toast a write control shows there (verb from previewVerbKey's keys), naming her by first name. */
  const first = data?.client?.firstName || '';
  const inert = useCallback((verb) => { toast.info(PV.toast(first, PV.verbs[verb] || PV.verbs.send)); }, [toast, first]);
  /** One write to the door: { ok, status, data }. A 401 is the session gone. In Rob's preview it never touches the network: the
   *  preview toast, and { preview: true } for the caller to return quietly on. A read made through the door's POST (form_get,
   *  share_view_pin) answers the same with no toast. */
  const post = useCallback(async (body) => {
    const mine = answerPractice(body); if (mine) return mine; // the walkthrough's practice is answered here and never leaves the browser
    if (readOnly) {
      if (!SILENT.has(String(body?.action || ''))) inert(previewVerbKey(body?.action));
      return { ok: false, status: 0, data: {}, preview: true };
    }
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: body?.action === 'tour' });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { signedOff(); return { ok: false, status: 401, data: d }; }
      return { ok: r.ok, status: r.status, data: d };
    } catch { return { ok: false, status: 0, data: {} }; }
  }, [api, readOnly, signedOff, inert]);
  /* The walkthrough says whether the sheet opened this moment is its practice one; opened any other way it is real. */
  const tourRef = useRef(null);
  const openSheet = useCallback((kind, opts = {}) => setSheet({ kind, ...opts, practice: !!tourRef.current?.opens(kind, opts) }), []);
  const closeSheet = useCallback(() => setSheet(null), []);

  /* Her tasks (portal asks job): their own read, so the door's answer keeps its exact keys; merged into the data every screen reads.
     Not on the Main portal (its tasks live in each business). A custom layout's tasks block already carries them. */
  const [tasks, setTasks] = useState(null);
  const [tasksState, setTasksState] = useState('loading');
  const wantTasks = state === 'ready' && !!data && !data.account;
  useEffect(() => {
    if (!wantTasks) return undefined;
    let live = true;
    fetch(tasksApiOf(api), { cache: 'no-store', credentials: 'same-origin' }).then(r => { if (r.status === 401 && live) signedOff(); return r.ok ? r.json() : null; }).then(d => { if (!live) return; if (d?.tasks) { setTasks(d.tasks); setTasksState('ready'); } else setTasksState('failed'); }).catch(() => { if (live) setTasksState('failed'); });
    return () => { live = false; };
  }, [api, gen, wantTasks, signedOff]);
  const view = useMemo(() => (data && tasks && !data.account ? { ...data, tasks } : data), [data, tasks]);
  /* What waits on them: the door's one list when it sends one (src/shared/portalNeeds.js), else counted from the cards. */
  const needs = data?.account ? data.account.needs : data?.needs;
  const needsN = Array.isArray(needs) ? needs.length : needsCountOf(data, groups.byId);
  const counts = useMemo(() => ({ needs: needsN, posts: waiting }), [needsN, waiting]);
  const bizId = (/\/b\/([A-Za-z0-9_-]{1,64})/.exec(base) || [])[1] || '';
  const plannerApi = plannerApiOf(api, bizId, readOnly);
  const wide = useMediaQuery('(min-width: 1024px)');
  /* A screen says its own title ("1 of 3") and, where the page has one, its plain line: setTitle(title, line). Both go when the
     path does, and a title said alone leaves the line as it was. */
  const [said, setSaid] = useState({ rel: '', title: '', line: '' });
  const relRef = useRef(rel); relRef.current = rel;
  const setTitle = useCallback((title, line) => setSaid((s) => {
    const was = s.rel === relRef.current ? s : { rel: relRef.current, title: '', line: '' };
    const next = { ...was, title: String(title || ''), line: line === undefined ? was.line : String(line || '') };
    return was === s && next.title === s.title && next.line === s.line ? s : next;
  }), []);
  const ctx = useMemo(() => ({ api, plannerApi, bizId, data: view, door: data, client: data?.client || {}, groups, byId: groups.byId, needs: Array.isArray(needs) ? needs : null, counts, readOnly, inert: readOnly ? inert : null, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, wide, pulls, screen: route.screen, setTitle, ready: state === 'ready' && !!data }),
    [api, plannerApi, bizId, view, data, groups, needs, counts, readOnly, inert, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, wide, pulls, route.screen, setTitle, state]);

  /* The walkthrough (src/clientapp/tour/): it joins what every screen reads. `showAround` starts it again from You. */
  const tour = useTour({ data, state, route, rel, tab, tabs, layout, bizId, readOnly, wide, location, api, post, goApp, reload, toast });
  tourRef.current = tour;
  const shared = useMemo(() => ({ ...ctx, tour, showAround: tour.replay }), [ctx, tour]);

  /* A computer (1024 and up): the sidebar replaces the pill and the Fab, and a business shows the account's other businesses.
     A business read does not carry them, so the Main portal's read is used (the one already in memory, else one read). */
  const mainApi = hasMain ? mainApiOf(api) : '';
  const [acct, setAcct] = useState(() => (mainApi ? cached(mainApi)?.account || null : null));
  /* The switcher lists the account's businesses at every width (the side menu on a computer, the sheet on a phone), so a business
     page reads the Main portal's door once whatever the width: the same read a computer always made. */
  const [acctTry, setAcctTry] = useState(0);
  useEffect(() => {
    if (!mainApi || acct) return undefined;
    let live = true;
    fetch(mainApi, { cache: 'no-store', credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(d => { if (live && d?.account) { if (!readOnly) LAST.set(mainApi, d); setAcct(d.account); thank(d); } }).catch(() => {});
    return () => { live = false; };
  }, [mainApi, acct, readOnly, acctTry, thank]);
  /* Opening the switcher before that read landed (or after it failed) asks once more; the menu still offers All businesses and the
     place she is on meanwhile, so it is never a dead end. */
  const retryAcct = useCallback(() => { if (mainApi && !acct) setAcctTry(n => n + 1); }, [mainApi, acct]);
  const account = data?.account || acct;
  /* The business colour drives the strip, the badge, the current tab and steps; the primary button only when white reads on it. */
  const brand = look?.color || '';
  const primary = brandPrimary(brand);
  /* Pull to refresh on every page of the menu, in Rob's preview too (it only reads again). */
  const atHome = !focused && tab === tabs[0].id;
  const pull = usePullRefresh(!focused && state === 'ready', () => { reload(); setPulls(n => n + 1); });
  /* The bar at the bottom of a focused screen: under the page on a phone, stuck under the column on a computer. Its height goes on
     the root, so the page's last line and a message stay clear of it whatever the bar holds. */
  const [slot, setSlot] = useState(null);
  useEffect(() => {
    const at = slot?.closest('.pa-root');
    if (!at) return undefined;
    const set = () => at.style.setProperty('--pa-bar-h', `${Math.round(slot.offsetHeight)}px`);
    set();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set);
    ro?.observe(slot);
    return () => { ro?.disconnect(); at.style.removeProperty('--pa-bar-h'); };
  }, [slot]);

  /* The place (the switcher, the breadcrumb, the page title): All businesses on the Main portal, else the business (its look; a
     single business with no look reads the client's own name, logo and colour, as its mark always has). */
  const atMain = !!data?.account;
  const multi = atMain || hasMain;
  const client = data?.client || {};
  const placeName = atMain ? SW.all : look?.short || client.business || 'Your portal';
  const place = atMain ? { all: true, name: placeName }
    : { name: placeName, look: look || { short: placeName, initials: initialsOf(client.business), color: client.brandHex || '', logo: client.logoUrl || '' } };
  const current = atMain ? 'all' : bizId;
  /* The page: Home on the first page of any portal, else the page's own name; its one plain line is Home's count, what waits on
     Posts, or PAGE_LINES (Project, Money, Files), none on a page Rob named himself. */
  const mine = said.rel === rel ? said : { title: '', line: '' };
  const tabLabel = tabs.find(t => t.id === tab)?.label || route.title || 'Home';
  const pageWord = focused ? mine.title || route.title : atHome ? 'Home' : tabLabel;
  const pageTitle = atHome ? (data ? greetingOf(new Date(), client, data.account?.greet || account?.greet) : 'Home') : tabLabel;
  const pageLine = mine.line || (atHome ? (data ? needsLine(needsN) : '') : tab === 'posts' ? (waiting ? C.postsLine(waiting) : '') : Object.prototype.hasOwnProperty.call(PAGE_LINES, tab) ? PAGE_LINES[tab] : '');
  /* While Home first loads, its skeleton draws the hello's shape; every other state draws the head. */
  const showHead = !focused && !(atHome && !data && state === 'loading');
  useHead({ title: `${pageWord} | ${placeName} | Visualize.`, description: 'Everything about your work with Rob, in one place.', noindex: true });
  const Screen = SCREENS[route.screen];
  let body;
  if (state === 'expired') body = <Card className="pa-sec" data-state="expired"><EmptyState icon="Link01" title={C.expired} description={C.expiredLine} /></Card>;
  else if (state === 'failed') body = <ErrorState title={C.failed} description={C.failedLine} onRetry={() => { setState('loading'); reload(); }} className="pa-error" />;
  else if (state === 'loading' || !data) body = <ScreenSkeleton hello={atHome && cleanRel(rel) === '/'} blocks={3} />;
  else if (route.id && isPractice({ id: route.id })) body = <PracticeTask />;
  else if (!Screen && !layout && !PAGES[tab]) body = <Home />;
  else {
    const Page = PAGES[tab];
    const inner = Screen ? <Screen screen={route.screen} id={route.id} /> : layout ? <Blocks key={lTab.id} blocks={lTab.blocks} /> : <Page />;
    body = <ErrorBoundary label="the client's app" fallback={broken}><Suspense fallback={<ScreenSkeleton blocks={Screen ? 2 : 3} />}>{inner}</Suspense></ErrorBoundary>;
  }

  /* The pill draws Posts with its number on the icon; the side menu has room to put it at the row's end. */
  const pillTabs = useMemo(() => (tabs.length < 2 ? [] : tabs.map(t => (t.count ? { ...t, icon: countIcon(t.icon, t.count) } : t))), [tabs]);
  const barSlot = <div className="pa-bar-slot" ref={setSlot} />;
  const rootStyle = { ...(brand ? { '--pa-brand': brand } : {}), ...(primary ? { '--pa-primary': primary } : {}) };
  return (
    <PortalCtx.Provider value={shared}>
      <div className={`lay-root pa-root${focused ? ' is-focused' : ''}${tour.active ? ' has-coach' : ''}`} data-v-type="crm" data-v-theme="dark" data-chrome={focused ? 'focused' : 'tabs'} data-screen={route.screen} data-tab={atYou ? 'you' : tab} data-preview={readOnly ? 'true' : undefined}
        data-portal={data?.account ? 'main' : look ? 'business' : undefined} data-tabs={tabs.length < 2 ? 'one' : tabs.length > 4 ? 'five' : undefined} data-brand={brand ? 'true' : undefined} data-primary={primary ? 'brand' : 'kit'} style={rootStyle}>
        {wide && (
          <Side place={place} businesses={account?.businesses || []} current={current} multi={multi} onSwitchOpen={retryAcct} atYou={atYou} tabs={tabs} tab={tab} go={go} goApp={goApp} onMessage={() => openSheet('message')} />
        )}
        <div className={`pa-col${look && hasMain ? ' pa-col--push' : ''}`} key={base}>
          {look && <div className="pa-bizbar" aria-hidden="true" />}
          {pull > 0 && <div className="pa-pull" style={{ height: `${pull}px` }} role="status" aria-label={pull >= PULL_COMMIT * 0.5 + 16 ? 'Release to refresh' : 'Pull to refresh'}><Spinner size={20} aria-hidden="true" /></div>}
          {wide && (
            <header className="pa-desk-top">
              <nav className="pa-crumb" aria-label="Breadcrumb" data-crumb={crumbOf(placeName, pageWord)}>
                <ol className="pa-crumb-list">
                  <li className="pa-crumb-place">{placeName}</li>
                  <li className="pa-crumb-sep" aria-hidden="true">/</li>
                  <li className="pa-crumb-page" aria-current="page">{pageWord}</li>
                </ol>
              </nav>
              <div className="pa-desk-end">
                <IconButton icon="Bell01" label={SD.alerts} title={SD.alerts} tooltip={false} onClick={() => go('/alerts')} className="pa-bell" data-desk="alerts" />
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
          {focused && !wide && (
            <header className="pa-top">
              <IconButton icon="ChevronLeft" label={S.back} title={S.back} onClick={back} className="pa-back" />
              <h1 className="pa-top-title">{pageWord}</h1>
              <span className="pa-top-end" aria-hidden="true" />
            </header>
          )}
          {!online && <p className="pa-offline" role="status">{offlineLine(LAST_AT.get(api))}</p>}
          <BarSlotCtx.Provider value={focused ? slot : null}>
          <main key={route.replace || rel} className="pa-main" tabIndex={-1} aria-label={pageWord}>
            {focused && wide && (
              <div className="pa-focus-top">
                <Button variant="ghost" icon="ArrowLeft" onClick={back} className="pa-back pa-back--word">{S.back}</Button>
                <h1 className={route.own ? 'v-sr-only' : 'pa-page-title pa-focus-title'}>{pageWord}</h1>
              </div>
            )}
            {showHead && (
              <div className="pa-page-head" data-page={atHome ? 'home' : tab}>
                <h1 className={`pa-page-title${atHome ? ' pa-hello' : ''}`}>{pageTitle}</h1>
                {pageLine && <p className={`pa-page-line${atHome ? ' pa-status' : ''}`}>{pageLine}</p>}
              </div>
            )}
            {readOnly ? <div className="pa-screen">{body}</div> : <Reveal className="pa-screen">{body}</Reveal>}
          </main>
          </BarSlotCtx.Provider>
          {focused && wide && barSlot}
        </div>
        {focused && !wide && barSlot}
        <TabBar tabs={pillTabs} activeId={tab} counts={{}} countsLoading={false} onGo={(id) => go(tabs.find(t => t.id === id)?.path || '/')} hidden={focused || wide}
          fab={<Fab label="Message Rob" icon="MessageCircle01" className="pa-fab pa-msg" onClick={() => openSheet('message')} />} />
        {tour.showing && <TourBar />}
        {/* The sheets' own chunk is asked for once their portal is in, so it never holds Home up and is there by the first tap. */}
        {(data || sheet) && <ErrorBoundary label="the client's sheets" fallback={() => <SheetFailed open={!!sheet} onClose={closeSheet} />}><Suspense fallback={null}><Sheets sheet={sheet} onClose={closeSheet} /></Suspense></ErrorBoundary>}
        <style>{appUiStyles + edgeBackStyles + tabBarStyles + portalStyles + tipStyles + switcherStyles + homeStyles + pagesStyles + tourStyles}</style>
      </div>
    </PortalCtx.Provider>
  );
}
