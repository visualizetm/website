import { useState } from 'react';
import { Icon, IconButton } from '../../ui';
import { COPY } from '../../shared/copy';
import { usePortal } from './parts';

/* Tips (inline forms job, docs/INLINE-FORMS-DECISIONS.md): one short line above a block, in Rob's I, so she knows what to do there.
 * Not a card and not a banner: 13px in the secondary text colour, a small info mark and an X. The words are Rob's own for that
 * block (block.tip) or the stock line for its kind (tipKeyOf, COPY.clientApp.tips). Show tips off for the portal (tipsOn false on
 * the business's look, or on the Main portal) draws none.
 *
 * Her X hides that tip on this device: one localStorage key per block (inside try/catch; a phone that refuses storage hides it
 * for this visit only). Nothing is written to the server. Rob's preview keeps its hides under their own keys, so hiding one there
 * never hides hers. Nothing here moves, so Reduce motion has nothing to stop. */
const T = COPY.clientApp.tips;
const PREFIX = 'vz-tip:';
const hiddenThisVisit = new Set();

const keyOf = (id, api, readOnly) => `${PREFIX}${readOnly ? 'preview:' : ''}${id === 'welcome' ? 'welcome' : `${api || ''}:${id}`}`;
function isHidden(key) {
  if (hiddenThisVisit.has(key)) return true;
  try { return window.localStorage.getItem(key) === '1'; } catch { return false; }
}
function hide(key) {
  hiddenThisVisit.add(key);
  try { window.localStorage.setItem(key, '1'); } catch { /* storage refused: hidden for this visit */ }
}

/** Whether this portal shows tips: the Main portal's own switch, else the business's look (or the plain read's flag). */
export function tipsOnOf(data) {
  if (!data) return false;
  if (data.account) return data.main?.tipsOn !== false;
  if (data.look) return data.look.tipsOn !== false;
  return data.tipsOn !== false;
}

/** The tip above one block: `text` (Rob's) wins, else the stock line for `kind`; nothing when there is neither. */
export default function Tip({ id, kind = '', text = '' }) {
  const { data, api, readOnly } = usePortal() || {};
  const key = keyOf(id, api, readOnly);
  const [gone, setGone] = useState(() => isHidden(key));
  const words = String(text || '').trim() || T[kind] || '';
  if (!id || !words || gone || !tipsOnOf(data)) return null;
  return (
    <div className="pa-tip" role="note" data-tip={kind || 'own'} data-tip-id={id}>
      <Icon icon="InfoCircle" size="var(--v-icon-sm)" className="pa-tip-i" aria-hidden="true" />
      <span className="pa-tip-t">{words}</span>
      <IconButton icon="XClose" label={T.hide} tooltip={false} className="pa-tip-x" onClick={() => { hide(key); setGone(true); }} />
    </div>
  );
}

/** The welcome at the top of Home: the same line, shown until she hides it on this device (one key for the whole app). */
export function WelcomeTip() {
  return <Tip id="welcome" kind="welcome" />;
}

export const tipStyles = `
  .pa-tip { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); margin: 0 0 var(--v-space-1); color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: 0; }
  .pa-tip-i { flex: none; color: var(--v-text-2); }
  .pa-tip[data-tip-id='welcome'] { margin-bottom: var(--v-space-3); }
  .pa-tip-t { flex: 1 1 auto; min-width: 0; }
  .pa-tip-x.v-ibtn { flex: none; margin-right: calc(var(--v-space-2) * -1); color: var(--v-text-2); }
  .pa-stack > .pa-tip { margin-bottom: calc(var(--v-space-3) * -1); } /* in a stack the tip hugs the block under it, not the one above */
  .v-stagger-item > * + .pa-tip { margin-top: var(--v-space-4); }
  .pa-stack > .v-stagger-item:has(> .pa-tip:only-child),
  .pa-stack > .v-stagger-item:has(> .pa-tip + .pa-cardblock:empty),
  .pa-stack > .v-stagger-item:has(> .pa-tip + .pa-cardblock > .pa-stack:empty:only-child) { display: none; }
  @media (prefers-reduced-motion: reduce) { .pa-tip-x.v-ibtn, .pa-tip-x.v-ibtn:active { transition: none; transform: none; } }
  [data-v-motion='reduce'] .pa-tip-x.v-ibtn, [data-v-motion='reduce'] .pa-tip-x.v-ibtn:active { transition: none; transform: none; }
`;
