import { useEffect, useState } from 'react';
import { Button, Card, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { appPath } from '../../lib/adminPaths';
import { COPY } from '../../shared/copy';
import { nextUpFrom, projectBar, helloOf, statusLine, shortDate, callTime, brandPrimary, callCardState } from '../../lib/portalApp';
import { usePortal, usePrimary, ClientMark, Section, BizBadge, YouButton, RowLink, bpStyle } from './parts';
import { FormsCard } from '../forms/FormsHomeCard';
import { useFormsList } from '../forms/formsData';
import AskCard from './AskCard';
import ReviewAsk from './ReviewAsk';
import { useTasksRead } from './Tasks';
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

/* Home (portal revamp): the client mark, the hello and one status line; then Next up from you, Your project, Your next call,
 * the quick actions, the content planner and From Rob. A section with nothing to show does not render.
 * Portal asks job: the review ask leads when her project is delivered (ReviewAsk, which decides for itself), then each ask Rob
 * sent as its own card (AskCard), then the forms card with how far she is, and a Your tasks row into /tasks. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;

/** Your tasks: one row into /tasks with how many are left, once the door's tasks read answered (never on the Main portal). */
function TasksRow({ go }) {
  const { status, tasks } = useTasksRead();
  if (status !== 'ready' || !tasks) return null;
  const left = tasks.mine.filter(t => !t.done).length;
  return (
    <Card as="section" className="pa-sec pa-tasks-card" aria-label={T.rowTitle}>
      <RowLink onClick={() => go('/tasks')} icon="CheckDone01" title={T.rowTitle} line={T.rowLine(left, tasks.mine.length)} external={false}
        trailing={<Icon icon="ChevronRight" size="var(--v-icon-sm)" className="pa-chev" />} data-portal="tasks-row" />
    </Card>
  );
}

/** Home's one read of the forms list: each open ask first, as its own card, then the forms card. */
function HomeForms({ primary }) {
  const list = useFormsList();
  const asks = list.status === 'ready' ? list.forms.filter(f => f.kind === 'ask') : [];
  return (
    <>
      {asks.map((f, i) => <AskCard key={f.id} f={f} primary={primary && i === 0} />)}
      <FormsCard primary={primary && !asks.length} list={list} />
    </>
  );
}

/** A business with a layout Rob built (portal asks job, reviewer E): its first tab still leads with the review ask on delivery
 *  and each open ask, the same cards as Home; the layout's own form blocks keep the forms. */
export function LayoutAsks() {
  const { byId } = usePortal();
  const list = useFormsList();
  const asks = list.status === 'ready' ? list.forms.filter(f => f.kind === 'ask') : [];
  return (
    <>
      {byId?.review && <ReviewAsk card={byId.review} />}
      {asks.map(f => <AskCard key={f.id} f={f} />)}
    </>
  );
}

/** The card follows the clock: a fresh now every thirty seconds while a call is on the card. */
function useNow(on) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, [on]);
  return now;
}

