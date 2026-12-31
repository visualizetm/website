import { useMemo } from 'react';
import { PageShell, ScrollArea, ListRow, LogoTile, Icon, SkeletonBlock, useMediaQuery } from '../ui';
import { money } from '../shared/format';
import { usePushRel } from '../shell/nav-history';
import { HOME_GROUPS } from '../shell/nav';
import { useShell, useTopBar } from '../shell/ShellContext';
import { THEME_MODES } from '../shell/appearance';
import useAnalytics from '../lib/useAnalytics';
import NextUpHome, { nextUpHomeStyles } from '../components/NextUpHome';
import CronAlarm, { cronAlarmStyles } from '../components/CronAlarm';
import DraftsCard from '../components/DraftsCard';
import { JobsMoving, MoneyCard, MonthlyCard, SayHiCard } from '../components/home/HomeCards';
import { homeBlockStyles } from '../components/home/HomeBlock';
import BillyToday from '../components/BillyToday';
import { useBillyDay } from '../lib/useTeam';
import { logoOf } from '../lib/clientLogo';
import { greetingOf } from '../lib/greeting';
import { readRecent, recentRecords } from '../lib/recents';
import { effectiveStage } from '../lib/booked';
import { isClientLead } from '../lib/projects';
import { clientFacts } from '../lib/clientStanding';
import { moneyOwed } from '../lib/homeRows';
import { COPY } from '../shared/copy';

/* Home. The first tab.
 *   the top bar   the greeting is the page's title; on a phone its two actions are the bell and a short menu (Settings, the theme)
 *   a computer    two columns (desktop job, Part 5). Left: Next up (Today, Coming up, Overdue) and Jobs moving. Right: Money, Pay me
 *                 every month, Say hi to, Drafts. Then Recent, then Billy. The sidebar is the way everywhere else, so no list of
 *                 screens is drawn here. The blocks are src/components/home/, their facts src/lib/clientStanding.js.
 *   a phone       the brief (Less Clutter): one line of date and money, today's first three, Recent, then Everything: Pipeline,
 *                 Clients, Studio, then Settings, from HOME_GROUPS in src/shell/nav.js, an icon, a name and one count or status, 52px
 *                 rows separated by hairlines. Then Billy.
 * The Billy today card is last at every width (Rob asked). The reminders alarm (CronAlarm) keeps its place at the top: it draws
 * nothing until the job is stale. */
const statusOf = (n, counts, billy) => {
  if (n.id === 'teamday') { const s = billy?.stats; return s && (s.calls || s.booked) ? { text: `${s.calls} ${s.calls === 1 ? 'call' : 'calls'}${s.booked ? `, ${s.booked} booked` : ''}`, late: false } : null; }
  const c = n.badge ? counts?.[n.badge] || 0 : 0;
  if (!c) return null;
  if (n.id === 'invoices') return { text: `${c} past due`, late: true };
  if (n.id === 'deals') return { text: `${c} quiet`, late: true };
  return { text: String(c), late: false };
};

