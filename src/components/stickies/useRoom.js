import { useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { roomOf } from '../../lib/stickies';

/* The room notes have on this screen (desktop job, part 6), measured, never assumed: from under the top bar (and the offline line) to
 * the bottom of the window, and on a phone to the top of whatever is fixed there, the tab bar with its +, a record's or an editor's
 * own button bar, or a save chip. Read again when the window, the top bar or the page changes. `page` is where the page starts, right
 * of the sidebar. Null until it is measured, so nothing is ever drawn in the wrong place first. */
const BARS = '.sh-tabs:not(.is-hidden) .sh-tabs-row, .sh-col .lay-footbar, .sh-col .sb-bar.is-open, .sh-col .dc-bar.is-phone';
const same = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.page === b.page;

function measure(phone) {
  const main = document.querySelector('.sh-content');
  if (!main || document.querySelector('.lay-root[data-v-recede]')) return null; // the page is leaning back behind a sheet: read again when it is up
  const width = document.documentElement.clientWidth; const height = window.innerHeight;
  let bottom = height;
  if (phone) {
    for (const el of document.querySelectorAll(BARS)) {
      const r = el.getBoundingClientRect();
      if (r.height > 4 && r.top > height / 2 && r.top < bottom) bottom = r.top;
    }
  }
  const top = Math.max(0, main.getBoundingClientRect().top);
  return { ...roomOf({ width, height, top: Math.round(top), bottom: Math.round(bottom), ...(phone ? { margin: 8 } : {}) }), page: Math.round(document.querySelector('.sh-col')?.getBoundingClientRect().left || 0) };
}

export default function useRoom(phone, on) {
  const [room, setRoom] = useState(null);
  const { pathname, search } = useLocation();
  useLayoutEffect(() => {
    if (!on) return undefined;
    let due = 0;
    const now = () => { due = 0; const next = measure(phone); if (next) setRoom(was => (same(was, next) ? was : next)); };
    /* At most one reading every 200ms while a page is filling in: a note on the screen costs a page nothing. */
    const soon = () => { if (!due) due = setTimeout(now, 200); };
    now(); soon();
    const watch = new ResizeObserver(now);
    document.querySelectorAll('.sh-top, .sh-offline, .sh-side').forEach(el => watch.observe(el));
    const col = document.querySelector('.sh-col');
    const bars = phone && col ? new MutationObserver(soon) : null;
    bars?.observe(col, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    bars?.observe(col.parentElement, { attributes: true, attributeFilter: ['data-v-recede'] });
    window.addEventListener('resize', now);
    return () => { clearTimeout(due); watch.disconnect(); bars?.disconnect(); window.removeEventListener('resize', now); };
  }, [phone, on, pathname, search]);
  return on ? room : null;
}
