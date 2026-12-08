import { useMemo, useState } from 'react';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Copy01 from '@untitled-ui/icons-react/build/esm/Copy01';
import Eye from '@untitled-ui/icons-react/build/esm/Eye';
import { COPY } from '../../shared/copy';
import { IgPost, StatusPill, Segmented, Layer, Sheet, Media, platformNames } from './parts';
import { ChangeSheet } from './Review';
import { AdBody } from './Ads';
import { canPostIt, postItSteps, captionText, timelineOf, hasPrevious, shortDate, statusKey, kindOf, shortTitle, whenWords } from '../../lib/plannerView';
import { saveMedia, saveMany } from '../../lib/share';
import { slidesOf, carouselAllowed } from '../../shared/slides';
import { carouselNote } from '../../lib/carousel';

/* The post page (Planner v2, part 1 F; Less Clutter): focused. A 72px thumbnail, the title and when it goes out. On an approved post
 * (Post it): the four numbered steps first (Save, Copy the caption with its hashtags, Open Instagram, Tell Rob it's up), the caption
 * and hashtags as one quiet block, and the whole post behind the eye. On any other: the first draft beside the new version when Rob
 * answered a change, the post drawn as on Instagram, the words with Copy, the two decisions on a post waiting for them. The history is
 * one line. */

const longDate = (key) => {
  const [y, m, d] = String(key || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

/** The copy button: the caption and the hashtags, as they will paste. */
function useCopy(toast) {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); toast(COPY.planner.toast.copied); setTimeout(() => setCopied(false), 2400); return true; } catch { toast(COPY.planner.toast.failed); return false; }
  };
  return [copied, copy];
}

/** Where Save the picture lands when the share sheet or the download could not take the file: the picture, big, and the press and hold
 *  that always works on a phone, with the original file behind a link for a computer. */
function HoldSheet({ media, href, item, onClose }) {
  const P = COPY.planner.post;
  return (
    <Sheet title={media.kind === 'video' ? P.holdVideo : P.hold} onClose={onClose} foot={<a className="pl-btn pl-btn--secondary" href={href} target="_blank" rel="noopener noreferrer" download>{P.openFile}</a>}>
      {media.kind === 'video' ? <video className="pl-hold-media" src={media.url} controls playsInline preload="metadata" /> : <Media item={item} src={media.url} />}
    </Sheet>
  );
}

