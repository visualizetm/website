import { useEffect, useMemo, useState } from 'react';
import {
  PageShell, ScrollArea, Section, Stack, Row, Card, ListBar, FilterSheet, filterCount, Pill, Menu, Button, Table, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, SegmentedControl, LogoTile, useDelayedLoading, useMediaQuery, useRetry,
} from '../ui';
import { COPY } from '../shared/copy';
import { PROJECT_STAGES, INVOICE_STATUSES } from '../shared/semantics';
import { money } from '../shared/format';
import { fmtDate, relativeTime } from '../shared/dates';
import { apiFetch } from '../shared/api';
import { useShell, useTopBar } from '../shell/ShellContext';
import HoldRow from '../components/HoldRow';
import ListSearch, { matchesList, matchLine } from '../components/ListSearch';
import TaskSheet from '../components/TaskSheet';
import { isTask } from '../lib/tasks';
import { useScreenOrigin, useRestore } from '../shell/nav-history';
import { invoicesOf, invoiceStatus, nextUnpaidInvoice, invoicesPastDue } from '../lib/invoices';
import { liveNextAction } from '../lib/nextAction';
import { packageOf } from '../shared/pricing';
import { segmentOf } from '../lib/segment';
import { logoOf } from '../lib/clientLogo';
import { owesOf, nextStepOf } from '../lib/clientStanding';
import WorkBoard, { WorkCard, rememberBoard, workBoardStyles } from '../components/work/WorkBoard';
import { stepWords } from '../components/work/words';

/* Projects (CRM revamp, step 7): every project on one screen. A desktop
 * shows a table (Client, Package, Stage, Next action, Next invoice, Last
 * touch) sorted overdue first then by the next invoice's day, with a
 * summary strip above it; a phone shows the same as cards. A row opens the
 * client record on its Projects fold.
 * Less Clutter: one meta line (open, due this week, past due), one segment (Open, Retainers, Done, each with its count) and a
 * Filter button; the stage, Unpaid, Overdue and Show archived live in the Filter sheet, never as a chip wall. A phone's rows
 * are flat and New project is the + beside the tabs. A search looks across the three views.
 * Desktop job: from 1024px the open projects are a board by stage, Kickoff to Delivery (src/components/work/WorkBoard.jsx): the logo,
 * the name, the job, the next step and what they owe. The table is its second view, remembered; Retainers, Done and a search are always
 * the table. A card opens what a row opens; the stage changes on the record, not by a drag. */
const BOARD_STAGES = PROJECT_STAGES.filter(s => s.id !== 'delivered');
const BOARD_KEY = 'vz_projects_board'; const VIEW_KEY = 'vz_projects_view';
const readView = () => { try { return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'board'; } catch { return 'board'; } };
const SEGS = [{ id: 'open', label: 'Open' }, { id: 'retainer', label: 'Retainers' }, { id: 'done', label: 'Done' }];
const inSeg = (r, id) => (id === 'retainer' ? r.p.kind === 'retainer' : id === 'done' ? r.p.kind !== 'retainer' && r.p.stage === 'delivered' : r.p.kind !== 'retainer' && r.p.stage !== 'delivered');
const DAY = 864e5;
const fmtDay = (s) => (s ? fmtDate(`${String(s).slice(0, 10)}T12:00:00`) : '');
export const projectIsOverdue = (p, ctx, now = Date.now()) => { const a = liveNextAction(p, ctx, now); return !!a && !a.doneAt && !!a.dueAt && new Date(a.dueAt).getTime() < now; };
export const overdueProjects = (projects, ctx, now = Date.now()) => (projects || []).filter(p => !p.archived && projectIsOverdue(p, ctx, now)).length;
const lastTouchOf = (p) => [p.updatedAt, p.createdAt, ...(p.revisions?.log || []).map(r => r.at), ...invoicesOf(p).map(i => i.paidAt)].filter(Boolean).map(v => new Date(v).getTime()).filter(t => !Number.isNaN(t)).sort((a, b) => b - a)[0] || 0;

