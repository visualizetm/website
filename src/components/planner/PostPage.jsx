import { useRef, useState } from 'react';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Eye from '@untitled-ui/icons-react/build/esm/Eye';
import { COPY } from '../../shared/copy';
import { IgPost, StatusPill, Sheet, Media, platformNames } from './parts';
import { CopyBlock, DraftWords, Drafts, NoteLine } from './Review';
import { AdFacts, adWhen } from './Ads';
import { canPostIt, postItSteps, captionText, hasPrevious, longWhen, postableOn, footOf, kindOf, shortTitle } from '../../lib/plannerView';
import { canShareFiles, saveMedia, saveMany } from '../../lib/share';
import { slidesOf, carouselAllowed } from '../../shared/slides';

/* A post's page (Planner v2, part 1 F; Less Clutter; portal next, milestone 3): focused. The picture, the title and when it goes out.
 *
 * - On its day or later, once they said yes: Post it in 4 taps (Save, Copy the caption with its hashtags, Open Instagram, Tell me it's
 *   up), then the caption and hashtags with one Copy. The eye shows the whole post in place of the steps and gives them back.
 * - Waiting for them: Review this post, then the whole post. The yes and the change are Review's, one place for both.
 * - Anything else: the whole post, and the day they can post it. An ad: its picture and its facts.
 * One line at the foot says who has it now. `ticks` are the steps done, kept by the page that draws this so a visit elsewhere keeps them. */

/** The caption and the hashtags as they paste. */
const toClipboard = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };

/** Where Save the picture lands when the share sheet or the download could not take the file: the picture, big, and the press and hold
 *  that always works on a phone, with the original file behind a link for a computer. */
function HoldSheet({ media, href, item, onClose }) {
  const P = COPY.planner.post;
  return (
    <Sheet title={media.kind === 'video' ? P.holdVideo : P.hold} onClose={onClose} foot={<a className="pl-btn pl-btn--secondary pl-btn--full" href={href} target="_blank" rel="noopener noreferrer" download>{P.openFile}</a>}>
      {media.kind === 'video' ? <video className="pl-hold-media" src={media.url} controls playsInline preload="metadata" /> : <Media item={item} src={media.url} />}
    </Sheet>
  );
}

