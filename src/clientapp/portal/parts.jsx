import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Avatar, Button, Card, ErrorBoundary, Icon, iconFor, SkeletonBlock } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor, luminance } from '../../shared/color';
import { initialsOf, splitMoney } from '../../lib/portalApp';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { SHAPES } from '../skelShapes';

/* The portal app's shared pieces (portal revamp): the context every screen reads, the client mark, the section card, the
 * skeletons. Kit pieces only (src/ui), --v-* tokens only (portal.styles.js). */
export const PortalCtx = createContext(null);
export const usePortal = () => useContext(PortalCtx);
/** A card block's own words (portal builder): { ref, title, text }. The module's main section (its `mod`) reads them in place of
 *  its own title, the words under its heading; a section with no `mod` keeps its own title. */
export const OverrideCtx = createContext(null);
/** One primary per screen (portal UX fixes): a card block draws its filled button only when its block owns the screen's primary
 *  (OverrideCtx's `primary`, set by Blocks); a tab screen outside a layout keeps its own. While the walkthrough has a button of its
 *  own to tap (its card, Next step), that is the one, on any page. */
export const usePrimary = () => { const ov = useContext(OverrideCtx); const app = usePortal(); return !app?.tour?.filled && (!ov || ov.primary !== false); };
/** The business primary for a button group on a business's colour (Join on Main, Needs you's verb): the brand only when white
 *  reads on it at 4.5:1 (brandPrimary), else nothing and the kit's own primary stands. */
export const bpStyle = (primary) => (primary ? { '--pa-bp': primary } : undefined);
/** A business's badge: its initials on its colour, the letters in ink or paper, whichever reads on it. */
export function BizBadge({ look, size = 40 }) {
  const hex = normalizeBrandColor(look?.color).hex;
  const light = hex ? luminance(hex) > 0.18 : false;
  const logo = safeHref(look?.logo);
  /* A logo sits contained in the badge on the business colour (portal UX fixes); without one, the initials. */
  if (logo) return <span className={`pa-badge pa-badge--logo img-fit img-fit--1x1 img-fit--contain${hex ? ' pa-mark--brand' : ''}`} style={{ '--pa-mark': `${size}px`, ...(hex ? { '--pa-brand': hex } : {}) }} aria-hidden="true"><img src={logo} alt="" width={size} height={size} loading="lazy" decoding="async" /></span>;
  return <span className={`pa-badge${hex ? ' pa-mark--brand' : ''}${light ? ' is-light' : ''}`} style={{ '--pa-mark': `${size}px`, ...(hex ? { '--pa-brand': hex } : {}) }} aria-hidden="true">{look?.initials || 'V'}</span>;
}

/** The client's mark: their logo through safeHref, else their initials on their first brand colour (the text in ink or paper,
 *  whichever reads on it), else the initials on the surface. */
export function ClientMark({ client, size = 44 }) {
  const logo = safeHref(client?.logoUrl);
  const hex = normalizeBrandColor(client?.brandHex).hex;
  if (logo) return <span className="pa-mark pa-mark--logo img-fit img-fit--1x1 img-fit--contain" style={{ '--pa-mark': `${size}px` }}><img src={logo} alt={`${client?.business || 'Your'} logo`} width={size} height={size} /></span>;
  const light = hex ? luminance(hex) > 0.18 : false;
  return <span className={`pa-mark${hex ? ' pa-mark--brand' : ''}${light ? ' is-light' : ''}`} style={{ '--pa-mark': `${size}px`, ...(hex ? { '--pa-brand': hex } : {}) }} aria-hidden="true">{initialsOf(client?.business)}</span>;
}

/** A card's one action (portal revamp 2): a round 36px arrow at its header's right in a 44px target, opening the card's page.
 *  A button (onClick) or a link (href); its label names where it goes. */
export function CardArrow({ onClick, href, label }) {
  const inner = <span className="pa-arrow-dot" aria-hidden="true"><Icon icon="ArrowRight" size={18} /></span>;
  if (href) return <a className="pa-arrow" href={href} aria-label={label} title={label} data-card-arrow="true">{inner}</a>;
  return <button type="button" className="pa-arrow" onClick={onClick} aria-label={label} title={label} data-card-arrow="true">{inner}</button>;
}