export default function AdminProjects({ projects = [], leads = [], loading = false, error = false, onRetry, onOpen, onNew, onPatch }) {
  const shell = useShell();
  const [retry, retrying] = useRetry(onRetry);
  const showSkel = useDelayedLoading(loading);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const [view, setView] = useState(readView);
  const pickView = (id) => { setView(id); try { localStorage.setItem(VIEW_KEY, id); } catch { /* the choice just does not survive a reload */ } };
  const [showArchived, setShowArchived] = useState(false);
  const [archived, setArchived] = useState(null); // loaded on demand
  const [q, setQ] = useState('');
  const [taskFor, setTaskFor] = useState(null); // the project a Set task sheet is open for
  useTopBar(null);
  useScreenOrigin(() => ({ filters: { showArchived, q } }));
  useRestore((o) => { if (o.filters) { setShowArchived(!!o.filters.showArchived); setQ(o.filters.q || ''); } });
  const now = Date.now();
  const ctx = useMemo(() => ({ projects, sets: shell?.sets || [], leads: leads || [] }), [projects, shell?.sets, leads]);
  const byId = useMemo(() => new Map((leads || []).map(l => [String(l._id), l])), [leads]);
  useEffect(() => { if (showArchived && archived === null) apiFetch('/api/admin/projects?archived=1').then(r => setArchived(r.ok ? (r.data?.items || []) : [])); }, [showArchived, archived]);
  const rows = useMemo(() => {
    const list = [...(projects || []).filter(p => !p.archived), ...(showArchived ? (archived || []) : [])];
    return list.map(p => {
      const lead = byId.get(String(p.leadId)) || null;
      const action = liveNextAction(p, ctx, now);
      const overdue = !!action && !action.doneAt && !!action.dueAt && new Date(action.dueAt).getTime() < now;
      const next = nextUnpaidInvoice(invoicesOf(p), now);
      return { p, lead, action, overdue, next, nextKey: next?.dueAt || '9999-99-99', touch: lastTouchOf(p) };
    }).sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.nextKey.localeCompare(b.nextKey) || b.touch - a.touch);
  }, [projects, archived, showArchived, byId, ctx, now]);
  const allRows = rows;
  /* The segment is the view; the Filter sheet narrows inside it: any of the stages, Unpaid (a sent line not yet paid), Overdue (the next action is late). */
  const [picked, setPicked] = useState('');
  const [filters, setFilters] = useState({ stage: [], only: [] });
  const [filterOpen, setFilterOpen] = useState(false);
  const segCounts = Object.fromEntries(SEGS.map(c => [c.id, allRows.filter(r => inSeg(r, c.id)).length]));
  const seg = segmentOf(picked, SEGS.map(c => c.id), segCounts);
  const only = (r, id) => (id === 'unpaid' ? !!r.next && invoiceStatus(r.next, now) !== 'draft' : r.overdue);
  const passes = (r) => (!filters.stage.length || filters.stage.includes(r.p.stage)) && filters.only.every(id => only(r, id));
  const searching = !!q.trim();
  const searched = useMemo(() => (searching ? allRows.filter(r => (r.lead && matchesList(r.lead, q)) || String(r.p.name || '').toLowerCase().includes(q.trim().toLowerCase())) : allRows), [allRows, q, searching]);
  const shown = useMemo(() => searched.filter(r => (searching || inSeg(r, seg)) && passes(r)), [searched, seg, filters, searching]); // eslint-disable-line react-hooks/exhaustive-deps
  const inView = allRows.filter(r => inSeg(r, seg));
  const groups = [
    { id: 'only', label: 'Only', options: [{ id: 'unpaid', label: 'Unpaid', count: inView.filter(r => only(r, 'unpaid')).length }, { id: 'overdue', label: 'Overdue', count: inView.filter(r => only(r, 'overdue')).length }] },
    ...(seg === 'open' ? [{ id: 'stage', label: 'Stage', options: PROJECT_STAGES.filter(st => st.id !== 'delivered').map(st => ({ id: st.id, label: st.label, count: inView.filter(r => r.p.stage === st.id).length })) }] : []),
    { id: 'more', label: 'Also show', options: [{ id: 'archived', label: 'Archived projects', count: showArchived && archived ? archived.length : undefined }] },
  ];
  const fValue = { ...filters, more: showArchived ? ['archived'] : [] };
  const fCount = filterCount(groups, fValue);
  const onFilter = (gid, next) => { if (gid === 'more') setShowArchived(next.includes('archived')); else setFilters(f => ({ ...f, [gid]: next })); };
  const clearAll = () => { setQ(''); setFilters({ stage: [], only: [] }); setShowArchived(false); };
  const summary = useMemo(() => {
    const live = (projects || []).filter(p => !p.archived);
    const open = live.filter(p => p.stage !== 'delivered').length;
    const weekEnd = now + 7 * DAY;
    let dueWeek = 0; let pastDue = 0;
    for (const p of live) {
      const lines = invoicesOf(p);
      if (invoicesPastDue(lines, now).length) pastDue++;
      for (const s of lines) { const st = invoiceStatus(s, now); if (st === 'paid' || st === 'draft' || !s.dueAt) continue; const t = new Date(`${s.dueAt}T12:00:00`).getTime(); if (t <= weekEnd) dueWeek += Number(s.amount) || 0; }
    }
    return { open, dueWeek, pastDue };
  }, [projects, now]);
  const open = (r) => { if (r.lead) onOpen?.(r.lead, 'projects'); };
  const stagePill = (p) => (p.kind === 'retainer' ? <Pill tone="callback" label="Retainer" size="sm" icon="RefreshCw01" /> : <Pill id={p.stage} list={PROJECT_STAGES} size="sm" />);
  const actionCell = (r) => (r.action && !r.action.doneAt ? <span className={`pj-action${r.overdue ? ' is-overdue' : ''}`}>{r.action.label}{r.action.dueAt ? `, ${fmtDate(r.action.dueAt)}` : ''}</span> : <span className="pj-muted">Nothing due</span>);
  const invoiceCell = (r) => (r.next ? <Row gap={2} align="center" wrap><span>{money(r.next.amount)}, {fmtDay(r.next.dueAt)}</span><Pill id={invoiceStatus(r.next, now)} list={INVOICE_STATUSES} size="sm" /></Row> : <span className="pj-muted">None</span>);
  const columns = [
    { id: 'client', label: 'Client', sticky: true, always: true, render: (r) => <span className="pj-client pj-client--cell">{r.lead?.business || 'Unknown client'}</span> },
    { id: 'package', label: 'Package', render: (r) => packageOf(r.p.packageId)?.label || r.p.name || '' },
    { id: 'stage', label: 'Stage', width: 150, render: (r) => <Row gap={1} align="center">{stagePill(r.p)}{r.p.archived && <Pill tone="neutral" label="Archived" size="sm" icon={false} />}</Row> },
    { id: 'action', label: 'Next action', render: actionCell },
    { id: 'invoice', label: 'Next invoice', render: invoiceCell },
    { id: 'touch', label: 'Last touch', hidden: true, render: (r) => (r.touch ? relativeTime(r.touch) : '') },
  ];
  const rowMenu = (r) => [
    { id: 'open', label: 'Open the client', icon: 'ArrowRight', disabled: !r.lead, onSelect: () => open(r) },
    { id: 'money', label: 'Open Money', icon: 'CurrencyDollar', disabled: !r.lead, onSelect: () => { if (r.lead) onOpen?.(r.lead, 'payments'); } },
    ...(shell?.openCompose ? [{ id: 'email', label: 'Email', icon: 'Mail01', disabled: !r.lead, onSelect: () => { if (r.lead) shell.openCompose(r.lead, { project: r.p }); } }] : []),
    ...(shell?.openTasks ? [{ id: 'tasks', label: 'Tasks', icon: 'CheckDone01', disabled: !r.lead, onSelect: () => { if (r.lead) shell.openTasks(r.lead, r.p); } }] : []),
    ...(onPatch ? [{ id: 'task', label: isTask(r.action) && !r.action.doneAt ? 'Edit task' : 'Set task', icon: 'CheckCircle', onSelect: () => setTaskFor(r) }] : []),
  ];
  const boardOn = desktop && view === 'board' && seg === 'open' && !searching;
  const owesWords = (r) => { const o = owesOf(r.lead, [r.p], now); return o.amount ? { text: `${COPY.clients.owes} ${money(o.amount)}${o.late ? ', late' : ''}`, tone: o.late ? 'danger' : undefined } : { text: COPY.clients.owesNothing }; };
  const board = boardOn ? BOARD_STAGES.map(st => ({ id: st.id, label: st.label, items: shown.filter(r => (BOARD_STAGES.some(x => x.id === r.p.stage) ? r.p.stage : 'kickoff') === st.id).map(r => (
    <WorkCard key={r.p._id} id={r.lead?._id} name={r.lead?.business || 'Unknown client'} onOpen={() => open(r)} className="pj-bcard"
      logo={<LogoTile size="sm" src={logoOf(r.lead)} name={r.lead?.business || ''} />} sub={`${r.p.name || packageOf(r.p.packageId)?.label || 'Project'}${r.p.archived ? ', archived' : ''}`}
      next={stepWords(r.lead ? nextStepOf(r.lead, [r.p], now)?.action : r.action, now)} foot={owesWords(r)} action={<Menu label={`Actions for ${r.lead?.business || 'project'}`} items={rowMenu(r)} />} />
  )) })) : null;
  useEffect(() => { if (board && !loading && shown.length) rememberBoard(BOARD_KEY, board); });
  const E = COPY.empty['projects.none'];
  const strip = showSkel ? <p className="pj-strip" aria-hidden="true"><SkeletonBlock width={300} height={27} /></p> : (
    <p className="pj-strip" role="status">{summary.open} open, {money(summary.dueWeek)} due this week, {summary.pastDue} past due</p>
  );
  const body = showSkel ? (
    desktop && view === 'board' ? <WorkBoard.Skeleton storageKey={BOARD_KEY} fallback={[1, 1, 1, 1, 0]} logo />
      : desktop ? <div aria-busy="true"><Table.Skeleton rows={4} cols={5} selectable={false} actions /></div>
      : <div className="pj-stack" aria-busy="true">{[1, 2, 3, 4].map(i => <div key={i} className="pj-card" style={{ height: 150, boxSizing: 'border-box', overflow: 'hidden' }}><Stack gap={2}><Row gap={2} justify="between" align="start"><SkeletonBlock width="55%" height={22} /><SkeletonBlock width={72} height={22} radius="var(--v-radius-pill)" /></Row><SkeletonBlock width="40%" height={18} /><SkeletonBlock width="70%" height={18} /><Row gap={2} align="center"><SkeletonBlock width={110} height={18} /><SkeletonBlock width={56} height={22} radius="var(--v-radius-pill)" /></Row><SkeletonBlock width="45%" height={14} /></Stack></div>)}</div>
  ) : error && !projects.length ? (
    <Card><ErrorState title={COPY.error.projects.title} description={COPY.error.projects.description} onRetry={retry} retrying={retrying} /></Card>
  ) : !shown.length && allRows.length ? (
    <NoResults noun="projects" query={q} filters={searching ? [] : [SEGS.find(c => c.id === seg)?.label, ...filters.only.map(id => (id === 'unpaid' ? 'Unpaid' : 'Overdue')), ...filters.stage.map(id => PROJECT_STAGES.find(x => x.id === id)?.label || id)].filter(Boolean)} onClear={clearAll} />
  ) : !shown.length ? (
    <Card><EmptyState icon="Folder" title={E.title} description={E.description} action={{ label: E.action, icon: 'Briefcase01', onClick: () => shell?.go('clients') }} /></Card>
  ) : board ? (
    <WorkBoard columns={board} emptyLabel={(name) => `${name}, no projects`} />
  ) : desktop ? (
    <Table aria-label="Projects" columns={columns} rows={shown} rowKey={(r) => String(r.p._id)} rowId={(r) => r.lead?._id} storageKey="vz_projects_cols" onRowClick={open} rowActions={(r) => <Menu label={`Actions for ${r.lead?.business || 'project'}`} items={rowMenu(r)} />} rowClassName={(r) => (r.overdue ? 'pj-row-overdue' : '')} />
  ) : (
    <Stagger className="pj-stack" cap={6}>
      {shown.map(r => (
        <HoldRow key={r.p._id} title={r.lead?.business || 'Unknown client'} items={rowMenu(r)}>
        <article className={`pj-card${r.overdue ? ' is-overdue' : ''}`} data-row-id={r.lead?._id}>
          <button type="button" className="v-stretch" onClick={() => open(r)} aria-label={`Open ${r.lead?.business || 'project'}`}>{`Open ${r.lead?.business || 'project'}`}</button>
          <Stack gap={1}>
            <Row gap={2} justify="between" align="start"><span className="pj-client lay-truncate">{r.lead?.business || 'Unknown client'}</span><span className="v-above">{stagePill(r.p)}</span></Row>
            <span className="pj-pkg">{packageOf(r.p.packageId)?.label || r.p.name || ''}{r.p.archived ? ', archived' : ''}</span>
            <span className="pj-line">{actionCell(r)}</span>
            <span className="pj-line">{invoiceCell(r)}</span>
            <span className="pj-muted">{r.touch ? `Last touch ${relativeTime(r.touch)}` : ''}</span>
          </Stack>
        </article>
        </HoldRow>
      ))}
    </Stagger>
  );
  return (
    <PageShell className="aa-main aa-main--wide pj-shell">
      <ScrollArea wide>
        {/* One meta line. On a computer New project sits beside it; on a phone it is the + beside the tabs. */}
        {!phone && <Section loading={showSkel} description={showSkel ? undefined : searching ? matchLine(rows.length, 'projects', shown.length) : `${rows.filter(r => !r.p.archived).length} in the list`}
          action={onNew && <Button icon="Plus" onClick={onNew} className="pj-new">New project</Button>} />}
        {strip}
        {showSkel ? <div aria-busy="true" aria-hidden="true"><SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" /></div> : <ListSearch value={q} onChange={setQ} placeholder="Search client, project" label="Search projects" className="pj-search" />}
        {showSkel ? <div className="pj-controls"><ListBar.Skeleton filter width={desktop ? 271 : 290} />{desktop && <SkeletonBlock width={139} height={50} radius="var(--v-radius-md)" />}</div> : allRows.length > 0 && (
          <div className="pj-controls"><ListBar segments={SEGS.map(c => ({ ...c, count: segCounts[c.id] }))} value={searching ? '' : seg} onChange={(id) => { setQ(''); setPicked(id); setFilters(f => ({ ...f, stage: [] })); }} filter={{ count: fCount, onOpen: () => setFilterOpen(true) }} className="pj-bar" />
            {desktop && seg === 'open' && !searching && <SegmentedControl label="Show as" options={[{ id: 'board', label: 'Board' }, { id: 'table', label: 'Table' }]} value={view} onChange={pickView} className="pj-view" />}</div>
        )}
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="projects" resultCount={shown.length} groups={groups} value={fValue} onChange={onFilter} onClear={() => { setFilters({ stage: [], only: [] }); setShowArchived(false); }} />
        {body}
      </ScrollArea>
      {taskFor && <TaskSheet business={`${taskFor.lead?.business || 'Project'}, ${taskFor.p.name}`} task={isTask(taskFor.action) && !taskFor.action.doneAt ? taskFor.action : null} onClose={() => setTaskFor(null)} onSave={(na) => onPatch(taskFor.p._id, { nextAction: na })} onDone={isTask(taskFor.action) && !taskFor.action.doneAt ? () => onPatch(taskFor.p._id, { nextAction: { ...taskFor.action, doneAt: new Date().toISOString() } }) : null} />}
      <style>{pjStyles}</style>
    </PageShell>
  );
}

