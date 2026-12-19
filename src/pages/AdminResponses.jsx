import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageShell, ScrollArea, Card, Pill, Button, ListBar, FilterSheet, filterCount, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock,
  useDelayedLoading, useToast, useMediaQuery } from '../ui';
import ListSearch from '../components/ListSearch';
import AskField from '../components/forms/AskField';
import { useTopBar } from '../shell/ShellContext';
import { useSelection, useScreenOrigin, useRestore } from '../shell/nav-history';
import { responsesApi } from '../lib/responsesApi';
import { segmentOf } from '../lib/segment';
import { safeHref } from '../lib/safeUrl';
import { fmtDate } from '../shared/dates';
import { COPY } from '../shared/copy';
import { RESPONSE_VIEWS, RESPONSE_VIEW_IDS, STATUS_TONE, responseViews, filterResponses, responseFilterGroups, responsesCsv, csvFileName,
  responsePrompt, answerGroups, answerText, statusWord, answerLine, whoLabel, isUnseen, isWaitingAsk } from '../lib/responses';

/* The Responses page (docs/PORTAL-ASKS-DECISIONS.md, C7 to C9), /clients/:id/responses, backs to the record. Every response to
 * every form of the client's account (the home lead and its shown businesses): sent answers, team answers from a shared link,
 * drafts (In progress, with the answered count) and asks still waiting on them. Read from GET forms?a=responses, one call.
 * Less Clutter: the Ask field, the meta line, the search (answer text), ListBar (All, New, Not sent yet with their counts and
 * one Filter button: Form, Business, Who), then flat rows newest first. A row is one control. On a computer (1024 and up) the
 * detail opens to the right; on a phone it is the page's own sub screen (a history entry, so Back closes it). Opening a row
 * marks it seen (PATCH forms?a=seen { responseId }), never a waiting ask. The detail holds each question and answer, Copy as
 * prompt and Download CSV of the filtered list. Nothing here sends. */
/* The skeleton's sizes are the loaded page's: a flat row (two lines and the pill) and the empty detail pane. */
const ROW_H = 115;
const PANE_H = 204;

const copyToClipboard = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the fallback below */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
};
const download = (name, text) => {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch { return false; }
};
const metaOf = (r) => [r.business, whoLabel(r), r.at ? fmtDate(r.at) : ''].filter(Boolean).join(', ');

function AnswerValue({ a }) {
  const v = a?.value;
  if (a?.type === 'file') {
    const links = (Array.isArray(v) ? v : String(v || '').split(/[\s,]+/)).map(safeHref).filter(Boolean);
    if (links.length) return <span className="rs-files">{links.map((h, i) => <a key={h} href={h} target="_blank" rel="noopener noreferrer" className="rs-file">{COPY.responses.file(i + 1)}</a>)}</span>;
  }
  return <span className="rs-a-text">{answerText(a)}</span>;
}

function ResponseDetail({ row, heading, onCopy, onCsv, csvCount }) {
  const C = COPY.responses;
  const groups = answerGroups(row);
  const line = answerLine(row);
  return (
    <section className="rs-detail" data-responses="detail" aria-label={row.title || C.untitled}>
      {heading && <h2 className="rs-d-title">{row.title || C.untitled}</h2>}
      <p className="rs-d-meta">{metaOf(row)}</p>
      <div className="rs-d-line">
        <Pill tone={STATUS_TONE[row.status] || 'neutral'} label={statusWord(row)} size="sm" icon={false} />
        {line && <span className="rs-d-count">{line}</span>}
        {row.kind === 'ask' && <span className="rs-d-kind">{C.askKind}</span>}
      </div>
      {groups.length ? groups.map(g => (
        <div key={g.group} className="rs-group">
          {g.label && <h3 className="rs-g-title">{g.label}</h3>}
          <dl className="rs-qa">
            {g.answers.map(a => (
              <div key={`${g.group}:${a.fieldId}`} className="rs-qa-row">
                <dt className="rs-q">{a.label || C.question}</dt>
                <dd className="rs-a"><AnswerValue a={a} /></dd>
              </div>
            ))}
          </dl>
        </div>
      )) : <p className="rs-d-none">{row.status === 'waiting' ? C.waitingLine : C.nothingYet}</p>}
      <div className="rs-d-actions">
        {groups.length > 0 && <Button variant="secondary" icon="Copy01" onClick={() => onCopy(row)} className="rs-copy">{C.copyPrompt}</Button>}
        <Button variant="secondary" icon="Download01" onClick={onCsv} disabled={!csvCount} className="rs-csv" aria-label={C.csvLabel(csvCount)}>{C.csv}</Button>
      </div>
    </section>
  );
}

