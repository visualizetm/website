import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell, ScrollArea, Card, Pill, Button, Toggle, Checkbox, Menu, HoldMenu, SwipeRow, Sheet, SegmentedControl, Input, Select, ListBar, FilterSheet, filterCount,
  EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, Icon, useDelayedLoading, useToast, useMediaQuery } from '../ui';
import ListSearch from '../components/ListSearch';
import { useTopBar } from '../shell/ShellContext';
import { usePushRel, useScreenOrigin, useRestore } from '../shell/nav-history';
import { COPY } from '../shared/copy';
import { previewPath } from '../lib/adminPaths';
import { dueAtFor, taskDueLabel, isOverdue } from '../lib/taskWrite';
import { PT_VIEWS, PT_VIEW_IDS, PORTAL_TASK_MAX, portalTasksModel, viewOf, passesFilters, ptViews, ptRows, ptGroups, ptFilterGroups, seesCount, whoPatch, canTick, tickPatch, newPortalTaskPatch, previewTasks } from '../lib/portalTasks';
import { PortalCtx } from '../clientapp/portal/parts';
import { TasksBlock } from '../clientapp/portal/blocks';
import { portalStyles } from '../clientapp/portal/portal.styles';
import { formStyles } from '../clientapp/forms/forms.styles';

/* Portal tasks (inline forms job, spec section 4; docs/INLINE-FORMS-DECISIONS.md), /clients/:id/portal-tasks, backs to the
 * record. One page where Rob decides which of his tasks show on the client's portal and whose they are: "what does Sharon see as
 * her to-do list, and what does she see me doing?" Mostly on his phone between calls.
 *
 * Less Clutter: the meta line ("Sharon sees 5: 3 theirs, 2 yours"), the search (across every view), ListBar (On their portal,
 * Not shown, From them, with their counts, and one Filter: Business when there are two or more, Whose, Show done), then flat rows
 * grouped by checklist. A row's one real control is its switch, Show on their portal, with the whole row as its label. Turning it
 * on asks who does it (a bottom sheet, a 520px dialog on a computer); turning it off acts first, with Undo in the toast. A long press
 * (HoldMenu) holds Make it theirs or mine, Open in Tasks and Hide from portal, and the row's own menu is its visible twin.
 * The + is the composer: a new task on a business's Portal checklist (stable id portal), theirs or mine.
 *
 * Nothing here is a second task system: every write is the record's whole checklists through its own patch helper (the lead's or
 * the project's, as the Tasks page writes), built by src/lib/portalTasks.js on src/lib/taskWrite.js, so the next action and Next
 * up recompute. Only client, share and new tasks change; dates, pins and text stay on the Tasks page. On a computer (1024 and up)
 * the right column is her Tasks block itself (TasksBlock from the client app, read only and inert) on the same data, so it moves
 * as a switch does. */
const C = COPY.portalTasks;
const ROW_H = 68; // a flat row with one line of text and its pill line, the skeleton's height (the hairline is the 1px gap)
const MINI_KEY = 'ptk-mini';

/** The client app's styles for the mini preview, nested under its wrapper so no rule of hers reaches the CRM around it. */
const miniStyles = `.ptk-mini-app { ${portalStyles} ${formStyles} }`;

function MiniPreview({ tasks, first, bizName, toast }) {
  const ref = useRef(null);
  /* Read only and out of the tab order: a picture of her block, never a second set of controls. */
  useEffect(() => { ref.current?.setAttribute('inert', ''); }, []);
  const ctx = useMemo(() => ({
    readOnly: true, data: { tasks }, toast, openSheet: () => {}, inert: () => {}, post: async () => ({ ok: false, preview: true, status: 0 }),
  }), [tasks, toast]);
  return (
    <Card padding={4} className="ptk-mini" data-portal-tasks="preview" aria-labelledby="ptk-mini-h">
      <div className="ptk-mini-head">
        <h2 className="ptk-mini-h" id="ptk-mini-h">{C.preview(first)}</h2>
        <p className="ptk-mini-line">{[bizName, C.previewLine].filter(Boolean).join(', ')}</p>
      </div>
      <div ref={ref} className="lay-root ptk-mini-app" data-v-type="crm" data-preview="true">
        <PortalCtx.Provider value={ctx}><TasksBlock b={{ id: MINI_KEY, title: '' }} /></PortalCtx.Provider>
      </div>
    </Card>
  );
}

