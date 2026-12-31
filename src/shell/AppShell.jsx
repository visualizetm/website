import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from '../ui';
import { ShellCtx } from './ShellContext';
import Sidebar, { sidebarStyles } from './Sidebar';
import TopBar, { topBarStyles } from './TopBar';
import { useBack, navHistoryStyles } from './nav-history';
import usePushSync from '../lib/usePushSync';
import { useLocation } from 'react-router-dom';
import { chromeOf, CHROME } from './chrome';
import { useEdgeBack, edgeBackStyles } from './useEdgeBack';
import TabBar, { tabBarStyles } from './TabBar';
import ShortcutsSheet, { shortcutsSheetStyles } from './ShortcutsSheet';
import CommandBar, { commandBarStyles } from './CommandBar';
import NotificationsDrawer, { notificationsStyles } from './NotificationsDrawer';
import QuickAdd, { quickAddStyles } from './QuickAdd';
import { navById, workspaceOf, WORKSPACES, navWorkspace, tabOf, TAB_NAV } from './nav';
import { nextUpItems } from '../lib/nextAction';
import { OverviewStrip } from '../ui';
import { buildNotifications } from './notifications';
import { KEYS, readJSON, writeJSON } from './storage';
import { apiFetch } from '../shared/api';
import { buildEvents } from '../lib/events';
import { useAppearance, setThemeMode, setReduceMotion, THEME_MODES } from './appearance';
import { shellFrameStyles } from './frame.styles';
import { useToast, useOnline, Icon } from '../ui';
import { COPY } from '../shared/copy';

/**
 * AppShell: sidebar (desktop), top bar, content, tab bar (mobile), plus the
 * command bar, notifications drawer, More sheet, and quick add.
 *
 * Props
 *  activeNavId     nav.js id for the current path
 *  counts          { leads, calls, booked, orders, submissions } for badges
 *  countsLoading   true while the counts' source is loading (skeleton badges)
 *  leads           call_leads list (command bar + notifications)
 *  leadsLoading    true while it loads
 *  onRefetchLeads  async refetch used by the command bar when memory has no match
 *  hasDetail       a detail view is open (mobile shows main instead of panel)
 *  focusTask       a focused task owned by the app is up (the Today composer): a phone hides the tab bar while it is
 *  onGo(navId, preset)  navigate to a nav entry; preset is an optional filter/builder preset the screen applies
 *  onOpenLead(lead) open a record in the right screen
 *  onNewLead(preset), onNewClient(), onLogout()
 *  overlay         what floats over every screen and must outlive a route change (the sticky composer)
 *  styles          the stylesheet string to inject once
 */
