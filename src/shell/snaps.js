/* ── The screen beneath an interactive Back (milestone 3) ──
 * When a push leaves a screen, a static copy of its content is kept by the depth of the entry, so the edge swipe
 * can show it under the screen that follows the finger (src/shell/useEdgeBack.js). A file of its own, so the client's app takes it without the admin's back tree. A copy is skipped for a very
 * large screen (a long list), which then shows the plain ground under the moving screen. */
const SNAP_LIMIT = 1400;
const snaps = new Map();
export function captureSnapshot(idx) {
  try {
    const main = document.querySelector('.sh-content');
    if (!main) return;
    if (main.getElementsByTagName('*').length > SNAP_LIMIT) { snaps.delete(idx); return; }
    const clone = main.cloneNode(true);
    clone.removeAttribute('id'); clone.setAttribute('aria-hidden', 'true'); clone.setAttribute('inert', '');
    clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    snaps.set(idx, clone);
    for (const k of [...snaps.keys()]) if (k < idx - 4) snaps.delete(k);
  } catch { /* the swipe falls back to the plain ground */ }
}
export const snapshotFor = (idx) => snaps.get(idx) || null;
