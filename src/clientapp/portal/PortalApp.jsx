import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ToastProvider, useToast, Button, Fab, IconButton, ErrorBoundary, Card, EmptyState, Icon, Reveal, Sheet, SkeletonBlock, Spinner, useMediaQuery } from '../../ui';
import { appUiStyles } from '../../ui/appStyles';
import TabBar, { tabBarStyles } from '../../shell/TabBar';
import { useEdgeBack, edgeBackStyles } from '../../shell/useEdgeBack';
import { useHead } from '../../marketing/useHead';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { needsLine } from '../../shared/portalNeeds';
import { layoutTabs } from '../../shared/portalCards';
import { PORTAL_TABS, cardsByTab, brandPrimary, offlineLine, greetingOf, initialsOf, partKey, PAGE_LINES, welcomeLine, crumbOf, needsCountOf, countedNow, callNext, pagesOfSteps } from '../../lib/portalApp';
import { memo, forget } from '../memory';
import { askForms, keptForms } from '../forms/formsList';
import { frameOf, get, keepFrame, landed, playedAt, readOnce, useWait, waited, warm, welcome } from '../open';
import { later } from '../later';
import { matchPortal, cleanRel, YOU_SCREENS } from './routes';
import { piecesOf } from './pieces';
import { BarSlotCtx } from './ScreenBar';
import { PortalCtx, Skel, usePullRefresh, PULL_COMMIT, YouButton, countIcon } from './parts';
import Side from './Side';
import Switcher from './Switcher';
import { portalStyles } from './portal.styles';
import { switcherStyles } from './switcher.styles';
import { homeStyles } from './home.styles';
import Home from './Home';
import FirstTime from './FirstTime';
import { tipStyles } from './Tip';
import { previewVerbKey } from '../previewApi';
import { answerPractice, isPractice } from '../tour/practice';
import { useTour } from '../tour/useTour';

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
const W = COPY.clientApp.waits;
/** Reads her app makes through the door's POST: in Rob's preview they answer { preview: true } with no toast. */
const SILENT = new Set(['form_get', 'share_view_pin']);
const LAST = memo('portal'); // the last answer per door, in memory: a repeat visit paints at once and reads again (never in Rob's preview)
let begun = false; // the app has drawn a page since it was opened: from then on a page comes in, the first one is simply there
let played = false; // the welcome Rob picked in his preview has been shown on this page
const LAST_AT = memo('portal-at'); // when that answer was read, for the offline line
/** The Main portal's door for a business read (?biz= dropped): the account's businesses for the sidebar. */
const mainApiOf = (api) => api.replace(/([?&])biz=[^&]*&?/, '$1').replace(/[?&]$/, '');
/** And back: one business's door on that account. */
const bizApiOf = (main, id) => `${main}${main.includes('?') ? '&' : '?'}biz=${encodeURIComponent(id)}`;
/** Her tasks read beside the door's (portal asks job): ?view=tasks on her door, view=tasks on Rob's preview read; biz carried. */
export const tasksApiOf = (api) => (/[?&]view=portal(&|$)/.test(api) ? api.replace(/([?&])view=portal(&|$)/, '$1view=tasks$2') : `${api}${api.includes('?') ? '&' : '?'}view=tasks`);

/** Rob's preview reads the planner through his own read; a client through the planner's door, the business named the same way. */
const plannerApiOf = (api, bizId, readOnly) => (readOnly ? api.replace(/([?&])view=portal(&|$)/, '$1view=planner$2') : `/api/planner${bizId ? `?biz=${encodeURIComponent(bizId)}` : ''}`);
/** What follows the finger on the edge swipe back: the page's column, and a screen's own bar with it (src/shell/useEdgeBack.js). */
const FRAME = { col: '.pa-root', content: '.pa-col', along: '.pa-bar-slot' };

/* Every screen by the name routes.js gives it. Only Home comes with the shell, so the first open waits for nothing else; every other
 * page, what opens over a page, the pages Rob built and the sheets are each a chunk of their own (docs/PORTAL-NEXT-PLAN-OPENING.md). */
