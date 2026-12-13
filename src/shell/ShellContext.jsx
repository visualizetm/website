import { createContext, useContext, useEffect, useRef } from 'react';
/**
 * Shell context: what the shell exposes to screens.
 *   useShell()  -> { go(navId, preset?), openRecord, openCommand, openNotifications, newLead, newClient, setTopBar, events, calendly }
 *   preset: Leads accepts { status: [...callStatus ids], prio: [...], industry }, Call Console accepts { status: [...], prio: [...] }
 *   useTopBar({ title, back })  -> sets the top bar title and back button while mounted
 *
 * A screen with a detail view calls:
 *   useTopBar(sel ? { title: sel.business, back } : null);
 * Passing null (or unmounting) restores the nav label and hides the back button. Passing undefined touches nothing: a
 * list screen whose record is open passes undefined so its own null never overwrites the record's registration (both
 * mount in one commit on a cold open, and the child's effect runs first).
 */
export const ShellCtx = createContext(null);
export const useShell = () => useContext(ShellCtx);

export function useTopBar(spec) {
  const shell = useShell();
  const ref = useRef(spec);
  ref.current = spec;
  const title = spec?.title ?? null;
  const hasBack = !!spec?.back;
  /* actions: [{ id, label, icon, onClick, disabled, badge }] or a menu, { id, label, icon, menu: [...] }: the page's own controls at the right of the top bar, at most two (Less Clutter). Compared by id and state so a screen can pass a fresh array each render. */
  const actions = spec?.actions || null;
  const actionKey = actions ? actions.map(a => `${a.id}:${a.disabled ? 1 : 0}:${a.badge || 0}:${a.menu ? a.menu.map(m => (m === 'divider' ? '-' : `${m.id}${m.disabled ? '!' : ''}${m.label}`)).join(',') : ''}`).join('|') : '';
  /* undefined: register nothing, but release a registration this same hook made before (a screen that owned the bar in a
     session mode and now stands down lets the nav label return; one that never registered leaves a child's bar alone). */
  const skip = spec === undefined;
  const mine = useRef(false);
  useEffect(() => {
    if (!shell) return undefined;
    if (skip) { if (mine.current) { mine.current = false; shell.setTopBar(null); } return undefined; }
    mine.current = !(title == null && !hasBack && !actions);
    /* The handlers read the screen's latest render (a menu action's items too), so a fresh array each render costs nothing. */
    const now = (id) => ref.current?.actions?.find(x => x.id === id);
    const live = actions ? actions.map(a => ({ ...a, onClick: () => now(a.id)?.onClick?.(), ...(a.menu ? { menu: a.menu.map((m, i) => (m === 'divider' ? m : { ...m, onSelect: () => now(a.id)?.menu?.[i]?.onSelect?.() })) } : {}) })) : null;
    shell.setTopBar(title == null && !hasBack && !live ? null : { title, back: hasBack ? () => ref.current?.back?.() : null, actions: live });
    return () => shell.setTopBar(null);
  }, [shell, title, hasBack, actionKey, skip]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* The overview strip's numbers while a page is on screen (the Calendar job: the Calendar's chips follow what it shows). Pass
   { meetings: { count, next, when }, dueToday, overdue } (a null count hides that chip); unmounting gives the strip back. */
export function useOverview(spec) {
  const shell = useShell();
  const key = spec ? `${spec.meetings?.count}|${spec.meetings?.next}|${spec.meetings?.when}|${spec.dueToday}|${spec.overdue}` : '';
  const ref = useRef(spec); ref.current = spec;
  useEffect(() => {
    if (!shell?.setOverview) return undefined;
    shell.setOverview(ref.current || null);
    return undefined;
  }, [shell, key]);
  useEffect(() => () => shell?.setOverview?.(null), [shell]);
}
