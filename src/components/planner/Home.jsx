import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import { COPY } from '../../shared/copy';
import { Empty, FlatRow } from './parts';
import { DayRows, dayWhat } from './Plan';
import { weekDots, dayTone, readyToPost, toPostToday, rowWhen, shortTitle, shortDate, itemsOn, weekSpan } from '../../lib/plannerView';

/* The top of a client's posts (Planner v2's Home; Less Clutter; portal next, milestone 3), in this order: one filled Review button
 * while anything waits, Ready to post (approved posts due today or next, three at most, each with Post it), This week (seven days, a
 * red dot while a day needs them, green when it is approved). Posts inside the portal draws these pieces with the ideas and the
 * calendar beside them; the standalone page's Home draws them under its hello. My welcome is last on either. */

/** quiet: another button on the page is the filled one right now. */
export function ReviewButton({ n, onReview, quiet = false }) {
  return n > 0 ? <button type="button" className={`pl-btn pl-btn--lg pl-btn--full pl-review-now${quiet ? ' pl-btn--secondary' : ''}`} onClick={onReview}>{COPY.planner.home.reviewN(n)}</button> : null;
}

export function ReadyToPost({ items, today, onOpen }) {
  const H = COPY.planner.home;
  const ready = readyToPost(items, today);
  if (!ready.length) return null;
  return (
    <section className="pl-sec" aria-labelledby="pl-ready-h">
      <h2 className="pl-sec-h" id="pl-ready-h">{H.readyTitle}</h2>
      <ul className="pl-flat">
        {ready.map(item => (
          <FlatRow key={item.id} item={item} title={shortTitle(item)} when={rowWhen(item, today)} tone="green" onOpen={onOpen} label={`${H.postIt}: ${shortTitle(item)}, ${rowWhen(item, today)}`}
            end={<span className="pl-frow-end pl-postit-chip" aria-hidden="true">{H.postIt}<ChevronRight width={16} height={16} /></span>} />
        ))}
      </ul>
    </section>
  );
}

/** Monday to Sunday. A day with one post opens it; a day with more lists them under the week; an empty one says so. */
export function ThisWeek({ items, today, day, onDay, onOpen }) {
  const C = COPY.planner;
  const week = weekDots(items, today);
  const onView = week.some(d => d.key === day) ? day : '';
  const any = week.some(d => itemsOn(items, d.key).length);
  return (
    <section className="pl-sec" aria-labelledby="pl-week-h">
      <h2 className="pl-sec-h" id="pl-week-h">{C.home.thisWeek}</h2>
      <div className="pl-week">
        {week.map(d => {
          const list = itemsOn(items, d.key);
          const tone = dayTone(items, d.key);
          return (
            <button key={d.key} type="button" className={`pl-day${d.isToday ? ' is-today' : ''}${onView === d.key ? ' is-on' : ''}`} data-day={d.key} data-tone={tone || 'none'}
              onClick={() => (list.length === 1 ? onOpen(list[0]) : onDay(d.key))} aria-pressed={list.length === 1 ? undefined : onView === d.key} aria-current={d.isToday ? 'date' : undefined}
              aria-label={C.posts.weekDay(d.dow, shortDate(d.key), dayWhat(list))}>
              <span className="pl-day-dow" aria-hidden="true">{d.dow.slice(0, 1)}</span>
              <span className="pl-day-num" aria-hidden="true">{d.day}</span>
              <span className="pl-dots" aria-hidden="true">{tone && <span className={`pl-dot pl-dot--${tone === 'needs' ? 'needs' : 'ok'}`} />}</span>
            </button>
          );
        })}
      </div>
      {any ? <DayRows items={itemsOn(items, onView)} day={onView} today={today} onOpen={onOpen} /> : <p className="pl-muted">{C.plan.nothingOn(weekSpan(today))}</p>}
    </section>
  );
}

/** My welcome, once and last. */
export function FromMe({ text }) {
  return text ? <section className="pl-sec pl-fromme" aria-labelledby="pl-fromme-h"><h2 className="pl-sec-h" id="pl-fromme-h">{COPY.planner.posts.fromRob}</h2><p className="pl-words">{text}</p></section> : null;
}
/** Nothing is made yet, this month or near it. */
export function OnTheWay() {
  const P = COPY.planner.posts;
  return <Empty title={P.wayTitle} body={P.wayBody} kind="home" />;
}

/** The standalone page's Home tab. */
export default function HomeScreen({ client, items, queue, today, day, onDay, onReview, onOpen }) {
  const C = COPY.planner;
  const n = queue.length;
  return (
    <>
      <div className="pl-hello">
        <h1 className="pl-hey">{C.home.hey(client?.firstName)}</h1>
        <p className="pl-lead" role="status">{n ? C.posts.needLine(n) : toPostToday(items, today) ? C.posts.todayLine(toPostToday(items, today)) : C.posts.noneLine}</p>
      </div>
      <ReviewButton n={n} onReview={onReview} />
      {!items.length && <OnTheWay />}
      <ReadyToPost items={items} today={today} onOpen={onOpen} />
      {items.length > 0 && <ThisWeek items={items} today={today} day={day} onDay={onDay} onOpen={onOpen} />}
      <FromMe text={client?.welcome} />
    </>
  );
}