/** The look those share (pages.styles.js): each brings it along, so a page is never here before its look is, and Home never waits for it. */
const PagesLook = later(() => import('./PagesLook.jsx'));
const page = (load) => later(async () => (await Promise.all([load(), PagesLook.load()]))[0]);
const PAGES = { project: page(() => import('./Project.jsx')), money: page(() => import('./Money.jsx')), files: page(() => import('./Files.jsx')) };
const Blocks = later(() => import('./blocks.jsx'));
const Sheets = page(() => import('./sheets.jsx'));
const Posts = page(() => import('../posts/index.jsx'));
const SCREENS = {
  form: page(() => import('../forms/FormScreen.jsx')), you: page(() => import('./You.jsx')),
  posts: Posts, 'posts-review': Posts, post: Posts, 'posts-ideas': Posts,
  needs: page(() => import('./screens/Needs.jsx')), approve: page(() => import('./screens/Approve.jsx')), task: page(() => import('./screens/Task.jsx')),
  ask: page(() => import('./screens/Ask.jsx')), call: page(() => import('./screens/Call.jsx')), updates: page(() => import('./screens/Updates.jsx')),
  alerts: page(() => import('./screens/Alerts.jsx')), prints: page(() => import('./screens/Prints.jsx')), refer: page(() => import('./screens/Refer.jsx')),
  review: page(() => import('./screens/Review.jsx')), settings: page(() => import('./screens/Settings.jsx')),
  'posts-practice': Posts, 'tour-end': page(() => import('../tour/TourEnd.jsx')),
};
/** The walkthrough's look (src/clientapp/tour/Tour.jsx): a file only a client who still has it waits for. If it does not come, the app
 *  is simply without it. */
const TourLook = later(() => import('../tour/Tour.jsx'));
const Tour = (props) => <ErrorBoundary label="the walkthrough" fallback={() => null}><Suspense fallback={null}><TourLook {...props} /></Suspense></ErrorBoundary>;
/** What a page of his blocks may draw from another file (pieces.js); blocks.jsx takes them from usePortal(). */
const PIECES = { ...PAGES, tour: Tour, tasks: page(() => import('./TasksBlock.jsx')), icons: later(() => import('../icons').then(() => ({ default: () => null }))), form: page(() => import('../forms/InlineForm.jsx')), stages: page(() => import('./Project.jsx').then(m => ({ default: m.StageProgress }))) };
/** One of his pages as one part: here when its blocks and the files they draw from are. One for each page, so it is the same one again. */
const BUILT = new WeakMap();
const together = (all) => ({ here: () => all.every(p => p.here()), load: () => Promise.all(all.map(p => p.load())) });
const builtOf = (tab) => {
  if (!BUILT.has(tab)) BUILT.set(tab, together([Blocks, ...piecesOf(tab.blocks).map(n => PIECES[n])]));
  return BUILT.get(tab);
};
const tabOf = (layout, page) => layout.tabs.find(t => t.id === page) || layout.tabs[0];
/** The file a place is drawn from, or null when it came with the shell (Home). */
const partOf = (route, layout) => SCREENS[route.screen] || (layout ? builtOf(tabOf(layout, route.page)) : PAGES[route.page] || null);
/** The same for a whole path, by what the door answered, and the walkthrough's look while they have it: the first draw of all waits
 *  for it (ClientApp's `first`). */
const layoutOf = (data) => (data?.account ? data.main?.layout : data?.layout) || null;
export const fileFor = (rel, data) => { const layout = layoutOf(data); return together([partOf(matchPortal(rel.replace(/^\/b\/[^/]+/, '') || '/', { layout }), layout), data?.tour && TourLook].filter(Boolean)); };

/** What a page says when it did not load: what happened, that nothing was lost, and Try again, which keeps its place and its width
 *  while it asks (SPEC section 8). The menu and Back stay. */
function PageFailed({ onRetry, busy = false }) {
  return (
    <Card as="section" className="pa-sec pf" data-page-failed="true" style={{ padding: 'var(--v-space-4)' }}>
      <div className="pf-b" role="alert"><span className="pa-ftile" aria-hidden="true"><Icon icon="WifiOff" size={18} /></span><h2 className="nx-t">{W.failed}</h2><p className="pa-line">{W.failedLine}</p></div>
      <Button size="lg" full loading={busy} onClick={onRetry}>{COPY.clientApp.now.tryAgain}</Button>
    </Card>
  );
}
/** A screen that broke, or whose file did not come. Loading the page again is the only way to ask for a file that failed. */
const reloadPage = () => window.location.reload();
const broken = () => <PageFailed onRetry={reloadPage} />;

/* The menu before anything is known: the words this device kept, with the places every portal has; a page Rob built has its word and
   an empty icon's room, because nothing here knows where it goes yet. */
const Blank = () => <span className="pa-noicon" aria-hidden="true" />;
const POSTS_TAB = { id: 'posts', label: 'Posts', icon: 'Calendar', path: '/posts' };
const keptTabs = (frame) => (frame?.tabs?.length ? frame.tabs.map((label, i) => [...PORTAL_TABS, POSTS_TAB].find(t => t.label === label) || { id: `kept-${i}`, label, icon: Blank, path: '' }) : PORTAL_TABS.slice(0, 1));
const GO_WAIT_MS = 500; // the page they are on stays up this long while the next one's file comes
const IDLE_MS = 1500; // the other pages are asked for this long after the first one is up
const STALE_MS = 60 * 1000; // coming back to the app after this long reads again, quietly
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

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

