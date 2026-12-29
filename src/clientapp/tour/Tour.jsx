/*
 * The walkthrough on screen (portal next, SPEC section 9; docs/portal-approved/phone/1c-Walk.png and walk-01 to walk-21). Everything
 * it says and knows comes from the context's `tour` (useTour.js); nothing here decides anything. The last screen is TourEnd.jsx, a
 * file of its own, so the app's first open does not wait for it.
 *
 *   TourCard       Complete these steps, on Home above the next thing while there is a step left
 *   PracticeNext   the practice item as the next thing, only during See what needs you
 *   PracticeTask   its own screen, /task/practice-item: Got it
 *   TourBar        what to do now, over the page: the step, its line, the X, and Next step once it is done. It rings the control it
 *                  talks about and brings it into view. It stands back while a sheet is open or they are typing
 *   (PracticeTag, the grey Practice pill, and PracticeLine, over a practice sheet's button, are in portal/parts.jsx: other pages draw them)
 *   its look       the styles of all of it, under the portal's own. has-coach is the portal's class while the bar shows (tour.active)
 *
 * PortalApp draws each of these as <Tour part="card" /> (card, next, task, bar, look). Only a client who still has the walkthrough
 * loads this file, and Home waits for it then, so the card is there from the first draw; everyone else opens without it.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, Card, ConfirmDialog, Icon, IconButton } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { moreLine } from '../../shared/portalNeeds';
import { usePortal, SegBar, PracticeTag } from '../portal/parts';
import { PRACTICE, WORDS as T, selectorOf } from './practice.js';

/** Every step they have, what is done, and the one to do with its button. */
function TourCard() {
  const { tour } = usePortal();
  const [asking, setAsking] = useState(false);
  const id = useId();
  const { rows, doneN, of } = tour;
  return (
    <Card as="section" className="pa-sec tw" aria-labelledby={id} data-tour="card">
      <h2 className="tw-h" id={id}>{T.title}</h2>
      <p className="pa-line">{T.line}</p>
      <div className="tw-prog">
        <SegBar segments={rows.map((r, i) => ({ id: r.id, state: i < doneN ? 'done' : 'next' }))} />
        <span className="tw-n pa-num">{T.count(doneN, of)}</span>
      </div>
      <ol className="tw-list">
        {rows.map(r => (
          <li key={r.id} className={`tw-row${r.done ? ' is-done' : ''}${r.now ? ' is-now' : ''}`} data-step={r.id} aria-current={r.now ? 'step' : undefined}>
            <span className="tw-check" aria-hidden="true">{r.done && <Icon icon="Check" size={14} />}</span>
            <span className="tw-t">{r.title}{r.done && <span className="v-sr-only">, {T.done}</span>}</span>
            {r.now && <Button onClick={() => tour.start(r.id)} data-action="tour-start" aria-label={`${tour.started ? T.again : T.start}: ${r.title}`}>{tour.started ? T.again : T.start}</Button>}
          </li>
        ))}
      </ol>
      <button type="button" className="qlink tw-skip" onClick={() => setAsking(true)} data-action="tour-skip"><span>{T.skip.open}</span></button>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={async () => { await tour.skip(); setAsking(false); }} title={T.skip.title} body={T.skip.line} confirmLabel={T.skip.yes} cancelLabel={T.skip.no} className="pa-dialog" />
    </Card>
  );
}

/** The practice item where the next thing stands, with the way to their real ones under it. */
function PracticeNext() {
  const { goApp, go, needs } = usePortal();
  const more = moreLine((needs || []).length);
  const id = useId();
  return (
    <Card as="section" className="pa-sec pa-hero nx" style={{ padding: 'var(--v-space-5) var(--v-space-4) var(--v-space-2)' }} aria-labelledby={id} data-section="next" data-tour="item">
      <div className="nx-top"><span className="pa-ftile" aria-hidden="true"><Icon icon="Star01" size={18} /></span><p className="nx-k">{COPY.clientApp.now.nextForYou}</p><PracticeTag /></div>
      <div className="nx-b"><h2 className="nx-t" id={id}>{T.item.title}</h2><p className="pa-line">{T.item.line}</p></div>
      <Button size="lg" full className="tw-open" onClick={() => goApp(`/task/${PRACTICE.item}`, { tour: 'needs' })} data-action="tour-open">{T.item.open}</Button>
      {more ? (
        <button type="button" className="pa-row nx-more" onClick={() => go('/needs')} data-portal="more">
          <span className="pa-row-text"><span className="pa-row-title">{more}</span></span><Icon icon="ChevronRight" size="var(--v-icon-md)" className="pa-chev" />
        </button>
      ) : <span className="nx-pad" aria-hidden="true" />}
    </Card>
  );
}

