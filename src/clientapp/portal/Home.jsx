import { useContext, useEffect, useState } from 'react';
import { Button, Card, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { appPath } from '../../lib/adminPaths';
import { COPY } from '../../shared/copy';
import { nextUpFrom, projectBar, shortDate, callTime, brandPrimary, callCardState, blockSpan, dueWords } from '../../lib/portalApp';
import { usePortal, usePrimary, OverrideCtx, Section, BizBadge, BigMoney, SegBar, EmptyLine, bpStyle } from './parts';
import { FormsCard } from '../forms/FormsHomeCard';
import { useFormsList } from '../forms/formsData';
import AskCard from './AskCard';
import ReviewAsk from './ReviewAsk';
import { useTasksRead, MyTasks } from './Tasks';
import { buildIcs } from '../../lib/portalIcs';

/** Add to calendar: the existing .ics builder, handed to the device as a file from her tap. */
function saveIcs(meet) {
  const text = buildIcs({ title: meet.phoneCall ? 'Phone call with Rob' : (meet.name || 'Call with Rob'), start: meet.at, end: meet.end, url: meet.join || '' });
  if (!text) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = 'call-with-rob.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* Home (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md): a grid of cards. The page frame (PortalApp) draws the hello and the
 * line under it; Home draws only cards. In order: the review ask on delivery, each open ask, the forms card (portal asks job),
 * then the hero (what needs her), the next call, her list, money, the project, the content planner, the quick actions and From
 * Rob. A section with nothing to show does not render. On a computer the grid is three columns and each card spans what its
 * type sets (blockSpan in src/lib/portalApp.js), never placed by hand; on a phone one column in the same order. A card block
 * (`only`, the portal builder) draws just that module's section in a plain stack, no grid. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;
const span = (ref) => blockSpan({ type: 'card', ref });

/** Urgency in words lives in src/lib/portalApp.js (`dueWords`), shared with Money so a day reads the same everywhere. */
export { dueWords };

/** The hero's count: 44px, tabular, with its words. The heading itself unless the card carries Rob's own title (then it is a
 *  line under that title). */
export function HeroCount({ n, id, as: Tag = 'h2' }) {
  return <Tag className="pa-hero-count" id={id}><span className="pa-count pa-hero-n">{n}</span> <span className="pa-hero-w">{C.needsCount(n)}</span></Tag>;
}

/** The one arrow of Your list: the card arrow's look, carrying data-portal="tasks-row" (the tests' way into her Tasks screen). */
function ListArrow({ onClick }) {
  return <button type="button" className="pa-arrow" onClick={onClick} aria-label={C.listOpen} title={C.listOpen} data-card-arrow="true" data-portal="tasks-row"><span className="pa-arrow-dot" aria-hidden="true"><Icon icon="ArrowRight" size={18} /></span></button>;
}

/** Your list: her open tasks to tick (task_done, Undo) and the arrow into /tasks, once the door's tasks read answered (never on
 *  the Main portal). Five at most here; the arrow opens the whole list. */
function ListCard({ go }) {
  const { status, tasks } = useTasksRead();
  const [left, setLeft] = useState(null);
  if (status !== 'ready' || !tasks) return null;
  const open = tasks.mine.filter(t => !t.done);
  const shown = open.slice(0, 5);
  const leftNow = (left ?? shown.length) + (open.length - shown.length);
  return (
    <Card as="section" className="pa-sec pa-listcard" aria-labelledby="pa-list-h" data-section="list">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id="pa-list-h">{C.listTitle}</h2><ListArrow onClick={() => go('/tasks')} /></div>
      {shown.length ? <>
        <p className="pa-line pa-num" aria-live="polite">{T.rowLine(leftNow, tasks.mine.length)}</p>
        <MyTasks list={shown} label={C.listTitle} onLeft={setLeft} />
      </> : <EmptyLine icon="CheckDone01" line={tasks.mine.length ? C.listDone : T.mineEmpty} />}
    </Card>
  );
}

/** Home's one read of the forms list: each open ask first, as its own card, then the forms card; each a grid item. */
function HomeForms({ primary }) {
  const list = useFormsList();
  const asks = list.status === 'ready' ? list.forms.filter(f => f.kind === 'ask') : [];
  return (
    <>
      {asks.map((f, i) => <div key={f.id} className="pa-gi" data-span={span('ask')}><AskCard f={f} primary={primary && i === 0} /></div>)}
      <div className="pa-gi" data-span={span('forms')}><FormsCard primary={primary && !asks.length} list={list} /></div>
    </>
  );
}

/** A business with a layout Rob built (portal asks job, reviewer E): its first tab still leads with the review ask on delivery
 *  and each open ask, the same cards as Home, in a grid of their own above the layout's; its own form blocks keep the forms. */
export function LayoutAsks() {
  const { byId } = usePortal();
  const list = useFormsList();
  const asks = list.status === 'ready' ? list.forms.filter(f => f.kind === 'ask') : [];
  if (!byId?.review && !asks.length) return null;
  return (
    <div className="pa-grid pa-lead-grid" data-lead="asks">
      {byId?.review && <div className="pa-gi" data-span={span('review')}><ReviewAsk card={byId.review} /></div>}
      {asks.map(f => <div key={f.id} className="pa-gi" data-span={span('ask')}><AskCard f={f} /></div>)}
    </div>
  );
}

/** The card follows the clock: a fresh now every thirty seconds while a call is on the card. */
function useNow(on) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, [on]);
  return now;
}

