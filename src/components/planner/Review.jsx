import { useEffect, useMemo, useRef, useState } from 'react';
import CheckCircle from '@untitled-ui/icons-react/build/esm/CheckCircle';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Copy01 from '@untitled-ui/icons-react/build/esm/Copy01';
import Download01 from '@untitled-ui/icons-react/build/esm/Download01';
import Bell01 from '@untitled-ui/icons-react/build/esm/Bell01';
import CalendarDate from '@untitled-ui/icons-react/build/esm/CalendarDate';
import { COPY } from '../../shared/copy';
import { Layer, Sheet, Media, Carousel, Avatar, handleOf } from './parts';
import { reviewQueue, whenWords, shortTitle, kindOf, calendarList, rowWhen } from '../../lib/plannerView';
import { carouselNote } from '../../lib/carousel';
import { slidesOf, carouselAllowed } from '../../shared/slides';
import { formatOf } from '../../lib/posts';
import { saveMedia, saveMany } from '../../lib/share';

/* Review (Planner v2; Less Clutter: the dedicated approve or deny page). Focused: the top bar is X, "1 of 6" and the progress line.
 * Only the post shows here: the account row, the picture full width at 4:5 (a carousel swipes; its arrows are a computer's, outside
 * the picture), the dots and "Swipe for all 7", and Rob's note as one line above it when he left one. No caption, no hashtags. The
 * bar: Ask for a change and Approve. Approve, once the server answers ok, shows the Approved screen (how it goes out: the day and time,
 * the caption and the hashtags each with Copy, Save N to photos, Next). Ask for a change is the sheet; once sent it moves on. After the
 * last post: All caught up. A failed call keeps the post on screen with the error and Retry, never skips it.
 * Rob's preview (decide null) shows the post and a quiet line in place of the bar, and "See what they see after approving" opens the
 * Approved screen without writing anything. */

export const REASONS = ['photo', 'words', 'date', 'other'];

/** The change sheet: what should change (the picture, naming the slide on view; the words; the day or time; something else), an optional
 *  line, Send. The same request-change body as before: { reason, note }, a reason alone is enough and its words become the note. */