/** What one looks like when it opens: what I need, why, and one button. */
function PracticeTask() {
  const { tour, setTitle } = usePortal();
  useEffect(() => { setTitle(T.page.title); return () => setTitle(''); }, [setTitle]);
  return (
    <div className="pa-stack" data-page="task" data-task={PRACTICE.item} data-tour="page">
      <div className="ap-h"><h2 className="big-t">{T.page.heading}</h2><p className="lead">{T.page.line}</p></div>
      <div className="stackb"><Button size="lg" full className="tw-got" onClick={tour.got} data-action="tour-got">{T.page.got}</Button></div>
    </div>
  );
}

const OPEN_SHEET = '.v-sheet-back, .v-modal-back';
const stays = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) if (window.getComputedStyle(n).position === 'fixed') return true; return false; };
const TOP = 72; // under the bar at the top of the screen
/** Bring the ringed control into view, once, and only when it is off the screen or under the bar. It may still be on its way (a page
 *  that is loading, a sheet that is closing), so it is looked for a while. */
function useInView(selector, bar, where) {
  useEffect(() => {
    if (!selector) return undefined;
    let left = 60;
    const look = () => {
      left -= 1;
      if (left < 0) { clearInterval(timer); return; }
      if (document.querySelector(OPEN_SHEET)) return;
      const el = [...document.querySelectorAll(selector)].find(e => e.getClientRects().length > 0);
      if (!el) return;
      clearInterval(timer);
      if (stays(el)) return;
      const r = el.getBoundingClientRect(); const b = bar.current?.getBoundingClientRect();
      const meets = (x, gap = 0) => !!x && r.right > x.left && r.left < x.right && r.bottom > x.top - gap && r.top < x.bottom;
      const under = meets(b, 12) || meets(document.querySelector('.sh-tabs-row')?.getBoundingClientRect()); // the menu on a phone, off the screen when there is none
      if (r.top < TOP || r.bottom > window.innerHeight || under) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    };
    const timer = setInterval(look, 150);
    return () => clearInterval(timer);
  }, [selector, bar, where]);
}

/** The ring itself: whatever the selector finds, wherever it is drawn, and never under an open sheet. A tab of the bar takes it inside,
 *  and the small box of a task is a little rounder under it. */
const ringCss = (selector, tab) => `
  .pa-root:not(:has(${OPEN_SHEET})) :is(${selector}) { outline: 3px solid var(--v-text) !important; outline-offset: 3px !important; }
  .pa-root:not(:has(${OPEN_SHEET})) .pa-task-box:is(${selector}) { border-radius: 8px; }
  ${tab ? `.pa-root:not(:has(${OPEN_SHEET})) .sh-tab:is(${selector}) { border-radius: 24px; outline-offset: -3px !important; }` : ''}`;

/** The bar. Next step takes no tap for its first moment: it lands where they were tapping. */
function TourBar() {
  const { tour } = usePortal();
  const { pathname } = useLocation();
  const bar = useRef(null);
  const since = useRef(0);
  const selector = selectorOf(tour.ring);
  const say = T.step(tour.n, tour.of);
  useEffect(() => { since.current = performance.now(); }, [tour.learned, tour.step]);
  useInView(selector, bar, pathname);
  /* A screen reader only says a line that changes in a status that was already there, so this one is there from the card on, and empty. */
  const words = tour.active ? `${say}. ${tour.line}` : '';
  const [said, setSaid] = useState('');
  useEffect(() => { const t = setTimeout(() => setSaid(words), 100); return () => clearTimeout(t); }, [words]);
  /* The control they pressed went with its step: the focus goes to the page, where the next one is. */
  useEffect(() => { if (words && (!document.activeElement || document.activeElement === document.body)) document.querySelector('.pa-main')?.focus({ preventScroll: true }); }, [words]);
  const next = () => { if (performance.now() - since.current >= 400) tour.next(); };
  return (
    <>
      <p className="v-sr-only" style={{ position: 'fixed', top: 0 }} role="status" aria-live="polite" aria-atomic="true">{said}</p>
      {tour.active && (
        <section className="tw-coach" ref={bar} aria-label={T.bar} data-tour="bar" data-step={tour.step} data-learned={tour.learned || undefined}>
          <div className="tw-top"><p className="tw-k">{say}</p><IconButton icon="XClose" label={T.leave} onClick={tour.leave} data-action="tour-leave" /></div>
          <p className="tw-say">{tour.line}</p>
          {tour.learned && <Button full className="tw-next" onClick={next} data-action="tour-next">{tour.last ? T.finish : T.next}</Button>}
          {selector && <style>{ringCss(selector, typeof tour.ring === 'object')}</style>}
        </section>
      )}
    </>
  );
}

