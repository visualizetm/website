import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Copy01 from '@untitled-ui/icons-react/build/esm/Copy01';
import Download01 from '@untitled-ui/icons-react/build/esm/Download01';
import Bell01 from '@untitled-ui/icons-react/build/esm/Bell01';
import Send01 from '@untitled-ui/icons-react/build/esm/Send01';
import { COPY } from '../../shared/copy';
import { ActionBar, Sheet, Media, Carousel, Avatar, Segmented, nameOf, kindWord, radioKeys } from './parts';
import { AdFacts } from './Ads';
import { kindOf, hasPrevious, whenInLine, longDate, whenOf, reviewIds, reviewTally, captionText } from '../../lib/plannerView';
import { carouselNote } from '../../lib/carousel';
import { slidesOf, carouselAllowed } from '../../shared/slides';
import { saveMedia, saveMany } from '../../lib/share';

/* Review (Planner v2; Less Clutter; portal next, milestone 3): one waiting post after another, soonest first. The bar over the page
 * says "1 of 3" and the segments under it fill as they answer: red the one on screen, green a yes, violet one that went back. Only the
 * post shows: my note as one line above it, the account row, the picture full width at 4:5 (a carousel swipes and has its arrows at
 * every width), and its caption in full under it, because a yes is a yes to the words too. The hashtags come once it is approved. A
 * post I redid can be flipped to its first draft, and an ad carries its facts under the picture. The bar: what to check before a yes,
 * then Ask for a change and Approve.
 *
 * Approve, once the server answers ok, shows how it goes out: the day, the caption and the hashtags each with Copy, Save, Next. Ask
 * for a change is the sheet; once sent the same place says I am redoing it and what they asked for. After the last one: that's all of
 * them, or what the portal draws there instead (`end`: its own Done screen, given how it went). A failed call keeps the post on screen with the error and Try again, never skips it. A post that stopped waiting is passed over.
 *
 * A practice post (`item.shape`: the portal's walkthrough) is this same screen. It says it is practice beside the name and over Send, its
 * day is "a real one would be set to go out", Save only says there is nothing to save, and once the last one is answered there is no bar:
 * the walkthrough's Next step is then the one button.
 *
 * On the standalone page's preview (decide null) the post shows with a quiet line in place of the bar, and "See what they see after
 * approving" opens the approved state without writing anything. In the portal's preview the controls are drawn and answer with its toast. */

export const REASONS = ['photo', 'words', 'date', 'other'];
const TOUR = COPY.clientApp.tour;

/** The change sheet: what should change (the picture, naming the slide on view; the words; the day or time; something else), an optional
 *  line, Send. The same request-change body as before: { reason, note }, a reason alone is enough and its words become the note. Send
 *  waits for one of the two. A send that failed keeps every word. In the portal so does closing it: `draft` is what it opens with, and
 *  `onDraft` is told every change ({ reason, note }). `practice` says over Send that it won't be sent. */
