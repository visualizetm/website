/*
 * The walkthrough on screen (portal next, SPEC section 9; docs/portal-approved/phone/1c-Walk.png and walk-01 to walk-21). Everything
 * it says and knows comes from the context's `tour` (useTour.js); nothing here decides anything.
 *
 *   TourCard       Complete these steps, on Home above the next thing while there is a step left
 *   PracticeNext   the practice item as the next thing, only during See what needs you
 *   PracticeTask   its own screen, /task/practice-item: Got it
 *   TourBar        what to do now, over the page: the step, its line, the X, and Next step once it is done. It rings the control it
 *                  talks about and brings it into view. It stands back while a sheet is open or they are typing
 *   TourEnd        You're all set, /all-set
 *   PracticeTag    the grey Practice pill;  PracticeLine  "Practice, this won't be sent.", at the top of a practice sheet
 *   tourStyles     joins the portal's one style block. has-coach is the portal's own class while the bar shows (tour.active)
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, Card, ConfirmDialog, Icon, IconButton } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { moreLine } from '../../shared/portalNeeds';
import { needsHomeScreenForPush, standalone } from '../device';
import { usePortal, SegBar } from '../portal/parts';
import { HomeScreenRow } from '../portal/pageParts';
import { usePings } from '../portal/usePings';
import { PRACTICE, WORDS as T, selectorOf } from './practice.js';

export const PracticeTag = () => <span className="tw-tag">{T.tag}</span>;
export const PracticeLine = () => <p className="tw-pline" role="note">{T.wontSend}</p>;

/** Every step they have, what is done, and the one to do with its button. */
export function TourCard() {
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
export function PracticeNext() {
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
export function PracticeTask() {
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
      const foot = b && r.right > b.left && r.left < b.right ? b.top - 12 : window.innerHeight - 12;
      if (r.top < TOP || r.bottom > foot) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    };
    const timer = setInterval(look, 150);
    return () => clearInterval(timer);
  }, [selector, bar, where]);
}

/** The ring itself: whatever the selector finds, wherever it is drawn, and never under an open sheet. A tab of the bar takes it inside. */
const ringCss = (selector, tab) => `
  .pa-root:not(:has(${OPEN_SHEET})) :is(${selector}) { outline: 3px solid var(--v-text) !important; outline-offset: 3px !important; }
  ${tab ? `.pa-root:not(:has(${OPEN_SHEET})) .sh-tab:is(${selector}) { border-radius: 24px; outline-offset: -3px !important; }` : ''}`;

/** The bar. Next step takes no tap for its first moment: it lands where they were tapping. */
export function TourBar() {
  const { tour } = usePortal();
  const { pathname } = useLocation();
  const bar = useRef(null);
  const since = useRef(0);
  const selector = selectorOf(tour.ring);
  const say = T.step(tour.n, tour.of);
  useEffect(() => { since.current = performance.now(); }, [tour.learned, tour.step]);
  useInView(selector, bar, pathname);
  const next = () => { if (performance.now() - since.current >= 400) tour.next(); };
  return (
    <section className="tw-coach" ref={bar} aria-label={T.bar} data-tour="bar" data-step={tour.step} data-learned={tour.learned || undefined}>
      <div className="tw-top"><p className="tw-k pa-num" aria-hidden="true">{say}</p><IconButton icon="XClose" label={T.leave} onClick={tour.leave} data-action="tour-leave" /></div>
      <p className="tw-say" role="status" aria-live="polite" aria-atomic="true"><span className="v-sr-only">{say}. </span>{tour.line}</p>
      {tour.learned && <Button full className="tw-next" onClick={next} data-action="tour-next">{tour.last ? T.finish : T.next}</Button>}
      {selector && <style>{ringCss(selector, typeof tour.ring === 'object')}</style>}
    </section>
  );
}

/* Alerts on this phone: one tap turns them on. An iPhone in Safari cannot until the app is on its Home Screen, so there it says that. */
function AlertsRow({ ios }) {
  const { on, busy, toggle } = usePings({ say: 'toast' });
  const [open, setOpen] = useState(false);
  const id = useId();
  const text = <span className="pa-row-text"><span className="pa-row-title">{T.end.alerts}</span><span className="pa-row-line">{on ? T.end.on : T.end.off}</span></span>;
  const tile = <span className="pa-row-icon" aria-hidden="true"><Icon icon="Bell01" size={18} /></span>;
  if (on) return <li data-section="alerts"><div className="pa-row pa-trow" role="group" aria-label={`${T.end.alerts}, ${T.end.on}`}>{tile}{text}<Icon icon="Check" size={18} className="tw-on" aria-hidden="true" /></div></li>;
  return (
    <li data-section="alerts">
      <button type="button" className="pa-row pa-trow" onClick={ios ? () => setOpen(o => !o) : toggle} aria-disabled={busy || undefined} {...(ios ? { 'aria-expanded': open, 'aria-controls': id } : {})} data-action="pings">
        {tile}{text}<Icon icon={open ? 'ChevronDown' : 'ChevronRight'} size={18} className="pa-chev" aria-hidden="true" />
      </button>
      {ios && <p id={id} className="pa-line pa-a2hs" hidden={!open}>{open && COPY.clientApp.pages.pingsIos}</p>}
    </li>
  );
}

