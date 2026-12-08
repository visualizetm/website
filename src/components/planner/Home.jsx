import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import { COPY } from '../../shared/copy';
import { Media, Empty } from './parts';
import { reviewQueue, weekDots, dayTone, readyToPost, reviewMinutes, rowWhen, shortTitle, shortDate } from '../../lib/plannerView';

/* Home (Planner v2; Less Clutter). The top bar carries the client's logo, their name, "Your planner from Rob" and the gear. Then, in
 * this order: "Hey, Max" and one line (how many posts need their yes and about how long, or that they are all set), one big red
 * Review button while anything waits, Ready to post (approved posts due today or next, flat rows with Post it), This week (seven
 * days, a red dot while a day needs them, green when it is approved), and From Rob as one quiet line. No cards, no counters, no bar. */
export default function HomeScreen({ data, items, today, onReview, onOpen, onDay }) {
  const C = COPY.planner;
  const H = C.home;
  const client = data.client || {};
  const queue = reviewQueue(items);
  const ready = readyToPost(items, today);
  const week = weekDots(items, today);
  const anything = items.length > 0;
  const n = queue.length;

  return (
    <>
      <div className="pl-hello">
        <h1 className="pl-hey">{H.hey(client.firstName)}</h1>
        <p className="pl-lead" role="status">{n ? H.needLine(n, reviewMinutes(n)) : H.allSet}</p>
      </div>

      {n > 0 && <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-review-now" onClick={onReview}>{H.reviewN(n)}</button>}

      {!anything && <Empty {...C.empty.home} kind="home" />}

      {ready.length > 0 && (
        <section className="pl-sec" aria-labelledby="pl-ready-h">
          <h2 className="pl-sec-h" id="pl-ready-h">{H.readyTitle}</h2>
          <ul className="pl-flat">
            {ready.map(item => (
              <li key={item.id} className="pl-frow">
                <span className="pl-frow-thumb"><Media item={item} crop="1x1" /></span>
                <span className="pl-frow-main">
                  <span className="pl-frow-title">{shortTitle(item)}</span>
                  <span className="pl-frow-when is-green">{rowWhen(item, today)}</span>
                </span>
                <span className="pl-frow-end pl-postit-chip">{H.postIt}<ChevronRight width={16} height={16} aria-hidden="true" /></span>
                <button type="button" className="pl-cover v-stretch" onClick={() => onOpen(item)} aria-label={`${H.postIt}: ${shortTitle(item)}, ${rowWhen(item, today)}`}>{H.postIt}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {anything && (
        <section className="pl-sec" aria-labelledby="pl-week-h">
          <h2 className="pl-sec-h" id="pl-week-h">{H.thisWeek}</h2>
          <div className="pl-week">
            {week.map(d => {
              const tone = dayTone(items, d.key);
              return (
                <button key={d.key} type="button" className={`pl-day${d.isToday ? ' is-today' : ''}`} onClick={() => onDay(d.key)} data-tone={tone || 'none'}
                  aria-label={H.dayTone(d.dow, d.day, tone)} aria-current={d.isToday ? 'date' : undefined}>
                  <span className="pl-day-dow" aria-hidden="true">{d.dow.slice(0, 1)}</span>
                  <span className="pl-day-num" aria-hidden="true">{d.day}</span>
                  <span className="pl-dots" aria-hidden="true">{tone && <span className={`pl-dot pl-dot--${tone === 'needs' ? 'needs' : 'ok'}`} />}</span>
                </button>
              );
            })}
          </div>
          {!week.some(d => dayTone(items, d.key)) && <p className="pl-muted">{C.plan.nothingOn(`${shortDate(week[0].key)} to ${shortDate(week[6].key)}`)}</p>}
        </section>
      )}

      {client.welcome && <p className="pl-fromrob-line"><span className="pl-fromrob-who">{H.fromRob}</span> {client.welcome}</p>}
    </>
  );
}
