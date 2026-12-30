import { useMemo } from 'react';
import ChevronLeft from '@untitled-ui/icons-react/build/esm/ChevronLeft';
import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import { COPY } from '../../shared/copy';
import { Empty, Media, FlatRow } from './parts';
import { adWhen } from './Ads';
import { slidesOf, carouselAllowed } from '../../shared/slides';
import { weeksOf, monthDots, itemsOn, DOW, feedOrder, monthName, shortDate, longDate, dowIndex, kindOf, rowDot, rowWhen, rowTitle, shortTitle } from '../../lib/plannerView';

/* The pieces of the calendar (Planner v2's Plan; Less Clutter; portal next): the month's name with Previous and Next, the month as
 * weeks, the feed, and one post as a row. src/components/planner/Calendar.jsx puts them together. */

/** The month and its two arrows. `as` is the heading's level: h1 where the calendar is the page, h2 where it is a card on one. */
export function MonthBar({ month, onShift, as: Heading = 'h2' }) {
  const P = COPY.planner.plan;
  return (
    <div className="pl-monthbar">
      <button type="button" className="pl-iconbtn" onClick={() => onShift(-1)} aria-label={P.prevMonth}><ChevronLeft width={18} height={18} aria-hidden="true" /></button>
      <Heading className="pl-month" aria-live="polite">{monthName(month)} {String(month).slice(0, 4)}</Heading>
      <button type="button" className="pl-iconbtn" onClick={() => onShift(1)} aria-label={P.nextMonth}><ChevronRight width={18} height={18} aria-hidden="true" /></button>
    </div>
  );
}

/** A post or an ad as a flat row: its day and time green once approved and red while it needs them, the 10px dot at its end. The
 *  row names a carousel to a screen reader; the picture carries its stack. */
export function CalRow({ item, today, onOpen }) {
  const K = COPY.planner.calendar;
  const dot = rowDot(item);
  const title = rowTitle(item);
  const when = kindOf(item) === 'ad' ? adWhen(item) : rowWhen(item, today);
  const n = slidesOf(item).length;
  const car = carouselAllowed(item) && n > 1 && !item.video?.url ? COPY.carousel.listLine(n) : '';
  return (
    <FlatRow item={item} title={title} when={when} tone={dot === 'needs' ? 'red' : dot === 'approved' ? 'green' : ''} dot={dot || 'none'} onOpen={onOpen}
      label={[title, car, when, dot ? K.dot[dot] : ''].filter(Boolean).join(', ')} end={dot ? <span className={`pl-sdot pl-sdot--${dot}`} aria-hidden="true" /> : null} />
  );
}

/** What one day holds, under a week or a month: its rows, or one line that says there is nothing. */
export function DayRows({ items, day, today, onOpen }) {
  if (!day) return null;
  return (
    <section className="pl-dayitems" aria-label={longDate(day)} aria-live="polite">
      {items.length
        ? <><h3 className="pl-label">{longDate(day)}</h3><ul className="pl-flat">{items.map(i => <CalRow key={i.id} item={i} today={today} onOpen={onOpen} />)}</ul></>
        : <p className="pl-muted">{COPY.planner.plan.nothingOn(shortDate(day))}</p>}
    </section>
  );
}

/** What a day says to a screen reader: the one post by name and where it stands, or how many there are. */
export function dayWhat(list) {
  const K = COPY.planner.calendar;
  if (list.length > 1) return COPY.planner.posts.weekMany(list.length);
  return list.length ? [shortTitle(list[0]), rowDot(list[0]) ? K.dot[rowDot(list[0])] : ''].filter(Boolean).join(', ') : '';
}

/** The month. A day with one post opens it; a day with more lists them underneath; an empty one says so. */
export function MonthGrid({ items, month, today, day, seg, onDay, onOpen }) {
  const P = COPY.planner.posts;
  const weeks = useMemo(() => weeksOf(month), [month]);
  const onView = String(day || '').startsWith(month) ? day : '';
  return (
    <>
      <div className="pl-cal" role="group" aria-label={`${monthName(month)} ${month.slice(0, 4)}`}>
        <div className="pl-cal-head" aria-hidden="true">{DOW.map(d => <span key={d}>{d.slice(0, 1)}</span>)}</div>
        {weeks.map((w, i) => (
          <div key={i} className="pl-cal-week">
            {w.map((key, j) => {
              if (!key) return <span key={j} className="pl-cal-pad" />;
              const list = itemsOn(items, key);
              return (
                <button key={key} type="button" className={`pl-cal-day${key === onView ? ' is-on' : ''}${key === today ? ' is-today' : ''}`} data-day={key}
                  onClick={() => (list.length === 1 ? onOpen(list[0]) : onDay(key))} aria-current={key === today ? 'date' : undefined}
                  aria-pressed={list.length === 1 ? undefined : key === onView} aria-label={P.weekDay(DOW[dowIndex(key)], shortDate(key), dayWhat(list))}>
                  <span className="pl-cal-num" aria-hidden="true">{Number(key.slice(-2))}</span>
                  <span className="pl-dots" aria-hidden="true">{monthDots(items, key, seg).map((t, k) => <span key={k} className={`pl-dot pl-dot--${t}`} />)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <DayRows items={itemsOn(items, onView)} day={onView} today={today} onOpen={onOpen} />
    </>
  );
}

/** Feed: how their profile will look, what is still to go up first, each with its short date. */
export function Feed({ items, onOpen }) {
  const P = COPY.planner;
  const list = feedOrder(items);
  if (!list.length) return <Empty {...P.empty.feed} kind="feed" />;
  return (
    <>
      <p className="pl-muted">{P.plan.feedNote}</p>
      <ul className="pl-feed">
        {list.map(i => (
          <li key={i.id} className="pl-feed-tile">
            <Media item={i} crop="4x5f" />
            <span className={`pl-feed-chip${i.status === 'posted' ? ' is-posted' : i.status === 'review' ? ' is-needs' : ''}`} aria-hidden="true">
              {i.status === 'posted' ? <Check width={12} height={12} /> : null}{shortDate(i.date) || P.post.noDate}
            </span>
            <button type="button" className="pl-cover v-stretch" onClick={() => onOpen(i)} aria-label={[shortTitle(i), shortDate(i.date) || P.post.noDate, i.status === 'posted' ? P.plan.feedPosted : i.status === 'review' ? P.calendar.dot.needs : ''].filter(Boolean).join(', ')} />
          </li>
        ))}
      </ul>
    </>
  );
}