export function ChangeSheet({ onClose, onSend, slideLine = '', draft = null, onDraft = null, practice = false }) {
  const T = COPY.planner.change;
  const [reason, setReason] = useState(draft?.reason || '');
  const [note, setNote] = useState(draft?.note || '');
  const keep = useRef(onDraft); keep.current = onDraft;
  useEffect(() => { keep.current?.({ reason, note }); }, [reason, note]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = !!reason || !!note.trim();
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true); setError('');
    const r = await onSend({ reason, note: note.trim() || T.reasons[reason] });
    setBusy(false);
    if (r !== true && r !== 'preview') setError(typeof r === 'string' ? r : COPY.planner.review.failed);
  };
  const sendIt = <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-send-change" onClick={send} disabled={busy || !ready} aria-busy={busy ? 'true' : undefined}>{busy ? T.sending : T.send}</button>;
  return (
    <Sheet title={T.title} onClose={onClose} busy={busy} className="pl-changesheet" foot={practice ? <><p className="tw-pline" role="note">{TOUR.wontSend}</p>{sendIt}</> : sendIt}>
      <ul className="pl-setrows" role="radiogroup" aria-label={T.title} onKeyDown={radioKeys}>
        {REASONS.map(id => (
          <li key={id} role="none">
            <button type="button" role="radio" aria-checked={reason === id} className={`pl-setrow pl-reason${reason === id ? ' is-on' : ''}`} data-reason={id} onClick={(e) => { if (e?.detail > 1) return; /* the second tap of a double tap on the button that opened this */ setReason(reason === id ? '' : id); setError(''); }}>
              <span className="pl-setrow-name">{id === 'photo' && slideLine ? slideLine : T.rows[id]}</span>
              {reason === id && <Check width={18} height={18} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="pl-field">
        <label className="pl-label" htmlFor="pl-change-note">{T.more}</label>
        <div className="pl-textbox"><textarea id="pl-change-note" className="pl-textarea" rows={3} maxLength={500} value={note} placeholder={T.notePlaceholder} onChange={(e) => { setNote(e.target.value.slice(0, 500)); setError(''); }} /></div>
      </div>
      {error && <p className="pl-formerr" role="alert">{error}</p>}
    </Sheet>
  );
}

/** What a decision that did not land says. */
export const failText = (r) => (r === 'limit' ? COPY.planner.toast.tooMany : COPY.planner.review.failed);
/** The error over the bar: what happened, and Try again with everything they typed still here. */
export function SendError({ text, onRetry, busy }) {
  if (!text) return null;
  return (
    <div className="pl-review-err" role="alert">
      <p>{text}</p>
      {onRetry && <button type="button" className="pl-btn pl-btn--secondary" onClick={onRetry} disabled={busy}>{COPY.planner.review.retry}</button>}
    </div>
  );
}
/** A post I redid: the first draft and the new version, one tap apart, above the picture. */
export function Drafts({ value, onChange }) {
  const P = COPY.planner.post;
  return <Segmented label={P.drafts} options={[{ id: 'first', label: P.firstDraft }, { id: 'new', label: P.newVersion }]} value={value} onChange={onChange} full />;
}
/** Under a post I redid: what they asked for, and the words of the version on show, so two versions with one picture can be told apart. */
export function DraftWords({ item, asked }) {
  const P = COPY.planner.post;
  const words = captionText(item);
  return (
    <>
      {asked && <section className="pl-quiet"><h2 className="pl-label">{P.yourNote}</h2><p className="pl-words">{asked}</p></section>}
      {words && <section className="pl-quiet"><h2 className="pl-label">{P.words}</h2><p className="pl-words">{words}</p></section>}
    </>
  );
}
/** The words that go out with it, whole, before they say yes. */
const Caption = ({ text }) => (String(text || '').trim() ? <section className="pl-quiet pl-rcaption"><h2 className="pl-label">{COPY.planner.approved.caption}</h2><p className="pl-words">{String(text).trim()}</p></section> : null);
/** My note on a post, one line. */
export const NoteLine = ({ text }) => (text ? <p className="pl-robnote-line"><span className="pl-fromrob-who">{COPY.planner.review.fromRob}</span> {text}</p> : null);

const kindLine = (item) => {
  if (item.shape) return TOUR.post.kind;
  const n = slidesOf(item).length;
  return carouselAllowed(item) && n > 1 && !item.video?.url ? COPY.planner.review.carouselLine(n) : kindWord(item);
};

/** The post as they review it: the account row, the creative, the carousel's arrows, dots and "Swipe for all N". */
function ReviewPost({ item, client, onSlide }) {
  const R = COPY.planner.review;
  const pics = slidesOf(item);
  const carousel = carouselAllowed(item) && pics.length > 1 && !item.video?.url;
  return (
    <article className="pl-rpost" aria-label={R.thePost}>
      <header className="pl-rpost-head">
        <Avatar client={client} size={32} />
        <span className="pl-rpost-who"><span className="pl-rpost-handle">{nameOf(client)}</span><span className="pl-rpost-kind">{kindLine(item)}</span></span>
        {item.shape && <span className="tw-tag">{TOUR.tag}</span>}
      </header>
      <div className="pl-rpost-media">{carousel ? <Carousel key={item.id} slides={pics} onIndex={onSlide} /> : <Media item={item} />}</div>
      {carousel && <p className="pl-rpost-swipe">{R.swipe(pics.length)}</p>}
    </article>
  );
}

/** The head of an answered post: its picture, what they said, what happens to it now. */
function Answered({ item, tone, icon: Glyph, word, line }) {
  return (
    <div className="pl-approved-head">
      <span className="pl-approved-thumb"><Media item={item} crop="1x1" /></span>
      <span className="pl-approved-what">
        <span className={`pl-approved-ok${tone === 'sent' ? ' is-sent' : ''}`}><Glyph width={16} height={16} aria-hidden="true" />{word}</span>
        <h2 className="pl-approved-title">{line}</h2>
      </span>
    </div>
  );
}
/** One of their texts with its own Copy: the caption, the hashtags. */
export function CopyBlock({ id, label, text, action, className, said, toast, quiet = false, onCopied }) {
  const A = COPY.planner.approved;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); toast?.(said); onCopied?.(); setTimeout(() => setCopied(false), 2400); } catch { toast?.(COPY.planner.toast.failed, 'error'); }
  };
  return (
    <section className={quiet ? 'pl-quiet' : 'pl-approved-block'} aria-labelledby={id}>
      <div className="pl-approved-block-head">
        <h3 className="pl-label" id={id}>{label}</h3>
        <button type="button" className={`pl-btn pl-btn--secondary pl-btn--sm ${className}`} onClick={copy} aria-label={action}>{copied ? <Check width={16} height={16} aria-hidden="true" /> : <Copy01 width={16} height={16} aria-hidden="true" />}{copied ? A.copied : A.copy}</button>
      </div>
      {text.split(/\n\n(?=#)/).map((part, i) => <p key={i} className="pl-approved-text">{part}</p>)}
    </section>
  );
}
/* Nothing left to practise on: no bar, the walkthrough goes on from here. */
const practised = (item, left) => !!item.shape && left < 1;
const NextButton = ({ left, onNext }) => <button type="button" className="pl-btn pl-btn--lg pl-next" onClick={(e) => onNext(e)}>{left > 0 ? COPY.planner.approved.next(left) : COPY.planner.approved.done}</button>;

/** Approved: how it goes out. The day and time in words; who posts it, and the reminder while a ping would really come (`remind`); the caption and
 *  the hashtags each with its own Copy; Save and Next. An ad shows only its day and Next (I run ads; they never post one). */
export function ApprovedCard({ item, client, today, left, onNext, toast, remind = false, preview = false }) {
  const A = COPY.planner.approved;
  const T = COPY.planner.toast;
  const ad = kindOf(item) === 'ad';
  const caption = String(item.caption || '').trim();
  const tags = String(item.hashtags || '').trim();
  const pics = slidesOf(item);
  const many = carouselAllowed(item) && pics.length > 1 && !item.video?.url;
  const media = item.video?.url ? { url: item.video.url, kind: 'video' } : pics[0]?.url ? { url: pics[0].url, kind: 'image' } : null;
  const canSave = !!item.shape || (!ad && !preview && !!media && item.allowDownload !== false);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    if (item.shape) { toast?.(TOUR.post.noSave, 'info'); return; }
    setSaving(true);
    const r = many
      ? await saveMany({ urls: pics.map(x => x.url), business: client?.displayName || '', date: item.date })
      : await saveMedia({ url: media.url, kind: media.kind });
    setSaving(false);
    if (r.outcome === 'cancelled') return;
    if (many ? !(r.failed || []).length : ['shared', 'downloaded', 'fallback'].includes(r.outcome)) toast?.(many ? COPY.carousel.savedN(pics.length) : T.saved);
    else toast?.(T.failed, 'error');
  };
  const when = ad ? longDate(whenOf(item)) : whenInLine(item, today);
  return (
    <div className="pl-approved" data-approved={item.id}>
      <Answered item={item} icon={Check} word={A.approved} line={item.shape ? TOUR.post.approved : ad ? A.adFrom(when) : A.setFor(when)} />
      {!ad && <p className="pl-approved-remind"><Bell01 width={18} height={18} aria-hidden="true" />{remind ? A.remind : A.youPost}</p>}
      {!ad && caption && <CopyBlock id={`pl-cap-${item.id}`} label={A.caption} text={caption} action={A.copyCaption} className="pl-copy-caption" said={T.captionCopied} toast={toast} />}
      {!ad && tags && <CopyBlock id={`pl-tags-${item.id}`} label={A.hashtags} text={tags} action={A.copyTags} className="pl-copy-tags" said={T.tagsCopied} toast={toast} />}
      {!practised(item, left) && <ActionBar label={A.approved}>
        {canSave && <button type="button" className="pl-btn pl-btn--secondary pl-btn--lg pl-save" onClick={save} disabled={saving} aria-busy={saving ? 'true' : undefined}><Download01 width={18} height={18} aria-hidden="true" />{many ? A.saveN(pics.length) : A.saveOne}</button>}
        <NextButton left={left} onNext={onNext} />
      </ActionBar>}
    </div>
  );
}

/** Sent back: what happens now and what they asked for, in their words. */
export function SentBackCard({ item, asked, left, onNext }) {
  const A = COPY.planner.approved;
  return (
    <div className="pl-approved" data-sent-back={item.id}>
      <Answered item={item} tone="sent" icon={Send01} word={A.sent} line={A.sentTitle} />
      {asked && <section className="pl-approved-block" aria-labelledby={`pl-asked-${item.id}`}><h3 className="pl-label" id={`pl-asked-${item.id}`}>{A.asked}</h3><p className="pl-approved-text">{asked}</p></section>}
      {!practised(item, left) && <ActionBar label={A.sent}><NextButton left={left} onNext={onNext} /></ActionBar>}
    </div>
  );
}

/** What they asked for, as the sent back card shows it: the row they picked (the picture by its number in a carousel), then their own
 *  line when they wrote one. */
const askedWords = ({ reason, note }, slideLine) => {
  const T = COPY.planner.change;
  return [reason === 'photo' && slideLine ? slideLine : reason ? T.rows[reason] : '', note && note !== T.reasons[reason] ? note : ''].filter(Boolean).join('. ');
};

export default function ReviewScreen({ items, client, decide, onDone, onEmpty, onPos, toast, today, remind = false, startAt = '', end = null, drafts = null }) {
  const R = COPY.planner.review;
  /* The queue, once: the ids in date order at the moment Review opened; a post's own page opens it at that post. */
  const [ids] = useState(() => reviewIds(items, startAt));
  const byId = useMemo(() => Object.fromEntries(items.map(i => [i.id, i])), [items]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState('review'); // review | approved | sent
  const [answers, setAnswers] = useState({}); // id -> 'approved' | 'changed', for the segments and the end
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(null);
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState('new');
  const [slide, setSlide] = useState(0); // the carousel's picture on view: a change note names it (carousel job)
  const topRef = useRef(null);
  const nextAt = useRef(-1e9); // when Next post was pressed: Approve comes up in the same place, and a double tap must not say yes unseen
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const empty = !ids.length;
  const done = idx >= ids.length;
  const item = done ? null : byId[ids[idx]];
  const left = ids.length - idx - 1;

  useLayoutEffect(() => { onPos?.(done || empty ? null : { i: idx + 1, n: ids.length }); }, [idx, done, empty, ids.length, onPos]);
  useEffect(() => () => onPos?.(null), [onPos]);
  useEffect(() => { setSlide(0); setDraft('new'); topRef.current?.focus({ preventScroll: true }); try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { /* old browsers */ } }, [idx, phase]);
  useEffect(() => { if (empty) onEmpty?.(); }, [empty, onEmpty]);

  const advance = useCallback((e) => { if (e?.timeStamp) nextAt.current = e.timeStamp; setError(''); setRetry(null); setAsked(''); setPhase('review'); setIdx(i => i + 1); }, []);
  /* A read that came back without it, or with an answer on it (said on another phone, or taken back): it is not theirs to answer any
     more, so the next one shows. Not while they are answering it here: then the door says so. */
  const settled = !!item && phase === 'review' && !busy && !asking && !answers[item.id] && item.status !== 'review';
  const lost = !done && !empty && (!item || settled);
  useEffect(() => { if (lost) { if (settled) toast?.(COPY.planner.toast.stale, 'info'); advance(); } }, [lost, settled, advance, toast]);

  const run = async (action, extra, words = '') => {
    if (busy) return false;
    setBusy(true); setError('');
    const r = await decide(item, action, extra);
    setBusy(false);
    if (r === 'preview') return r;
    if (!here.current && r !== 'ok') { toast?.(r === 'stale' ? COPY.planner.toast.stale : r === 'limit' ? COPY.planner.toast.tooMany : COPY.planner.toast.failed, r === 'stale' ? 'info' : 'error'); return true; } // they went Back while it was on its way
    if (r === 'ok') {
      setAnswers(a => ({ ...a, [item.id]: action === 'approve' ? 'approved' : 'changed' }));
      setRetry(null);
      setAsked(words);
      setPhase(action === 'approve' ? 'approved' : 'sent');
      return true;
    }
    if (r === 'stale') { toast?.(COPY.planner.toast.stale, 'info'); advance(); return true; } // not waiting on them any more: nothing to answer
    setError(failText(r)); setRetry({ action, extra });
    return failText(r);
  };
  const n = slidesOf(item).length;
  const slideLine = n > 1 ? COPY.planner.change.pictureOf(slide + 1, n) : '';
  const sendChange = async (extra) => {
    const r = await run('request-change', carouselNote(item, slide, extra), askedWords(extra, slideLine));
    if (r === true) setAsking(false);
    else setError(''); // the sheet says it, over its own words
    return r;
  };
  if (empty || lost) return null;

  const progress = (
    <ol className="pl-progress" aria-hidden="true">
      {ids.map((id, i) => <li key={id} className={`pl-progress-seg${answers[id] === 'approved' ? ' is-ok' : answers[id] === 'changed' ? ' is-changed' : i < idx ? ' is-done' : i === idx ? ' is-now' : ''}`} />)}
    </ol>
  );
  if (done) {
    const t = reviewTally(Object.values(answers));
    if (end) return end(t);
    return (
      <div className="pl-screen pl-review pl-review-done" ref={topRef} tabIndex={-1}>
        {progress}
        <div className="pl-done">
          <span className="pl-done-icon"><Check width={30} height={30} aria-hidden="true" /></span>
          <h2 className="pl-done-title">{R.doneTitle}</h2>
          <p className="pl-lead" role="status">{t.approved || t.changed ? R.doneLine(t.approved, t.changed) : R.doneNone}</p>
          <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-back-home" onClick={onDone}>{R.backHome}</button>
        </div>
      </div>
    );
  }
  if (phase !== 'review') {
    return (
      <div className="pl-screen pl-review pl-review--approved" ref={topRef} tabIndex={-1} role="group" aria-label={`${phase === 'approved' ? COPY.planner.approved.approved : COPY.planner.approved.sent}, ${R.of(idx + 1, ids.length)}`}>
        {progress}
        {phase === 'approved' ? <ApprovedCard key={item.id} item={item} client={client} today={today} left={left} onNext={advance} toast={toast} remind={remind} preview={!decide} />
          : <SentBackCard key={item.id} item={item} asked={asked} left={left} onNext={advance} />}
      </div>
    );
  }
  const prev = kindOf(item) !== 'ad' && hasPrevious(item) ? item.previous : null;
  const shown = prev && draft === 'first' ? { ...item, ...prev, video: null } : item;
  return (
    <div className="pl-screen pl-review" ref={topRef} tabIndex={-1} role="group" aria-label={R.of(idx + 1, ids.length)}>
      {progress}
      <NoteLine text={item.note} />
      {prev && <Drafts value={draft} onChange={setDraft} />}
      <ReviewPost item={shown} client={client} onSlide={setSlide} />
      {prev ? <DraftWords item={shown} asked={prev.note} /> : kindOf(item) !== 'ad' && <Caption text={item.caption} />}
      {kindOf(item) === 'ad' && <AdFacts item={item} />}
      <SendError text={error} onRetry={retry ? () => run(retry.action, retry.extra) : null} busy={busy} />
      {decide ? (
        <ActionBar label={R.title} note={COPY.clientApp.now.checkIt}>
          <button type="button" className="pl-btn pl-btn--secondary pl-btn--lg pl-ask" onClick={() => setAsking(true)} disabled={busy}>{R.change}</button>
          <button type="button" className="pl-btn pl-btn--lg pl-approve" onClick={(e) => { if (e.timeStamp - nextAt.current > 400) run('approve'); }} disabled={busy} aria-busy={busy ? 'true' : undefined}><Check width={18} height={18} aria-hidden="true" />{R.approve}</button>
        </ActionBar>
      ) : (
        <div className="pl-preview-note">
          <p className="pl-muted">{R.previewLine}</p>
          <button type="button" className="pl-linkbtn pl-preview-approved" onClick={() => setPhase('approved')}>{R.previewApproved}</button>
        </div>
      )}
      {asking && <ChangeSheet onClose={() => setAsking(false)} onSend={sendChange} slideLine={slideLine} draft={drafts?.get(item.id)} onDraft={drafts ? (d) => drafts.set(item.id, d) : null} practice={!!item.shape} />}
    </div>
  );
}

export const reviewStyles = `
  .pl-progress { display: flex; gap: var(--v-space-1); list-style: none; margin: 0; padding: 0; }
  .pl-progress-seg { flex: 1; height: var(--v-space-1); border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pl-progress-seg.is-done { background: var(--v-text-2); }
  .pl-progress-seg.is-ok { background: var(--v-status-booked-solid); }
  .pl-progress-seg.is-changed { background: var(--v-status-callback-text); }
  .pl-progress-seg.is-now { background: var(--v-red); }
  .pl-review:focus { outline: none; }
  .pl-rpost { display: flex; flex-direction: column; gap: var(--v-space-2); width: 100%; max-width: 480px; margin: 0 auto; }
  .pl-rpost-head { display: flex; align-items: center; gap: var(--v-space-2); }
  .pl-rpost-who { display: flex; flex-direction: column; min-width: 0; }
  .pl-rpost-handle { font-weight: var(--v-weight-semibold); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); overflow-wrap: anywhere; }
  .pl-rpost-kind { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .pl-rpost-media .pl-media, .pl-rpost-media .pl-car-track { border-radius: var(--v-radius-lg); }
  .pl-rpost-media .pl-car-slide { border-radius: 0; }
  .pl-rpost-media:not(:has(.pl-car)) { overflow: hidden; border-radius: var(--v-radius-lg); }
  .pl-rpost-swipe { margin: 0; text-align: center; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  /* On a computer the picture is 420 wide and the arrows stand beside it, off the design; on a phone they sit on it. */
  @media (min-width: 768px) { .pl-rpost { max-width: 420px; } }
  @media (min-width: 768px) and (max-width: 1023px), (min-width: 768px) and (min-height: 1000px) {
    .pl-rpost .pl-car-prev { left: auto; right: calc(100% + var(--v-space-3)); }
    .pl-rpost .pl-car-next { right: auto; left: calc(100% + var(--v-space-3)); }
  }
  /* A laptop is too short for the picture with the words under it, and the bar would sit on the words: they stand beside the picture there,
     so the whole post and what it says are read before a yes. A taller window keeps them under it. */
  @media (min-width: 1024px) and (max-height: 999px) {
    .pl-review:has(> .pl-rpost) { display: flow-root; min-height: calc(100dvh - 376px); } /* the bar keeps to the foot of the screen under a short post */
    .pl-review > :not(:first-child) { margin-top: var(--v-space-4); }
    .pl-review > .pl-rpost { float: left; width: clamp(280px, calc((100dvh - 462px) * 0.8), 430px); max-width: none; margin-right: var(--v-space-6); }
    .pl-review > .pl-rpost + .pl-quiet { padding-top: 0; border-top: 0; }
  }
  .pl-robnote-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .pl-review-err { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--v-space-3); padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-status-danger-soft); color: var(--v-status-danger-text); border: 1px solid color-mix(in srgb, var(--v-status-danger-text) 35%, transparent); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pl-review-err p { margin: 0; flex: 1 1 200px; }
  /* The standalone page's bar; inside the portal the shell's own (ScreenBar) holds the same buttons. */
  .pl-actionbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--v-z-sticky); display: flex; flex-wrap: wrap; gap: var(--v-space-2); justify-content: center; padding: var(--v-space-3) var(--v-gutter-r) calc(var(--v-space-3) + var(--v-inset-bottom)) var(--v-gutter-l); background: var(--v-ground); border-top: 1px solid var(--v-border); }
  .pl-actionbar-note { flex: 1 0 100%; margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); text-align: center; text-wrap: balance; }
  .pl-actionbar .pl-btn { flex: 1 1 auto; max-width: 320px; padding: 0 var(--v-space-3); }
  .pl-actionbar .pl-btn:not(.pl-btn--secondary) { flex: 1.4 1 auto; }
  .pl-preview-note { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-2); text-align: center; }
  .pl-linkbtn { min-height: var(--v-tap); padding: 0 var(--v-space-2); border: 0; background: transparent; color: var(--v-text); font: inherit; font-weight: var(--v-weight-semibold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .pl-linkbtn:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .pl-done { display: grid; justify-items: start; gap: var(--v-space-2); padding-top: var(--v-space-8); }
  @media (min-width: 1024px) { .pl-done { padding-top: var(--v-space-4); } }
  .pl-done-icon { display: grid; place-items: center; width: 64px; height: 64px; margin-bottom: var(--v-space-3); border-radius: var(--v-radius-tile, 18px); background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pl-done-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: none; }
  .pl-done .pl-btn { margin-top: var(--v-space-4); }
  .pl-reason { justify-content: space-between; }
  .pl-reason svg { flex: 0 0 auto; }
  .pl-approved { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .pl-approved-head { display: flex; align-items: center; gap: var(--v-space-3); }
  .pl-approved-thumb { flex: 0 0 72px; width: 72px; height: 72px; border-radius: var(--v-radius-md); overflow: hidden; }
  .pl-approved-thumb .pl-media { width: 100%; height: 100%; }
  .pl-approved-what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .pl-approved-ok { display: inline-flex; align-items: center; gap: var(--v-space-1); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-status-booked-text); }
  .pl-approved-ok.is-sent { color: var(--v-status-callback-text); }
  .pl-approved-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: none; text-wrap: pretty; }
  .pl .pl-approved-remind { display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-3) 0; border-top: 1px solid var(--v-border); border-bottom: 1px solid var(--v-border); font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .pl-approved-remind svg { flex: 0 0 auto; align-self: flex-start; color: var(--v-text-2); }
  .pl-approved-block { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .pl-approved-block-head { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); }
  .pl-approved-block-head .pl-label { margin-bottom: 0; }
  .pl-approved-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); }
`;
