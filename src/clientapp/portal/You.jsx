import { useContext } from 'react';
import { Avatar, Card } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { callTime, hasAlerts } from '../../lib/portalApp';
import { usePortal, OverrideCtx } from './parts';
import { GoRow, SignOut } from './pageParts';
import { usePings } from './usePings';
import '../icons';

/* You (portal next, SPEC 6), a screen under Home: who they are, one card of rows that each open one screen, and Sign out. Nothing is
 * filled in here: Alerts holds the switches, Order more prints the order, Leave a review the one form. A row shows only when this
 * client has it (decision 42), and no row is a dead one.
 *
 * `only` draws one of those rows on its own, for a card of Rob's placed on a page he built (blocks.jsx, CARD_SCREEN): the row opens
 * the one screen, so there is never a second copy of a form or a switch (decision 50). His title and words are the row's own.
 *
 * Show me around again (milestone 7): the row draws the moment the portal's context carries `showAround`, a function that starts the
 * walkthrough again. Until then there is no row. */
const P = COPY.clientApp.pages;

/** "Cards, stickers, vinyl": the kinds this client can order, from the names of their own prints. */
export const printKinds = (picks) => P.printKinds.filter(([word]) => (Array.isArray(picks) ? picks : []).some(p => String(p?.label || '').toLowerCase().includes(word))).map(([, name], i) => (i ? name.toLowerCase() : name)).join(', ');

/** Every row this client could have, in order: { id, icon, title, line, href, onClick }. */
function useRows() {
  const { byId, data, go, showAround } = usePortal();
  const { on } = usePings();
  const main = !!data?.account;
  const book = byId.book; const asked = book?.request ? callTime(book.request) : '';
  const call = byId.meetings?.at ? callTime(byId.meetings.at) : asked ? P.callAsked(asked) : '';
  const theirs = safeHref(byId.their_reviews?.googleLink); const show = safeHref(byId.showcase?.url);
  const built = (data?.layout?.tabs || []).length > 0;
  return {
    needs: built && !main && { icon: 'CheckCircle', title: COPY.clientApp.portal.needsYou, onClick: () => go('/needs') },
    call: !main && (byId.meetings?.at || asked || book?.live || safeHref(book?.url)) && { icon: 'Calendar', title: byId.meetings?.at ? P.ourCall : P.call, line: call, onClick: () => go('/call') },
    notifications: hasAlerts(byId, main) && { id: 'alerts', icon: 'Bell01', title: P.alerts, line: on ? P.on : P.off, onClick: () => go('/alerts') },
    reorder: byId.reorder && { icon: 'Printer', title: P.prints, line: printKinds(byId.reorder.picks), onClick: () => go('/prints') },
    referral: safeHref(byId.referral?.url) && { id: 'refer', icon: 'Users01', title: P.refer, onClick: () => go('/refer') },
    review: (byId.review || data?.account?.review) && { icon: 'Star01', title: P.review, onClick: () => go('/review') },
    their_reviews: theirs && { id: 'links', icon: 'Star01', title: P.google, line: byId.their_reviews.line || P.googleLine, href: theirs },
    showcase: show && { icon: 'Globe01', title: P.show, line: P.showLine, href: show },
    updates: built && !main && { icon: 'ClockRewind', title: COPY.clientApp.now.latest, line: COPY.clientApp.now.latestLine, onClick: () => go('/updates') },
    again: typeof showAround === 'function' && { icon: 'CursorClick01', title: P.again, onClick: showAround },
    settings: { icon: 'Settings01', title: P.settings, line: P.settingsLine, onClick: () => go('/settings') },
  };
}
/* The page Rob built has no Latest from me of its own, so You carries it (decision 48), and Needs you beside it: with one thing or none
   waiting nothing on his page leads there, and their requests, answers and past yeses live on it (decision 47). Showcase lives on Project, so it is only a card. */
const ORDER = ['needs', 'call', 'notifications', 'reorder', 'referral', 'review', 'their_reviews', 'updates', 'again', 'settings'];

export default function You({ only = null }) {
  const { client, data } = usePortal();
  const ov = useContext(OverrideCtx);
  const rows = useRows();
  const list = (only || ORDER).filter(k => rows[k]).map(k => ({ id: k, key: k, ...rows[k] }));
  if (only) {
    if (!list.length) return null;
    return (
      <div className="pa-stack pa-pg">
        {list.map(({ key, ...r }) => {
          const mine = ov?.ref === key ? ov : null; const title = mine?.title || r.title;
          return <Card key={key} as="section" className="pa-sec" aria-label={title}><GoRow as="div" {...r} title={title} line={mine?.text || r.line} /></Card>;
        })}
      </div>
    );
  }
  const name = client?.firstName || client?.business || P.you;
  const under = data?.account ? COPY.clientApp.switcher.all : client?.business || '';
  return (
    <div className="pa-stack pa-pg" data-page="you">
      <div className="pa-youh">
        <Avatar name={name} size="lg" aria-hidden="true" />
        <div className="pa-row-text"><p className="pa-shead-t">{name}</p>{under && under !== name && <p className="pa-line">{under}</p>}</div>
      </div>
      <Card as="section" className="pa-sec" aria-label={P.you}>
        <ul className="pa-list">{list.map(({ key, ...r }) => <GoRow key={key} {...r} />)}</ul>
      </Card>
      <SignOut />
    </div>
  );
}