function WhoSheet({ row, first, onPick, onClose }) {
  return (
    <Sheet open={!!row} onClose={onClose} title={C.who.title} description={row?.text || ''} className="ptk-sheet ptk-who">
      <div className="ptk-choices">
        <Button variant="secondary" size="lg" full icon="User01" onClick={() => onPick('theirs')} className="ptk-choice" data-who="theirs">{C.who.them(first)}</Button>
        <p className="ptk-choice-line">{C.who.themLine}</p>
        <Button variant="secondary" size="lg" full icon="Briefcase01" onClick={() => onPick('mine')} className="ptk-choice" data-who="mine">{C.who.me}</Button>
        <p className="ptk-choice-line">{C.who.meLine}</p>
      </div>
    </Sheet>
  );
}

function Composer({ open, model, first, defaultBiz, onAdd, onClose }) {
  const K = C.composer;
  const [text, setText] = useState('');
  const [who, setWho] = useState('theirs');
  const [biz, setBiz] = useState(defaultBiz);
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setText(''); setWho('theirs'); setBiz(defaultBiz); setDue(''); setErr(''); setBusy(false); } }, [open, defaultBiz]);
  const send = async () => {
    if (!text.trim()) { setErr(K.needText); return; }
    setBusy(true);
    const msg = await onAdd({ text, who, biz, due });
    setBusy(false);
    if (msg) setErr(msg);
  };
  return (
    <Sheet open={open} onClose={onClose} title={K.title} className="ptk-sheet ptk-composer"
      footer={<Button full icon="Plus" onClick={send} loading={busy} disabled={!text.trim()} data-action="add-portal-task">{K.add}</Button>}>
      <div className="ptk-form">
        <Input label={K.what} value={text} maxLength={PORTAL_TASK_MAX} placeholder={K.whatPlaceholder} onChange={(e) => { setText(e.target.value); setErr(''); }}
          hint={`${text.length} of ${PORTAL_TASK_MAX}`} error={err || undefined} data-field="what" />
        <div className="ptk-field">
          <span className="v-field-label" aria-hidden="true">{K.who}</span>
          <SegmentedControl full label={K.who} value={who} onChange={setWho} options={[{ id: 'theirs', label: C.who.them(first) }, { id: 'mine', label: 'Me' }]} className="ptk-who-seg" />
        </div>
        {model?.hasMany && <Select label={K.biz} value={biz} onChange={(e) => setBiz(e.target.value)} options={model.businesses.map(b => ({ id: b.id, label: b.name }))} data-field="biz" />}
        <Input type="date" label={K.due} value={due} onChange={(e) => setDue(e.target.value)} data-field="due" />
      </div>
    </Sheet>
  );
}

function TaskLine({ row, first, now }) {
  const due = taskDueLabel(row, now);
  const pill = row.fromClient ? { tone: 'new', label: C.from(first) } : row.who === 'theirs' ? { tone: 'callback', label: C.pillTheirs(first) } : row.who === 'mine' ? { tone: 'progress', label: C.pillMine } : null;
  if (!pill && !due && !(row.fromClient && row.client)) return null;
  return (
    <span className="ptk-line">
      {pill && <Pill tone={pill.tone} label={pill.label} size="sm" icon={false} className="ptk-pill" data-pill={row.fromClient ? 'from' : row.who} />}
      {due && <span className={`ptk-due${isOverdue(row, now) ? ' is-late' : ''}`}>{due}</span>}
      {row.fromClient && row.client && <span className="ptk-ro">{C.theirsToTick}</span>}
    </span>
  );
}

