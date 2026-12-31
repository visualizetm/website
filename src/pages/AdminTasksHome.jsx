import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PageShell, ScrollArea, Stack, Row, Card, IconTile, TaskRow, Chip, FilterSheet, NoResults, SkeletonCircle, EmptyState, ErrorState, Button, Menu, Sheet, Input, Stagger, SkeletonBlock, ProgressBar, useDelayedLoading, useMediaQuery, useRetry, useToast, Icon, QuickLook,
} from '../ui';
import { COPY } from '../shared/copy';
import { emailTaskOf } from '../lib/compose';
import { useShell, useTopBar } from '../shell/ShellContext';
import { useScreenOrigin, useRestore } from '../shell/nav-history';
import { readJSON, writeJSON } from '../shell/storage';
import { fmtDateTime, fmtWeekdayDateTime, dayKey } from '../shared/dates';
import { telHref } from '../shared/phone';
import { nextUpItems } from '../lib/nextAction';
import { taskCounts } from '../shared/taskRules';
import { completePatch, pinPatch, unpinPatch, checklistsPatch } from '../lib/taskWrite';
import { patchTask } from '../shared/taskRules';
import { buildEvents } from '../lib/events';
import { openLists, isFull, listCount } from '../lib/lists';
import { clientFacts } from '../lib/clientStanding';
import TaskPane, { taskPaneStyles } from '../components/home/TaskPane';
import useOutcomeLog from '../components/home/useOutcomeLog';
import { RescheduleSheet } from '../components/record/MeetingSection';
import TaskSheet from '../components/TaskSheet';
import ListSearch from '../components/ListSearch';
import { bookedTag } from '../lib/team';
import { rowView, filterItems, TASK_CHIPS } from '../lib/taskRows';
import { isTask, fmtTaskDue } from '../lib/tasks';

/* Today: the one list of what to do. Every lead and project carries its next action (src/lib/nextAction.js); this screen lays them
 * out as open sections with no fold anywhere: Today, Coming up (grouped by day, then later or no date), Overdue, then Meetings (the
 * Calendar's own event source, src/lib/events.js) and Lists ready (open dial lists at target). Each row keeps its one control, its
 * menu and the phone's swipes: right is done, left snoozes a day, a long press picks the snooze.
 * On a computer (1024px and up) the task itself is beside the list (src/components/home/TaskPane.jsx): the first one opens by itself,
 * a tap on a row shows that one, and when it is done or snoozed the next one opens. The focus never moves there on its own. */

const DAY = 864e5;

const timeOf = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/* UI simplification, part B: the due time shows, never a relative time beside it; an overdue row from another day names the day. */
const dueLabel = (item, now = Date.now()) => (item.bucket === 'today' || (item.bucket === 'overdue' && dayKey(item.due) === dayKey(now)) ? timeOf(item.due) : item.bucket === 'overdue' ? new Date(item.due).toLocaleDateString([], { month: 'short', day: 'numeric' }) : new Date(item.due).toLocaleDateString([], { weekday: 'short' }) + ' ' + timeOf(item.due));
const at9 = (d) => { const x = new Date(d); x.setHours(9, 0, 0, 0); return x; };
const SNOOZES = [
  { id: 'tomorrow', label: 'Tomorrow 9am', at: (now) => at9(now + DAY) },
  { id: 'three', label: 'In 3 days', at: (now) => at9(now + 3 * DAY) },
  { id: 'week', label: 'Next week', at: (now) => at9(now + 7 * DAY) },
];

/* What a row and the pane beside the list both draw from: the words, the check, the main button and the menu, one rule for the two. */
function rowOf(item, act, now) {
  const { action, lead } = item;
  const v = rowView(item, now);
  const does = (what, why) => () => act(what, item, why);
  /* The email system (milestone 8), under the Drafts rule: a task written for a drafted or failed email previews it. Its one control opens the send sheet, where
     Rob reads it and taps Send now; nothing on this row sends. */
  const email = !!v.email;
  const kind = action.kind;
  const primary = email ? { icon: 'Mail01', label: v.primary.label, text: 'Preview the email', onClick: does('sendemail'), className: 'nu-send' }
    : kind === 'call' || kind === 'callback'
    ? (lead.phone ? { icon: 'Phone', label: `Call ${lead.business}`, text: 'Call', onClick: () => { window.location.href = telHref(lead.phone); } } : { icon: 'Phone', label: `Open ${lead.business}, no phone on file`, text: COPY.clients.noPhone, none: true, onClick: does('act') })
    : kind === 'log-outcome' ? { icon: 'CheckCircle', label: `Log the outcome for ${lead.business}`, text: 'Log the outcome', onClick: does('act') }
    : kind === 'build-concepts' ? { icon: 'LayersThree01', label: `Build concepts for ${lead.business}`, text: 'Build concepts', onClick: does('act') }
    : kind === 'chase-invoice' ? { icon: 'CurrencyDollar', label: `Open payments for ${lead.business}`, text: 'Open payments', onClick: does('act') }
    : kind === 'custom' && action.label === 'Move to nurture?' ? { icon: 'Clock', label: `Move ${lead.business} to nurture`, text: 'Move to nurture', onClick: does('act') }
    : { icon: 'ArrowRight', label: `Open ${lead.business}`, text: 'Open it', none: true, onClick: does('act') };
  /* One rule per row (homeRowAction): a call or a callback never writes done, it logs its outcome; a rule action opens its record. */
  const check = v.check === 'outcome' ? does('outcome') : v.check === 'open' ? does('act') : does('done');
  return {
    v, primary, email, check, does,
    when: isTask(action) && action.dueAt ? fmtTaskDue(action.dueAt, now) : dueLabel(item, now),
    counts: item.record?.checklists?.length ? taskCounts(item.record) : null, // how far a client or a project with checklists is
    extra: [ // what only the menu holds
      ...(email ? [{ id: 'edit-email', label: 'Edit email', icon: 'Edit02', onSelect: does('editemail') }] : []),
      ...(isTask(action) && !action.taskId ? [{ id: 'edit', label: 'Edit task', icon: 'Edit02', onSelect: does('edittask') }] : []),
      ...(action.taskId ? [action.auto === false ? { id: 'auto', label: 'Auto (unpin)', icon: 'Zap', onSelect: does('auto') } : { id: 'pin', label: 'Pin as Next up', icon: 'Pin01', onSelect: does('pin') }] : []),
      ...(item.record?.checklists?.length || action.taskId ? [{ id: 'tasks', label: 'Open tasks', icon: 'CheckDone01', onSelect: does('tasks') }] : []),
    ],
  };
}