export default function AdminResponses({ lead = null, leadId: routeId = '', loading = false, onBack }) {
  const C = COPY.responses;
  const toast = useToast();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const leadId = lead?._id ? String(lead._id) : String(routeId || ''); // the route's id reads the list before the shell's leads are in
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const [filters, setFilters] = useState({ form: [], biz: [], who: [] });
  const [filterOpen, setFilterOpen] = useState(false);
  const { selId, open, close } = useSelection('responses');

  const load = useCallback(async () => {
    if (!leadId) return;
    setFetching(true);
    const r = await responsesApi.list(leadId);
    setFetching(false);
    if (r.ok) {
      const d = r.data || {};
      setData({ rows: Array.isArray(d.rows) ? d.rows : [], forms: Array.isArray(d.forms) ? d.forms : [], businesses: Array.isArray(d.businesses) ? d.businesses : [] });
      setError(false);
    } else setError(true);
  }, [leadId]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const views = useMemo(() => responseViews(rows), [rows]);
  const counts = useMemo(() => Object.fromEntries(views.map(v => [v.id, v.count])), [views]);
  const view = segmentOf(picked, RESPONSE_VIEW_IDS, counts);
  const searching = !!q.trim(); // a search looks across every view (Less Clutter)
  const eff = searching ? 'all' : view;
  const inView = useMemo(() => filterResponses(rows, { view: eff }), [rows, eff]);
  const groups = useMemo(() => responseFilterGroups(inView, { forms: data?.forms, businesses: data?.businesses }), [inView, data]);
  const shown = useMemo(() => filterResponses(rows, { view: eff, q, ...filters }), [rows, eff, q, filters]);
  const current = selId ? rows.find(r => String(r.id) === String(selId)) || null : null;
  const phoneDetail = !desktop && !!current;

  useScreenOrigin(() => ({ filters: { q, filters }, view: picked, selectedId: selId }));
  useRestore((o) => { if (o.filters) { setQ(o.filters.q || ''); if (o.filters.filters) setFilters(o.filters.filters); } if (o.view) setPicked(o.view); });
  useTopBar(phoneDetail ? { title: current.title || C.untitled, back: close } : { title: C.title, back: onBack });

  const onFilter = (gid, v) => setFilters(f => ({ ...f, [gid]: v }));
  const clearFilters = () => setFilters({ form: [], biz: [], who: [] });
  const filterNames = () => groups.flatMap(g => g.options.filter(o => (filters[g.id] || []).includes(o.id)).map(o => o.label));

  const openRow = (r) => {
    if (isUnseen(r) && !isWaitingAsk(r) && r.responseId) {
      const at = new Date().toISOString();
      setData(d => (d ? { ...d, rows: d.rows.map(x => (x.id === r.id ? { ...x, seenAt: at } : x)) } : d));
      responsesApi.seen(r.responseId); // the dot clears here; a failed stamp only shows it again on the next load
    }
    if (String(selId) !== String(r.id)) open(r.id, { replace: desktop && !!selId });
  };
  const onCopy = async (r) => {
    const text = responsePrompt(r);
    if (!text) { toast.info(C.nothingToCopy); return; }
    if (await copyToClipboard(text)) toast.success(C.copied); else toast.error(C.copyFailed);
  };
  const onCsv = () => {
    if (!shown.length) return;
    if (download(csvFileName(lead?.business), responsesCsv(shown))) toast.success(C.csvDone(shown.length)); else toast.error(C.csvFailed);
  };

  const waiting = !error && (data === null || (loading && !lead));
  const showSkel = useDelayedLoading(waiting);
  const newN = counts.new || 0;
  const meta = rows.length ? C.meta(rows.length, newN) : '';

  let body;
  if (!lead && !loading) {
    body = <EmptyState icon="ClipboardCheck" title={C.noClient.title} description={C.noClient.description} action={onBack ? { label: C.noClient.action, onClick: onBack } : undefined} />;
  } else if (error && data === null) {
    body = <ErrorState title={C.error.title} description={C.error.description} onRetry={load} retrying={fetching} />;
  } else if (waiting) {
    body = showSkel ? (
      <div className="rs-skel" aria-busy="true" aria-hidden="true">
        <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
        <ListBar.Skeleton filter width={260} />
        {desktop ? (
          <div className="rs-split">
            <div className="rs-rows rs-rows--skel">{[0, 1, 2, 3].map(i => <SkeletonBlock key={i} height={ROW_H} radius="var(--v-radius-md)" />)}</div>
            <SkeletonBlock height={PANE_H} radius="var(--v-radius-lg)" />
          </div>
        ) : <div className="rs-rows rs-rows--skel">{[0, 1, 2, 3].map(i => <SkeletonBlock key={i} height={ROW_H} radius="var(--v-radius-md)" />)}</div>}
      </div>
    ) : <div className="rs-skel" aria-busy="true" />;
  } else if (!rows.length) {
    body = <EmptyState icon="Inbox01" title={C.empty.title} description={C.empty.description} />;
  } else {
    const list = shown.length === 0
      ? <NoResults noun="responses" query={q} filters={[eff !== 'all' ? RESPONSE_VIEWS.find(v => v.id === eff)?.label : '', ...filterNames()].filter(Boolean)}
          onClear={() => { setQ(''); clearFilters(); setPicked('all'); }} />
      : (
        <Stagger className="rs-rows v-flat-cards" cap={6} key={eff}>
          {shown.map(r => {
            const unseen = isUnseen(r);
            const on = current && current.id === r.id;
            return (
              <Card key={r.id} padding={3} className={`rs-row${on ? ' is-on' : ''}`} data-response-row="" data-id={r.id} data-unseen={unseen ? '1' : undefined} data-row-id={r.id}>
                <button type="button" className="v-stretch" onClick={() => openRow(r)} aria-current={on ? 'true' : undefined}
                  aria-label={C.openLabel(r.title || C.untitled, statusWord(r), metaOf(r), unseen)}>{r.title || C.untitled}</button>
                <span className="rs-top">
                  {unseen && <span className="rs-dot" aria-hidden="true" />}
                  <span className="rs-title">{r.title || C.untitled}</span>
                </span>
                <span className="rs-meta lay-truncate">{metaOf(r)}</span>
                <span className="rs-line">
                  <Pill tone={STATUS_TONE[r.status] || 'neutral'} label={statusWord(r)} size="sm" icon={false} />
                  {r.status === 'progress' && answerLine(r) && <span className="rs-count">{answerLine(r)}</span>}
                </span>
              </Card>
            );
          })}
        </Stagger>
      );
    body = (
      <>
        <ListSearch value={q} onChange={setQ} placeholder={C.searchPlaceholder} label={C.searchLabel} className="rs-search" />
        <ListBar segments={views} value={view} onChange={setPicked} filter={{ count: filterCount(groups, filters), onOpen: () => setFilterOpen(true) }} />
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="responses" resultCount={shown.length} groups={groups} value={filters} onChange={onFilter} onClear={clearFilters} />
        {desktop ? (
          <div className="rs-split">
            <div className="rs-list">{list}</div>
            <div className="rs-pane">
              {current
                ? <Card padding={4}><ResponseDetail row={current} heading onCopy={onCopy} onCsv={onCsv} csvCount={shown.length} /></Card>
                : <Card padding={4}><EmptyState size="sm" icon="ClipboardCheck" title={C.pick.title} description={C.pick.description} /></Card>}
            </div>
          </div>
        ) : list}
      </>
    );
  }

  return (
    <PageShell className="aa-main aa-main--wide rs-page">
      <ScrollArea wide className="rs-scroll">
        <div className="rs-body" data-responses="page">
          {phoneDetail ? (
            /* A phone: the detail is its own sub screen, in the same card the computer's pane draws, so it opens where the list's first
               block stood; answers wrap inside it and the two buttons wrap under each other before anything scrolls sideways. */
            <div data-v-enter="" className="rs-phone-detail"><Card padding={4}><ResponseDetail row={current} heading={false} onCopy={onCopy} onCsv={onCsv} csvCount={shown.length} /></Card></div>
          ) : (
            <>
              {leadId && (lead || loading) && <AskField leadId={leadId} onAsked={load} className="rs-ask" />}
              {(rows.length > 0 || (waiting && showSkel)) && <p className="rs-meta-line">{rows.length ? `${lead?.business ? `${lead.business}: ` : ''}${meta}` : '\u00a0'}</p>}
              {body}
            </>
          )}
        </div>
      </ScrollArea>
      <style>{rsStyles}</style>
    </PageShell>
  );
}

const rsStyles = `
  .rs-body { display: flex; flex-direction: column; gap: var(--v-space-3); padding-top: var(--v-space-3); padding-bottom: var(--v-space-6); min-width: 0; animation: rs-in var(--v-dur-enter) var(--v-ease-out) both; }
  @keyframes rs-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  .rs-phone-detail { min-width: 0; animation: rs-in var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .rs-body, .rs-phone-detail { animation: none; } }
  .rs-meta-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); min-width: 0; }
  .rs-skel { display: flex; flex-direction: column; gap: var(--v-space-3); min-height: 200px; }
  .rs-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .rs-rows--skel { gap: 0; }
  .rs-row { gap: var(--v-space-1); min-height: var(--v-tap); }
  .rs-row.is-on { background: var(--v-surface-3); }
  .rs-row:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-md); }
  .rs-row > .v-stretch:focus-visible { outline: 0; }
  .rs-top { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .rs-dot { flex-shrink: 0; width: 8px; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-status-new-solid); }
  .rs-title { font-weight: var(--v-weight-semibold); color: var(--v-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .rs-meta { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); min-width: 0; }
  .rs-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-1) var(--v-space-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .rs-count { font-variant-numeric: tabular-nums; }
  .rs-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: var(--v-space-4); align-items: start; min-width: 0; }
  .rs-list, .rs-pane { min-width: 0; }
  .rs-pane { position: sticky; top: var(--v-space-3); }
  .rs-detail { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .rs-d-title { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .rs-d-meta { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .rs-d-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-sm); color: var(--v-text-2); }
  .rs-d-count { font-variant-numeric: tabular-nums; }
  .rs-group { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .rs-g-title { margin: 0; font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .rs-qa { margin: 0; display: flex; flex-direction: column; gap: var(--v-space-3); }
  .rs-qa-row { display: flex; flex-direction: column; gap: var(--v-space-1); padding-bottom: var(--v-space-3); border-bottom: 1px solid var(--v-border); }
  .rs-qa-row:last-child { border-bottom: 0; padding-bottom: 0; }
  .rs-q { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .rs-a { margin: 0; color: var(--v-text); overflow-wrap: anywhere; white-space: pre-wrap; }
  .rs-files { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .rs-file { display: inline-flex; align-items: center; min-height: var(--v-tap); color: var(--v-text); text-decoration: underline; }
  .rs-d-none { margin: 0; color: var(--v-text-2); }
  .rs-d-actions { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
`;
