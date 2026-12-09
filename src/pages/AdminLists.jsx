import { useMemo, useRef, useState } from 'react';
import {
  PageShell, ScrollArea, Section, Stack, Row, Card, Button, ProgressBar, Menu, Modal, Input, Select, SegmentedControl, Pill, EmptyState, ErrorState, Stagger,
  SkeletonBlock, useDelayedLoading, useMediaQuery, useRetry, useToast, useConfirm, Icon,
} from '../ui';
import { COPY } from '../shared/copy';
import { useShell, useTopBar } from '../shell/ShellContext';
import { useSelection, useScreenOrigin, useRestore } from '../shell/nav-history';
import LeadCard from '../components/LeadCard';
import ListSearch, { matchesList, matchLine } from '../components/ListSearch';
import ListCard, { listCardStyles } from '../components/ListCard';
import { openLists, listCount, isFull, windowLabel, WINDOWS, listCallerId, LIST_CALLERS } from '../lib/lists';

/* Lists (CRM revamp, step 3): the dial lists Rob builds for the week. A
 * card per open list with its count against the target and a Start that
 * goes primary when the list is full; a list opens to its leads in order,
 * reordered by drag on a desktop and a long press on a phone, a swipe left
 * removes one (and the card menu has Remove for the audits). Fill from
 * filters is its own page (src/pages/AdminListFill.jsx), the console's
 * chips in one column, appending matches up to the target and skipping
 * leads on any open list. The system list Callbacks due fills itself and
 * only offers Start. */

/* One list opened: its leads, in order. */
function ListDetail({ list, leads, phone, hover, onReorder, onRemove, onOpenLead, onFill, q = '' }) {
  const all = useMemo(() => { const m = new Map(leads.map(l => [String(l._id), l])); return (list.leadIds || []).map(id => m.get(String(id))).filter(Boolean); }, [list.leadIds, leads]);
  const searching = !!q.trim();
  const ordered = useMemo(() => (searching ? all.filter(l => matchesList(l, q)) : all), [all, q, searching]);
  const drag = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [dx, setDx] = useState({});
  const touch = useRef(null);
  const move = (from, to) => { if (searching || from === to || from < 0 || to < 0) return; const ids = ordered.map(l => l._id); const [x] = ids.splice(from, 1); ids.splice(to, 0, x); onReorder(ids); };
  const rowHandlers = (l, i) => phone ? {
    onTouchStart: (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, i, hold: setTimeout(() => { setDragging(i); touch.current = { ...touch.current, drag: true }; }, 450), moved: false }; },
    onTouchMove: (e) => {
      const s = touch.current; if (!s) return; const t = e.touches[0]; const ddx = t.clientX - s.x; const ddy = t.clientY - s.y;
      if (s.drag) { const el = document.elementFromPoint(t.clientX, t.clientY)?.closest('[data-ls-i]'); if (el) { const to = Number(el.getAttribute('data-ls-i')); if (to !== s.i) { move(s.i, to); s.i = to; setDragging(to); } } return; }
      if (!s.moved && Math.abs(ddy) > Math.abs(ddx)) { clearTimeout(s.hold); touch.current = null; return; }
      if (Math.abs(ddx) > 8) { s.moved = true; clearTimeout(s.hold); }
      setDx(d => ({ ...d, [l._id]: Math.min(0, Math.max(-120, ddx)) }));
    },
    onTouchEnd: () => { const s = touch.current; touch.current = null; if (!s) return; clearTimeout(s.hold); const d = dx[l._id] || 0; setDx(x => ({ ...x, [l._id]: 0 })); setDragging(null); if (!s.drag && d < -72) onRemove(l); },
    onTouchCancel: () => { const s = touch.current; if (s) clearTimeout(s.hold); touch.current = null; setDragging(null); setDx({}); },
  } : hover ? {
    draggable: true,
    onDragStart: () => { drag.current = i; setDragging(i); },
    onDragOver: (e) => e.preventDefault(),
    onDragEnd: () => { drag.current = null; setDragging(null); },
    onDrop: () => { const from = drag.current; drag.current = null; setDragging(null); if (from == null || from === i) return; move(from, i); },
  } : {};
  if (!ordered.length && searching) return <p className="ls-nomatch" role="status">Nothing on this list matches.</p>;
  if (!ordered.length) return <Card><EmptyState size="sm" icon="Rows01" title={COPY.empty['lists.empty'].title} description={COPY.empty['lists.empty'].description} action={list.system ? undefined : { label: COPY.empty['lists.empty'].action, icon: 'SearchMd', onClick: onFill }} /></Card>;
  return (
    <Stagger className="ls-stack" cap={6}>
      {ordered.map((l, i) => (
        <div key={l._id} className={`ls-item${dragging === i ? ' is-dragging' : ''}`} data-ls-i={i} style={dx[l._id] ? { transform: `translate3d(${dx[l._id]}px, 0, 0)`, transition: 'none' } : undefined} {...rowHandlers(l, i)}>
          <span className={`ls-remove${(dx[l._id] || 0) < -72 ? ' is-armed' : ''}`} aria-hidden="true"><Icon icon="XClose" size={16} /> Remove</span>
          <span className="ls-pos" aria-hidden="true">{i + 1}</span>
          <LeadCard lead={l} onOpen={() => onOpenLead(l)} actions={list.system ? undefined : { onRemoveFromList: () => onRemove(l) }} handle={phone || hover} className="ls-lead" />
        </div>
      ))}
    </Stagger>
  );
}

