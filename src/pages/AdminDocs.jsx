import { useMemo, useState } from 'react';
import { PageShell, ScrollArea, Row, Button, ListBar, FilterSheet, filterCount, HoldMenu, Menu, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, SwipeRow, QuickLook, Pill, Icon, useDelayedLoading, useMediaQuery, useToast } from '../ui';
import ListSearch from '../components/ListSearch';
import DocRow from '../components/docs/DocRow';
import DocLook, { docLookStyles } from '../components/work/DocLook';
import { PaneRow, PaneRowsSkeleton, paneListStyles } from '../components/work/PaneList';
import usePick from '../components/work/usePick';
import { docEditorStyles } from '../components/docs/docs.styles';
import { copyText } from '../components/ClientWorkspace';
import { useTopBar } from '../shell/ShellContext';
import { DOC_TYPES, docPlainText } from '../shared/docBlocks';
import { docsOf, groupByType, groupByClient, matchDoc, typeLabel, fetchDoc, contractStatus, needsSigning, editedLabel, CONTRACT_PILL } from '../lib/docs';
import { COPY } from '../shared/copy';
import { isTest } from '../lib/testClient';

/* All docs (docs job, milestone 5), two doors into one screen:
 *   /clients/:id/docs   one client's docs, grouped by type, a focused screen (Back, the title, New doc)
 *   /docs               every client's docs (the More page's Docs section), flat, filtered by type and by client
 * Search looks at the title, the type and the block text; sort is by last edit or by creation, pinned first either way. Each row is the
 * Docs card's row. On a phone a swipe right pins, a swipe left deletes (with Undo), a long press opens the row's sheet (Open, Pin, Duplicate,
 * Copy as text, Delete); on a computer the row has a menu with the same items. Deleting moves a doc to Recently Deleted.
 * From 1024px the picked doc reads beside the list (src/components/work/DocLook.jsx, the doc page's own reading view) and Edit opens its
 * page; with nothing picked it is the first one. */
/* The templates row (prompt 3 of 3): four built in starts, each makes the doc at once with the client's fields filled. */
/* Less Clutter: one segment (All, To sign, Pinned, each with its count) and one Filter sheet (Type, Client, Sort); New doc (the + on a
   phone, the top bar's action on a client's page) opens the Templates sheet, so the list carries no templates row. A long press lifts
   a row with its actions. */
const SEGS = [{ id: '', label: 'All' }, { id: 'signing', label: 'To sign' }, { id: 'pinned', label: 'Pinned' }];
const SORTS = [{ id: 'edited', label: 'Last edited' }, { id: 'created', label: 'Created' }];

