import { useMemo, useState } from 'react';
import { PageShell, ScrollArea, Section, Row, Stack, Card, Button, FilterBar, ListBar, FilterSheet, Pill, Table, EmptyState, NoResults, ErrorState, SkeletonBlock, SkeletonText, useMediaQuery, useToast } from '../ui';
import { COPY } from '../shared/copy';
import { fmtDate } from '../shared/dates';
import { useTopBar } from '../shell/ShellContext';
import ListSearch from '../components/ListSearch';
import { quoteRows, quoteSums, quoteStatusOf, fmtMoney, QUOTE_STATUS, QUOTE_STATUS_IDS } from '../lib/quote';
import { segmentOf } from '../lib/segment';
import { realOnly } from '../lib/testClient';
import { WhoCell, Lines, Amount, useSort, SENT_COLUMN, workTableStyles } from '../components/work/WorkTable';

/* Quotes (/quotes): every quote in one list, reached from Home's list, the sidebar and New quote. The count line, a search over
 * business, person and number, one segment (Drafts, Sent, Accepted, each with its count), then flat rows: who it is for, its number,
 * its total, where it stands and when it last changed. Declined quotes are behind Filter, which shows only when there is one. A
 * search looks across every status. A row opens the editor (/quotes/:id); New quote is the one primary action (the + on a phone).
 * From 768px (desktop job) the segment is a bar of totals that filters (what each status adds up to; a tap on the one that is on shows
 * every quote) and the rows are one table: the client with their logo, what for, sent, where it stands, the total on the right edge.
 * Nothing here sends. */
export const QUOTE_TONE = { draft: 'neutral', sent: 'progress', accepted: 'booked', declined: 'danger' };
const SEGS = ['draft', 'sent', 'accepted'];
const SEG_LABEL = { draft: 'Drafts', sent: 'Sent', accepted: 'Accepted' };
const totalOf = (q) => quoteSums(q.lines);
const SORTS = { who: q => q.business || '', sent: q => q.sentAt || '', stands: q => q.updatedAt || q.createdAt || '', total: q => totalOf(q).total };

