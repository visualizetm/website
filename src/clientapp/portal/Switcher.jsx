import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Popover, Sheet, SkeletonBlock } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor, luminance } from '../../shared/color';
import { Tile } from './parts';

/* The business switcher (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md): one button holding the current place's tile, its
 * name and an up and down chevron. On a computer it tops the side menu and opens a menu under it; under 1024 it is the top bar's
 * left and opens a bottom sheet with the same list. The list is All businesses (only when the Main portal exists, two or more shown
 * businesses) and then each shown business the door sent (account.businesses; never another), its waiting count and a check on
 * the current one. Escape or a tap outside closes it and focus goes back to the button. With one business it is plain text, no
 * button. In the side menu's rail it is the tile alone, named by its aria-label and title. Navigation only: nothing here writes.
 *
 * Test hooks: data-switcher="button" | "plain" | "menu", and data-biz="<id>" or "all" on each item. */
const S = COPY.clientApp.switcher;

/** The items: All businesses first (two or more businesses only), then the businesses in the door's order. With `multi` (the
 *  Main portal shows) All businesses needs no data, so it leads even before the Main read has landed (or when it failed), with
 *  the place she is on beside it: the menu is never empty and never a dead end. */
export function switcherItems(businesses = [], { multi = false, current = '', place = null } = {}) {
  const list = Array.isArray(businesses) ? businesses.filter(b => b && b.id) : [];
  const rows = list.map(b => ({ id: String(b.id), look: b.look || null, name: b.look?.short || 'Business', count: Number(b.needsCount) || 0 }));
  if (!multi && list.length < 2) return rows;
  if (!rows.length && current && current !== 'all' && place) rows.push({ id: String(current), look: place.look || null, name: place.name || 'Business', count: 0 });
  return [{ id: 'all', all: true, name: S.all, count: 0 }, ...rows];
}

/** The rail's tile: the same tile, but initials drawn by the stylesheet (::before from data-initials), so the button holds no text
 *  and its aria-label and title alone name it. A logo or All businesses' grid has no text to begin with. */
function RailTile({ place }) {
  const look = place?.look;
  if (place?.all || safeHref(look?.logo)) return <Tile look={look} all={!!place?.all} size={32} />;
  const hex = normalizeBrandColor(look?.color).hex;
  const light = hex ? luminance(hex) > 0.18 : false;
  return <span className={`pa-badge pa-badge--glyph${hex ? ' pa-mark--brand' : ''}${light ? ' is-light' : ''}`} data-initials={look?.initials || 'V'} style={{ '--pa-mark': '32px', ...(hex ? { '--pa-brand': hex } : {}) }} aria-hidden="true" />;
}