/** A business's tile: its logo, else its initials on its colour; `all` is All businesses' 2x2 grid. */
export function Tile({ look, all = false, size = 32 }) {
  if (all) return <span className="pa-badge pa-tile-all" style={{ '--pa-mark': `${size}px` }} aria-hidden="true"><Icon icon="Grid01" size={size > 30 ? 18 : 16} /></span>;
  return <BizBadge look={look} size={size} />;
}

/** The segmented progress: one segment per stage ({ state: 'done' | 'now' | 'next' }), done in the accent, the current one 40
 *  percent filled. Decorative: the caller says the same in words. */
export function SegBar({ segments = [], className = '' }) {
  return <ol className={`pa-segbar ${className}`.trim()} aria-hidden="true">{segments.map((s, i) => <li key={s.id || i} className={`pa-segbar-i is-${s.state}`}><span className="pa-segbar-f" /></li>)}</ol>;
}

/** An amount at its big size: the dollars, then the cents small and dimmed ($1,250.00). */
export function BigMoney({ text, className = '', ...rest }) {
  const { whole, cents } = splitMoney(text);
  return <p className={`pa-money ${className}`.trim()} {...rest}>{whole}{cents && <span className="pa-money-c">{cents}</span>}</p>;
}

/** An empty state: a small icon tile and one line, centred. */
export function EmptyLine({ icon, line, action = null, className = '' }) {
  return <div className={`pa-empty ${className}`.trim()} data-empty="true"><span className="pa-empty-i" aria-hidden="true"><Icon icon={icon} size={20} /></span><p className="pa-empty-t">{line}</p>{action}</div>;
}

/** A section: one card with its heading (h2, named for the landmark), an optional count and, with `open`, the card's one arrow. */
export function Section({ id, title, count, children, className = '', action = null, mod = null, open = null, openLabel = '' }) {
  const ov = useContext(OverrideCtx);
  const mine = ov && mod && [].concat(mod).includes(ov.ref) ? ov : null;
  const heading = mine?.title || title;
  return (
    <Card as="section" className={`pa-sec ${className}`.trim()} aria-labelledby={`pa-${id}-h`} data-section={id}>
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id={`pa-${id}-h`}>{heading}</h2>
        {count > 0 && <span className="pa-count" aria-label={`${count} waiting`}>{count}</span>}
        {action}
        {open && <CardArrow onClick={typeof open === 'function' ? open : undefined} href={typeof open === 'string' ? open : undefined} label={openLabel || `Open ${heading}`} />}
      </div>
      {mine?.text && <p className="pa-line pa-pre">{mine.text}</p>}
      {children}
    </Card>
  );
}

/** A row that is one real control: a link (external, opens a new tab) or a button, 44px tall, label and line. */
export function RowLink({ href, onClick, icon, title, line, trailing, className = '', external = true, ...rest }) {
  const inner = (
    <>
      {icon && <span className="pa-row-icon" aria-hidden="true"><Icon icon={icon} size="var(--v-icon-md)" /></span>}
      <span className="pa-row-text"><span className="pa-row-title">{title}</span>{line && <span className="pa-row-line">{line}</span>}</span>
      {trailing}
    </>
  );
  const safe = href ? safeHref(href) : '';
  if (safe) return <a className={`pa-row ${className}`.trim()} href={safe} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})} {...rest}>{inner}</a>;
  if (onClick) return <button type="button" className={`pa-row ${className}`.trim()} onClick={onClick} {...rest}>{inner}</button>;
  return <div className={`pa-row pa-row--static ${className}`.trim()} {...rest}>{inner}</div>;
}

/** One part of a page that did not load, in its own place, with its own way to try again. `more` is the link its head always has. */
export function PartFailed({ title = '', more = null, onRetry }) {
  const { reload } = usePortal();
  return (
    <Card as="section" className="pa-sec" aria-label={title || COPY.clientApp.now.partFailed} data-part-failed="true">
      {title && <div className="pa-sec-head"><h2 className="pa-sec-h">{title}</h2>{more}</div>}
      <p className="pa-line" role="status">{COPY.clientApp.now.partFailed}</p>
      <div className="pa-actions"><Button variant="secondary" onClick={() => { onRetry?.(); reload(); }}>{COPY.clientApp.now.tryAgain}</Button></div>
    </Card>
  );
}

/** One card on its own feet: if it breaks, it alone says so and the rest of the page stays (SPEC section 8). Try again asks the door
 *  again, and any new answer draws the card anew. */
