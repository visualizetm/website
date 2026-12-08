import { useMemo, useState } from 'react';
import { PageShell, ScrollArea, Section, Stack, Row, Card, ListBar, FilterSheet, Pill, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, SkeletonText, useDelayedLoading, useRetry, useMediaQuery, Icon } from '../ui';
import { COPY } from '../shared/copy';
import { conceptSetStatusOf } from '../shared/semantics';
import { relativeTime } from '../shared/dates';
import { safeHref } from '../lib/safeUrl';
import { sortSets, statusOf, directionsOf, firstImage, viewedUnanswered, reviewLine } from '../lib/concepts';
import ListSearch from '../components/ListSearch';
import { useShell, useTopBar } from '../shell/ShellContext';
import { useScreenOrigin, useRestore } from '../shell/nav-history';
import { segmentOf } from '../lib/segment';

/* Studio > Concepts (Concepts rebuild, Part 3): every concept set across
 * every lead, in the order they need Rob: changes requested, then viewed
 * and unanswered, then sent, then drafts, then approved. The prompt library
 * that lived here is gone (docs/CONCEPTS-AUDIT.md). A row opens the
 * editor at /leads/:id/concepts on that set.
 * Less Clutter: one segment (Out with the client, Changes, Approved, each with its count); drafts and archived sets are behind
 * Filter; rows are flat. A search looks across every status. */
