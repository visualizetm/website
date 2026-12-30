import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import {
  PageShell, ScrollArea, Section, Stack, Row, Card, Pill, Button, Menu, Table, Sheet, ListBar, FilterSheet, LogoTile, SkeletonBlock, EmptyState, NoResults, ErrorState, Stagger, CollapsiblePane, useDelayedLoading, useMediaQuery, useToast, useRetry,
} from '../ui';
import { COPY } from '../shared/copy';
import ListSearch, { matchLine } from '../components/ListSearch';
import { useTopBar, useShell } from '../shell/ShellContext';
import { useSelection, useScreenOrigin, useRestore } from '../shell/nav-history';
import ClientCard, { clientLine } from '../components/ClientCard';
import HoldRow from '../components/HoldRow';
import { clientRowPill, clientTileStatus, needsRobFirst } from '../lib/clientRowPill';
import { logoOf } from '../lib/clientLogo';
import LeadDetail from '../components/LeadDetail';
import LeadForm from '../components/LeadForm';
import { defaultLead } from '../lib/defaultLead';
import { money } from '../shared/format';
import { fmtDate } from '../shared/dates';
import { matchesSearch } from '../lib/leads';
import { isClientLead, lifetimeValue, CLIENT_FILTERS, clientPasses, localDate } from '../lib/projects';
import { formatPhone, telHref } from '../shared/phone';

/* Clients (Prompt 10): the paid side of the business. A client is a
 * call_leads document with stage 'client'; projects, payments, retainers and
 * deliverables render through LeadDetail's client mode. */

const fmtDay = (s) => { const d = localDate(s); return d ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''; };
/* Less Clutter: one segment (All, Needs you, Retainers); every older filter (active project, posts to approve, delivered, paused, owes,
   ready to deliver) is one choice in the Filter sheet. A phone shows the clients as a two column grid of logo tiles, the ones that need
   Rob first; a computer keeps the table with a logo in each row. */
const SEGS = [{ id: 'all', label: 'All' }, { id: 'needs', label: 'Needs you' }, { id: 'retainer', label: 'Retainers' }];
const DOT = { red: 'var(--v-status-danger-solid)', yellow: 'var(--v-status-new-solid)', green: 'var(--v-status-booked-solid)', grey: 'var(--v-text-3)' };