export default function AdminPortalTasks({ leadId = '', leads = [], projects = [], sets = [], loading = false, error = false, onRetry, onPatchLead, onPatchProject, onBack, initialBiz = '' }) {
  const toast = useToast();
  const pushRel = usePushRel();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const now = Date.now();
  const ctx = useMemo(() => ({ projects, sets }), [projects, sets]);
  const model = useMemo(() => portalTasksModel(leads, projects, leadId), [leads, projects, leadId]);
  const modelRef = useRef(model); modelRef.current = model;
  const first = model?.first || '';

  const [picked, setPicked] = useState('on');
  const view = PT_VIEW_IDS.includes(picked) ? picked : 'on';
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState(() => ({ biz: initialBiz ? [initialBiz] : [], whose: [], done: [] }));
  const [filterOpen, setFilterOpen] = useState(false);
  /* Rows a write moved out of the view stay where they are until the view changes; a done task stays until reload. */
  const [stay, setStay] = useState({ view: 'on', keys: [] });
  const [doneStay, setDoneStay] = useState([]);
  const [fresh, setFresh] = useState([]);
  const [whoFor, setWhoFor] = useState(null);
  const [composer, setComposer] = useState(false);
  const [held, setHeld] = useState(null);
  const [previewBiz, setPreviewBiz] = useState('');

  useScreenOrigin(() => ({ filters: { q, filters }, view: picked }));
  useRestore((o) => { if (o.filters) { setQ(o.filters.q || ''); if (o.filters.filters) setFilters(o.filters.filters); } if (o.view) setPicked(o.view); });

  const pickView = (v) => { setPicked(v); setStay({ view: v, keys: [] }); };
  const keep = (key) => setStay(s => ({ view: s.view === view ? s.view : view, keys: s.view === view ? [...new Set([...s.keys, key])] : [key] }));

  const rows = useMemo(() => model?.rows || [], [model]);
  /* The short first view name wherever the list column is narrow: a phone, and a computer from 1024 to 1279 where the preview takes a column. */
  const narrowCol = useMediaQuery('(min-width: 1024px) and (max-width: 1279px)');
  const views = useMemo(() => ptViews(rows, filters).map(v => ((phone || narrowCol) && v.short ? { ...v, label: v.short } : v)), [rows, filters, phone, narrowCol]);
  /* A task ticked done stays in its own view, under the filters other than Show done; it does not follow Rob into the other views. */
  const stayKeys = useMemo(() => [...(stay.view === view ? stay.keys : []), ...doneStay.filter(k => { const r = rows.find(x => x.key === k); return !!r && viewOf(r) === view && passesFilters(r, { ...filters, done: ['show'] }); })], [stay, view, doneStay, rows, filters]);
  const shown = useMemo(() => ptRows(rows, { view, q, filters, stay: stayKeys, fresh }), [rows, view, q, filters, stayKeys, fresh]);
  const groups = useMemo(() => ptGroups(shown), [shown]);
  const fGroups = useMemo(() => ptFilterGroups(model, rows), [model, rows]);
  const sees = seesCount(model);
  const homeId = model ? String(model.home._id) : '';
  const scopeBiz = filters.biz.length === 1 ? filters.biz[0] : '';
  const miniBiz = scopeBiz || previewBiz || homeId;
  const miniTasks = useMemo(() => previewTasks(model, miniBiz), [model, miniBiz]);
  const hiddenHere = !!model && model.businesses.some(b => b.hideRob && (!scopeBiz || b.id === scopeBiz));

  /* See what they see: the preview on her Tasks screen, the business in scope on a Main account. */
  const openPreview = useCallback(() => {
    if (!model) return;
    const biz = model.hasMany ? (scopeBiz || previewBiz || homeId) : '';
    const url = `${previewPath('portal', homeId)}?${biz ? `biz=${encodeURIComponent(biz)}&` : ''}tab=${encodeURIComponent('/tasks')}`;
    try { window.open(url, '_blank', 'noopener'); } catch { /* the preview opens from the record's Portal card too */ }
  }, [model, scopeBiz, previewBiz, homeId]);
  useTopBar({
    title: C.title, back: onBack,
    actions: model ? [
      { id: 'see', label: C.seeTheirs, icon: 'Eye', onClick: openPreview },
      { id: 'add', label: C.add, icon: 'Plus', onClick: () => setComposer(true) },
    ] : [],
  });

  /* ---- The writes: the record's whole checklists through its own patch helper ---- */
  const ownerNow = (key) => modelRef.current?.owners.find(o => o.key === key) || null;
  const send = useCallback(async (owner, set) => {
    if (!owner || !set) return false;
    const ok = owner.kind === 'project' ? await onPatchProject?.(owner.id, set) : await onPatchLead?.(owner.id, set);
    if (!ok) toast.error(C.toast.failed);
    return !!ok;
  }, [onPatchLead, onPatchProject, toast]);
  const setWho = async (row, who) => {
    const o = ownerNow(row.ownerKey);
    const set = o ? whoPatch(o.record, row.id, who, ctx) : null;
    if (!set) { toast.error(C.toast.failed); return false; }
    keep(row.key);
    setPreviewBiz(row.bizId);
    return send(o, set);
  };
  const turnOn = async (row, who) => {
    setWhoFor(null);
    if (await setWho(row, who)) toast.success(who === 'theirs' ? C.toast.theirs(first) : C.toast.mine);
  };
  /* The Undo of the last Off, so turning the same task back on (the Who sheet) clears it rather than leaving it over the sheet. */
  const offToast = useRef(null);
  const turnOff = async (row) => {
    const was = row.who;
    if (await setWho(row, 'off')) offToast.current = { key: row.key, id: toast.undo(C.toast.off, () => { setWho(row, was); }, { seconds: 6 }) };
  };
  const onSwitch = (row, on) => {
    if (!on) { turnOff(row); return; }
    if (offToast.current?.key === row.key) { toast.dismiss(offToast.current.id); offToast.current = null; }
    setWhoFor(row);
  };
  const tick = async (row, done) => {
    if (!canTick(row)) return;
    const o = ownerNow(row.ownerKey);
    const set = o ? tickPatch(o.record, row.id, done, ctx) : null;
    if (!set) { toast.error(C.toast.failed); return; }
    setDoneStay(s => [...new Set([...s, row.key])]);
    if (await send(o, set) && done) toast.undo(C.toast.done, () => { const o2 = ownerNow(row.ownerKey); const back = o2 ? tickPatch(o2.record, row.id, false, ctx) : null; if (back) send(o2, back); }, { seconds: 6 });
  };
  const openInTasks = (row) => {
    const o = ownerNow(row.ownerKey);
    const leadOf = o?.kind === 'project' ? row.bizId : o?.id || row.bizId;
    pushRel(`/clients/${encodeURIComponent(leadOf)}/tasks${o?.kind === 'project' ? `?project=${encodeURIComponent(o.id)}` : ''}`);
  };
  const itemsFor = (row) => {
    if (row.fromClient) return [{ id: 'open', label: C.menu.open, icon: 'CheckDone01', onSelect: () => openInTasks(row) }];
    return [
      ...(row.who !== 'theirs' ? [{ id: 'theirs', label: C.menu.theirs, icon: 'User01', onSelect: async () => { if (await setWho(row, 'theirs')) toast.success(C.toast.theirs(first)); } }] : []),
      ...(row.who !== 'mine' ? [{ id: 'mine', label: C.menu.mine, icon: 'Briefcase01', onSelect: async () => { if (await setWho(row, 'mine')) toast.success(C.toast.mine); } }] : []),
      { id: 'open', label: C.menu.open, icon: 'CheckDone01', onSelect: () => openInTasks(row) },
      ...(row.who ? [{ id: 'hide', label: C.menu.hide, icon: 'EyeOff', onSelect: () => turnOff(row) }] : []),
    ];
  };
  const addTask = async ({ text, who, biz, due }) => {
    const bizId = biz || homeId;
    const o = ownerNow(`l:${bizId}`);
    if (!o) return C.toast.failed;
    const r = newPortalTaskPatch(o.record, { text, who, due: due ? dueAtFor(due) : '' }, ctx);
    if (r.error) return r.error === 'text' ? C.composer.needText : r.error === 'lists' ? C.composer.lists : r.error === 'full' ? C.composer.full : C.toast.failed;
    if (!(await send(o, r.set))) return C.toast.failed;
    const key = `l:${bizId}:${r.taskId}`;
    setFresh(f => [key, ...f]);
    setPreviewBiz(bizId);
    setQ('');
    pickView('on');
    setComposer(false);
    toast.success(C.composer.added);
    return '';
  };

  const onFilter = (gid, v) => setFilters(f => ({ ...f, [gid]: v }));
  const clearFilters = () => setFilters({ biz: [], whose: [], done: [] });
  const filterNames = () => fGroups.flatMap(g => g.options.filter(o => (filters[g.id] || []).includes(o.id)).map(o => o.label));

  /* ---- The states ---- */
  const waiting = loading && !model;
  const showSkel = useDelayedLoading(waiting);
  let body;
  if (error && !loading && !model) {
    body = <ErrorState title={C.error.title} description={C.error.description} onRetry={onRetry} />;
  } else if (waiting) {
    const rowsSkel = (n) => <div className="ptk-rows ptk-rows--skel">{Array.from({ length: n }, (_, i) => <SkeletonBlock key={i} height={ROW_H} radius="var(--v-radius-md)" />)}</div>;
    const list = (
      <div className="ptk-list">
        <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
        <ListBar.Skeleton filter width={desktop ? 385 : 360} />
        <section className="ptk-group"><p className="ptk-group-h"><SkeletonBlock width={120} height={18} /></p>{rowsSkel(2)}</section>
        <section className="ptk-group"><p className="ptk-group-h"><SkeletonBlock width={120} height={18} /></p>{rowsSkel(2)}</section>
      </div>
    );
    body = showSkel ? (
      <div className="ptk-skel" aria-busy="true" aria-hidden="true">
        {desktop ? <div className="ptk-split">{list}<SkeletonBlock height={260} radius="var(--v-radius-lg)" /></div> : list}
      </div>
    ) : <div className="ptk-skel" aria-busy="true" />;
  } else if (!model) {
    body = <EmptyState icon="CheckDone01" title={C.notFound.title} description={C.notFound.description} action={onBack ? { label: C.notFound.action, onClick: onBack } : undefined} />;
  } else {
    const searching = !!q.trim();
    const firstTime = !searching && !filterCount(fGroups, filters) && !shown.length;
    let list;
    if (firstTime && view === 'on') {
      list = <Card><EmptyState icon="CheckDone01" title={C.empty.on.title(first)} description={C.empty.on.description} action={views.find(v => v.id === 'off')?.count ? { label: C.empty.on.action, onClick: () => pickView('off') } : { label: C.empty.on.actionNew, onClick: () => setComposer(true) }} /></Card>;
    } else if (firstTime && view === 'off') {
      list = <Card><EmptyState size="sm" icon="CheckDone01" title={C.empty.off.title} description={C.empty.off.description || undefined} /></Card>;
    } else if (firstTime && view === 'from') {
      list = <Card><EmptyState size="sm" icon="Users01" title={C.empty.from.title(first)} description={C.empty.from.description} /></Card>;
    } else if (!shown.length) {
      list = <NoResults noun="tasks" query={q} filters={[searching ? '' : PT_VIEWS.find(v => v.id === view)?.label, ...filterNames()].filter(Boolean)} onClear={() => { setQ(''); clearFilters(); }} />;
    } else {
      list = (
        <Stagger className="ptk-groups" cap={4} key={`${view}:${searching ? 'q' : ''}`}>
          {groups.map(g => (
            <section key={g.key} className="ptk-group" aria-label={g.name}>
              <h2 className="ptk-group-h">{g.name}</h2>
              <div className="ptk-rows v-flat-cards">
                {g.rows.map(row => (
                  <SwipeRow key={row.key} enabled={phone} onHold={(el) => setHeld({ el, row })}>
                    <Card padding={3} className={`ptk-row${row.done ? ' is-done' : ''}${fresh.includes(row.key) ? ' is-fresh' : ''}`} data-task-row="" data-key={row.key} data-view={viewOf(row)} data-who={row.who || 'off'}>
                      <div className="ptk-row-main">
                        {row.fromClient ? (
                          canTick(row)
                            ? <Checkbox checked={row.done} onChange={(v) => tick(row, v)} className="ptk-tick" aria-label={C.tickLabel(row.text, row.done)}
                                label={<span className="ptk-text-wrap"><span className="ptk-text">{row.text}</span><TaskLine row={row} first={first} now={now} /></span>} />
                            : <span className="ptk-text-wrap ptk-text-wrap--ro"><span className="ptk-text">{row.text}</span><TaskLine row={row} first={first} now={now} /></span>
                        ) : (
                          <Toggle checked={!!row.who} onChange={(on) => onSwitch(row, on)} className="ptk-switch" aria-label={C.switchLabel(row.text)}
                            label={<span className="ptk-text">{row.text}</span>} description={<TaskLine row={row} first={first} now={now} />} />
                        )}
                      </div>
                      <Menu label={C.menuLabel(row.text)} items={itemsFor(row)} className="ptk-menu" />
                    </Card>
                  </SwipeRow>
                ))}
              </div>
            </section>
          ))}
        </Stagger>
      );
    }
    /* An empty or no results state enters like the rows it stands in for, each time the view changes. */
    if (!shown.length) list = <Stagger className="ptk-groups" key={`e:${view}:${searching ? 'q' : ''}`}>{list}</Stagger>;
    const listCol = (
      <div className="ptk-list">
        <ListSearch value={q} onChange={setQ} placeholder={C.searchPlaceholder} label={C.searchLabel} className="ptk-search" />
        <ListBar segments={views} value={view} onChange={pickView} filter={{ count: filterCount(fGroups, filters), onOpen: () => setFilterOpen(true) }} className="ptk-bar" />
        {hiddenHere && <p className="ptk-notice" role="note"><Icon icon="InfoCircle" size={16} aria-hidden="true" />{C.hideRob}</p>}
        {list}
      </div>
    );
    body = (
      <>
        {desktop ? (
          <div className="ptk-split">
            {listCol}
            <div className="ptk-side"><MiniPreview tasks={miniTasks} first={first} bizName={model.hasMany ? model.businesses.find(b => b.id === miniBiz)?.name || '' : ''} toast={toast} /></div>
          </div>
        ) : listCol}
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="tasks" resultCount={shown.length} groups={fGroups} value={filters} onChange={onFilter} onClear={clearFilters} />
      </>
    );
  }

  return (
    <PageShell className="aa-main aa-main--wide ptk-page">
      <ScrollArea wide className="ptk-scroll">
        <div className="ptk-body" data-portal-tasks="page">
          {(model || (waiting && showSkel)) && <p className="ptk-meta" data-portal-tasks="meta">{model ? C.meta(first, sees.total, sees.theirs, sees.yours) : '\u00a0'}</p>}
          {body}
        </div>
      </ScrollArea>
      <WhoSheet row={whoFor} first={first} onPick={(who) => whoFor && turnOn(whoFor, who)} onClose={() => setWhoFor(null)} />
      <Composer open={composer} model={model} first={first} defaultBiz={scopeBiz || homeId} onAdd={addTask} onClose={() => setComposer(false)} />
      <HoldMenu target={held?.el || null} label={held ? C.menuLabel(held.row.text) : ''} items={held ? itemsFor(held.row) : []} onClose={() => setHeld(null)} />
      <style>{ptkStyles + (desktop && model ? miniStyles : '')}</style>
    </PageShell>
  );
}