/** slim: the row is the check, the words and the menu, and its own action is at the top of the menu (a phone; and a computer, where the pane beside
    the list holds the buttons, so a name has the room). An email keeps its envelope, the one way to its send sheet that the Drafts rule's tests press. */
function NextRow({ item, phone, slim, current, now, act }) {
  const { action, lead } = item;
  const r = rowOf(item, act, now);
  const { v, primary, does } = r;
  const menu = [
    ...(slim && !r.email ? [{ id: 'primary', label: primary.label, icon: primary.icon, onSelect: primary.onClick }, 'divider'] : []),
    ...(r.email ? [{ id: 'send-email', label: 'Preview the email', icon: 'Mail01', onSelect: does('sendemail') }] : []),
    { id: 'done', label: 'Done', icon: 'Check', onSelect: does('done') },
    { id: 'snooze', label: 'Snooze a day', icon: 'Clock', onSelect: does('snooze') },
    { id: 'pick', label: 'Snooze until', icon: 'Calendar', onSelect: does('pick') },
    ...r.extra,
    'divider',
    { id: 'open', label: 'Open the record', icon: 'ArrowRight', onSelect: does('open') },
  ];
  return (
    <TaskRow as="div" variant={phone ? 'list' : 'card'} data-row-id={lead._id} data-task={item.id} className="nu-row" title={v.title} biz={bookedTag(lead) ? `${lead.business} · ${bookedTag(lead)}` : lead.business} data-booked-by={bookedTag(lead) ? 'billy' : undefined}
      when={r.when} whenTone={v.overdue ? 'late' : ''} overdue={v.overdue} current={current}
      kind={v.kind} openLabel={`${slim && !phone ? 'Show' : 'Open'} ${lead.business}, ${action.label}`} onOpen={does('show')}
      check={{ label: v.checkLabel, onClick: r.check }} actions={slim && !r.email ? [] : [{ ...primary, text: undefined }]} menu={menu}
      swipe={{ done: r.check, snooze: does('snooze'), hold: does('pick') }} swipeEnabled={phone}
      extra={r.counts ? <ProgressBar value={r.counts.pct} size="sm" tone={r.counts.done === r.counts.total ? 'booked' : 'progress'} className="nu-bar" aria-label={`${r.counts.done} of ${r.counts.total} tasks done`} /> : (action.taskId && v.pinned ? <span className="nu-pin" title="Pinned as Next up"><Icon icon="Pin01" size={12} /><span className="v-sr-only">Pinned.</span></span> : null)} />
  );
}

/* The pane's buttons: the one that finishes it is filled, then what helps, then the two snoozes; the rest is the menu. */
function paneOf(item, act, now) {
  const r = rowOf(item, act, now);
  const { v, primary, does } = r;
  const done = { icon: 'Check', text: 'Done', onClick: does('done') };
  const own = primary.none ? [] : [primary];
  const finish = r.email ? [primary, done] : v.check === 'outcome' ? [{ icon: 'CheckCircle', text: 'Log the outcome', onClick: r.check }, ...own] : v.check === 'open' ? [primary] : [done, ...own];
  const task = item.action.taskId ? (item.record.checklists || []).flatMap(l => l.items || []).find(x => x.id === item.action.taskId) : null;
  return {
    title: v.title, when: r.when, late: v.overdue, kind: v.kind, note: String(task?.note || item.action.note || ''),
    main: finish[0], more: [...finish.slice(1), { icon: 'Clock', text: 'Snooze a day', onClick: does('snooze') }, { icon: 'Calendar', text: 'Snooze until', onClick: does('pick') }],
    menu: [...(finish.includes(done) ? [] : [{ id: 'done', label: 'Done', icon: 'Check', onSelect: done.onClick }]), ...r.extra],
  };
}

