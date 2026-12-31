import { useCallback, useContext, useEffect } from 'react';
import { Button, Card, Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { needWords, moreLine, newYorkDay } from '../../shared/portalNeeds';
import { brandPrimary, callNext, doingLine, feedWords, homeCards, needIcon, needPath, ownTasks, payInvoice, payWaiting, shortDate } from '../../lib/portalApp';
import { memo } from '../memory';
import { usePortal, usePrimary, OverrideCtx, BizBadge, SegBar, bpStyle, PartFailed } from './parts';
import { useCall } from './CallCard';
import { usePaying } from './paying';

/* The one next thing, and the small pieces around it (portal next, docs/portal-approved/SPEC.md sections 3 and 4). Every Home draws
 * these: a business's own, All businesses, and a page Rob built.
 *
 *   NextThing({ items })         the first thing that needs them as one card with one filled button, then "4 more things" into
 *                                Needs you. Our call takes its place from ten minutes before. With nothing waiting, the caught up
 *                                card. items is the door's ordered list. The button is a quiet one while another on the screen is
 *                                the filled one (usePrimary: a block of Rob's, or the walkthrough's own)
 *   NeedRow({ item })            one thing as a row, the whole row its one button. The list and the item around it are the caller's
 *   StatusCards()                at most three small cards, no action in any: each opens its page
 *   LatestFromMe()               the newest update and See all, or that this part did not load
 *   useGoHome()                  home(): Back to Home from whatever they finished
 *   useOpenNeed()                open(item): a payment opens the Pay sheet right here, anything else its own screen over the page,
 *                                inside its business on All businesses, so Back returns here
 * Everything is said by needWords (src/shared/portalNeeds.js); nothing here reads the door. */
const C = COPY.clientApp.now;

/** Where "Back to Home" goes when something opened from All businesses is finished: back there, not to that business's Home. */
export const cameFromMain = () => memo('home').get('from') === 'main';
/** That way home, the one every Done screen and every form takes. say, { tone, text }, is what they were just told: All businesses is a
 *  portal of its own and the message at the bottom goes with this one, so it is said there (PortalApp.jsx). */
export function useGoHome() {
  const { go, goApp } = usePortal();
  return useCallback((say = null) => {
    if (!cameFromMain()) { go('/', { replace: true }); return; }
    if (say) memo('home').set('say', say);
    goApp('/');
  }, [go, goApp]);
}

export function useOpenNeed() {
  const { go, goApp, openSheet } = usePortal();
  return (item, { replace = false } = {}) => {
    if (!item) return;
    if (item.kind === 'pay') {
      openSheet('pay', { invoice: payInvoice(item) }); // its own words, never the pay card's: that one can be another payment
      return;
    }
    if (item.biz) { memo('home').set('from', 'main'); goApp(needPath(item)); return; }
    if (!replace) memo('home').delete('from'); // Next on a Done screen keeps where they came from
    go(needPath(item), { replace });
  };
}

/** The badge of the business a thing belongs to, else the icon of what it is. */
const Mark = ({ item, size = 36 }) => (item.biz ? <BizBadge look={item} size={size} /> : <span className="pa-ftile" aria-hidden="true"><Icon icon={needIcon(item)} size={18} /></span>);

export function NeedRow({ item }) {
  const open = useOpenNeed();
  const { bizId } = usePortal();
  const paying = usePaying(item.kind === 'pay' ? item : null, bizId);
  const w = needWords(item, { todayKey: newYorkDay(Date.now()), place: item.biz ? item.short : '' });
  return (
    <button type="button" className="pa-row nrow" onClick={() => open(item)} data-need={item.kind} data-biz={item.biz || undefined}>
      <Mark item={item} />
      <span className="pa-row-text"><span className="pa-row-title">{w.title}</span>{w.line && <span className={`pa-row-line${w.late ? ' is-late' : ''}`}>{w.line}</span>}{paying && <span className="pa-row-line" data-paying="true">{C.paying}</span>}</span>
      <Icon icon="ChevronRight" size="var(--v-icon-md)" className="pa-chev" />
    </button>
  );
}

/** Their own tasks, the small row at the foot of the card: "Your tasks" and "1 on your own list". Under the way to the rest it is there
 *  only while something on their list is open (`only`), and its number comes with the portal's own answer (tasksOpen). Alone it stands
 *  with nothing open too, as "Add one", which opens the sheet over the list (decision 20); then it asks for the tasks themselves. Not on
 *  All businesses, whose tasks live in each business, and not on a portal whose own blocks already hold the list. */
function TasksRow({ only = false }) {
  const { data, needs, go, openSheet, askTasks } = usePortal();
  const holds = (data?.layout?.tabs || []).some(t => (t.blocks || []).some(b => b?.type === 'tasks'));
  const off = !data || !!data.account || holds;
  useEffect(() => { if (!off && !only) askTasks?.(); }, [off, only, askTasks]);
  if (off) return null;
  const mine = Array.isArray(data.tasks?.mine) ? ownTasks(data.tasks.mine, needs) : null;
  const left = mine ? mine.filter(t => !t.done).length : Number(data.tasksOpen) || 0;
  if (only && !left) return null;
  return (
    <button type="button" className="pa-row nx-more" onClick={() => { go('/needs'); if (mine && !left) openSheet('task'); }} data-portal="tasks-row">
      <span className="pa-row-text"><span className="pa-row-title">{C.yourTasks}</span></span>
      {(mine || left > 0) && <span className="pa-row-line pa-num">{left ? C.ownLeft(left) : C.addOne}</span>}
      <Icon icon="ChevronRight" size="var(--v-icon-md)" className="pa-chev" />
    </button>
  );
}

/** Nothing waits: what I am on now when there is a real step, else where the next thing will show. */
export function CaughtUp({ line = '', foot = true }) {
  const { byId } = usePortal();
  return (
    <Card as="section" className="pa-sec cu-card" aria-label={C.caughtUpLabel} data-section="next" data-caught="true">
      <div className="cu">
        <span className="pa-ftile is-ok cu-i" aria-hidden="true"><Icon icon="Check" size={22} /></span>
        <div><h2 className="nx-t">{C.caughtUp}</h2><p className="pa-line">{line || doingLine(byId.progress, byId.revisions) || C.willShow}</p></div>
      </div>
      {foot && <TasksRow />}
    </Card>
  );
}

export { PartFailed };

/** Under a payment they went off to pay on this visit: they are done, it only has to land. */
export function PayingLine({ pay }) {
  const { bizId } = usePortal();
  return usePaying(pay, bizId) ? <p className="pa-line" data-paying="true">{C.paying}</p> : null;
}

export default function NextThing({ items }) {
  const { go, goApp, bizId } = usePortal();
  const ov = useContext(OverrideCtx); // a Needs you block of Rob's: his title and words over the same card (decision 49)
  const mine = ov && [].concat(ov.ref).includes('needs_you') ? ov : null;
  const mayPrimary = usePrimary();
  const open = useOpenNeed();
  const { meet, now } = useCall();
  const paying = usePaying(items?.[0]?.kind === 'pay' ? items[0] : null, bizId);
  if (!Array.isArray(items)) return <PartFailed title={C.nextThing} />;
  const call = callNext(meet, now);
  const item = call ? { ...meet, ...call } : items[0];
  if (!item) return <CaughtUp />;
  const w = call || needWords(item, { todayKey: newYorkDay(Date.now()), place: item.biz ? item.short : '' });
  const more = items.length - (call ? 0 : 1);
  const variant = mayPrimary && (call || !paying) ? 'primary' : 'secondary'; // they went to pay it: a big Pay under "You're done" says two things
  const toCall = () => (item.biz ? goApp(`/b/${item.biz}/call`) : go('/call'));
  return (
    <Card as="section" className="pa-sec pa-hero nx" aria-label={C.nextThing} data-section="next" data-kind={item.kind} data-biz={item.biz || undefined} style={{ padding: 'var(--v-space-5) var(--v-space-4) var(--v-space-2)' }}>
      <div className="nx-top"><Mark item={item} /><p className="nx-k">{mine?.title || (w.late ? C.pastDue : C.nextForYou)}</p></div>
      {mine?.text && <p className="pa-line pa-pre nx-own">{mine.text}</p>}
      <div className="nx-b"><h2 className="nx-t">{w.title}</h2>{w.line && <p className={`pa-line${w.late ? ' is-late' : ''}`}>{w.line}</p>}{item.kind === 'pay' && <PayingLine pay={item} />}</div>
      <span className="pa-bp" style={bpStyle(item.biz && item.color ? brandPrimary(item.color) : '')}>
        {!call ? <Button size="lg" full variant={variant} onClick={() => open(item)} data-action={item.kind}>{w.verb}</Button>
          : w.join ? <Button size="lg" full variant={variant} href={w.join} target="_blank" rel="noreferrer" data-action="join">{w.verb}</Button>
            : <Button size="lg" full variant="secondary" onClick={toCall} data-action="call">{C.openCall}</Button>}
      </span>
      {more > 0 && <button type="button" className="pa-row nx-more" onClick={() => go('/needs')} data-action="more"><span className="pa-row-text"><span className="pa-row-title">{moreLine(more)}</span></span><Icon icon="ChevronRight" size="var(--v-icon-md)" className="pa-chev" /></button>}
      <TasksRow only={more > 0} />
      {more < 1 && <span className="nx-pad" aria-hidden="true" />}
    </Card>
  );
}

const OPENS = { project: '/project', call: '/call', posts: '/posts', pay: '/money' };
export function StatusCards() {
  const { byId, needs, go } = usePortal();
  const { meet, now } = useCall();
  const nextKind = callNext(meet, now) ? 'call' : (needs || [])[0]?.kind || '';
  const cards = homeCards({ nextKind, progress: byId.progress, call: meet, posts: byId.planner?.goingOut, pay: payWaiting(needs, byId.pay), now: Date.now() });
  if (!cards.length) return null;
  return (
    <div className="sts" role="group" aria-label={C.atAGlance}>
      {cards.map(c => (
        <Card key={c.id} className={`st${c.segments ? ' st--w' : ''}`} onClick={() => go(OPENS[c.id] || '/')} data-card={c.id} style={{ padding: '14px var(--v-space-4)' }}>
          <span className="st-k"><Icon icon={c.icon} size={18} />{c.title}</span>
          <span className="st-v">{c.value}</span>
          {c.segments && <span className="st-seg"><SegBar segments={c.segments} /></span>}
          {c.line && <span className="st-l">{c.line}</span>}
        </Card>
      ))}
    </div>
  );
}

/** The link in its head, there when the card itself did not load too. */
export function SeeUpdates() { const { go } = usePortal(); return <button type="button" className="qlink qlink--end" onClick={() => go('/updates')} data-action="see-all">{C.seeAll}</button>; }

export function LatestFromMe() {
  const { byId, data } = usePortal();
  if (!data || data.account) return null;
  if (!byId.home) return <PartFailed title={C.latest} more={<SeeUpdates />} />; // the door always sends this part: without it, it broke on its side
  const top = (Array.isArray(byId.home.feed) ? byId.home.feed : [])[0];
  if (!top) return null; // no update yet, no card (SPEC section 4)
  return (
    <Card as="section" className="pa-sec" aria-labelledby="pa-latest-h" data-section="feed">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id="pa-latest-h">{C.latest}</h2><SeeUpdates /></div>
      <div className="lt"><p className="lt-t">{feedWords(top)}</p>{shortDate(top.at) && <p className="lt-at">{shortDate(top.at)}</p>}</div>
    </Card>
  );
}
