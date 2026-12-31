import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import {
  PageShell, ScrollArea, Row, Card, Button, IconButton, Menu, Table, Sheet, FilterBar, FilterSheet, QuickLook, SegmentedControl, LogoTile, SkeletonBlock, EmptyState, NoResults, ErrorState, Stagger, useDelayedLoading, useMediaQuery, useToast, useRetry,
} from '../ui';
import { COPY } from '../shared/copy';
import ListSearch, { matchLine } from '../components/ListSearch';
import { useTopBar, useShell } from '../shell/ShellContext';
import { useSelection, useScreenOrigin, useRestore, useLook } from '../shell/nav-history';
import HoldRow from '../components/HoldRow';
import { clientTileStatus, needsRobFirst } from '../lib/clientRowPill';
import { clientBar, clientFacts, clientSections, inBox } from '../lib/clientStanding';
import { logoOf } from '../lib/clientLogo';
import { realOnly } from '../lib/testClient';
import LeadDetail from '../components/LeadDetail';
import LeadForm from '../components/LeadForm';
import { MonthlyCard, WorkingCard, QuietRow } from '../components/clients/Cards';
import ClientLook from '../components/clients/ClientLook';
import DraftText from '../components/clients/DraftText';
import TestClient from '../components/clients/TestClient';
import useClientMoves from '../components/clients/useClientMoves';
import { NextLine, OwesValue, PayLine, lastText } from '../components/clients/parts';
import { clientPartStyles, clientsPageStyles } from '../components/clients/clients.styles';
import { defaultLead } from '../lib/defaultLead';
import { money } from '../shared/format';
import { matchesSearch } from '../lib/leads';
import { isClientLead, CLIENT_FILTERS, clientPasses } from '../lib/projects';
import { formatPhone, telHref } from '../shared/phone';

/* Clients (desktop job, Part 4): who pays every month, who I am working for now and who went quiet, one place each (src/lib/clientStanding.js
 * works every number and the order out). Five boxes on top, each a total and a filter; under them the three sections as cards, or one table on
 * a computer. A tap opens the quick look beside the list (?look=); the full page is the record at /clients/:id. The older filters are one
 * choice in the Filter sheet. A phone keeps the logo grid for the jobs open now. */
const C = COPY.clients;
const DOT = { red: 'var(--v-status-danger-solid)', yellow: 'var(--v-status-new-solid)', green: 'var(--v-status-booked-solid)', grey: 'var(--v-text-3)' };
const BOX_TONE = { monthly: 'booked', social: 'progress', working: 'callback', quiet: 'new', owes: 'danger' };
/* On retainer is the Pay monthly box now; the rest keep their place behind Filter. */
const FILTERS = CLIENT_FILTERS.filter(([id]) => id !== 'retainer');
const isFilter = (id) => FILTERS.some(([x]) => x === id);
/* Cards or Table is the one thing this page remembers on the device. */
const VIEW_KEY = 'vz_clients_view';
const readView = () => { try { return JSON.parse(localStorage.getItem(VIEW_KEY)) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } };
const clStyles = clientPartStyles + clientsPageStyles;