export default function AppShell({
  activeNavId, counts, countsLoading, leads, leadsLoading, leadsError, onRetryLeads, onRefetchLeads, hasDetail, focusTask = false,
  onOpenSendSheet = null, drafts = null, draftsLoading = false,
  onGo, onOpenLead, onOpenShowcase, onOpenPlanner, onOpenTasks, onOpenPortalBuilder, onOpenProjectNew, onOpenListFill, onNewLead, onNewClient, onNewOrder, onNewTask, onCapture, onLogout, projectOps = null, leadOps = null, onPatchLead, projects = [], posts = [], sets = [], lists = [], onOpenConcepts, onOpenQuote, onGoPath, onOpenCompose, onOpenListPicker, listOps = null, docsApi = null, stickiesApi = null, quotesApi = null, overlay = null, styles, children,
}) {
  const [keysOpen, setKeysOpen] = useState(false);
  const [collapsedPref, setCollapsed] = useState(() => readJSON(KEYS.collapsed, false));
  // 768 to 1023px: the rail only. A 240px sidebar next to the 324px list panel
  // leaves no room for a detail view, so the toggle is hidden and the
  // preference resumes at 1024px and up.
  const narrowDesktop = useMediaQuery('(min-width: 768px) and (max-width: 1023px)');
  const collapsed = collapsedPref || narrowDesktop;
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [topBar, setTopBarState] = useState(null);
  /* Back (done once): the top bar's Back comes from the history entry; a screen's own back (a draft's leave guard) takes precedence. */
  const navBack = useBack();
  // Read state, snoozes and Calendly events (Prompt 9). Server first, localStorage as the offline fallback.
  const [notifDoc, setNotifDoc] = useState(() => ({ readIds: readJSON(KEYS.notifRead, []), lastSeenAt: null, snoozedUntil: {}, reminders: { meetings: true, callbacks: true } }));
  const [calendly, setCalendly] = useState({ configured: null, events: [] });
  const [health, setHealth] = useState(null);
  const [healthLoaded, setHealthLoaded] = useState(false); // the first settings read answered: before it, no alarm
  const [pushInfo, setPushInfo] = useState(null); // { devices, needsResubscribe } from the settings GET
  const [emails, setEmails] = useState(null); // CRM revamp, step 6: which email hooks are connected (booleans from the settings GET)
  const [profile, setProfile] = useState(null);
  const appearance = useAppearance();
  const toast = useToast();
  // The profile document is the source of truth for the theme and the motion
  // switch; localStorage mirrors it for the pre-paint script. Saving writes both.
  const saveAppearance = useCallback(async (patch) => {
    const before = { theme: appearance.mode, reduceMotion: appearance.reduce };
    if (patch.theme) setThemeMode(patch.theme);
    if ('reduceMotion' in patch) setReduceMotion(!!patch.reduceMotion);
    setProfile(p => ({ ...(p || {}), ...patch }));
    const r = await apiFetch('/api/admin/settings', { method: 'PATCH', body: { set: { profile: patch } } });
    if (!r.ok) { if (patch.theme) setThemeMode(before.theme); if ('reduceMotion' in patch) setReduceMotion(before.reduceMotion); setProfile(p => ({ ...(p || {}), ...before })); toast.error(COPY.error.save); }
    return r.ok;
  }, [toast, appearance.mode, appearance.reduce]);
  // The first settings read compares the document with whatever the appearance is by the time it answers, so it reads a ref, not the render's value.
  const appearanceRef = useRef(appearance); appearanceRef.current = appearance;
  useEffect(() => {
    apiFetch('/api/admin/settings').then(r => {
      if (r.ok && r.data?.notifications) setNotifDoc(r.data.notifications);
      if (r.ok && r.data) {
        setHealth(r.data.health || null); setPushInfo(r.data.push || null); setHealthLoaded(true); setProfile(r.data.profile || null); setEmails(r.data.emails || null);
        // Another device may have changed the appearance; the document wins over the local mirror.
        const p = r.data.profile || {};
        const cur = appearanceRef.current;
        if (p.theme && p.theme !== cur.mode) setThemeMode(p.theme);
        if (typeof p.reduceMotion === 'boolean' && p.reduceMotion !== cur.reduce) setReduceMotion(p.reduceMotion);
      }
    });
    const from = new Date(Date.now() - 7 * 864e5).toISOString(); const to = new Date(Date.now() + 30 * 864e5).toISOString();
    apiFetch(`/api/admin/calendly/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then(r => { if (r.ok && r.data) setCalendly({ configured: !!r.data.configured, events: r.data.events || [] }); });
  }, []);
  /* The reminders job's health, kept fresh: re-read the settings every five minutes while the app is on screen and when it comes
     back to the front (the alarm component keeps its own minute clock). */
  const refreshHealth = useCallback(() => apiFetch('/api/admin/settings').then(r => {
    if (r.ok && r.data) { setHealth(r.data.health || null); setPushInfo(r.data.push || null); setHealthLoaded(true); }
    return r;
  }), []);
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') refreshHealth(); };
    const slow = setInterval(again, 5 * 60e3);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(slow); document.removeEventListener('visibilitychange', again); };
  }, [refreshHealth]);
  usePushSync({ ready: healthLoaded, needsResubscribe: !!pushInfo?.needsResubscribe });
  const readIds = useMemo(() => new Set(notifDoc.readIds || []), [notifDoc.readIds]);
  const saveNotif = useCallback(async (patch) => {
    let prev; setNotifDoc(d => { prev = d; return { ...d, ...patch }; });
    if (patch.readIds) writeJSON(KEYS.notifRead, patch.readIds);
    const r = await apiFetch('/api/admin/settings', { method: 'PATCH', body: { set: { notifications: patch } } });
    if (!r.ok) { if (prev) { setNotifDoc(prev); if (patch.readIds) writeJSON(KEYS.notifRead, prev.readIds || []); } toast.error(COPY.error.save); }
    return r.ok;
  }, [toast]);
  // Offline (Prompt 14): one banner under the top bar, one toast per refused write.
  const online = useOnline();
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!online) wasOffline.current = true;
    else if (wasOffline.current) { wasOffline.current = false; toast.info(COPY.offline.back); }
  }, [online, toast]);
  useEffect(() => {
    let last = 0;
    const onRefused = () => { const now = Date.now(); if (now - last > 2500) { last = now; toast.error(COPY.offline.toast); } };
    window.addEventListener('vz:offline-write', onRefused);
    return () => window.removeEventListener('vz:offline-write', onRefused);
  }, [toast]);

  const toggleCollapsed = () => setCollapsed(c => { writeJSON(KEYS.collapsed, !c); return !c; });
  const setTopBar = useCallback((v) => setTopBarState(v), []);
  /* A page may say what the overview strip counts while it is on screen (the Calendar: what it shows); null gives it back. */
  const [ovOverride, setOverview] = useState(null);

  const notifications = useMemo(() => buildNotifications(leads || [], { calendly: calendly.events, projects, posts, sets, health, lastSeenAt: notifDoc.lastSeenAt, snoozedUntil: notifDoc.snoozedUntil }), [leads, calendly.events, projects, posts, sets, health, notifDoc.lastSeenAt, notifDoc.snoozedUntil]);
  const events = useMemo(() => buildEvents(leads || [], calendly.events, Date.now(), projects), [leads, calendly.events, projects]);
  /* The overview strip (the nav revamp): meetings in the next 7 days from the Calendar's own event source, due today and overdue from the task rules (nextUpItems), the same numbers the Tasks page shows. */
  const overview = useMemo(() => {
    const now = Date.now(); const week = now + 7 * 864e5;
    const up = events.filter(e => e.lead && (e.kind === 'meeting' || e.kind === 'calendly') && e.at >= now && e.at <= week).sort((a, b) => a.at - b.at);
    const next = up[0] ? new Date(up[0].at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', '') : '';
    const q = nextUpItems(leads || [], projects, sets, now);
    return { meetings: { count: up.length, next }, dueToday: q.today.length, overdue: q.overdue.length };
  }, [events, leads, projects, sets]);
  const todayUnread = notifications.filter(n => (n.group === 'today' || n.group === 'overdue') && !readIds.has(n.id)).length;
  const markRead = (ids) => { const next = [...new Set([...(notifDoc.readIds || []), ...ids])].slice(-500); saveNotif({ readIds: next, lastSeenAt: new Date().toISOString() }); };
  const snoozeUntil = (kind) => { const d = new Date(); if (kind === '1h') d.setTime(d.getTime() + 3600e3); else if (kind === 'tomorrow') { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); } else { d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); } return d; };
  const snooze = (item, kind) => {
    const until = snoozeUntil(kind);
    if (item.kind === 'callback' && item.lead && onPatchLead) { onPatchLead(item.lead._id, { callbackAt: until.toISOString() }); }
    else saveNotif({ snoozedUntil: { ...(notifDoc.snoozedUntil || {}), [item.id]: until.toISOString() } });
  };

  // "/" or Cmd/Ctrl+K opens the command bar unless focus is in a field.
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const inField = t && (t.closest?.('input, textarea, select, [contenteditable="true"]'));
      if (inField) return;
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); setCmdOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  /* Ctrl or Cmd + Shift + S opens a new sticky from any admin screen, even from inside a field; with the composer already up it
     puts the cursor back in the note instead of starting another (stickies job). It listens in the capture phase and stops the
     key there, so a screen's own plain S (the Call Console's Skip) never sees it. Billy's Call Room is its own app without it. */
  const stickiesRef = useRef(stickiesApi); stickiesRef.current = stickiesApi;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 's') return;
      const api = stickiesRef.current;
      if (!api?.openSticky) return;
      e.preventDefault(); e.stopPropagation();
      if (api.open) document.querySelector('[data-sticky="text"]')?.focus();
      else api.openSticky({});
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const go = useCallback((navId, preset) => { setNotifOpen(false); onGo(navId, preset); }, [onGo]);
  const tasksTarget = navById('tasks')?.soon ? 'dashboard' : 'tasks';
  const overviewStrip = useCallback((compact) => <OverviewStrip meetings={overview.meetings} dueToday={overview.dueToday} overdue={overview.overdue} loading={leadsLoading} compact={compact} onMeetings={() => go('calendar')} onToday={() => go(tasksTarget)} onOverdue={() => go(tasksTarget)} />, [overview, leadsLoading, go, tasksTarget]);
  const openLead = useCallback((lead, intent) => { setNotifOpen(false); onOpenLead(lead, intent); }, [onOpenLead]);

  /* A notification opened: read, then what it is about. One handler for the computer's drawer and the phone's page. */
  const openNotif = (item) => { markRead([item.id]); if (item.openNext && item.lead) openLead(item.lead, item.intent); else if (item.openConcepts && item.lead && onOpenConcepts) onOpenConcepts(item.lead, item.setId); else if (item.openPlanner && item.lead && onOpenPlanner) onOpenPlanner(item.lead); else if (item.lead) openLead(item.lead); else if (item.event?.link) window.open(item.event.link, '_blank', 'noopener'); else go('calendar'); };
  /* The bell: a page on a phone (/notifications, a focused screen under Home), the side drawer on a computer. */
  const phoneShell = useMediaQuery('(max-width: 767px)');
  const openNotifications = () => { if (phoneShell) go('notifications'); else setNotifOpen(true); };
  const notifLive = useRef(null);
  notifLive.current = { open: openNotif, markAll: () => markRead(notifications.map(n => n.id)), snooze, done: (item) => markRead([item.id]) };
  const notifApi = useMemo(() => ({ items: notifications, readIds, loading: !!leadsLoading, error: !!leadsError, onRetry: onRetryLeads, open: (i) => notifLive.current.open(i), markAll: () => notifLive.current.markAll(), snooze: (i, k) => notifLive.current.snooze(i, k), done: (i) => notifLive.current.done(i) }), [notifications, readIds, leadsLoading, leadsError, onRetryLeads]);
  /* The counts object is new on every render of the app; screens that read it through the shell (Home's rows) get one that only
     changes when a number does. markRead is handed out through a stable function for the same reason. */
  const countsKey = JSON.stringify(counts || {});
  const countsNow = useMemo(() => counts || {}, [countsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const markReadLive = useRef(null); markReadLive.current = markRead;
  const markReadRef = useCallback((ids) => markReadLive.current?.(ids), []);
  const openNotifRef = useRef(null); openNotifRef.current = openNotifications;
  const ctx = useMemo(() => ({
    go, openRecord: openLead, openShowcase: onOpenShowcase, openPlanner: onOpenPlanner, openTasks: onOpenTasks, openPortalBuilder: onOpenPortalBuilder, openCommand: () => setCmdOpen(true), openNotifications: () => openNotifRef.current?.(), notif: notifApi,
    newLead: onNewLead, newClient: onNewClient, newOrder: onNewOrder, capture: onCapture, projectOps, leadOps, emails, refreshLeads: leadOps?.reload || onRefetchLeads, setTopBar, events, calendly, projects, posts, sets, health, healthLoaded, pushInfo, refreshHealth, profile, setProfile, appearance, saveAppearance,
    openConcepts: onOpenConcepts, openQuote: onOpenQuote, goPath: onGoPath, openCompose: onOpenCompose, openProjectNew: onOpenProjectNew, openListFill: onOpenListFill,
    openSendSheet: onOpenSendSheet, drafts, draftsLoading,
    leads, lists, openListPicker: onOpenListPicker, listOps, docsApi, stickiesApi, quotesApi, overview, overviewStrip, setOverview,
    counts: countsNow, countsLoading, notifications, todayUnread, readIds, markRead: markReadRef,
  }), [notifApi, countsNow, countsLoading, notifications, todayUnread, readIds, markReadRef, onOpenSendSheet, drafts, draftsLoading, overview, overviewStrip, docsApi, stickiesApi, quotesApi, go, openLead, onOpenShowcase, onOpenPlanner, onOpenTasks, onOpenPortalBuilder, onOpenConcepts, onOpenQuote, onGoPath, onOpenCompose, onOpenProjectNew, onOpenListFill, onOpenListPicker, listOps, leads, lists, onNewLead, onNewClient, onNewOrder, onCapture, projectOps, leadOps, emails, onRefetchLeads, setTopBar, events, calendly, projects, posts, sets, health, profile, appearance, saveAppearance, healthLoaded, pushInfo, refreshHealth]);

  /* Chrome mode (src/shell/chrome.js): tabs on a section root, focused on a record, an editor, a setup page or the call room. */
  const location = useLocation();
  /* Search and the Today composer are focused tasks on a phone (Less Clutter): while one is up the tab bar and the + step aside,
     the same mode a record or an editor gets from its path (src/shell/chrome.js). */
  const chrome = phoneShell && (cmdOpen || focusTask) ? CHROME.FOCUSED : chromeOf(location);
  const focused = chrome === CHROME.FOCUSED;
  const backFn = topBar?.back || navBack?.back || null;
  useEdgeBack({ enabled: !!backFn, onBack: backFn, idx: location.state?.idx || 0, locKey: location.key });
  /* Escape on a computer is the same Back as the phone's edge swipe (one back stack, milestone 2): one level up the
     tree, unless a sheet, a modal, a menu or the command bar is open (they close themselves on Escape) or the
     key lands in a field. */
  const backRef = useRef(backFn); backRef.current = backFn;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !backRef.current) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      /* The sticky composer's panel on a computer is not modal: with focus out on the page, Escape closes it first (its own
         close saves), and only then is Escape Back again. */
      const panel = document.querySelector('.skc-float[data-sticky="composer"]');
      if (panel && !document.querySelector('.v-sheet, .v-modal, [role="menu"], [role="listbox"]')) { e.preventDefault(); panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
      if (document.querySelector('.v-sheet, .v-modal, [role="dialog"], [role="menu"], [role="listbox"]')) return;
      e.preventDefault(); backRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const nav = navById(activeNavId) || navById('dashboard');
  const title = topBar?.title ?? nav.label;
  /* The breadcrumb: the workspace, then the page; the workspace crumb opens its dashboard once that screen exists. */
  const wsId = workspaceOf(nav.id);
  const wsMeta = wsId ? WORKSPACES.find(w => w.id === wsId) : null;
  const wsHome = wsId ? navWorkspace(wsId).items[0] : null;
  const crumbs = wsMeta ? [{ id: wsId, label: wsMeta.label, onClick: wsHome && !wsHome.soon ? () => go(wsHome.id) : null }, { id: nav.id, label: title }] : [];
  // Theme in the account menu: one item that steps Dark, Light, System (the full picker is in Settings Profile).
  const nextMode = { dark: 'light', light: 'system', system: 'dark' }[appearance.mode] || 'dark';
  const modeLabel = (m) => THEME_MODES.find(x => x.id === m)?.label || m;
  const menuItems = [
    { id: 'settings', label: 'Settings', icon: 'Settings01', onSelect: () => go('settings') },
    { id: 'keys', label: 'Keyboard shortcuts', icon: 'Keyboard01', onSelect: () => setKeysOpen(true) },
    { id: 'theme', label: `Theme: ${modeLabel(appearance.mode)}, switch to ${modeLabel(nextMode).toLowerCase()}`, icon: appearance.theme === 'light' ? 'Sun' : appearance.mode === 'system' ? 'Monitor01' : 'Moon01', onSelect: () => saveAppearance({ theme: nextMode }) },
    'divider',
    { id: 'logout', label: 'Sign out', icon: 'LogOut01', danger: true, onSelect: onLogout },
  ];
  /* The + (src/shell/QuickAdd.jsx). A computer's top bar has room for every New item in one menu. A phone's round + beside the tab
     bar is contextual: what the tab it sits on makes. Home (and the lists Home holds) get a short menu; Pipeline adds a lead; Clients
     adds a client; Today opens the task composer; a list with one thing to make (Quotes, Docs, Print orders, Projects) makes that. */
  const toCall = counts?.leads || 0;
  const stickyItem = stickiesApi?.openSticky ? [{ id: 'sticky', label: COPY.stickies.newNote, icon: 'StickerSquare', onSelect: () => stickiesApi.openSticky({}) }] : [];
  const homeAdd = { label: 'New', items: [
    ...stickyItem,
    { id: 'lead', label: 'New lead', icon: 'Users01', onSelect: () => onNewLead({}) },
    ...(onNewTask ? [{ id: 'task', label: 'New task', icon: 'CheckDone01', onSelect: () => onNewTask() }] : []),
    ...(quotesApi?.newQuote ? [{ id: 'quote', label: 'New quote', icon: 'Receipt', onSelect: () => quotesApi.newQuote() }] : []),
    ...(docsApi?.pickClient ? [{ id: 'doc', label: 'New doc', icon: 'File02', onSelect: () => docsApi.pickClient() }] : []),
    { id: 'call', label: toCall ? `Start calling, ${toCall} to call` : 'Start calling', icon: 'PhoneCall01', onSelect: () => go('calls') },
  ] };
  const tabId = tabOf(activeNavId);
  const fabAction = tabId === 'calls' ? { label: 'Add a lead', onSelect: () => onNewLead({}) }
    : tabId === 'clients' ? { label: 'New client', onSelect: () => onNewClient() }
      : tabId === 'tasks' && onNewTask ? { label: 'New task', onSelect: () => onNewTask('compose') }
        : activeNavId === 'quotes' && quotesApi?.newQuote ? { label: 'New quote', onSelect: () => quotesApi.newQuote() }
          : activeNavId === 'docs' && docsApi?.pickClient ? { label: 'New doc', onSelect: () => docsApi.pickClient() }
            : activeNavId === 'stickies' && stickiesApi?.openSticky ? { label: COPY.stickies.newSticky, onSelect: () => stickiesApi.openSticky({}) }
            : activeNavId === 'orders' && onNewOrder ? { label: 'New order', onSelect: () => onNewOrder() }
              : activeNavId === 'projects' && onOpenProjectNew ? { label: 'New project', onSelect: () => onOpenProjectNew() }
                : homeAdd;
  const quickAdd = [
    ...stickyItem,
    { id: 'lead', label: 'New lead', icon: 'Users01', onSelect: () => onNewLead({}) },
    ...(onCapture ? [{ id: 'capture', label: 'Capture a lead', icon: 'Zap', onSelect: () => onCapture() }] : []),
    { id: 'call', label: 'Start calling', icon: 'PhoneCall01', onSelect: () => go('calls') },
    ...(onNewTask ? [{ id: 'task', label: 'New task', icon: 'CheckDone01', onSelect: () => onNewTask() }] : []),
    { id: 'client', label: 'New client', icon: 'Briefcase01', onSelect: () => onNewClient() },
    { id: 'order', label: 'New order', icon: 'Package', onSelect: () => onNewOrder?.() },
    ...(docsApi?.pickClient ? [{ id: 'doc', label: 'New doc', icon: 'File02', onSelect: () => docsApi.pickClient() }] : []),
    ...(quotesApi?.newQuote ? [{ id: 'quote', label: 'New quote', icon: 'Receipt', onSelect: () => quotesApi.newQuote() }] : []),
  ];

  return (
    <ShellCtx.Provider value={ctx}>
      <div className={`sh-root lay-root${collapsed ? ' is-collapsed' : ''}${focused ? ' is-focused' : ''}`} data-chrome={chrome} data-v-type="crm" data-v-theme={appearance.theme} data-v-motion={appearance.reduce || appearance.reduceOS ? 'reduce' : undefined}>
        <Sidebar collapsed={collapsed} canToggle={!narrowDesktop} onToggle={toggleCollapsed} activeId={activeNavId} counts={counts} countsLoading={countsLoading} onGo={go} onSearch={() => setCmdOpen(true)} menuItems={menuItems} name={(profile?.name || 'Rob').split(' ')[0]} />
        <div className="sh-col">
          <TopBar title={title} crumbs={crumbs} onBack={topBar?.back || (navBack?.arrow ? navBack.back : null)} focused={focused} actions={topBar?.actions || null} overview={ovOverride ? <OverviewStrip meetings={ovOverride.meetings} dueToday={ovOverride.dueToday} overdue={ovOverride.overdue} loading={leadsLoading} onMeetings={() => go('calendar')} onToday={() => go(tasksTarget)} onOverdue={() => go(tasksTarget)} /> : overviewStrip(false)}
            commandBar={<CommandBar open={cmdOpen} onOpenChange={setCmdOpen} leads={leads || []} leadsLoading={leadsLoading} onRefetch={onRefetchLeads} onOpenLead={openLead} onOpenShowcase={onOpenShowcase} onOpenPlanner={onOpenPlanner} onJump={(n) => go(n.id)} onNewLead={onNewLead}  docs={docsApi?.docs} onOpenDoc={docsApi?.openDoc} projects={projects} onOpenTasks={onOpenTasks} />}
            notifCount={todayUnread} notifLoading={countsLoading} onOpenNotifications={openNotifications} quickAdd={<QuickAdd variant="bar" action={{ label: 'Quick add', items: quickAdd }} />} menuItems={menuItems} />
          {/* One polite region for the connection state; it stays in the tree so the change is announced (Prompt 15). */}
          <div className={`sh-offline${online ? ' is-hidden' : ''}`} role="status" aria-live="polite">{!online && <><Icon icon="WifiOff" size="var(--v-icon-sm)" /><span>{COPY.offline.banner}</span></>}</div>
          <main key={activeNavId} className={`aa-app sh-content lay-view${hasDetail ? ' has-detail' : ''}`} aria-label={title || undefined}>{children}</main>
          <TabBar tabs={TAB_NAV} activeId={tabId} counts={counts} countsLoading={countsLoading} onGo={go} hidden={focused} fab={<QuickAdd action={fabAction} />} onSwipeUp={() => setCmdOpen(true)} />
        </div>
        {overlay}
        <ShortcutsSheet open={keysOpen} onClose={() => setKeysOpen(false)} />
        <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} items={notifications} loading={leadsLoading} error={leadsError} onRetry={onRetryLeads} readIds={readIds}
          /* A planner item wants the client's planner editor, which arrives in
             prompt 2. Until onOpenPlanner is passed in, it opens the client
             record, which is where that editor will live. */
          onOpenItem={openNotif}
          onMarkAllRead={() => markRead(notifications.map(n => n.id))} onSnooze={snooze} onDone={(item) => markRead([item.id])} onGoCalls={() => go('calls')} />
        <style>{styles}</style>
      </div>
    </ShellCtx.Provider>
  );
}

export const shellStyles = `
${shellFrameStyles}${navHistoryStyles}${edgeBackStyles}${sidebarStyles}${topBarStyles}${tabBarStyles}${shortcutsSheetStyles}${commandBarStyles}${notificationsStyles}${quickAddStyles}
`;