function Broken({ title, more, reset }) {
  const { door } = usePortal();
  const on = useRef(door);
  useEffect(() => { if (on.current !== door) reset(); }, [door, reset]);
  return <PartFailed title={title} more={more} />;
}
export const Part = ({ title = '', more = null, children }) => <ErrorBoundary label={title || 'a part of the page'} fallback={(_, reset) => <Broken title={title} more={more} reset={reset} />}>{children}</ErrorBoundary>;

/** A page's own shape while it loads (src/clientapp/skelShapes.js: home, posts or rows), and after five seconds the line that says why
 *  it takes long. The page's first markup draws the same boxes before the app is here, so nothing moves when this takes over. */
const draw = (n, i) => (!n.as ? <SkeletonBlock key={i} width={n.w} height={n.h} radius={n.r} />
  : n.as === 'c' ? <Card key={i} className="sk-c" style={{ padding: 'var(--v-space-4)' }}>{n.kids.map(draw)}</Card>
    : <div key={i} className={`sk-${n.as}`}>{n.kids.map(draw)}</div>);
export function Skel({ shape = 'rows', slow = false, only = 0 }) {
  const boxes = SHAPES[shape] || SHAPES.rows;
  return (
    <div className="pa-stack" data-skeleton={shape}>
      <div className={`pa-skel sk sk--${shape}`} aria-busy="true" aria-label={COPY.clientApp.waits.loading} role="status">{(only ? boxes.slice(0, only) : boxes).map(draw)}</div>
      {slow && <p className="pa-line sk-slow" role="status">{COPY.clientApp.waits.slow}</p>}
    </div>
  );
}

/** A tab with nothing in it: the kit's EmptyState, one line, and one action when there is one. */
export const TabEmpty = ({ icon, title, action }) => <Card className="pa-sec" data-tab-empty="true"><EmptyLine icon={icon} line={title} action={action} /></Card>;

export const copyText = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };

/** Pull to refresh on a Home (portal fixes, M4): a touch that starts at the very top of the page and pulls down past 64px reloads;
 *  less springs back. Only a vertical pull from scroll position 0 counts, so a list's own scroll and a sideways swipe are untouched.
 *  Its visible equivalent is the reload the app does on every open. Returns how far the page is pulled, for the indicator. */
export const PULL_COMMIT = 64;
export function usePullRefresh(enabled, onRefresh) {
  const [pull, setPull] = useState(0);
  const live = useRef(onRefresh); live.current = onRefresh;
  useEffect(() => {
    if (!enabled) return undefined;
    let g = null;
    const start = (e) => { if (e.touches.length !== 1 || window.scrollY > 0) { g = null; return; } g = { x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, on: false }; };
    const move = (e) => {
      if (!g) return;
      const dx = e.touches[0].clientX - g.x; const dy = e.touches[0].clientY - g.y;
      if (!g.on) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { g = null; return; } if (dy < 8) return; g.on = true; }
      g.dy = Math.max(0, Math.min(96, dy * 0.5)); setPull(g.dy);
    };
    const end = () => { if (g?.on && g.dy >= PULL_COMMIT * 0.5 + 16) live.current?.(); g = null; setPull(0); };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', end); window.removeEventListener('touchcancel', end); };
  }, [enabled]);
  return pull;
}

/** The phone header's avatar is the You button (portal UX fixes): one control, labelled You, no separate person icon. */
export function YouButton({ client, go }) {
  return <button type="button" className="pa-you-btn pa-you-av" aria-label="You" title="You" onClick={() => go('/you')}><Avatar name={client?.firstName || client?.business || 'You'} size="md" aria-hidden="true" /></button>;
}

/** A menu icon with its number on it, for the pill (Posts, 3 waiting): the icon the bar would draw, and the count in a red circle at
 *  its top right. The words are the button's own; the number here is for the eye. */
export function countIcon(icon, n) {
  const Glyph = iconFor(icon);
  const text = n > 99 ? '99+' : String(n);
  return function CountIcon(props) { return <><Glyph {...props} /><span className="pa-tab-n pa-num" aria-hidden="true">{text}</span></>; };
}

/** What says a thing is practice (the walkthrough): the grey pill, and the line over a practice sheet's button. */
export const PracticeTag = () => <span className="tw-tag">{COPY.clientApp.tour.tag}</span>;
export const PracticeLine = () => <p className="tw-pline" role="note">{COPY.clientApp.tour.wontSend}</p>;
