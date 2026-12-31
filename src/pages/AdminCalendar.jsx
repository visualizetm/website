import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChevronLeft from '@untitled-ui/icons-react/build/esm/ChevronLeft';
import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import {
  PageShell, ScrollArea, Section, Stack, Row, Card, Button, IconButton, FilterSheet, Pill, ListRow, IconTile, Menu, Popover, Sheet, Input, Avatar, SegmentedControl, EmptyState, ErrorState, Stagger, SkeletonBlock, useDelayedLoading, useMediaQuery, useToast, useRetry,
} from '../ui';
import { COPY } from '../shared/copy';
import { useShell, useTopBar } from '../shell/ShellContext';
import { useScreenOrigin, useRestore } from '../shell/nav-history';
import CallbackPicker from '../components/CallbackPicker';
import LeadForm from '../components/LeadForm';
import { buildEvents, sameDay } from '../lib/events';
import { normalizeStage } from '../shared/semantics';
import { matchesSearch } from '../lib/leads';
import { defaultLead } from '../lib/defaultLead';
import { formatPhone } from '../shared/phone';
import { toLocalInput } from '../lib/calls';
import { apiFetch } from '../shared/api';
import { InviteSheet, NewMeetingSheet } from '../components/MeetingGcal';
import { gcalLine, firstNameOf, leadEmailOf } from '../lib/meetingGcal';
import { CRM_LAYERS, readLayers, writeLayers, taskEvents, splitLayers, layerCounts } from '../lib/calendarLayers';
import { meetingAtOf, stickiesOnMeeting, stickyCount } from '../lib/stickies';
import { StickyRows, STICKY_ICON } from '../components/record/StickiesSection';

/* Calendar (Prompt 9): Day, Week (desktop first), Month, Agenda. One event source: buildEvents in src/lib/events.js.
 * Google first (Calendar job, part A): the main view is Rob's Google Calendar (his Google events and the meetings the CRM booked,
 * src/lib/calendarLayers.js); callbacks, tasks and content posts wait behind the Filter's CRM layer, off by default, drawn apart
 * (their own section in Day and Agenda, muted in Week and Month).
 * A phone (Less Clutter) has two views and no more, Agenda and Month. Agenda is the week strip (seven day buttons, a swipe or the
 * arrows move a week) over the chosen day's list, each row its time, a dot in its kind's colour, the title and the kind; a day in
 * the month opens its agenda. The CRM layer is one Filter sheet at every width (the top bar's Filter on a phone), never a chip wall.
 * On anything wider the week fills the page (the desk job): the day names stay put, the hours scroll under them and open on now.
 * Google not connected is one slim line at every width (.cal-gline), never a card. */
const VIEW_KEY = 'vz_cal_view';
const HOUR_PX = 88; // a 30 minute block is 44px, the minimum target (Prompt 15)
const START_H = 7;
const END_H = 21;
const readLS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
let lastGoogle = null; // connected or not, as last answered: coming back to this page never moves the week for the line above it
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfWeek = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/* Events at the same time share the column side by side. Each block is drawn half an hour tall or more, so that is what it takes up.
 * In: a day's timed events in order. Out: id -> [its place, how many share]. */
function lanesOf(list) {
  const out = new Map(); let group = []; let ends = [];
  const close = () => { for (const [id, i] of group) out.set(id, [i, ends.length]); group = []; ends = []; };
  for (const e of list) {
    if (ends.length && e.at >= Math.max(...ends)) close();
    const free = ends.findIndex(t => t <= e.at); const i = free < 0 ? ends.length : free;
    ends[i] = Math.max(e.end || 0, e.at + 30 * 60e3); group.push([e.id, i]);
  }
  close(); return out;
}
/* One word for each kind, for the agenda's second line (prompt 3 of 3). */
const KIND_ONE = { meeting: 'Meeting', callback: 'Callback', calendly: 'Calendly', scraper: 'New leads', bill: 'Bill', planfinal: 'Final payment', post: 'Post', ad: 'Ad', google: 'Google Calendar', task: 'Task' };
/* Stickies (stickies job): only a CRM meeting (a lead's own meeting) carries notes; the count is an icon and the number, its words for a reader. */
const StickyCount = ({ n, className = 'cal-stk' }) => (n > 0 ? <span className={className} data-cal-stickies={n}><STICKY_ICON width={14} height={14} aria-hidden="true" /><span aria-hidden="true">{n}</span><span className="v-sr-only">{stickyCount(n)}</span></span> : null);

function EventRow({ e, onOpen, onReschedule, onDone, onLink, onInvite, stickiesOf, onAddSticky, agenda = false, flat = false }) {
  /* Rob's other Google events (the Google Calendar job): quiet, read only, the one control opens it in Google. */
  if (e.kind === 'google') {
    return <ListRow flat={flat} data-kind="google" className={`cal-row cal-row--google${agenda ? ' cal-row--agenda' : ''}`} leading={agenda ? <span className="cal-ag-time"><span className="cal-dot cal-ag-dot cal-dot--google" aria-hidden="true" />{e.allDay ? 'All day' : fmtTime(e.at)}</span> : <IconTile icon="Calendar" tone="neutral" size="sm" />}
      title={e.title} subtitle={agenda ? 'Google Calendar' : e.subtitle} meta={agenda ? undefined : e.allDay ? 'All day' : fmtTime(e.at)} onClick={e.link ? () => window.open(e.link, '_blank', 'noopener') : undefined} aria-label={`${e.title}, Google Calendar${e.link ? ', open in Google' : ''}`} chevron={false} />;
  }
  const g = e.kind === 'meeting' && e.lead ? gcalLine(e.lead) : { state: 'none' };
  const nStk = stickiesOf ? stickiesOf(e).length : 0;
  const time = e.allDay ? 'All day' : fmtTime(e.at);
  const items = [
    ...(e.leadId ? [{ id: 'open', label: e.kind === 'task' ? 'Open record' : 'Open lead', icon: 'ArrowRight', onSelect: () => onOpen(e) }] : e.kind === 'calendly' ? [{ id: 'link', label: 'Link to lead', icon: 'Users01', onSelect: () => onLink(e) }] : []),
    ...(e.kind === 'meeting' || e.kind === 'callback' ? [{ id: 're', label: 'Reschedule', icon: 'Calendar', onSelect: () => onReschedule(e) }] : []),
    ...(e.kind === 'callback' ? [{ id: 'done', label: 'Mark done (log no answer)', icon: 'Check', onSelect: () => onDone(e) }] : []),
    ...(e.link ? [{ id: 'join', label: 'Join link', icon: 'ArrowRight', onSelect: () => window.open(e.link, '_blank', 'noopener') }] : []),
    ...(g.open ? [{ id: 'gopen', label: 'Open in Google', icon: 'LinkExternal01', onSelect: () => window.open(g.open, '_blank', 'noopener') }] : []),
    ...(g.state === 'on' && !g.invited && leadEmailOf(e.lead) && onInvite ? [{ id: 'invite', label: `Invite ${firstNameOf(e.lead) || 'them'}`, icon: 'Send01', onSelect: () => onInvite(e.lead) }] : []),
    ...(e.kind === 'meeting' && e.lead && onAddSticky ? [{ id: 'sticky', label: COPY.stickies.addSticky, icon: STICKY_ICON, onSelect: () => onAddSticky(e) }] : []),
  ];
  return (
    <ListRow flat={flat} data-row-id={e.lead?._id} data-kind={e.kind} className={`cal-row cal-row--${e.tone}${agenda ? ' cal-row--agenda' : ''}${e.crm ? ' cal-row--crm' : ''}`} data-layer={e.crm ? 'crm' : 'main'} leading={agenda ? <span className="cal-ag-time"><span className="cal-dot cal-ag-dot" style={{ background: `var(--v-status-${e.tone}-solid)` }} aria-hidden="true" />{e.allDay ? 'All day' : fmtTime(e.at)}</span> : <IconTile icon={e.kind === 'callback' ? 'PhoneIncoming01' : e.kind === 'task' ? 'CheckCircle' : e.kind === 'scraper' ? 'Users01' : e.kind === 'bill' ? 'CurrencyDollar' : e.kind === 'planfinal' ? 'CreditCard01' : 'CalendarCheck01'} tone={e.tone} size="sm" glow={e.overdue} />}
      title={e.title} subtitle={agenda ? [KIND_ONE[e.kind], e.subtitle].filter(Boolean).join(', ') : e.subtitle} meta={agenda ? (nStk ? <StickyCount n={nStk} /> : undefined) : nStk ? <><StickyCount n={nStk} />{time}</> : time} onClick={() => (e.leadId ? onOpen(e) : e.kind === 'calendly' ? onLink(e) : undefined)} chevron={false}
      trailing={items.length ? <Menu label="Event actions" items={items} /> : undefined} />
  );
}

