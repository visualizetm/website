import { useEffect, useId, useRef, useState } from 'react';
import { Button, Card, Checkbox, Icon, Textarea } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { usePortal, copyText } from './parts';

/* The review ask (portal asks, part 5): once her project is delivered and she has not reviewed, Home leads with this card. Five
 * real radios drawn as 44px stars, her words, the consent tick, and Send review, which posts the door's existing review action
 * exactly as You's form does ({ action: 'review', rating, text, consent }), so the review link's own validation and consent gate
 * hold. After it goes, the card thanks her and offers Paste it on Google: her words to the clipboard, then the studio's Google
 * review link in a new tab, only when that link passes safeHref. Rob's preview draws the card exactly as for her; Send review
 * there only shows the preview toast. `biz` (the Main portal's review card for one business) rides on the review post. */
const R = COPY.clientApp.reviewAsk;
const MAX = 800;

export default function ReviewAsk({ card, biz = '', primary = true }) {
  const { post, toast, byId, reload } = usePortal();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const uid = useId();
  /* After a send the thanks and Paste it on Google stay while she is here; as she leaves, the portal reads again so the card
     (and You's review form) are gone on the next Home. */
  const sentRef = useRef(false); const reloadRef = useRef(reload); reloadRef.current = reload;
  useEffect(() => () => { if (sentRef.current) reloadRef.current?.(); }, []);
  if (!card || !card.delivered) return null;
  /* The door sends site: true for a website project (contract C3); a live address from the card or the progress card says so too. */
  const site = card.site === true || !!safeHref(card.site?.url || byId?.progress?.site?.url);
  const google = safeHref(card.google);
  const googleOk = /^https:\/\//i.test(google);
  const headId = `${uid}-h`;
  const send = async () => {
    if (!stars) { toast.info(R.pickStar); return; }
    if (text.trim().length < 20) { toast.info(R.more); return; }
    setBusy(true);
    const words = text.trim();
    const r = await post({ action: 'review', rating: stars, text: words, consent, ...(biz ? { biz } : {}) });
    setBusy(false);
    if (r.preview) return; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { sentRef.current = true; setSent(words); toast.success(R.sentToast); return; }
    toast.error(r.status === 429 ? R.already : r.data?.error ? `${r.data.error[0].toUpperCase()}${r.data.error.slice(1)}.` : R.failed);
  };
  const paste = async () => {
    const copied = await copyText(sent);
    toast[copied ? 'success' : 'info'](copied ? R.copied : R.notCopied);
    try { window.open(google, '_blank', 'noopener,noreferrer'); } catch { /* the link stays on the card for another tap */ }
  };
  return (
    <Card as="section" className="pa-sec pa-rask" aria-labelledby={headId} data-portal="review-ask">
      <h2 className="pa-rask-h" id={headId}>{site ? R.live : R.done}</h2>
      {sent ? (
        <>
          <p className="pa-line" role="status">{R.thanks}</p>
          {googleOk && (
            <>
              <p className="pa-line">{R.googleLine}</p>
              <div className="pa-actions"><Button icon="Copy01" iconEnd="LinkExternal01" onClick={paste}>{R.google}</Button></div>
            </>
          )}
        </>
      ) : (
        <>
          <fieldset className="pa-rask-stars" role="radiogroup" aria-labelledby={`${uid}-ask`}>
            <legend className="pa-big" id={`${uid}-ask`}>{R.ask}</legend>
            {[1, 2, 3, 4, 5].map(n => (
              <label key={n} className={`pa-rask-star${n <= stars ? ' is-on' : ''}`}>
                <input type="radio" name={`${uid}-stars`} value={n} checked={stars === n} onChange={() => setStars(n)} aria-label={R.star(n)} />
                <Icon icon="Star01" size="28px" aria-hidden="true" />
              </label>
            ))}
          </fieldset>
          {card.line && <p className="pa-line">{card.line}</p>}
          <Textarea label={R.words} rows={3} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} hint={R.count(text.length, MAX)} />
          <Checkbox checked={consent} onChange={setConsent} label={R.consent} className="pa-consent" />
          <div className="pa-actions"><Button variant={primary ? 'primary' : 'secondary'} onClick={send} loading={busy}>{R.send}</Button></div>
        </>
      )}
    </Card>
  );
}
