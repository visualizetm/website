import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uiStyles, Button, ErrorState, SegmentedControl, Select, SkeletonBlock } from '../ui';
import { COPY } from '../shared/copy';
import { ADMIN_HOME } from '../lib/adminPaths';
import { PORTAL_TABS } from '../lib/portalApp';
import { BUILD, previewGet } from './previewApi';
import { layoutTabs } from '../shared/portalCards';
import { matchPortal, PORTAL_SUBPATHS } from './portal/routes';
import { cleanPlay } from './open';

/* Rob's frame page (preview exact job, docs/PREVIEW-EXACT-DECISIONS.md, contracts 1 to 4): /preview/portal/:id[/b/:biz][/<tab>]
 * on the admin host. The CRM's look, dark, a bar of controls (Device, Portal, Tab, Reload, Build and Read at) over her app in an
 * iframe at the device's exact size, which loads the same preview path with ?bare=1 (Preview.jsx's bare route: only her app).
 * When the window is narrower than the device the iframe is scaled with a CSS transform only, and the bar says Shown at n%.
 * The frame reads the account once (no-store) for her name, the Main portal's businesses and the tabs of the portal on view;
 * it never posts anything. The controls live in the URL (?device=&biz=&tab=, history.replaceState); an old link with none of
 * them opens Phone with the path's business and tab. Inside the iframe she navigates by her own paths and the bare route tells
 * this page where she went (a same origin message), so the Portal and Tab controls follow her. Welcome plays one of the hellos
 * over her Home (?play= on the iframe's own address, never on this page's): it is a press and not a setting, so it goes back to
 * its first line and the same one can be played again. */
const P = COPY.clientApp.preview;
/* Copy this page needs that copy.js does not have yet (Rob's words). */
const FAILED_TITLE = 'The preview did not load';
const FAILED_LINE = 'Check the connection and try again.';
const OPEN_CRM = 'Open the CRM';
const READY_MS = 8000; // how long a load may take before the stage says the preview could not load

export const DEVICES = { phone: { w: 390, h: 844 }, tablet: { w: 768, h: 1024 }, computer: { w: 1440, h: 900 } };
const DEVICE_IDS = Object.keys(DEVICES);
const PLAY_OPTIONS = ['morning', 'afternoon', 'evening', 'first'].map(id => ({ id, label: P.plays[id] }));
const MAIN = ':main'; // the Main portal's option: a colon is never in a business id
const BIZ_ID = /^[A-Za-z0-9_-]{1,64}$/;
/* Every path her app has (src/clientapp/portal/routes.js), after the portal and /b/:biz. */
const TAB_PATH = new RegExp(`^\\/(?:${PORTAL_SUBPATHS})?$`);
/* What the Tab control offers besides her pages: the two screens Rob checks most. Any other one she opens inside joins the list by
   its own title while she is on it. */
const OVER = ['/needs', '/you'].map(id => ({ id, label: matchPortal(id).title }));
const POSTS = { id: '/posts', label: matchPortal('/posts').title };

export const cleanDevice = (v) => (DEVICE_IDS.includes(v) ? v : 'phone');
export const cleanBiz = (v) => (BIZ_ID.test(String(v || '')) ? String(v) : '');
export const cleanTab = (v) => { const t = String(v || '').replace(/(.)\/$/, '$1') || '/'; return TAB_PATH.test(t) ? t : '/'; };
/** A path her app is on inside the iframe, read back as { biz, tab } (null when it is not this client's preview). */
export function pathParts(pathname, home) {
  const p = String(pathname || '');
  if (p !== home && !p.startsWith(`${home}/`)) return null;
  let rest = p.slice(home.length);
  let biz = '';
  const m = /^\/b\/([A-Za-z0-9_-]{1,64})(?=\/|$)/.exec(rest);
  if (m) { biz = m[1]; rest = rest.slice(m[0].length); }
  return { biz, tab: cleanTab(rest || '/') };
}
/** The time a read landed, as Rob reads a clock: 3:04:05 PM. */
const clock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });

/**
 * @param {object} props
 * @param {string} props.id the client's lead id
 * @param {string} props.prefix '' on the admin host, '/admin' on localhost
 * @param {string} [props.pathBiz] the business from an old link's /b/:biz
 * @param {string} [props.pathTab] the tab from an old link's path ('' or '/project', '/t/x' ...)
 * @param {string} [props.search] the page's query string
 */
export default function PreviewFrame({ id, prefix = '', pathBiz = '', pathTab = '', search = '' }) {
  const home = `${prefix}/preview/portal/${encodeURIComponent(id)}`;
  const api = `/api/admin/client-app?view=portal&id=${encodeURIComponent(id)}`;
  const [pick, setPick] = useState(() => {
    const q = new URLSearchParams(search);
    return {
      device: cleanDevice(q.get('device')),
      biz: cleanBiz(q.has('biz') ? q.get('biz') : pathBiz),
      tab: cleanTab(q.has('tab') ? q.get('tab') : pathTab || '/'),
      play: '',
    };
  });
  const { device, biz, tab, play } = pick;
  const [nav, setNav] = useState(0); // bumps when Rob picks a portal or a tab, or reloads: the iframe loads again
  const [gen, setGen] = useState(0); // bumps on Reload and Retry: the frame reads again
  const [main, setMain] = useState({ state: 'loading', data: null, at: null });
  const [bizRead, setBizRead] = useState({ key: '', data: null });

  /* The URL follows the controls, without a new history entry and without the router re-rendering the page. */
  useEffect(() => {
    const q = new URLSearchParams();
    q.set('device', device);
    if (biz) q.set('biz', biz);
    if (tab !== '/') q.set('tab', tab);
    const url = `${home}?${q.toString()}`;
    if (`${window.location.pathname}${window.location.search}` !== url) window.history.replaceState(window.history.state, '', url);
  }, [home, device, biz, tab]);

  /* The account read: her name, the Main portal's businesses and, with no business picked, the tabs. */
  useEffect(() => {
    let live = true;
    setMain(m => (m.data ? m : { ...m, state: 'loading' }));
    previewGet(api).then((r) => {
      if (!live) return;
      if (r.ok) setMain({ state: 'ready', data: r.data, at: new Date() });
      else if (r.status === 401) setMain({ state: 'signin', data: null, at: null });
      else if (r.status === 404) setMain({ state: 'missing', data: null, at: new Date() }); // her app says it is not open, exactly as she would see it
      else setMain(m => (m.data ? m : { state: 'failed', data: null, at: null }));
    });
    return () => { live = false; };
  }, [api, gen]);
  /* A business on view: its own read, for its tabs. */
  useEffect(() => {
    if (!biz) return undefined;
    let live = true;
    previewGet(`${api}&biz=${encodeURIComponent(biz)}`).then((r) => {
      if (!live) return;
      setBizRead({ key: biz, data: r.ok ? r.data : null });
      if (r.ok) setMain(m => (m.state === 'ready' ? { ...m, at: new Date() } : m));
    });
    return () => { live = false; };
  }, [api, biz, gen]);

  const data = main.data;
  const account = data?.account || null;
  const portals = useMemo(() => {
    const list = Array.isArray(account?.businesses) ? account.businesses : [];
    if (!list.length) return null; // one business: no Portal control
    const opts = [{ id: MAIN, label: P.mainPortal }, ...list.map(b => ({ id: String(b.id), label: b.look?.short || String(b.id) }))];
    if (biz && !opts.some(o => o.id === biz)) opts.push({ id: biz, label: biz });
    return opts;
  }, [account, biz]);
  const layout = biz ? (bizRead.key === biz ? bizRead.data?.layout || null : null) : account ? data?.main?.layout || null : data?.layout || null;
  /* Posts is second when the portal on view has the planner's card, exactly as her menu draws it. */
  const cards = biz ? (bizRead.key === biz ? bizRead.data?.cards : null) : account ? null : data?.cards;
  const hasPosts = Array.isArray(cards) && cards.some(c => c && c.id === 'planner');
  const tabs = useMemo(() => {
    const [first, ...rest] = layout?.tabs?.length ? layoutTabs(layout).map(t => ({ id: t.path, label: t.label })) : PORTAL_TABS.map(t => ({ id: t.path, label: t.label }));
    const list = [first, ...(hasPosts ? [POSTS] : []), ...rest, ...OVER];
    if (list.some(t => t.id === tab)) return list;
    return [...list, { id: tab, label: matchPortal(tab).title || tab.slice(3) }];
  }, [layout, tab, hasPosts]);
  const name = data?.client?.firstName || data?.client?.business || 'Client';
  /* Portal tasks (inline forms job): on her Needs you screen, or a tab holding a tasks block, the bar links to the CRM page that picks what shows there. */
  const tasksHere = tab === '/needs' || tab === '/tasks' || (() => { const ts = Array.isArray(layout?.tabs) ? layout.tabs : []; const t = tab === '/' ? ts[0] : ts.find(x => `/t/${x.id}` === tab); return !!t && (Array.isArray(t.blocks) ? t.blocks : []).some(b => b && b.type === 'tasks'); })();
  const tasksHref = `${ADMIN_HOME === '/' ? '' : ADMIN_HOME}/clients/${encodeURIComponent(id)}/portal-tasks${biz ? `?biz=${encodeURIComponent(biz)}` : ''}`;

  const onDevice = useCallback((v) => setPick(p => ({ ...p, device: cleanDevice(v) })), []);
  const onPortal = useCallback((e) => { const v = e.target.value; setPick(p => ({ ...p, biz: v === MAIN ? '' : cleanBiz(v), tab: '/', play: '' })); setNav(n => n + 1); }, []);
  const onTab = useCallback((e) => { const v = cleanTab(e.target.value); setPick(p => ({ ...p, tab: v, play: '' })); setNav(n => n + 1); }, []);
  /* Every hello is said over the app's own Home, so it opens there. */
  const onPlay = useCallback((e) => { const v = cleanPlay(e.target.value); if (v) { setPick(p => ({ ...p, biz: '', tab: '/', play: v })); setNav(n => n + 1); } }, []);
  const reload = useCallback(() => { setPick(p => ({ ...p, play: '' })); setGen(g => g + 1); setNav(n => n + 1); }, []);

  /* Her app moved inside the iframe: the controls follow, the iframe is left where she is. */
  const frame = useRef(null);
  /* Fail loudly (preview frame fix): the bare page posts { type: 'preview-ready' } once her app is up. If no ready message
   * arrives within eight seconds of a load (a header that blocks framing, a crash) the stage says so with the bare URL to
   * open in a new tab, never a blank box. */
  const readyTimer = useRef(0);
  const [stuck, setStuck] = useState(false);
  const follow = useCallback((pathname) => {
    const parts = pathParts(pathname, home);
    if (!parts) return;
    setPick(p => (p.biz === parts.biz && p.tab === parts.tab ? p : { ...p, ...parts }));
  }, [home]);
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== window.location.origin || !frame.current || e.source !== frame.current.contentWindow) return;
      if (e.data && e.data.type === 'vz-preview-path' && typeof e.data.path === 'string') follow(e.data.path);
      if (e.data && e.data.type === 'preview-ready') { clearTimeout(readyTimer.current); setStuck(false); }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [follow]);
  const onLoad = useCallback(() => { try { follow(frame.current?.contentWindow?.location?.pathname || ''); } catch { /* not readable: the controls stay */ } }, [follow]);

  /* The iframe loads what Rob picked; it is fixed per load (nav), so her own navigation never reloads it. */
  const src = useMemo(() => `${home}${biz ? `/b/${encodeURIComponent(biz)}` : ''}${tab === '/' ? '' : tab}?bare=1${play ? `&play=${play}` : ''}`, [nav, gen]); // eslint-disable-line react-hooks/exhaustive-deps

  const framed = main.state === 'ready' || main.state === 'missing'; // the states that draw the iframe
  useEffect(() => {
    setStuck(false);
    if (!framed) return undefined;
    readyTimer.current = setTimeout(() => setStuck(true), READY_MS);
    return () => clearTimeout(readyTimer.current);
  }, [framed, nav]);

  /* Width only: the device's width against the room the stage has, never scaled up. */
  const fit = useRef(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = fit.current;
    if (!el) return undefined;
    const measure = () => setRoom(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const d = DEVICES[device];
  const scale = room > 0 ? Math.min(1, room / d.w) : 1;
  const pct = Math.floor(scale * 100);
  const boxStyle = { width: `${Math.floor(d.w * scale)}px`, height: `${Math.floor(d.h * scale)}px` };

  const loading = main.state === 'loading';
  let stage;
  if (main.state === 'signin') {
    stage = (
      <div className="pvf-state" data-state="signin">
        <ErrorState title={P.signIn} description="" />
        <Button variant="primary" href={ADMIN_HOME} icon="LinkExternal01">{OPEN_CRM}</Button>
      </div>
    );
  } else if (main.state === 'failed') {
    stage = <div className="pvf-state" data-state="failed"><ErrorState title={FAILED_TITLE} description={FAILED_LINE} onRetry={() => setGen(g => g + 1)} /></div>;
  } else if (loading) {
    stage = <div className="pvf-box" style={boxStyle} data-state="loading"><SkeletonBlock width="100%" height="100%" radius="var(--v-radius-lg)" /></div>;
  } else {
    stage = (
      <div className="pvf-box" style={boxStyle} data-device={device}>
        <iframe key={nav} ref={frame} src={src} title={P.frameTitle(name)} className="pvf-iframe" data-preview-iframe="" data-device={device} onLoad={onLoad}
          style={{ width: `${d.w}px`, height: `${d.h}px`, transform: scale < 1 ? `scale(${scale})` : undefined }} />
      </div>
    );
  }

  return (
    <div className="lay-root pvf-root" data-v-type="crm" data-v-theme="dark" data-preview-frame="" data-device={device}>
      <header className="pvf-bar" data-preview-bar="" aria-label={P.frameLabel}>
        <h1 className="pvf-title">{P.frameLabel}{data?.client ? <span className="pvf-name">{name}</span> : null}</h1>
        <div className="pvf-controls">
          <div className="pvf-field pvf-field--device">
            <span className="v-field-label" aria-hidden="true">{P.device}</span>
            <SegmentedControl label={P.device} value={device} onChange={onDevice} size="sm" options={DEVICE_IDS.map(k => ({ id: k, label: P.devices[k] }))} className="pvf-seg" />
          </div>
          {loading ? (
            <SkeletonBlock width="160px" height="44px" radius="var(--v-radius-md)" className="pvf-skel" />
          ) : portals ? (
            <Select label={P.portal} value={biz || MAIN} onChange={onPortal} options={portals} className="pvf-field pvf-field--select" data-control="portal" />
          ) : null}
          {loading ? (
            <SkeletonBlock width="160px" height="44px" radius="var(--v-radius-md)" className="pvf-skel" />
          ) : (
            <Select label={P.tab} value={tab} onChange={onTab} options={tabs} className="pvf-field pvf-field--select" data-control="tab" />
          )}
          {loading ? (
            <SkeletonBlock width="160px" height="44px" radius="var(--v-radius-md)" className="pvf-skel" />
          ) : (
            <Select label={P.play} value="" placeholder={P.playPick} onChange={onPlay} options={PLAY_OPTIONS} className="pvf-field pvf-field--select" data-control="welcome" />
          )}
          <Button variant="secondary" icon="RefreshCw01" onClick={reload} className="pvf-reload" data-control="reload">{P.reload}</Button>
          {tasksHere && !loading && <Button variant="ghost" icon="CheckDone01" href={tasksHref} className="pvf-tasks" data-control="portal-tasks">{COPY.portalTasks.changeWhat}</Button>}
        </div>
        <div className="pvf-meta">
          <p className="pvf-tag" data-build="">{P.build} <code className="pvf-code">{BUILD}</code></p>
          {main.at && <p className="pvf-tag" data-read-at="">{P.readAt(clock(main.at))}</p>}
          {scale < 1 && <p className="pvf-tag" data-shown-at="" role="status">{P.shownAt(pct)}</p>}
        </div>
      </header>
      <main className="pvf-stage" aria-label={P.frameTitle(name)}>
        {stuck && framed ? (
          <p className="pvf-stuck" role="alert" data-preview-stuck="">{P.stuck} <a href={src} target="_blank" rel="noopener noreferrer">{P.openTab}</a></p>
        ) : null}
        <div className="pvf-fit" ref={fit}>{stage}</div>
      </main>
      <style>{uiStyles + frameStyles}</style>
    </div>
  );
}

const frameStyles = `
  html, body { background: var(--v-ground); }
  .pvf-root { min-height: 100vh; min-height: 100dvh; width: 100%; max-width: 100%; overflow-x: clip; background: var(--v-ground); color: var(--v-text); font-family: var(--v-font-body); }
  .pvf-bar { position: relative; display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--v-space-3) var(--v-space-4); padding: var(--v-space-3); background: var(--v-bar); border-bottom: 1px solid var(--v-border); }
  .pvf-title { display: flex; flex-direction: column; justify-content: center; gap: var(--v-space-1); min-height: var(--v-tap); margin: 0; font-size: var(--v-text-md); font-weight: var(--v-weight-bold); line-height: 1.2; color: var(--v-text); }
  .pvf-name { font-size: var(--v-text-sm); font-weight: var(--v-weight-medium); color: var(--v-text-2); overflow-wrap: anywhere; }
  .pvf-controls { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--v-space-3); min-width: 0; max-width: 100%; }
  .pvf-field { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; max-width: 100%; }
  .pvf-field--select { flex: 1 1 160px; min-width: 140px; max-width: 280px; }
  .pvf-seg { max-width: 100%; }
  .pvf-skel { flex: 0 1 160px; }
  .pvf-reload { flex: 0 0 auto; }
  .pvf-meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2) var(--v-space-3); min-height: var(--v-tap); margin-left: auto; }
  .pvf-tag { margin: 0; font-size: var(--v-text-xs); color: var(--v-text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pvf-code { font-family: inherit; font-weight: var(--v-weight-semibold); color: var(--v-text); padding: 0 var(--v-space-1); border-radius: var(--v-radius-sm); background: var(--v-surface-2); }
  .pvf-stage { display: block; padding: var(--v-space-4) var(--v-space-3) var(--v-space-8); min-width: 0; }
  .pvf-stuck { margin: 0 auto var(--v-space-3); max-width: 40rem; text-align: center; font-size: var(--v-text-md); color: var(--v-text); }
  .pvf-stuck a { color: var(--v-text); text-decoration: underline; display: inline-flex; align-items: center; min-height: 44px; }
  .pvf-fit { width: 100%; min-width: 0; display: flex; justify-content: center; }
  .pvf-box { position: relative; flex: 0 0 auto; overflow: hidden; border: 1px solid var(--v-border-strong); border-radius: var(--v-radius-lg); background: var(--v-ground); box-shadow: var(--v-shadow-1); }
  .pvf-iframe { position: absolute; top: 0; left: 0; display: block; max-width: none; max-height: none; border: 0; background: var(--v-ground); transform-origin: 0 0; }
  .pvf-state { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-3); width: 100%; max-width: 520px; }
  @media (max-width: 480px) {
    .pvf-field--select { flex-basis: 100%; max-width: none; }
    .pvf-meta { margin-left: 0; }
  }
`;
