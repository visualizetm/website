import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Icon, IconButton } from '../../ui';
import { COPY } from '../../shared/copy';
import { usePortal } from './parts';
import { TIP_DAY, tipKey, didKey, tipAllowed, pickTip } from './tipRule';

/* Tips (inline forms job, docs/INLINE-FORMS-DECISIONS.md; portal next, docs/portal-approved/SPEC.md section 7): one short line
 * above a block, in Rob's I, so they know what to do there. Not a card and not a banner: a small info mark, the words in the
 * secondary text color and an X. The words are Rob's own for that block (block.tip) or the stock line for its kind (tipKeyOf,
 * COPY.clientApp.tips). Show tips off for the portal (tipsOn false on the business's look, or on All businesses) draws none.
 *
 * One tip on a screen: the first to ask for the place keeps it until they leave, so hiding it never brings the next one. When it
 * may show at all is tipRule.js: never for something they have done, at most one new one a day, none during the walkthrough.
 * Everything is kept on this device only (localStorage inside try/catch; a phone that refuses storage remembers for this visit);
 * nothing is written to the server. Nothing here moves, so Reduce motion has nothing to stop. */
const T = COPY.clientApp.tips;
const visit = new Map(); // what this visit remembers when the phone refuses storage
const read = (key) => { if (visit.has(key)) return visit.get(key); try { return window.localStorage.getItem(key) || ''; } catch { return ''; } };
const write = (key, v) => { visit.set(key, v); try { window.localStorage.setItem(key, v); } catch { /* storage refused: this visit only */ } };
const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const holder = { tip: null }; // the one tip on screen

/** Whether this portal shows tips now: Show tips on (the Main portal's own switch, else the business's look or the plain read's
 *  flag) and the walkthrough finished. */
export function tipsOnOf(data) {
  if (!data || data.tour) return false;
  if (data.account) return data.main?.tipsOn !== false;
  if (data.look) return data.look.tipsOn !== false;
  return data.tipsOn !== false;
}

/** What this device remembers doing, by a tip's kind ('steps', 'team'): did(kind) reads it, mark(kind) keeps it. */
export function useDid() {
  const preview = !!usePortal()?.readOnly;
  return { did: useCallback((kind) => read(didKey(kind, preview)) === '1', [preview]), mark: useCallback((kind) => write(didKey(kind, preview), '1'), [preview]) };
}

/** The one tip a page of blocks shows: from its candidates in order ({ id, kind, text, own, done }), chosen as the page opens and
 *  kept for the visit. */
export function usePageTip(list) {
  const { data, api, readOnly } = usePortal() || {};
  const [pick] = useState(() => (tipsOnOf(data) ? pickTip(list.map(t => ({ ...t, held: read(tipKey(t.id, api, readOnly)) })), { lastNew: read(TIP_DAY), today: dayNow(), daily: !readOnly }) : null));
  return pick ? pick.id : '';
}

/** The tip above one block: `text` (Rob's) wins, else the stock line for `kind`; nothing when there is neither. `done` says they
 *  have already done it. */
export default function Tip({ id, kind = '', text = '', done = false }) {
  const { data, api, readOnly } = usePortal() || {};
  const key = tipKey(id, api, readOnly);
  const words = String(text || '').trim() || T[kind] || '';
  const may = !!id && !!words && !done && tipsOnOf(data);
  const [mine, setMine] = useState(false);
  const me = useRef({});
  useLayoutEffect(() => {
    const it = me.current;
    if (!may || (holder.tip && holder.tip !== it)) return undefined;
    const held = read(key);
    if (!tipAllowed({ held, lastNew: read(TIP_DAY), today: dayNow(), daily: !readOnly })) return undefined;
    holder.tip = it;
    if (held !== 'seen') { write(key, 'seen'); if (!readOnly) write(TIP_DAY, dayNow()); }
    setMine(true);
    return undefined;
  }, [may, key, readOnly]);
  /* The place is given up only on the way out, so nothing takes it after an X. */
  useLayoutEffect(() => { const it = me.current; return () => { if (holder.tip === it) holder.tip = null; }; }, []);
  if (!may || !mine) return null;
  return (
    <div className="pa-tip" role="note" data-tip={kind || 'own'} data-tip-id={id}>
      <Icon icon="InfoCircle" size="var(--v-icon-sm)" className="pa-tip-i" aria-hidden="true" />
      <span className="pa-tip-t">{words}</span>
      <IconButton icon="XClose" label={T.hide} tooltip={false} className="pa-tip-x" onClick={() => { write(key, '1'); setMine(false); }} />
    </div>
  );
}

/** The old welcome line. The walkthrough took its place: until it is finished no tip shows, and once it is there is nothing left
 *  to welcome them to. The frame still draws this, so it stays as nothing until the frame lets it go. */
export function WelcomeTip() { return null; }

export const tipStyles = `
  .pa-tip { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); margin: 0 0 var(--v-space-1); color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: 0; }
  .pa-tip-i { flex: none; color: var(--v-text-2); }
  .pa-tip-t { flex: 1 1 auto; min-width: 0; }
  .pa-tip-x.v-ibtn { flex: none; margin-right: calc(var(--v-space-2) * -1); color: var(--v-text-2); }
  .pa-stack > .pa-tip { margin-bottom: calc(var(--v-space-3) * -1); } /* in a stack the tip hugs the block under it, not the one above */
  @media (prefers-reduced-motion: reduce) { .pa-tip-x.v-ibtn, .pa-tip-x.v-ibtn:active { transition: none; transform: none; } }
  [data-v-motion='reduce'] .pa-tip-x.v-ibtn, [data-v-motion='reduce'] .pa-tip-x.v-ibtn:active { transition: none; transform: none; }
`;