const DAY_LABEL = (t) => { const d = new Date(t); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}`; };
const MEETING_TYPE = { call: 'call', video: 'video', 'in-person': 'in person' };

/* A meeting row: the business, the day and time and the type, Reschedule in the menu. The same events the Calendar reads. */
function MeetingRow({ e, onOpen, onReschedule }) {
  const items = [
    ...(e.kind === 'meeting' ? [{ id: 're', label: 'Reschedule', icon: 'Calendar', onSelect: onReschedule }] : []),
    ...(e.link ? [{ id: 'join', label: 'Join link', icon: 'ArrowRight', onSelect: () => window.open(e.link, '_blank', 'noopener') }] : []),
    { id: 'open', label: 'Open the record', icon: 'ArrowRight', onSelect: onOpen },
  ];
  const type = e.kind === 'calendly' ? 'calendly' : MEETING_TYPE[e.lead?.meeting?.type] || 'call';
  return (
    <Card as="div" padding={3} interactive className="nu-row nu-row--meet lay-card">
      <button type="button" className="v-stretch" onClick={onOpen} aria-label={`Open ${e.lead.business}, meeting ${fmtWeekdayDateTime(e.at)}`}>{`Open ${e.lead.business}`}</button>
      <Row gap={3} align="center" wrap={false} style={{ minWidth: 0 }}>
        <IconTile icon="CalendarCheck01" tone="booked" size="sm" />
        <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
          <span className="nu-biz lay-truncate">{e.lead.business}</span>
          <span className="nu-what lay-truncate">{fmtWeekdayDateTime(e.at)} · {type}</span>
        </Stack>
        <span className="v-above nu-ctl"><Menu label={`${e.lead.business} meeting actions`} items={items} /></span>
      </Row>
    </Card>
  );
}

/* A full dial list: its count against the target and Start. */
function ListReadyRow({ list, onStart, onOpen }) {
  return (
    <Card as="div" padding={3} className="nu-row nu-row--list lay-card">
      <Row gap={3} align="center" wrap={false} style={{ minWidth: 0 }}>
        <IconTile icon="Rows01" tone="booked" size="sm" />
        <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
          <span className="nu-biz lay-truncate">{list.name}</span>
          <span className="nu-what lay-truncate">{listCount(list)} of {list.target}, ready to start</span>
        </Stack>
        <span className="nu-ctl">
          <Button size="md" icon="Play" onClick={onStart} className="nu-start">Start</Button>
          <Menu label={`${list.name} actions`} items={[{ id: 'open', label: 'Open the list', icon: 'ArrowRight', onSelect: onOpen }]} />
        </span>
      </Row>
    </Card>
  );
}

/* The rows of the list in the order they are drawn: Today, Coming up (its days, then later or no date), Overdue. */
function sectionsOf(q, chip, query) {
  const f = (items) => filterItems(items, chip, query);
  const today = f(q.today); const dated = f(q.later); const rest = f([...q.beyond, ...q.undated]); const overdue = f(q.overdue);
  const days = [];
  for (const it of dated) { const k = dayKey(new Date(it.due)); let d = days.find(x => x.key === k); if (!d) { d = { key: k, label: DAY_LABEL(it.due), items: [] }; days.push(d); } d.items.push(it); }
  return { today, days, rest, overdue, order: [...today, ...dated, ...rest, ...overdue] };
}

/* The sections (prompt 3 of 3): Today, Coming up and Overdue with the same rows as Home, then the Meetings and the full lists. The chips (Calls, Emails, Money,
   Tasks) and the client search narrow the rows; a section with nothing is one line. */
function NextUpList({ S, total, chip, query, current, meetings, lists, phone, slim, now, act, onReschedule, onStartList, onOpenLists }) {
  const rows = (items) => items.map(it => <NextRow key={it.id} item={it} phone={phone} slim={slim} current={current === it.id} now={now} act={act} />);
  const line = (text) => <p className="nu-clear" role="status">{text}</p>;
  const section = (id, label, tone, count, body) => (
    <section key={id} className="nu-sec" aria-label={label}>
      <Row gap={2} align="center" className="nu-sec-head"><h2 className={`nu-group nu-group--${tone}`}>{label}</h2>{count > 0 && <span className="nu-count">{count}</span>}</Row>
      {body}
    </section>
  );
  const comingN = S.days.reduce((n, d) => n + d.items.length, 0) + S.rest.length;
  const filtered = chip !== 'all' || !!query.trim();
  /* Nothing to do and nothing booked: one empty state instead of five clear lines; a full list still shows under it. */
  const nothing = !total && !meetings.length;
  const listsSec = section('lists', 'Lists ready', 'neutral', lists.length, lists.length ? <Stack gap={2}>{lists.map(l => <ListReadyRow key={l._id} list={l} onStart={() => onStartList(l)} onOpen={onOpenLists} />)}</Stack> : line('No list is full yet.'));
  if (nothing) return <Stack gap={5} className="nu-list"><Card className="nu-empty"><EmptyState size="sm" icon="CheckCircle" title={COPY.empty['dashboard.next'].title} description={COPY.empty['dashboard.next'].description} action={{ label: COPY.empty['dashboard.next'].action, onClick: () => act('calls') }} /></Card>{listsSec}</Stack>;
  if (filtered && !S.order.length) return <Stack gap={5} className="nu-list"><Card><NoResults noun="tasks" query={query} filters={chip !== 'all' ? [TASK_CHIPS.find(c => c.id === chip)?.label] : []} onClear={() => act('clear')} /></Card></Stack>;
  return (
    <Stack gap={5} className="nu-list">
      {section('today', 'Today', 'today', S.today.length, S.today.length ? <Stack gap={2}>{rows(S.today)}</Stack> : line('Nothing due today.'))}
      {section('coming', 'Coming up', 'neutral', comingN, comingN ? <Stack gap={3}>{S.days.map(d => <Stack key={d.key} gap={2}><span className="nu-day">{d.label}</span>{rows(d.items)}</Stack>)}{S.rest.length > 0 && <Stack gap={2}><span className="nu-day">Later or no date</span>{rows(S.rest)}</Stack>}</Stack> : line('Nothing coming up.'))}
      {/* Less Clutter: Today, Coming up, Overdue, in that order (the same order as Home). */}
      {section('overdue', 'Overdue', 'danger', S.overdue.length, S.overdue.length ? <Stack gap={2}>{rows(S.overdue)}</Stack> : line('Nothing overdue.'))}
      {!filtered && section('meetings', 'Meetings', 'neutral', meetings.length, meetings.length ? <Stack gap={2}>{meetings.map(e => <MeetingRow key={e.id} e={e} onOpen={() => act('meeting', e)} onReschedule={() => onReschedule(e)} />)}</Stack> : line('No meetings coming up.'))}
      {!filtered && listsSec}
    </Stack>
  );
}

/* The skeleton has the shape the list had last time on this layout (localStorage): each section's rows, [what, the gap over it, its
   height], and the pane's two cards, so nothing moves when the rows land. The first time it is a guess at a normal day. */
const SHAPE_KEY = 'vz_today_shape';
const WHAT = [['.nu-day', 'day'], ['.nu-clear', 'line'], ['.nu-row--meet, .nu-row--list', 'two'], ['.nu-row', 'act']];
const times = (n, what) => Array.from({ length: n }, () => [what, 8]);
const FIRST = { secs: [[['act', 8, 99], ...times(2, 'act')], [['day', 8], ['act', 8, 99]], times(5, 'act'), times(2, 'two'), times(1, 'two')], pane: [] };
const layoutOf = (phone, split) => (phone ? 'phone' : split ? 'split' : 'wide');
const lastShape = (at) => { const o = readJSON(SHAPE_KEY, null)?.[at]; return Array.isArray(o?.secs) && o.secs.every(Array.isArray) && Array.isArray(o.pane) ? o : FIRST; };
function shapeNow(list) {
  const secs = [...list.querySelectorAll('.nu-sec')].map(sec => {
    const head = sec.querySelector('.nu-sec-head'); let end = head.offsetTop + head.offsetHeight;
    return [...sec.querySelectorAll('.nu-day, .nu-clear, .nu-row')].slice(0, 12).map(el => { const top = el.offsetTop - end; end = el.offsetTop + el.offsetHeight; return [WHAT.find(([is]) => el.matches(is))[1], top, el.offsetHeight]; });
  });
  return secs.length > 1 ? { secs, pane: [...list.closest('.db-page').querySelectorAll('.tk-card')].map(c => c.offsetHeight) } : null;
}
function NextUpSkeleton({ phone = false, split = false }) {
  const draw = {
    act: (height) => <div className="tr-row tr-row--card" style={{ height }}><div className="tr-inner"><SkeletonCircle size={26} /><div className="tr-body"><SkeletonBlock width="55%" height={24} /><SkeletonBlock width="40%" height={20} /><SkeletonBlock width="30%" height={22} /></div><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></div></div>,
    two: (height) => <Card as="div" padding={3} style={{ height }}><Row gap={3} align="center"><SkeletonBlock width={32} height={32} radius="var(--v-radius-md)" /><Stack gap={0} style={{ flex: 1 }}><SkeletonBlock width="55%" height={22} /><SkeletonBlock width="45%" height={19} /></Stack><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></Row></Card>,
    day: (height = 20) => <SkeletonBlock width={80} height={height} />,
    line: (height = 20) => <SkeletonBlock width={128} height={height} />,
  };
  return (
    <>
      {/* The search and the chips a computer opens with (prompt 3 of 3): same wrappers, same heights; a phone has neither (Less Clutter). */}
      {!phone && <Stack gap={2} className="nu-filters" aria-hidden="true"><SkeletonBlock height={44} radius="var(--v-radius-md)" /><Row gap={split ? 1 : 2} wrap={!split}>{TASK_CHIPS.map((c, i) => <SkeletonBlock key={c.id} width={(split ? [65, 62, 74, 76, 69] : [75, 72, 84, 86, 79])[i]} height={44} radius="var(--v-radius-pill)" className="nu-chip" />)}</Row></Stack>}
      <Stack gap={5} className="nu-list" aria-busy="true" aria-hidden="true">{lastShape(layoutOf(phone, split)).secs.map((rows, si) => (
        <div key={si}>
          <Row gap={2} align="center" className="nu-sec-head"><SkeletonBlock width={88} height={split ? 24 : 14} />{rows[0]?.[0] !== 'line' && <SkeletonBlock width={24} height={split ? 24 : 27} radius="var(--v-radius-pill)" />}</Row>
          {rows.map(([what, gap, height], i) => <div key={i} style={{ marginTop: gap }}>{draw[what]?.(height)}</div>)}
        </div>
      ))}</Stack>
    </>
  );
}

export default function AdminTasksHome({ leads, projects = [], posts = [], sets = [], loading, error, onRetry, onPatchLead, onPatchProject, onOpenLead }) {
  const shell = useShell();
  const toast = useToast();
  const [retry, retrying] = useRetry(onRetry);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const showSkel = useDelayedLoading(loading);
  const [picked, setPicked] = useState(null); // the row whose task is beside the list on a computer; none picked is the first one
  const [said, setSaid] = useState(''); // what the pane shows now, for a screen reader
  const [resched, setResched] = useState(null); // the meeting event a reschedule sheet is open for
  const [pick, setPick] = useState(null); // the item a snooze picker is open for
  const [taskEdit, setTaskEdit] = useState(null); // the item an Edit task sheet is open for
  const [pickDate, setPickDate] = useState('');
  const [chip, setChip] = useState('all'); // Calls, Emails, Money, Tasks (src/lib/taskRows.js)
  const [query, setQuery] = useState(''); // a client's name
  const now = Date.now();
  /* Less Clutter: Today's one top bar action on a phone is the calendar, which sits behind this tab. */
  const [filterOpen, setFilterOpen] = useState(false);
  useTopBar(phone ? { actions: [
    { id: 'filter', label: chip !== 'all' ? 'Filter, 1 on' : 'Filter', icon: 'FilterLines', badge: chip !== 'all' ? 1 : 0, onClick: () => setFilterOpen(true) },
    { id: 'calendar', label: 'Calendar', icon: 'Calendar', onClick: () => shell?.go?.('calendar') },
  ] } : null);
  /* Back from a client's page lands on the same task, with the same chip and search. */
  useScreenOrigin(() => ({ view: picked, filters: { chip, query } }));
  useRestore((o) => { if (o.view) setPicked(o.view); if (o.filters) { setChip(o.filters.chip || 'all'); setQuery(o.filters.query || ''); } });

  const q = useMemo(() => nextUpItems(leads || [], projects, sets, now), [leads, projects, sets]); // eslint-disable-line react-hooks/exhaustive-deps
  const calendlyEvents = shell?.calendly?.events; const shellPosts = shell?.posts; const shellLists = shell?.lists;
  const meetings = useMemo(() => { const start = new Date(now); start.setHours(0, 0, 0, 0); return buildEvents(leads || [], calendlyEvents || [], now, projects, shellPosts || []).filter(e => e.lead && (e.kind === 'meeting' || e.kind === 'calendly') && e.at >= start.getTime()); }, [leads, projects, calendlyEvents, shellPosts, now]);
  const listsReady = useMemo(() => openLists(shellLists || []).filter(isFull), [shellLists]);

  const S = sectionsOf(q, chip, query);
  const total = q.all.length + q.beyond.length + q.undated.length;
  /* The pane is never empty while there is a task: the picked row, else the first in the list, and a search that finds none keeps the one it had. */
  const order = S.order.length ? S.order : sectionsOf(q, 'all', '').order;
  const shown = desktop ? order.find(it => it.id === picked) || order[0] || null : null;
  const facts = useMemo(() => (shown ? clientFacts(shown.lead, projects, posts, now) : null), [shown?.lead, projects, posts]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (item) => { setPicked(item?.id || null); setSaid(item ? `${item.action.label}, ${item.lead.business}` : ''); };
  /* Done, snoozed or logged: when it is the task beside the list, the next one down opens (the one above at the end of the list).
     It moves as the write goes out, so the pane never shows the client's next step for a moment; a write that fails brings it back. */
  const moveOn = (item) => { if (!desktop || shown?.id !== item.id) return () => {}; const i = order.findIndex(it => it.id === item.id); show(order[i + 1] || order[i - 1] || null); return () => show(item); };
  const backs = useRef({});
  const outcome = useOutcomeLog({ leads, onPatchLead, onStart: (item) => { backs.current[item.id] = moveOn(item); }, onBack: (item) => backs.current[item.id]?.() });

  /* The writes: done stamps doneAt, a snooze moves dueAt and makes the
     action manual so the recompute leaves it be. Both optimistic through
     the shell's helpers, with a toast on failure. */
  /* The task system: a task action writes the task (the checklist), never the next action by hand; the rule recomputes from it. */
  const taskCtx = { projects, sets };
  const writeRecord = async (item, set, back) => {
    const ok = item.project ? await onPatchProject(item.project._id, set) : await onPatchLead(item.lead._id, set);
    if (!ok) { back?.(); toast.error(COPY.error.save); }
    return ok;
  };
  const writeAction = (item, next, back) => writeRecord(item, { nextAction: next }, back);
  const moveTask = (item, iso, back) => writeRecord(item, checklistsPatch(item.record, patchTask(item.record.checklists || [], item.action.taskId, { due: iso, notifiedAt: '' }), taskCtx), back);
  const taskDue = (item) => (item.record.checklists || []).flatMap(l => l.items || []).find(t => t.id === item.action.taskId)?.due || '';
  const openRecord = (item, why) => onOpenLead(item.lead, why);
  /* How the list came out, for the next time it loads. Not while a chip or a search narrows it. */
  const listRef = useRef(null);
  const drawn = loading || chip !== 'all' || query ? '' : S.order.map(it => it.id).join();
  useEffect(() => {
    const shape = drawn && listRef.current ? shapeNow(listRef.current) : null;
    if (shape) writeJSON(SHAPE_KEY, { ...readJSON(SHAPE_KEY, {}), [layoutOf(phone, desktop)]: shape });
  }, [drawn, phone, desktop]);
  const act = async (what, item, why) => {
    if (what === 'calls') { shell.go('calls'); return; }
    if (what === 'clear') { setChip('all'); setQuery(''); return; }
    if (what === 'show') { if (desktop) show(item); else openRecord(item); return; }
    if (what === 'open') { openRecord(item, why); return; }
    if (what === 'outcome') { if (desktop) outcome.ask(item); else openRecord(item, 'outcome'); return; }
    if (what === 'meeting') { openRecord({ lead: item.lead }, 'meeting'); return; }
    if (what === 'act') {
      const k = item.action.kind;
      if (k === 'build-concepts' && shell?.openConcepts) shell.openConcepts(item.lead);
      else if (k === 'log-outcome') openRecord(item, 'outcome');
      else if (k === 'chase-invoice') openRecord(item, 'payments');
      /* The stalled deal rule (CRM revamp, step 7) asks; the answer parks the deal for ninety days. */
      else if (k === 'custom' && item.action.label === 'Move to nurture?' && !item.project) { const ok = await onPatchLead(item.lead._id, { stage: 'nurture', nurture: { until: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10), reason: 'Stalled deal' }, nextAction: null, listId: '' }); if (ok) toast.success(`${item.lead.business} is in nurture for 90 days.`); else toast.error(COPY.error.save); }
      else if ((k === 'call' || k === 'callback') && item.lead.phone) window.location.href = telHref(item.lead.phone);
      else openRecord(item);
      return;
    }
    if (what === 'edittask') { setTaskEdit(item); return; }
    if (what === 'tasks') { shell?.openTasks?.(item.lead, item.project || undefined); return; }
    /* The email system (milestone 8), under the Drafts rule (email safety): Send opens the send sheet on the draft, where Rob reads it and
       taps Send now (the only door out); Edit opens the same sheet editing. Nothing here posts a send. */
    if (what === 'sendemail' || what === 'editemail') {
      const t = emailTaskOf(item.record, item.action.taskId);
      if (!t) { openRecord(item); return; }
      shell?.openSendSheet?.({ _id: t.emailId }, { startEdit: what === 'editemail', onChanged: () => onRetry?.() });
      return;
    }
    if (what === 'pin' && item.action.taskId) { const ok = await writeRecord(item, pinPatch(item.record, item.action.taskId, taskCtx)); if (ok) toast.success(`${item.action.label} pinned as Next up.`); return; }
    if (what === 'auto' && item.action.taskId) { const ok = await writeRecord(item, unpinPatch(item.record, taskCtx)); if (ok) toast.success('Back to auto: the task due soonest is the Next up.'); return; }
    if (what === 'done' && item.action.taskId) {
      const ok = await writeRecord(item, completePatch(item.record, item.action.taskId, true, taskCtx, now), moveOn(item));
      if (ok) toast.undo(`${item.action.label} done for ${item.lead.business}.`, () => writeRecord(item, completePatch(item.record, item.action.taskId, false, taskCtx, now)), { seconds: 6 });
      return;
    }
    if (what === 'snooze' && item.action.taskId) {
      const before = taskDue(item);
      const ok = await moveTask(item, new Date(Math.max(item.due, now) + DAY).toISOString(), moveOn(item));
      if (ok) toast.undo(`${item.lead.business} snoozed a day.`, () => moveTask(item, before), { seconds: 6 });
      return;
    }
    if (what === 'done') {
      const ok = await writeAction(item, { ...item.action, doneAt: new Date().toISOString() }, moveOn(item));
      if (ok) toast.undo(`${item.action.label} done for ${item.lead.business}.`, () => writeAction(item, { ...item.action, doneAt: '' }), { seconds: 6 });
      return;
    }
    if (what === 'snooze') {
      const ok = await writeAction(item, { ...item.action, dueAt: new Date(Math.max(item.due, now) + DAY).toISOString(), auto: false }, moveOn(item));
      if (ok) toast.undo(`${item.lead.business} snoozed a day.`, () => writeAction(item, item.action), { seconds: 6 });
      return;
    }
    if (what === 'pick') { setPick(item); setPickDate(''); }
  };
  const snoozeUntil = async (when) => {
    if (!pick || !when) return;
    const item = pick; setPick(null);
    if (item.action.taskId) {
      const before = taskDue(item);
      const ok = await moveTask(item, new Date(when).toISOString(), moveOn(item));
      if (ok) toast.undo(`${item.lead.business} snoozed until ${fmtDateTime(when)}.`, () => moveTask(item, before), { seconds: 6 });
      return;
    }
    const ok = await writeAction(item, { ...item.action, dueAt: new Date(when).toISOString(), auto: false }, moveOn(item));
    if (ok) toast.undo(`${item.lead.business} snoozed until ${fmtDateTime(when)}.`, () => writeAction(item, item.action), { seconds: 6 });
  };

  const styles = <style>{dbStyles + taskPaneStyles}</style>;
  /* One shell for every state on a computer: the list, and the task beside it when there is one. */
  const split = (list, pane) => (
    <PageShell className="aa-main aa-main--wide db-page">
      <div className="v-split db-split"><ScrollArea wide className="db-list">{list}</ScrollArea>{pane}</div>
      {styles}
    </PageShell>
  );
  if (loading) {
    if (desktop) return split(showSkel && <NextUpSkeleton split />, <QuickLook open pane label="The task">{showSkel && <TaskPane.Skeleton heights={lastShape('split').pane} />}</QuickLook>);
    return <div className="aa-main aa-main--wide lay-scroll db-page" aria-busy="true"><div className="lay-content lay-content--wide">{showSkel && <div className="db-next nu-flat"><NextUpSkeleton phone={phone} /></div>}</div>{styles}</div>;
  }
  if (error && !(leads || []).length) {
    const err = <Card><ErrorState title={COPY.error.leads.title} description={COPY.error.leads.description} onRetry={retry} retrying={retrying} /></Card>;
    return desktop ? split(err) : <div className="aa-main aa-main--wide lay-scroll db-page"><div className="lay-content lay-content--wide">{err}</div>{styles}</div>;
  }

  /* Less Clutter: on a phone the five chips are one Filter sheet behind the top bar's Filter button, and the client search is the
     shell's Search (which finds tasks). A computer keeps the search and the chips above its queue. */
  const chipCount = (id) => filterItems([...q.overdue, ...q.today, ...q.later, ...q.beyond, ...q.undated], id, '').length;
  const filterSheet = phone && (
    <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter" noun="tasks"
      groups={[{ id: 'show', label: 'Show', single: true, base: 'all', options: TASK_CHIPS.map(c => ({ id: c.id, label: c.label, count: chipCount(c.id) })) }]}
      value={{ show: chip }} onChange={(_, next) => setChip(next || 'all')} onClear={() => setChip('all')} resultCount={chipCount(chip)} />
  );
  const filters = phone ? null : (
    <Stack gap={2} className="nu-filters">
      <ListSearch value={query} onChange={setQuery} placeholder="Search clients" label="Search clients" />
      <Row gap={desktop ? 1 : 2} wrap={!desktop} role="group" aria-label="Show">{TASK_CHIPS.map(c => <Chip key={c.id} label={c.label} selected={chip === c.id} onClick={() => setChip(c.id)} className={`nu-chip nu-chip--${c.id}`} />)}</Row>
    </Stack>
  );
  const list = <NextUpList S={S} total={total} chip={chip} query={query} current={shown?.id} meetings={meetings} lists={listsReady} phone={phone} slim={phone || desktop} now={now} act={act} onReschedule={setResched} onStartList={(l) => shell.go('calls', { listId: String(l._id) })} onOpenLists={() => shell.go('lists')} />;
  const taskSheet = taskEdit && <TaskSheet business={taskEdit.lead.business} task={taskEdit.action} onClose={() => setTaskEdit(null)} onSave={(na) => writeAction(taskEdit, na)} onDone={() => writeAction(taskEdit, { ...taskEdit.action, doneAt: new Date().toISOString() })} />;
  const reschedSheet = resched && <RescheduleSheet lead={resched.lead} onClose={() => setResched(null)} onSave={async (m) => { const l = resched.lead; const ok = await onPatchLead(l._id, { meeting: { date: '', time: '', type: 'call', location: '', ...(l.meeting || {}), ...m } }); if (ok) { setResched(null); toast.success('Meeting updated.'); } else toast.error(COPY.error.save); }} />;
  const picker = pick && (
    <Sheet open onClose={() => setPick(null)} title="Snooze until" description={`${pick.action.label}, ${pick.lead.business}`} label="Snooze until"
      footer={<Row gap={2} justify="end" wrap><Button variant="ghost" onClick={() => setPick(null)}>Cancel</Button><Button onClick={() => snoozeUntil(pickDate ? new Date(`${pickDate}T09:00`).getTime() : null)} disabled={!pickDate}>Snooze</Button></Row>}>
      <Stack gap={3}>
        <Stack gap={2}>{SNOOZES.map(o => <Button key={o.id} variant="secondary" full onClick={() => snoozeUntil(o.at(now).getTime())}>{o.label}</Button>)}</Stack>
        <Input label="Or pick a day (9am)" type="date" value={pickDate} min={dayKey(new Date())} onChange={(e) => setPickDate(e.target.value)} />
      </Stack>
    </Sheet>
  );

  const sheets = <>{filterSheet}{picker}{outcome.sheets}{reschedSheet}{taskSheet}</>;

  if (desktop) {
    return (
      <>
        {split(<>{total > 0 && filters}<div ref={listRef}>{list}</div></>, shown && (
          <QuickLook open pane id={shown.id} label="The task">
            <TaskPane t={paneOf(shown, act, now)} f={facts} project={shown.project} onFull={() => openRecord(shown)} />
          </QuickLook>
        ))}
        <p className="v-sr-only" role="status">{said}</p>
        {sheets}
      </>
    );
  }
  return (
    <div className="aa-main aa-main--wide lay-scroll db-page">
      <div className="lay-content lay-content--wide">
        <Stagger className="v-stack" style={{ gap: 'var(--v-space-5)' }}>
          <div className="db-next nu-flat">{filters}<div ref={listRef}>{list}</div></div>
        </Stagger>
      </div>
      {sheets}
      {styles}
    </div>
  );
}

const dbStyles = `
  .db-page { --v-stack-gap: var(--v-space-5); }
  /* The list beside the task: wide enough for a whole name, on two lines when it is long; the task has the rest. */
  .db-split { --v-pane-list: clamp(400px, 32vw, 460px); }
  .db-split .v-quick-scroll { padding: var(--v-gutter); }
  /* The five chips are one row in the list's column, and its headings read like Home's. */
  .db-split .nu-chip { flex: 1 1 auto; justify-content: center; padding: 0 var(--v-space-2); }
  .db-split .nu-group { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); letter-spacing: var(--v-ls-lg); text-transform: none; color: var(--v-text); }
  .db-split .nu-group--danger { color: var(--v-status-danger-text); }
  .db-split .nu-day { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); letter-spacing: 0; text-transform: none; font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .db-split .tr-title, .db-split .tr-biz { white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  /* Next up rows */
  .nu-group { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .nu-group--danger { color: var(--v-status-danger-text); }
  .nu-count { font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); color: var(--v-text-3); background: var(--v-surface-3); border-radius: var(--v-radius-pill); padding: 1px 8px; }
  .nu-clear { margin: 0; font-size: var(--v-text-sm); color: var(--v-text-2); }
  .nu-bar { margin-top: var(--v-space-1); max-width: 220px; }
  .nu-pin { display: inline-flex; color: var(--v-status-progress-text); }
  .nu-row { text-align: left; }
  .nu-row.is-overdue { border-color: var(--v-status-danger-text); }
  .nu-filters { margin-bottom: var(--v-space-3); }
  .nu-biz { font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .nu-what { font-size: var(--v-text-sm); color: var(--v-text-2); }
  .nu-due { font-size: var(--v-text-xs); color: var(--v-text-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nu-ctl { display: inline-flex; align-items: center; gap: var(--v-space-1); flex-shrink: 0; }
  /* The six sections: every one open, a day label inside This week, one line when empty. */
  .nu-sec { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .nu-sec-head { min-height: 21px; }
  .nu-day { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-2); }
  .nu-row--list { gap: 0; }
  /* The phone (Less Clutter): flat rows. A section is a sentence case heading and its rows under hairlines; no card holds a card. */
  .nu-flat .nu-group { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); text-transform: none; font-weight: var(--v-weight-bold); color: var(--v-text); }
  .nu-flat .nu-group--danger { color: var(--v-status-danger-text); }
  .nu-flat .nu-sec-head { min-height: var(--v-lh-xl); }
  .nu-flat .nu-count { background: none; padding: 0; font-size: var(--v-text-md); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .nu-flat .nu-day { text-transform: none; letter-spacing: 0; font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .nu-flat .nu-sec > .v-stack, .nu-flat .nu-sec .v-stack .v-stack { gap: 0; }
  .nu-flat .nu-sec > .v-stack > .v-stack + .v-stack { margin-top: var(--v-space-4); }
  .nu-flat .nu-row.lay-card { padding: var(--v-space-3) 0; border: 0; border-top: 1px solid var(--v-border); border-radius: 0; background: transparent; box-shadow: none; }
  .nu-flat .nu-row.is-overdue { border-color: var(--v-border); }
  .nu-flat .nu-empty { border: 0; background: transparent; box-shadow: none; padding: 0; }
  .nu-start { flex-shrink: 0; }
`;
