import { useMemo, useState } from 'react';
import {
  PageShell, ScrollArea, Stack, Row, Card, Button, StatCard, SegmentedControl, EmptyState, ErrorState, Stagger, BarChart, LineChart, DonutChart, FunnelBar, ListRow, SkeletonBlock, Reveal, useDelayedLoading, useMediaQuery,
} from '../ui';
import { COPY } from '../shared/copy';
import useAnalytics from '../lib/useAnalytics';
import { money } from '../shared/format';
import { fmtDate, fmtWeekdayDateTime } from '../shared/dates';
import { packageOf, RETAINERS } from '../shared/pricing';
import { useShell, useTopBar } from '../shell/ShellContext';
import { kpiPath, lastSession, askRatePath } from '../lib/homeKpis';
import { Dash, DashSkeleton, dashStyles } from './AdminPipeline';
import { callsMade, CALLER_NAME } from '../lib/team';

/* Analytics (Less Clutter: its own page at /analytics, one level in from Home; it was the home until then). The
 * range (Month, 90 days, Year), the KPIs with their change against the
 * period before (Income, Clients gained, Tasks completed, Leads added, MRR,
 * outstanding beside income), the charts (income by week or month, clients
 * gained, tasks completed, the funnel, income by package) and the meetings
 * card. Every number comes from /api/admin/analytics
 * (api/_routes/analytics.js over api/_lib/analytics.js, mirrored in
 * src/lib/analytics.js): real records, honest empty states, no sample
 * data. The payload is small and cached here for a minute per range. Next up
 * (Today, Coming up, Overdue) sits under the greeting: src/components/NextUpHome.jsx,
 * the task rules over the leads already in the shell.
 *
 * On a phone the page is one column with one job (Less Clutter): the range, the collected number with its change and what is
 * owed under it, the last six months as bars (the year's read, its last six), then four flat rows: clients gained, calls made
 * (Rob's and Billy's, counted from the call logs already in the shell), meetings held, tasks done. A computer keeps the grid. */

const RANGES = [{ id: 'month', label: 'Month' }, { id: '90', label: '90 days' }, { id: 'year', label: 'Year' }];
const PERIOD_WORD = { month: 'the last 30 days', '90': 'the last 90 days', year: 'the last 12 months' };
const PREV_WORD = { month: 'vs the 30 before', '90': 'vs the 90 before', year: 'vs the year before' };
const packageLabel = (id) => (id === 'retainer' ? 'Retainers' : id === 'custom' ? 'Custom' : id === 'unlinked' ? 'No project' : packageOf(id)?.label || RETAINERS.find(r => r.id === id)?.label || id);

const trendOf = (k, better = 'up') => (k && k.delta !== null && k.delta !== undefined ? { value: `${k.delta > 0 ? '+' : ''}${k.delta}%`, direction: k.delta > 0 ? 'up' : k.delta < 0 ? 'down' : 'flat', tone: k.delta === 0 ? 'neutral' : (k.delta > 0) === (better === 'up') ? 'booked' : 'danger' } : null);