/* known    the door has said this device is signed in. Until then nothing here reads the portal or draws a word of it: the shell comes
 *          from `frame`, what the device kept of the last open (src/clientapp/open.js), and the page shows its own shape.
 * failed   the door did not answer; onRetry asks it again.
 * play     Rob's preview only: the welcome he picked in the frame's bar (cleanPlay, src/clientapp/open.js), '' for none. */
function Portal({ api = '/api/portal', base = '', root = base, hasMain = false, readOnly = false, known = true, frame = null, failed = false, play = '', onRetry, onSignIn, settingsPath = '', onSignedOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const navType = useNavigationType();
  const rel = location.pathname.slice(base.length) || '/';
  /* Rob's preview never paints from the door cache: every read there is fresh (Reload reloads the frame). */
  const cached = (key) => (readOnly ? undefined : LAST.get(key));
  const [data, setData] = useState(() => (known ? cached(api) || (landed(api)?.ok ? landed(api).data : null) : null));
  const [state, setState] = useState(() => (data ? 'ready' : 'loading')); // loading | ready | expired | failed
  const [gen, setGen] = useState(0);
  const [sheet, setSheet] = useState(null); // { kind: 'message' | 'change' | 'pay' | 'task', ...options }
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => { const up = () => setOnline(true); const down = () => setOnline(false); window.addEventListener('online', up); window.addEventListener('offline', down); return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); }; }, []);
  /* The portal builder: a layout (Rob's, or the Main portal's) draws its own tabs of blocks; no layout is today's four tabs. */
  const layout = layoutOf(data);
  const look = data?.look || null;
  const groups = useMemo(() => cardsByTab(data?.cards), [data]);
  /* Posts is a page while this business's planner is on (its card is in the read); never on All businesses. */
  const planner = (!data?.account && groups.byId.planner) || null;
  const waiting = Array.isArray(planner?.waiting) ? planner.waiting.length : Math.max(0, Number(planner?.waiting ?? planner?.needYou) || 0);
  const putUp = (Array.isArray(data?.needs) ? data.needs : []).find(n => n?.kind === 'putup')?.count || 0; // up today, for them to post: they need them too
  const postsN = planner ? waiting + putUp : 0;
  const bizId = (/\/b\/([A-Za-z0-9_-]{1,64})/.exec(base) || [])[1] || '';
  const tabs = useMemo(() => {
    if (!data) return bizId ? PORTAL_TABS.slice(0, 1) : keptTabs(frame);
    const own = layout ? layoutTabs(layout) : PORTAL_TABS;
    return planner ? [own[0], { id: 'posts', label: 'Posts', icon: 'Calendar', path: '/posts', count: postsN, say: putUp ? SD.postsNeed(postsN) : waiting ? SD.postsWaiting(waiting) : 'Posts' }, ...own.slice(1)] : own;
  }, [data, bizId, frame, layout, planner, waiting, putUp, postsN]);
  /* The path, read against the table. A Posts path with no planner behind it shows the first page, like any path nobody has. */
  const asked = matchPortal(rel, { layout });
  const route = data && asked.page === 'posts' && !planner ? matchPortal('/', { layout }) : asked;
  const focused = route.focused;
  const opening = useRef(begun ? null : route.replace || rel); if (opening.current !== (route.replace || rel)) opening.current = null;
  useEffect(() => { begun = true; }, []);
  const tab = !data || tabs.some(t => t.id === route.page) ? route.page : tabs[0].id;
  const lTab = layout ? tabOf(layout, tab) : null;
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
  const signIn = useRef(onSignIn); signIn.current = onSignIn; // held, so a new one from outside never reads the portal again
  const signedOff = useCallback(() => { forget(); if (signIn.current) signIn.current(); else setState('expired'); }, []);
  /* A payment landed since their last visit: thank them as the answer that says so arrives, never from the kept copy on the way
     back (the server moved its stamp on this read, so it says it once). When they paid from the Pay sheet, its Done screen says it. */
  /* What they were told as they left one of their businesses for here (useGoHome): its message went with it, so it is said here. */
  useEffect(() => { const s = memo('home').get('say'); if (s) { memo('home').delete('say'); toast[s.tone](s.text); } }, [toast]);
  const thank = useCallback((d) => { if (d?.paid && !memo('paid').get('ready')) toast.success(C.paidThanks); }, [toast]);
  useEffect(() => {
    if (!known) return undefined;
    let live = true;
    const had = readOnly ? undefined : LAST.get(api);
    /* The first read is the one the page asked for before this code was here (src/clientapp/open.js); every one after it is new. */
    (gen ? get : readOnce)(api).then((r) => {
      if (!live) return;
      if (r.status === 401) { signedOff(); return; }
      if (r.status === 404) { LAST.delete(api); setState('expired'); return; }
      if (!r.ok) { if (!had) setState('failed'); return; }
      const d = r.data; if (!readOnly) LAST.set(api, d); LAST_AT.set(api, new Date().toISOString()); setData(d); setState('ready'); thank(d);
    });
    return () => { live = false; };
  }, [api, gen, known, signedOff, thank, readOnly]);

  /* A tap keeps the page they are on until the next one can be drawn, half a second at most; the newest tap wins. */
  const tap = useRef(0);
  const soon = useCallback((job, then) => {
    const mine = ++tap.current;
    if (!job) { then(); return; }
    let timer = 0;
    const late = new Promise((r) => { timer = setTimeout(() => r('late'), GO_WAIT_MS); });
    Promise.race([job.catch(() => {}), late]).then((r) => { clearTimeout(timer); if (tap.current !== mine) return; if (r === 'late') waited(GO_WAIT_MS); then(); });
  }, []);
  /* Project is one page with what they asked for in the middle of it, so it is drawn once the forms are here too: a request that came
     in after the page would push the cards under it down. Never in Rob's preview, and not on a portal he laid out himself. */
  const formsAsked = useRef(''); // the door that answered, whichever way
  const wantsForms = (at) => !!data && !readOnly && !layout && at.screen === 'project' && !keptForms(api) && formsAsked.current !== api;
  const forms = useRef(null); forms.current = { wanted: wantsForms, ask: () => askForms(api, post, data).then(() => { formsAsked.current = api; }) };
  const cameIn = useRef(false); cameIn.current = !!location.state?.pa; // a page put in the place of one they came to by a tap still goes back
  const go = useCallback((to, { replace = false } = {}) => {
    const at = matchPortal(to.split(/[?#]/)[0], { layout }); const Next = partOf(at, layout);
    const jobs = [Next && !Next.here() && Next.load(), forms.current.wanted(at) && forms.current.ask()].filter(Boolean);
    soon(jobs.length ? Promise.all(jobs) : null, () => navigate(`${base}${to === '/' ? (base ? '' : '/') : to}` || '/', { replace, state: !replace || cameIn.current ? { pa: true } : null }));
  }, [navigate, base, layout, soon]);
  /** Out of this portal to another place in the app: the Main portal ('/') or another business ('/b/:id'). A step of the walkthrough
   *  travels in the entry it opens (`tour`), and only there; it has moved on already, so it opens at once. */
  const goApp = useCallback((to, { replace = false, tour: step = '' } = {}) => {
    const keep = { ...(replace ? {} : { pa: true }), ...(step ? { tour: step } : {}) };
    const biz = (/^\/b\/([A-Za-z0-9_-]{1,64})/.exec(to) || [])[1];
    const door = readOnly ? '' : biz ? `/api/portal?biz=${encodeURIComponent(biz)}` : '/api/portal';
    soon(!replace && !step && door && door !== api && !LAST.has(door) ? warm(door) : null, () => navigate(`${root}${to === '/' ? (root ? '' : '/') : to}` || '/', { replace, state: replace && !step ? null : keep }));
  }, [navigate, root, readOnly, api, soon]);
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
     Not on the Main portal (its tasks live in each business). A custom layout's tasks block already carries them. Asked for by what
     draws them (askTasks: Needs you, a task's own screen, a Home with nothing else on it), so an ordinary open does not read them. */
  const [tasks, setTasks] = useState(null);
  const [tasksState, setTasksState] = useState('loading');
  const [tasksAsked, setTasksAsked] = useState(false);
  /* Opened right on what needs them, on a portal that has a list: asked for beside the portal, not after it. */
  const tasksEarly = known && /^(needs|task)$/.test(route.screen) && (!!bizId || (!!frame && !frame.main));
  const askTasks = useCallback(() => setTasksAsked(true), []);
  const wantTasks = data ? (tasksAsked || tasksEarly) && !data.account : tasksEarly;
  useEffect(() => {
    if (!wantTasks) return undefined;
    let live = true;
    get(tasksApiOf(api)).then((r) => {
      if (!live) return;
      if (r.status === 401) { signedOff(); return; }
      if (r.ok && r.data?.tasks) { setTasks(r.data.tasks); setTasksState('ready'); } else setTasksState('failed');
    });
    return () => { live = false; };
  }, [api, gen, wantTasks, signedOff]);
  const view = useMemo(() => (data && tasks && !data.account ? { ...data, tasks } : data), [data, tasks]);
  /* What waits on them: the door's one list when it sends one (src/shared/portalNeeds.js), else counted from the cards. */
  const needs = data?.account ? data.account.needs : data?.needs;
  const needsN = Array.isArray(needs) ? needs.length : needsCountOf(data, groups.byId);
  const counts = useMemo(() => ({ needs: needsN, posts: postsN }), [needsN, postsN]);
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
  const ctx = useMemo(() => ({ api, plannerApi, bizId, data: view, door: data, client: data?.client || {}, pieces: PIECES, groups, byId: groups.byId, needs: Array.isArray(needs) ? needs : null, counts, readOnly, inert: readOnly ? inert : null, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, askTasks, wide, pulls, screen: route.screen, setTitle, ready: state === 'ready' && !!data }),
    [api, plannerApi, bizId, view, data, groups, needs, counts, readOnly, inert, go, goApp, back, post, reload, openSheet, toast, settingsPath, onSignedOut, tasksState, askTasks, wide, pulls, route.screen, setTitle, state]);

  /* The walkthrough (src/clientapp/tour/): it joins what every screen reads. `showAround` starts it again from You. */
  const tour = useTour({ data, call: !!callNext(groups.byId.meetings), state, route, rel, tab, tabs, layout, bizId, readOnly, wide, location, api, post, goApp, reload, toast });
  tourRef.current = tour;
  const { meet, start, replay: restart } = tour;
  const replay = useCallback(async () => { await TourLook.load().catch(() => {}); await restart(); }, [restart]); // its look is here before its card is
  const shared = useMemo(() => ({ ...ctx, tour, showAround: replay }), [ctx, tour, replay]);

  /* A computer (1024 and up): the sidebar replaces the pill and the Fab, and a business shows the account's other businesses.
     A business read does not carry them, so the Main portal's read is used (the one already in memory, else one read). */
  const mainApi = hasMain ? mainApiOf(api) : '';
  const [acct, setAcct] = useState(() => (mainApi ? cached(mainApi)?.account || null : null));
  /* A phone reads it when the switcher opens, never before: nothing on the page needs it. A computer's side menu lists the businesses
     beside the page, so there it is read once the page itself is in. */
  const [acctTry, setAcctTry] = useState(0);
  const wantAcct = !!mainApi && !acct && known && (acctTry > 0 || (wide && state === 'ready'));
  useEffect(() => {
    if (!wantAcct) return undefined;
    let live = true;
    readOnce(mainApi).then((r) => { const d = r.ok ? r.data : null; if (live && d?.account) { if (!readOnly) LAST.set(mainApi, d); LAST_AT.set(mainApi, new Date().toISOString()); setAcct(d.account); thank(d); } });
    return () => { live = false; };
  }, [mainApi, wantAcct, readOnly, acctTry, thank]);
  /* The menu offers All businesses and the place they are on while that read runs (or after it failed), so it is never a dead end. */
  const retryAcct = useCallback(() => { if (mainApi && !acct) setAcctTry(n => n + 1); }, [mainApi, acct]);
  const businesses = data?.account?.businesses || countedNow(acct?.businesses, (id) => {
    const door = bizApiOf(mainApi, id);
    return LAST_AT.get(door) > LAST_AT.get(mainApi) ? (door === api ? data : LAST.get(door))?.needs : null;
  });
  const kept = !data && !bizId && !readOnly ? frame : null; // what the device kept is the account's own place, never a business's
  const seen = !data && bizId ? (acct?.businesses || []).find(b => b.id === bizId)?.look || null : null; // on their way in from All businesses
  /* The business colour drives the strip, the badge, the current tab and steps; the primary button only when white reads on it. */
  const brand = (look || seen)?.color || kept?.brand || '';
  const primary = brandPrimary(brand);
  /* Pull to refresh on every page of the menu, in Rob's preview too (it only reads again). */
  const atHome = !focused && (data ? tab === tabs[0].id : cleanRel(rel) === '/');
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
    ro?.observe(slot, { box: 'border-box' }); // its line too: with Reduce motion that starts 2px thicker for a frame, and the inside never changes
    return () => { ro?.disconnect(); at.style.removeProperty('--pa-bar-h'); };
  }, [slot]);

  /* The place (the switcher, the breadcrumb, the page title): All businesses on the Main portal, else the business (its look; a
     single business with no look reads the client's own name, logo and colour, as its mark always has). */
  const atMain = !!data?.account;
  const multi = atMain || hasMain || !!kept?.main;
  const client = data?.client || {};
  const isAll = atMain || !!kept?.main;
  const placeName = isAll ? SW.all : look?.short || client.business || (data ? 'Your portal' : seen?.short || kept?.place || '');
  const place = isAll ? { all: true, name: placeName }
    : { name: placeName, look: look || seen || (kept ? { short: kept.place, initials: kept.initials, color: kept.color, logo: '' } : { short: placeName, initials: initialsOf(client.business), color: client.brandHex || '', logo: client.logoUrl || '' }) };
  const current = atMain ? 'all' : bizId;
  /* The page: Home on the first page of any portal, else the page's own name; its one plain line is Home's count, what waits on
     Posts, or PAGE_LINES (Project, Money, Files), none on a page Rob named himself. */
  const mine = said.rel === rel ? said : { title: '', line: '' };
  const tabLabel = tabs.find(t => t.id === tab)?.label || route.title || (data ? 'Home' : '');
  const pageWord = focused ? mine.title || route.title : atHome ? 'Home' : tabLabel;
  /* The hello is right for the part of the day they come back in, and Rob's own words for an account are on All businesses alone. */
  const pageTitle = !atHome ? tabLabel : data ? greetingOf(playedAt(play), client, data.account?.greet) : frame?.first && !kept?.own ? greetingOf(new Date(), { firstName: frame.first }) : '';
  const pageLine = mine.line || (atHome ? (data ? data.account?.intro || needsLine(needsN) : '') : tab === 'posts' ? (waiting ? C.postsLine(waiting) : '') : Object.prototype.hasOwnProperty.call(PAGE_LINES, tab) ? PAGE_LINES[tab] : '');
  useHead({ title: [pageWord, placeName, 'Visualize.'].filter(Boolean).join(' | '), description: 'Everything about your work with Rob, in one place.', noindex: true });
  /* One wait for everything the page needs: who they are, the portal and the page's own file. */
  const Screen = SCREENS[route.screen];
  const Part = partOf(data ? { screen: route.screen, page: tab } : route, layout);
  const [lost, setLost] = useState(null); // the file that did not come
  const [, drawn] = useState(0);
  const here = !Part || Part.here();
  useEffect(() => {
    if (here) return undefined;
    let live = true;
    Part.load().then(() => { if (live) drawn(n => n + 1); }, () => { if (live) setLost(() => Part); });
    return () => { live = false; };
  }, [Part, here]);
  const asks = wantsForms(route);
  useEffect(() => {
    if (!asks) return undefined;
    let live = true;
    forms.current.ask().then(() => { if (live) drawn(n => n + 1); });
    return () => { live = false; };
  }, [asks, api]);
  const down = failed || state === 'failed' || (!!Part && lost === Part);
  const pending = state !== 'expired' && !down && (!known || !data || state === 'loading' || !here || asks);
  const phase = useWait(pending, api);
  const wasDown = useRef(false); // Try again keeps the card up while it asks, until there is something better to show
  if (down) wasDown.current = true; else if (phase !== 'quiet') wasDown.current = false;
  const again = () => {
    if (failed || !known) onRetry?.();
    else if (state === 'failed') { setState('loading'); reload(); } else reloadPage();
  };
  /* They walked in here by themselves, so what they finish now ends on this business's Home, not on All businesses. */
  useEffect(() => { if (data && !data.account && atHome) memo('home').delete('from'); }, [data, atHome]);
  let body;
  if (state === 'expired') body = bizId
    ? <Card className="pa-sec" data-state="hidden"><EmptyState icon="InfoCircle" title={C.hidden} description={C.hiddenLine} action={{ label: COPY.clientApp.now.backHome, onClick: () => goApp('/', { replace: true }) }} /></Card>
    : <Card className="pa-sec" data-state="expired"><EmptyState icon="Link01" title={C.expired} description={C.expiredLine} /></Card>;
  else if (down || phase === 'late' || (pending && wasDown.current)) body = <PageFailed onRetry={phase === 'late' ? reloadPage : again} busy={!down && phase !== 'late'} />;
  else if (phase === 'quiet') body = null; // nothing new for half a second
  else if (phase !== 'done') body = <Skel shape={atHome ? 'home' : tab === 'posts' && !focused ? 'posts' : 'rows'} slow={phase === 'slow'} />;
  else if (route.id && isPractice({ id: route.id })) body = <Tour part="task" />;
  else if (!Part) body = <Home />;
  else {
    const inner = Screen ? <Screen screen={route.screen} id={route.id} /> : layout ? <Blocks key={lTab.id} blocks={lTab.blocks} /> : <Part />;
    body = <ErrorBoundary label="the client's app" fallback={broken}><Suspense fallback={<Skel shape="rows" />}>{inner}</Suspense></ErrorBoundary>;
  }

  /* What this device may keep for the next open, from the account's own place and never from a business inside it. Not before the
     first welcome has been answered: that screen comes before any other. Once for each answer of the door, so a tab that only draws
     again never puts back what Sign out in another one cleared. */
  const notWelcomed = !!data?.tour && !data.tour.started && !tour.met;
  const keep = known && !readOnly && state === 'ready' && !!data && !bizId && !notWelcomed;
  const wrote = useRef(null);
  useEffect(() => {
    if (!keep || wrote.current === data) return;
    wrote.current = data;
    keepFrame(frameOf({ first: client.firstName || client.business, place: placeName, initials: place.look?.initials, color: place.look?.color, brand, main: atMain, own: !!data.account?.greet, tabs }));
  });
  /* The welcome in front of Home (src/clientapp/open.js): the same hello, its one line once the answer is in, and free to go as soon
     as there is something to read behind it. */
  const due = readOnly && !played && !!play && play !== 'first' && !!data && atHome && !bizId; // his preview has none of its own: the one he picked, once
  useLayoutEffect(() => { if (due) { played = true; welcome.show(pageTitle); drawn(n => n + 1); } }, [due, pageTitle]);
  const hello = atHome && (!readOnly || !!play) && welcome.on();
  const line = hello && data ? welcomeLine({ needs: needsN, call: groups.byId.meetings, known: state === 'ready' }) : '';
  useLayoutEffect(() => { if (hello) welcome.say({ hi: pageTitle, line }); }, [hello, pageTitle, line]);
  const standing = phase === 'done' || down || state === 'expired';
  useEffect(() => { if (hello && standing) welcome.ready(); }, [hello, standing]);
  const firstTime = (readOnly ? play === 'first' && !tour.met : notWelcomed) && !bizId && atHome && state === 'ready';
  const ended = !data?.tour; // they finished the walkthrough: only his preview welcomes them again, and then it is shown from its start
  const greeted = useCallback(async (show) => { if (!readOnly) welcome.mark(partKey()); meet(); if (show && ended) await replay(); if (show) start(); }, [readOnly, ended, meet, start, replay]);
  /* The other pages once this one is up, one after another, so a first tap has nothing to wait for. Not when they asked for less data. */
  const up = phase === 'done' && !!data && state === 'ready';
  useEffect(() => {
    if (!up || navigator.connection?.saveData) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      if (!data.account) askTasks();
      for (const P of [SCREENS.needs, planner && Posts, ...(layout ? layout.tabs.map(builtOf) : [PAGES.project, PAGES.money, PAGES.files]), SCREENS.you]) if (live && P && !P.here()) await P.load().catch(() => {});
    }, IDLE_MS);
    return () => { live = false; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the first page is up
  }, [up]);
  /* Back in the app: the hello follows the clock, a read that died while it slept is asked again, and an answer over a minute old is
     read again with the page still there. Never while they type or a sheet is open. */
  const [, setPart] = useState('');
  useEffect(() => {
    const onReturn = (e) => {
      if (document.visibilityState === 'hidden' || (e.type === 'pageshow' && !e.persisted)) return; // the page's own first show is not a return
      setPart(partKey(new Date()));
      if (!known) { if (failed) onRetry?.(); return; }
      if (typing() || sheet) return;
      if (state === 'failed') { setState('loading'); reload(); } else if (state === 'ready' && Date.now() - Date.parse(LAST_AT.get(api) || 0) > STALE_MS) reload();
    };
    document.addEventListener('visibilitychange', onReturn); window.addEventListener('pageshow', onReturn);
    return () => { document.removeEventListener('visibilitychange', onReturn); window.removeEventListener('pageshow', onReturn); };
  }, [known, failed, onRetry, api, state, sheet, reload]);

  /* The pill draws Posts with its number on the icon; the side menu has room to put it at the row's end. */
  const pillTabs = useMemo(() => (tabs.length < 2 ? [] : tabs.map(t => (t.count ? { ...t, icon: countIcon(t.icon, t.count) } : t))), [tabs]);
  const youButton = data || frame ? <YouButton client={data ? client : { firstName: frame.first }} go={go} /> : <span className="pa-you-btn pa-you-av" aria-hidden="true" />;
  const barSlot = <div className="pa-bar-slot" ref={setSlot} />;
  const rootStyle = { ...(brand ? { '--pa-brand': brand } : {}), ...(primary ? { '--pa-primary': primary } : {}) };
  return (
    <PortalCtx.Provider value={shared}>
      <div className={`lay-root pa-root${focused ? ' is-focused' : ''}${tour.active ? ' has-coach' : ''}`} data-v-type="crm" data-v-theme="dark" data-chrome={focused ? 'focused' : 'tabs'} data-screen={route.screen} data-tab={atYou ? 'you' : tab} data-preview={readOnly ? 'true' : undefined}
        data-portal={data?.account ? 'main' : look ? 'business' : undefined} data-tabs={tabs.length < 2 ? 'one' : tabs.length > 4 ? 'five' : undefined} data-brand={brand ? 'true' : undefined} data-primary={primary ? 'brand' : 'kit'} style={rootStyle}>
        {wide && (
          <Side place={place} waiting={phase !== 'quiet'} businesses={businesses} current={current} multi={multi} onSwitchOpen={retryAcct} atYou={atYou} tabs={tabs} tab={tab} go={go} goApp={goApp} onMessage={() => openSheet('message')} />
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
                {youButton}
              </div>
            </header>
          )}
          {!focused && !wide && (
            <header className="pa-phone-top">
              <Switcher place={place} waiting={phase !== 'quiet'} businesses={businesses} current={current} multi={multi} onOpen={retryAcct} mode="sheet" goApp={goApp} className="pa-top-switch" />
              {youButton}
            </header>
          )}
          {focused && !wide && (
            <header className="pa-top">
              <IconButton icon="ChevronLeft" label={S.back} title={S.back} onClick={back} className="pa-back" />
              <h1 className="pa-top-title">{pageWord}</h1>
              <span className="pa-top-end" aria-hidden="true" />
            </header>
          )}
          {!online && !!data && <p className="pa-offline" role="status">{offlineLine(LAST_AT.get(api))}</p>}
          <BarSlotCtx.Provider value={focused ? slot : null}>
          <main key={route.replace || rel} className="pa-main" tabIndex={-1} aria-label={pageWord}>
            {focused && wide && (
              <div className="pa-focus-top">
                <Button variant="ghost" icon="ArrowLeft" onClick={back} className="pa-back pa-back--word">{S.back}</Button>
                <h1 className={route.own ? 'v-sr-only' : 'pa-page-title pa-focus-title'}>{pageWord}</h1>
              </div>
            )}
            {!focused && (
              <div className="pa-page-head" data-page={atHome ? 'home' : tab}>
                {pageTitle ? <h1 className={`pa-page-title${atHome ? ' pa-hello' : ''}`}>{pageTitle}</h1> : <div className="pa-page-title pa-head-wait" aria-hidden="true">{phase === 'skeleton' || phase === 'slow' ? <SkeletonBlock width="62%" height={28} /> : null}</div>}
                {pageLine && <p className={`pa-page-line${atHome ? ' pa-status' : ''}`}>{pageLine}</p>}
              </div>
            )}
            {readOnly ? <div className="pa-screen">{body}</div> : <Reveal className="pa-screen" style={opening.current ? { animation: 'none' } : undefined}>{body}</Reveal>}
          </main>
          </BarSlotCtx.Provider>
          {focused && wide && barSlot}
        </div>
        {focused && !wide && barSlot}
        <TabBar tabs={pillTabs} activeId={tab} counts={{}} countsLoading={false} onGo={(id) => { const to = tabs.find(t => t.id === id)?.path; if (to) go(to); }} hidden={focused || wide}
          fab={<Fab label="Message Rob" icon="MessageCircle01" className="pa-fab pa-msg" onClick={() => openSheet('message')} />} />
        {tour.showing && <Tour part="bar" />}
        {firstTime && <FirstTime name={client.firstName || client.business} tabs={data?.account ? pagesOfSteps(data.tour?.steps) : tabs} onGone={greeted} />}
        {/* The sheets' own chunk is asked for once their portal is in, so it never holds Home up and is there by the first tap. */}
        {(data || sheet) && <ErrorBoundary label="the client's sheets" fallback={() => <SheetFailed open={!!sheet} onClose={closeSheet} />}><Suspense fallback={null}><Sheets sheet={sheet} onClose={closeSheet} /></Suspense></ErrorBoundary>}
        {/* The kit's sheet is on the page already, from ClientApp; Rob's preview has no ClientApp round it. */}
        <style>{(readOnly ? appUiStyles : '') + edgeBackStyles + tabBarStyles + portalStyles + tipStyles + switcherStyles + homeStyles}</style>
        <ErrorBoundary label="the pages' look" fallback={() => null}><Suspense fallback={null}><PagesLook /></Suspense></ErrorBoundary>
        {(tour.showing || !!data?.tour || route.screen === 'tour-end') && <Tour part="look" />}
      </div>
    </PortalCtx.Provider>
  );
}