export default function AdminCalendar({ leads, loading, error, onRetry, onPatch, onCreate, onRefresh }) {
  const shell = useShell();
  const toast = useToast();
  const [retry, retrying] = useRetry(onRetry);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const [view, setView] = useState(() => readLS(VIEW_KEY, null));
  /* A phone opens on the agenda (prompt 3 of 3): the week as a list by day, readable without a timeline. */
  const mode = phone ? (view === 'month' ? 'month' : 'agenda') : view || (desktop ? 'week' : 'agenda');
  const setMode = (m) => { setView(m); try { localStorage.setItem(VIEW_KEY, JSON.stringify(m)); } catch { /* fine */ } };
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [layers, setLayersState] = useState(() => readLayers());
  const setLayers = (next) => { const s = new Set(next); setLayersState(s); writeLayers(s); };
  const [filterOpen, setFilterOpen] = useState(false);
  const [pop, setPop] = useState(null); // { e, anchor }
  const [addSlot, setAddSlot] = useState(null); // Date
  const [addLead, setAddLead] = useState(null);
  const [q, setQ] = useState('');
  const [linkEv, setLinkEv] = useState(null);
  const [createEv, setCreateEv] = useState(null);
  const [now, setNow] = useState(Date.now());
  /* The Google Calendar job: Rob's other Google events as quiet read only rows, the Invite sheet, New meeting. */
  const [gEvents, setGEvents] = useState([]);
  const [gConnected, setGConnected] = useState(lastGoogle); // null: not known yet
  const [inviteLead, setInviteLead] = useState(null);
  const [newMeeting, setNewMeeting] = useState(false);
  const showSkel = useDelayedLoading(loading);
  const pending = loading && !showSkel;
  const touch = useRef(null);
  const addCallback = () => { setAddSlot(new Date(cursor.getTime() + 9 * 3600e3)); setAddLead(null); };
  /* A phone's two actions: the Filter (the CRM layer) and More (Add a callback, New meeting); the + beside the tabs is the task composer. */
  useTopBar(phone ? { actions: [
    { id: 'filter', label: layers.size ? `Filter, ${layers.size} on` : 'Filter', icon: 'FilterLines', badge: layers.size, onClick: () => setFilterOpen(true) },
    { id: 'more', label: 'More', icon: 'DotsHorizontal', menu: [{ id: 'callback', label: 'Add a callback', icon: 'PhoneIncoming01', onSelect: addCallback }, { id: 'meeting', label: COPY.meetingGcal.newTitle, icon: 'CalendarCheck01', onSelect: () => setNewMeeting(true) }] },
  ] } : null);
  useScreenOrigin(() => ({ view: mode, filters: { cursor: cursor.toISOString() } }));
  useRestore((o) => { if (o.view) setMode(o.view); if (o.filters?.cursor) setCursor(new Date(o.filters.cursor)); });
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60e3); return () => clearInterval(t); }, []);

  const calendly = shell?.calendly || { configured: null, events: [] };
  const shellProjects = shell?.real?.projects; const shellPosts = shell?.real?.posts; // the test client is on no calendar
  const projects = useMemo(() => shellProjects || [], [shellProjects]);
  const posts = useMemo(() => shellPosts || [], [shellPosts]);
  /* Rob's other Google events for the range on screen (a week either side of it), read live through the admin read. */
  const gFrom = mode === 'month' ? addDays(startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1)), -7) : addDays(startOfWeek(cursor), -7);
  const gTo = addDays(gFrom, mode === 'month' ? 56 : 21);
  const gKey = `${+gFrom}|${+gTo}`;
  useEffect(() => {
    let on = true;
    apiFetch(`/api/admin/calendly/events?google=1&from=${encodeURIComponent(gFrom.toISOString())}&to=${encodeURIComponent(gTo.toISOString())}`, { silent: true }).then(r => { if (!on) return; setGEvents(r.ok && Array.isArray(r.data?.events) ? r.data.events : []); lastGoogle = r.ok ? r.data?.connected !== false : lastGoogle; setGConnected(lastGoogle); });
    return () => { on = false; };
  }, [gKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const googleAll = useMemo(() => gEvents.map(g => ({ id: `g:${g.id}`, kind: 'google', at: new Date(g.start).getTime(), end: new Date(g.end).getTime(), allDay: !!g.allDay, title: g.title, subtitle: 'Google Calendar', tone: 'neutral', link: g.link || '' })).filter(e => Number.isFinite(e.at)), [gEvents]);
  const all = useMemo(() => [...buildEvents(leads, calendly.events, now, projects, posts), ...taskEvents(leads, projects, now), ...googleAll].sort((a, b) => a.at - b.at), [leads, calendly.events, now, projects, posts, googleAll]);
  const split = useMemo(() => splitLayers(all, layers), [all, layers]);
  const events = useMemo(() => [...split.main, ...split.crm].sort((a, b) => a.at - b.at), [split]);
  const counts = useMemo(() => layerCounts(all), [all]);
  // One bucket per day (Prompt 15): the strip, the week, and the 42 month cells read a Map instead of filtering every event per cell.
  const dk = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
  const byDay = useMemo(() => { const m = new Map(); for (const e of events) { const k = dk(e.at); if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return m; }, [events]);
  const eventsFor = (d) => byDay.get(dk(d)) || [];
  const dayEvents = useMemo(() => { const list = eventsFor(cursor); return [...list.filter(e => e.overdue), ...list.filter(e => !e.overdue)]; }, [byDay, cursor]); // eslint-disable-line react-hooks/exhaustive-deps
  const overdueAll = useMemo(() => split.crm.filter(e => e.kind === 'callback' && e.overdue && !sameDay(e.at, cursor)), [split, cursor]);
  const week = useMemo(() => { const s = startOfWeek(cursor); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }, [cursor]);
  const monthDays = useMemo(() => { const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1); const s = startOfWeek(first); return Array.from({ length: 42 }, (_, i) => addDays(s, i)); }, [cursor]);
  const title = mode === 'day' ? cursor.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : mode === 'agenda' ? `${addDays(startOfWeek(cursor), 0).toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${addDays(startOfWeek(cursor), 6).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : cursor.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const step = (d) => setCursor(c => addDays(c, mode === 'day' ? d : mode === 'week' || mode === 'agenda' ? 7 * d : 0));
  const stepMonth = (d) => setCursor(c => new Date(c.getFullYear(), c.getMonth() + d, 1));
  const prev = () => (mode === 'month' ? stepMonth(-1) : step(-1));
  const next = () => (mode === 'month' ? stepMonth(1) : step(1));
  /* The header chips follow what is shown: the range on screen, Google rows as meetings, due today and overdue only with the CRM layer on. */
  const rangeFrom = mode === 'day' ? startOfDay(cursor) : mode === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth(), 1) : startOfWeek(cursor);
  const rangeTo = mode === 'day' ? addDays(rangeFrom, 1) : mode === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1) : addDays(rangeFrom, 7);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]') || pop || addSlot || linkEv || createEv) return;
      if (e.key === 'ArrowLeft') prev(); else if (e.key === 'ArrowRight') next();
      else if (e.key === 't' || e.key === 'T') setCursor(startOfDay(new Date()));
      else if (e.key === 'a' || e.key === 'A') setMode('agenda'); else if (e.key === 'd' || e.key === 'D') setMode('day'); else if (e.key === 'w' || e.key === 'W') setMode('week'); else if (e.key === 'm' || e.key === 'M') setMode('month');
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });  

  /* A post opens its own month in the planner editor, not the lead. */
  const openLead = (e) => { if ((e.kind === 'post' || e.kind === 'ad') && e.lead && shell?.openPlanner) shell.openPlanner(e.lead, e.month); else if (e.lead) shell?.openRecord(e.lead); };
  const reschedule = (e) => { if (e.kind === 'callback') { setAddSlot(new Date(e.at)); setAddLead(e.lead); } else if (e.lead) shell?.openRecord(e.lead); };
  const markDone = async (e) => {
    const l = e.lead; if (!l) return;
    const entry = { at: new Date().toISOString(), outcome: 'no-answer', note: 'Marked done from the calendar', meeting: '', email: '' };
    const ok = await onPatch(l._id, { callStatus: 'no-answer', callLog: [...(l.callLog || []), entry], callbackAt: '' });
    if (ok) toast.success(`Logged no answer for ${l.business}.`); else toast.error(COPY.error.save);
  };
  const saveCallback = async (iso) => {
    const l = addLead; if (!l) return;
    const ok = await onPatch(l._id, { callbackAt: iso || '', ...(iso ? { callStatus: 'callback' } : {}) });
    if (ok) { toast.success(iso ? `Callback set for ${l.business}.` : 'Callback cleared.'); setAddSlot(null); setAddLead(null); } else toast.error(COPY.error.save);
  };
  const linkTo = async (lead) => {
    const ev = linkEv?.calendly; if (!ev || !lead) return;
    const set = { calendlyEventUri: ev.uri };
    if (!lead.meeting?.date) { const li = toLocalInput(new Date(ev.at)); set.meeting = { date: li.date, time: li.time, type: 'call', location: ev.join || '' }; }
    const ok = await onPatch(lead._id, set);
    if (ok) { toast.success(`Linked to ${lead.business}.`); setLinkEv(null); setQ(''); } else toast.error(COPY.error.save);
  };
  const createFromEv = async (values) => { const ok = await onCreate(defaultLead(values)); if (ok) { toast.success(`Added ${values.business}.`); setCreateEv(null); onRefresh?.(); } else toast.error(COPY.error.create); };
  const searchLeads = (query) => leads.filter(l => !['lost', 'declined'].includes(normalizeStage(l)) && matchesSearch(l, query)).slice(0, 12);

  const rangeMain = split.main.filter(e => e.at >= +rangeFrom && e.at < +rangeTo);
  /* One slim line above the view: Google not connected (Connect it), and in a week or a month with nothing in it, that it is empty.
     Day and Agenda say nothing booked where their rows would be. The CRM layer, when on, is its own section under the main rows,
     muted, so a task or a callback is never mistaken for a Google event. */
  const G = COPY.desk.google;
  const none = gConnected ? 'Nothing on your Google Calendar.' : `${COPY.empty['calendar.range'].title}.`;
  const book = { label: COPY.meetingGcal.newTitle, onClick: () => setNewMeeting(true) };
  const connect = { label: G.connect, onClick: () => (shell?.goPath ? shell.goPath('/settings/emails') : shell?.go('settings')) };
  const bare = gConnected !== null && !loading && !error && (mode === 'week' || mode === 'month') && !rangeMain.length;
  const googleLine = bare ? <EmptyState size="sm" className="cal-gline" title={none} description={gConnected ? '' : G.off} secondary={gConnected ? book : connect} />
    : gConnected === false && <div className="cal-gline"><p>{G.off}</p><Button variant="ghost" size="md" onClick={connect.onClick}>{connect.label}</Button></div>;
  const emptyLine = <EmptyState size="sm" icon="Calendar" title={none} action={book} />;
  /* Stickies (stickies job): the notes on a CRM meeting as it stands now, and Add a sticky attached to it (the one composer). */
  const stk = shell?.stickiesApi;
  const stickiesOf = (e) => (e?.kind === 'meeting' && e.lead ? stickiesOnMeeting(stk?.items, e.leadId, meetingAtOf(e.lead)) : []);
  const addSticky = stk?.openSticky ? (e) => stk.openSticky({ leadId: e.leadId, meetingAt: meetingAtOf(e.lead) }) : null;
  const rowProps = { onOpen: openLead, onReschedule: reschedule, onDone: markDone, onLink: setLinkEv, onInvite: setInviteLead, stickiesOf, onAddSticky: addSticky };
  const crmBlock = (list, key = 'crm') => (list.length ? (
    <section key={key} className="cal-crm" aria-label="CRM layer on the calendar" data-layer-section="crm">
      <h3 className="cal-crm-h">CRM items<span className="cal-ag-n">{list.length}</span></h3>
      <ul className="v-flat cal-flat">{list.map(e => <li key={e.id}><EventRow e={e} agenda flat {...rowProps} /></li>)}</ul>
    </section>
  ) : null);
  const mainOf = (list) => list.filter(e => !e.crm);
  const crmOf = (list) => list.filter(e => e.crm);

  /* Views */
  const dayStrip = (
    <div className="cal-strip v-reveal" role="group" aria-label="Week" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX); touch.current = null; if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1); }}>
      {week.map(d => { const has = eventsFor(d); const on = sameDay(d, cursor); const isToday = sameDay(d, now); return (
        <button key={+d} type="button" className={`cal-strip-day${on ? ' is-on' : ''}${isToday ? ' is-today' : ''}`} onClick={() => (mode === 'agenda' && !phone ? jumpTo(d) : setCursor(d))} aria-pressed={on} aria-label={d.toDateString()}>
          <span className="cal-strip-dow">{DOW[(d.getDay() + 6) % 7]}</span><span className="cal-strip-n">{d.getDate()}</span>
          <span className="cal-strip-dots">{[...new Set(has.map(e => e.tone))].slice(0, 3).map(t => <span key={t} className="cal-dot" style={{ background: `var(--v-status-${t}-solid)` }} />)}</span>
        </button>); })}
    </div>
  );
  const dayView = (
    <Stack gap={3} onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX); touch.current = null; if (Math.abs(dx) > 80) step(dx < 0 ? 1 : -1); }}>
      {dayStrip}
      {overdueAll.length > 0 && <Card level={2} padding={3} glow="danger"><p className="pb-card-h">Overdue callbacks</p><Stack gap={2}>{overdueAll.slice(0, 5).map(e => <EventRow key={e.id} e={e} onOpen={openLead} onReschedule={reschedule} onDone={markDone} onLink={setLinkEv} onInvite={setInviteLead} />)}</Stack></Card>}
      {mainOf(dayEvents).length ? <Stagger className="v-stack" style={{ gap: 'var(--v-space-2)' }}>{mainOf(dayEvents).map(e => <EventRow key={e.id} e={e} {...rowProps} />)}</Stagger>
        : <Card>{emptyLine}</Card>}
      {crmBlock(crmOf(dayEvents))}
    </Stack>
  );
  /* The agenda: the cursor's week as a list by day (overdue callbacks first), the strip jumps to a day, nothing on a day it has none for. */
  const agendaDays = week.map(d => ({ d, list: eventsFor(d) })).filter(x => x.list.length);
  const dayLabel = (d) => `${sameDay(d, now) ? 'Today, ' : sameDay(d, addDays(startOfDay(now), 1)) ? 'Tomorrow, ' : ''}${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;
  const jumpTo = (d) => { setCursor(d); setTimeout(() => { const el = document.getElementById(`cal-ag-${dk(d)}`); if (el) el.scrollIntoView({ block: 'start' }); }, 0); };
  const agendaView = (
    <Stack gap={3} onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX); touch.current = null; if (Math.abs(dx) > 80) step(dx < 0 ? 1 : -1); }}>
      {dayStrip}
      {overdueAll.length > 0 && <Card level={2} padding={3} glow="danger"><p className="pb-card-h">Overdue callbacks</p><Stack gap={2}>{overdueAll.slice(0, 5).map(e => <EventRow key={e.id} e={e} agenda onOpen={openLead} onReschedule={reschedule} onDone={markDone} onLink={setLinkEv} onInvite={setInviteLead} />)}</Stack></Card>}
      {agendaDays.length ? agendaDays.map(({ d, list }) => (
        <section key={+d} id={`cal-ag-${dk(d)}`} className={`cal-ag-day${sameDay(d, now) ? ' is-today' : ''}`} aria-label={dayLabel(d)}>
          <h2 className="cal-ag-h">{dayLabel(d)}<span className="cal-ag-n">{list.length}</span></h2>
          <Stack gap={2}>{mainOf(list).map(e => <EventRow key={e.id} e={e} agenda {...rowProps} />)}</Stack>
          {crmBlock([...crmOf(list).filter(e => e.overdue), ...crmOf(list).filter(e => !e.overdue)])}
        </section>
      )) : <Card>{emptyLine}</Card>}
    </Stack>
  );
  /* A phone's agenda: the strip, then the chosen day. Overdue callbacks from other days sit above it, flat, under a red word. */
  const swipeWeek = { onTouchStart: (e) => { touch.current = e.touches[0].clientX; }, onTouchEnd: (e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX); touch.current = null; if (Math.abs(dx) > 80) step(dx < 0 ? 1 : -1); } };
  const phoneAgenda = (
    <Stack gap={5} {...swipeWeek}>
      {dayStrip}
      {overdueAll.length > 0 && (
        <section className="cal-ag-day cal-ag-day--late" aria-label="Overdue callbacks">
          <h2 className="cal-ag-h">Overdue callbacks<span className="cal-ag-n">{overdueAll.length}</span></h2>
          <ul className="v-flat cal-flat">{overdueAll.slice(0, 5).map(e => <li key={e.id}><EventRow e={e} agenda flat onOpen={openLead} onReschedule={reschedule} onDone={markDone} onLink={setLinkEv} onInvite={setInviteLead} /></li>)}</ul>
        </section>
      )}
      <section id={`cal-ag-${dk(cursor)}`} className={`cal-ag-day${sameDay(cursor, now) ? ' is-today' : ''}`} aria-label={dayLabel(cursor)}>
        <h2 className="cal-ag-h">{dayLabel(cursor)}<span className="cal-ag-n">{mainOf(dayEvents).length || ''}</span></h2>
        {mainOf(dayEvents).length
          ? <ul className="v-flat cal-flat">{mainOf(dayEvents).map(e => <li key={e.id}><EventRow e={e} agenda flat {...rowProps} /></li>)}</ul>
          : emptyLine}
        {crmBlock(crmOf(dayEvents))}
      </section>
    </Stack>
  );
  const hours = Array.from({ length: END_H - START_H + 1 }, (_, i) => START_H + i);
  const posOf = (t) => { const d = new Date(t); return ((d.getHours() + d.getMinutes() / 60) - START_H) * HOUR_PX; };
  /* The day names and the hours scroll as one, so their columns always line up; the names stay at the top. Opens on now. */
  const showNow = useCallback((el) => { el?.firstElementChild.scrollTo({ top: Math.max(0, posOf(Date.now()) - 1.25 * HOUR_PX), behavior: 'instant' }); }, []);
  const hourCol = hours.map(h => <div key={h} className="cal-hour" style={{ top: (h - START_H) * HOUR_PX }}>{new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' })}</div>);
  const hourLines = hours.map(h => <div key={h} className="cal-line" style={{ top: (h - START_H) * HOUR_PX }} />);
  const weekView = (
    <div ref={showNow} className="cal-week" role="grid" aria-label={`Week of ${week[0].toLocaleDateString([], { month: 'long', day: 'numeric' })}`}>
      <ScrollArea bare className="cal-week-scroll" role="rowgroup" tabIndex={0} aria-label="Hours of the week">
        <div className="cal-week-head" role="row">
          <div className="cal-gutter" role="columnheader"><span className="v-sr-only">Time</span></div>
          {week.map(d => { const allDay = eventsFor(d).filter(e => e.allDay); const today = sameDay(d, now); return (
            <div key={+d} role="columnheader" className={`cal-week-day${today ? ' is-today' : ''}`}>
              <button type="button" className="cal-week-daybtn" onClick={() => { setCursor(d); setMode('day'); }} aria-label={`${d.toDateString()}${today ? ', today' : ''}`} aria-current={today ? 'date' : undefined}>{DOW[(d.getDay() + 6) % 7]} <strong>{d.getDate()}</strong></button>
              <div className="cal-allday">{allDay.slice(0, 3).map(e => <Pill key={e.id} tone={e.tone} label={e.title} size="sm" icon={false} className="cal-allday-pill" />)}{allDay.length > 3 && <span className="cal-month-more">+{allDay.length - 3}</span>}</div>
            </div>); })}
        </div>
        <div className="cal-grid" style={{ height: hours.length * HOUR_PX }} role="row">
          <div className="cal-gutter" role="rowheader" aria-label="Hours">{hourCol}</div>
          {week.map(d => { const timed = eventsFor(d).filter(e => !e.allDay); const lanes = lanesOf(timed); return (
            <div key={+d} role="gridcell" aria-label={d.toDateString()} className={`cal-col${sameDay(d, now) ? ' is-today' : ''}`} onClick={(ev) => { if (ev.target !== ev.currentTarget) return; const rect = ev.currentTarget.getBoundingClientRect(); const h = START_H + Math.floor((ev.clientY - rect.top) / HOUR_PX); const slot = new Date(d); slot.setHours(h, 0, 0, 0); setAddSlot(slot); setAddLead(null); }}>
              {hourLines}
              {sameDay(d, now) && <div className="cal-now" style={{ top: posOf(now) }} />}
              {timed.map((e, bi) => { const [lane, n] = lanes.get(e.id); return (
                <button key={e.id} type="button" data-row-id={e.lead?._id} className={`cal-block cal-block--${e.tone}${e.crm ? ' cal-block--crm' : ''} v-reveal`} data-layer={e.crm ? 'crm' : 'main'} data-kind={e.kind} style={{ top: Math.max(0, posOf(e.at)), height: Math.max(44, posOf(e.end) - posOf(e.at)), left: `min(${(lane / n) * 100}%, calc(100% - var(--v-tap)))`, width: `max(${100 / n}%, var(--v-tap))`, animationDelay: `calc(${Math.min(bi, 8)} * var(--v-stagger))` }} onClick={(ev) => { ev.stopPropagation(); if (e.kind === 'google') { if (e.link) window.open(e.link, '_blank', 'noopener'); return; } popRef.current = ev.currentTarget; setPop({ e, anchor: ev.currentTarget }); }} aria-label={`${e.title}, ${fmtTime(e.at)}${e.kind === 'google' ? ', Google Calendar' : e.crm ? ', CRM item' : ''}${stickiesOf(e).length ? `, ${stickyCount(stickiesOf(e).length)}` : ''}`}>
                  <span className="cal-block-t">{fmtTime(e.at)}<StickyCount n={stickiesOf(e).length} className="cal-stk cal-stk--block" /></span><span className="cal-block-title lay-truncate">{e.title.replace(/^(Meeting|Callback|Overdue callback|Calendly): /, '')}</span>
                </button>); })}
            </div>); })}
        </div>
      </ScrollArea>
    </div>
  );
  /* The month is a grid (Prompt 15): weekday column headers, one row per week, each day a gridcell holding its button. */
  const monthView = (
    <div className="cal-month" role="grid" aria-label={`${cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}, by week`}>
      <div role="row" className="cal-month-row">{DOW.map(d => <div key={d} role="columnheader" className="cal-month-dow">{d}</div>)}</div>
      {Array.from({ length: 6 }, (_, w) => (
        <div key={w} role="row" className="cal-month-row">
          {monthDays.slice(w * 7, w * 7 + 7).map((d, di) => { const i = w * 7 + di; const list = eventsFor(d); const other = d.getMonth() !== cursor.getMonth(); return (
            <div key={+d} role="gridcell" className="cal-month-cell">
              <button type="button" className={`cal-month-day v-reveal${other ? ' is-other' : ''}${sameDay(d, now) ? ' is-today' : ''}`} style={{ animationDelay: `calc(${Math.floor(i / 7)} * var(--v-stagger))` }} onClick={() => { setCursor(d); setMode(phone ? 'agenda' : 'day'); }} aria-label={`${d.toDateString()}, ${list.length} event${list.length === 1 ? '' : 's'}`} aria-current={sameDay(d, now) ? 'date' : undefined}>
                <span className="cal-month-n">{d.getDate()}</span>
                {list.slice(0, 3).map(e => <span key={e.id} className={`cal-month-pill cal-block--${e.tone}${e.crm ? ' cal-block--crm' : ''}`} data-layer={e.crm ? 'crm' : 'main'}>{e.allDay ? e.title : `${fmtTime(e.at)} ${e.title.replace(/^(Meeting|Callback|Overdue callback|Calendly): /, '')}`}</span>)}
                {list.length > 3 && <span className="cal-month-more">+{list.length - 3}</span>}
              </button>
            </div>); })}
        </div>
      ))}
    </div>
  );

  /* Skeletons shaped like each view (Prompt 14). */
  const daySkeleton = <Stack gap={2} aria-busy="true">{dayStrip}{[1, 2, 3].map(i => <ListRow.Skeleton key={i} />)}</Stack>;
  /* The agenda (a phone's default): the strip, then days, each a heading over flat rows of three lines, as the loaded agenda draws them. */
  const agendaSkeleton = <Stack gap={5} aria-busy="true">{dayStrip}{[2, 2].map((n, i) => <section key={i} className="cal-ag-day"><SkeletonBlock width={120} height={24} /><div className="v-flat cal-flat">{Array.from({ length: n }, (_, j) => <SkeletonBlock key={j} height={107} radius="var(--v-radius-md)" />)}</div></section>)}</Stack>;
  const weekSkeleton = (
    <div ref={showNow} className="cal-week" aria-busy="true">
      <div className="cal-week-scroll lay-scroll">
        <div className="cal-week-head"><div className="cal-gutter" />{week.map(d => <div key={+d} className={`cal-week-day${sameDay(d, now) ? ' is-today' : ''}`}><span className="cal-week-daybtn"><SkeletonBlock width={56} height={20} /></span><div className="cal-allday" /></div>)}</div>
        <div className="cal-grid" style={{ height: hours.length * HOUR_PX }}>
          <div className="cal-gutter">{hours.map(h => <div key={h} className="cal-hour" style={{ top: (h - START_H) * HOUR_PX }}><SkeletonBlock width={36} height={12} /></div>)}</div>
          {week.map((d, i) => <div key={+d} className={`cal-col${sameDay(d, now) ? ' is-today' : ''}`} style={{ cursor: 'default' }}>{hourLines}{[0, 1].map(j => <SkeletonBlock key={j} width="auto" height={44} style={{ position: 'absolute', left: 2, right: 2, top: (((i * 3 + j * 6) % 11) + 1) * HOUR_PX + 4 }} />)}</div>)}
        </div>
      </div>
    </div>
  );
  const monthSkeleton = (
    <div className="cal-month" aria-busy="true" aria-hidden="true">
      <div className="cal-month-row">{DOW.map(d => <div key={d} className="cal-month-dow">{d}</div>)}</div>
      {Array.from({ length: 6 }, (_, w) => <div key={w} className="cal-month-row">{monthDays.slice(w * 7, w * 7 + 7).map((d, di) => <div key={+d} className="cal-month-cell"><div className="cal-month-day" style={{ cursor: 'default' }}><SkeletonBlock width={16} height={12} />{(w * 7 + di) % 3 === 0 && <SkeletonBlock height={14} radius={3} />}</div></div>)}</div>)}
    </div>
  );

  /* The popover reads its anchor in its own layout effect, which runs before this component's effects, so the block sets the ref in
     its click (stickies job: the effect alone left it empty and the week's popover never opened). */
  const popRef = useRef(null);
  useEffect(() => { popRef.current = pop?.anchor || null; }, [pop]);

  return (
    <PageShell className="aa-main aa-main--wide cal-shell">
      <ScrollArea wide className={`cal-page${mode === 'week' ? ' cal-page--week' : ''}`}>
        {phone ? (
          <div className="cal-phead">
            <SegmentedControl full label="View" options={[{ id: 'agenda', label: 'Agenda' }, { id: 'month', label: 'Month' }]} value={mode} onChange={setMode} />
            <div className="cal-nav">
              <IconButton icon={ChevronLeft} label="Previous" variant="ghost" onClick={prev} />
              <button type="button" className="cal-nav-title" onClick={() => setCursor(startOfDay(new Date()))} aria-label={`${title}. Go to today`}>{title}</button>
              <IconButton icon={ChevronRight} label="Next" variant="ghost" onClick={next} />
            </div>
          </div>
        ) : (
        <Section title={title} loading={loading && (mode === 'day' || mode === 'agenda')} description={loading ? undefined : mode === 'day' ? `${dayEvents.length} event${dayEvents.length === 1 ? '' : 's'}` : mode === 'agenda' ? `${agendaDays.reduce((n, x) => n + x.list.length, 0)} this week` : undefined}
          action={<Row gap={2} wrap>
            <Row gap={1}><IconButton icon={ChevronLeft} label="Previous" variant="secondary" onClick={prev} /><Button variant="secondary" onClick={() => setCursor(startOfDay(new Date()))}>Today</Button><IconButton icon={ChevronRight} label="Next" variant="secondary" onClick={next} /></Row>
            <SegmentedControl size="sm" label="View" options={desktop ? [{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'agenda', label: 'Agenda' }] : [{ id: 'agenda', label: 'Agenda' }, { id: 'month', label: 'Month' }, { id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }]} value={mode} onChange={setMode} />
            <Button variant="secondary" icon="FilterLines" onClick={() => setFilterOpen(true)} className="cal-filter" aria-label={layers.size ? `Filter, ${layers.size} on` : 'Filter'}>{layers.size ? `Filter, ${layers.size}` : 'Filter'}</Button>
            <Row gap={1}><Button icon={Plus} onClick={addCallback} className="cal-add">Callback</Button><Menu label="More" items={[{ id: 'meeting', label: COPY.meetingGcal.newTitle, icon: 'CalendarCheck01', onSelect: () => setNewMeeting(true) }]} /></Row>
          </Row>}>
          {calendly.configured === false && <span className="cal-hint">Calendly is not connected (Settings).</span>}
        </Section>
        )}
        {googleLine}
        {pending ? null : showSkel ? (mode === 'agenda' ? agendaSkeleton : mode === 'day' ? daySkeleton : mode === 'week' ? weekSkeleton : monthSkeleton) : error && !leads.length ? <Card><ErrorState title={COPY.error.calendar.title} description={COPY.error.calendar.description} onRetry={retry} retrying={retrying} /></Card> : mode === 'agenda' ? (phone ? phoneAgenda : agendaView) : mode === 'day' ? dayView : mode === 'week' ? weekView : monthView}
      </ScrollArea>
      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter" noun="events"
        groups={[{ id: 'crm', label: 'CRM items', options: CRM_LAYERS.map(l => ({ id: l.id, label: l.label, count: counts[l.id] })) }]}
        value={{ crm: [...layers] }} onChange={(_, next) => setLayers(next)} onClear={() => setLayers([])} resultCount={events.length} />
      <Popover open={!!pop} onClose={() => setPop(null)} anchorRef={popRef} width={300} trap label="Event">
        {pop && <div className="cal-pop"><Stack gap={2}><Row gap={2}><IconTile icon={pop.e.kind === 'callback' ? 'PhoneIncoming01' : 'CalendarCheck01'} tone={pop.e.tone} size="sm" /><Stack gap={0}><strong>{pop.e.title}</strong><span className="cal-hint">{fmtTime(pop.e.at)} to {fmtTime(pop.e.end)}{pop.e.subtitle ? `, ${pop.e.subtitle}` : ''}</span></Stack></Row>
          <Row gap={1} wrap>{pop.e.leadId ? <Button size="md" onClick={() => { setPop(null); openLead(pop.e); }}>{pop.e.kind === 'task' ? 'Open record' : 'Open lead'}</Button> : pop.e.kind === 'calendly' ? <Button size="md" onClick={() => { setPop(null); setLinkEv(pop.e); }}>Link to lead</Button> : null}{(pop.e.kind === 'meeting' || pop.e.kind === 'callback') && <Button variant="secondary" size="md" onClick={() => { setPop(null); reschedule(pop.e); }}>Reschedule</Button>}{pop.e.kind === 'callback' && <Button variant="ghost" size="md" onClick={() => { setPop(null); markDone(pop.e); }}>Done</Button>}{pop.e.kind === 'meeting' && gcalLine(pop.e.lead).open && <Button variant="ghost" size="md" icon="LinkExternal01" onClick={() => { setPop(null); window.open(gcalLine(pop.e.lead).open, '_blank', 'noopener'); }} className="cal-gopen">Open in Google</Button>}{pop.e.kind === 'meeting' && gcalLine(pop.e.lead).state === 'on' && !gcalLine(pop.e.lead).invited && leadEmailOf(pop.e.lead) && <Button variant="ghost" size="md" icon="Send01" onClick={() => { setPop(null); setInviteLead(pop.e.lead); }} className="cal-invite">Invite {firstNameOf(pop.e.lead) || 'them'}</Button>}</Row>
          {pop.e.kind === 'meeting' && pop.e.lead && (stickiesOf(pop.e).length > 0 || addSticky) && (
            <Stack gap={1} className="cal-pop-stk">
              {stickiesOf(pop.e).length > 0 && <span className="cal-pop-stk-h" data-meeting-stickies={stickiesOf(pop.e).length}>{COPY.stickies.onMeeting(stickiesOf(pop.e).length)}</span>}
              <StickyRows notes={stickiesOf(pop.e)} lead={pop.e.lead} onOpen={(s) => { setPop(null); stk?.openSticky?.({ id: s._id }); }} />
              {addSticky && <Row gap={1}><Button variant="ghost" size="md" icon={STICKY_ICON} onClick={() => { const ev = pop.e; setPop(null); addSticky(ev); }} className="cal-sticky-add" data-sticky="add-meeting">{COPY.stickies.addSticky}</Button></Row>}
            </Stack>
          )}</Stack></div>}
      </Popover>
      {addSlot && (addLead ? <CallbackPicker open onClose={() => { setAddSlot(null); setAddLead(null); }} value={addSlot.toISOString()} business={addLead.business} onSave={saveCallback} />
        : <Sheet open onClose={() => setAddSlot(null)} title="Add a callback" description={addSlot.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}>
          <Input placeholder="Search leads" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" data-autofocus className="cal-search" />
          <Stack gap={1}>{searchLeads(q).map(l => <ListRow key={l._id} leading={<Avatar name={l.business} size="sm" />} title={l.business} subtitle={formatPhone(l.phone) || 'No phone'} onClick={() => setAddLead(l)} />)}</Stack>
        </Sheet>)}
      {linkEv && (
        <Sheet open onClose={() => { setLinkEv(null); setQ(''); }} title="Link to lead" description={linkEv.calendly?.name ? `${linkEv.calendly.name}${linkEv.calendly.email ? `, ${linkEv.calendly.email}` : ''}` : 'Calendly booking'}
          footer={<Button variant="secondary" icon={Plus} onClick={() => { setCreateEv(linkEv); setLinkEv(null); }}>Create lead</Button>}>
          <Input placeholder="Search leads" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" data-autofocus className="cal-search" />
          <Stack gap={1}>{searchLeads(q).map(l => <ListRow key={l._id} leading={<Avatar name={l.business} size="sm" />} title={l.business} subtitle={formatPhone(l.phone) || l.email || ''} onClick={() => linkTo(l)} />)}</Stack>
        </Sheet>
      )}
      {createEv && <Sheet open onClose={() => setCreateEv(null)} title="New lead from Calendly" tall width={640}><LeadForm creating lead={{ business: createEv.calendly?.name || '', askFor: createEv.calendly?.name || '', email: createEv.calendly?.email || '', phone: createEv.calendly?.phone || '' }} onSave={createFromEv} onCancel={() => setCreateEv(null)} /></Sheet>}
      {inviteLead && <InviteSheet lead={leads.find(l => l._id === inviteLead._id) || inviteLead} onClose={() => setInviteLead(null)} />}
      {newMeeting && <NewMeetingSheet leads={leads} onPatch={onPatch} onClose={() => setNewMeeting(false)} />}
      <style>{calStyles}</style>
    </PageShell>
  );
}

const calStyles = `
  .cal-shell.aa-main { display: flex; flex-direction: column; }
  .cal-page { --v-stack-gap: var(--v-space-4); }
  .cal-page .v-section-title { font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); color: var(--v-text); }
  .cal-page .v-section-head { align-items: center; }
  .cal-page .v-section-title { text-transform: none; }
  .cal-gline { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); min-height: var(--v-tap); padding-left: var(--v-space-4); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-1); }
  .cal-gline p { margin: 0; padding: var(--v-space-2) 0; min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .cal-gline .v-btn { flex: 0 0 auto; }
  /* The same line when the week or the month is empty: the kit's empty state, laid flat, its title first. */
  .cal-gline.v-empty { flex-direction: row; justify-content: flex-start; gap: var(--v-space-2); padding: 0 0 0 var(--v-space-4); text-align: left; }
  @media (max-width: 767px) { .cal-gline.v-empty { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 var(--v-space-2); padding-block: var(--v-space-2); } .cal-gline .v-empty-title { grid-column: 1; } .cal-gline .v-empty-desc { grid-column: 1; } .cal-gline .v-empty-actions { grid-area: 1 / 2 / span 2; } }
  .cal-gline.v-empty p { max-width: none; padding: 0; font-family: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); letter-spacing: 0; text-transform: none; }
  .cal-gline.v-empty .v-empty-title { flex: 0 0 auto; font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .cal-gline .v-empty-actions { margin: 0 0 0 auto; }
  .cal-hint { font-size: var(--v-text-sm); color: var(--v-text-3); }
  .cal-strip { display: grid; grid-template-columns: repeat(7, minmax(var(--v-tap), 1fr)); gap: var(--v-space-1); overflow-x: auto; scrollbar-width: none; }
  .cal-strip::-webkit-scrollbar { display: none; }
  .cal-strip-day { display: flex; flex-direction: column; align-items: center; gap: 2px; min-height: var(--v-tap-lg); padding: var(--v-space-1) 0; border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-1); color: var(--v-text-2); cursor: pointer; font-family: var(--v-font-body); }
  .cal-strip-day.is-on { border-color: var(--v-red); background: var(--v-red-soft); color: var(--v-text); }
  .cal-strip-day.is-today .cal-strip-n { color: var(--v-red-highlight); }
  .cal-strip-day:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .cal-strip-dow { font-size: var(--v-text-xs); letter-spacing: 0.08em; text-transform: uppercase; font-weight: var(--v-weight-bold); }
  .cal-strip-n { font-size: var(--v-text-lg); font-weight: var(--v-weight-bold); }
  .cal-strip-dots { display: flex; gap: 3px; min-height: 6px; }
  .cal-dot { width: 6px; height: 6px; border-radius: 50%; }
  .cal-ag-day { display: flex; flex-direction: column; gap: var(--v-space-2); scroll-margin-top: var(--v-space-3); }
  .cal-ag-h { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-family: var(--v-font-display); font-size: var(--v-text-lg); line-height: var(--v-lh-lg); text-transform: var(--v-title-case, uppercase); letter-spacing: 0.02em; color: var(--v-text); }
  .cal-ag-day.is-today .cal-ag-h::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--v-red); flex: 0 0 auto; } /* the red is a mark, never the text colour: red-hover on the dark page is 3.9:1 */
  .cal-ag-n { font-family: var(--v-font-body); font-size: var(--v-text-sm); font-variant-numeric: tabular-nums; color: var(--v-text-3); }
  .cal-ag-time { min-width: 64px; font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums; color: var(--v-text-2); }
  .cal-row.cal-row--agenda { border-left: 4px solid var(--v-border-strong); }
  .cal-row--agenda .v-lrow-main .lay-truncate { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow: hidden; overflow-wrap: anywhere; }
  .cal-row.cal-row--agenda.cal-row--booked { border-left-color: var(--v-status-booked-solid); }
  .cal-row.cal-row--agenda.cal-row--new { border-left-color: var(--v-status-new-solid); }
  .cal-row.cal-row--agenda.cal-row--warning { border-left-color: var(--v-status-warning-solid); }
  .cal-row.cal-row--agenda.cal-row--danger { border-left-color: var(--v-status-danger-solid); }
  .cal-row.cal-row--agenda.cal-row--neutral { border-left-color: var(--v-border-strong); }
  .cal-row--danger { border-color: color-mix(in srgb, var(--v-status-danger-text) 40%, transparent); }
  /* Week */
  .cal-page--week > .lay-content { height: 100%; min-height: calc(9 * var(--v-tap-lg)); }
  .cal-week { flex: 1 1 0; display: flex; flex-direction: column; min-width: 0; min-height: 0; border: 1px solid var(--v-border); border-radius: var(--v-radius-lg); background: var(--v-surface-1); overflow: hidden; }
  .cal-week-head, .cal-grid { display: grid; grid-template-columns: var(--v-tap-lg) repeat(7, minmax(0, 1fr)); }
  .cal-week-head { position: sticky; top: 0; z-index: 3; background: var(--v-surface-1); border-bottom: 1px solid var(--v-border-strong); }
  .cal-week-day { display: flex; flex-direction: column; gap: 2px; padding: 0 0 var(--v-space-1); min-width: 0; border-left: 1px solid var(--v-border); }
  .cal-week-day.is-today { background: color-mix(in srgb, var(--v-red) 10%, var(--v-surface-1)); box-shadow: inset 0 2px 0 var(--v-red); }
  .cal-week-day.is-today .cal-week-daybtn { color: var(--v-text); font-weight: var(--v-weight-bold); }
  .cal-week-daybtn { border: 0; background: transparent; color: var(--v-text-2); cursor: pointer; font-family: var(--v-font-body); font-size: var(--v-text-xs); text-transform: uppercase; letter-spacing: var(--v-ls-xs); min-height: var(--v-tap); width: 100%; min-width: var(--v-tap); border-radius: var(--v-radius-sm); display: flex; align-items: center; justify-content: center; gap: var(--v-space-1); }
  .cal-week-daybtn:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .cal-week-daybtn strong { color: var(--v-text); font-size: var(--v-text-md); }
  .cal-allday { display: flex; flex-direction: column; gap: 2px; min-height: 4px; }
  .cal-allday-pill { max-width: 100%; }
  .cal-week-scroll.lay-scroll { padding: 0; scroll-padding-top: calc(var(--v-tap) + var(--v-space-3)); }
  .cal-week-scroll:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .cal-grid { position: relative; }
  .cal-gutter { position: relative; }
  .cal-hour { position: absolute; right: var(--v-space-2); transform: translateY(-50%); white-space: nowrap; font-size: var(--v-text-xs); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .cal-hour:first-child { transform: none; } /* 7 AM sits under the first line, never behind the day names */
  .cal-col { position: relative; border-left: 1px solid var(--v-border); min-width: 0; cursor: cell; }
  .cal-col.is-today { background: color-mix(in srgb, var(--v-red) 8%, transparent); }
  .cal-line { position: absolute; left: 0; right: 0; height: 1px; background: var(--v-border); pointer-events: none; }
  .cal-now { position: absolute; left: 0; right: 0; height: 2px; background: var(--v-red); z-index: 2; pointer-events: none; box-shadow: var(--v-glow-red); }
  .cal-block { position: absolute; left: 0; width: 100%; display: flex; flex-direction: column; gap: 1px; padding: 2px 6px; border-radius: var(--v-radius-sm); border: 0; border-left: 3px solid var(--v-status-neutral-solid); background: var(--v-status-neutral-soft); color: var(--v-status-neutral-text); text-align: left; cursor: pointer; overflow: hidden; font-family: var(--v-font-body); z-index: 1; }
  .cal-block:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 1px; }
  .cal-block--booked { border-left-color: var(--v-status-booked-solid); background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .cal-block--callback { border-left-color: var(--v-status-callback-solid); background: var(--v-status-callback-soft); color: var(--v-status-callback-text); }
  .cal-block--danger { border-left-color: var(--v-status-danger-solid); background: var(--v-status-danger-soft); color: var(--v-status-danger-text); }
  .cal-block--new { border-left-color: var(--v-status-new-solid); background: var(--v-status-new-soft); color: var(--v-status-new-text); }
  .cal-block-t { font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); }
  .cal-block-title { font-size: var(--v-text-xs); font-weight: var(--v-weight-semibold); }
  /* Month */
  .cal-month { display: grid; grid-template-columns: repeat(7, minmax(var(--v-tap), 1fr)); gap: 2px; overflow-x: auto; scrollbar-width: none; }
  .cal-month::-webkit-scrollbar { display: none; }
  .cal-month-row, .cal-month-cell { display: contents; }
  .cal-month-dow { font-size: var(--v-text-xs); letter-spacing: 0.08em; text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); text-align: center; padding: var(--v-space-1) 0; }
  .cal-month-day { display: flex; flex-direction: column; align-items: stretch; gap: 2px; min-height: 84px; width: 100%; padding: var(--v-space-1); border: 1px solid var(--v-border); border-radius: var(--v-radius-sm); background: var(--v-surface-1); color: var(--v-text); cursor: pointer; font-family: var(--v-font-body); text-align: left; min-width: 0; overflow: hidden; }
  .cal-month-day.is-other { opacity: 0.45; }
  .cal-month-day.is-today .cal-month-n { color: var(--v-red-highlight); }
  .cal-month-day:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 1px; }
  .cal-month-n { font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); }
  .cal-month-pill { font-size: var(--v-text-xs); line-height: 14px; padding: 0 4px; border-radius: 3px; border-left: 2px solid; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cal-month-more { font-size: var(--v-text-xs); color: var(--v-text-3); }
  @media (max-width: 767px) { .cal-month-day { min-height: 56px; flex-direction: row; flex-wrap: wrap; align-content: flex-start; gap: 3px; } .cal-month-n { width: 100%; } .cal-month-pill { width: 7px; height: 7px; padding: 0; border-radius: 50%; border-left-width: 0; font-size: 0; color: transparent; background: currentColor; } .cal-month-pill.cal-block--booked { background: var(--v-status-booked-solid); } .cal-month-pill.cal-block--callback { background: var(--v-status-callback-solid); } .cal-month-pill.cal-block--danger { background: var(--v-status-danger-solid); } .cal-month-pill.cal-block--new { background: var(--v-status-new-solid); } }
  .cal-pop { padding: var(--v-space-3); }
  /* The phone (Less Clutter): two views, the week's arrows around its dates, flat rows with a dot per kind. */
  .cal-phead { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .cal-nav { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); }
  .cal-nav-title { flex: 1; min-width: 0; min-height: var(--v-tap); border: 0; background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); text-align: center; cursor: pointer; border-radius: var(--v-radius-md); }
  .cal-nav-title:focus-visible, .cal-none-btn:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .cal-flat { list-style: none; margin: 0; padding: 0; }
  .cal-ag-time { display: inline-flex; align-items: center; gap: var(--v-space-2); }
  .cal-ag-dot { width: 8px; height: 8px; flex: 0 0 auto; }
  .cal-row.cal-row--agenda.v-lrow--flat { border-left: 0; }
  .cal-row--danger.v-lrow--flat { border-color: var(--v-border); }
  .cal-ag-day--late .cal-ag-h { color: var(--v-status-danger-text); }
  .cal-none { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .cal-none-btn { min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text); font: inherit; font-weight: var(--v-weight-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .cal-search { margin-bottom: var(--v-space-2); }
  /* Stickies on a CRM meeting (stickies job): a quiet count, an icon and the number, and the notes in the meeting's popover. */
  .cal-stk { display: inline-flex; align-items: center; gap: var(--v-space-1); margin-right: var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .cal-stk--block { margin: 0 0 0 var(--v-space-1); font-size: inherit; line-height: inherit; color: inherit; vertical-align: middle; }
  .cal-pop-stk { padding-top: var(--v-space-2); border-top: 1px solid var(--v-border); }
  .cal-pop-stk-h { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  /* Rob's Google events are the main view (Calendar job): read only, the one control opens them in Google. */
  .cal-dot--google { background: var(--v-text-2); }
  .cal-row.cal-row--agenda.cal-row--google { border-left-color: var(--v-text-3); }
  /* The CRM layer (Calendar job): its own section, and every row and block a step darker and dashed, so it differs from a Google
     event in lightness and in edge, never in hue alone. */
  .cal-crm { display: flex; flex-direction: column; gap: var(--v-space-2); padding-top: var(--v-space-2); border-top: 1px dashed var(--v-border-strong); }
  .cal-crm-h { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-family: var(--v-font-body); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .cal-row.cal-row--crm { background: transparent; border-style: dashed; }
  .cal-row.cal-row--crm .v-lrow-title { color: var(--v-text-2); font-weight: var(--v-weight-medium, 500); }
  .cal-block.cal-block--crm { background: transparent; border: 1px dashed var(--v-border-strong); border-left-width: 3px; color: var(--v-text-2); }
  .cal-month-pill.cal-block--crm { background: transparent; border: 1px dashed var(--v-border-strong); border-left-width: 2px; color: var(--v-text-2); }
`;