export function ChangeSheet({ onClose, onSend, slideLine = '' }) {
  const T = COPY.planner.change;
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    if (!reason && !note.trim()) { setError(T.needOne); return; }
    setBusy(true); setError('');
    const r = await onSend({ reason, note: note.trim() || T.reasons[reason] });
    setBusy(false);
    if (r !== true) setError(typeof r === 'string' ? r : COPY.planner.review.failed);
  };
  return (
    <Sheet title={T.title} onClose={onClose} busy={busy} className="pl-changesheet" foot={(
      <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-send-change" onClick={send} disabled={busy} aria-busy={busy ? 'true' : undefined}>{busy ? T.sending : T.send}</button>
    )}>
      <ul className="pl-setrows" role="radiogroup" aria-label={T.title}>
        {REASONS.map(id => (
          <li key={id} role="none">
            <button type="button" role="radio" aria-checked={reason === id} className={`pl-setrow pl-reason${reason === id ? ' is-on' : ''}`} data-reason={id} onClick={() => { setReason(reason === id ? '' : id); setError(''); }}>
              <span className="pl-setrow-name">{T.rows[id]}{id === 'photo' && slideLine && <span className="pl-reason-sub">{slideLine}</span>}</span>
              {reason === id && <Check width={18} height={18} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="pl-field">
        <label className="pl-label" htmlFor="pl-change-note">{T.more}</label>
        <textarea id="pl-change-note" className="pl-textarea" rows={3} maxLength={500} value={note} placeholder={T.notePlaceholder} onChange={(e) => { setNote(e.target.value.slice(0, 500)); setError(''); }} />
      </div>
      {error && <p className="pl-formerr" role="alert">{error}</p>}
    </Sheet>
  );
}

const failText = (r) => (r === 'limit' ? COPY.planner.toast.tooMany : COPY.planner.review.failed);
const kindLine = (item) => {
  const K = COPY.planner.kinds;
  const n = slidesOf(item).length;
  if (kindOf(item) === 'ad') return K.ad;
  if (carouselAllowed(item) && n > 1 && !item.video?.url) return COPY.planner.review.carouselLine(n);
  const f = formatOf(item);
  return f === 'video' ? K.reel : f === 'story' ? K.story : K.post;
};

/** The post as they review it: the account row, the creative, the carousel's dots and "Swipe for all N". */
function ReviewPost({ item, client, onSlide }) {
  const R = COPY.planner.review;
  const pics = slidesOf(item);
  const carousel = carouselAllowed(item) && pics.length > 1 && !item.video?.url;
  return (
    <article className="pl-rpost" aria-label={R.thePost}>
      <header className="pl-rpost-head">
        <Avatar client={client} size={32} />
        <span className="pl-rpost-who"><span className="pl-rpost-handle">{handleOf(client)}</span><span className="pl-rpost-kind">{kindLine(item)}</span></span>
      </header>
      <div className="pl-rpost-media">{carousel ? <Carousel key={item.id} slides={pics} onIndex={onSlide} /> : <Media item={item} />}</div>
      {carousel && <p className="pl-rpost-swipe">{R.swipe(pics.length)}</p>}
    </article>
  );
}

/** Approved: how it goes out. The day and time in words; the reminder line while their post alert is on; the caption and the hashtags
 *  each with its own Copy; Save N to photos and Next. An ad shows only its day and Next (Rob runs ads; they never post one). */
export function ApprovedCard({ item, client, today, left, onNext, toast, preview = false }) {
  const A = COPY.planner.approved;
  const ad = kindOf(item) === 'ad';
  const caption = String(item.caption || '').trim();
  const tags = String(item.hashtags || '').trim();
  const pics = slidesOf(item);
  const many = carouselAllowed(item) && pics.length > 1 && !item.video?.url;
  const media = item.video?.url ? { url: item.video.url, kind: 'video' } : pics[0]?.url ? { url: pics[0].url, kind: 'image' } : null;
  const canSave = !ad && !preview && !!media && item.allowDownload !== false;
  const [copied, setCopied] = useState('');
  const [saving, setSaving] = useState('');
  const topRef = useRef(null);
  useEffect(() => { topRef.current?.focus({ preventScroll: true }); }, []);
  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); toast?.(COPY.planner.toast.copied); setTimeout(() => setCopied(''), 2400); } catch { toast?.(COPY.planner.toast.failed); }
  };
  const save = async () => {
    if (saving) return;
    setSaving('busy');
    const r = many
      ? await saveMany({ urls: pics.map(x => x.url), business: client?.displayName || '', date: item.date })
      : await saveMedia({ url: media.url, kind: media.kind });
    setSaving('');
    if (r.outcome === 'cancelled') return;
    if (many ? !(r.failed || []).length : ['shared', 'downloaded', 'fallback'].includes(r.outcome)) toast?.(many ? COPY.carousel.savedN(pics.length) : COPY.planner.toast.saved);
    else toast?.(COPY.planner.toast.failed);
  };
  const when = whenWords(item, today);
  return (
    <div className="pl-approved" ref={topRef} tabIndex={-1} data-approved={item.id}>
      <div className="pl-approved-head">
        <span className="pl-approved-thumb"><Media item={item} crop="1x1" /></span>
        <span className="pl-approved-what">
          <span className="pl-approved-ok"><Check width={16} height={16} aria-hidden="true" />{A.approved}</span>
          <h2 className="pl-approved-title">{A.title}</h2>
        </span>
      </div>
      <div className="pl-approved-when">
        <CalendarDate width={18} height={18} aria-hidden="true" />
        <span className="pl-approved-when-text">
          <span className="pl-approved-day">{ad ? A.adFrom(when || A.soon) : (when || A.soon)}</span>
          {!ad && client?.alerts?.today !== false && <span className="pl-muted pl-approved-remind"><Bell01 width={14} height={14} aria-hidden="true" />{A.remind}</span>}
        </span>
      </div>
      {!ad && caption && (
        <section className="pl-approved-block" aria-labelledby={`pl-cap-${item.id}`}>
          <div className="pl-approved-block-head"><h3 className="pl-label" id={`pl-cap-${item.id}`}>{A.caption}</h3><button type="button" className="pl-btn pl-btn--secondary pl-btn--sm pl-copy-caption" onClick={() => copy('caption', caption)}><Copy01 width={16} height={16} aria-hidden="true" />{copied === 'caption' ? A.copied : A.copy}</button></div>
          <p className="pl-approved-text">{caption}</p>
        </section>
      )}
      {!ad && tags && (
        <section className="pl-approved-block" aria-labelledby={`pl-tags-${item.id}`}>
          <div className="pl-approved-block-head"><h3 className="pl-label" id={`pl-tags-${item.id}`}>{A.hashtags}</h3><button type="button" className="pl-btn pl-btn--secondary pl-btn--sm pl-copy-tags" onClick={() => copy('tags', tags)}><Copy01 width={16} height={16} aria-hidden="true" />{copied === 'tags' ? A.copied : A.copy}</button></div>
          <p className="pl-approved-text pl-approved-tags">{tags}</p>
        </section>
      )}
      <Layer>
        <div className="pl-actionbar" role="region" aria-label={A.title}>
          {canSave && <button type="button" className="pl-btn pl-btn--secondary pl-btn--lg pl-save" onClick={save} disabled={!!saving} aria-busy={saving ? 'true' : undefined}><Download01 width={18} height={18} aria-hidden="true" />{many ? A.saveN(pics.length) : A.saveOne}</button>}
          <button type="button" className="pl-btn pl-btn--lg pl-next" onClick={onNext}>{left > 0 ? A.next(left) : A.done}</button>
        </div>
      </Layer>
    </div>
  );
}