const tourStyles = `
  /* The card of steps. */
  .pa-root .pa-sec.tw:not(.nx) { gap: var(--v-space-2); }
  .tw-h { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-wrap: balance; }
  .tw-prog { display: flex; align-items: center; gap: var(--v-space-3); margin: var(--v-space-2) 0 var(--v-space-1); }
  .tw-prog .pa-segbar { flex: 1 1 auto; }
  .tw-n { font-size: var(--v-text-sm); line-height: var(--v-lh-md); color: var(--v-text-2); white-space: nowrap; }
  .tw-list { list-style: none; margin: 0; padding: 0; }
  .tw-row { display: flex; align-items: center; gap: var(--v-space-3); min-height: 48px; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); }
  .tw-row.is-now { min-height: 60px; color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .tw-row.is-done .tw-t { color: var(--v-text-3); }
  .tw-row .v-btn { flex: none; }
  .tw-t { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .tw-check { flex: none; width: 24px; height: 24px; box-sizing: border-box; border: 1.5px solid var(--v-border-strong); border-radius: 12px; display: inline-grid; place-items: center; }
  .tw-row.is-now .tw-check { border: 2px solid var(--pa-accent, var(--v-red)); }
  .tw-row.is-done .tw-check { border-color: transparent; background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }

  /* What says a thing is practice. */
  .tw-tag { flex: none; display: inline-flex; align-items: center; min-height: 24px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; background: var(--v-surface-3); color: var(--v-text-2); font-size: var(--v-text-xs); font-weight: var(--v-weight-semibold); white-space: nowrap; }
  .tw-pline { margin: 0 0 var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); text-align: center; }
  .v-sheet-foot:has(> .tw-pline) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; } /* over its button, not beside it */
  .tw-on { flex: none; color: var(--v-status-booked-text); }

  /* The bar: over the page, above the menu, or above a screen's own bar. */
  .tw-coach { position: fixed; z-index: var(--v-z-tabbar); left: var(--v-space-4); right: var(--v-space-4); bottom: calc(var(--v-inset-bottom) + 102px); max-width: 560px; margin: 0 auto; box-sizing: border-box; display: grid; gap: var(--v-space-1); padding: var(--v-space-1) var(--v-space-4) var(--v-space-4); border: 1px solid var(--v-border-strong); border-radius: 20px; background: var(--v-surface-3); color: var(--v-text); animation: tw-in var(--v-dur-base) var(--v-ease-out) both; }
  .pa-root.is-focused .tw-coach { bottom: max(calc(var(--v-inset-bottom) + 22px), calc(var(--pa-bar-h, 0px) + 7px)); }
  @keyframes tw-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .tw-coach { animation: none; } }
  [data-v-motion='reduce'] .tw-coach { animation: none; }
  .tw-top { display: flex; align-items: center; justify-content: space-between; min-height: var(--v-tap); margin-right: -10px; }
  .tw-k { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .tw-say { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-wrap: pretty; overflow-wrap: anywhere; }
  .tw-coach .tw-next { margin-top: var(--v-space-3); }
  /* It stands back while a sheet asks for something, and while they type on the page. */
  .pa-root:has(${OPEN_SHEET}) .tw-coach, .pa-root:has(.pa-col :is(textarea, input:not([type='checkbox'], [type='radio'])):focus) .tw-coach { visibility: hidden; }
  /* Room under the page for it, and its messages at the top, where they cover neither it nor what it points at. */
  @media (max-width: 1023px) {
    .pa-root.has-coach .pa-col { padding-bottom: calc(var(--pa-clear) + 200px); }
    .pa-root.is-focused.has-coach .pa-col { padding-bottom: calc(var(--v-inset-bottom) + var(--pa-bar-h, 0px) + 210px); } /* no menu there: the bar sits lower */
  }
  .pa-root.has-coach .v-toasts { top: calc(var(--v-inset-top) + var(--v-space-4)); bottom: auto; }
  @media (min-width: 1024px) {
    .tw-coach { left: auto; right: var(--v-space-8); bottom: var(--v-space-8); width: 320px; margin: 0; }
    .tw-coach[data-step='switch'] { width: 360px; } /* its reason is the longest line: two lines, not three */
    .pa-root.is-focused .tw-coach { bottom: max(var(--v-space-8), calc(var(--pa-bar-h, 0px) + var(--v-space-5))); }
  }
`;

const PARTS = { card: TourCard, next: PracticeNext, task: PracticeTask, bar: TourBar, look: () => <style>{tourStyles}</style> };
export default function Tour({ part }) { const Part = PARTS[part]; return <Part />; }
