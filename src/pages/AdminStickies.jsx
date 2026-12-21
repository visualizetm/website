import { useEffect, useMemo, useState } from 'react';
import { PageShell, ScrollArea, Card, Button, ListBar, FilterSheet, filterCount, HoldMenu, Menu, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, SwipeRow, Icon, useDelayedLoading, useMediaQuery, useToast } from '../ui';
import ListSearch from '../components/ListSearch';
import { useTopBar } from '../shell/ShellContext';
import { VIEWS, STICKY_COLORS, COLOR_LABEL, viewCounts, sortStickies, matchSticky, attachedLine, previewText, titleOf, colorOf, isDone } from '../lib/stickies';
import { segmentOf } from '../lib/segment';
import { COPY } from '../shared/copy';

/* Stickies (/stickies; stickies job): every sticky note, one level under Home (its row is in the Pipeline group, after the
 * Calendar). Less Clutter: the meta line, a search, then the ListBar with Pinned, Attached and Loose and their counts, and one
 * Filter sheet (Show: open notes, Done or Recently Deleted; colour; client). The list opens on its first view with rows and a
 * search looks across the open notes of every view. A computer shows coloured paper cards in a grid, a phone flat rows with a
 * 4px colour edge; either way one real control per note (the stretched button) opens the one composer with { id }. A long press
 * (a phone) or the card's menu (a computer) holds Pin, Done, Attach, Make a task (a note on a client only: one task through
 * addTask and checklistsPatch, nothing automatic) and Delete with Undo. Every write goes through stickiesApi.ops. */
const C = COPY.stickies;
const VIEW_IDS = VIEWS.map(v => v.id);

