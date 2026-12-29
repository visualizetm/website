/*
 * Pings on this phone: the one switch, for Alerts, for the first Done screen and for the walkthrough's end. It asks this browser for
 * permission only when it is tapped, and writes through the portal's own push_on and push_off.
 */
import { useEffect, useState } from 'react';
import { pushSupported } from '../device';
import { usePortal } from './parts';

const keyBytes = (b64) => { const pad = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
/** { on, busy, supported, toggle }: pings on this phone. toggle asks the browser, then tells the portal's door (the home lead). */
export function usePings() {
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
  return { on, busy, supported, toggle };
}
