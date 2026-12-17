import { createContext, useContext } from 'react';
import { Card, Icon, SkeletonBlock, SkeletonText, EmptyState } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor, luminance } from '../../shared/color';
import { initialsOf } from '../../lib/portalApp';

/* The portal app's shared pieces (portal revamp): the context every screen reads, the client mark, the section card, the
 * skeletons. Kit pieces only (src/ui), --v-* tokens only (portal.styles.js). */
export const PortalCtx = createContext(null);
export const usePortal = () => useContext(PortalCtx);
/** A card block's own words (portal builder): { ref, title, text }. The module's main section (its `mod`) reads them in place of
 *  its own title, the words under its heading; a section with no `mod` keeps its own title. */
export const OverrideCtx = createContext(null);
/** A business's badge: its initials on its colour, the letters in ink or paper, whichever reads on it. */
export function BizBadge({ look, size = 40 }) {
  const hex = normalizeBrandColor(look?.color).hex;
  const light = hex ? luminance(hex) > 0.18 : false;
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

/** A section: one card with its heading (h2, named for the landmark) and an optional count. */
export function Section({ id, title, count, children, className = '', action = null, mod = null }) {
  const ov = useContext(OverrideCtx);
  const mine = ov && mod && [].concat(mod).includes(ov.ref) ? ov : null;
  return (
    <Card as="section" className={`pa-sec ${className}`.trim()} aria-labelledby={`pa-${id}-h`} data-section={id}>
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id={`pa-${id}-h`}>{mine?.title || title}</h2>
        {count > 0 && <span className="pa-count" aria-label={`${count} waiting`}>{count}</span>}
        {action}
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

/** A screen's skeleton: the shape of its sections, so nothing jumps when they land. */
export function ScreenSkeleton({ blocks = 3, hello = false }) {
  return (
    <div className="pa-skel" aria-busy="true" aria-label="Loading" role="status">
      {hello && <><SkeletonBlock width="60%" height={34} /><SkeletonBlock width="80%" height={16} /></>}
      {Array.from({ length: blocks }, (_, i) => <Card key={i} className="pa-sec"><SkeletonBlock width="40%" height={18} /><SkeletonText lines={2} /><SkeletonBlock width={140} height={44} radius="var(--v-radius-md)" /></Card>)}
    </div>
  );
}

/** A tab with nothing in it: the kit's EmptyState, one line, and one action when there is one. */
export const TabEmpty = ({ icon, title, line, action }) => <Card className="pa-sec"><EmptyState size="sm" icon={icon} title={title} description={line} action={action} /></Card>;

export const copyText = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