function PostIt({ item, client, decide, toast, ticks, onTick }) {
  const P = COPY.planner.post;
  const K = COPY.carousel;
  const T = COPY.planner.toast;
  /* A carousel saves every picture in one go (carousel job): one share sheet when the phone can, else one after another. */
  const pics = carouselAllowed(item) && !item.video?.url ? slidesOf(item) : [];
  const many = pics.length > 1;
  const [saving, setSaving] = useState(null); // { i, n } while saving
  const [failed, setFailed] = useState([]); // 1 based slide numbers that did not save
  const [said, setSaid] = useState('');
  const steps = postItSteps(item);
  const [busy, setBusy] = useState('');
  const [hold, setHold] = useState(null);
  const media = item.video?.url ? { url: item.video.url, kind: 'video' } : (item.imageUrl || item.video?.poster) ? { url: item.imageUrl || item.video.poster, kind: 'image' } : null;
  const video = media?.kind === 'video';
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
      if (!left.length) { onTick(id); setSaid(K.savedN(pics.length)); toast(K.savedN(pics.length)); return; }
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
      if (r.outcome === 'shared') { onTick(id); toast(T.saved); }
      else if (r.outcome === 'downloaded') { onTick(id); toast(T.downloaded); }
      else if (r.outcome === 'fallback') { onTick(id); setHold({ media, href: r.href }); }
    }
    if (id === 'copy') { const ok = await toClipboard(captionText(item)); if (ok) onTick(id); toast(ok ? T.captionCopied : T.failed, ok ? '' : 'error'); }
    if (id === 'posted') {
      setBusy(id);
      const r = await decide(item, 'posted');
      setBusy('');
      if (r === 'ok') { onTick(id); toast(P.postedToast); }
      else if (r !== 'preview') toast(r === 'limit' ? T.tooMany : r === 'stale' ? T.stale : T.failed, r === 'stale' ? 'info' : 'error');
    }
  };
  const title = (id) => (id !== 'save' ? P.steps[id] : many ? (failed.length ? K.retry(failed[0]) : P.steps.saveMany(pics.length)) : video ? P.steps.saveVideo : P.steps.save);
  const help = (s) => (s.id === 'save' && !s.available ? P.saveOff : many && s.id === 'save' ? K.saveHelp : many && s.id === 'open' ? K.openHelp(pics.length) : video && s.id === 'open' ? P.stepHelp.openVideo : s.id === 'save' && !canShareFiles() ? P.stepHelp.saveFile : P.stepHelp[s.id]); // with no share sheet the file is a download
  return (
    <section className="pl-sec pl-postit" aria-labelledby="pl-postit-h">
      <h2 className="pl-sec-h" id="pl-postit-h">{P.postItTitle}</h2>
      <ol className="pl-steps">
        {steps.map((s, i) => {
          const isDone = !!ticks[s.id] || (s.id === 'posted' && item.status === 'posted');
          const body = (
            <>
              <span className={`pl-step-n${isDone ? ' is-done' : ''}`} aria-hidden="true">{isDone ? <Check width={16} height={16} /> : i + 1}</span>
              <span className="pl-step-text">
                <span className="pl-step-title">{title(s.id)}{isDone && <span className="v-sr-only">, done</span>}</span>
                <span className="pl-step-help">{help(s)}</span>
              </span>
            </>
          );
          return (
            <li key={s.id} className={`pl-step${isDone ? ' is-done' : ''}`}>
              {s.id === 'open' ? (
                <a className="pl-step-btn" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" onClick={() => onTick('open')}>{body}</a>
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

export default function PostPage({ item, client, today, decide, toast, onReview = null, ticks = {}, onTick }) {
  const C = COPY.planner;
  const P = C.post;
  const [draft, setDraft] = useState('new');
  const [whole, setWhole] = useState(false); // the eye: the whole post in place of the steps
  const isAd = kindOf(item) === 'ad';
  const prev = hasPrevious(item) && !isAd ? item.previous : null;
  const first = prev && draft === 'first' ? prev : null;
  const waiting = item.status === 'review';
  const words = captionText(item);
  /* An approved post they can post today, or the one they just posted here: the four steps stay on screen, all ticked. */
  const could = useRef(false);
  if (canPostIt(item, today)) could.current = true;
  const postable = !!decide && !isAd && (canPostIt(item, today) || !!ticks.posted || (could.current && item.status === 'posted'));
  const showWhole = !postable || whole;
  const when = isAd ? adWhen(item) : [longWhen(item, today) || P.noDate, platformNames(item).join(', ')].filter(Boolean).join(', ');
  const foot = footOf(item, today);
  const line = P.foot[foot.id];
  const later = postableOn(item, today);
  return (
    <div className="pl-screen pl-postpage">
      <div className="pl-ph">
        <span className="pl-ph-thumb"><Media item={item} crop="1x1" /></span>
        <span className="pl-ph-main">
          <h2 className="pl-ph-title">{shortTitle(item)}</h2>
          <span className={`pl-ph-when${waiting ? ' is-red' : ['approved', 'posted'].includes(item.status) ? ' is-green' : ''}`}>{when}</span>
          {!postable && !waiting && <StatusPill item={item} />}
        </span>
        {postable && <button type="button" className="pl-iconbtn pl-eye" onClick={() => setWhole(v => !v)} aria-label={P.seeWhole} aria-pressed={whole}><Eye width={18} height={18} aria-hidden="true" /></button>}
      </div>
      {waiting && onReview && <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-review-this" onClick={() => onReview(item)}>{P.reviewThis}</button>}
      {postable && !whole && <PostIt item={item} client={client} decide={decide} toast={toast} ticks={ticks} onTick={onTick} />}
      {showWhole && (
        <>
          <NoteLine text={item.note} />
          {prev && <Drafts value={draft} onChange={setDraft} />}
          <IgPost item={item} client={client} draft={first} words={false} />
          {later && <p className="pl-muted pl-onday">{P.onDay(later)}</p>}
        </>
      )}
      {isAd ? <AdFacts item={item} />
        : first ? <DraftWords item={first} asked={first.note} />
          : (
            <>
              {showWhole && (prev?.note || (foot.id === 'changes' && item.clientNote)) && <section className="pl-quiet"><h2 className="pl-label">{P.yourNote}</h2><p className="pl-words">{prev?.note || item.clientNote}</p></section>}
              {words && <CopyBlock id="pl-words-h" quiet label={P.words} text={words} action={C.approved.copyCaption} className="pl-copy" said={C.toast.captionCopied} toast={toast} onCopied={() => onTick('copy')} />}
            </>
          )}
      <p className="pl-muted pl-tl-line">{typeof line === 'function' ? line(foot.date) : line}</p>
    </div>
  );
}
