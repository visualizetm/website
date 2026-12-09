import { useMemo } from 'react';
import { PageShell, ScrollArea, ListRow, Menu, SkeletonBlock, EmptyState, ErrorState, useDelayedLoading, useRetry } from '../ui';
import { COPY } from '../shared/copy';
import { relativeTime } from '../shared/dates';
import { useShell, useTopBar } from '../shell/ShellContext';

/* Notifications (Less Clutter): the bell's page on a phone, a focused screen one level in from Home. Two groups, Today (what is due
 * or late now) and Earlier (the rest), flat rows with a dot on the unread ones, and Mark all read as the page's one action in the top
 * bar. A row opens what it is about; its menu keeps Snooze and Done. The items, the read state and every write are the shell's
 * (src/shell/notifications.js, the settings notifications document): this page only draws them. A computer keeps the side drawer. */
const SNOOZES = [['1h', 'In 1 hour'], ['tomorrow', 'Tomorrow 9am'], ['week', 'Next week']];
const NOW_GROUPS = ['overdue', 'today'];

export default function AdminNotifications({ loading = false }) {
  const shell = useShell();
  const n = shell?.notif || {};
  const all = n.items;
  const items = useMemo(() => (loading ? [] : all || []), [loading, all]);
  const readIds = n.readIds || new Set();
  const showSkel = useDelayedLoading(loading || !!n.loading);
  const [retry, retrying] = useRetry(n.onRetry);
  const unread = items.filter(i => !readIds.has(i.id)).length;
  useTopBar({ title: 'Notifications', actions: [{ id: 'read', label: 'Mark all read', icon: 'CheckDone01', disabled: !unread, onClick: () => n.markAll?.() }] });
  const groups = useMemo(() => [
    { id: 'today', label: 'Today', items: items.filter(i => NOW_GROUPS.includes(i.group)) },
    { id: 'earlier', label: 'Earlier', items: items.filter(i => !NOW_GROUPS.includes(i.group)) },
  ].filter(g => g.items.length), [items]);
  const E = COPY.empty['notifications.none'];
  const menuFor = (item) => {
    const canSnooze = item.kind === 'callback' || item.kind === 'meeting' || item.kind === 'calendly';
    return [
      ...(canSnooze ? SNOOZES.map(([id, label]) => ({ id: `s:${id}`, label: `Snooze: ${label}`, icon: 'Clock', onSelect: () => n.snooze?.(item, id) })) : []),
      ...(canSnooze ? ['divider'] : []),
      { id: 'done', label: 'Done', icon: 'Check', onSelect: () => n.done?.(item) },
    ];
  };
  let body;
  if (showSkel) body = <div className="nt-groups" aria-busy="true" aria-hidden="true">{[3, 1].map((reps, g) => <div key={g} className="nt-group"><p className="nt-h"><span className="v-skel" style={{ width: 64, height: 18 }} /></p><div className="v-flat">{Array.from({ length: reps }, () => [63, 63, 83]).flat().map((h, i) => <SkeletonBlock key={i} height={h} radius="var(--v-radius-md)" />)}</div></div>)}</div>;
  else if (n.error && !items.length) body = <ErrorState title={COPY.error.notifications.title} description={COPY.error.notifications.description} onRetry={retry} retrying={retrying} />;
  else if (!items.length) body = <EmptyState icon="Bell01" title={E.title} description={E.description} action={{ label: E.action, icon: 'PhoneCall01', onClick: () => shell?.go?.('calls') }} />;
  else body = (
    <div className="nt-groups" data-v-enter>
      {groups.map(g => (
        <section key={g.id} className="nt-group" aria-label={g.label}>
          <h2 className="nt-h">{g.label}</h2>
          <ul className="v-flat nt-list">
            {g.items.map(item => {
              const read = readIds.has(item.id);
              return (
                <li key={item.id}>
                  <ListRow flat chevron={false} className={`nt-row${read ? ' is-read' : ''}`} data-notif={item.id}
                    leading={<span className={`nt-dot${read ? '' : ' is-on'}`} role="img" aria-label={read ? 'Read' : 'Unread'} />}
                    title={item.title} subtitle={item.detail} meta={relativeTime(item.at)} onClick={() => n.open?.(item)}
                    trailing={<Menu label={`${item.title} actions`} items={menuFor(item)} />} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
  return (
    <PageShell className="aa-main aa-main--wide nt-shell">
      <ScrollArea wide className="nt-page">
        <p className="nt-count" aria-live="polite">{showSkel ? ' ' : items.length ? `${unread} unread of ${items.length}` : 'Nothing waiting'}</p>
        {body}
      </ScrollArea>
      <style>{ntStyles}</style>
    </PageShell>
  );
}

const ntStyles = `
  .nt-page { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .nt-count { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .nt-groups { display: flex; flex-direction: column; gap: var(--v-space-5); }
  .nt-groups[data-v-enter] { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .nt-groups[data-v-enter] { animation: none; } }
  .nt-group { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .nt-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .nt-list { list-style: none; margin: 0; padding: 0; }
  .nt-row .v-lrow-sub { white-space: normal; }
  .nt-row.is-read .v-lrow-title { font-weight: var(--v-weight-regular); color: var(--v-text-2); }
  .nt-dot { flex: 0 0 8px; width: 8px; height: 8px; border-radius: var(--v-radius-pill); background: transparent; }
  .nt-dot.is-on { background: var(--v-red-highlight); }
`;