const ptkStyles = `
  .ptk-body { display: flex; flex-direction: column; gap: var(--v-space-3); padding-top: var(--v-space-3); padding-bottom: var(--v-space-6); min-width: 0; animation: ptk-in var(--v-dur-enter) var(--v-ease-out) both; }
  @keyframes ptk-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .ptk-body { animation: none; } }
  [data-v-motion='reduce'] .ptk-body { animation: none; }
  .ptk-meta { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); min-width: 0; }
  .ptk-skel, .ptk-list { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .ptk-skel { min-height: 200px; }
  .ptk-split { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--v-space-4); align-items: start; min-width: 0; }
  .ptk-side { position: sticky; top: var(--v-space-3); min-width: 0; }
  .ptk-notice { display: flex; align-items: center; gap: var(--v-space-2); margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .ptk-notice svg { flex: 0 0 auto; }
  .ptk-groups { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  .ptk-group { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .ptk-group-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-medium); color: var(--v-text-2); overflow-wrap: anywhere; }
  .ptk-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .ptk-rows--skel { gap: 1px; }
  .ptk-group-h .v-skel { display: block; }
  .ptk-rows .v-card.ptk-row { display: flex; flex-direction: row; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); text-align: start; }
  .ptk-row.is-fresh { border-color: var(--v-border-strong); }
  .ptk-row-main { flex: 1 1 auto; min-width: 0; }
  .ptk-menu { flex: 0 0 auto; }
  .ptk-switch { width: 100%; }
  .ptk-switch .v-toggle-text { flex: 1 1 auto; }
  .ptk-text { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-medium); color: var(--v-text); }
  .ptk-row.is-done .ptk-text { color: var(--v-text-2); text-decoration: line-through; }
  .ptk-text-wrap { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .ptk-text-wrap--ro { min-height: var(--v-tap); justify-content: center; }
  .ptk-tick { width: 100%; min-height: var(--v-tap); }
  .ptk-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-1) var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); font-weight: var(--v-weight-regular); }
  .ptk-due.is-late { color: var(--v-status-danger-text); }
  .ptk-ro { color: var(--v-text-3); }
  .ptk-mini { gap: var(--v-space-3); }
  .ptk-mini-head { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .ptk-mini-h { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .ptk-mini-line { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .ptk-mini-app { min-width: 0; }
  .ptk-form, .ptk-choices { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .ptk-choices { gap: var(--v-space-2); }
  .ptk-choice { min-height: calc(var(--v-tap) + var(--v-space-4)); justify-content: flex-start; }
  .ptk-choice-line { margin: 0 0 var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .ptk-field { display: flex; flex-direction: column; gap: var(--v-space-2); }
  /* Under 360 the three views with their counts do not fit one line each: a view's count drops under its name, the option keeps 44px. */
  @media (max-width: 359px) {
    .ptk-bar .v-seg-opt { flex: 1 1 0; min-width: 0; flex-wrap: wrap; align-content: center; column-gap: var(--v-space-1); row-gap: 0; padding: 0 var(--v-space-1); white-space: normal; text-align: center; line-height: var(--v-lh-xs); }
    .ptk-bar .v-seg-n { margin-left: 0; }
  }
  @media (min-width: 1024px) {
    .v-sheet.ptk-sheet.v-sheet--side { top: 50%; left: 50%; right: auto; bottom: auto; height: auto; max-height: min(88vh, 760px); width: 520px !important; transform: translate(-50%, -50%); border-radius: var(--v-radius-xl); animation: ptk-dialog var(--v-dur-base) var(--v-ease-out) both; }
    .v-sheet.ptk-sheet.v-sheet--side.is-closing { animation: ptk-dialog var(--v-dur-fast) var(--v-ease-out) reverse both; }
    .v-sheet.ptk-sheet.v-sheet--side .v-sheet-body { overflow-y: auto; }
    @keyframes ptk-dialog { from { opacity: 0; transform: translate(-50%, -48%); } to { opacity: 1; transform: translate(-50%, -50%); } }
  }
  @media (min-width: 1024px) and (prefers-reduced-motion: reduce) { .v-sheet.ptk-sheet.v-sheet--side { animation: none; } }
  [data-v-motion='reduce'] .v-sheet.ptk-sheet.v-sheet--side { animation: none; }
`;
