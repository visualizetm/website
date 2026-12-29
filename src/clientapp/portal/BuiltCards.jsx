import { useEffect, useState } from 'react';
import { Button, Card, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { buildIcs } from '../../lib/portalIcs';
import { callCardState, callTime, brandPrimary } from '../../lib/portalApp';
import { needWords } from '../../shared/portalNeeds';
import { COPY } from '../../shared/copy';
import { usePortal, Section, RowLink, BizBadge, bpStyle } from './parts';

/* The cards a page Rob built draws itself (portal next, docs/PORTAL-NEXT-DECISIONS.md, decisions 47 to 52): our next call, one row
 * for each thing waiting for their OK, and one row for each thing that has a screen of its own now (Alerts, Order more prints,
 * Refer someone, Leave a review, Posts) or a page elsewhere (their concepts, their page on my site, their Google reviews). Every
 * other card draws from the page it lives on (blocks.jsx, CardBlock). Rob's own title and words win on all of them. */
const C = COPY.clientApp.portal;
const B = COPY.clientApp.built;
const chevron = <Icon icon="ChevronRight" size={18} className="pa-chev" aria-hidden="true" />;
const outside = <Icon icon="LinkExternal01" size="var(--v-icon-sm)" className="pa-chev" aria-hidden="true" />;

/** Add to calendar: the .ics builder's file, handed to the device from their tap. */
function saveIcs(meet) {
  const text = buildIcs({ title: meet.phoneCall ? B.phoneTitle : (meet.name || B.icsTitle), start: meet.at, end: meet.end, url: meet.join || '' });
  if (!text) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = 'call-with-rob.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const joinLabel = (kind) => (kind === 'meet' ? C.joinWith('Google Meet') : kind === 'zoom' ? C.joinWith('Zoom') : B.join);

/** Whether the call card has anything to say: a call, a time they asked for, or a way to book one. */
export const callDraws = (byId) => !!(byId.meetings?.at || byId.book?.request || byId.book?.live || safeHref(byId.book?.url));
/** Whether it would draw a filled button now: Join once it opens, else a way to book when no call is booked or asked for. */
export const callWants = (byId, now = Date.now()) => (byId.meetings?.at
  ? callCardState({ ...byId.meetings, join: safeHref(byId.meetings.join) }, now).joinOpen
  : !byId.book?.request && !!(byId.book?.live || safeHref(byId.book?.url)));

/** Our next call: when it is, what it runs on, Join from ten minutes before, Add to calendar, and Message me for another time. With
 *  none booked, the time they asked for or Book a call. It follows the clock while a call is on it. */
export function CallCard({ b, primary }) {
  const { byId, go, openSheet } = usePortal();
  const meet = byId.meetings?.at ? byId.meetings : null; const book = byId.book;
  const [now, setNow] = useState(() => Date.now());
  const on = !!meet;
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, [on]);
  if (!callDraws(byId)) return null;
  const card = callCardState(meet ? { ...meet, join: safeHref(meet.join) } : null, now);
  const page = safeHref(book?.url);
  const fill = (yes) => (primary && yes ? 'primary' : 'secondary');
  const live = card.join && card.joinOpen;
  const mod = ['meetings', 'book'];
  if (!meet) return (
    <Section id={`call-${b.id}`} title={B.bookTitle} mod={mod} className="pa-call">
      {book?.request ? <p className="pa-line" data-request="true">{C.requested(callTime(book.request))}</p> : (
        <div className="pa-actions">
          {book?.live ? <Button variant={fill(true)} icon="Calendar" onClick={() => go('/call')} data-action="book">{C.askTime}</Button>
            : <Button variant={fill(true)} icon="Calendar" href={page} target="_blank" rel="noreferrer" data-action="book">{B.book}</Button>}
        </div>
      )}
    </Section>
  );
  return (
    <Section id={`call-${b.id}`} title={B.call} mod={mod} className="pa-call">
      {meet.biz && <p className="pa-meet-biz" data-biz={meet.biz}><BizBadge look={{ initials: meet.initials, color: meet.color }} size={24} /><span>{meet.short}</span></p>}
      <p className="pa-call-when" data-call-when="true">{card.when}</p>
      <p className="pa-line" data-phone={meet.phoneCall ? 'true' : undefined} data-call-line="true">{card.line}</p>
      {book?.request && <p className="pa-line" data-request="true">{C.requested(callTime(book.request))}</p>}
      <div className="pa-actions" data-call-phase={card.phase}>
        {live && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button variant={fill(true)} href={safeHref(meet.join)} target="_blank" rel="noreferrer" icon="Camera01" data-action="join">{joinLabel(card.kind)}</Button></span>}
        <Button variant="secondary" icon="Calendar" onClick={() => saveIcs(meet)} className="pa-ics" data-action="ics">{B.addCal}</Button>
        <Button variant="ghost" onClick={() => openSheet('message', { text: C.anotherTimeText })} className="pa-another" data-action="another-time">{C.anotherTime}</Button>
      </div>
      {card.join && !card.joinOpen && card.joinNote && <p className="pa-row-line" data-join-note="true">{card.joinNote}</p>}
    </Section>
  );
}

/** A row for each thing waiting for their OK, opening it on its own screen. What they already answered is Things you approved, on
 *  Needs you (decision 47), so with nothing waiting this draws nothing. */
export function ApprovalsCard({ b }) {
  const { byId, needs, go } = usePortal();
  const wait = (Array.isArray(byId.approvals?.items) ? byId.approvals.items : []).filter(a => a.status === 'pending');
  if (!wait.length) return null;
  return (
    <Section id={`ok-${b.id}`} title={B.waitingOk} count={wait.length} mod="approvals">
      <ul className="pa-list">
        {wait.map(a => {
          const w = needWords((needs || []).find(n => n.kind === 'approval' && n.ref === a.id) || { kind: 'approval', label: a.label }, {});
          return <li key={a.id}><RowLink onClick={() => go(`/approve/${encodeURIComponent(a.id)}`)} icon="Image01" className="pa-trow" title={w.title} line={w.line} trailing={chevron} data-approval={a.id} /></li>;
        })}
      </ul>
    </Section>
  );
}

/** The one row a card draws when the thing itself is a screen, or a page elsewhere: { icon, title, line } and where it goes. */
function rowOf(ref, byId, go) {
  const m = byId[ref];
  if (!m) return null;
  const to = (path) => ({ onClick: () => go(path), trailing: chevron });
  const out = (url) => (safeHref(url) ? { href: url, trailing: outside } : null);
  const make = (where, icon, title, line) => (where ? { ...where, icon, title, line } : null);
  switch (ref) {
    case 'planner': return make(to('/posts'), 'Calendar', B.posts, m.waiting > 0 ? B.postsWait(m.waiting) : m.goingOut > 0 ? B.postsOut(m.goingOut) : '');
    case 'review': return make(to('/review'), 'Star01', B.review, B.reviewLine);
    case 'notifications': return make(to('/alerts'), 'Bell01', B.alerts, B.alertsLine);
    case 'reorder': return make(to('/prints'), 'Printer', B.prints, B.printsLine);
    case 'referral': return make(to('/refer'), 'Users01', B.refer, B.referLine);
    case 'concepts': return make(safeHref(m.url) ? { href: m.url, external: false, trailing: chevron } : null, 'Palette', m.name || B.concepts, m.stateLabel || '');
    case 'showcase': return make(out(m.url), 'Globe01', B.showcase, B.showcaseLine);
    case 'their_reviews': return make(out(m.googleLink), 'Star01', B.theirReviews, B.theirReviewsLine);
    default: return null;
  }
}
export const ROW_CARDS = ['planner', 'review', 'notifications', 'reorder', 'referral', 'concepts', 'showcase', 'their_reviews'];
/** Whether a row card has anywhere to go. */
export const rowDraws = (ref, byId) => !!rowOf(ref, byId, () => {});
export function RowCard({ b }) {
  const { byId, go } = usePortal();
  const r = rowOf(b.ref, byId, go);
  if (!r) return null;
  const { title, line, ...rest } = r;
  return (
    <Card as="section" className="pa-sec" style={{ paddingBlock: 'var(--v-space-2)' }} aria-label={b.title || title} data-section={b.ref}>
      <RowLink {...rest} className="pa-trow" title={b.title || title} line={b.text || line} />
    </Card>
  );
}
