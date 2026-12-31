import { useEffect, useMemo, useState } from 'react';
import PhoneOutgoing01 from '@untitled-ui/icons-react/build/esm/PhoneOutgoing01';
import { Button, FilterSheet,
  PageShell, ScrollArea, Section, Stack, Row, Card, IconButton, Pill, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, useDelayedLoading, useMediaQuery, useRetry, useToast, CollapsiblePane,
} from '../ui';
import { COPY } from '../shared/copy';
import { useTopBar, useShell } from '../shell/ShellContext';
import PipelineSegments from '../components/PipelineSegments';
import ListSearch, { matchesList, matchLine } from '../components/ListSearch';
import { useSelection, useScreenOrigin, useRestore } from '../shell/nav-history';
import LeadDetail from '../components/LeadDetail';
import LeadCard from '../components/LeadCard';
import { stepWords } from '../components/work/words';
import WorkBoard, { WorkCard, rememberBoard, workBoardStyles } from '../components/work/WorkBoard';
import { money } from '../shared/format';
import { effectiveStage } from '../lib/booked';
import { DEAL_COLUMNS, dealOf, columnOf, daysHere, isStalled, tickPatch, metPatch, checkpointOf } from '../lib/deal';
import { dealPackageLabel, dealAmount } from '../lib/dealConvert';
import { liveNextAction } from '../lib/nextAction';
import { nextActionKindOf } from '../shared/semantics';

/* Deals (CRM revamp, step 5; the board since the desktop job): every booked and deal record on one board. A computer shows the seven
 * columns, Booked to Invoice sent (src/components/work/WorkBoard.jsx): the full ones share the room, an empty one is a slim strip. A card
 * sits in the column of its newest ticked checkpoint and moves when one ticks (no drag); it says where they are, the package, the next
 * step and how long it has sat, red past thirty days, and keeps its one action. A phone shows one list grouped under the same labels. */
const SEND_KINDS = { 'send-onboarding': 'onboardingSent', 'send-contract': 'contractSent', 'send-invoice': 'invoiceSent' };

const SAT_LATE = 30;
const BOARD_KEY = 'vz_deals_board';

/* A phone's deal row: LeadCard's shell, the days here or Quiet as the one pill, the package on line two and what the deal is worth on the
   right (a quiet one in red); its action is the record's. */
