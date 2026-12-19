import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Toggle, Textarea, Checkbox, Input, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { appApi, homeCardSeen, markHomeCardSeen } from '../appApi';
import { pushSupported, needsHomeScreenForPush, standalone, isIOS, installPrompt } from '../device';
import { usePortal, Section, RowLink, copyText } from './parts';

/* You (portal revamp), a sub screen of Home: How did I do? (five stars and Send my review through the door's review action,
 * which runs the review link's own validation and consent gate), Alerts on this phone (the push door), Need more cards printed?
 * (the reorder: a confirm, then thirty seconds to undo), Know someone (the referral link), Add to Home Screen (once), Settings,
 * and Sign out as the text link at the bottom. Rob's preview (docs/PREVIEW-EXACT-DECISIONS.md) draws every control as for her;
 * each write goes through the portal's post (the preview toast, nothing sent), and the ones that do not (push on this phone,
 * Settings, Sign out) show the same toast through `inert`. */
const D = COPY.clientApp;
const S = COPY.clientApp.settings;
const UNDO_S = 30;

function Review({ card }) {
  const { post, toast, reload } = usePortal();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const send = async () => {
    if (!stars) { toast.info('Tap a star first.'); return; }
    if (text.trim().length < 20) { toast.info('Say a little more, a line or two.'); return; }
    setBusy(true);
    const r = await post({ action: 'review', rating: stars, text: text.trim(), consent });
    setBusy(false);
    if (r.preview) return;
    if (r.ok) { setSent(true); toast.success('Thank you. That means a lot.'); reload(); return; }
    toast.error(r.status === 429 ? 'That one is already in. Thank you.' : r.data?.error ? `${r.data.error[0].toUpperCase()}${r.data.error.slice(1)}.` : 'That did not go through. Try again.');
  };
  if (sent) return <Section id="review" title="How did I do?" mod="review"><p className="pa-line">Thank you. I read every one.</p></Section>;
  return (
    <Section id="review" title="How did I do?" mod="review">
      {card.line && <p className="pa-line">{card.line}</p>}
      <div className="pa-stars" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} className={`pa-star${n <= stars ? ' is-on' : ''}`} onClick={() => setStars(n)}><Icon icon="Star01" size="28px" /></button>)}
      </div>
      <Textarea label="What would you tell a friend?" rows={3} maxLength={800} value={text} onChange={(e) => setText(e.target.value.slice(0, 800))} hint={`${text.length} of 800.`} />
      <Checkbox checked={consent} onChange={setConsent} label="Rob can share this on visualizestudio.org" className="pa-consent" />
      <div className="pa-actions"><Button onClick={send} loading={busy}>Send my review</Button></div>
    </Section>
  );
}

const keyBytes = (b64) => { const pad = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
function Alerts({ card }) {
  const { post, toast, inert } = usePortal();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  /* Rob's preview draws the switch as on her phone, off, and never asks this browser for permission or a subscription. */
  const supported = inert ? true : pushSupported();
  useEffect(() => {
    if (!supported || inert) return undefined;
    let alive = true;
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => { if (alive && sub) setOn(true); }).catch(() => {});
    return () => { alive = false; };
  }, [supported, inert]);
  if (!supported) return needsHomeScreenForPush() ? <Section id="alerts" title="Alerts on this phone" mod="notifications"><p className="pa-line" role="note">{S.pingsIos}</p></Section> : null;
  const turnOn = async () => {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast.info(perm === 'denied' ? 'Notifications are blocked for this site in your browser settings.' : 'No permission given, so nothing changes.'); return; }
    const reg = await navigator.serviceWorker.ready;
    const key = (await (await fetch('/api/push-key')).json().catch(() => ({})))?.key;
    if (!key) { toast.info('Pushes are not set up on my end yet. Try again another day.'); return; }
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
    const r = await post({ action: 'push_on', subscription: sub.toJSON() });
    if (!r.ok) { toast.error(r.status === 429 ? 'That is a lot of changes for one day.' : 'That did not go through. Try again.'); return; }
    setOn(true); toast.success('On. I will keep it to one ping at a time.');
  };
  const turnOff = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await post({ action: 'push_off', endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {}); }
    setOn(false); toast.success('Off. No more pings on this phone.');
  };
  const toggle = async () => { if (inert) { inert('change'); return; } if (busy) return; setBusy(true); try { if (on) await turnOff(); else await turnOn(); } catch { toast.error('That did not go through. Try again.'); } finally { setBusy(false); } };
  return (
    <Section id="alerts" title="Alerts on this phone" mod="notifications">
      <Toggle checked={on} onChange={toggle} disabled={busy} label="Pings from Rob" description={card.line} className="pa-push" />
    </Section>
  );
}

