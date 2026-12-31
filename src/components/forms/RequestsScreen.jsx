import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageShell, ScrollArea, Card, Pill, Button, ListBar, FilterSheet, filterCount, EmptyState, NoResults, ErrorState, Stagger, SkeletonBlock, useDelayedLoading, useToast } from '../../ui';
import ListSearch from '../ListSearch';
import RequestSheet from './RequestSheet';
import { useShell, useTopBar } from '../../shell/ShellContext';
import { formsApi } from '../../lib/formsApi';
import { completePatch } from '../../lib/taskWrite';
import { segmentOf } from '../../lib/segment';
import TestTag from '../TestTag';
import { relativeTime } from '../../shared/dates';
import { REQUEST_VIEWS, REQUEST_VIEW_IDS, REQUEST_TONE, REQUESTS_COPY, viewCounts, filterRequests, requestFilterGroups, filterNames, rowMeta, requestTitleOf,
  statusOfRequest, statusLabel, priorityLabel, priorityOfRequest, askName, hasAnswer, metaLine, withStatus, leadHasTask } from '../../lib/formRequests';
import { requestsPrompt, promptGroups } from '../../lib/formPrompt';

/* Custom forms, the Requests screen (docs/FORMS-CONTRACT.md), two doors into one screen:
 *   /clients/:id/requests   one client's requests (forClient, lead), backs to the record
 *   /requests               every client's, a row under Home's Clients group, backs to Home
 * Less Clutter: the meta line (with Copy as prompt beside it while anything is open), the search, ListBar (Open, All, Done with
 * their counts and one Filter button: priority, status and, on every client's list, the client), then flat rows. A row is one
 * control and opens the request sheet (RequestSheet.jsx), where the status changes. Done is the task's own tick: completePatch
 * through the lead patch helper (the server marks the request done on that same PATCH); with the lead not loaded, or its task
 * gone, formsApi.setRequest(..., 'done') finishes both on the server. Every other status is formsApi.setRequest; Need more info
 * goes with Rob's question and the server pushes the client once, with no text. Nothing here sends an email or a text. */
/* A loaded row's height (the meta line, the title, the pill line, the padding and its hairline): the skeleton's rows match it. */
const ROW_H = 115;
const prompt = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the fallback below */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
};

