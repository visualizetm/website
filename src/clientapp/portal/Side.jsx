import { useState } from 'react';
import { Button, Icon, IconButton } from '../../ui';
import { COPY } from '../../shared/copy';
import { readSide, writeSide, shortDate } from '../../lib/portalApp';
import { Tile } from './parts';
import Switcher from './Switcher';

/* The portal's side menu on a computer (portal revamp 2; docs/PORTAL-DESIGN.md, "Phone, tablet and computer"): from 1024px up it
 * replaces the tab bar and the Fab. Top to bottom: the business switcher with the panel toggle on its right; the current portal's
 * pages (the current one a filled pill one surface step up, aria-current="page"); Needs you, one row per shown business that
 * switches to it (two or more businesses only); then, at the foot, the newest line From Rob, You and Message Rob (always Visualize
 * red). Exactly one element here carries aria-current="page": the current page, or You on /you. Settings and Sign out live on the
 * You screen. Rob's preview draws it as for her: navigation moves, Message Rob opens its sheet, whose send is inert there.
 *
 * It folds to a 72px rail of icons (the toggle), each named by its aria-label and title; the words, the Needs you label and From
 * Rob step aside, a business row is its tile with the count as a small badge. The choice is kept on this device (readSide and
 * writeSide, one localStorage key) and comes back on reload. The width snaps: motion is opacity and transform only. */
const T = COPY.clientApp.side;
const store = () => { try { return window.localStorage; } catch { return null; } };

export default function Side({ place, businesses = [], current = '', multi = false, atYou = false, tabs = [], tab = '', feed = null, go, goApp, onMessage, onSwitchOpen }) {
  const [state, setState] = useState(() => readSide(store()));
  const rail = state === 'rail';
  const toggle = () => { const next = rail ? 'open' : 'rail'; setState(next); writeSide(store(), next); };
  /* In the rail every control names itself: the words are hidden, so the title and the aria-label carry them (the kit's tooltip would
     be clipped by the 72px column). */
  const named = (label) => (rail ? { 'aria-label': label, title: label } : {});
  const pages = Array.isArray(tabs) ? tabs : [];
  const list = Array.isArray(businesses) ? businesses : [];
  const showNeeds = list.length >= 2;
  return (
    <aside className="pa-side" aria-label={T.menu} data-side-state={rail ? 'rail' : 'open'}>
      <div className="pa-side-top">
        <Switcher place={place} businesses={list} current={current} multi={multi} onOpen={onSwitchOpen} mode="menu" rail={rail} goApp={goApp} className="pa-side-switch" />
        <IconButton icon="LayoutLeft" label={rail ? T.open : T.close} title={rail ? T.open : T.close} tooltip={false} onClick={toggle} aria-expanded={!rail} data-side="toggle" className="pa-side-toggle" />
      </div>
      <nav className="pa-side-nav" aria-label={T.places}>
        {pages.length > 0 && (
          <ul className="pa-side-tabs">
            {pages.map(t => {
              const on = !atYou && t.id === tab;
              return (
                <li key={t.id}>
                  <button type="button" className={`pa-side-link pa-side-tab${on ? ' is-on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => go(t.path)} {...named(t.label)}>
                    <Icon icon={t.icon || 'File02'} size={20} aria-hidden="true" /><span className="pa-side-text">{t.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {showNeeds && (
          <>
            <p className="pa-side-h" id="pa-side-needs">{T.needsYou}</p>
            <ul className="pa-side-list" aria-labelledby="pa-side-needs">
              {list.map(b => {
                const short = b.look?.short || 'Business';
                const n = Number(b.needsCount) || 0;
                const label = n > 0 ? T.bizWaiting(short, n) : short;
                return (
                  <li key={b.id}>
                    <button type="button" className="pa-side-link pa-side-biz" data-side-biz={b.id} onClick={() => goApp(`/b/${b.id}`)} aria-label={label} {...(rail ? { title: label } : {})}>
                      <Tile look={b.look} size={28} /><span className="pa-side-text">{short}</span>
                      {n > 0 && <span className="pa-side-n pa-num" aria-hidden="true">{n}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </nav>
      <div className="pa-side-foot">
        {feed?.text && (
          <section className="pa-side-note" aria-labelledby="pa-side-note-h" data-side="from-rob">
            <h2 className="pa-side-note-h" id="pa-side-note-h">{T.fromRob}</h2>
            <p className="pa-side-note-t">{feed.text}</p>
            {shortDate(feed.at) && <p className="pa-side-note-at pa-num">{shortDate(feed.at)}</p>}
          </section>
        )}
        <button type="button" className={`pa-side-link pa-side-you${atYou ? ' is-on' : ''}`} aria-current={atYou ? 'page' : undefined} onClick={() => go('/you')} {...named(T.you)}>
          <Icon icon="User01" size={20} aria-hidden="true" /><span className="pa-side-text">{T.you}</span>
        </button>
        {(rail
          ? <IconButton icon="MessageCircle01" label={T.message} title={T.message} tooltip={false} variant="primary" onClick={onMessage} className="pa-msg pa-side-msg" />
          : <Button icon="MessageCircle01" onClick={onMessage} className="pa-msg pa-side-msg">{T.message}</Button>)}
      </div>
    </aside>
  );
}