export default function AdminClients({
  leads, submissions = [], loading, error, onRetry, projects = [], posts = [], onCreateProject, onPatchProject, onRefreshProjects,
  onPatch, onCreate, onDelete, onRefresh, onLinkSubmission, onGo, createPreset, testClient = null,
}) {
  const shell = useShell();
  const toast = useToast();
  const [retry, retrying] = useRetry(onRetry);
  const E = (k) => COPY.empty[k];
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  /* Back (done once): the open record rides on the history entry; Open the full page pushes, Back pops, and the quick look is still open. */
  const { selId, entry: openEntry, open: openSel, close } = useSelection('clients');
  const { id: lookId, look, close: closeLook } = useLook();
  const [creating, setCreating] = useState(false);
  /* The sidebar's Planner entry and Home's monthly number are this screen with a filter (?filter=planner, ?filter=retainer). */
  const location = useLocation();
  const urlFilter = new URLSearchParams(location.search).get('filter');
  const [filter, setFilter] = useState('all');
  const [box, setBox] = useState(null);
  useEffect(() => { setFilter(isFilter(urlFilter) ? urlFilter : 'all'); if (urlFilter) setBox(urlFilter === 'retainer' ? 'monthly' : null); }, [urlFilter]);
  const [q, setQ] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setViewState] = useState(readView);
  const setView = (v) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)); } catch { /* private mode: it only forgets */ } };
  const [draft, setDraft] = useState(null);
  const moves = useClientMoves(onPatch);
  const showSkel = useDelayedLoading(loading); // projects load after leads, and the numbers need both
  const pending = loading && !showSkel;
  const now = Date.now();

  /* One pass over the clients: the facts every box, card and row reads, the ones who need Rob first, then the newest. */
  const facts = useMemo(() => {
    const status = new Map(); const at = (l) => new Date(l.clientSince || l.bookedOutcome?.at || l.updatedAt || 0).getTime();
    const clients = realOnly(leads).filter(isClientLead).sort((a, b) => at(b) - at(a));
    for (const l of clients) status.set(l, clientTileStatus(l, projects, posts, now));
    return needsRobFirst(clients, (l) => status.get(l)).map(l => ({ ...clientFacts(l, projects, posts, now), tile: status.get(l) }));
  }, [leads, projects, posts]); // eslint-disable-line react-hooks/exhaustive-deps -- the clock is read once per change of the data
  const searching = !!q.trim();
  const passes = (f, id) => clientPasses(f.lead, projects, id, now, posts);
  const shown = facts.filter(f => (searching ? matchesSearch(f.lead, q) : !box || inBox(f, box)) && (filter === 'all' || passes(f, filter)));
  const sections = clientSections(shown);
  const bar = clientBar(facts);
  const clear = () => { setFilter('all'); setBox(null); setQ(''); };

  const sel = selId ? leads.find(l => String(l._id) === selId) : null;
  const picked = lookId ? facts.find(f => f.id === lookId) || null : null;
  const openFull = (id) => { setCreating(false); openSel(id); };
  const back = () => close();
  useEffect(() => { if (createPreset) { setCreating(true); } }, [createPreset]);
  useScreenOrigin(() => ({ filters: { filter, q, box }, selectedId: selId }));
  useRestore((o) => { if (o.filters) { if (o.filters.filter) setFilter(o.filters.filter); setBox(o.filters.box || null); setQ(o.filters.q || ''); } });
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

  if (selId && (sel || loading)) {
    return (
      <>
        <div className="aa-main cl-main">
          {sel ? <LeadDetail lead={sel} submissions={submissions} onPatch={onPatch} onDelete={onDelete ? async (id) => { const ok = await onDelete(id); if (ok) back(); else toast.error(COPY.error.del); return ok; } : undefined} onLinkSubmission={onLinkSubmission} onClose={back} intent={openEntry?.intent || null} client={clientProps} />
            : showSkel && <LeadDetail.Skeleton mode="client" sec={openEntry?.sec || ''} />}
        </div>
        {addSheet}
        <style>{clientsPageStyles}</style>
      </>
    );
  }

  const email = (l) => (shell?.openCompose ? shell.openCompose(l) : (window.location.href = `mailto:${l.email}`));
  /* The long press on a phone and the table's row menu: every way in, one tap each. */
  const rowMenu = (f) => { const l = f.lead; return [
    { id: 'open', label: C.openFull, icon: 'ArrowRight', onSelect: () => openFull(f.id) },
    { id: 'talked', label: C.talked, icon: 'Check', onSelect: () => moves.talked(l) },
    { id: 'draft', label: C.draft, icon: 'MessageCircle01', onSelect: () => setDraft(f) },
    ...(l.phone ? [{ id: 'call', label: `Call ${formatPhone(l.phone)}`, icon: 'Phone', onSelect: () => { window.location.href = telHref(l.phone); } }] : []),
    ...(shell?.openCompose ? [{ id: 'email', label: 'Email', icon: 'Mail01', onSelect: () => email(l) }] : []),
    ...(shell?.openShowcase ? [{ id: 'showcase', label: 'Showcase', icon: 'Image01', onSelect: () => shell.openShowcase(l) }] : []),
    ...(shell?.openPlanner ? [{ id: 'planner', label: 'Planner', icon: 'Calendar', onSelect: () => shell.openPlanner(l) }] : []),
    ...(shell?.openTasks ? [{ id: 'tasks', label: 'Tasks', icon: 'CheckDone01', onSelect: () => shell.openTasks(l) }] : []),
  ]; };
  const hold = (f, child) => (phone ? <HoldRow key={f.id} title={f.lead.business} items={rowMenu(f)}>{child}</HoldRow> : child);
  const rowProps = (f) => ({ key: f.id, f, look, picked: f.id === lookId });
  const none = (text) => <span className="cl-none">{text}</span>;
  const columns = [
    { id: 'client', label: 'Client', always: true, render: ({ f }) => <span className="cl-cell-biz"><LogoTile src={logoOf(f.lead)} name={f.lead.business} size="sm" /><span className="cl-name">{f.lead.business}</span></span> },
    { id: 'pays', label: 'Pays monthly', render: ({ f }) => (f.monthly ? <PayLine monthly={f.monthly} /> : none('No')) },
    { id: 'working', label: C.working, render: ({ f }) => (f.job ? <>{f.job.name}<span className="cl-sub">{f.job.text}</span></> : none('Nothing')) },
    { id: 'next', label: C.next, render: ({ f }) => (f.standing === 'none' && !f.next ? none('None') : <NextLine next={f.next} now={now} />) },
    { id: 'talked', label: C.lastTalked, render: ({ f }) => <>{lastText(f)}{f.quiet.quiet && f.last && <span className="cl-sub">{f.quiet.text}</span>}</> },
    { id: 'owes', label: C.owes, render: ({ f }) => <OwesValue owes={f.owes} /> },
  ];
  const boxes = [
    { id: 'monthly', value: bar.monthly.count, note: `${C.aMonth(money(bar.monthly.total))}${bar.monthly.unset ? `, ${C.unset(bar.monthly.unset)}` : ''}` },
    { id: 'social', value: bar.social.count, note: C.waiting(bar.social.waiting) },
    { id: 'working', value: bar.working.count, note: `${bar.working.count === 1 ? 'job' : 'jobs'} open` },
    { id: 'quiet', value: bar.quiet.count, note: bar.quiet.red ? `${bar.quiet.red} over 3 months or never` : 'over a month' },
    { id: 'owes', value: money(bar.owes.amount), note: bar.owes.count ? `${bar.owes.count} ${bar.owes.count === 1 ? 'client' : 'clients'}${bar.owes.late ? `, ${bar.owes.late} late` : ''}` : '' },
  ].map(b => ({ ...b, label: C.boxes[b.id], tone: BOX_TONE[b.id] }));
  const nFilter = filter !== 'all' ? 1 : 0;
  const filterLabel = nFilter ? `Filter, ${nFilter} on` : 'Filter';
  const Head = ({ id, n }) => <h2 className="cl-sec-title" id={`cl-sec-${id}`}>{C.sections[id]} <span>{n}</span></h2>;
  const tableRows = [...sections.monthly, ...sections.working, ...sections.none].map(f => ({ _id: f.id, f }));

  return (
    <PageShell className="aa-main aa-main--wide cl-shell">
      <div className="v-split">
        <ScrollArea wide className="cl-page">
          {/* One row: the count, the search, Cards or Table, Filter, Add client. On a phone New client is the + beside the tabs. */}
          <div className="cl-head cl-bar">
            {loading ? <SkeletonBlock width={64} height={20} /> : <p className="cl-count" role="status">{searching || box || filter !== 'all' ? matchLine(facts.length, facts.length === 1 ? 'client' : 'clients', shown.length) : `${facts.length} ${facts.length === 1 ? 'client' : 'clients'}`}</p>}
            <ListSearch className="cl-search" placeholder={C.search} value={q} onChange={setQ} label={C.search} />
            <div className="cl-head-end">
              {phone ? <IconButton icon="FilterLines" label={filterLabel} variant="secondary" onClick={() => setFiltersOpen(true)} badge={nFilter || undefined} tooltip={false} className="v-lbar-filter" />
                : <Button variant="secondary" icon="FilterLines" onClick={() => setFiltersOpen(true)} className="v-lbar-filter" aria-label={filterLabel}>{nFilter ? `Filter, ${nFilter}` : 'Filter'}</Button>}
              {desktop && <SegmentedControl label={C.view} options={[{ id: 'cards', label: C.cards }, { id: 'table', label: C.table }]} value={view} onChange={setView} className="cl-view" />}
              {!phone && <Button icon={Plus} onClick={() => setCreating(true)} className="cl-add">{C.add}</Button>}
            </div>
          </div>
          {loading ? <FilterBar.Skeleton count={5} /> : facts.length > 0 && <FilterBar label={C.bar} items={boxes} value={searching ? null : box} onChange={(id) => { setQ(''); setBox(id); }} />}
          {pending ? null : showSkel ? (
            desktop && view === 'table' ? <Table.Skeleton rows={8} cols={6} selectable={false} /> : (
              <div className="cl-list" aria-busy="true">
                <div className="cl-sec"><SkeletonBlock width={170} height={24} /><div className="cl-cards cl-cards--month"><MonthlyCard.Skeleton phone={phone} />{!phone && <MonthlyCard.Skeleton />}</div></div>
                <div className="cl-sec"><SkeletonBlock width={150} height={24} />
                  {phone ? <div className="cl-grid">{[1, 2].map(i => <div key={i} className="cl-tile"><SkeletonBlock height="auto" radius="var(--v-radius-tile, 18px)" className="cl-tile-skel" /><SkeletonBlock width="70%" height={24} /><SkeletonBlock width="55%" height={20} /></div>)}</div>
                    : <div className="cl-cards cl-cards--work"><WorkingCard.Skeleton /><WorkingCard.Skeleton /><WorkingCard.Skeleton /></div>}</div>
                <div className="cl-sec"><SkeletonBlock width={140} height={24} /><div className="cl-rows"><QuietRow.Skeleton phone={phone} /><QuietRow.Skeleton phone={phone} /></div></div>
              </div>
            )
          ) : error && !leads.length ? (
            <Card><ErrorState title={COPY.error.leads.title} description={COPY.error.leads.description} onRetry={retry} retrying={retrying} /></Card>
          ) : !facts.length ? (
            <Card><EmptyState icon="Briefcase01" title={E('clients.none').title} description={E('clients.none').description} action={{ label: E('clients.none').action, onClick: () => (shell ? shell.go('deals') : onGo?.('deals')) }} /></Card>
          ) : !shown.length && !searching && filter === 'all' ? (
            <Card><EmptyState size="sm" icon="Briefcase01" title={C.boxEmpty[box]} action={{ label: C.clearBox, onClick: clear }} /></Card>
          ) : !shown.length ? (
            <NoResults noun="clients" query={q} filters={[...(searching || !box ? [] : [C.boxes[box]]), ...(filter !== 'all' ? [FILTERS.find(([id]) => id === filter)?.[1]] : [])].filter(Boolean)} onClear={clear} />
          ) : desktop && view === 'table' ? (
            <div className="cl-tablebox"><Table aria-label="Clients" columns={columns} columnChooser={false} rows={tableRows} onRowClick={(r) => look(r._id)} selected={new Set([lookId])} rowActions={(r) => <Menu label={`Actions for ${r.f.lead.business}`} items={rowMenu(r.f)} />} className="cl-table" /></div>
          ) : (
            <div className="cl-list">
              {sections.monthly.length > 0 && <section className="cl-sec" data-sec="monthly" aria-labelledby="cl-sec-monthly"><Head id="monthly" n={sections.monthly.length} />
                <Stagger className="cl-cards cl-cards--month" cap={4}>{sections.monthly.map(f => hold(f, <MonthlyCard {...rowProps(f)} />))}</Stagger></section>}
              {sections.working.length > 0 && <section className="cl-sec" data-sec="working" aria-labelledby="cl-sec-working"><Head id="working" n={sections.working.length} />
                {phone ? <Stagger className="cl-grid" cap={6}>{sections.working.map(f => hold(f, (
                  <article className="cl-tile" data-row-id={f.id} data-tone={f.tile.tone}>
                    <button type="button" className="v-stretch" onClick={() => look(f.id)} aria-label={`Open ${f.lead.business}`} aria-describedby={`cl-st-${f.id}`}>{`Open ${f.lead.business}`}</button>
                    <LogoTile src={logoOf(f.lead)} name={f.lead.business} fill hint="Add a logo" />
                    <span className="cl-tile-name">{f.lead.business}</span>
                    <span className="cl-tile-status" id={`cl-st-${f.id}`}><span className="cl-tile-dot" style={{ background: DOT[f.tile.tone] }} aria-hidden="true" />{f.tile.text}</span>
                  </article>
                )))}</Stagger> : <Stagger className="cl-cards cl-cards--work" cap={6}>{sections.working.map(f => <WorkingCard {...rowProps(f)} />)}</Stagger>}</section>}
              {sections.none.length > 0 && <section className="cl-sec" data-sec="none" aria-labelledby="cl-sec-none"><Head id="none" n={sections.none.length} />
                <Stagger className="cl-rows" cap={6}>{sections.none.map(f => hold(f, <QuietRow {...rowProps(f)} phone={phone} onDraft={setDraft} onTalked={(x) => moves.talked(x.lead)} />))}</Stagger></section>}
            </div>
          )}
          {loading ? null : <Row gap={2} justify="end"><Button variant="ghost" size="md" icon="RefreshCw01" onClick={() => { onRefresh?.(); onRefreshProjects?.(); }}>Refresh</Button></Row>}
          {!loading && testClient && <TestClient lead={testClient} onOpen={openFull} />}
        </ScrollArea>
        <QuickLook open={!!lookId && (loading || !!picked)} id={lookId} onClose={closeLook} label={picked ? C.look(picked.lead.business) : C.title}
          footer={!picked ? <SkeletonBlock height={44} radius="var(--v-radius-md)" /> : <Button variant="secondary" full iconEnd="ArrowRight" onClick={() => openFull(picked.id)} className="cl-lk-full">{C.openFull}</Button>}>
          {picked ? <ClientLook f={picked} moves={moves} onDraft={setDraft} onEmail={email} /> : <ClientLook.Skeleton />}
        </QuickLook>
      </div>
      {draft && <DraftText lead={draft.lead} lastJob={draft.lastJob} onClose={() => setDraft(null)} />}
      {addSheet}
      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} noun="clients" resultCount={shown.length}
        groups={[{ id: 'only', label: 'Only', single: true, base: 'all', options: FILTERS.map(([id, label]) => ({ id, label: id === 'all' ? 'Every client' : label, count: facts.filter(f => passes(f, id)).length })) }]}
        value={{ only: filter }} onChange={(_, id) => setFilter(id)} onClear={() => setFilter('all')} />
      <style>{clStyles}</style>
    </PageShell>
  );
}