export default function AdminQuotes({ quotesApi, leads = [], loading = false }) {
  const toast = useToast();
  const phone = useMediaQuery('(max-width: 767px)');
  const roomy = useMediaQuery(SENT_COLUMN);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useTopBar(null);
  const all = loading ? undefined : quotesApi?.quotes; // the audits' forced loading state shows nothing that has loaded
  const quotes = useMemo(() => all && realOnly(all), [all]); // the test client's quotes open from its record and are in no count or total
  const waiting = loading || !!quotesApi?.loading;
  const counts = useMemo(() => quoteRows(quotes || [], {}).counts, [quotes]);
  const chip = segmentOf(picked, SEGS, counts, ['declined', 'all']);
  const searching = !!q.trim(); // a search looks across every status
  const view = useMemo(() => quoteRows(quotes || [], { query: q, status: searching ? 'all' : chip }), [quotes, q, chip, searching]);
  const [tableRows, sort, setSort] = useSort(view.rows, SORTS);
  const byLead = useMemo(() => new Map(leads.map(l => [String(l._id), l])), [leads]);
  const newQuote = async () => {
    setBusy(true);
    try { if (!(await quotesApi?.newQuote?.())) toast.error(COPY.error.create); } finally { setBusy(false); }
  };
  const clear = () => { setQ(''); setPicked(''); };
  const countLine = waiting ? ' ' : `${view.total} ${view.total === 1 ? 'quote' : 'quotes'}${searching ? `, ${view.rows.length} match` : ''}`;

  const pick = (id) => { setQ(''); setPicked(id); };
  const boxOf = (id) => {
    const of = quoteRows(quotes || [], { status: id }).rows.map(totalOf);
    return { id, label: SEG_LABEL[id], tone: QUOTE_TONE[id], value: fmtMoney(of.reduce((n, s) => n + s.total, 0), of.some(s => s.hasCents)), note: `${of.length} ${of.length === 1 ? 'quote' : 'quotes'}` };
  };
  /* What for: the first line's name, and how many more there are. */
  const whatFor = (row) => { const l = row.lines || []; return l.length ? `${l[0].label || 'A line'}${l.length > 1 ? ` and ${l.length - 1} more` : ''}` : 'Nothing on it yet'; };
  const columns = [
    { id: 'who', label: 'Client', width: roomy ? '32%' : '28%', sortable: true, always: true, render: (row) => <WhoCell lead={byLead.get(String(row.leadId))} name={row.business || 'No one yet'} sub={row.person} /> },
    { id: 'what', label: 'What for', render: (row) => <Lines top={whatFor(row)} sub={[row.number, !roomy && row.sentAt && `sent ${fmtDate(row.sentAt)}`].filter(Boolean).join(', ')} /> },
    roomy && { id: 'sent', label: 'Sent', sortable: true, defaultDir: 'desc', render: (row) => <span className="wt-day">{row.sentAt ? fmtDate(row.sentAt) : 'Not yet'}</span> },
    { id: 'stands', label: 'Where it stands', sortable: true, defaultDir: 'desc', render: (row) => <span className="wt-stand"><Pill tone={QUOTE_TONE[quoteStatusOf(row)]} label={QUOTE_STATUS[quoteStatusOf(row)]} size="sm" icon={false} /><span className="wt-sub">Changed {fmtDate(row.updatedAt || row.createdAt)}</span></span> },
    { id: 'total', label: 'Total', sortable: true, defaultDir: 'desc', align: 'end', render: (row) => <Amount>{fmtMoney(totalOf(row).total, totalOf(row).hasCents)}</Amount> },
  ].filter(Boolean);
  const declined = counts.declined || chip === 'declined';
  let body;
  if (quotesApi?.error && !view.total) body = <Card><ErrorState title="Quotes did not load" description="Nothing was lost. Try again." onRetry={quotesApi.reload} /></Card>;
  else if (waiting && !view.total) body = (
    /* The loaded shape: the search (and Filter and New quote on a computer), the bar of totals and the table; on a phone the segment, then
       flat rows (two lines of text and a pill each). */
    <div className="qs-skel" aria-busy="true" aria-hidden="true">
      <div className="qs-top"><div className="qs-grow lsr-skel"><SkeletonBlock height={44} radius="var(--v-radius-md)" /></div>{!phone && <><SkeletonBlock width={94} height={44} radius="var(--v-radius-md)" /><SkeletonBlock width={136} height={44} radius="var(--v-radius-md)" /></>}</div>
      {phone ? <><ListBar.Skeleton filter width={272} /><div className="qs-rows">{[0, 1, 2, 3].map(i => <div key={i} className="qs-row"><SkeletonText lines={2} /></div>)}</div></>
        : <><FilterBar.Skeleton count={3} /><div className="wt qs-table"><Table.Skeleton rows={3} cols={roomy ? 5 : 4} selectable={false} actions widths={['75%', '70%', 80, 110, 60]} /></div></>}
    </div>
  );
  else if (!view.total) { const E = COPY.empty.quotes; body = <EmptyState icon="Receipt" title={E.title} description={E.description} action={{ label: E.action, icon: 'Plus', onClick: newQuote }} />; }
  else body = (
    <>
      <div className="qs-top">
        <ListSearch value={q} onChange={setQ} placeholder={phone ? 'Search quotes' : 'Search business, person or number'} label="Search quotes" className="qs-grow qs-search" />
        {/* On a phone New quote is the + beside the tabs. */}
        {!phone && !!declined && <Button variant="secondary" icon="FilterLines" className="v-lbar-filter" data-filters={chip === 'declined' && !searching ? 1 : 0} aria-label={chip === 'declined' && !searching ? 'Filter, 1 on' : 'Filter'} onClick={() => setFilterOpen(true)}>{chip === 'declined' && !searching ? 'Filter, 1' : 'Filter'}</Button>}
        {!phone && <Button icon="Plus" loading={busy} onClick={newQuote} className="qs-new">New quote</Button>}
      </div>
      {!phone ? <FilterBar label={COPY.desk.totals.quotes} items={SEGS.map(boxOf)} value={searching ? null : chip} onChange={(id) => pick(id || 'all')} />
      : <ListBar segments={SEGS.map(id => ({ id, label: SEG_LABEL[id], count: counts[id] || 0 }))} value={searching ? '' : chip} onChange={pick}
        filter={declined ? { count: chip === 'declined' && !searching ? 1 : 0, onOpen: () => setFilterOpen(true) } : null} />}
      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="quotes" resultCount={view.rows.length}
        groups={[{ id: 'status', label: 'Status', single: true, options: QUOTE_STATUS_IDS.map(id => ({ id, label: QUOTE_STATUS[id], count: counts[id] || 0 })) }]}
        value={{ status: chip }} onChange={(_, id) => pick(id)} onClear={() => setPicked('')} />
      {view.rows.length === 0 ? <NoResults noun="quotes" query={q} filters={searching ? [] : [QUOTE_STATUS[chip]]} onClear={clear} /> : !phone ? (
        <Table className="wt qs-table" aria-label="Quotes" columns={columns} rows={tableRows} rowKey={(r) => String(r._id)} columnChooser={false} sort={sort} onSort={setSort}
          onRowClick={(r) => quotesApi.openQuote(r)} rowClassName={(r) => `qs-tr is-${quoteStatusOf(r)}`}
          rowActions={(r) => <span className="wt-acts"><Button variant="secondary" onClick={() => quotesApi.openQuote(r)} className="qs-open" aria-label={`Open ${r.number} for ${r.business || 'no one yet'}`}>Open</Button></span>} />
      ) : (
        <ul className="qs-rows" data-v-enter>
          {view.rows.map(row => {
            const s = quoteSums(row.lines); const st = quoteStatusOf(row);
            const who = row.business || 'No one yet';
            return (
              <li key={row._id}>
                <div className={`qs-row is-${st}`} data-row-id={String(row._id)}>
                  <button type="button" className="v-stretch" onClick={() => quotesApi.openQuote(row)} aria-label={`Open ${row.number} for ${who}, ${fmtMoney(s.total, s.hasCents)}, ${QUOTE_STATUS[st]}`}>{who}</button>
                  <Row gap={3} align="start" wrap={false} style={{ minWidth: 0 }}>
                    <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
                      <span className="qs-who lay-truncate">{who}</span>
                      <span className="qs-line lay-truncate">{[row.person, row.number, fmtDate(row.updatedAt || row.createdAt)].filter(Boolean).join(' · ')}</span>
                    </Stack>
                    <Stack gap={1} align="end">
                      <span className="qs-amt">{fmtMoney(s.total, s.hasCents)}</span>
                      <Pill tone={QUOTE_TONE[st]} label={QUOTE_STATUS[st]} size="sm" icon={false} />
                    </Stack>
                  </Row>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
  return (
    <PageShell className="aa-main aa-main--wide qs-shell">
      <ScrollArea wide className="qs-page">
        {!phone && <Section description={waiting ? undefined : countLine} loading={waiting} />}
        {phone && <p className="qs-count" aria-live="polite">{countLine}</p>}
        {body}
      </ScrollArea>
      <style>{qsStyles}</style>
    </PageShell>
  );
}
const qsStyles = `${workTableStyles}
  .qs-page { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .qs-count { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .qs-skel { display: flex; flex-direction: column; gap: var(--v-space-4); }
  @media (min-width: 768px) { .qs-skel { gap: var(--v-space-5); } }
  .qs-top { display: flex; gap: var(--v-space-2); align-items: center; min-height: 52px; }
  .qs-grow { flex: 1 1 auto; min-width: 0; }
  .qs-new, .qs-skel .qs-top > :last-child:not(.qs-grow) { flex: 0 0 auto; margin-left: auto; }
  /* Flat rows (Less Clutter): no card around a row, a hairline under it. */
  .qs-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .qs-row { position: relative; min-height: 72px; padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); box-sizing: border-box; }
  .qs-rows > :last-child .qs-row, .qs-rows > .qs-row:last-child { border-bottom: 0; }
  .qs-row:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-md); }
  .qs-who { font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .qs-line { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .qs-amt { font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: 1; font-variant-numeric: tabular-nums; }
  .qs-rows[data-v-enter] > li { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .qs-rows[data-v-enter] > li { animation: none; } }
`;