export default function AdminAnalytics({ forceLoading = false, leads = [] }) {
  const shell = useShell();
  const phone = useMediaQuery('(max-width: 767px)');
  const [range, setRange] = useState(() => { try { return RANGES.some(r => r.id === localStorage.getItem('vz_analytics_range')) ? localStorage.getItem('vz_analytics_range') : 'month'; } catch { return 'month'; } });
  const pick = (id) => { setRange(id); try { localStorage.setItem('vz_analytics_range', id); } catch { /* storage may be off */ } };
  const { data, loading, error, retry } = useAnalytics(range);
  const year = useAnalytics(phone ? 'year' : range).data; // the six month bars read the year; on a computer this is the same cached read
  const showSkel = useDelayedLoading((loading && !data) || forceLoading); // forceLoading: the audits' ?loading=1, nothing has loaded yet
  useTopBar(null);
  const now = Date.now();
  const upcoming = useMemo(() => (shell?.events || []).filter(e => e.lead && (e.kind === 'meeting' || e.kind === 'calendly') && e.at >= now && e.at <= now + 7 * 864e5).sort((a, b) => a.at - b.at), [shell?.events, now]);
  const k = data?.kpis;
  const ask = useMemo(() => lastSession(), []);
  const series = (key) => (data ? data.series.labels.map((label, i) => ({ label, value: data.series[key][i] || 0 })) : []);
  const anyIncome = !!data && data.series.income.some(v => v > 0);
  const anyClients = !!data && data.series.clients.some(v => v > 0);
  const anyTasks = !!data && data.series.tasks.some(v => v > 0);
  const funnelSteps = data ? [
    { id: 'triage', label: 'Triage', n: data.funnel.triage, onClick: () => shell.go('triage') },
    { id: 'leads', label: 'Leads', n: data.funnel.leads, pct: false, onClick: () => shell.go('leads') },
    { id: 'contacted', label: 'Contacted', n: data.funnel.contacted },
    { id: 'booked', label: 'Booked', n: data.funnel.booked, onClick: () => shell.go('deals') },
    { id: 'deals', label: 'Deals', n: data.funnel.deals },
    { id: 'clients', label: 'Clients', n: data.funnel.clients, onClick: () => shell.go('clients') },
  ] : [];

  const six = phone && year?.unit === 'month' ? year.series.labels.slice(-6).map((label, i) => ({ label, value: year.series.income.slice(-6)[i] || 0 })) : [];
  const calls = useMemo(() => (data ? callsMade(leads, Date.parse(data.from), Date.parse(data.to)) : null), [leads, data]);
  const delta = (kk) => { const t = trendOf(kk); return t && kk.delta !== 0 ? <span className={`an-delta an-delta--${t.tone}`}>{t.value}</span> : null; };
  const phoneBody = !phone ? null : showSkel ? (
    <div className="an-phone" aria-hidden="true">
      {/* The loaded phone page's own sections: the hero (label, number, line), the six months chart under its heading, then flat rows. */}
      <section className="an-hero"><SkeletonBlock width={188} height={20} /><SkeletonBlock width={80} height={44} /><SkeletonBlock width={273} height={44} /></section>
      <section className="an-six"><SkeletonBlock width={160} height={26} /><SkeletonBlock height={180} radius="var(--v-radius-lg)" /></section>
      <div className="v-flat an-rows">{[52, 63, 63, 52].map((h, i) => <SkeletonBlock key={i} height={h} radius="var(--v-radius-md)" />)}</div>
    </div>
  ) : error && !data ? (
    <ErrorState title="The numbers did not load" description={COPY.error.leads.description} onRetry={retry} />
  ) : data ? (
    <Reveal as="div" className="an-phone">
      <section className="an-hero" data-card="kpis" aria-busy={loading || undefined}>
        <p className="an-hero-label">Collected, {PERIOD_WORD[range]}</p>
        <button type="button" className="an-hero-value v-stat-value" data-kpi="income" onClick={() => shell.goPath(kpiPath('income'))}>{money(k.income.value)}</button>
        <p className="an-hero-sub">{delta(k.income)}{trendOf(k.income) ? ` ${PREV_WORD[range]} · ` : ''}<button type="button" className="an-hero-owed" data-kpi="outstanding" onClick={() => shell.goPath(kpiPath('outstanding'))}>{money(k.outstanding.value)} owed</button></p>
      </section>
      <section className="an-six" data-card="income" aria-label="The last 6 months">
        <h2 className="an-h">The last 6 months</h2>
        {six.some(d => d.value > 0) ? <BarChart data={six} format={money} height={180} label="Collected by month, the last 6 months" /> : <EmptyState size="sm" icon="CurrencyDollar" title="No payments in these months" description="Mark an invoice paid or log a payment and it lands here." />}
      </section>
      <ul className="v-flat an-rows" data-card="rows">
        <li><ListRow flat title="Clients gained" onClick={() => shell.go('clients')} data-kpi="clients" meta={<span className="an-num">{delta(k.clientsGained)}<b>{k.clientsGained.value}</b></span>} /></li>
        <li><ListRow flat title="Calls made" subtitle={calls?.total ? `Rob ${calls.rob}, ${CALLER_NAME} ${calls.billy}` : undefined} onClick={() => shell.go('calls')} data-kpi="calls" meta={<span className="an-num"><b>{calls?.total || 0}</b></span>} /></li>
        <li><ListRow flat title="Meetings held" subtitle={upcoming.length ? `${upcoming.length} in the next 7 days` : undefined} onClick={() => shell.go('calendar')} data-kpi="meetings" meta={<span className="an-num"><b>{data.meetings.held}</b></span>} /></li>
        <li><ListRow flat title="Tasks done" onClick={() => shell.go('tasks')} data-kpi="tasks" meta={<span className="an-num">{delta(k.tasksCompleted)}<b>{k.tasksCompleted.value}</b></span>} /></li>
      </ul>
    </Reveal>
  ) : null;

  const rangeBar = <div className="an-rangebar"><SegmentedControl options={RANGES} value={range} onChange={pick} label="Range" className="an-range" /></div>;

  const body = showSkel ? <DashSkeleton cards={6} stats={6} /> : error && !data ? (
    <Card><ErrorState title="The numbers did not load" description={COPY.error.leads.description} onRetry={retry} /></Card>
  ) : data ? (
    <Stagger className="dash-grid" cap={6}>
      <div className="dash-stats dash-card--wide" data-card="kpis" aria-busy={loading || undefined}>
        <StatCard icon="CurrencyDollar" tone="won" value={money(k.income.value)} label={`income, ${PREV_WORD[range]}`} trend={trendOf(k.income)} onClick={() => shell.goPath(kpiPath('income'))} data-kpi="income" />
        <StatCard icon="CurrencyDollarCircle" tone={k.outstanding.value ? 'callback' : 'neutral'} value={money(k.outstanding.value)} label="outstanding, sent and unpaid" onClick={() => shell.goPath(kpiPath('outstanding'))} data-kpi="outstanding" />
        <StatCard icon="Briefcase01" tone="booked" value={k.clientsGained.value} label={`${k.clientsGained.value === 1 ? 'client' : 'clients'} gained`} trend={trendOf(k.clientsGained)} onClick={() => shell.go('clients')} data-kpi="clients" />
        <StatCard icon="CheckDone01" tone="progress" value={k.tasksCompleted.value} label={`${k.tasksCompleted.value === 1 ? 'task' : 'tasks'} completed${data.trackingSince ? `, tracking since ${fmtDate(data.trackingSince)}` : ''}`} trend={trendOf(k.tasksCompleted)} onClick={() => shell.go('tasks')} data-kpi="tasks" />
        <StatCard icon="Users01" tone="new" value={k.leadsAdded.value} label={`${k.leadsAdded.value === 1 ? 'lead' : 'leads'} added`} trend={trendOf(k.leadsAdded)} onClick={() => shell.go('leads')} data-kpi="leads" />
        <StatCard icon="RefreshCw01" tone="neutral" value={money(k.mrr.value)} label="a month on retainers, today" onClick={() => shell.goPath(kpiPath('mrr'))} data-kpi="mrr" />
        {ask && <StatCard icon="PhoneCall01" tone={ask.askRate >= 50 ? 'won' : 'neutral'} value={`${ask.askRate}%`} label={`ask rate, last session (${ask.booked} booked of ${ask.asked} asked)`} onClick={() => shell.goPath(askRatePath())} data-kpi="askRate" />}
      </div>

      <Dash title={`Income by ${data.unit}`} data-card="income">
        {anyIncome ? <BarChart data={series('income')} format={money} height={180} label={`Income by ${data.unit}, ${PERIOD_WORD[range]}`} /> : <EmptyState size="sm" icon="CurrencyDollar" title="No payments in this period" description="Mark an invoice paid or log a payment and it lands here." />}
      </Dash>
      <Dash title="Clients gained" data-card="clients">
        {anyClients ? <LineChart data={series('clients')} height={180} label={`Clients gained by ${data.unit}, ${PERIOD_WORD[range]}`} tone="--v-chart-3" /> : <EmptyState size="sm" icon="Briefcase01" title="No new clients in this period" description="The first paid invoice on a deal makes a client." />}
      </Dash>
      <Dash title="Tasks completed" data-card="tasks">
        {anyTasks ? <BarChart data={series('tasks')} height={180} label={`Tasks completed by ${data.unit}, ${PERIOD_WORD[range]}`} tone="--v-chart-2" /> : <EmptyState size="sm" icon="CheckDone01" title={data.trackingSince ? 'None in this period' : 'Nothing tracked yet'} description={data.trackingSince ? `Tracking since ${fmtDate(data.trackingSince)}.` : 'Tick a task done and the count starts.'} />}
      </Dash>
      <Dash title="Funnel today" data-card="funnel">
        <FunnelBar steps={funnelSteps} />
      </Dash>
      <Dash title="Income by package" data-card="packages">
        {data.byPackage.length ? <DonutChart data={data.byPackage.map(b => ({ label: packageLabel(b.id), value: b.amount }))} format={money} label={`Income by package, ${PERIOD_WORD[range]}`} totalLabel="received" /> : <EmptyState size="sm" icon="Package" title="No payments to split" description="Payments on a project show by its package." />}
      </Dash>
      <Dash title="Meetings" data-card="meetings" action={<Button variant="ghost" size="md" icon="Calendar" onClick={() => shell.go('calendar')}>Calendar</Button>}>
        <Row gap={4} wrap>
          <span><span className="dash-big">{data.meetings.held}</span> <span className="dash-muted">held in {PERIOD_WORD[range]}{data.meetings.heldPrev ? `, ${data.meetings.heldPrev} before` : ''}</span></span>
          <span><span className="dash-big">{upcoming.length}</span> <span className="dash-muted">in the next 7 days</span></span>
        </Row>
        {upcoming.length ? (
          <Stack gap={1} className="dash-rows">{upcoming.slice(0, 3).map(e => <div key={e.id} className="dash-row"><button type="button" className="dash-row-main" onClick={() => shell.openRecord(e.lead)}><span className="dash-row-title lay-truncate">{e.lead.business}</span><span className="dash-row-sub">{fmtWeekdayDateTime(e.at)}</span></button></div>)}</Stack>
        ) : <p className="dash-muted">Nothing booked this week.</p>}
      </Dash>
    </Stagger>
  ) : null;

  return (
    <PageShell className="aa-main aa-main--wide dash-shell an-shell">
      <ScrollArea wide className="dash-page an-page">
        {!phone && <p className="an-context">{k ? `${money(k.income.value)} in, ${money(k.outstanding.value)} owed, ${PERIOD_WORD[range]}.` : 'Your numbers, from the records.'}</p>}
        {rangeBar}
        {phone ? phoneBody : body}
      </ScrollArea>
      <style>{dashStyles}{anStyles}</style>
    </PageShell>
  );
}