/** One list for both the menu and the sheet: role menu, each item a menuitemradio; the arrows, Home and End move focus. */
function SwitchList({ items, current, onPick, onTab }) {
  const listRef = useRef(null);
  const onKey = (e) => {
    const els = [...(listRef.current?.querySelectorAll('[role="menuitemradio"]') || [])];
    if (!els.length) return;
    const i = els.indexOf(document.activeElement);
    let to = -1;
    if (e.key === 'ArrowDown') to = i < 0 ? 0 : (i + 1) % els.length;
    else if (e.key === 'ArrowUp') to = i < 0 ? els.length - 1 : (i - 1 + els.length) % els.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = els.length - 1;
    else if (e.key === 'Tab' && onTab) { e.preventDefault(); onTab(); return; }
    if (to < 0) return;
    e.preventDefault();
    els[to].focus();
  };
  return (
    <ul ref={listRef} className="pa-switch-menu" role="menu" aria-label={S.menu} data-switcher="menu" onKeyDown={onKey}>
      {items.map(it => {
        const on = it.id === current;
        return (
          <li key={it.id} role="none">
            <button type="button" role="menuitemradio" aria-checked={on} tabIndex={on ? 0 : -1} data-biz={it.id} className={`pa-switch-item${on ? ' is-on' : ''}`}
              onClick={() => onPick(it)} aria-label={it.count > 0 ? S.waiting(it.name, it.count) : undefined} {...(on ? { 'data-autofocus': '' } : {})}>
              <Tile look={it.look} all={!!it.all} size={36} />
              <span className="pa-switch-iname">{it.name}</span>
              {it.count > 0 && <span className="pa-switch-n pa-num" aria-hidden="true">{it.count}</span>}
              <span className="pa-switch-check" aria-hidden="true">{on && <Icon icon="Check" size={18} />}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * @param {object} props
 * @param {{ all?: boolean, look?: object, name: string }} props.place the current place: All businesses, or a business's look and name
 * @param {Array} props.businesses account.businesses (only the shown ones, as the door sent them)
 * @param {string} props.current 'all' on the Main portal, else the business id
 * @param {boolean} props.multi the Main portal exists (two or more shown businesses): a button, else plain text
 * @param {'menu'|'sheet'} [props.mode='menu'] a menu under it (computer) or a bottom sheet (phone and tablet)
 * @param {boolean} [props.rail=false] the side menu's rail: the tile alone
 * @param {(path: string) => void} props.goApp
 * @param {() => void} [props.onOpen] told when it opens, so a Main read that has not landed can be asked again
 */
export default function Switcher({ place, businesses = [], current = '', multi = false, mode = 'menu', rail = false, waiting = false, goApp, onOpen, className = '' }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const items = switcherItems(businesses, { multi, current, place });
  const name = place?.name || '';
  const close = useCallback(() => { setOpen(false); btnRef.current?.focus?.({ preventScroll: true }); }, []);
  /* The menu (computer): Escape closes it and is never also Back (the portal's Escape on a focused screen reads defaultPrevented). */
  useEffect(() => {
    if (!open || mode !== 'menu') return undefined;
    const k = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [open, mode, close]);
  /* The menu takes focus on the current item (else the first) once it is placed. */
  useEffect(() => {
    if (!open || mode !== 'menu') return undefined;
    let n = 0; let t = 0;
    const tryFocus = () => {
      const el = document.querySelector('.pa-switch-pop [role="menuitemradio"][aria-checked="true"]') || document.querySelector('.pa-switch-pop [role="menuitemradio"]');
      if (el) el.focus({ preventScroll: true }); else if (n++ < 10) t = setTimeout(tryFocus, 16);
    };
    t = setTimeout(tryFocus, 0);
    return () => clearTimeout(t);
  }, [open, mode]);
  const pick = (it) => {
    if (it.id === current) { close(); return; }
    setOpen(false);
    goApp(it.all ? '/' : `/b/${it.id}`);
  };
  const tile = rail ? <RailTile place={place} /> : <Tile look={place?.look} all={!!place?.all} size={32} />;
  /* Nothing on this device knows the place yet: its room, and after half a second its shape (`waiting`). */
  if (!name) return <div className={`pa-switch pa-switch--plain ${className}`.trim()} data-switcher="waiting" aria-hidden="true">{waiting && <><SkeletonBlock width={32} height={32} radius={8} />{!rail && <SkeletonBlock width={128} height={16} />}</>}</div>;
  if (!multi) {
    return (
      <div className={`pa-switch pa-switch--plain ${className}`.trim()} data-switcher="plain" {...(rail ? { title: name } : {})}>
        {tile}<span className={rail ? 'v-sr-only' : 'pa-switch-name'}>{name}</span>
      </div>
    );
  }
  const list = <SwitchList items={items} current={current} onPick={pick} onTab={mode === 'menu' ? close : null} />;
  return (
    <>
      <button ref={btnRef} type="button" className={`pa-switch pa-switch-btn ${className}`.trim()} data-switcher="button" aria-haspopup={mode === 'sheet' ? 'dialog' : 'menu'} aria-expanded={open}
        onClick={() => { if (!open) onOpen?.(); setOpen(o => !o); }} {...(rail ? { 'aria-label': name, title: name } : {})}>
        {tile}
        {!rail && <><span className="pa-switch-name">{name}</span><Icon icon="ChevronSelectorVertical" size={16} className="pa-switch-chev" /></>}
      </button>
      {mode === 'menu'
        ? <Popover open={open} onClose={close} anchorRef={btnRef} align="start" width={280} className="pa-switch-pop">{list}</Popover>
        : <Sheet open={open} onClose={() => setOpen(false)} title={S.sheetTitle} className="pa-sheet pa-switch-sheet">{list}</Sheet>}
    </>
  );
}
