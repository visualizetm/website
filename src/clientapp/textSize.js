/* The phone's own text size (portal next, SPEC 1b). An iPhone has one text size setting for every app, and a web page only follows it
 * when it asks: Apple's keyword -apple-system-body is the size the phone would draw body text at, 17px as it ships, 14 to 53 as the
 * person sets it. This reads it, turns it into a scale from 1 to 1.35 (17px is 1), and writes it as --v-text-scale on <html>, where
 * the client app's type tokens multiply by it (src/ui/tokens.js, the block under data-v-app='client').
 *
 *   When    in ClientApp's layout effect, so before the first words are painted and nothing moves; again when the app comes back to
 *           the front (visibilitychange, pageshow) and whenever the probe itself changes size (the setting changed while the app is
 *           open, or a text zoom).
 *   Where   on <html>, the client app's root. A sheet, a toast and the planner's layer each open in a .lay-root of their own on the
 *           body, and they all read it from there. Only ClientApp starts this: the CRM, the Call Room, the public site and Rob's
 *           previews never carry it.
 *   Proof   a browser that does not know the keyword drops the line, and the probe would then read whatever size it had before. So
 *           two probes start at different sizes, 10px and 30px: they can only agree when the keyword replaced both. Anything else
 *           is a scale of 1, and nothing is left behind to watch.
 *   Ruler   a third probe is a plain 17px. A text zoom makes every word on the page bigger by itself, the ruler too, so the scale is
 *           the body size against the ruler and the zoom is never counted twice.
 *
 *   Who     an iPhone and an iPad answer 17 as they ship (14 at the smallest setting, 53 at the largest). A Mac's Safari knows the
 *           keyword too and answers 13, so it is 1. Chrome, Firefox and Android do not know it: 1.
 *   Cost    one style read when the app opens and one each time it comes back. Never a layout, and nothing when a page changes.
 *
 * Nothing is stored and nothing is sent. The probes are outside every .lay-root, so the scale can not change what is measured. */
import { useLayoutEffect } from 'react';

export const BODY_PX = 17;          // --v-text-md on the client app, and the iPhone's body size as it ships
export const SCALE_MAX = 1.35;
export const SCALE_VAR = '--v-text-scale';
export const APP_ATTR = 'data-v-app';
export const APPLE_BODY = '-apple-system-body';

/** The scale for a body size in px, against what a plain 17px measures here. Never under 1, never over 1.35, and 1 for anything that
 * is not a size. */
export function textScale(px, ruler = BODY_PX) {
  const body = parseFloat(px); const plain = parseFloat(ruler);
  if (!Number.isFinite(body) || !Number.isFinite(plain) || body <= 0 || plain <= 0) return 1;
  return Math.round(Math.min(SCALE_MAX, Math.max(1, body / plain)) * 1000) / 1000;
}

/** The hidden probes, or null when this browser does not have Apple's sizes. */
function openProbe(win) {
  const doc = win.document;
  if (typeof win.CSS?.supports === 'function' && !win.CSS.supports('font', APPLE_BODY)) return null;
  const el = (tag, css) => { const n = doc.createElement(tag); for (const [k, v] of css) n.style.setProperty(k, v); return n; };
  /* A box of no size, so it can not scroll the page or cover anything; each probe in it is one letter's square. */
  const box = el('div', [['position', 'fixed'], ['top', '0'], ['left', '0'], ['width', '0'], ['height', '0'], ['overflow', 'hidden'], ['visibility', 'hidden'], ['pointer-events', 'none']]);
  box.setAttribute('aria-hidden', 'true');
  box.setAttribute('data-text-probe', '');
  const square = (size, apple) => { const n = el('div', [['font-size', size], ...(apple ? [['font', APPLE_BODY]] : []), ['width', '1em'], ['height', '1em']]); box.appendChild(n); return n; };
  const small = square('10px', true); const large = square('30px', true); const ruler = square(`${BODY_PX}px`, false);
  doc.body.appendChild(box);
  const px = (n) => parseFloat(win.getComputedStyle(n).fontSize);
  const read = () => { const a = px(small); return a > 0 && a === px(large) ? textScale(a, px(ruler)) : null; };
  if (read() === null) { box.remove(); return null; }
  return { box, watched: small, scale: () => read() ?? 1 };
}

/** Follow the phone's text size from now on. Returns the way to stop, which takes everything back off the page. */
export function startTextSize(win = window) {
  const doc = win.document; const root = doc.documentElement;
  root.setAttribute(APP_ATTR, 'client');
  let last = null; let stopped = false; let probe = null; let watch = null;
  const write = (scale) => { if (scale === last) return; last = scale; root.style.setProperty(SCALE_VAR, String(scale)); };
  const again = () => { if (!stopped && probe) write(probe.scale()); };
  const onVisible = () => { if (doc.visibilityState !== 'hidden') again(); };
  /* The next frame, never inside the observer's own turn, so the rest of the page resizes in a pass of its own. */
  const onSize = () => { win.requestAnimationFrame(again); };
  try { probe = openProbe(win); } catch { probe = null; }
  write(probe ? probe.scale() : 1);
  if (probe) {
    doc.addEventListener('visibilitychange', onVisible);
    win.addEventListener('pageshow', again);
    if (typeof win.ResizeObserver === 'function') { watch = new win.ResizeObserver(onSize); watch.observe(probe.watched); }
    else win.addEventListener('resize', onSize);
  }
  return () => {
    stopped = true;
    doc.removeEventListener('visibilitychange', onVisible);
    win.removeEventListener('pageshow', again);
    win.removeEventListener('resize', onSize);
    watch?.disconnect();
    probe?.box.remove();
    root.style.removeProperty(SCALE_VAR);
    root.removeAttribute(APP_ATTR);
  };
}

/** ClientApp's one line. A layout effect with no dependencies: it runs once, before the browser paints, and sets no state. */
export function useTextSize() { useLayoutEffect(() => startTextSize(), []); }