/** The Join button's words: what the call runs on, when the link says. */
const joinLabel = (kind) => (kind === 'meet' ? C.joinWith('Google Meet') : kind === 'zoom' ? C.joinWith('Zoom') : 'Join');

export default function Home({ only = null }) {
  const { byId, go, openSheet } = usePortal();
  const ov = useContext(OverrideCtx);
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const full = !only;
  const next = nextUpFrom(byId);
  const bar = projectBar(byId.progress);
  const delivered = !!byId.home?.delivered;
  const feed = Array.isArray(byId.home?.feed) ? byId.home.feed : [];
  const meet = byId.meetings; const book = byId.book;
  const canBook = !!(book && (book.live || safeHref(book.url)));
  const asked = book?.request || ''; // a time they asked for, waiting on Rob: the line instead of the button (the door takes one at a time)
  const reviewUrl = safeHref(byId.review?.url);
  const plannerUrl = byId.planner ? (byId.planner.url === '/planner' ? appPath('/planner') : safeHref(byId.planner.url)) : '';
  const inv = byId.invoices || null;
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  /* One filled button per screen (portal UX fixes): in Rob's order, the first thing that would draw one owns it, the rest are
   * secondary; inside a layout the block that owns the screen's primary says so through usePrimary. */
  const mayPrimary = usePrimary();
  const nextOwns = mayPrimary && show('needs_you') && next.some((it, i) => i === 0 && (it.kind === 'approval' || it.kind === 'pay'));
  const now = useNow(!!meet?.at);
  const card = callCardState(meet?.at ? { ...meet, join: safeHref(meet.join) } : null, now);
  const callOwns = mayPrimary && !nextOwns && show('meetings', 'book') && (card.primary === 'join' || card.primary === 'calendar' || (card.phase === 'none' && canBook && !asked));
  const plannerOwns = mayPrimary && !nextOwns && !callOwns && show('planner') && !!byId.planner?.needYou;
  const restOwn = mayPrimary && full && !nextOwns && !callOwns && !plannerOwns;
  /* The review ask leads Home on delivery; its Send review is the filled one only when nothing above in this order took it. */
  const reviewOwns = restOwn && !!byId.review?.delivered;
  const formsOwn = restOwn && !reviewOwns;
  const act = (it, i) => {
    const v = nextOwns && i === 0 ? 'primary' : 'secondary';
    if (it.kind === 'approval') return <Button size="md" variant={v} onClick={() => go('/project')} className="pa-next-btn">Review</Button>;
    if (it.kind === 'pay') return <Button size="md" variant={v} onClick={() => openSheet('pay')} className="pa-next-btn">{it.action}</Button>;
    if (it.url && safeHref(it.url)) return <Button size="md" variant="secondary" href={safeHref(it.url)} target="_blank" rel="noreferrer" iconEnd="LinkExternal01" className="pa-next-btn">Open</Button>;
    return <Button size="md" variant="secondary" onClick={() => openSheet('message', { text: `About "${it.title}": ` })} className="pa-next-btn">Reply</Button>;
  };
  /* An item's meta line: who it is from, then how urgent in words (Past due, or Due Mon, Dec 21); colour only backs it up. */
  const metaOf = (it) => [it.owner, it.pastDue ? C.pastDue : it.kind === 'pay' ? dueWords(pay?.due) : ''].filter(Boolean).join(' · ');
  /* A card is a grid item spanning what its type sets; in a card block (`only`) it stands alone in the block's own stack. */
  const cell = (ref, node, n = span(ref)) => (!node ? null : full ? <div className="pa-gi" data-span={n} key={ref}>{node}</div> : node);

  const ovMine = ov && [].concat(ov.ref).includes('needs_you') ? ov : null;
  const [top, ...rest] = next;
  const hero = show('needs_you') && next.length > 0 ? (
    <Card as="section" className="pa-sec pa-hero" data-section="next" data-fill="brand" aria-labelledby="pa-next-h">
      {ovMine?.title ? <><h2 className="pa-hero-eyebrow" id="pa-next-h">{ovMine.title}</h2><HeroCount n={next.length} as="p" /></> : <HeroCount n={next.length} id="pa-next-h" />}
      {ovMine?.text && <p className="pa-hero-meta pa-pre">{ovMine.text}</p>}
      <div className="pa-hero-top" data-kind={top.kind}>
        <p className="pa-hero-title">{top.title}</p>
        {metaOf(top) && <p className={`pa-hero-meta${top.pastDue ? ' is-late' : ''}`}>{metaOf(top)}</p>}
        <div className="pa-hero-act">{act(top, 0)}</div>
      </div>
      {rest.length > 0 && (
        <ul className="pa-list pa-hero-rows">
          {rest.map((it) => {
            /* The hero has one button (the top item's); every other item is a whole row, the way Main's Needs you draws them. */
            const inner = <><span className="pa-row-text"><span className="pa-row-title">{it.title}</span>{metaOf(it) && <span className={`pa-row-line${it.pastDue ? ' is-late' : ''}`}>{metaOf(it)}</span>}</span><Icon icon={it.kind !== 'approval' && it.kind !== 'pay' && it.url && safeHref(it.url) ? 'LinkExternal01' : 'ChevronRight'} size="var(--v-icon-sm)" className="pa-chev" /></>;
            const label = [it.title, metaOf(it)].filter(Boolean).join(', ');
            return (
              <li key={it.key} className="pa-next" data-kind={it.kind}>
                {it.kind !== 'approval' && it.kind !== 'pay' && it.url && safeHref(it.url)
                  ? <a className="pa-row" href={safeHref(it.url)} target="_blank" rel="noreferrer" aria-label={label}>{inner}</a>
                  : <button type="button" className="pa-row" aria-label={label} onClick={() => (it.kind === 'approval' ? go('/project') : it.kind === 'pay' ? openSheet('pay') : openSheet('message', { text: `About "${it.title}": ` }))}>{inner}</button>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  ) : full && delivered ? (
    <Section id="allset" title={C.allSet}>
      <p className="pa-line">{C.allSetLine}</p>
      <div className="pa-actions">
        <Button variant="secondary" icon="Folder" onClick={() => go('/files')}>Open your files</Button>
        {reviewUrl && <Button variant="secondary" icon="Star01" onClick={() => go('/you')}>Leave a review</Button>}
      </div>
    </Section>
  ) : null; /* caught up: the page's own line under the title already says so, once ("You're all caught up.") */

  const call = show('meetings', 'book') && (meet || canBook) ? (
    <Section id="call" title="Your next call" mod={['meetings', 'book']} className="pa-call">
      {meet?.at && meet.biz && <p className="pa-meet-biz" data-biz={meet.biz}><BizBadge look={{ initials: meet.initials, color: meet.color }} size={24} /><span>{meet.short}</span></p>}
      {meet?.at && <p className="pa-call-when" data-call-when="true">{card.when}</p>}
      {meet?.at && <p className="pa-line" data-phone={meet.phoneCall ? 'true' : undefined} data-call-line="true">{card.line}</p>}
      {asked && <p className="pa-line" data-request="true">{C.requested(callTime(asked))}</p>}
      {meet?.at ? (
        <div className="pa-actions" data-call-phase={card.phase}>
          {card.join && card.joinOpen && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button variant={callOwns ? 'primary' : 'secondary'} href={card.joinOpen ? safeHref(meet.join) : undefined} target="_blank" rel="noreferrer" icon="Camera01" data-action="join">{joinLabel(card.kind)}</Button></span>}
          {card.phase === 'early' && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button variant={callOwns ? 'primary' : 'secondary'} icon="Calendar" onClick={() => saveIcs(meet)} className="pa-ics" data-action="ics">Add to calendar</Button></span>}
          {card.join && !card.joinOpen && card.phase === 'early' && <span className="pa-join-wait"><Button variant="secondary" icon="Camera01" disabled aria-describedby="pa-join-note" data-action="join">{joinLabel(card.kind)}</Button><span className="pa-row-line" id="pa-join-note">{card.joinNote}</span></span>}
          {card.phase === 'live' && card.join && <Button variant="secondary" icon="Calendar" onClick={() => saveIcs(meet)} className="pa-ics" data-action="ics">Add to calendar</Button>}
          {card.another && <Button variant="ghost" onClick={() => openSheet('message', { text: C.anotherTimeText })} className="pa-another" data-action="another-time">{C.anotherTime}</Button>}
        </div>
      ) : canBook && !asked ? (
        <div className="pa-actions"><Button variant={callOwns ? 'primary' : 'secondary'} icon="Calendar" onClick={() => openSheet('book')} data-action="book">{C.askTime}</Button></div>
      ) : null}
    </Section>
  ) : null;

  const money = full && (inv || pay) ? (
    <Section id="paid" title={C.moneyTitle} open={() => go('/money')} openLabel={C.openMoney} className="pa-paid">
      {inv ? <div className="pa-fig"><BigMoney text={inv.paidText} data-money="paid" /><p className="pa-line">{C.paidOf(Number(inv.total) > 0 ? inv.totalText : '')}</p></div>
        : <div className="pa-fig"><BigMoney text={pay.amountText} data-money="due" /><p className={`pa-line${pay.pastDue ? ' is-late' : ''}`}>{[C.dueWord, pay.pastDue ? C.pastDue : dueWords(pay.due)].filter(Boolean).join(' · ')}</p></div>}
      {inv && (pay
        ? <p className={`pa-line${pay.pastDue ? ' is-late' : ''}`} data-money="owed"><span className="pa-num pa-strong">{C.dueAmount(pay.amountText)}</span>{(pay.pastDue || pay.due) ? ` · ${pay.pastDue ? C.pastDue : dueWords(pay.due)}` : ''}</p>
        : <p className="pa-line" data-money="clear">{C.nothingDue}</p>)}
      {pay && <div className="pa-actions"><Button variant="secondary" icon="CreditCard01" onClick={() => openSheet('pay')} data-action="pay">Pay</Button></div>}
    </Section>
  ) : null;

  const steps = bar ? bar.segments.length : 0;
  const project = full && bar ? (
    <Section id="project" title="Your project" open={() => go('/project')} openLabel={C.openProject} className="pa-projcard">
      <SegBar segments={bar.segments} />
      <div className="pa-proj-words">
        <p className="pa-proj-now-h">{bar.now}</p>
        <p className="pa-line"><span className="pa-num">{C.stepOf(bar.at + 1, steps)}</span>{byId.progress.name ? ` · ${byId.progress.name}` : ''}</p>
      </div>
    </Section>
  ) : null;

  const planner = show('planner') && byId.planner && plannerUrl ? (
    <Section id="planner" title="Content planner" count={Number(byId.planner.needYou) || 0} mod="planner">
      <p className="pa-line">{byId.planner.needYou ? `${byId.planner.needYou} post${byId.planner.needYou === 1 ? '' : 's'} waiting for your OK` : `${byId.planner.line}.`}</p>
      <div className="pa-actions"><Button href={plannerUrl} variant={plannerOwns ? 'primary' : 'secondary'} icon="Calendar">Open</Button></div>
    </Section>
  ) : null;

  const quick = full ? (
    <div className="pa-quick" role="group" aria-label="Quick actions">
      {pay && <Card className="pa-quick-i" onClick={() => openSheet('pay')} aria-label={`Pay ${pay.amountText}`}><Icon icon="CreditCard01" size="var(--v-icon-md)" /><span>Pay</span></Card>}
      <Card className="pa-quick-i" onClick={() => openSheet('change')} aria-label="Ask for a change"><Icon icon="Pencil01" size="var(--v-icon-md)" /><span>Ask for a change</span></Card>
    </div>
  ) : null;

  const fromRob = full ? (
    <Section id="feed" title="From Rob">
      {feed.length ? (
        <ul className="pa-feed">
          {feed.slice(0, 5).map(e => <li key={e.id} className="pa-feed-i"><span className="pa-dot" aria-hidden="true" /><span className="pa-feed-text">{e.text}</span><span className="pa-feed-at">{shortDate(e.at)}</span></li>)}
        </ul>
      ) : <EmptyLine icon="MessageCircle01" line={C.feedEmpty} />}
    </Section>
  ) : null;

  if (!full) return <div className="pa-stack">{hero}{call}{planner}</div>;
  return (
    <div className="pa-grid pa-home" data-home="grid">
      {byId.review && cell('review', <ReviewAsk card={byId.review} primary={reviewOwns} />)}
      <HomeForms primary={formsOwn} />
      {cell('needs_you', hero)}
      {cell('meetings', call)}
      {cell('tasks', <ListCard go={go} />, blockSpan({ type: 'tasks' }))}
      {cell('invoices', money)}
      {cell('progress', project)}
      {cell('planner', planner)}
      {cell('quick', quick)}
      {cell('feed', fromRob)}
    </div>
  );
}
