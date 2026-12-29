import { useEffect, useState } from 'react';
import { Button, ErrorState, SkeletonBlock } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { brandPrimary, callCardState, callTime } from '../../lib/portalApp';
import { buildIcs } from '../../lib/portalIcs';
import { previewPartUrl, previewGet } from '../previewApi';
import { usePortal, usePrimary, Section, BizBadge, bpStyle } from './parts';

/* Our call (portal next, SPEC section 5 and docs/PORTAL-NEXT-DECISIONS.md, decision 28): the card, on /call and where Rob placed it
 * on a page of his, and the open times, on /call in place and in the Ask for a time sheet a button of his opens.
 *   The card   the day and time, how we talk, Join from ten minutes before (the card's one filled button), "Join opens 10 minutes
 *              before." until then, Add to calendar, and Need another time
 *   The times  start times only from the door (`?view=times`), and Ask for this time (`call_request`). It never books: I confirm it,
 *              and Google emails the invite. A time that went meanwhile says so and the times are read again. */
const C = COPY.clientApp.now;
const P = COPY.clientApp.portal;

/** The card follows the clock: a fresh now every thirty seconds while there is a call. */
function useNow(on) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, [on]);
  return now;
}
/** The next call as the door sent it, its link checked, and the clock it is read against. meet is null with none. */
export function useCall() {
  const { byId } = usePortal();
  const m = byId.meetings;
  const now = useNow(!!m?.at);
  return { meet: m?.at ? { ...m, join: safeHref(m.join) } : null, now };
}
/** What can be asked for: { asked: the time they asked for, live: times can be read here, url: the booking page }. */
export function useBooking() {
  const { byId } = usePortal();
  return { asked: byId.book?.request || '', live: !!byId.book?.live, url: safeHref(byId.book?.url) };
}