const SEGS = [{ id: 'out', label: 'Out' }, { id: 'changes', label: 'Changes' }, { id: 'approved', label: 'Approved' }];
const viewOf = (st) => (st === 'sent' || st === 'viewed' ? 'out' : st);
const VIEW_LABEL = { out: 'Out with the client', changes: 'Changes requested', approved: 'Approved', draft: 'Drafts', archived: 'Archived' };
export default function AdminConcepts({ sets = [], leads = [], loading = false, error = false, onRetry }) {
  const shell = useShell();
  useTopBar(null);
  const showSkel = useDelayedLoading(loading);
  const [retry, retrying] = useRetry(onRetry);
  const phone = useMediaQuery('(max-width: 767px)');
  const [filter, setFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [q, setQ] = useState('');
  useScreenOrigin(() => ({ filters: { filter } }));
  useRestore((o) => { if (o.filters?.filter) setFilter(o.filters.filter); });
  const leadOf = useMemo(() => new Map((leads || []).map(l => [String(l._id), l])), [leads]);
  const rows = useMemo(() => sortSets(sets).map(s => ({ set: s, lead: leadOf.get(String(s.leadId)) || null })), [sets, leadOf]);
  const counts = useMemo(() => rows.reduce((m, r) => { const k = viewOf(statusOf(r.set)); m[k] = (m[k] || 0) + 1; return m; }, {}), [rows]);
  const view = segmentOf(filter, SEGS.map(c => c.id), counts, ['draft', 'archived']);
  const searching = !!q.trim();
  /* Search (prompt 3 of 3): every word of the query must be in the client's name or the set's title. */
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (r) => { const hay = `${r.lead?.showcase?.displayName || ''} ${r.lead?.business || ''} ${r.set.title || 'Concepts'}`.toLowerCase(); return words.every(w => hay.includes(w)); };
  const shown = (searching ? rows.filter(r => statusOf(r.set) !== 'archived') : rows.filter(r => viewOf(statusOf(r.set)) === view)).filter(hit);
  const E = COPY.empty['concepts.none'];

  return (
    <PageShell className="aa-main aa-main--wide">
      <ScrollArea wide>
        <Section description={rows.length ? `${rows.filter(r => statusOf(r.set) !== 'archived').length} out with clients` : ' '} loading={showSkel}>
          {error && !rows.length ? (
            <Card><ErrorState title={COPY.error.sets.title} description={COPY.error.sets.description} onRetry={retry} retrying={retrying} /></Card>
          ) : showSkel ? (
            <Stack gap={3} aria-busy="true">
              <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
              <ListBar.Skeleton filter />
              <div className="cl-rows">{(phone ? [96, 96, 96, 96, 96] : [88, 88, 88, 88, 88, 88]).map((h, i) => <div key={i} className="cl-row" style={{ minHeight: h }}><SkeletonText lines={2} /></div>)}</div>
            </Stack>
          ) : !rows.length ? (
            <Card><EmptyState icon="LayersThree01" title={E.title} description={E.description} action={{ label: E.action, onClick: () => shell?.go('leads') }} /></Card>
          ) : (
            <Stack gap={3}>
              <ListSearch value={q} onChange={setQ} placeholder="Search client or title" label="Search concept sets" />
              <ListBar segments={SEGS.map(c => ({ ...c, count: counts[c.id] || 0 }))} value={searching ? '' : view} onChange={(id) => { setQ(''); setFilter(id); }} filter={{ count: !searching && (view === 'draft' || view === 'archived') ? 1 : 0, onOpen: () => setFilterOpen(true) }} />
              <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="concept sets" resultCount={shown.length}
                groups={[{ id: 'show', label: 'Show', single: true, options: ['out', 'changes', 'approved', 'draft', 'archived'].map(id => ({ id, label: VIEW_LABEL[id], count: counts[id] || 0 })) }]}
                value={{ show: view }} onChange={(_, id) => { setQ(''); setFilter(id); }} onClear={() => setFilter('')} />
              {!shown.length ? (
                <NoResults noun="concept sets" query={q} filters={searching ? [] : [VIEW_LABEL[view]]} onClear={() => { setFilter(''); setQ(''); }} />
              ) : (
                <Stagger className="cl-rows">
                  {shown.map(({ set, lead }) => {
                    const st = conceptSetStatusOf(statusOf(set));
                    const client = lead?.showcase?.displayName || lead?.business || 'Client';
                    const thumb = safeHref(firstImage(set));
                    const n = directionsOf(set).length;
                    const stale = viewedUnanswered(set);
                    return (
                      <div key={set._id} className="cl-row" data-row-id={lead?._id}>
                        <button type="button" className="v-stretch" disabled={!lead} onClick={() => lead && shell?.openConcepts?.(lead, set._id)} aria-label={`Open ${client}, ${set.title || 'Concepts'} round ${set.round || 1}`}>Open</button>
                        <Row gap={3} align="center" wrap={false} style={{ minWidth: 0 }}>
                          <span className="img-fit cl-thumb">{thumb ? <img src={thumb} alt="" width={96} height={96} loading="lazy" decoding="async" /> : <span className="cl-thumb-empty" aria-hidden="true"><Icon icon="Image01" size="var(--v-icon-md)" /></span>}</span>
                          <Stack gap={1} style={{ flex: 1, minWidth: 0 }}>
                            <Row gap={2} align="center" wrap>
                              <span className="cl-client lay-truncate">{client}</span>
                              <Pill tone={st.tone} label={st.label} size="sm" icon={false} variant={st.id === 'changes' || st.id === 'approved' ? 'solid' : 'soft'} />
                              {stale && <Pill tone="new" label="Unanswered 2 days" size="sm" icon={false} variant="outline" />}
                            </Row>
                            <span className="cl-title lay-truncate">{set.title || 'Concepts'}, round {set.round || 1}</span>
                            <span className="dt-muted">{reviewLine(set) ? `${reviewLine(set)}.` : `${n} direction${n === 1 ? '' : 's'}.`} {set.lastViewedAt ? `Last opened ${relativeTime(set.lastViewedAt)}.` : set.status === 'draft' ? 'Not sent yet.' : 'Not opened yet.'}</span>
                          </Stack>
                        </Row>
                      </div>
                    );
                  })}
                </Stagger>
              )}
            </Stack>
          )}
        </Section>
        <style>{clStyles}</style>
      </ScrollArea>
    </PageShell>
  );
}

const clStyles = `
  /* Flat rows (Less Clutter): a hairline between, no card. */
  .cl-rows { display: flex; flex-direction: column; }
  .cl-row { position: relative; padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); text-align: left; }
  .cl-rows > :last-child .cl-row, .cl-rows > .cl-row:last-child { border-bottom: 0; }
  .cl-row:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .cl-row .v-stretch:focus-visible { outline: 0; }
  .cl-thumb { width: 56px; flex: 0 0 56px; aspect-ratio: 1 / 1; border: 1px solid var(--v-border); background: var(--v-surface-3); }
  .cl-thumb img { object-fit: contain; }
  .cl-thumb-empty { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; color: var(--v-text-3); }
  .cl-client { font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text-1); }
  .cl-title { font-size: var(--v-text-sm); color: var(--v-text-2); }
`;