/* The reorder (restyled): the picks with a quantity each, a note, Order, the confirm, then thirty seconds to undo before it goes;
 * a page closed inside the thirty seconds still sends it (sendBeacon), so a closed tab never loses an order. */
function Reorder({ card }) {
  const { api, post, toast, inert } = usePortal();
  const picks = Array.isArray(card.picks) ? card.picks : [];
  const max = Number(card.maxQty) || 500;
  const [qty, setQty] = useState({});
  const [note, setNote] = useState('');
  const [step, setStep] = useState('pick'); // pick | confirm | sending
  const pending = useRef(null);
  useEffect(() => {
    const flush = () => { const p = pending.current; if (!p) return; pending.current = null; clearTimeout(p.timer); try { navigator.sendBeacon(api, new Blob([JSON.stringify(p.body)], { type: 'application/json' })); } catch { /* nothing more to do */ } };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); };
  }, [api]);
  const chosen = picks.filter(p => Number(qty[p.id]) > 0).map(p => ({ ...p, qty: Math.min(max, Math.max(1, Math.round(Number(qty[p.id])))) }));
  const total = chosen.reduce((n, p) => n + p.price * p.qty, 0);
  const send = () => {
    const body = { action: 'reorder', items: chosen.map(p => ({ id: p.id, qty: p.qty })), note: note.trim().slice(0, 600) };
    /* Rob's preview: the post shows its toast at once, no thirty seconds and no undo, and the order stays as typed. */
    if (inert) { post(body); setStep('pick'); return; }
    setStep('sending');
    const timer = setTimeout(async () => {
      pending.current = null;
      const r = await post(body);
      if (r.ok) { toast.success(r.data?.line || "Got it. I'll send you a payment link."); setQty({}); setNote(''); setStep('pick'); }
      else { toast.error(r.status === 429 ? 'That is a few orders for one day. Message me and I will sort it.' : 'That did not go through. Try again.'); setStep('pick'); }
    }, UNDO_S * 1000);
    pending.current = { body, timer };
    toast.undo(`Sending your order: ${chosen.map(p => `${p.qty} x ${p.label}`).join(', ')}.`, () => { const p = pending.current; if (p) clearTimeout(p.timer); pending.current = null; setStep('pick'); toast.info('Cancelled. Nothing was sent.'); }, { seconds: UNDO_S });
  };
  return (
    <Section id="reorder" title="Need more cards printed?" mod="reorder">
      <p className="pa-line">{card.line}</p>
      {step === 'pick' && (
        <>
          <ul className="pa-list">
            {picks.map(p => (
              <li key={p.id} className="pa-pick">
                <span className="pa-row-text"><span className="pa-row-title">{p.label}</span><span className="pa-row-line">{p.priceText} each</span></span>
                <Input type="number" inputMode="numeric" min={0} max={max} value={qty[p.id] ?? ''} onChange={(e) => setQty(q => ({ ...q, [p.id]: e.target.value === '' ? '' : Math.min(max, Math.max(0, Math.round(Number(e.target.value) || 0))) }))} placeholder="0" aria-label={`How many ${p.label}`} className="pa-qty" />
              </li>
            ))}
          </ul>
          <Textarea label="Anything I should know?" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value.slice(0, 600))} placeholder="A new address, a colour change, a date you need it by" />
          <div className="pa-actions"><Button disabled={!chosen.length} onClick={() => setStep('confirm')}>Order{chosen.length ? ` ($${total.toLocaleString()})` : ''}</Button></div>
        </>
      )}
      {step === 'confirm' && (
        <div className="pa-confirm" role="group" aria-label="Confirm the order">
          <p className="pa-row-title">Send this order?</p>
          <ul className="pa-list">{chosen.map(p => <li key={p.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{p.qty} x {p.label}</span><span className="pa-row-line">${(p.price * p.qty).toLocaleString()}</span></span></li>)}</ul>
          <p className="pa-line">${total.toLocaleString()} before any rush or extras. No payment now: I'll send you a payment link.</p>
          <div className="pa-actions"><Button icon="Check" onClick={send}>Yes, send it</Button><Button variant="secondary" onClick={() => setStep('pick')}>Not yet</Button></div>
        </div>
      )}
      {step === 'sending' && <p className="pa-line">Sending it. You have thirty seconds to undo.</p>}
    </Section>
  );
}

