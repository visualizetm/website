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
import BillyToday from '../components/BillyToday';
import { useBillyDay } from '../lib/useTeam';
import { logoOf } from '../lib/clientLogo';
import { greetingOf } from '../lib/greeting';
import { readRecent, recentRecords } from '../lib/recents';
import { effectiveStage } from '../lib/booked';
import { isStalled } from '../lib/deal';

/* Home (Less Clutter). The first tab, and the page that replaced More: everything that is not a tab is one row here.
 *   the top bar   the greeting is the page's title; its two actions are the bell and a short menu (Settings, the theme)
 *   one line      the date, the money in this month and the money owed (the analytics read, cached)
 *   Next up       what is due (src/components/NextUpHome.jsx, every one of its laws)
 *   Recent        one sideways row: the records opened last on this device (src/lib/recents.js), each a logo tile and a name
 *   Everything    Pipeline, Clients, Studio, then Settings: an icon, a name, one count or status on the right (a late one in red),
 *                 52px rows separated by hairlines, no cards in cards. The rows come from HOME_GROUPS in src/shell/nav.js.
 * The reminders alarm (CronAlarm) keeps its place at the top: it draws nothing until the job is stale. */
const statusOf = (n, counts, billy) => {
  if (n.id === 'teamday') { const s = billy?.stats; return s && (s.calls || s.booked) ? { text: `${s.calls} ${s.calls === 1 ? 'call' : 'calls'}${s.booked ? `, ${s.booked} booked` : ''}`, late: false } : null; }
  const c = n.badge ? counts?.[n.badge] || 0 : 0;
  if (!c) return null;
  if (n.id === 'invoices') return { text: `${c} past due`, late: true };
  if (n.id === 'deals') return { text: `${c} quiet`, late: true };
  return { text: String(c), late: false };
};

export default function AdminHome({ leads = [], projects = [], sets = [], loading = false, projectsLoading = false, error = false, onRetry, onPatchLead, onPatchProject }) {
  const shell = useShell();
  const pushRel = usePushRel();
  const phone = useMediaQuery('(max-width: 767px)');
  const name = (shell?.profile?.name || 'Rob').split(' ')[0];
  const { data } = useAnalytics('month');
  const billy = useBillyDay('today').data;
  const k = data?.kpis;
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
  const deals = useMemo(() => { const inPlay = leads.filter(l => ['booked', 'deal'].includes(effectiveStage(l))); return { n: inPlay.length, quiet: inPlay.filter(isStalled).length }; }, [leads]);
  const recent = useMemo(() => recentRecords(leads, readRecent(), (l) => ['won', 'client'].includes(effectiveStage(l))), [leads]);
  return (
    <PageShell className="aa-main aa-main--wide hm-shell">
      <ScrollArea wide className="hm-page">
        <p className="hm-line" aria-live="polite">{dateLine}{k ? ` · ${money(k.income.value)} in this month · ${money(k.outstanding.value)} owed` : ''}</p>
        <button type="button" className="hm-search" onClick={() => shell?.openCommand?.()}><Icon icon="SearchMd" size="var(--v-icon-md)" /><span>Search clients, leads, docs, tasks</span></button>
        <CronAlarm actionLabel="Open Notifications" onOpen={() => pushRel('/settings/notifications')} />
        <NextUpHome brief={phone} leads={leads} projects={projects} sets={sets} loading={loading} projectsLoading={projectsLoading} error={error} onRetry={onRetry} onPatchLead={onPatchLead} onPatchProject={onPatchProject} />
        {/* A computer (Less Clutter): the page is a two way grid, Today's Next up wide on the left and a column of small cards on the
            right (Money, Deals in play, Drafts); Billy today, Recent and the list run under both. On a phone each card is a row of the list. */}
        {!phone && (
          <aside className="hm-side" aria-label="At a glance">
            <section className="hm-card" data-card="money" aria-label="Money">
              <h2 className="hm-card-h">Money</h2>
              {k ? <>
                <button type="button" className="hm-big" onClick={() => shell?.goPath?.('/invoices?chip=paid30')}>{money(k.income.value)}<span className="hm-big-sub">in this month</span></button>
                <button type="button" className={`hm-card-line${counts.pastDue ? ' is-late' : ''}`} onClick={() => shell?.goPath?.(counts.pastDue ? '/invoices?chip=past-due' : '/invoices')}>{money(k.outstanding.value)} owed{counts.pastDue ? `, ${counts.pastDue} past due` : ''}</button>
              </> : <><SkeletonBlock width={120} height={36} /><SkeletonBlock width={160} height={20} /></>}
            </section>
            <section className="hm-card" data-card="deals" aria-label="Deals in play">
              <h2 className="hm-card-h">Deals in play</h2>
              <button type="button" className="hm-big" onClick={() => shell?.go?.('deals')}>{deals.n}<span className="hm-big-sub">{deals.n === 1 ? 'deal' : 'deals'}</span></button>
              <span className={`hm-card-line${deals.quiet ? ' is-late' : ''}`}>{deals.quiet ? `${deals.quiet} quiet` : 'None quiet'}</span>
            </section>
            <DraftsCard />
          </aside>
        )}
        {/* Billy today runs the full width under the grid: its states keep one height only at the width it was drawn for. */}
        {!phone && <BillyToday />}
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
        <nav className="hm-all" aria-label="Everything">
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
        </nav>
      </ScrollArea>
      <style>{hmStyles}{nextUpHomeStyles}{cronAlarmStyles}</style>
    </PageShell>
  );
}

const hmStyles = `
  .hm-page { --v-content-w-wide: 1160px; }
  /* A computer: Next up wide on the left, the small cards on the right; the line, Recent and the list span both. */
  @media (min-width: 1024px) {
    .hm-page .lay-content, .hm-page.lay-scroll > .lay-content { display: grid; grid-template-columns: minmax(0, 1fr) 320px; column-gap: var(--v-space-6); row-gap: var(--v-space-5); align-items: start; }
    .hm-page .lay-content > * { grid-column: 1 / -1; }
    .hm-page .lay-content > .nh { grid-column: 1; grid-row: span 2; }
    .hm-page .lay-content > .hm-side { grid-column: 2; }
  }
  .hm-side { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  .hm-card { display: flex; flex-direction: column; gap: var(--v-space-1); padding: var(--v-space-4); border: 1px solid var(--v-border); border-radius: var(--v-radius-lg); background: var(--v-surface-1); }
  .hm-card-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .hm-big { display: inline-flex; align-items: baseline; gap: var(--v-space-2); min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text); font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums; cursor: pointer; text-align: left; }
  .hm-big-sub { font-family: var(--v-font-body); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); letter-spacing: 0; font-weight: var(--v-weight-regular); color: var(--v-text-2); }
  .hm-card-line { align-self: flex-start; min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; display: inline-flex; align-items: center; }
  button.hm-card-line { cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .hm-card-line.is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .hm-big:focus-visible, .hm-card-line:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .hm-line { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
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
  .hm-recent-name { width: 100%; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); text-align: center; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .hm-all { display: flex; flex-direction: column; gap: var(--v-space-5); }
  .hm-group { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .hm-group-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .hm-rows { list-style: none; margin: 0; padding: 0; }
  .hm-row .v-lrow-lead { color: var(--v-text-2); }
  .hm-count { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .hm-count.is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
`;