export default function AdminLists({ lists = [], leads = [], loading = false, error = false, onRetry, ops, onOpenLead, onStart }) {
  const shell = useShell();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [retry, retrying] = useRetry(onRetry);
  const showSkel = useDelayedLoading(loading);
  const phone = useMediaQuery('(max-width: 767px)');
  const hover = useMediaQuery('(hover: hover) and (pointer: fine)');
  /* Back (done once): the open list rides on the history entry. */
  const { selId, open: openSel, close } = useSelection('lists');
  const [modal, setModal] = useState(null); // { kind: 'new' | 'rename' | 'target' | 'caller', list }
  const [who, setWho] = useState('rob');
  const [name, setName] = useState('');
  const [target, setTarget] = useState('25');
  const [win, setWin] = useState('any');
  const [q, setQ] = useState(''); // search inside the open list
  /* Fill from filters is a page at every width (src/pages/AdminListFill.jsx). */
  const openFill = (l) => shell?.openListFill?.(l);
  /* Less Clutter: flat rows, Callbacks due first (the system list), then the rest in their own order. */
  const open = useMemo(() => { const o = openLists(lists); return [...o.filter(l => l.system), ...o.filter(l => !l.system)]; }, [lists]);
  const sel = selId ? open.find(l => String(l._id) === String(selId)) || null : null;
  useTopBar(sel ? { title: sel.name } : null);
  useScreenOrigin(() => ({ selectedId: selId, filters: { q } }));
  useRestore((o) => { if (o.filters) setQ(o.filters.q || ''); });

  const create = async () => {
    const n = name.trim(); if (!n) return;
    const item = await ops.createList({ name: n, target: Math.max(1, Math.min(500, Math.round(Number(target)) || 25)), window: win });
    if (!item) { toast.error(COPY.error.create); return; }
    setModal(null); openSel(item._id); toast.success(`${item.name} made. Add leads or fill it from the filters.`);
  };
  const rename = async () => { const n = name.trim(); if (!n || !modal?.list) return; const ok = await ops.patchList(modal.list._id, { name: n }); if (ok) { setModal(null); toast.success('Renamed.'); } else toast.error(COPY.error.save); };
  const recall = async () => { if (!modal?.list) return; const l = modal.list; const ok = await ops.patchList(l._id, { callerId: who }); if (ok) { setModal(null); toast.success(who === 'billy' ? `Billy calls ${l.name} now.` : `You call ${l.name} now.`); } else toast.error(COPY.error.save); };
  const retarget = async () => { const n = Math.max(1, Math.min(500, Math.round(Number(target)) || 0)); if (!n || !modal?.list) return; const ok = await ops.patchList(modal.list._id, { target: n }); if (ok) { setModal(null); toast.success(`Target is ${n}.`); } else toast.error(COPY.error.save); };
  const markDone = async (l) => { const yes = await confirm({ title: `Mark ${l.name} done?`, body: 'It leaves the open lists and its leads are free to join another.', confirmLabel: 'Mark done' }); if (!yes) return; const ok = await ops.finishList(l._id); if (ok) { if (String(selId) === String(l._id)) close(); toast.success(`${l.name} done.`); } else toast.error(COPY.error.save); };
  const remove = async (l) => { const yes = await confirm({ title: `Delete ${l.name}?`, body: 'The list goes; the leads stay where they are.', confirmLabel: 'Delete', danger: true }); if (!yes) return; const ok = await ops.finishList(l._id, true); if (ok) { if (String(selId) === String(l._id)) close(); toast.success(`${l.name} deleted.`); } else toast.error(COPY.error.del); };
  const menuFor = (l) => (l.system ? [{ id: 'start', label: 'Start', icon: 'Play', onSelect: () => onStart(l), disabled: !listCount(l) }] : [
    { id: 'start', label: 'Start', icon: 'Play', onSelect: () => onStart(l), disabled: !listCount(l) },
    { id: 'rename', label: 'Rename', icon: 'Edit02', onSelect: () => { setName(l.name); setModal({ kind: 'rename', list: l }); } },
    { id: 'target', label: 'Set target', icon: 'Users01', onSelect: () => { setTarget(String(l.target || 25)); setModal({ kind: 'target', list: l }); } },
    { id: 'fill', label: 'Fill from filters', icon: 'SearchMd', onSelect: () => openFill(l) },
    /* Billy's Call Room: who dials this list. Callbacks due fills itself and is never assigned, so the system list's menu has no such item. */
    { id: 'caller', label: 'Who calls it', icon: 'PhoneCall01', onSelect: () => { setWho(listCallerId(l)); setModal({ kind: 'caller', list: l }); } },
    'divider',
    { id: 'done', label: 'Mark done', icon: 'Check', onSelect: () => markDone(l) },
    { id: 'del', label: 'Delete', icon: 'Trash01', danger: true, onSelect: () => remove(l) },
  ]);
  const E = COPY.empty['lists.none'];

  const leadsById = useMemo(() => new Map(leads.map(l => [String(l._id), l])), [leads]);
  const ordered = (l) => (l.leadIds || []).map(id => leadsById.get(String(id))).filter(Boolean).filter(x => !q.trim() || matchesList(x, q));
  const body = showSkel && selId ? (
    /* A deep link into one list: the header card and the rows, not the grid. */
    <Stack gap={4} aria-busy="true" aria-hidden="true">
      <Card padding={3} style={{ minHeight: 81, boxSizing: 'border-box' }}><Row gap={3} align="center" justify="between"><Stack gap={1} style={{ flex: 1 }}><SkeletonBlock width={120} height={18} /><SkeletonBlock height={4} radius="var(--v-radius-pill)" /></Stack><Row gap={2}><SkeletonBlock width={88} height={44} radius="var(--v-radius-md)" /><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></Row></Row></Card>
      <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
      <div className="ls-stack">{[1, 2, 3].map(i => <div key={i} className="ls-item"><span className="ls-pos" aria-hidden="true">{i}</span><LeadCard.Skeleton /></div>)}</div>
    </Stack>
  ) : showSkel ? (
    <div className="ls-grid v-flat-cards" aria-busy="true">{[1, 2, 3].map(i => <Card key={i} as="div" padding={4} style={{ minHeight: (phone ? [205, 218, 204] : [205, 205, 204])[i - 1], boxSizing: 'border-box' }}><Stack gap={3}><Row gap={2} justify="between" align="center"><Stack gap={2}><SkeletonBlock width={140} height={24} />{i === 2 && <span className="ls-skel-pill"><SkeletonBlock width={69} height={22} radius="var(--v-radius-pill)" /></span>}</Stack><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></Row><Stack gap={1}><SkeletonBlock width={60} height={21} /><div style={{ padding: '12px 0' }}><SkeletonBlock height={6} radius="var(--v-radius-pill)" /></div></Stack><SkeletonBlock height={44} radius="var(--v-radius-md)" /></Stack></Card>)}</div>
  ) : error && !lists.length ? (
    <Card><ErrorState title={COPY.error.lists.title} description={COPY.error.lists.description} onRetry={retry} retrying={retrying} /></Card>
  ) : sel ? (
    <Stack gap={4}>
      <Card padding={3}>
        <Row gap={3} align="center" justify="between" wrap>
          <Stack gap={1} style={{ flex: 1, minWidth: 0 }}>
            {!sel.system && listCallerId(sel) === 'billy' && <span><Pill tone="progress" label="Billy calls it" size="sm" icon={false} variant="outline" className="ls-caller" /></span>}
            <span className="ls-count">{q.trim() ? matchLine(listCount(sel), 'on the list', ordered(sel).length) : `${sel.system ? `${listCount(sel)} due` : `${listCount(sel)} of ${sel.target}`}${sel.window && sel.window !== 'any' ? `, ${windowLabel(sel.window).toLowerCase()}` : ''}`}</span>
            <ProgressBar value={sel.system ? (listCount(sel) ? 100 : 0) : sel.target ? Math.min(100, (listCount(sel) / sel.target) * 100) : 0} tone="booked" size="sm" label={`${listCount(sel)} of ${sel.target}`} />
          </Stack>
          <Row gap={2} wrap>
            <Button variant={isFull(sel) || (sel.system && listCount(sel)) ? 'primary' : 'secondary'} icon="Play" onClick={() => onStart(sel)} disabled={!listCount(sel)}>Start</Button>
            <Menu label={`${sel.name} actions`} items={menuFor(sel)} />
          </Row>
        </Row>
      </Card>
      <ListSearch value={q} onChange={setQ} placeholder="Search this list" label="Search this list" />
      <ListDetail list={sel} leads={leads} phone={phone} hover={hover}
        onReorder={(ids) => ops.patchList(sel._id, { leadIds: ids }).then(ok => { if (!ok) toast.error(COPY.error.save); })}
        onRemove={(l) => ops.removeFromList(l._id, sel._id).then(ok => { if (ok) toast.undo(`${l.business} removed from ${sel.name}.`, () => ops.addToList([l._id], sel._id), { seconds: 6 }); else toast.error(COPY.error.save); })}
        onOpenLead={(l) => onOpenLead(l)} onFill={() => openFill(sel)} q={q} />
    </Stack>
  ) : !open.length ? (
    <Card><EmptyState icon="Rows01" title={E.title} description={E.description} action={{ label: E.action, icon: 'Plus', onClick: () => { setName(''); setTarget('25'); setWin('any'); setModal({ kind: 'new' }); } }} /></Card>
  ) : (
    <Stagger className="ls-grid v-flat-cards" cap={6}>
      {open.map(l => <ListCard key={l._id} list={l} onOpen={() => openSel(l._id)} onStart={onStart} onMenu={menuFor} />)}
    </Stagger>
  );

  return (
    <PageShell className="aa-main aa-main--wide ls-shell">
      <ScrollArea wide>
        {!sel && !(showSkel && selId) && <Section loading={showSkel} description={showSkel ? undefined : `${open.filter(l => !l.system).length} open, ${open.filter(isFull).length} ready to start`}
          action={<Button icon="Plus" onClick={() => { setName(''); setTarget('25'); setWin('any'); setModal({ kind: 'new' }); }}>New list</Button>} />}
        {body}
      </ScrollArea>
      {modal && (
        <Modal open onClose={() => setModal(null)} title={modal.kind === 'new' ? 'New list' : modal.kind === 'rename' ? `Rename ${modal.list.name}` : modal.kind === 'caller' ? `Who calls ${modal.list.name}` : `Target for ${modal.list.name}`}
          footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button onClick={modal.kind === 'new' ? create : modal.kind === 'rename' ? rename : modal.kind === 'caller' ? recall : retarget} disabled={modal.kind === 'caller' ? who === listCallerId(modal.list) : modal.kind === 'target' ? !Number(target) : !name.trim()}>{modal.kind === 'new' ? 'Create' : 'Save'}</Button></>}>
          <Stack gap={3}>
            {modal.kind === 'caller' && <><SegmentedControl full label="Who calls it" options={LIST_CALLERS} value={who} onChange={setWho} className="ls-who" /><p className="ls-who-hint">{who === 'billy' ? 'It shows in Billy\'s Call Room as his to dial. You can still open it here.' : 'It stays yours. Billy sees it marked as yours and asks before he moves a lead off it.'}</p></>}
            {modal.kind !== 'target' && modal.kind !== 'caller' && <Input label="Name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="Tuesday morning" data-autofocus onKeyDown={(e) => { if (e.key === 'Enter') (modal.kind === 'new' ? create : rename)(); }} />}
            {modal.kind !== 'rename' && modal.kind !== 'caller' && <Input label="Target" type="number" inputMode="numeric" min={1} max={500} value={target} onChange={(e) => setTarget(e.target.value)} hint="How many leads make it a full session." />}
            {modal.kind === 'new' && <Select label="Window" value={win} onChange={(e) => setWin(e.target.value)} options={WINDOWS.map(w => ({ id: w.id, label: w.label }))} hint="When these leads pick up." />}
          </Stack>
        </Modal>
      )}
      {confirmDialog}
      <style>{listCardStyles + lsStyles}</style>
    </PageShell>
  );
}