export default function AdminStickies({ leads = [], stickiesApi: api, onMakeTask, loading = false }) {
  useTopBar(null);
  const toast = useToast();
  const phone = useMediaQuery('(max-width: 767px)');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const [show, setShow] = useState(''); // '' (open notes) | 'done' | 'deleted'
  const [colour, setColour] = useState('');
  const [clientId, setClientId] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [held, setHeld] = useState(null); // { el, s }: the note a long press lifted
  const ops = api?.ops;
  const items = useMemo(() => (loading ? [] : api?.items || []), [loading, api?.items]); // the audits' forced loading state shows nothing loaded
  const waiting = loading || !!api?.loading;
  const showSkel = useDelayedLoading(waiting);
  useEffect(() => { if (show === 'deleted') ops?.loadDeleted(); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  const byLead = useMemo(() => new Map((leads || []).map(l => [String(l._id), l])), [leads]);
  const leadOf = (s) => (s?.leadId ? byLead.get(String(s.leadId)) || null : null);
  const open = useMemo(() => items.filter(s => !isDone(s)), [items]);
  const done = useMemo(() => items.filter(isDone), [items]);
  const counts = useMemo(() => viewCounts(items), [items]);
  const seg = segmentOf(picked, VIEW_IDS, counts);
  const searching = !!q.trim();
  const base = show === 'deleted' ? api?.deleted || [] : show === 'done' ? done : searching ? open : items.filter((VIEWS.find(v => v.id === seg) || VIEWS[0]).test);
  const rows = sortStickies(base.filter(s => (!colour || colorOf(s) === colour) && (!clientId || String(s.leadId) === clientId) && matchSticky(s, q, leadOf(s))));
  const deletedLoading = show === 'deleted' && !api?.deleted;

  const pool = show === 'deleted' ? api?.deleted || [] : show === 'done' ? done : open;
  const colourN = (c) => pool.filter(s => colorOf(s) === c).length;
  const clients = useMemo(() => [...new Set(items.filter(s => s.leadId).map(s => String(s.leadId)))]
    .map(id => ({ id, label: byLead.get(id)?.business || byLead.get(id)?.name || 'A client', count: items.filter(s => String(s.leadId) === id && !isDone(s)).length }))
    .sort((a, b) => a.label.localeCompare(b.label)), [items, byLead]);
  const fGroups = [
    { id: 'show', label: C.show, single: true, base: '', options: [{ id: '', label: C.openNotes, count: open.length }, { id: 'done', label: C.doneView, count: done.length }, { id: 'deleted', label: C.deletedView, ...(api?.deleted ? { count: api.deleted.length } : {}) }] },
    { id: 'colour', label: C.colours, single: true, base: '', options: [{ id: '', label: C.everyColour }, ...STICKY_COLORS.map(c => ({ id: c, label: COLOR_LABEL[c], count: colourN(c) }))] },
    ...(clients.length > 1 ? [{ id: 'client', label: C.client, single: true, base: '', options: [{ id: '', label: C.everyClient }, ...clients] }] : []),
  ];
  const fValue = { show, colour, client: clientId };
  const onFilter = (gid, v) => { if (gid === 'show') setShow(v); else if (gid === 'colour') setColour(v); else if (gid === 'client') setClientId(v); };
  const clearFilters = () => { setShow(''); setColour(''); setClientId(''); };
  const clearAll = () => { setQ(''); clearFilters(); };
  const filterNames = [show === 'done' ? C.doneView : show === 'deleted' ? C.deletedView : '', colour ? COLOR_LABEL[colour] : '', clientId ? clients.find(c => c.id === clientId)?.label : '', !show && !searching ? VIEWS.find(v => v.id === seg)?.label : ''].filter(Boolean);
  const newNote = () => api?.openSticky({});

  /* The writes: each through stickiesApi.ops, a toast to say it landed. */
  const pin = async (s) => { const r = await ops.patch(s._id, { pinned: !s.pinned }); if (!r.ok) toast.error(COPY.error.save); else toast.success(s.pinned ? C.unpinned : C.pinned); };
  const tick = async (s) => { const r = await ops.patch(s._id, { done: !isDone(s) }); if (!r.ok) toast.error(COPY.error.save); else toast.success(isDone(s) ? C.markedOpen : C.markedDone); };
  const del = async (s) => {
    if (!(await ops.remove(s._id))) { toast.error(COPY.error.save); return; }
    toast.undo(C.deleted, () => ops.restore(s._id), { seconds: 6 });
  };
  const restore = async (s) => { if (await ops.restore(s._id)) toast.success(C.restored); else toast.error(COPY.error.save); };
  /* Make a task: one explicit task with the note's first line on the note's client, through the shell's addTask and
     checklistsPatch helper. The note stays as it is. */
  const makeTask = async (s, lead) => { const ok = await onMakeTask(lead, titleOf(s)); if (ok) toast.success(C.madeTask); else toast.error(COPY.error.save); };
  const itemsFor = (s) => {
    const lead = leadOf(s);
    return [
      { id: 'pin', label: s.pinned ? C.unpin : C.pin, icon: 'Pin01', onSelect: () => pin(s) },
      { id: 'done', label: isDone(s) ? C.undone : C.done, icon: 'CheckDone01', onSelect: () => tick(s) },
      { id: 'attach', label: C.attach, icon: 'Link01', onSelect: () => api.openSticky({ id: String(s._id), attach: true }) },
      ...(lead && onMakeTask ? [{ id: 'task', label: C.makeTask, icon: 'CheckSquare', onSelect: () => makeTask(s, lead) }] : []),
      'divider',
      { id: 'del', label: C.del, icon: 'Trash01', danger: true, onSelect: () => del(s) },
    ];
  };

  const note = (s) => {
    const id = String(s._id);
    const gone = show === 'deleted';
    const line = attachedLine(s, leadOf(s));
    const title = titleOf(s);
    const card = (
      <Card as="article" className={`sk-card is-${colorOf(s)}${s.pinned ? ' is-pinned' : ''}${isDone(s) ? ' is-done' : ''}`} data-sticky-id={id}>
        {!gone && <button type="button" className="v-stretch" onClick={() => api.openSticky({ id })} aria-label={C.open(title, line)}>{title}</button>}
        <p className="sk-text">{previewText(s, phone ? 120 : 240) || C.emptyNote}</p>
        <div className="sk-foot">
          {s.pinned && !gone && <Icon icon="Pin01" size="var(--v-icon-sm)" className="sk-mark" />}
          {isDone(s) && !gone && <Icon icon="CheckDone01" size="var(--v-icon-sm)" className="sk-mark" />}
          <span className="sk-line lay-truncate">{line || C.attachNone}</span>
          {gone
            ? <Button variant="secondary" icon="RefreshCw01" onClick={() => restore(s)} className="sk-restore v-above" aria-label={`${C.restore}: ${title}`}>{C.restore}</Button>
            : <span className="v-above sk-menu"><Menu label={C.actions(title)} items={itemsFor(s)} /></span>}
        </div>
      </Card>
    );
    if (!phone || gone) return <div key={id} className="sk-cell">{card}</div>;
    return (
      <SwipeRow key={id} right={{ label: s.pinned ? C.unpin : C.pin, icon: 'Pin01', tone: 'primary', onCommit: () => pin(s) }} left={{ label: C.del, icon: 'Trash01', tone: 'danger', onCommit: () => del(s) }} onHold={(el) => setHeld({ el, s })}>
        {card}
      </SwipeRow>
    );
  };

  const skelCards = (n) => (
    <div className={phone ? 'sk-rows' : 'sk-grid'}>
      {Array.from({ length: n }, (_, i) => <SkeletonBlock key={i} height={phone ? 72 : 148} radius="var(--v-radius-md)" />)}
    </div>
  );
  let body;
  if (showSkel || (waiting && !items.length)) {
    /* The loaded shape: the search, the segment and Filter, then the notes (cards on a computer, rows on a phone). */
    body = (
      <div className="sk-skel" aria-busy="true" aria-hidden="true">
        <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
        <ListBar.Skeleton filter width={285} />
        {skelCards(phone ? 5 : 6)}
      </div>
    );
  } else if (api?.error && !items.length) {
    body = <Card><ErrorState title={C.loadError} description={C.loadErrorLine} onRetry={api.reload} /></Card>;
  } else if (!items.length && !show) {
    /* The first time, with a way into Recently Deleted kept, so the last note deleted can still come back. */
    body = <EmptyState icon="StickerSquare" title={C.empty.title} description={C.empty.description} action={{ label: C.empty.action, icon: 'Plus', onClick: newNote }} secondary={{ label: C.deletedView, onClick: () => setShow('deleted') }} />;
  } else {
    body = (
      <>
        <ListSearch value={q} onChange={setQ} placeholder={C.searchPlaceholder} label={C.searchLabel} className="sk-search" />
        <ListBar segments={VIEWS.map(v => ({ id: v.id, label: v.label, count: counts[v.id] || 0 }))} value={show || searching ? '' : seg}
          onChange={(id) => { setQ(''); setShow(''); setPicked(id); }} filter={{ count: filterCount(fGroups, fValue), onOpen: () => setFilterOpen(true) }} />
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="notes" resultCount={deletedLoading ? undefined : rows.length} groups={fGroups} value={fValue} onChange={onFilter} onClear={clearFilters} />
        {deletedLoading ? <div aria-busy="true" aria-hidden="true">{skelCards(3)}</div>
          : rows.length === 0 ? <div className="sk-none" data-v-enter=""><NoResults noun="notes" query={q} filters={filterNames} onClear={() => { clearAll(); setPicked(''); }} /></div>
            : <Stagger key={`${show}:${seg}`} className={phone ? 'sk-rows v-flat-cards' : 'sk-grid'} cap={6}>{rows.map(note)}</Stagger>}
      </>
    );
  }
  const metaLine = waiting ? ' ' : C.meta(open.length, open.filter(s => s.leadId).length);

  return (
    <PageShell className="aa-main aa-main--wide sk-page">
      <ScrollArea wide className="sk-scroll">
        <div className="sk-top">
          <p className="sk-meta" aria-live="polite">{metaLine}</p>
          {/* On a phone New sticky is the + beside the tabs. */}
          {!phone && (showSkel ? <SkeletonBlock width={136} height={44} radius="var(--v-radius-md)" /> : items.length > 0 && <Button icon="Plus" onClick={newNote} className="sk-new">{C.newSticky}</Button>)}
        </div>
        <div className="sk-body">{body}</div>
      </ScrollArea>
      <HoldMenu target={held?.el || null} label={C.actions(held ? titleOf(held.s) : '')} items={held ? itemsFor(held.s).filter(x => x !== 'divider') : []} onClose={() => setHeld(null)} />
      <style>{skStyles}</style>
    </PageShell>
  );
}

const skStyles = `
  .sk-scroll { display: flex; flex-direction: column; }
  .sk-top { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-height: var(--v-tap); padding-top: var(--v-space-3); }
  .sk-meta { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .sk-new { flex: 0 0 auto; }
  .sk-body, .sk-skel { display: flex; flex-direction: column; gap: var(--v-space-3); padding-top: var(--v-space-3); padding-bottom: var(--v-space-6); min-width: 0; }
  .sk-skel { padding: 0; }
  .sk-none[data-v-enter] { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  .sk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--v-space-3); min-width: 0; }
  .sk-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .sk-cell { min-width: 0; height: 100%; }
  .sk-grid .v-stagger-item { min-width: 0; }
  .sk-card { --sk-paper: var(--v-sticky-yellow); position: relative; display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .sk-card.is-pink { --sk-paper: var(--v-sticky-pink); } .sk-card.is-blue { --sk-paper: var(--v-sticky-blue); }
  .sk-card.is-green { --sk-paper: var(--v-sticky-green); } .sk-card.is-gray { --sk-paper: var(--v-sticky-gray); }
  .sk-card:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .sk-card .v-stretch:focus-visible { outline: 0; }
  .sk-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--v-text-md); line-height: var(--v-lh-md); display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  .sk-foot { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); min-width: 0; margin-top: auto; }
  .sk-line { flex: 1 1 auto; min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .sk-mark { flex: 0 0 auto; }
  .sk-card.is-done .sk-text { text-decoration: line-through; }
  /* A computer: coloured paper, dark ink on every colour (4.5:1 by the token's own measure). */
  .sk-grid .sk-card { height: 100%; min-height: 148px; padding: var(--v-space-4) var(--v-space-3) var(--v-space-2) var(--v-space-4); background: var(--sk-paper); color: var(--v-sticky-ink); border-color: transparent; }
  .sk-grid .sk-text { -webkit-line-clamp: 7; }
  .sk-grid .sk-line, .sk-grid .sk-mark, .sk-grid .sk-menu .v-ibtn { color: var(--v-sticky-ink); }
  .sk-grid .sk-menu .v-ibtn:hover { background: var(--v-surface-3); color: var(--v-text); }
  /* The focus ring on paper is the ink (6.1:1 or more on every colour); the kit's red ring falls under 3:1 there. */
  .sk-grid .sk-menu .v-ibtn:focus-visible, .sk-grid .sk-restore:focus-visible { outline-color: var(--v-sticky-ink); }
  /* A phone: flat rows, the note's colour as a 4px edge. */
  .v-flat-cards .v-card.sk-card { border-left: 4px solid var(--sk-paper); padding: var(--v-space-3) 0 var(--v-space-1) var(--v-space-3); }
  .sk-rows .sk-text { -webkit-line-clamp: 3; color: var(--v-text); }
  .sk-rows .sk-line, .sk-rows .sk-mark { color: var(--v-text-3); }
  .sk-restore { flex: 0 0 auto; }
`;