/** The last screen: two things that are worth doing now. A row whose thing cannot be done here, or is done, is not drawn. */
export function TourEnd() {
  const { goApp, inert, setTitle } = usePortal();
  const { supported } = usePings({ say: 'toast' });
  const head = useRef(null);
  const ios = !inert && needsHomeScreenForPush();
  const [home] = useState(() => !!inert || !standalone());
  const alerts = supported || ios;
  const n = (alerts ? 1 : 0) + (home ? 1 : 0);
  useEffect(() => { setTitle(T.end.bar); head.current?.focus({ preventScroll: true }); return () => setTitle(''); }, [setTitle]);
  return (
    <div className="pa-stack dn" data-page="all-set" data-tour="end">
      <div className="dn-h"><span className="dn-i" aria-hidden="true"><Icon icon="Check" size={30} /></span><h2 className="big-t" ref={head} tabIndex={-1}>{T.end.title}</h2><p className="lead">{n === 2 ? T.end.line : n ? T.end.one : T.end.none}</p></div>
      {n > 0 && <Card as="section" className="pa-sec" aria-label={T.end.now}><ul className="pa-list">{alerts && <AlertsRow ios={ios} />}{home && <HomeScreenRow />}</ul></Card>}
      <div className="stackb"><Button size="lg" full onClick={() => goApp('/', { replace: true })} data-action="tour-done">{T.end.done}</Button></div>
    </div>
  );
}

export const tourStyles = `
  /* The card of steps. */
  .pa-root .pa-sec.tw:not(.nx) { gap: var(--v-space-2); }
  .tw-h { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-wrap: balance; }
  .tw-prog { display: flex; align-items: center; gap: var(--v-space-3); margin: var(--v-space-2) 0 var(--v-space-1); }
  .tw-prog .pa-segbar { flex: 1 1 auto; }
  .tw-n { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); white-space: nowrap; }
  .tw-list { list-style: none; margin: 0; padding: 0; }
  .tw-row { display: flex; align-items: center; gap: var(--v-space-3); min-height: 48px; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); }
  .tw-row.is-now { min-height: 60px; color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .tw-row.is-done .tw-t { color: var(--v-text-3); }
  .tw-row .v-btn { flex: none; }
  .tw-t { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .tw-check { flex: none; width: 24px; height: 24px; box-sizing: border-box; border: 1.5px solid var(--v-border-strong); border-radius: 12px; display: inline-grid; place-items: center; }
  .tw-row.is-now .tw-check { border: 2px solid var(--v-red); }
  .tw-row.is-done .tw-check { border-color: transparent; background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pa-root .tw-skip { justify-self: start; }

  /* What says a thing is practice. */
  .tw-tag { flex: none; display: inline-flex; align-items: center; min-height: 24px; box-sizing: border-box; padding: 0 10px; border-radius: 12px; background: var(--v-surface-3); color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); white-space: nowrap; }
  .tw-pline { margin: 0 0 var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); text-align: center; }
  .tw-on { flex: none; color: var(--v-status-booked-text); }

  /* The bar: over the page, above the menu, or above a screen's own bar. */
  .tw-coach { position: fixed; z-index: var(--v-z-tabbar); left: var(--v-space-4); right: var(--v-space-4); bottom: calc(var(--v-inset-bottom) + 102px); max-width: 560px; margin: 0 auto; box-sizing: border-box; display: grid; gap: var(--v-space-1); padding: var(--v-space-1) var(--v-space-4) var(--v-space-4); border: 1px solid var(--v-border-strong); border-radius: 20px; background: var(--v-surface-3); color: var(--v-text); animation: tw-in var(--v-dur-base) var(--v-ease-out) both; }
  .pa-root.is-focused .tw-coach { bottom: max(calc(var(--v-inset-bottom) + 22px), calc(var(--pa-bar-h, 0px) + var(--v-space-2))); }
  @keyframes tw-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .tw-coach { animation: none; } }
  [data-v-motion='reduce'] .tw-coach { animation: none; }
  .tw-top { display: flex; align-items: center; justify-content: space-between; min-height: var(--v-tap); margin-right: -10px; }
  .tw-k { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .tw-say { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-wrap: pretty; overflow-wrap: anywhere; }
  .tw-coach .tw-next { margin-top: var(--v-space-3); }
  /* It stands back while a sheet asks for something, and while they type on the page. */
  .pa-root:has(${OPEN_SHEET}) .tw-coach, .pa-root:has(.pa-col :is(textarea, input:not([type='checkbox'], [type='radio'])):focus) .tw-coach { visibility: hidden; }
  /* Room under the page for it, and its messages at the top, where they cover neither it nor what it points at. */
  @media (max-width: 1023px) { .pa-root.has-coach .pa-col { padding-bottom: calc(var(--pa-clear) + 200px); } }
  .pa-root.has-coach .v-toasts { top: calc(var(--v-inset-top) + var(--v-space-4)); bottom: auto; }
  @media (min-width: 1024px) {
    .tw-coach { left: auto; right: var(--v-space-8); bottom: var(--v-space-8); width: 320px; margin: 0; }
    .pa-root.is-focused .tw-coach { bottom: max(var(--v-space-8), calc(var(--pa-bar-h, 0px) + var(--v-space-5))); }
  }
`;