const lsStyles = `
  .ls-who-hint { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .ls-stack { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .ls-nomatch { margin: 0; font-size: var(--v-text-sm); color: var(--v-text-2); }
  .ls-skel-pill { display: none; }
  @media (max-width: 767px) { .ls-skel-pill { display: block; } }
  .ls-item { position: relative; display: flex; align-items: stretch; gap: var(--v-space-2); transition: transform var(--v-dur-base) var(--v-ease-out), opacity var(--v-dur-fast) var(--v-ease-out); touch-action: pan-y; }
  .ls-item.is-dragging { opacity: 0.6; }
  .ls-item > .lc { flex: 1; min-width: 0; }
  .ls-pos { flex: 0 0 24px; display: flex; align-items: center; justify-content: center; font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); color: var(--v-text-3); font-variant-numeric: tabular-nums; }
  .ls-remove { position: absolute; top: 0; bottom: 0; right: 0; left: 40%; display: flex; align-items: center; justify-content: flex-end; gap: var(--v-space-1); padding: 0 var(--v-space-4); border-radius: var(--v-radius-lg); background: var(--v-status-danger-soft); color: var(--v-status-danger-text); font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); opacity: 0; z-index: -1; }
  .ls-item[style*="translate3d"] .ls-remove { opacity: 0.6; z-index: 0; }
  .ls-remove.is-armed { opacity: 1; }
`;
