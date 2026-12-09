import { useState } from 'react';
import DotsHorizontal from '@untitled-ui/icons-react/build/esm/DotsHorizontal';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import { COPY } from '../../shared/copy';
import { Segmented, Media, Sheet, Empty } from './parts';
import { MonthBar, MonthGrid, Feed } from './Plan';
import { slidesOf, carouselAllowed } from '../../shared/slides';
import { calendarList, calendarCounts, rowDot, rowWhen, shortTitle, kindOf } from '../../lib/plannerView';

/* Calendar (Less Clutter; it was Plan and Ads). The month with Previous and Next, one line with a red dot (how many need their yes)
 * and a green dot (how many are approved), one segment (Posts and Ads with their counts), then flat rows grouped This week, Coming up
 * and Earlier: a thumbnail, a short title, the day and time and a 10px dot (red needs you, green approved, grey up already). The
 * month grid and the feed are other views in the more menu; the list is the default. A row that needs a yes opens Review at that post,
 * any other opens its page (Post it when approved). */
const VIEW_KEY = 'vz_planner_view';
const VIEWS = ['list', 'month', 'feed'];
const readView = () => { try { const v = localStorage.getItem(VIEW_KEY); return VIEWS.includes(v) ? v : 'list'; } catch { return 'list'; } };
const writeView = (v) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };

function Row({ item, today, onOpen }) {
  const K = COPY.planner.calendar;
  const dot = rowDot(item);
  const title = shortTitle(item);
  const when = rowWhen(item, today);
  const n = slidesOf(item).length;
  const car = carouselAllowed(item) && n > 1 && !item.video?.url ? COPY.carousel.listLine(n) : ''; // the carousel rule: the row names it (and the thumbnail carries the stack)
  return (
    <li className="pl-frow" data-dot={dot || 'none'}>
      <span className="pl-frow-thumb"><Media item={item} crop="1x1" /></span>
      <span className="pl-frow-main">
        <span className="pl-frow-title">{title}</span>
        {when && <span className="pl-frow-when">{when}</span>}
      </span>
      {dot && <span className={`pl-sdot pl-sdot--${dot}`} aria-hidden="true" />}
      <button type="button" className="pl-cover v-stretch" onClick={() => onOpen(item)} aria-label={[title, car, when, dot ? K.dot[dot] : ''].filter(Boolean).join(', ')}>{title}</button>
    </li>
  );
}

export default function CalendarScreen({ items, month, today, day, seg, onSeg, onShift, onOpen, onReviewAt }) {
  const C = COPY.planner;
  const K = C.calendar;
  const [view, setView] = useState(readView);
  const [menu, setMenu] = useState(false);
  const [onDay, setOnDay] = useState(day || today);
  const counts = calendarCounts(items);
  const want = seg === 'ads' ? 'ad' : 'post';
  const segItems = items.filter(i => kindOf(i) === want);
  const groups = calendarList(items, today, seg);
  const open = (item) => (item.status === 'review' && onReviewAt ? onReviewAt(item) : onOpen(item));
  const pick = (v) => { setView(v); writeView(v); setMenu(false); };
  const list = (title, rows, id) => rows.length > 0 && (
    <section className="pl-sec" aria-labelledby={`pl-cal-${id}`} key={id}>
      <h2 className="pl-sec-h" id={`pl-cal-${id}`}>{title}</h2>
      <ul className="pl-flat">{rows.map(i => <Row key={i.id} item={i} today={today} onOpen={open} />)}</ul>
    </section>
  );
  return (
    <>
      <div className="pl-calhead">
        <MonthBar month={month} onShift={onShift} />
        <button type="button" className="pl-iconbtn pl-cal-more" onClick={() => setMenu(true)} aria-label={K.views} aria-haspopup="dialog"><DotsHorizontal width={20} height={20} aria-hidden="true" /></button>
      </div>
      {(counts.needs > 0 || counts.approved > 0) && (
        <p className="pl-dotline">
          {counts.needs > 0 && <span><span className="pl-sdot pl-sdot--needs" aria-hidden="true" />{K.needLine(counts.needs)}</span>}
          {counts.approved > 0 && <span><span className="pl-sdot pl-sdot--approved" aria-hidden="true" />{K.approvedLine(counts.approved)}</span>}
        </p>
      )}
      <Segmented label={K.segLabel} full value={seg} onChange={onSeg} options={[{ id: 'posts', label: `${K.posts} ${counts.posts}` }, { id: 'ads', label: `${K.ads} ${counts.ads}` }]} />
      {!segItems.length ? <Empty title={seg === 'ads' ? K.noAdsTitle : K.emptyTitle} body={seg === 'ads' ? K.noAdsBody : K.emptyBody} kind={seg === 'ads' ? 'ads' : 'calendar'} />
        : view === 'month' ? <MonthGrid items={segItems} month={month} today={today} day={onDay} onPick={setOnDay} onOpen={open} />
          : view === 'feed' ? <Feed items={segItems} onOpen={open} />
            : <>{list(K.thisWeek, groups.week, 'week')}{list(K.comingUp, groups.later, 'later')}{list(K.earlier, groups.earlier, 'earlier')}</>}
      {menu && (
        <Sheet title={K.views} onClose={() => setMenu(false)}>
          <ul className="pl-setrows" role="radiogroup" aria-label={K.views}>
            {VIEWS.map(v => (
              <li key={v} role="none"><button type="button" role="radio" aria-checked={view === v} className="pl-setrow" onClick={() => pick(v)}>
                <span className="pl-setrow-name">{K.view[v]}</span>{view === v && <Check width={18} height={18} aria-hidden="true" />}
              </button></li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