export default function Home({ only = null }) {
  const { client, byId, data, go, openSheet, readOnly } = usePortal();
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
  /* One filled button per screen (portal UX fixes): in Rob's order, the first thing that would draw one owns it, the rest are
   * secondary; inside a layout the block that owns the screen's primary says so through usePrimary. */
  const mayPrimary = usePrimary();
  const nextOwns = mayPrimary && show('needs_you') && next.some((it, i) => i === 0 && (it.kind === 'approval' || (it.kind === 'pay' && !readOnly)));
  const now = useNow(!!meet?.at);
  const card = callCardState(meet?.at ? { ...meet, join: safeHref(meet.join) } : null, now);
  const callOwns = mayPrimary && !nextOwns && show('meetings', 'book') && (card.primary === 'join' || card.primary === 'calendar' || (card.phase === 'none' && canBook && !asked && !readOnly));
  const plannerOwns = mayPrimary && !nextOwns && !callOwns && show('planner') && !!byId.planner?.needYou;
  const formsOwn = mayPrimary && full && !nextOwns && !callOwns && !plannerOwns;
  const act = (it, i) => {
    const v = nextOwns && i === 0 ? 'primary' : 'secondary';
    if (it.kind === 'approval') return <Button size="md" variant={v} onClick={() => go('/project')} className="pa-next-btn">Review</Button>;
    if (it.kind === 'pay') return readOnly ? null : <Button size="md" variant={v} onClick={() => openSheet('pay')} className="pa-next-btn">{it.action}</Button>;
    if (it.url && safeHref(it.url)) return <Button size="md" variant="secondary" href={safeHref(it.url)} target="_blank" rel="noreferrer" iconEnd="LinkExternal01" className="pa-next-btn">Open</Button>;
    return readOnly ? null : <Button size="md" variant="secondary" onClick={() => openSheet('message', { text: `About "${it.title}": ` })} className="pa-next-btn">Reply</Button>;
  };
  return (
    <div className="pa-stack">
      {full && <>
      <div className="pa-home-top">
        <ClientMark client={client} />
        <span className="pa-home-name">{client.business || 'Your portal'}</span>
        <YouButton client={client} go={go} />
      </div>
      <div className="pa-hello-block">
        <h1 className="pa-hello">{helloOf(client)}</h1>
        <p className="pa-status">{statusLine(byId, next)}</p>
      </div>
      {byId.review && <ReviewAsk card={byId.review} />}
      <HomeForms primary={formsOwn} />
      </>}

      {show('needs_you') && next.length > 0 ? (
        <Section id="next" title="Next up from you" count={next.length} mod="needs_you">
          <ul className="pa-list">
            {next.map((it, i) => (
              <li key={it.key} className="pa-next" data-kind={it.kind}>
                <span className="pa-next-text"><span className="pa-next-title">{it.title}</span>{it.owner && <span className="pa-row-line">{it.owner}</span>}{it.pastDue && <span className="pa-row-line pa-warn">Past due</span>}</span>
                {act(it, i)}
              </li>
            ))}
          </ul>
        </Section>
      ) : full && delivered ? (
        <Section id="allset" title={C.allSet}>
          <p className="pa-line">{C.allSetLine}</p>
          <div className="pa-actions">
            <Button variant="secondary" icon="Folder" onClick={() => go('/files')}>Open your files</Button>
            {reviewUrl && <Button variant="secondary" icon="Star01" onClick={() => go('/you')}>Leave a review</Button>}
          </div>
        </Section>
      ) : null}

      {full && !data?.account && <TasksRow go={go} />}

      {full && bar && (
        <Card as="section" className="pa-sec pa-proj" aria-labelledby="pa-proj-h">
          <button type="button" className="pa-proj-btn v-stretch" onClick={() => go('/project')} aria-label={`Your project, ${byId.progress.name}: now ${bar.now}, ${bar.pct} percent. Open Project`} />
          <div className="pa-sec-head"><h2 className="pa-sec-h" id="pa-proj-h">Your project</h2><Icon icon="ChevronRight" size="var(--v-icon-sm)" className="pa-chev" /></div>
          <p className="pa-proj-name">{byId.progress.name}</p>
          <ol className="pa-seg" aria-hidden="true">{bar.segments.map(s => <li key={s.id} className={`pa-seg-i is-${s.state}`} />)}</ol>
          <p className="pa-proj-now"><span>Now: {bar.now}</span><span className="pa-num">{bar.pct}%</span></p>
        </Card>
      )}

      {show('meetings', 'book') && (meet || canBook) && (
        <Section id="call" title="Your next call" mod={['meetings', 'book']}>
          {meet?.at && meet.biz && <p className="pa-meet-biz" data-biz={meet.biz}><BizBadge look={{ initials: meet.initials, color: meet.color }} size={24} /><span>{meet.short}</span></p>}
          {meet?.at && <p className="pa-big" data-call-when="true">{card.when}</p>}
          {meet?.at && <p className="pa-line" data-phone={meet.phoneCall ? 'true' : undefined} data-call-line="true">{card.line}</p>}
          {asked && <p className="pa-line" data-request="true">{C.requested(callTime(asked))}</p>}
          {meet?.at ? (
            <div className="pa-actions" data-call-phase={card.phase}>
              {card.join && card.joinOpen && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button variant={callOwns ? 'primary' : 'secondary'} href={card.joinOpen ? safeHref(meet.join) : undefined} target="_blank" rel="noreferrer" icon="Camera01" data-action="join">Join</Button></span>}
              {card.phase === 'early' && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button variant={callOwns ? 'primary' : 'secondary'} icon="Calendar" onClick={() => saveIcs(meet)} className="pa-ics" data-action="ics">Add to calendar</Button></span>}
              {card.join && !card.joinOpen && card.phase === 'early' && <span className="pa-join-wait"><Button variant="secondary" icon="Camera01" disabled aria-describedby="pa-join-note" data-action="join">Join</Button><span className="pa-row-line" id="pa-join-note">{card.joinNote}</span></span>}
              {card.phase === 'live' && card.join && <Button variant="secondary" icon="Calendar" onClick={() => saveIcs(meet)} className="pa-ics" data-action="ics">Add to calendar</Button>}
              {card.another && !readOnly && <Button variant="ghost" onClick={() => openSheet('message', { text: C.anotherTimeText })} className="pa-another" data-action="another-time">{C.anotherTime}</Button>}
            </div>
          ) : canBook && !asked && !readOnly ? (
            <div className="pa-actions"><Button variant={callOwns ? 'primary' : 'secondary'} icon="Calendar" onClick={() => openSheet('book')} data-action="book">Book a call</Button></div>
          ) : null}
        </Section>
      )}

      {full && !readOnly && (
        <div className="pa-quick" role="group" aria-label="Quick actions">
          {byId.pay && !byId.pay.locked && <Card className="pa-quick-i" onClick={() => openSheet('pay')} aria-label={`Pay ${byId.pay.amountText}`}><Icon icon="CreditCard01" size="var(--v-icon-md)" /><span>Pay</span></Card>}
          <Card className="pa-quick-i" onClick={() => openSheet('change')} aria-label="Ask for a change"><Icon icon="Pencil01" size="var(--v-icon-md)" /><span>Ask for a change</span></Card>
        </div>
      )}

      {show('planner') && byId.planner && plannerUrl && (
        <Section id="planner" title="Content planner" count={Number(byId.planner.needYou) || 0} mod="planner">
          <p className="pa-line">{byId.planner.needYou ? `${byId.planner.needYou} post${byId.planner.needYou === 1 ? '' : 's'} waiting for your OK` : `${byId.planner.line}.`}</p>
          <div className="pa-actions"><Button href={plannerUrl} variant={plannerOwns ? 'primary' : 'secondary'} icon="Calendar">Open</Button></div>
        </Section>
      )}

      {full && <Section id="feed" title="From Rob">
        {feed.length ? (
          <ul className="pa-feed">
            {feed.slice(0, 5).map(e => <li key={e.id} className="pa-feed-i"><span className="pa-dot" aria-hidden="true" /><span className="pa-feed-text">{e.text}</span><span className="pa-feed-at">{shortDate(e.at)}</span></li>)}
          </ul>
        ) : <p className="pa-line">{C.feedEmpty}</p>}
      </Section>}
    </div>
  );
}