export default function ReviewScreen({ items, client, decide, onDone, onPos, onCalendar, toast, today, startAt = '' }) {
  const R = COPY.planner.review;
  /* The queue, once: the ids in date order at the moment Review opened; a row in Calendar opens it at its own post. */
  const [ids] = useState(() => { const q = reviewQueue(items).map(i => i.id); const k = q.indexOf(startAt); return k > 0 ? [...q.slice(k), ...q.slice(0, k)] : q; });
  const byId = useMemo(() => Object.fromEntries(items.map(i => [i.id, i])), [items]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState('review'); // review | approved
  const [tally, setTally] = useState({ approved: 0, changed: 0 });
  const [answered, setAnswered] = useState([]); // [{ id, how }] for the progress line
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(null);
  const [asking, setAsking] = useState(false);
  const [slide, setSlide] = useState(0); // the carousel's picture on view: a change note names it (carousel job)
  const topRef = useRef(null);
  const done = idx >= ids.length;
  const item = done ? null : byId[ids[idx]];
  const left = ids.length - idx - 1;

  useEffect(() => { onPos?.(done || !ids.length ? null : { i: idx + 1, n: ids.length }); }, [idx, done, ids.length, onPos]);
  useEffect(() => () => onPos?.(null), [onPos]);
  useEffect(() => { setSlide(0); topRef.current?.focus({ preventScroll: true }); try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { /* old browsers */ } }, [idx, phase]);

  const mark = (how) => { setAnswered(a => [...a.filter(x => x.id !== ids[idx]), { id: ids[idx], how }]); };
  const advance = () => { setError(''); setRetry(null); setPhase('review'); setIdx(i => i + 1); };
  const run = async (action, extra) => {
    setBusy(true); setError('');
    const r = await decide(item, action, extra);
    setBusy(false);
    if (r === 'ok') {
      if (action === 'approve') { setTally(t => ({ ...t, approved: t.approved + 1 })); mark('approved'); setPhase('approved'); }
      else { setTally(t => ({ ...t, changed: t.changed + 1 })); mark('changed'); advance(); }
      return true;
    }
    if (r === 'stale') { advance(); return true; } // not waiting on them any more: nothing to answer
    setError(failText(r)); setRetry({ action, extra });
    return failText(r);
  };
  const sendChange = async (extra) => {
    const r = await run('request-change', carouselNote(item, slide, extra));
    if (r === true) setAsking(false);
    return r;
  };
  const progress = ids.length > 0 && (
    <ol className="pl-progress" aria-hidden="true">
      {ids.map((id, i) => { const a = answered.find(x => x.id === id); return <li key={id} className={`pl-progress-seg${a ? (a.how === 'approved' ? ' is-ok' : ' is-done') : i === idx ? ' is-now' : ''}`} />; })}
    </ol>
  );

  /* Nothing waiting when Review opened. */
  if (!ids.length) {
    return (
      <div className="pl-screen pl-review-done pl-review-none" ref={topRef} tabIndex={-1}>
        <span className="pl-done-icon"><CheckCircle width={40} height={40} aria-hidden="true" /></span>
        <h2 className="pl-done-title">{R.noneTitle}</h2>
        <p className="pl-lead" role="status">{R.noneBody}</p>
        {onCalendar && <button type="button" className="pl-btn pl-btn--lg pl-btn--full" onClick={onCalendar}>{R.seeCalendar}</button>}
      </div>
    );
  }
  if (done) {
    const going = calendarList(items.filter(i => i.status === 'approved'), today, 'posts').week;
    return (
      <div className="pl-screen pl-review-done" ref={topRef} tabIndex={-1}>
        {progress}
        <span className="pl-done-icon"><CheckCircle width={40} height={40} aria-hidden="true" /></span>
        <h2 className="pl-done-title">{R.doneTitle}</h2>
        <p className="pl-lead" role="status">{tally.approved || tally.changed ? R.doneLine(tally.approved, tally.changed) : R.doneNone}</p>
        {tally.changed > 0 && <p className="pl-muted">{R.changeNote}</p>}
        {going.length > 0 && (
          <section className="pl-sec" aria-labelledby="pl-going-h">
            <h3 className="pl-sec-h" id="pl-going-h">{R.goingOut}</h3>
            <ul className="pl-flat">{going.map(i => (
              <li key={i.id} className="pl-frow">
                <span className="pl-frow-thumb"><Media item={i} crop="1x1" /></span>
                <span className="pl-frow-main"><span className="pl-frow-title">{shortTitle(i)}</span><span className="pl-frow-when is-green">{rowWhen(i, today)}</span></span>
              </li>
            ))}</ul>
          </section>
        )}
        <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-back-home" onClick={onDone}>{R.backHome}</button>
      </div>
    );
  }
  if (!item) return null;

  if (phase === 'approved') {
    return (
      <div className="pl-screen pl-review pl-review--approved" ref={topRef} tabIndex={-1}>
        {progress}
        <ApprovedCard key={item.id} item={item} client={client} today={today} left={left} onNext={advance} toast={toast} preview={!decide} />
      </div>
    );
  }
  const n = slidesOf(item).length;
  return (
    <div className="pl-screen pl-review" ref={topRef} tabIndex={-1} aria-label={R.of(idx + 1, ids.length)}>
      {progress}
      {item.note && <p className="pl-robnote-line"><span className="pl-fromrob-who">{COPY.planner.post.fromRob}</span> {item.note}</p>}
      <ReviewPost item={item} client={client} onSlide={setSlide} />
      {error && (
        <div className="pl-review-err" role="alert">
          <p>{error}</p>
          {retry && <button type="button" className="pl-btn pl-btn--secondary" onClick={() => run(retry.action, retry.extra)} disabled={busy}>{R.retry}</button>}
        </div>
      )}
      {decide ? (
        <Layer>
          <div className="pl-actionbar" role="region" aria-label={R.title}>
            <button type="button" className="pl-btn pl-btn--secondary pl-btn--lg pl-ask" onClick={() => setAsking(true)} disabled={busy}>{R.change}</button>
            <button type="button" className="pl-btn pl-btn--lg pl-approve" onClick={() => run('approve')} disabled={busy} aria-busy={busy ? 'true' : undefined}><Check width={18} height={18} aria-hidden="true" />{R.approve}</button>
          </div>
        </Layer>
      ) : (
        <div className="pl-preview-note">
          <p className="pl-muted">{R.previewLine}</p>
          <button type="button" className="pl-linkbtn pl-preview-approved" onClick={() => setPhase('approved')}>{R.previewApproved}</button>
        </div>
      )}
      {asking && <ChangeSheet onClose={() => setAsking(false)} onSend={sendChange} slideLine={n > 1 ? R.pictureOf(slide + 1, n) : ''} />}
    </div>
  );
}

export const reviewStyles = `
  .pl-progress { display: flex; gap: var(--v-space-1); list-style: none; margin: 0; padding: 0; }
  .pl-progress-seg { flex: 1; height: 4px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pl-progress-seg.is-done { background: var(--v-text-2); }
  .pl-progress-seg.is-ok { background: var(--v-status-booked-solid); }
  .pl-progress-seg.is-now { background: var(--v-red); }
  .pl-review:focus, .pl-review-done:focus, .pl-approved:focus { outline: none; }
  .pl-rpost { display: flex; flex-direction: column; gap: var(--v-space-2); width: 100%; max-width: 480px; margin: 0 auto; }
  .pl-rpost-head { display: flex; align-items: center; gap: var(--v-space-2); }
  .pl-rpost-who { display: flex; flex-direction: column; min-width: 0; }
  .pl-rpost-handle { font-weight: var(--v-weight-semibold); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }
  .pl-rpost-kind { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .pl-rpost-media .pl-media, .pl-rpost-media .pl-car-track, .pl-rpost-media .pl-car-slide { border-radius: 16px; }
  .pl-rpost-swipe { margin: 0; text-align: center; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  /* A carousel's arrows are a computer's, and sit fully outside the picture; a phone swipes. */
  .pl-rpost .pl-car-btn { display: none; }
  @media (min-width: 768px) {
    .pl-rpost .pl-car { overflow: visible; }
    .pl-rpost .pl-car-btn { display: inline-flex; top: 50%; transform: translateY(-50%); }
    .pl-rpost .pl-car-prev { left: auto; right: calc(100% + var(--v-space-3)); }
    .pl-rpost .pl-car-next { right: auto; left: calc(100% + var(--v-space-3)); }
    .pl-rpost .pl-car-btn:disabled { visibility: hidden; }
  }
  .pl-robnote-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .pl-review-err { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--v-space-3); padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-status-danger-soft); color: var(--v-status-danger-text); border: 1px solid color-mix(in srgb, var(--v-status-danger-text) 35%, transparent); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pl-actionbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--v-z-sticky); display: flex; gap: var(--v-space-2); justify-content: center; padding: var(--v-space-3) var(--v-gutter-r) calc(var(--v-space-3) + var(--v-inset-bottom)) var(--v-gutter-l); background: var(--v-bar); border-top: 1px solid var(--v-border); }
  .pl-actionbar .pl-btn { flex: 1; max-width: 240px; min-height: 56px; }
  .pl-preview-note { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-2); text-align: center; }
  .pl-linkbtn { min-height: var(--v-tap); padding: 0 var(--v-space-2); border: 0; background: transparent; color: var(--v-text); font: inherit; font-weight: var(--v-weight-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .pl-review-done { align-items: stretch; gap: var(--v-space-4); }
  .pl-done-icon { color: var(--v-status-booked-text); align-self: flex-start; margin-top: var(--v-space-4); }
  .pl-done-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: none; }
  .pl-reason { justify-content: space-between; }
  .pl-reason.is-on { color: var(--v-red-highlight); }
  .pl-reason-sub { display: block; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-regular); color: var(--v-text-3); }
  .pl-approved { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .pl-approved-head { display: flex; align-items: center; gap: var(--v-space-3); }
  .pl-approved-thumb { flex: 0 0 72px; width: 72px; height: 72px; border-radius: var(--v-radius-md); overflow: hidden; }
  .pl-approved-thumb .pl-media { width: 100%; height: 100%; }
  .pl-approved-what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .pl-approved-ok { display: inline-flex; align-items: center; gap: var(--v-space-1); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-status-booked-text); }
  .pl-approved-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: none; }
  .pl-approved-when { display: flex; align-items: flex-start; gap: var(--v-space-3); padding: var(--v-space-3) 0; border-top: 1px solid var(--v-border); border-bottom: 1px solid var(--v-border); color: var(--v-text-2); }
  .pl-approved-when-text { display: flex; flex-direction: column; gap: 2px; }
  .pl-approved-day { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .pl-approved-remind { display: inline-flex; align-items: center; gap: var(--v-space-1); }
  .pl-approved-block { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .pl-approved-block-head { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); }
  .pl-approved-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); }
  .pl-approved-tags { color: var(--v-status-progress-text); }
  .pl-opt { text-transform: none; letter-spacing: 0; font-weight: var(--v-weight-regular); color: var(--v-text-3); }
`;