function Referral({ card }) {
  const { toast } = usePortal();
  const url = safeHref(card.url);
  if (!url) return null;
  const share = async () => {
    try { if (typeof navigator.share === 'function') { await navigator.share({ title: 'Visualize Studio', text: String(card.message || url), url }); return; } }
    catch (e) { if (e?.name === 'AbortError') return; }
    toast[(await copyText(String(card.message || url))) ? 'success' : 'info']('Copied. Paste it anywhere.');
  };
  return (
    <Section id="refer" title="Know someone who needs this?" mod="referral">
      <p className="pa-line">Send them your link. I'll know they came from you.</p>
      <p className="pa-line pa-url">{url.replace(/^https:\/\//, '')}</p>
      <div className="pa-actions">
        <Button icon="Copy01" onClick={async () => { if (await copyText(url)) toast.success('Copied. Send it to anyone.'); else toast.info('Press and hold the link to copy it.'); }}>Copy my link</Button>
        <Button variant="secondary" icon="Share01" onClick={share}>Share</Button>
      </div>
    </Section>
  );
}

function HomeScreenCard({ preview = false }) {
  /* Rob's preview draws the card as on her phone the first time: this browser's own Home Screen state is never read or written,
     and Install never asks this browser to install anything. */
  const [seen, setSeen] = useState(() => !preview && (standalone() || homeCardSeen()));
  const [canInstall, setCanInstall] = useState(() => installPrompt.available());
  useEffect(() => installPrompt.subscribe(setCanInstall), []);
  if (seen) return null;
  const done = () => { if (!preview) markHomeCardSeen(); setSeen(true); };
  return (
    <Section id="a2hs" title={D.home.title}>
      <p className="pa-line">{isIOS() ? D.home.ios : canInstall ? D.home.android : D.home.other}</p>
      <div className="pa-actions">
        {canInstall && <Button onClick={async () => { if (!preview) await installPrompt.show(); done(); }}>{D.home.install}</Button>}
        <Button variant={canInstall ? 'secondary' : 'primary'} onClick={done}>{canInstall ? D.home.later : D.home.done}</Button>
      </div>
    </Section>
  );
}

export default function You({ only = null }) {
  const { byId, inert, settingsPath, onSignedOut } = usePortal();
  const on = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const signOut = async () => { if (inert) { inert('signOut'); return; } setBusy(true); await appApi.signOut(); setBusy(false); onSignedOut?.(); };
  const settings = () => (inert ? inert('change') : navigate(settingsPath, { state: { pa: true } }));
  const theirs = safeHref(byId.their_reviews?.googleLink); const show = safeHref(byId.showcase?.url);
  return (
    <div className="pa-stack">
      {on('review') && byId.review && <Review card={byId.review} />}
      {on('notifications') && byId.notifications && <Alerts card={byId.notifications} />}
      {on('reorder') && byId.reorder && <Reorder card={byId.reorder} />}
      {on('referral') && byId.referral && <Referral card={byId.referral} />}
      {on('their_reviews', 'showcase') && (theirs || show) && (
        <Section id="links" title="Your pages" mod={['their_reviews', 'showcase']}>
          {theirs && <RowLink href={theirs} icon="Star01" title="Your Google reviews" line={byId.their_reviews.line || 'Open on Google'} trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} />}
          {show && <RowLink href={show} icon="Globe01" title="Your showcase" line="Your work on visualizestudio.org" trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} />}
        </Section>
      )}
      {!only && <HomeScreenCard preview={!!inert} />}
      {!only && (inert || settingsPath) && <Section id="settings" title="Settings"><RowLink onClick={settings} icon="Settings01" title={S.title} line={S.codeLine} trailing={<Icon icon="ChevronRight" size="var(--v-icon-sm)" />} /></Section>}
      {!only && <Button variant="ghost" className="pa-signout" onClick={signOut} loading={busy}>{busy ? S.signingOut : S.signOut}</Button>}
    </div>
  );
}
