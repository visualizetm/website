import { useState } from 'react';
import DotsHorizontal from '@untitled-ui/icons-react/build/esm/DotsHorizontal';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import { COPY } from '../../shared/copy';
import { Segmented, Sheet, Empty, ErrorBox, Skeleton, radioKeys } from './parts';
import { MonthBar, MonthGrid, Feed, CalRow } from './Plan';
import { calendarRows, calendarCounts, kindOf } from '../../lib/plannerView';

/* Calendar (Less Clutter; portal next, milestone 3). The month with Previous and Next and the menu of other views, one segment (Posts
 * and Ads with their counts), one line with a red dot (how many need their yes) and a green dot (how many are approved), then the
 * view: a list (from today on, what is behind today last under Earlier this month), the month, or the feed. A row or a day opens the
 * post's page. The view they pick is kept on this device; with none picked it is the list on a phone and the month on a computer.
 *
 * It is a card on Posts inside the portal and the Calendar tab on the standalone page: `heading` is the only difference. Where it
 * stands (the month, the segment, the day, the view) belongs to the page, so a visit to a post and back changes nothing. */
const VIEW_KEY = 'vz_planner_view';
const VIEWS = ['list', 'month', 'feed'];
/** The view kept on this device, else the one the width calls for. */
export const readView = (wide) => { let v = ''; try { v = localStorage.getItem(VIEW_KEY); } catch { /* private mode */ } return VIEWS.includes(v) ? v : wide ? 'month' : 'list'; };
const writeView = (v) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* the choice lasts this visit */ } };

export default function CalendarView({ items, month, monthState = 'ready', today, wide = false, ui, onUi, onShift, onOpen, onRetry, heading = 'h2' }) {
  const C = COPY.planner;
  const K = C.calendar;
  const [menu, setMenu] = useState(false);
  const seg = ui.seg === 'ads' ? 'ads' : 'posts';
  const picked = ui.view || readView(wide);
  const view = seg === 'ads' && picked === 'feed' ? 'list' : picked; // the feed is their profile: an ad is never on it
  const counts = calendarCounts(items);
  const segItems = items.filter(i => kindOf(i) === (seg === 'ads' ? 'ad' : 'post'));
  const { rows, earlier } = calendarRows(items, today, seg, month);
  const pick = (v) => { onUi({ view: v }); writeView(v); setMenu(false); };
  return (
    <>
      <div className="pl-calhead">
        <MonthBar month={month} onShift={(by) => { onUi({ day: '' }); onShift(by); }} as={heading} />
        <button type="button" className="pl-iconbtn pl-cal-more" onClick={() => setMenu(true)} aria-label={K.views} aria-haspopup="dialog"><DotsHorizontal width={18} height={18} aria-hidden="true" /></button>
      </div>
      <Segmented label={K.segLabel} full value={seg} onChange={(v) => onUi({ seg: v, day: '' })} options={[{ id: 'posts', label: K.posts, count: counts.posts }, { id: 'ads', label: K.ads, count: counts.ads }]} />
      {(counts.needs > 0 || counts.approved > 0) && (
        <p className="pl-dotline">
          {counts.needs > 0 && <span><span className="pl-sdot pl-sdot--needs" aria-hidden="true" />{K.needLine(counts.needs)}</span>}
          {counts.approved > 0 && <span><span className="pl-sdot pl-sdot--approved" aria-hidden="true" />{K.approvedLine(counts.approved)}</span>}
        </p>
      )}
      {!segItems.length && monthState === 'loading' ? <Skeleton kind="ideas" />
        : !segItems.length && monthState === 'error' ? <ErrorBox title={C.fail.title} body={C.fail.body} onRetry={onRetry} />
          : !segItems.length ? <Empty title={seg === 'ads' ? K.noAdsTitle : K.emptyTitle} body={seg === 'ads' ? K.noAdsBody : K.emptyBody} kind={seg === 'ads' ? 'ads' : 'calendar'} />
            : view === 'month' ? <MonthGrid items={segItems} month={month} today={today} day={ui.day || ''} seg={seg} onDay={(day) => onUi({ day })} onOpen={onOpen} />
              : view === 'feed' ? <Feed items={segItems} onOpen={onOpen} />
                : (
                  <>
                    {rows.length > 0 && <ul className="pl-flat" data-list="rows">{rows.map(i => <CalRow key={i.id} item={i} today={today} onOpen={onOpen} />)}</ul>}
                    {earlier.length > 0 && (
                      <section className="pl-sec" aria-labelledby="pl-cal-earlier">
                        <h2 className="pl-label" id="pl-cal-earlier">{K.earlier}</h2>
                        <ul className="pl-flat">{earlier.map(i => <CalRow key={i.id} item={i} today={today} onOpen={onOpen} />)}</ul>
                      </section>
                    )}
                  </>
                )}
      {menu && (
        <Sheet title={K.views} onClose={() => setMenu(false)}>
          <ul className="pl-setrows" role="radiogroup" aria-label={K.views} onKeyDown={radioKeys}>
            {VIEWS.map(v => (
              <li key={v} role="none"><button type="button" role="radio" aria-checked={picked === v} className="pl-setrow" onClick={() => pick(v)}>
                <span className="pl-setrow-name">{K.view[v]}</span>{picked === v && <Check width={18} height={18} aria-hidden="true" />}
              </button></li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