function PostIt({ item, client, decide, toast, onPosted }) {
  const P = COPY.planner.post;
  const K = COPY.carousel;
  /* A carousel saves every picture in one go (carousel job): one share sheet when the phone can, else one after another. */
  const pics = carouselAllowed(item) && !item.video?.url ? slidesOf(item) : [];
  const many = pics.length > 1;
  const [saving, setSaving] = useState(null); // { i, n } while saving
  const [failed, setFailed] = useState([]); // 1 based slide numbers that did not save
  const [said, setSaid] = useState('');
  const steps = postItSteps(item);
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState('');
  const [hold, setHold] = useState(null);
  const [, copy] = useCopy(toast);
  const tick = (id) => setDone(d => ({ ...d, [id]: true }));
  const media = item.video?.url ? { url: item.video.url, kind: 'video' } : (item.imageUrl || item.video?.poster) ? { url: item.imageUrl || item.video.poster, kind: 'image' } : null;
  const run = async (id) => {
    if (busy) return;
    if (id === 'save' && many) {
      setBusy(id); setSaid('');
      const only = failed.length ? [failed[0] - 1] : undefined;
      const r = await saveMany({ urls: pics.map(x => x.url), business: client?.displayName || '', date: item.date, only, onProgress: (i, n) => setSaving({ i, n }) });
      setBusy(''); setSaving(null);
      if (r.outcome === 'cancelled') return;
      const left = only ? [...r.failed, ...failed.slice(1)] : r.failed;
      setFailed(left);
      if (!left.length) { tick(id); setSaid(K.savedN(pics.length)); toast(K.savedN(pics.length)); return; }
      setSaid(K.saveFailed(left[0]));
      /* A retry that failed again: that picture big, with the press and hold that always works on a phone. */
      if (only && r.failed.length) setHold({ media: { url: pics[only[0]].url, kind: 'image' }, href: r.hrefs[only[0]] });
      return;
    }
    if (id === 'save') {
      if (!media) return;
      setBusy(id);
      const r = await saveMedia({ url: media.url, kind: media.kind });
      setBusy('');
      if (r.outcome === 'shared') { tick(id); toast(COPY.planner.toast.saved); }
      else if (r.outcome === 'downloaded') { tick(id); toast(COPY.planner.toast.downloaded); }
      else if (r.outcome === 'fallback') { tick(id); setHold({ media, href: r.href }); }
    }
    if (id === 'copy') { if (await copy(captionText(item))) tick(id); }
    if (id === 'posted') {
      setBusy(id);
      const r = await decide(item, 'posted');
      setBusy('');
      if (r === 'ok') { tick(id); toast(P.postedToast); onPosted?.(); }
      else toast(r === 'limit' ? COPY.planner.toast.tooMany : r === 'stale' ? COPY.planner.toast.stale : COPY.planner.toast.failed);
    }
  };
  return (
    <section className="pl-sec pl-postit" aria-labelledby="pl-postit-h">
      <h2 className="pl-sec-h" id="pl-postit-h">{P.postItTitle}</h2>
      <ol className="pl-steps">
        {steps.map((s, i) => {
          const isDone = !!done[s.id] || (s.id === 'posted' && item.status === 'posted');
          const body = (
            <>
              <span className={`pl-step-n${isDone ? ' is-done' : ''}`} aria-hidden="true">{isDone ? <Check width={16} height={16} /> : i + 1}</span>
              <span className="pl-step-text">
                <span className="pl-step-title">{s.id === 'save' && many ? (failed.length ? K.retry(failed[0]) : K.saveN(pics.length)) : P.steps[s.id]}{isDone && <span className="v-sr-only">, done</span>}</span>
                <span className="pl-step-help">{s.id === 'save' && !s.available ? P.saveOff : many && s.id === 'save' ? K.saveHelp : many && s.id === 'open' ? K.openHelp(pics.length) : P.stepHelp[s.id]}</span>
              </span>
            </>
          );
          return (
            <li key={s.id} className={`pl-step${isDone ? ' is-done' : ''}`}>
              {s.id === 'open' ? (
                <a className="pl-step-btn" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" onClick={() => tick('open')}>{body}</a>
              ) : (
                <button type="button" className="pl-step-btn" onClick={() => run(s.id)} disabled={!s.available || !!busy || (s.id === 'posted' && item.status === 'posted')} aria-busy={busy === s.id ? 'true' : undefined}>{body}</button>
              )}
            </li>
          );
        })}
      </ol>
      {many && <p className="pl-save-line" role="status" aria-live="polite">{saving ? K.savingN(saving.i, saving.n) : said}</p>}
      {hold && <HoldSheet media={hold.media} href={hold.href} item={item} onClose={() => setHold(null)} />}
    </section>
  );
}

/* The history as one line (Less Clutter): Rob made it, then where it stands, then when it went or goes up. */
function Timeline({ item }) {
  const T = COPY.planner.post.tl;
  const steps = timelineOf(item);
  const text = (s) => (s.id === 'posted' ? T.posted(shortDate(s.at)) : s.id === 'goesUp' ? T.goesUp(shortDate(s.at)) : T[s.id]);
  return <p className="pl-muted pl-tl-line">{steps.map(text).filter(Boolean).join(' · ')}</p>;
}