const anStyles = `
  .an-phone { display: flex; flex-direction: column; gap: var(--v-space-6); min-width: 0; }
  .an-hero { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-1); }
  .an-hero-label { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .an-hero-value { min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text); font-family: var(--v-font-display); font-size: var(--v-display-md); line-height: var(--v-lh-display-md); letter-spacing: var(--v-ls-display-md); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums; cursor: pointer; }
  .an-hero-sub { margin: 0; display: flex; align-items: center; flex-wrap: wrap; min-height: var(--v-tap); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); white-space: pre-wrap; }
  .an-hero-owed { min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text); font: inherit; font-weight: var(--v-weight-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .an-hero-value:focus-visible, .an-hero-owed:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .an-delta { font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums; }
  .an-delta--booked { color: var(--v-status-booked-text); }
  .an-delta--danger { color: var(--v-status-danger-text); }
  .an-delta--neutral { color: var(--v-text-2); }
  .an-six { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .an-h { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .an-rows { list-style: none; margin: 0; padding: 0; }
  .an-num { display: inline-flex; align-items: baseline; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-variant-numeric: tabular-nums; }
  .an-num b { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .an-overview { display: flex; min-width: 0; overflow-x: auto; scrollbar-width: none; margin: 0 calc(-1 * var(--v-space-1)); padding: 0 var(--v-space-1); }
  .an-overview::-webkit-scrollbar { display: none; }
  .an-head { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  @media (min-width: 1024px) { .an-head { flex-direction: row; align-items: flex-start; justify-content: space-between; } }
  .an-greet { margin: 0; font-family: var(--v-font-display); font-size: var(--v-display-sm); line-height: var(--v-lh-display-sm); letter-spacing: var(--v-ls-display-sm); text-transform: var(--v-title-case, uppercase); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  @media (min-width: 1280px) { .an-greet { font-size: var(--v-display-md); line-height: var(--v-lh-display-md); letter-spacing: var(--v-ls-display-md); } }
  .an-context { margin: 0; min-height: calc(2 * var(--v-lh-md)); font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); }
  .an-head-actions { flex-shrink: 0; align-items: center; }
  .an-range { flex-shrink: 0; }
  .an-rangebar { display: flex; min-width: 0; }
  @media (max-width: 767px) { .an-head-actions > .v-btn { flex: 1 1 45%; } .an-rangebar > .v-seg { flex: 1 1 100%; } }
  .dash-stats .v-stat-label { overflow-wrap: anywhere; }
`;