export default function AdminDocs({ lead = null, forClient = false, leads = [], projects, sets, docsApi, loading = false, onBack }) {
  const toast = useToast();
  const phone = useMediaQuery('(max-width: 767px)');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('edited');
  const [typeId, setTypeId] = useState('');
  const [clientId, setClientId] = useState('');
  const [chip, setChip] = useState(''); // '' | 'signing' | 'pinned'
  const [held, setHeld] = useState(null);         // { el, d }: the row a long press lifted
  const [filterOpen, setFilterOpen] = useState(false);
  const ops = docsApi?.ops;
  const showSkel = useDelayedLoading(loading || !!docsApi?.loading);
  const now = Date.now();

  const byLead = useMemo(() => new Map(leads.map(l => [String(l._id), l])), [leads]);
  const mine = useMemo(() => (lead ? docsOf(docsApi?.docs, lead._id) : (docsApi?.docs || [])), [docsApi?.docs, lead]);
  const chipPass = (d) => (chip === 'signing' ? needsSigning(d, byLead) : chip === 'pinned' ? !!d.pinned : true);
  const shown = useMemo(() => mine.filter(d => matchDoc(d, q) && (!typeId || (d.type || 'general') === typeId) && (!clientId || String(d.leadId) === clientId) && chipPass(d)), [mine, q, typeId, clientId, chip, byLead]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => (lead ? groupByType(shown, sort) : groupByClient(shown, byLead, sort)), [lead, shown, byLead, sort]);
  const ready = !(loading || docsApi?.loading || (forClient && !lead));
  const drawn = useMemo(() => groups.flatMap(g => g.docs), [groups]);
  const { pane, current, curId, isOn, pick } = usePick(ready ? drawn : [], { ready, total: mine.length, view: [q, typeId, clientId, chip, sort].join('|'), find: (id) => mine.find(d => String(d._id) === id) });
  const signingN = useMemo(() => mine.filter(d => needsSigning(d, byLead)).length, [mine, byLead]);
  const pinnedN = useMemo(() => mine.filter(d => d.pinned).length, [mine]);
  const counts = useMemo(() => Object.fromEntries(DOC_TYPES.map(t => [t.id, mine.filter(d => (d.type || 'general') === t.id).length])), [mine]);
  const clientsWithDocs = useMemo(() => [...new Set(mine.map(d => String(d.leadId)))].map(id => ({ id, label: byLead.get(id)?.business || 'Client' })).sort((a, b) => a.label.localeCompare(b.label)), [mine, byLead]);
  const filterNames = [typeId ? typeLabel(typeId) : '', clientId ? byLead.get(clientId)?.business : '', chip === 'signing' ? 'To sign' : chip === 'pinned' ? 'Pinned' : ''].filter(Boolean);
  const fGroups = [
    { id: 'type', label: 'Type', single: true, base: '', options: [{ id: '', label: 'Every type', count: mine.length }, ...DOC_TYPES.filter(t => counts[t.id] > 0).map(t => ({ id: t.id, label: t.label, count: counts[t.id] }))] },
    ...(!lead && clientsWithDocs.length > 1 ? [{ id: 'client', label: 'Client', single: true, base: '', options: [{ id: '', label: 'Every client' }, ...clientsWithDocs] }] : []),
    { id: 'sort', label: 'Sort', single: true, options: SORTS },
  ];
  const fValue = { type: typeId, client: clientId, sort };
  const onFilter = (gid, v) => { if (gid === 'type') setTypeId(v); else if (gid === 'client') setClientId(v); else if (gid === 'sort') setSort(v); };
  const clear = () => { setQ(''); setTypeId(''); setClientId(''); setChip(''); };
  const newDoc = () => { if (lead) docsApi.newDoc(lead); else docsApi.pickClient(); };
  /* A per client page is a focused screen and declares New doc; the all clients page is a tabs screen (More), whose top bar is Search, Quick add (it has New doc) and Notifications. */
  useTopBar({ title: lead ? `${lead.business}, docs` : 'Docs', back: onBack, actions: lead || forClient ? [{ id: 'new', label: 'New doc', icon: 'Plus', onClick: newDoc }] : undefined });

  const pin = async (d) => { const r = await ops.patch(d._id, { pinned: !d.pinned }); if (!r.ok) toast.error(COPY.error.save); else toast.success(d.pinned ? 'Unpinned.' : 'Pinned to the card.'); };
  const dup = async (d) => { const item = await ops.duplicate(d); if (item) toast.success('Duplicated.'); else toast.error(COPY.error.save); };
  const copyIt = async (d) => { const r = await fetchDoc(d._id); if (r.ok) copyText(toast, docPlainText(r.data.item), 'Doc'); else toast.error(COPY.error.copy); };
  const del = async (d) => {
    if (!(await ops.remove(d))) { toast.error(COPY.error.save); return; }
    toast.undo('Moved to Recently Deleted.', () => ops.restore(d._id), { seconds: 6 });
  };
  const itemsFor = (d) => [
    { id: 'open', label: 'Open', icon: 'File02', onSelect: () => docsApi.openDoc(d) },
    { id: 'pin', label: d.pinned ? 'Unpin from card' : 'Pin to card', icon: 'Pin01', onSelect: () => pin(d) },
    { id: 'dup', label: 'Duplicate', icon: 'FilePlus01', onSelect: () => dup(d) },
    { id: 'copy', label: 'Copy as text', icon: 'Copy01', onSelect: () => copyIt(d) },
    'divider',
    { id: 'del', label: 'Move to Recently Deleted', icon: 'Trash01', danger: true, onSelect: () => del(d) },
  ];
  const row = (d) => {
    const clientName = lead ? '' : (byLead.get(String(d.leadId))?.business || 'Client');
    if (pane) {
      const st = CONTRACT_PILL[contractStatus(d, lead || byLead.get(String(d.leadId)))]; const title = d.title || 'Untitled';
      return <PaneRow key={d._id} id={String(d._id)} data-doc-id={d._id} name={title} label={`Read ${title}${clientName ? `, ${clientName}` : ''}`} on={isOn(d)} onPick={pick} className={d.pinned ? 'is-pinned' : ''} sub={<>{d.pinned && <><Icon icon="Pin01" size="var(--v-icon-sm)" /><span className="v-sr-only">Pinned. </span></>}{isTest(d) && !lead ? `${COPY.testClient.tag}, ` : ''}{typeLabel(d.type)}, {editedLabel(d, now).toLowerCase()}</>} end={st && <Pill tone={st.tone} label={st.label} size="sm" icon={false} variant="soft" />} menu={<Menu label={`${title} actions`} items={itemsFor(d)} />} />;
    }
    return (
      <SwipeRow key={d._id} enabled={phone} right={{ label: d.pinned ? 'Unpin' : 'Pin', icon: 'Pin01', tone: 'primary', onCommit: () => pin(d) }} left={{ label: 'Delete', icon: 'Trash01', tone: 'danger', onCommit: () => del(d) }} onHold={(el) => setHeld({ el, d })}>
        <ul className="ad-one"><DocRow doc={d} client={clientName} test={!lead} status={contractStatus(d, lead || byLead.get(String(d.leadId)))} now={now} onOpen={docsApi.openDoc} controls={!phone ? <Menu label={`${d.title || 'Untitled'} actions`} items={itemsFor(d)} /> : undefined} /></ul>
      </SwipeRow>
    );
  };

  let body;
  if (showSkel) {
    /* The shape of the loaded list: the search, the segment and Filter, then the rows in groups (by type for one client, by client on All docs). Row heights follow the rows' own: one line titles are 64, a title that wraps is 86. */
    const perClient = !!lead || forClient;
    const rowH = phone ? [68, 92, 68, 68, 68, 68, 68] : [44, 62, 44, 44, 44, 44, 44];
    const rows = (hs) => hs.map((h, i) => <SkeletonBlock key={i} height={h} radius="var(--v-radius-md)" />);
    body = (
      <div className="ad-skel" aria-busy="true" aria-hidden="true">
        <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
        <ListBar.Skeleton filter width={246} />
        <div className="ad-groups">{(perClient ? rowH.slice(0, 5).map(h => [h]) : [rowH.slice(0, phone ? 4 : 5)]).map((hs, i) => <section key={i} className="ad-group"><p className="ad-group-h"><SkeletonBlock width={72} height={16} /></p>{pane ? <PaneRowsSkeleton rows={hs.length} end={false} /> : <div className="ad-rows">{rows(hs)}</div>}</section>)}</div>
      </div>
    );
  } else if (forClient && !lead) {
    body = <EmptyState icon="File02" title="This client is not here" description="They may have been deleted. Their docs are in Recently Deleted until you purge them." action={{ label: 'Back', onClick: onBack }} />;
  } else if (docsApi?.error) {
    body = <ErrorState title="Docs did not load" description="Nothing was lost. Try again." onRetry={docsApi.reload} />;
  } else if (!mine.length) {
    body = lead
      ? <EmptyState icon="File02" title={COPY.empty['clients.docs'].title} description={COPY.empty['clients.docs'].description} action={{ label: 'New doc', icon: 'Plus', onClick: newDoc }} />
      : <EmptyState icon="File02" title={COPY.docs.allEmpty.title} description={COPY.docs.allEmpty.description} action={{ label: 'New doc', icon: 'Plus', onClick: newDoc }} />;
  } else {
    body = (
      <>
        <ListSearch value={q} onChange={setQ} placeholder="Search titles and what is in them" label="Search docs" className="ad-search" />
        <ListBar segments={SEGS.map(c => ({ ...c, count: c.id === 'signing' ? signingN : c.id === 'pinned' ? pinnedN : mine.length }))} value={chip} onChange={setChip} filter={{ count: filterCount(fGroups, fValue), onOpen: () => setFilterOpen(true) }} className="ad-bar" />
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="docs" resultCount={shown.length} groups={fGroups} value={fValue} onChange={onFilter} onClear={() => { setTypeId(''); setClientId(''); setSort('edited'); }} />
        {shown.length === 0 ? <NoResults noun="docs" query={q} filters={filterNames} onClear={clear} /> : (
          <Stagger className="ad-groups" cap={4}>
            {groups.map(g => (
              <section key={g.id} className={`ad-group${lead ? '' : ' ad-group--client'}`} aria-label={g.label}>
                <p className="ad-group-h">{g.label}<span className="ad-group-n">{g.docs.length}</span></p>
                {pane ? <ul className="wp-list">{g.docs.map(row)}</ul> : <div className="ad-rows">{g.docs.map(row)}</div>}
              </section>
            ))}
          </Stagger>
        )}
      </>
    );
  }

  return (
    <PageShell className="aa-main aa-main--wide ad-page">
      <div className="v-split">
      <ScrollArea wide className="ad-scroll">
        {/* One header rule (the shell, milestone 3): the top bar holds the title and Back; the page shows its count line and, on All docs, New doc (a client's docs declare it as a top bar action). */}
        {!phone && (
          <div className="ad-top">
            <Row gap={2} align="center" justify="between" wrap>
              <p className="ad-count">{lead ? `${lead.business}: ${mine.length} ${mine.length === 1 ? 'doc' : 'docs'}` : `${mine.length} ${mine.length === 1 ? 'doc' : 'docs'}`}</p>
              {!(lead || forClient) && <Button icon="Plus" onClick={newDoc} className="ad-new">New doc</Button>}
            </Row>
          </div>
        )}
        {phone && !lead && !forClient && (showSkel || mine.length > 0) && <div className="ad-phone-new">{showSkel ? <SkeletonBlock width={116} height={44} radius="var(--v-radius-md)" /> : <Button icon="Plus" variant="secondary" onClick={newDoc} className="ad-new">New doc</Button>}</div>}
        {phone && (lead || forClient) && <h1 className="ad-title ad-title--phone lay-title">{lead ? lead.business : <SkeletonBlock width={140} height={16} />}</h1>}
        <div className="ad-body">{body}</div>
      </ScrollArea>
      <QuickLook pane open={pane && (showSkel || (ready && mine.length > 0 && !docsApi?.error))} id={curId} label={current ? `The doc: ${current.title || 'Untitled'}` : 'The doc'}>
        {showSkel ? <DocLook.Skeleton /> : current ? <DocLook key={curId} id={curId} lead={lead || byLead.get(String(current.leadId)) || null} leadsLoading={loading} projects={projects} sets={sets} docsApi={docsApi} onEdit={docsApi.openDoc} /> : <p className="wp-pick">{COPY.desk.pick('a doc')}</p>}
      </QuickLook>
      </div>
      <HoldMenu target={held?.el || null} label={`${held?.d?.title || 'Untitled'} actions`} items={held ? itemsFor(held.d).filter(x => x !== 'divider') : []} onClose={() => setHeld(null)} />
      <style>{`${adStyles}${paneListStyles}${docEditorStyles}${docLookStyles}`}</style>
    </PageShell>
  );
}

const adStyles = `
  .ad-count { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .ad-top { position: sticky; top: 0; z-index: var(--v-z-sticky); padding: var(--v-space-3) 0; background: var(--v-bg); border-bottom: 1px solid var(--v-border-1); }
  .ad-title--phone { font-size: var(--v-text-md); line-height: var(--v-lh-md); min-height: var(--v-lh-md); color: var(--v-text-2); }
  .ad-body { display: flex; flex-direction: column; gap: var(--v-space-3); padding-top: var(--v-space-4); padding-bottom: var(--v-space-6); min-width: 0; }
  .ad-phone-new { display: flex; padding-top: var(--v-space-1); }
  .ad-skel { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .ad-groups, .ad-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .ad-groups { gap: var(--v-space-4); }
  .ad-group { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .ad-group-h { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .ad-group-n { font-variant-numeric: tabular-nums; }
  .ad-one { list-style: none; margin: 0; padding: 0; }
  .ad-hint { margin: 0; font-size: var(--v-text-sm); color: var(--v-text-3); }
`;