export default function AdminHome({ leads = [], projects = [], posts = [], sets = [], loading = false, projectsLoading = false, error = false, projectsError = false, onRetry, onRetryProjects, onPatchLead, onPatchProject }) {
  const shell = useShell();
  const pushRel = usePushRel();
  const phone = useMediaQuery('(max-width: 767px)');
  const name = (shell?.profile?.name || 'Rob').split(' ')[0];
  const analytics = useAnalytics('month');
  const billy = useBillyDay('today').data;
  const k = analytics.data?.kpis;
  const nextMode = { dark: 'light', light: 'system', system: 'dark' }[shell?.appearance?.mode] || 'dark';
  const modeLabel = (m) => THEME_MODES.find(x => x.id === m)?.label || m;
  /* The bell and the short menu are the phone's two actions; a computer's top bar already has its own bell and account menu. */
  useTopBar({
    title: greetingOf(new Date().getHours(), name),
    actions: !phone ? undefined : [
      { id: 'bell', label: shell?.todayUnread ? `Notifications, ${shell.todayUnread} new` : 'Notifications', icon: 'Bell01', badge: shell?.todayUnread || 0, onClick: () => shell?.openNotifications?.() },
      { id: 'more', label: 'More', icon: 'DotsHorizontal', menu: [
        { id: 'settings', label: 'Settings', icon: 'Settings01', onSelect: () => shell?.go?.('settings') },
        { id: 'theme', label: `Theme: ${modeLabel(shell?.appearance?.mode)}, switch to ${String(modeLabel(nextMode)).toLowerCase()}`, icon: 'Sun', onSelect: () => shell?.saveAppearance?.({ theme: nextMode }) },
      ] },
    ],
  });
  const dateLine = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const counts = shell?.counts || {};
  /* The right column and Jobs moving wait for the leads and the projects both: a client's standing reads the two together. */
  const waiting = (loading && !leads.length) || (projectsLoading && !projects.length);
  const noLeads = error && !leads.length; const noProjects = projectsError && !projects.length;
  const facts = useMemo(() => (phone || waiting || noProjects ? [] : leads.filter(isClientLead).map(l => clientFacts(l, projects, posts))), [phone, waiting, noProjects, leads, projects, posts]);
  const owed = useMemo(() => (phone && !waiting && !noLeads && !noProjects ? moneyOwed(leads, projects).owed : null), [phone, waiting, noLeads, noProjects, leads, projects]);
  const recent = useMemo(() => recentRecords(leads, readRecent(), (l) => ['won', 'client'].includes(effectiveStage(l))), [leads]);
  /* The phone's one line of money comes whole, once both reads are in; owed is what the Invoices page calls Unpaid. */
  const moneyWaits = phone && ((!k && !analytics.error) || (waiting && !noLeads && !noProjects));
  const moneyLine = phone && k && (owed !== null || noLeads || noProjects) ? ` · ${money(k.income.value)} in this month${owed !== null ? ` · ${money(owed)} owed` : ''}` : '';
  const nextUp = <NextUpHome brief={phone} leads={leads} projects={projects} sets={sets} loading={loading} projectsLoading={projectsLoading} error={error} onRetry={onRetry} onPatchLead={onPatchLead} onPatchProject={onPatchProject} />;
  return (
    <PageShell className="aa-main aa-main--wide hm-shell">
      <ScrollArea wide className="hm-page">
        <p className="hm-line" aria-live="polite">{dateLine}{moneyWaits ? <SkeletonBlock width={232} height={14} className="hm-line-wait" /> : moneyLine}</p>
        <button type="button" className="hm-search" onClick={() => shell?.openCommand?.()}><Icon icon="SearchMd" size="var(--v-icon-md)" /><span>Search clients, leads, docs, tasks</span></button>
        <CronAlarm actionLabel="Open Notifications" onOpen={() => pushRel('/settings/notifications')} />
        {phone ? nextUp : (
          <div className="hm-cols">
            <div className="hm-main">
              {nextUp}
              {!noLeads && <JobsMoving facts={facts} loading={waiting} error={noProjects ? { title: COPY.error.projects.title, onRetry: onRetryProjects } : null} />}
            </div>
            <aside className="hm-side" aria-label="At a glance">
              <MoneyCard leads={leads} projects={projects} loading={waiting} failed={noLeads || noProjects} analytics={analytics} />
              {!noLeads && !noProjects && <MonthlyCard facts={facts} loading={waiting} />}
              {!noLeads && !noProjects && <SayHiCard facts={facts} loading={waiting} />}
              <DraftsCard />
            </aside>
          </div>
        )}
        {(loading || recent.length > 0) && (
          <section className="hm-recent" aria-label="Recent" data-card="recent">
            <h2 className="hm-h">Recent</h2>
            <ul className="hm-recent-row">
              {loading && !recent.length
                ? [0, 1, 2, 3].map(i => <li key={i} className="hm-recent-card" aria-hidden="true"><SkeletonBlock width={64} height={64} radius="var(--v-radius-lg)" /><SkeletonBlock width={72} height={36} /></li>)
                : recent.map(l => (
                  <li key={l._id}>
                    <button type="button" className="hm-recent-card" onClick={() => shell?.openRecord?.(l)} data-recent={l._id}>
                      <LogoTile src={logoOf(l)} name={l.business} size="md" />
                      <span className="hm-recent-name">{l.business}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )}
        {phone && <nav className="hm-all" aria-label="Everything">
          {HOME_GROUPS.map(g => (
            <section key={g.id} className="hm-group" aria-label={g.label || 'Settings'}>
              {g.label && <h2 className="hm-group-h">{g.label}</h2>}
              <ul className="v-flat hm-rows">
                {g.items.map(n => {
                  if (n.id === 'teamday' && billy && !billy.billy?.exists) return null; // a studio with no caller has no such row
                  const st = statusOf(n, counts, billy);
                  return (
                    <li key={n.id}>
                      <ListRow flat leading={<Icon icon={n.icon} size="var(--v-icon-md)" />} title={n.label} onClick={() => shell?.go?.(n.id)} className="hm-row" data-nav={n.id}
                        meta={n.badge && shell?.countsLoading ? <SkeletonBlock width={24} height={16} radius="var(--v-radius-pill)" /> : st ? <span className={`hm-count${st.late ? ' is-late' : ''}`}>{st.text}</span> : null} />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>}
        <BillyToday />
      </ScrollArea>
      <style>{hmStyles}{homeBlockStyles}{nextUpHomeStyles}{cronAlarmStyles}</style>
    </PageShell>
  );
}

const hmStyles = `
  /* A computer: what is due and the jobs on the left, the small blocks on the right. Under 1024 they stack, the small ones in pairs. */
  .hm-cols { display: flex; flex-direction: column; gap: var(--v-space-5); min-width: 0; }
  .hm-main { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  .hm-side { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: var(--v-space-4); align-items: start; min-width: 0; }
  @media (min-width: 1024px) {
    .hm-cols { display: grid; grid-template-columns: minmax(0, 1fr) clamp(300px, 36%, 380px); gap: var(--v-space-5); align-items: start; }
    .hm-side { grid-template-columns: minmax(0, 1fr); }
  }
  .hm-line { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .hm-line .hm-line-wait { display: inline-block; margin-left: var(--v-space-2); vertical-align: middle; }
  .hm-search { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-row, 52px); padding: 0 var(--v-space-4); border: 1px solid var(--v-border); border-radius: var(--v-radius-lg); background: var(--v-surface-1); color: var(--v-text-3); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-align: left; cursor: pointer; }
  .hm-search:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  @media (min-width: 768px) { .hm-search { display: none; } }
  .hm-h { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .hm-recent { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  /* The one sideways row on the page: it bleeds to the screen's edges so a card is cut at the edge and reads as a scroller. */
  .hm-recent-row { list-style: none; display: flex; gap: var(--v-space-3); margin: 0 calc(-1 * var(--lay-gutter, var(--v-space-4))); padding: 0 var(--lay-gutter, var(--v-space-4)); overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; scroll-snap-type: x proximity; }
  .hm-recent-row::-webkit-scrollbar { display: none; }
  .hm-recent-row > li { flex: 0 0 auto; scroll-snap-align: start; }
  .hm-recent-card { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-2); width: 88px; min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text); font: inherit; cursor: pointer; border-radius: var(--v-radius-lg); }
  .hm-recent-card:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .hm-recent-name { width: 100%; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); text-align: center; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .hm-all { display: flex; flex-direction: column; gap: var(--v-space-5); }
  .hm-group { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .hm-group-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .hm-rows { list-style: none; margin: 0; padding: 0; }
  .hm-row .v-lrow-lead { color: var(--v-text-2); }
  .hm-count { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .hm-count.is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
`;
