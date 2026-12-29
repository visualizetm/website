import { useEffect, useId, useRef, useState } from 'react';
import { Button, Card, Checkbox, Icon, Textarea } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { memo } from '../memory';
import { usePortal, copyText } from './parts';

/* The one review form (decision 25). useReview holds it and sends it, ReviewFields draws it: five real radios as 44px stars, their
 * words, and the consent tick. Leave a review (screens/Review.jsx) is the screen; ReviewAsk below is the same form on a Home, once a
 * project is delivered. It posts the door's own review action ({ action: 'review', rating, text, consent }), so the review link's
 * validation and consent gate hold; `biz` (the card on All businesses for one business) rides on it. What they typed is kept while
 * the app is open, so a review that did not go through, or a screen they left, is still there. Rob's preview draws it exactly as for
 * her, and sending there only shows the preview toast. */
const R = COPY.clientApp.reviewAsk;
const MAX = 800;
const MIN = 20;
const DRAFTS = memo('review');
const EMPTY = { stars: 0, text: '', consent: false };

/** useReview({ card, biz }) -> { stars, text, consent, set, ready, busy, sent, google, send, paste }. `sent` is their words once the
 *  review is in; paste() copies them and opens the studio's own Google review page. */
export function useReview({ card, biz = '' }) {
  const { api, post, toast, reload } = usePortal();
  const key = `${api} ${biz}`;
  const [form, setForm] = useState(() => DRAFTS.get(key) || EMPTY);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const set = (patch) => setForm(f => { const next = { ...f, ...patch }; DRAFTS.set(key, next); return next; });
  const words = form.text.trim();
  const page = safeHref(card?.google);
  const google = sent ? sent.google : /^https:\/\//i.test(page) ? page : '';
  /** Resolves true once it is in. */
  const send = async () => {
    if (busy) return false;
    if (!form.stars) { toast.info(R.pickStar); return false; }
    if (words.length < MIN) { toast.info(R.more); return false; }
    setBusy(true);
    const r = await post({ action: 'review', rating: form.stars, text: words, consent: form.consent, ...(biz ? { biz } : {}) });
    setBusy(false);
    if (r.preview) return false; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { DRAFTS.delete(key); setSent({ words, google }); return true; }
    if (r.status === 429) { DRAFTS.delete(key); reload(); }
    toast.error(r.status === 429 ? R.already : r.data?.error ? `${r.data.error[0].toUpperCase()}${r.data.error.slice(1)}.` : R.failed);
    return false;
  };
  const paste = async () => {
    const copied = await copyText(sent?.words || words);
    toast[copied ? 'success' : 'info'](copied ? R.copied : R.notCopied);
    try { window.open(google, '_blank', 'noopener,noreferrer'); } catch { /* the link stays for another tap */ }
  };
  return { ...form, set, ready: form.stars > 0 && words.length >= MIN, busy, sent: sent?.words || '', google, send, paste };
}

/** The fields. `ask` is the question the stars answer; `hideAsk` when the screen already says it in its head. */
export function ReviewFields({ r, ask = R.ask, hideAsk = false, line = '', words = R.words, hint = R.count(r.text.length, MAX), rows = 3 }) {
  const uid = useId();
  return (
    <>
      <fieldset className="pa-rask-stars" role="radiogroup" aria-labelledby={`${uid}-ask`}>
        <legend className={hideAsk ? 'v-sr-only' : 'pa-big'} id={`${uid}-ask`}>{ask}</legend>
        {[1, 2, 3, 4, 5].map(n => (
          <label key={n} className={`pa-rask-star${n <= r.stars ? ' is-on' : ''}`}>
            <input type="radio" name={`${uid}-stars`} value={n} checked={r.stars === n} onChange={() => r.set({ stars: n })} aria-label={R.star(n)} />
            <Icon icon="Star01" size="28px" aria-hidden="true" />
          </label>
        ))}
      </fieldset>
      {line && <p className="pa-line">{line}</p>}
      <Textarea label={words} rows={rows} maxLength={MAX} value={r.text} onChange={(e) => r.set({ text: e.target.value.slice(0, MAX) })} hint={hint} />
      <Checkbox checked={r.consent} onChange={(v) => r.set({ consent: v })} label={R.consent} className="pa-consent" />
    </>
  );
}

/** The same form on a Home, once her project is delivered and she has not reviewed. After it goes, the card thanks her and offers
 *  Paste it on Google; as she leaves, the portal reads again so the card is gone on the next Home. */
export default function ReviewAsk({ card, biz = '', primary = true }) {
  const { toast, byId, reload } = usePortal();
  const r = useReview({ card, biz });
  const uid = useId();
  const sentRef = useRef(false); const reloadRef = useRef(reload); reloadRef.current = reload;
  useEffect(() => () => { if (sentRef.current) reloadRef.current?.(); }, []);
  if (!card || !card.delivered) return null;
  /* The door sends site: true for a website project (contract C3); a live address from the card or the progress card says so too. */
  const site = card.site === true || !!safeHref(card.site?.url || byId?.progress?.site?.url);
  const headId = `${uid}-h`;
  const send = async () => { if (await r.send()) { sentRef.current = true; toast.success(R.sentToast); } };
  return (
    <Card as="section" className="pa-sec pa-rask" aria-labelledby={headId} data-portal="review-ask">
      <h2 className="pa-rask-h" id={headId}>{site ? R.live : R.done}</h2>
      {r.sent ? (
        <>
          <p className="pa-line" role="status">{R.thanks}</p>
          {r.google && (
            <>
              <p className="pa-line">{R.googleLine}</p>
              <div className="pa-actions"><Button icon="Copy01" iconEnd="LinkExternal01" onClick={r.paste}>{R.google}</Button></div>
            </>
          )}
        </>
      ) : (
        <>
          <ReviewFields r={r} line={card.line} />
          <div className="pa-actions"><Button variant={primary ? 'primary' : 'secondary'} onClick={send} loading={r.busy}>{R.send}</Button></div>
        </>
      )}
    </Card>
  );
}