function DealRow({ lead, onOpen }) {
  const deal = dealOf(lead);
  const days = daysHere(lead);
  const quiet = isStalled(lead);
  const amt = dealAmount(deal);
  const pill = quiet
    ? <Pill tone="danger" label="Quiet" size="sm" variant="solid" icon={false} />
    : <Pill tone="neutral" label={days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'}`} size="sm" icon={false} />;
  return <LeadCard lead={lead} onOpen={onOpen} pill={pill} line={dealPackageLabel(deal) || 'No package yet'} trailing={<span className={`dl-amt${quiet ? ' is-quiet' : ''}`}>{amt ? money(amt) : 'No price'}</span>} className={`dl-card${quiet ? ' is-stalled' : ''}`} />;
}

/* A computer's deal card. */
function DealCard({ lead, action, onOpen, onAct }) {
  const days = daysHere(lead);
  const live = action && !action.doneAt ? action : null;
  return (
    <WorkCard id={lead._id} name={lead.business} onOpen={onOpen} className="dl-card" sub={lead.area || lead.descriptor || ''} line={dealPackageLabel(dealOf(lead)) || 'No package yet'}
      next={stepWords(live)}
      foot={{ text: COPY.desk.deals.sat(days), tone: days > SAT_LATE ? 'danger' : undefined }}
      action={live ? <IconButton icon={nextActionKindOf(live.kind).icon} label={live.label} variant="secondary" onClick={() => onAct(lead, live)} className="dl-act" /> : null} />
  );
}

export default function AdminDeals({ leads, submissions = [], loading, error, onRetry, onPatch, onLinkSubmission, onGo }) {
  const shell = useShell();
  const toast = useToast();
  const [retry, retrying] = useRetry(onRetry);
  const desktop = useMediaQuery('(min-width: 1280px)');
  const board = useMediaQuery('(min-width: 1024px)');
  /* Back (done once): the open record rides on the history entry; a card tap pushes, Back pops. */
  const { selId, entry: openEntry, open: openSel, close } = useSelection('deals');
  const showSkel = useDelayedLoading(loading);
  const pending = loading && !showSkel;
  const [filterOpen, setFilterOpen] = useState(false);
  const ctx = useMemo(() => ({ projects: shell?.projects || [], sets: shell?.sets || [] }), [shell?.projects, shell?.sets]);
  const pool = useMemo(() => leads.filter(l => ['booked', 'deal'].includes(effectiveStage(l))).sort((a, b) => Number(isStalled(b)) - Number(isStalled(a)) || daysHere(b) - daysHere(a)), [leads]);
  const [q, setQ] = useState('');
  /* Stalled (n) (prompt 2 of 3, audit item 24): one chip filters the board to the deals nothing has moved for a week; stalled sort first either way. */
  const [stalledOnly, setStalledOnly] = useState(false);
  const stalledCount = useMemo(() => pool.filter(isStalled).length, [pool]);
  const shown = useMemo(() => (q.trim() ? pool.filter(l => matchesList(l, q)) : pool).filter(l => !stalledOnly || isStalled(l)), [pool, q, stalledOnly]);
  const groups = useMemo(() => DEAL_COLUMNS.map(c => ({ ...c, items: shown.filter(l => columnOf(dealOf(l)) === c.id) })), [shown]);
  useEffect(() => { if (!loading && pool.length) rememberBoard(BOARD_KEY, groups); }, [loading, pool.length, groups]);
  const sel = selId ? leads.find(l => l._id === selId) : null;
  const pick = (id) => openSel(id);
  const back = () => close();
  useScreenOrigin(() => ({ selectedId: selId, filters: { q } }));
  useRestore((o) => { if (o.filters) setQ(o.filters.q || ''); });
  useTopBar(sel ? undefined : null); // the open record owns the top bar
  const E = COPY.empty['deals.none'];

  /* The one button on a card does the action: a manual send ticks the step, Log the call is Met them, building concepts opens the editor, everything else opens the record on its fold. */
  const act = async (lead, action) => {
    if (action.kind === 'build-concepts' && shell?.openConcepts) { shell.openConcepts(lead); return; }
    if (action.kind === 'log-outcome' && effectiveStage(lead) === 'deal') { const ok = await onPatch(lead._id, metPatch(lead)); if (ok) toast.success(`Met them. ${lead.business} moved.`); else toast.error(COPY.error.save); return; }
    const cp = SEND_KINDS[action.kind];
    if (cp) { const ok = await onPatch(lead._id, tickPatch(lead, cp)); if (ok) toast.success(`${checkpointOf(cp).label} ticked. Emails connect in the next step.`); else toast.error(COPY.error.save); return; }
    pick(lead._id);
  };

  const pendingOpen = !!selId && loading && !sel;
  if (pendingOpen || sel) {
    return (
      <>
        <CollapsiblePane id="deals" label="Deals" className={`dl-panel${desktop ? '' : ' dl-panel--rail'}`} rail={pool.map(l => ({ id: l._id, name: l.business, selected: sel?._id === l._id, onOpen: () => pick(l._id) }))}>
          <ScrollArea bare className="dl-panel-scroll"><Stack gap={2}>{pendingOpen && showSkel ? [1, 2, 3].map(i => <LeadCard.Skeleton key={i} menu={false} />) : <><p className="dl-muted">{pool.length} in play</p>{pool.map(l => <LeadCard key={l._id} lead={l} onOpen={() => pick(l._id)} selected={sel?._id === l._id} />)}</>}</Stack></ScrollArea>
        </CollapsiblePane>
        <div className="aa-main dl-main">
          {sel ? <LeadDetail lead={sel} submissions={submissions} onPatch={onPatch} onLinkSubmission={onLinkSubmission} onClose={back} intent={openEntry?.intent || null} /> : showSkel && <LeadDetail.Skeleton mode="deal" />}
        </div>
        <style>{dlStyles}</style>
      </>
    );
  }

  const skeleton = board
    ? <WorkBoard.Skeleton storageKey={BOARD_KEY} fallback={[1, 1, 0, 1, 0, 1, 0]} />
    : <Stack gap={4} aria-busy="true">{[1, 2, 3].map(g => <Stack key={g} gap={1}><SkeletonBlock width={110} height={27} /><LeadCard.Skeleton menu={false} /></Stack>)}</Stack>;

  return (
    <PageShell className="aa-main aa-main--wide dl-shell">
      <ScrollArea wide className="dl-page">
        <PipelineSegments value="deals" counts={shell?.counts || {}} />
        <Section loading={showSkel} description={showSkel ? undefined : q.trim() ? matchLine(pool.length, 'deals', shown.length) : `${pool.length} in play, ${pool.filter(isStalled).length} quiet`} />
        {/* Less Clutter: the one narrowing a deal list has (only the quiet ones) is behind Filter, beside the search on one row. */}
        {!showSkel && !pending && pool.length > 0 && (
          <Row gap={2} wrap={false} className="dl-searchrow">
            <ListSearch value={q} onChange={setQ} placeholder="Search deals" label="Search deals" className="dl-search" />
            <Button variant="secondary" size="md" icon="FilterLines" onClick={() => setFilterOpen(true)} className="dl-filter" aria-label={stalledOnly ? 'Filter, 1 on' : 'Filter'}>{stalledOnly ? 'Filter, 1' : 'Filter'}</Button>
          </Row>
        )}
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="deals" resultCount={shown.length}
          groups={[{ id: 'only', label: 'Only', options: [{ id: 'quiet', label: 'Quiet ones', count: stalledCount }] }]}
          value={{ only: stalledOnly ? ['quiet'] : [] }} onChange={(_, v) => setStalledOnly(v.includes('quiet'))} onClear={() => setStalledOnly(false)} />
        {showSkel && <Row gap={2} wrap={false} className="dl-searchrow" aria-busy="true" aria-hidden="true"><SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel dl-search" /><SkeletonBlock width={94} height={44} radius="var(--v-radius-md)" /></Row>}
        {pending ? null : showSkel ? skeleton
          : error && !leads.length ? <Card><ErrorState title={COPY.error.leads.title} description={COPY.error.leads.description} onRetry={retry} retrying={retrying} /></Card>
          : !pool.length ? <Card><EmptyState icon="Zap" title={E.title} description={E.description} action={{ label: E.action, icon: PhoneOutgoing01, onClick: () => (shell ? shell.go('calls') : onGo?.('calls')) }} /></Card>
          : q.trim() && !shown.length ? <Card><NoResults noun="deals" query={q} onClear={() => setQ('')} /></Card>
          : board ? (
            <WorkBoard emptyLabel={COPY.desk.deals.emptyColumn} columns={groups.map(g => ({ ...g, items: g.items.map(l => <DealCard key={l._id} lead={l} action={liveNextAction(l, ctx)} onOpen={() => pick(l._id)} onAct={act} />) }))} />
          ) : (
            <Stack gap={4}>
              {groups.filter(g => g.items.length).map(g => (
                <section key={g.id} aria-label={`${g.label}, ${g.items.length}`}>
                  <h2 className="dl-group">{g.label}<span className="dl-group-n">{g.items.length}</span></h2>
                  <Stagger className="dl-list v-flat-cards" cap={4}>{g.items.map(l => <DealRow key={l._id} lead={l} onOpen={() => pick(l._id)} />)}</Stagger>
                </section>
              ))}
            </Stack>
          )}
      </ScrollArea>
      <style>{dlStyles}</style>
    </PageShell>
  );
}

const dlStyles = `${workBoardStyles}
  .dl-shell.aa-main { display: flex; flex-direction: column; }
  .dl-list { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .dl-group { margin: 0 0 var(--v-space-1); display: flex; align-items: baseline; gap: var(--v-space-2); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .dl-group-n { font-size: var(--v-text-md); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .dl-amt { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums; color: var(--v-text); white-space: nowrap; }
  .dl-amt.is-quiet { color: var(--v-status-danger-text); }
  .dl-searchrow { min-width: 0; }
  .dl-searchrow .dl-search { flex: 1 1 auto; min-width: 0; }
  .dl-filter { flex: 0 0 auto; }
  .dl-list > .v-stagger-item { display: contents; }
  .v-flat-cards .dl-card.is-stalled { border-color: var(--v-border); }
  .dl-muted { margin: 0 0 var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .dl-panel { padding: var(--v-space-3); }
  .dl-panel-scroll { padding: 0; }
  @media (min-width: 1024px) and (max-width: 1279px) { .dl-panel--rail { width: 232px; } }
  .dl-main { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
  @media (max-width: 767px) { .aa-app.has-detail .aa-main.dl-main { display: flex; } }
`;