/** Add to calendar: the existing .ics builder, handed to the device as a file from their tap. */
function saveIcs(meet) {
  const text = buildIcs({ title: meet.phoneCall ? 'Phone call with Rob' : (meet.name || 'Call with Rob'), start: meet.at, end: meet.end, url: meet.join || '' });
  if (!text) return false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = 'call-with-rob.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

/** The Join button's words: what the call runs on, when the link says. */
const joinLabel = (kind) => (kind === 'meet' ? P.joinWith('Google Meet') : kind === 'zoom' ? P.joinWith('Zoom') : C.joinCall);

/** The card, or nothing with no call and no way to ask for one. inPlace: Ask for a time opens the times right here (/call); on a page
 *  of Rob's it opens the sheet. */
export default function CallCard({ inPlace = false }) {
  const { openSheet, toast } = usePortal();
  const mayPrimary = usePrimary();
  const { meet, now } = useCall();
  const { asked, live, url } = useBooking();
  const [times, setTimes] = useState(false);
  const card = callCardState(meet, now);
  if (!meet && !asked && !live && !url) return null;
  const variant = mayPrimary ? 'primary' : 'secondary';
  return (
    <Section id="call" title={C.ourCall} mod={['meetings', 'book']} className="pa-call">
      {meet?.biz && <p className="pa-meet-biz" data-biz={meet.biz}><BizBadge look={{ initials: meet.initials, color: meet.color }} size={24} /><span>{meet.short}</span></p>}
      {meet && <p className="pa-call-when" data-call-when="true">{card.when}</p>}
      {meet && <div className="cl-line"><p className="pa-line" data-phone={meet.phoneCall ? 'true' : undefined} data-call-line="true">{card.line}</p>{card.join && !card.joinOpen && card.phase === 'early' && <p className="pa-line" id="pa-join-note" data-join-note="true">{C.joinSoon}</p>}</div>}
      {!meet && !asked && !times && <p className="pa-line">{C.noCall}</p>}
      {asked && <p className="pa-line" data-request="true">{C.asked(callTime(asked))}</p>}
      {meet ? (
        <div className="stackb" data-call-phase={card.phase}>
          {card.join && card.joinOpen && <span className="pa-bp" style={bpStyle(meet.color ? brandPrimary(meet.color) : '')}><Button size="lg" full variant={variant} href={meet.join} target="_blank" rel="noreferrer" data-action="join">{joinLabel(card.kind)}</Button></span>}
          {(card.phase === 'early' || card.phase === 'live') && <Button full variant="secondary" icon="Calendar" onClick={() => { if (saveIcs(meet)) toast.success(C.calendarAdded); }} className="pa-ics" data-action="ics">{C.addCalendar}</Button>}
          {card.another && <Button full variant="ghost" onClick={() => openSheet('message', { text: P.anotherTimeText })} data-action="another-time">{P.anotherTime}</Button>}
        </div>
      ) : asked ? null
        : inPlace && times ? <OpenTimes />
          : live ? <Button size="lg" full variant={variant} icon="Calendar" onClick={() => (inPlace ? setTimes(true) : openSheet('book'))} data-action="book">{P.askTime}</Button>
            : <BookingPage url={url} />}
    </Section>
  );
}

const BookingPage = ({ url, variant = 'secondary' }) => (url ? <Button full variant={variant} href={url} target="_blank" rel="noreferrer" iconEnd="LinkExternal01" data-action="booking-page">{C.bookingPage}</Button> : null);

/** The open times and Ask for this time. on: read them now (the sheet reads when it opens). onAsked runs once I have the ask. */
export function OpenTimes({ on = true, onAsked }) {
  const { api, post, toast, reload, readOnly } = usePortal();
  const { url } = useBooking();
  const [state, setState] = useState('loading'); // loading | ready | failed
  const [slots, setSlots] = useState([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const [gen, setGen] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    let live = true; setState('loading'); setPick('');
    (readOnly
      ? previewGet(previewPartUrl(api, 'times')).then(r => (r.ok ? r.data : Promise.reject(r.status)))
      : fetch(`${api}${api.includes('?') ? '&' : '?'}view=times`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status))))
      .then(d => { if (!live) return; setSlots((Array.isArray(d?.slots) ? d.slots : []).filter(s => typeof s === 'string' && !Number.isNaN(Date.parse(s))).slice(0, 24)); setState('ready'); })
      .catch(() => { if (live) setState('failed'); });
    return () => { live = false; };
  }, [on, api, gen, readOnly]);
  const send = async () => {
    if (!pick || busy) return;
    setBusy(true); setGone(false);
    const r = await post({ action: 'call_request', start: pick });
    setBusy(false);
    if (r.preview) return;
    if (r.ok) { toast.success(C.asked(callTime(pick))); onAsked?.(); reload(); return; }
    if (r.status === 409 && r.data?.pending) { onAsked?.(); reload(); return; } // they asked on another device: the line says which time
    if (r.status === 409) { setGone(true); setGen(g => g + 1); return; }
    if (r.status !== 401) toast.error(r.status === 429 ? 'That is a lot for one day. Try again tomorrow, or text me.' : C.failed);
  };
  let body;
  if (state === 'loading') body = <div className="pa-slots" aria-busy="true" role="status" aria-label={C.openTimes}>{Array.from({ length: 6 }, (_, i) => <SkeletonBlock key={i} height={52} radius="var(--v-radius-md)" />)}</div>;
  else if (state === 'failed') body = <ErrorState title={C.timesFailed} description={C.timesFailedLine} onRetry={() => setGen(g => g + 1)} className="pa-error" />;
  else if (!slots.length) body = <p className="pa-line" data-no-times="true">{C.noTimes} {C.noTimesLine}</p>;
  else body = (
    <>
      <div className="pa-slots" role="radiogroup" aria-label={C.openTimes}>
        {slots.map(s => { const [day, time] = callTime(s).split(' at '); return <button key={s} type="button" role="radio" aria-checked={pick === s} className={`pa-slot${pick === s ? ' is-on' : ''}`} onClick={() => { setPick(s); setGone(false); }} aria-label={callTime(s)}><span className="pa-slot-day">{day}</span><span className="pa-slot-time">{time}</span></button>; })}
      </div>
      <Button size="lg" full onClick={send} loading={busy} disabled={!pick} data-action="ask-time">{C.askThis}</Button>
    </>
  );
  return (
    <div className="cl-times" data-times={state}>
      <p className="pa-line">{C.askTimeLine}</p>
      {gone && <p className="pa-line is-late" role="alert">{C.timeGone}</p>}
      {body}
      <BookingPage url={url} variant="ghost" />
    </div>
  );
}