const pjStyles = `${workBoardStyles}
  .pj-shell.aa-main { display: flex; flex-direction: column; }
  .pj-strip { margin: 0 0 var(--v-space-3); font-family: var(--v-font-display); font-size: var(--v-text-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); font-variant-numeric: tabular-nums; }
  .pj-client { font-weight: var(--v-weight-semibold); color: var(--v-text); min-width: 0; }
  .pj-client--cell { display: block; white-space: normal; overflow-wrap: break-word; }
  .pj-controls { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); min-width: 0; }
  .pj-controls > .v-lbar { flex: 1 1 auto; }
  .pj-pkg { font-size: var(--v-text-sm); color: var(--v-text-2); }
  .pj-line { font-size: var(--v-text-sm); color: var(--v-text-2); }
  .pj-muted { font-size: var(--v-text-xs); color: var(--v-text-3); }
  .pj-action { color: var(--v-status-progress-text); }
  .pj-action.is-overdue { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .pj-row-overdue .v-td:first-child { box-shadow: inset 3px 0 0 var(--v-status-danger-solid); }
  /* A phone's rows are flat (Less Clutter): a hairline between, no card; a late one keeps its red action line. */
  .pj-stack { display: flex; flex-direction: column; min-width: 0; }
  .pj-stack > .v-stagger-item { display: contents; }
  .pj-card { position: relative; padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); background: var(--v-ground); }
  .pj-card:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-md); }
`;
