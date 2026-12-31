import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import SearchMd from '@untitled-ui/icons-react/build/esm/SearchMd';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';
import UserPlus01 from '@untitled-ui/icons-react/build/esm/UserPlus01';
import { Input, Popover, Sheet, Pill, Icon, ListRow, useDelayedLoading, useMediaQuery, DESKTOP_QUERY } from '../ui';
import { formatPhone, digitsOf } from '../shared/phone';
import { CALL_STATUSES } from '../shared/semantics';
import { serviceLabel } from '../lib/booked';
import { searchAll } from './search';
import { navById } from './nav';
import { KEYS, readJSON, writeJSON } from './storage';
import TestTag from '../components/TestTag';
import { isTest } from '../lib/testClient';

/**
 * Search (Less Clutter). One panel, two frames. A computer: the top bar's field (Ctrl K or /) with a popover of results.
 * A phone: a full height sheet, the field and Cancel at the top, opened by Home's search field or a swipe up on the tab pill.
 * Groups, in this order: Clients, Leads, Docs, Tasks, then Jump to. The letters that matched are red. Digit queries behave
 * like the old reverse phone lookup. Recent (last 8) shows when the query is empty.
 */
const MAX_RECENT = 8;

/* The letters that matched, in red: the first run of the query inside the text, any case. */
export function Hit({ text, q }) {
  const s = String(text ?? ''); const n = String(q || '').trim().toLowerCase();
  const i = n ? s.toLowerCase().indexOf(n) : -1;
  if (i < 0) return s;
  return <>{s.slice(0, i)}<mark className="sh-cmd-hit">{s.slice(i, i + n.length)}</mark>{s.slice(i + n.length)}</>;
}
const dueWord = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? `due ${new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : 'no date'; };

function ResultRow({ item, active, onPick, onHover, q = '' }) {
  const l = item.lead;
  const common = { onClick: () => onPick(item), onMouseEnter: onHover, className: `sh-cmd-row${active ? ' is-active' : ''}`, chevron: false, role: 'option', 'aria-selected': active };
  if (item.type === 'lead') {
    // UI simplification, part B: two lines and one pill, like every row. The industry, the area and the phone are the context line.
    return <ListRow {...common} title={<Hit text={l.business} q={q} />}
      subtitle={<span className="sh-cmd-sub">{[l.industry, l.area, formatPhone(l.phone) || 'No phone'].filter(Boolean).join(' · ')}</span>}
      trailing={<span className="sh-cmd-trail"><Pill id={l.callStatus} list={CALL_STATUSES} size="sm" /></span>} />;
  }
  if (item.type === 'client') {
    const pkg = l.servicesPlanned?.length ? l.servicesPlanned.slice(0, 2).map(serviceLabel).join(', ') + (l.servicesPlanned.length > 2 ? ` +${l.servicesPlanned.length - 2}` : '') : 'No package yet';
    return <ListRow {...common} title={<Hit text={l.business} q={q} />} subtitle={pkg} trailing={isTest(l) ? <TestTag row={l} full /> : <Pill id="client" size="sm" />} />;
  }
  if (item.type === 'doc') {
    return <ListRow {...common} leading={<span className="sh-cmd-jumpicon"><Icon icon="File02" size="var(--v-icon-md)" /></span>} title={<Hit text={item.doc.title || 'Untitled'} q={q} />} subtitle={<span className="sh-cmd-sub">{[item.lead?.business || 'Client', item.snippet || item.label].join(' · ')}</span>} trailing={<span className="sh-cmd-trail"><TestTag row={l || item.doc} /><Pill tone="neutral" label={item.label} size="sm" icon={false} variant="soft" /></span>} />;
  }
  if (item.type === 'task') {
    return <ListRow {...common} leading={<span className="sh-cmd-jumpicon"><Icon icon="CheckCircle" size="var(--v-icon-md)" /></span>} title={<Hit text={item.task.text} q={q} />} subtitle={<span className="sh-cmd-sub">{[l?.business, dueWord(item.task.due)].filter(Boolean).join(' · ')}</span>} trailing={<TestTag row={l} />} />;
  }
  if (item.type === 'showcase') {
    return <ListRow {...common} leading={<span className="sh-cmd-jumpicon"><Icon icon="Image01" size="var(--v-icon-md)" /></span>} title={`Showcase: ${l.business}`} subtitle="Edit the public page" trailing={<TestTag row={l} />} />;
  }
  if (item.type === 'planner') {
    return <ListRow {...common} leading={<span className="sh-cmd-jumpicon"><Icon icon="Calendar" size="var(--v-icon-md)" /></span>} title={`Planner: ${l.business}`} subtitle="Their scheduled posts" trailing={<TestTag row={l} />} />;
  }
  if (item.type === 'jump') {
    return <ListRow {...common} leading={<span className="sh-cmd-jumpicon"><Icon icon={item.nav.icon} size="var(--v-icon-md)" /></span>} title={item.nav.label} subtitle="Jump to" />;
  }
  return <ListRow {...common} leading={<span className="sh-cmd-jumpicon sh-cmd-jumpicon--add"><UserPlus01 width={18} height={18} /></span>} title="Add as new lead" subtitle={`Start a lead with ${item.pretty}`} />;
}

export default function CommandBar({ open, onOpenChange, leads, leadsLoading, onRefetch, onOpenLead, onOpenShowcase, onOpenPlanner, onJump, onNewLead, docs = [], onOpenDoc, projects = [], onOpenTasks }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('text');
  const [idx, setIdx] = useState(0);
  const [fetching, setFetching] = useState(false);
  const [recent, setRecent] = useState(() => readJSON(KEYS.recent, []));
  const inputRef = useRef(null);
  const anchorRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId(); // the combobox names the list it controls (aria-controls is required on a combobox)
  const showSkel = useDelayedLoading(leadsLoading || fetching);

  const res = useMemo(() => searchAll(q, leads, { docs, projects }), [q, leads, docs, projects]);
  const flat = useMemo(() => {
    if (!q.trim()) {
      return recent.map(r => {
        if (r.type === 'jump') { const nav = navById(r.id); return nav ? { type: 'jump', nav, key: `j:${nav.id}` } : null; }
        const lead = leads.find(l => l._id === r.id);
        return lead ? { type: r.type, lead, key: `${r.type}:${lead._id}` } : null;
      }).filter(Boolean);
    }
    const out = [
      ...res.clients.map(x => ({ type: 'client', lead: x.lead, key: `c:${x.lead._id}` })),
      ...res.leads.map(x => ({ type: 'lead', lead: x.lead, key: `l:${x.lead._id}` })),
      ...(onOpenDoc ? res.docs.map(x => ({ type: 'doc', doc: x.doc, lead: x.lead, snippet: x.snippet, label: x.type, key: `d:${x.doc._id}` })) : []),
      ...(onOpenTasks ? res.tasks.map(x => ({ type: 'task', task: x.task, lead: x.lead, project: x.project, key: `t:${x.project?._id || x.lead._id}:${x.task.id}` })) : []),
      ...(onOpenShowcase ? res.showcases.map(x => ({ type: 'showcase', lead: x.lead, key: `s:${x.lead._id}` })) : []),
      ...(onOpenPlanner ? res.showcases.map(x => ({ type: 'planner', lead: x.lead, key: `pl:${x.lead._id}` })) : []),
      ...res.jumps.map(n => ({ type: 'jump', nav: n, key: `j:${n.id}` })),
    ];
    if (res.digits && !out.length && !showSkel) out.push({ type: 'add', pretty: res.digitsPretty, digits: digitsOf(q), key: 'add' });
    return out;
  }, [q, res, recent, leads, showSkel, onOpenShowcase, onOpenPlanner, onOpenDoc, onOpenTasks]);

  useEffect(() => { setIdx(0); }, [q]);
  /* The field takes the focus on both frames: on a phone the sheet opens with the keyboard up. */
  useEffect(() => { if (!open) { setQ(''); setMode('text'); } else setTimeout(() => inputRef.current?.focus(), desktop ? 0 : 60); }, [open, desktop]);
  useEffect(() => { if (q && /^\d/.test(q.trim()) && mode === 'text') setMode('tel'); }, [q, mode]);

  // Debounced refetch when memory has nothing for the query (keeps results fresh after the nightly jobs).
  useEffect(() => {
    if (!open || !q.trim() || res.leads.length || res.clients.length || res.docs.length || res.tasks.length || !onRefetch) return undefined;
    const t = setTimeout(async () => { setFetching(true); try { await onRefetch(); } finally { setFetching(false); } }, 350);
    return () => clearTimeout(t);
  }, [q, open, res.leads.length, res.clients.length, res.docs.length, res.tasks.length, onRefetch]);

  const remember = useCallback((item) => {
    const entry = item.type === 'jump' ? { type: 'jump', id: item.nav.id } : { type: item.type, id: item.lead._id };
    const next = [entry, ...recent.filter(r => !(r.type === entry.type && r.id === entry.id))].slice(0, MAX_RECENT);
    setRecent(next); writeJSON(KEYS.recent, next);
  }, [recent, setRecent]);
  const pick = useCallback((item) => {
    if (!item) return;
    if (item.type === 'add') { onOpenChange(false); onNewLead({ phone: item.pretty }); return; }
    if (item.type === 'doc') { onOpenChange(false); onOpenDoc(item.doc); return; }
    if (item.type === 'task') { onOpenChange(false); onOpenTasks(item.lead, item.project || undefined); return; }
    remember(item);
    onOpenChange(false);
    if (item.type === 'jump') onJump(item.nav);
    else if (item.type === 'showcase') onOpenShowcase(item.lead);
    else if (item.type === 'planner') onOpenPlanner(item.lead);
    else onOpenLead(item.lead);
  }, [onOpenChange, onJump, onOpenLead, onOpenShowcase, onOpenPlanner, onOpenDoc, onOpenTasks, onNewLead, remember]);

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(flat[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); onOpenChange(false); inputRef.current?.blur(); }
  };
  useEffect(() => { listRef.current?.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest' }); }, [idx]);

  const groupLabel = (i) => {
    if (!q.trim()) return i === 0 ? 'Recent' : null;
    const item = flat[i]; const prev = flat[i - 1];
    const label = (t) => ({ lead: 'Leads', client: 'Clients', doc: 'Docs', task: 'Tasks', showcase: 'Jump to', planner: 'Jump to', jump: 'Jump to', add: 'No match' }[t]);
    return prev && label(prev.type) === label(item.type) ? null : label(item.type);
  };

  const results = (
    <div ref={listRef} id={listId} className="sh-cmd-list" role={flat.length ? 'listbox' : undefined} aria-label="Results">
      {showSkel && q.trim() && !flat.length && [1, 2, 3].map(i => <ListRow.Skeleton key={i} />)}
      {!q.trim() && !flat.length && <p className="sh-cmd-hint">Type a business, a name, an industry, or the number that is calling. Recent results land here.</p>}
      {q.trim() && !flat.length && !showSkel && !res.digits && <div className="sh-cmd-none"><p className="sh-cmd-hint">Nothing matches "{q}". Try a shorter word or the phone number.</p><button type="button" className="sh-cmd-clearall" onClick={() => { setQ(''); inputRef.current?.focus(); }}>Clear the search</button></div>}
      {flat.map((item, i) => (
        <div key={item.key} className="sh-cmd-item">
          {groupLabel(i) && <p className="sh-cmd-group">{groupLabel(i)}</p>}
          <ResultRow item={item} q={q} active={i === idx} onPick={pick} onHover={() => setIdx(i)} />
        </div>
      ))}
    </div>
  );

  const input = (
    <Input ref={inputRef} className="sh-cmd-field" placeholder={desktop ? 'Search clients, leads, docs, tasks' : 'Search or paste a number'} value={q}
      onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} onFocus={() => onOpenChange(true)}
      inputMode={mode === 'tel' ? 'tel' : 'text'} autoComplete="off" spellCheck={false} aria-label="Search" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
      leading={<SearchMd width={16} height={16} />}
      trailing={desktop
        ? (q ? <button type="button" className="sh-cmd-clear" onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label="Clear"><XClose width={14} height={14} /></button> : <kbd className="sh-kbd">/</kbd>)
        : (q ? <button type="button" className="sh-cmd-clear" onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label="Clear"><XClose width={14} height={14} /></button> : null)}
    />
  );

  if (desktop) {
    return (
      <div ref={anchorRef} className="sh-cmd">
        {input}
        <Popover open={open} onClose={() => onOpenChange(false)} anchorRef={anchorRef} align="stretch" trap={false} label="Search results" className="sh-cmd-pop">
          {results}
        </Popover>
      </div>
    );
  }
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} tall label="Search" className="sh-cmd-sheet">
      <div className="sh-cmd-mobile">
        <div className="sh-cmd-top">{input}<button type="button" className="sh-cmd-cancel" onClick={() => onOpenChange(false)}>Cancel</button></div>
        {results}
      </div>
    </Sheet>
  );
}

export const commandBarStyles = `
  .sh-cmd { width: 100%; max-width: 560px; }
  .sh-cmd .v-field-shell { min-height: var(--v-control-h); background: var(--v-surface-2); }
  .sh-kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 6px; border-radius: var(--v-radius-sm); border: 1px solid var(--v-border-strong); background: var(--v-surface-3); color: var(--v-text-3); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: var(--v-text-xs); }
  .sh-cmd-clear { display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); margin-right: calc(-1 * var(--v-space-3)); border: 0; border-radius: var(--v-radius-sm); background: transparent; color: var(--v-text-3); cursor: pointer; }
  .sh-cmd-clear:hover { color: var(--v-text); background: var(--v-surface-3); }
  .sh-cmd-pop { padding: var(--v-space-1); }
  .sh-cmd-list { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .sh-cmd-item { display: flex; flex-direction: column; gap: 2px; }
  .sh-cmd-group { margin: var(--v-space-2) var(--v-space-3) var(--v-space-1); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .sh-cmd-row { border-color: transparent; background: transparent; min-height: var(--v-tap-lg); }
  .sh-cmd-row.is-active, .sh-cmd-row:hover { background: var(--v-surface-3); border-color: var(--v-border); }
  .sh-cmd-sub { display: inline-flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .sh-cmd-trail { display: inline-flex; align-items: center; gap: var(--v-space-1); }
  .sh-cmd-jumpicon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: var(--v-radius-md); background: var(--v-surface-3); color: var(--v-text-2); }
  .sh-cmd-jumpicon--add { background: var(--v-red-soft); color: var(--v-red-highlight); }
  .sh-cmd-hint { margin: 0; padding: var(--v-space-4) var(--v-space-3); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .sh-cmd-mobile { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .sh-cmd-sheet .v-sheet-body { padding-top: var(--v-space-3); }
  .sh-cmd-top { display: flex; align-items: center; gap: var(--v-space-2); }
  .sh-cmd-top .v-field { flex: 1; min-width: 0; }
  .sh-cmd-cancel { flex: 0 0 auto; min-height: var(--v-tap); padding: 0 var(--v-space-2); border: 0; background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); cursor: pointer; border-radius: var(--v-radius-md); }
  .sh-cmd-cancel:focus-visible, .sh-cmd-clearall:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .sh-cmd-hit { background: transparent; color: var(--v-status-danger-text); font-weight: inherit; }
  .sh-cmd-none { display: flex; flex-direction: column; align-items: flex-start; }
  .sh-cmd-clearall { min-height: var(--v-tap); margin: 0 var(--v-space-3); padding: 0; border: 0; background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
`;
