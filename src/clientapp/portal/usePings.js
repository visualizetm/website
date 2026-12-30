/*
 * Pings on this phone: the one switch, for Alerts, for the first Done screen and for the walkthrough's end. It asks this browser for
 * permission only when it is tapped, and writes through the portal's own push_on and push_off.
 *
 * usePings() -> { on, busy, supported, toggle, note }
 *   on, busy    where the switch stands, and whether a change is on its way
 *   supported   this browser can get pings (an iPhone in Safari cannot until the app is on its Home Screen: needsHomeScreenForPush)
 *   toggle()    turns them on or off. A change that did not go through leaves the switch where it was
 *   note        one line on what happened, for under the switch: turned on, turned off, or why not. '' until they tap
 * Without a place for the note, pass { say: 'toast' } and it goes out as a message at the bottom. All but one: how to unblock alerts is
 * steps to follow, so it stays, as the note, and every place draws it.
 */
import { useEffect, useRef, useState } from 'react';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { pushSupported } from '../device';
import { usePortal } from './parts';

const P = COPY.clientApp.pages;
const keyBytes = (b64) => { const pad = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
/** The worker, or null when it is not there yet: it registers in an idle moment after load, and the switch must not hang on it. */
const worker = () => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 3000))]);

export function usePings({ say = 'note' } = {}) {
  const { post, toast, inert, reload, byId } = usePortal();
  const none = Number(byId?.notifications?.devices ?? 1) === 0; // I hold no phone of theirs: a new code signed every one of them out
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  /* Rob's preview draws the switch as on her phone, off, and never asks this browser for permission or a subscription. */
  const supported = inert ? true : pushSupported();
  useEffect(() => {
    if (!supported || inert) return undefined;
    let alive = true;
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => { if (alive && sub && !none) setOn(true); }).catch(() => {});
    return () => { alive = false; };
  }, [supported, inert, none]);
  /* Each answers [the switch, the words, whether it is good news]. */
  const turnOn = async () => {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return [false, perm === 'denied' ? P.blocked : P.noPermission];
    const reg = await worker();
    if (!reg) return [false, P.notYet];
    const key = (await (await fetch('/api/push-key')).json().catch(() => ({})))?.key;
    if (!key) return [false, P.notSetUp];
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
    const r = await post({ action: 'push_on', subscription: sub.toJSON() });
    return r.ok ? [true, P.pingsOn, true] : [false, r.status === 429 ? P.tooMany : P.failed];
  };
  const turnOff = async () => {
    const reg = await worker();
    if (!reg) return [true, P.notYet];
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await post({ action: 'push_off', endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {}); }
    return [false, P.pingsOff, true];
  };
  const toggle = async () => {
    if (inert) { inert('change'); return; }
    if (busy) return;
    setBusy(true); setNote('');
    const [next, words, good] = await (on ? turnOff() : turnOn()).catch(() => [on, P.failed]);
    if (!live.current) return;
    setBusy(false); setOn(next); if (good) reload?.(); // the count of their phones moved with it
    if (say === 'toast' && words !== P.blocked) toast[good ? 'success' : 'info'](words); else setNote(words); // blocked is steps to follow in their phone's Settings: gone in four seconds, nobody could
  };
  return { on, busy, supported, toggle, note };
}