export default function RequestsScreen({ lead = null, forClient = false, leads = [], loading = false, onPatchLead, onBack }) {
  const toast = useToast();
  const shell = useShell();
  const leadId = lead?._id ? String(lead._id) : '';
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [picked, setPicked] = useState('');
  const [q, setQ] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [client, setClient] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [openId, setOpenId] = useState('');
  const [busy, setBusy] = useState('');

  /* One short title on both doors (a business name would wrap it on a phone); the client's page names the business in its meta line. */
  useTopBar({ title: 'Requests', back: onBack });

  const load = useCallback(async () => {
    if (forClient && !leadId) return;
    setFetching(true);
    const r = await formsApi.requests(forClient ? leadId : undefined);
    setFetching(false);
    if (r.ok) { setRows(Array.isArray(r.data?.requests) ? r.data.requests : []); setError(false); } else setError(true);
  }, [forClient, leadId]);
  useEffect(() => { load(); }, [load]);

  const byLead = useMemo(() => new Map((leads || []).map(l => [String(l._id), l])), [leads]);
  const all = useMemo(() => rows || [], [rows]);
  const counts = useMemo(() => viewCounts(all), [all]);
  const view = segmentOf(picked, REQUEST_VIEW_IDS, counts);
  const searching = !!q.trim(); // a search looks across every view (Less Clutter)
  const eff = searching ? 'all' : view;
  const shown = useMemo(() => filterRequests(all, { view: eff, q, priority, status, leadId: client }), [all, eff, q, priority, status, client]);
  const groups = useMemo(() => requestFilterGroups(all, { view: eff, forClient }), [all, eff, forClient]);
  const fValue = { priority, status, client };
  const onFilter = (gid, v) => { if (gid === 'priority') setPriority(v); else if (gid === 'status') setStatus(v); else if (gid === 'client') setClient(v); };
  const clearFilters = () => { setPriority(''); setStatus(''); setClient(''); };
  const clearAll = () => { setQ(''); clearFilters(); };
  const firstName = forClient ? askName(all[0] || {}, lead) : '';
  const current = openId ? all.find(r => r.id === openId) || null : null;
  const leadOf = (r) => (lead && String(r?.leadId) === leadId ? lead : byLead.get(String(r?.leadId)) || null);

  const copyPrompt = async () => {
    const text = requestsPrompt(promptGroups(all, lead ? [lead, ...(leads || [])] : leads));
    if (!text) { toast.info('Nothing open to copy.'); return; }
    if (await prompt(text)) toast.success(`Prompt copied, ${counts.open} open ${counts.open === 1 ? 'request' : 'requests'}.`);
    else toast.error('Could not copy. Try again.');
  };

  /* One status change. Done on a loaded lead that still holds the task is the task's tick (completePatch, the lead patch helper);
     anything else is the route's. The row changes only after the server said yes. */
  const setRequestStatus = async (r, next, question = '') => {
    const l = leadOf(r);
    const name = askName(r, l);
    setBusy(next);
    let ok = false;
    const holds = !!(l && leadHasTask(l, r.taskId) && onPatchLead);
    const ctx = { projects: shell?.projects || [], sets: shell?.sets || [] };
    if (next === 'done' && holds) {
      ok = !!(await onPatchLead(l._id, completePatch(l, r.taskId, true, ctx)));
    } else if (holds && statusOfRequest(r) === 'done') {
      /* Reopening a done request: the task is unticked through the lead patch helper first (the server moves the request to
         Working on it on that PATCH), then any other status, or Rob's question, goes through the route, which finds the task
         already open and writes no task of its own. */
      ok = !!(await onPatchLead(l._id, completePatch(l, r.taskId, false, ctx)));
      if (ok && next !== 'working') ok = (await formsApi.setRequest(r.responseId, r.id, next, next === 'need_info' ? question : undefined)).ok;
    } else {
      const res = await formsApi.setRequest(r.responseId, r.id, next, next === 'need_info' ? question : undefined);
      ok = res.ok;
      /* The route also ticks or unticks the request's task on the server: the shell's copy of the lead catches up. */
      if (ok && r.taskId && l) shell?.leadOps?.reload?.();
    }
    setBusy('');
    if (!ok) { toast.error(next === 'need_info' ? 'The question did not go. Try again.' : 'Could not save. Try again.'); return false; }
    setRows(rs => (rs || []).map(x => (x.id === r.id && x.responseId === r.responseId ? withStatus(x, next, { question }) : x)));
    if (next === 'done') toast.success('Done. The task is ticked too.');
    else if (next === 'need_info') toast.success(`Asked. ${name} gets a push to answer in the app.`);
    else toast.success(`Marked ${statusLabel({ status: next }).toLowerCase()}.`);
    return true;
  };

  /* The shell's leads load first (a request's Done needs its lead, the prompt its site): the skeleton stands until both are in. */
  const waiting = (loading && !(leads || []).length) || (rows === null && !error && !(forClient && !lead && !loading));
  const showSkel = useDelayedLoading(waiting);
  let body;
  if (forClient && !lead && !loading) {
    body = <EmptyState icon="ClipboardCheck" title={REQUESTS_COPY.noClient.title} description={REQUESTS_COPY.noClient.description} action={onBack ? { label: 'Back', onClick: onBack } : undefined} />;
  } else if (error && rows === null) {
    body = <ErrorState title={REQUESTS_COPY.error.title} description={REQUESTS_COPY.error.description} onRetry={load} retrying={fetching} />;
  } else if (rows === null || waiting) {
    body = showSkel ? (
      <div className="rq-skel" aria-busy="true" aria-hidden="true">
        <SkeletonBlock height={44} radius="var(--v-radius-md)" className="lsr-skel" />
        <ListBar.Skeleton filter width={220} />
        <div className="rq-rows rq-rows--skel">{[0, 1, 2, 3].map(i => <SkeletonBlock key={i} height={ROW_H} radius="var(--v-radius-md)" />)}</div>
      </div>
    ) : <div className="rq-skel" aria-busy="true" />;
  } else if (!all.length) {
    const E = forClient ? REQUESTS_COPY.emptyClient : REQUESTS_COPY.emptyAll;
    /* One action: a client's list goes back to the record, where its Forms section sends one; every client's list opens Clients. */
    const act = forClient ? (onBack ? { label: E.action, onClick: onBack } : undefined) : { label: E.action, onClick: () => shell?.go?.('clients') };
    body = <EmptyState icon="ClipboardCheck" title={E.title} description={E.description} action={act} />;
  } else {
    body = (
      <>
        <ListSearch value={q} onChange={setQ} placeholder="Search titles, pages and what they wrote" label="Search requests" className="rq-search" />
        <ListBar segments={REQUEST_VIEWS.map(v => ({ ...v, count: counts[v.id] }))} value={view} onChange={setPicked} filter={{ count: filterCount(groups, fValue), onOpen: () => setFilterOpen(true) }} />
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="requests" resultCount={shown.length} groups={groups} value={fValue} onChange={onFilter} onClear={clearFilters} />
        {shown.length === 0
          ? <NoResults noun="requests" query={q} filters={[eff !== 'all' ? REQUEST_VIEWS.find(v => v.id === eff)?.label : '', ...filterNames(fValue, all)].filter(Boolean)} onClear={() => { clearAll(); setPicked('all'); }} />
          : (
            <Stagger className="rq-rows v-flat-cards" cap={6} key={eff}>
              {shown.map(r => {
                const st = statusOfRequest(r); const title = requestTitleOf(r); const pr = priorityOfRequest(r);
                const name = askName(r, leadOf(r));
                return (
                  <Card key={`${r.responseId}:${r.id}`} padding={3} className="rq-row" data-request={r.id}>
                    <button type="button" className="v-stretch" onClick={() => setOpenId(r.id)} aria-haspopup="dialog"
                      aria-label={`Open ${title}, ${statusLabel(r)}, ${priorityLabel(r)}${forClient ? '' : `, ${r.business || 'a client'}`}`}>{title}</button>
                    <span className="rq-meta lay-truncate">{rowMeta(r, { forClient }) || 'A change'}</span>
                    <span className="rq-title">{title}</span>
                    <span className="rq-line">
                      <Pill tone={REQUEST_TONE[st]} label={statusLabel(r)} size="sm" icon={false} />
                      <span className={`rq-pri rq-pri--${pr}`}>{priorityLabel(r)}</span>
                      {hasAnswer(r) && st !== 'done' && <span className="rq-answered">{name} answered</span>}
                      {!forClient && <TestTag row={leadOf(r)} />}
                      <span className="rq-when">{relativeTime(r.createdAt || r.submittedAt)}</span>
                    </span>
                  </Card>
                );
              })}
            </Stagger>
          )}
      </>
    );
  }

  const ready = rows !== null && all.length > 0;
  return (
    <PageShell className="aa-main aa-main--wide rq-page">
      <ScrollArea wide className="rq-scroll">
        <div className="rq-body" data-forms="requests">
          {/* The meta line, with Copy as prompt beside it; the empty, error and missing client states stand alone. */}
          {(ready || waiting) && (
            <div className="rq-top">
              <p className="rq-count">{ready && !waiting ? `${forClient && lead?.business ? `${lead.business}: ` : ''}${metaLine(all, forClient ? firstName : '')}` : '\u00a0'}</p>
              {ready && !waiting && counts.open > 0 && <Button variant="secondary" icon="Copy01" onClick={copyPrompt} className="rq-copy">Copy as prompt</Button>}
              {(!ready || waiting) && showSkel && <SkeletonBlock width={174} height={44} radius="var(--v-radius-md)" className="rq-copy" />}
            </div>
          )}
          {body}
        </div>
      </ScrollArea>
      <RequestSheet request={current} lead={current ? leadOf(current) : null} forClient={forClient} open={!!current} onClose={() => setOpenId('')}
        busy={busy} onStatus={(next, question) => (current ? setRequestStatus(current, next, question) : false)} />
      <style>{rqStyles}</style>
    </PageShell>
  );
}

const rqStyles = `
  .rq-body { display: flex; flex-direction: column; gap: var(--v-space-3); padding-top: var(--v-space-3); padding-bottom: var(--v-space-6); min-width: 0; animation: rq-in var(--v-dur-enter) var(--v-ease-out) both; }
  @keyframes rq-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .rq-body { animation: none; } }
  .rq-top { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); flex-wrap: wrap; min-height: var(--v-tap); }
  .rq-count { flex: 1 1 220px; margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); min-width: 0; }
  .rq-copy { flex-shrink: 0; }
  .rq-skel { display: flex; flex-direction: column; gap: var(--v-space-3); min-height: 200px; }
  .rq-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .rq-rows--skel { gap: 0; }
  .rq-row { gap: var(--v-space-1); min-height: var(--v-tap); }
  .rq-row:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-md); }
  .rq-row > .v-stretch:focus-visible { outline: 0; }
  .rq-meta { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); min-width: 0; }
  .rq-title { font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .rq-line { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-1) var(--v-space-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .rq-pri--high { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .rq-answered { color: var(--v-status-callback-text); font-weight: var(--v-weight-semibold); }
  .rq-when { color: var(--v-text-3); }
`;