export default function PostPage({ item, client, today, decide, toast }) {
  const C = COPY.planner;
  const P = C.post;
  const [draft, setDraft] = useState('new');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [slide, setSlide] = useState(0); // the carousel's picture on view: a change note names it (carousel job)
  const [postedHere, setPostedHere] = useState(false); // the four steps stay on screen, all ticked, after I posted it
  const [copied, copy] = useCopy(toast);
  const words = captionText(item);
  const prev = hasPrevious(item) ? item.previous : null;
  const isAd = kindOf(item) === 'ad';
  const when = useMemo(() => [longDate(kindOf(item) === 'ad' ? (item.ad?.startDate || item.date) : item.date) || P.noDate, item.time, platformNames(item).join(', ')].filter(Boolean).join(' · '), [item, P.noDate]);
  const waiting = item.status === 'review';
  const key = statusKey(item);
  /* Post it: an approved post they can post (or one they just did here) shows the four steps first and the whole post behind the eye. */
  const postable = !!decide && !isAd && (canPostIt(item, today) || postedHere || (item.status === 'approved'));
  const [peek, setPeek] = useState(false);
  const whenLine = [whenWords(item, today), platformNames(item).join(', ')].filter(Boolean).join(', ');

  const approve = async () => {
    setBusy(true); setError('');
    const r = await decide(item, 'approve');
    setBusy(false);
    if (r === 'ok') toast(C.toast.approved);
    else if (r === 'stale') toast(C.toast.stale);
    else setError(r === 'limit' ? C.toast.tooMany : C.review.failed);
  };
  const sendChange = async (extra) => {
    const r = await decide(item, 'request-change', carouselNote(item, slide, extra));
    if (r === 'ok') { setAsking(false); toast(C.toast.changeSent); return true; }
    if (r === 'stale') { setAsking(false); toast(C.toast.stale); return true; }
    return r === 'limit' ? C.toast.tooMany : C.review.failed;
  };

  return (
    <div className="pl-screen pl-postpage">
      {/* Less Clutter: the thumbnail, the title and when it goes out (green once it is theirs to post), and the eye that shows the whole post. */}
      <div className="pl-ph">
        <span className="pl-ph-thumb"><Media item={item} crop="1x1" /></span>
        <span className="pl-ph-main">
          <span className="pl-ph-title">{shortTitle(item)}</span>
          <span className={`pl-ph-when${postable ? ' is-green' : ''}`}>{postable ? whenLine : when}</span>
          {!postable && <StatusPill item={item} />}
        </span>
        {postable && <button type="button" className="pl-iconbtn pl-eye" onClick={() => setPeek(true)} aria-label={P.seeWhole} aria-haspopup="dialog"><Eye width={20} height={20} aria-hidden="true" /></button>}
      </div>

      {prev && !isAd && (
        <>
          <Segmented label={P.whatChanged} options={[{ id: 'first', label: P.firstDraft }, { id: 'new', label: P.newVersion }]} value={draft} onChange={setDraft} full />
          {prev.note && <p className="pl-card pl-changed"><span className="pl-label">{P.whatChanged}</span>{prev.note}</p>}
        </>
      )}

      {isAd ? <AdBody item={item} /> : !postable && <IgPost item={item} client={client} draft={prev && draft === 'first' ? prev : null} onSlide={setSlide} />}

      {words && !isAd && !postable && !(prev && draft === 'first') && (
        <section className="pl-sec" aria-labelledby="pl-words-h">
          <div className="pl-card-head">
            <h2 className="pl-h2" id="pl-words-h">{P.words}</h2>
            <button type="button" className="pl-btn pl-btn--secondary pl-btn--sm pl-copy" onClick={() => copy(words)}>{copied ? <Check width={16} height={16} aria-hidden="true" /> : <Copy01 width={16} height={16} aria-hidden="true" />}{copied ? P.copied : P.copy}</button>
          </div>
          <p className="pl-words">{words}</p>
        </section>
      )}

      {item.note && <p className="pl-robnote-line"><span className="pl-fromrob-who">{P.fromRob}</span> {item.note}</p>}
      {item.clientNote && key === 'changes' && <p className="pl-robnote-line"><span className="pl-fromrob-who">{P.yourNote}</span> {item.clientNote}</p>}

      {!waiting && !isAd && !canPostIt(item, today) && !postedHere && P.settled[key] && <p className="pl-muted">{P.settled[key]}</p>}
      {decide && (canPostIt(item, today) || postedHere) && <PostIt item={item} client={client} decide={decide} toast={toast} onPosted={() => setPostedHere(true)} />}
      {postable && words && <div className="pl-quiet"><p className="pl-label">{P.words}</p><p className="pl-words">{words}</p></div>}

      {!isAd && <Timeline item={item} />}

      {error && <p className="pl-review-err" role="alert">{error}</p>}
      {waiting && decide && (
        <Layer>
          <div className="pl-actionbar" role="region" aria-label={C.review.title}>
            <button type="button" className="pl-btn pl-btn--secondary pl-btn--lg pl-ask" onClick={() => setAsking(true)} disabled={busy}>{C.review.change}</button>
            <button type="button" className="pl-btn pl-btn--lg pl-approve" onClick={approve} disabled={busy} aria-busy={busy ? 'true' : undefined}><Check width={18} height={18} aria-hidden="true" />{C.review.approve}</button>
          </div>
        </Layer>
      )}
      {asking && <ChangeSheet onClose={() => setAsking(false)} onSend={sendChange} slideLine={slidesOf(item).length > 1 ? C.review.pictureOf(slide + 1, slidesOf(item).length) : ''} />}
      {peek && <Sheet title={P.seeWhole} onClose={() => setPeek(false)} className="pl-peek"><IgPost item={item} client={client} onSlide={setSlide} /></Sheet>}
    </div>
  );
}