export default function AdminClients({
  leads, submissions = [], loading, error, onRetry, projects = [], posts = [], onCreateProject, onPatchProject, onRefreshProjects,
  onPatch, onCreate, onDelete, onRefresh, onLinkSubmission, onGo, createPreset,
}) {
  const shell = useShell();
  const toast = useToast();
  const [retry, retrying] = useRetry(onRetry);
  const E = (k) => COPY.empty[k];
  const desktop = useMediaQuery('(min-width: 1024px)');
  const wide = useMediaQuery('(min-width: 1280px)');
  /* Back (done once): the open record rides on the history entry; a row tap pushes, Back pops. */
  const { selId, entry: openEntry, open: openSel, close } = useSelection('clients');
  const [creating, setCreating] = useState(false);
  /* The sidebar's Projects and Planner entries are this screen with a filter (?filter=active, ?filter=planner). */
  const location = useLocation();
  const urlFilter = new URLSearchParams(location.search).get('filter');
  const [filter, setFilter] = useState(CLIENT_FILTERS.some(([id]) => id === urlFilter) ? urlFilter : 'all');
  useEffect(() => { if (CLIENT_FILTERS.some(([id]) => id === urlFilter)) setFilter(urlFilter); else if (urlFilter === null) setFilter('all'); }, [urlFilter]);
  const [q, setQ] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [seg, setSeg] = useState('all');
  const phone = useMediaQuery('(max-width: 767px)');
  const showSkel = useDelayedLoading(loading); // projects load after leads, and the counts need both
  const pending = loading && !showSkel;
  const now = Date.now();

  const clients = useMemo(() => leads.filter(isClientLead).sort((a, b) => new Date(b.clientSince || b.bookedOutcome?.at || b.updatedAt || 0) - new Date(a.clientSince || a.bookedOutcome?.at || a.updatedAt || 0)), [leads]);
  const counts = useMemo(() => Object.fromEntries(CLIENT_FILTERS.map(([id]) => [id, clients.filter(l => clientPasses(l, projects, id, now, posts)).length])), [clients, projects, posts, now]);
  const tileOf = useMemo(() => { const m = new Map(); return (l) => { const k = String(l._id); if (!m.has(k)) m.set(k, clientTileStatus(l, projects, posts, now)); return m.get(k); }; }, [projects, posts, now]);
  const inSeg = (l, id) => (id === 'needs' ? tileOf(l).needs : id === 'retainer' ? clientPasses(l, projects, 'retainer', now, posts) : true);
  const segCounts = Object.fromEntries(SEGS.map(c => [c.id, clients.filter(l => inSeg(l, c.id)).length]));
  const searching = !!q.trim();
  const list = useMemo(() => needsRobFirst(clients.filter(l => (searching || inSeg(l, seg)) && clientPasses(l, projects, filter, now, posts) && (!searching || matchesSearch(l, q))), tileOf), [clients, projects, posts, filter, q, now, seg, searching, tileOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const collected = useMemo(() => clients.reduce((n, l) => n + lifetimeValue(l), 0), [clients]);
  const onRet = counts.retainer;
  // One line beside Add client at every width: the phone drops the retainer count (the sheet's chip carries it).
  const summary = desktop ? `${clients.length} client${clients.length === 1 ? '' : 's'}, ${onRet} on retainer, ${money(collected)} collected` : `${clients.length} client${clients.length === 1 ? '' : 's'}, ${money(collected)} collected`;

  const sel = selId ? leads.find(l => l._id === selId) : null;
  const pick = (id) => { setCreating(false); openSel(id); };
  const back = () => close();
  useEffect(() => { if (createPreset) { setCreating(true); } }, [createPreset]);
  useScreenOrigin(() => ({ filters: { filter, q }, selectedId: selId }));
  useRestore((o) => { if (o.filters) { if (o.filters.filter) setFilter(o.filters.filter); setQ(o.filters.q || ''); } });  
  useTopBar(sel ? undefined : null); // the open record owns the top bar (its own useTopBar); the list restores the nav label when it closes
  const clientProps = { projects, onCreateProject, onPatchProject };

  const addClient = async (f) => {
    const ok = await onCreate({ ...defaultLead(f), stage: 'client', clientSince: new Date().toISOString(), clientStatus: 'active' });
    if (ok) { toast.success(`${f.business} added as a client.`); setCreating(false); } else toast.error(COPY.error.create);
  };
  const addSheet = creating && (
    <Sheet open onClose={() => setCreating(false)} title="Add client" description="For walk ins that never went through the pipeline." tall width={640}>
      <LeadForm creating onSave={addClient} onCancel={() => setCreating(false)} />
    </Sheet>
  );

  const pendingOpen = !!selId && loading && !sel;
  if (pendingOpen) {
    return (
      <>
        <CollapsiblePane id="clients" label="Clients" className={`cl-panel${wide ? '' : ' cl-panel--rail'}`}><ScrollArea bare className="cl-panel-scroll"><Stack gap={2}>{showSkel && [1, 2, 3].map(i => <ClientCard.Skeleton key={i} />)}</Stack></ScrollArea></CollapsiblePane>
        <div className="aa-main cl-main">{showSkel && <LeadDetail.Skeleton mode="client" sec={openEntry?.sec || ''} />}</div>
        <style>{clStyles}</style>
      </>
    );
  }

  if (sel) {
    return (
      <>
        <CollapsiblePane id="clients" label="Clients" className={`cl-panel${wide ? '' : ' cl-panel--rail'}`} rail={list.map(l => ({ id: l._id, name: l.business, selected: sel._id === l._id, onOpen: () => pick(l._id) }))}>
          <ScrollArea bare className="cl-panel-scroll"><Stack gap={2}><p className="cl-muted">{list.length} shown</p><div className="cl-stack">{list.map(l => <ClientCard key={l._id} lead={l} projects={projects} onOpen={() => pick(l._id)} selected={sel._id === l._id} />)}</div></Stack></ScrollArea>
        </CollapsiblePane>
        <div className="aa-main cl-main">
          <LeadDetail lead={sel} submissions={submissions} onPatch={onPatch} onDelete={onDelete ? async (id) => { const ok = await onDelete(id); if (ok) back(); else toast.error(COPY.error.del); return ok; } : undefined} onLinkSubmission={onLinkSubmission} onClose={back} intent={openEntry?.intent || null} client={clientProps} />
        </div>
        {addSheet}
        <style>{clStyles}</style>
      </>
    );
  }

  /* The desktop table (UI simplification, part B): business, the one pill (the card's rule), package, paid, next date, menu. Since stays in the chooser. */
  const rowMenu = (l) => [
    { id: 'open', label: 'Open', icon: 'ArrowRight', onSelect: () => pick(l._id) },
    ...(l.phone ? [{ id: 'call', label: `Call ${formatPhone(l.phone)}`, icon: 'Phone', onSelect: () => { window.location.href = telHref(l.phone); } }] : []),
    ...(shell?.openCompose ? [{ id: 'email', label: 'Email', icon: 'Mail01', onSelect: () => shell.openCompose(l) }] : []),
    ...(shell?.openShowcase ? [{ id: 'showcase', label: 'Showcase', icon: 'Image01', onSelect: () => shell.openShowcase(l) }] : []),
    ...(shell?.openPlanner ? [{ id: 'planner', label: 'Planner', icon: 'Calendar', onSelect: () => shell.openPlanner(l) }] : []),
    ...(shell?.openTasks ? [{ id: 'tasks', label: 'Tasks', icon: 'CheckDone01', onSelect: () => shell.openTasks(l) }] : []),
  ];
  const columns = [
    { id: 'business', label: 'Business', always: true, sortable: false, render: (r) => <span className="cl-cell-biz"><LogoTile src={logoOf(r.lead)} name={r.lead.business} size="md" /><span className="lay-truncate">{r.lead.business}</span></span> },
    { id: 'pill', label: 'Status', width: 170, render: (r) => <Pill tone={r.pill.tone} label={r.pill.label} size="sm" icon={false} /> },
    { id: 'package', label: 'Package', width: 150, render: (r) => r.project?.name || <span className="cl-muted-cell">None</span> },
    { id: 'paid', label: 'Paid', render: (r) => (r.project ? <span className="cl-cell-pay">{money(r.paid)} of {money(r.total)}</span> : <span className="cl-muted-cell">No project</span>) },
    { id: 'next', label: 'Next date', render: (r) => (r.next ? `${r.next.kind === 'bill' ? 'Bill' : 'Payment'} ${fmtDay(r.next.dueAt)}` : <span className="cl-muted-cell">None</span>) },
    { id: 'since', label: 'Since', hidden: true, render: (r) => fmtDate(r.lead.clientSince) || fmtDate(r.lead.bookedOutcome?.at) || <span className="cl-muted-cell">Unknown</span> },
  ];
  const rows = list.map(l => ({ _id: l._id, lead: l, pill: clientRowPill(l, projects, now), ...clientLine(l, projects) }));

  return (
    <PageShell className="aa-main aa-main--wide cl-shell">
      <ScrollArea wide className="cl-page">
        {/* One meta line, the search, one segment and Filter. On a phone New client is the + beside the tabs. */}
        <Section loading={loading} description={loading ? undefined : (searching || filter !== 'all') ? matchLine(clients.length, 'clients', list.length) : summary} action={phone ? null : <Button icon={Plus} onClick={() => setCreating(true)} className="cl-add">Add client</Button>}>
          <Stack gap={3}>
            <ListSearch className="cl-search" placeholder="Search clients" value={q} onChange={setQ} label="Search clients" />
            {loading ? <ListBar.Skeleton filter width={290} /> : clients.length > 0 && <ListBar segments={SEGS.map(c => ({ ...c, count: segCounts[c.id] }))} value={searching ? '' : seg} onChange={(id) => { setQ(''); setSeg(id); }} filter={{ count: filter !== 'all' ? 1 : 0, onOpen: () => setFiltersOpen(true) }} className="cl-bar" />}
          </Stack>
        </Section>
        {pending ? null : showSkel ? (
          desktop ? <Table.Skeleton rows={5} cols={6} selectable={false} /> : phone ? <div className="cl-grid" aria-busy="true">{[1, 2, 3, 4].map(i => <div key={i} className="cl-tile"><SkeletonBlock height="auto" radius="var(--v-radius-tile, 18px)" className="cl-tile-skel" /><SkeletonBlock width="70%" height={30} /><SkeletonBlock width="55%" height={18} /></div>)}</div> : <Stack gap={2} aria-busy="true">{[1, 2, 3, 4].map(i => <ClientCard.Skeleton key={i} />)}</Stack>
        ) : error && !leads.length ? (
          <Card><ErrorState title={COPY.error.leads.title} description={COPY.error.leads.description} onRetry={retry} retrying={retrying} /></Card>
        ) : !clients.length ? (
          <Card><EmptyState icon="Briefcase01" title={E('clients.none').title} description={E('clients.none').description} action={{ label: E('clients.none').action, onClick: () => (shell ? shell.go('deals') : onGo?.('deals')) }} /></Card>
        ) : !list.length ? (
          <NoResults noun="clients" query={q} filters={[...(searching || seg === 'all' ? [] : [SEGS.find(c => c.id === seg)?.label]), ...(filter !== 'all' ? [(CLIENT_FILTERS.find(([id]) => id === filter) || [])[1]] : [])].filter(Boolean)} onClear={() => { setFilter('all'); setSeg('all'); setQ(''); }} />
        ) : desktop ? (
          <Table aria-label="Clients" columns={columns} rows={rows} onRowClick={(r) => pick(r._id)} rowActions={(r) => <Menu label={`Actions for ${r.lead.business}`} items={rowMenu(r.lead)} />} storageKey="vz_clients_cols" density="md" className="cl-table" />
        ) : phone ? (
          <Stagger className="cl-grid" cap={6}>{list.map(l => { const st = tileOf(l); return (
            <HoldRow key={l._id} title={l.business} items={rowMenu(l)}>
              <article className="cl-tile" data-row-id={l._id} data-tone={st.tone}>
                <button type="button" className="v-stretch" onClick={() => pick(l._id)} aria-label={`Open ${l.business}`} aria-describedby={`cl-st-${l._id}`}>{`Open ${l.business}`}</button>
                <LogoTile src={logoOf(l)} name={l.business} fill hint="Add a logo" />
                <span className="cl-tile-name">{l.business}</span>
                <span className="cl-tile-status" id={`cl-st-${l._id}`}><span className="cl-tile-dot" style={{ background: DOT[st.tone] }} aria-hidden="true" />{st.text}</span>
              </article>
            </HoldRow>); })}</Stagger>
        ) : (
          <Stagger className="cl-stack">{list.map(l => <HoldRow key={l._id} title={l.business} items={rowMenu(l)} enabled={!desktop}><ClientCard lead={l} projects={projects} onOpen={() => pick(l._id)} /></HoldRow>)}</Stagger>
        )}
        {loading ? null : <Row gap={2} justify="end"><Button variant="ghost" size="md" icon="RefreshCw01" onClick={() => { onRefresh?.(); onRefreshProjects?.(); }}>Refresh</Button></Row>}
      </ScrollArea>
      {addSheet}
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} noun="clients" resultCount={list.length}
        groups={[{ id: 'only', label: 'Only', single: true, base: 'all', options: CLIENT_FILTERS.map(([id, label]) => ({ id, label: id === 'all' ? 'Every client' : label, count: counts[id] })) }]}
        value={{ only: filter }} onChange={(_, id) => setFilter(id)} onClear={() => setFilter('all')} />
      <style>{clStyles}</style>
    </PageShell>
  );
}

const clStyles = `
  /* The list page rules (.cl-shell, .cl-page, .cl-search, .cl-clear, .cl-stack, .cl-muted, .cl-cell-biz) ship in uiStyles (src/ui/lead.styles.js). */
  .cl-cell-pay { font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* The phone's grid (Less Clutter): two columns of logo tiles, the name under each, one status line with a coloured dot. */
  .cl-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-5) var(--v-space-3); }
  .cl-grid > .v-stagger-item, .cl-grid > .v-swipe { min-width: 0; }
  .cl-tile { position: relative; display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .cl-tile .v-logo-tile { margin-bottom: var(--v-space-1); }
  .cl-tile > :not(.v-stretch) { pointer-events: none; } /* the tile's one control is its stretched button */
  .cl-tile-skel { aspect-ratio: 4 / 3; width: 100%; }
  .cl-tile-name { font-size: var(--v-text-tile, var(--v-text-md)); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .cl-tile-status { display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); min-width: 0; }
  .cl-tile-dot { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; }
  .cl-tile:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 4px; border-radius: var(--v-radius-tile, 18px); }
  /* The logo and the name on one line, centered on each other, so a row is as tall with a logo as with initials. */
  .cl-table .cl-cell-biz { display: flex; align-items: center; gap: var(--v-space-3); max-width: calc(200px + var(--v-space-3)); }
  .cl-table .v-td { max-width: 260px; }
  .cl-table .v-td .v-pill { max-width: none; }
  .cl-panel { padding: var(--v-space-3); }
  .cl-panel-scroll { padding: 0; }
  @media (min-width: 1024px) and (max-width: 1279px) { .cl-panel--rail { width: 232px; } }
  /* min-height: 0 is not optional on a flex item that holds a scroller:
     without it the item's automatic minimum size is its content, so it
     grows to the full height of the detail and the ScrollArea inside it
     has nothing left to scroll (the mobile scroll fix). */
  .cl-main { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
  @media (max-width: 767px) { .aa-app.has-detail .aa-main.cl-main { display: flex; } }
`;
