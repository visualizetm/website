import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Avatar, Button, Icon, IconButton } from '../../ui';
import { COPY } from '../../shared/copy';
import { readSide, writeSide } from '../../lib/portalApp';
import { appApi } from '../appApi';
import { BizBadge } from './parts';

/* The portal on a computer (portal fixes, M4; docs/PORTAL-DESIGN.md, "Sizes"): a 264px sidebar replaces the tab bar and the Fab
 * from 1024px up. The avatar and the name; Home (the Main portal, only with two or more businesses); Businesses with their
 * badges, the open one's tabs nested under it and the current place highlighted with the business colour bar; at the bottom
 * Message Rob (the primary, Visualize red), You (the head's person button on a phone), Settings and Sign out. Rob's preview
 * (`inert`, docs/PREVIEW-EXACT-DECISIONS.md) draws every one of them as for her: Settings and Sign out there show the preview toast.
 *
 * It collapses (portal asks, part 5): the button at the top folds it to a 72px rail of icons, each with its title and aria-label.
 * In the rail a business's nested tabs step aside and the open business keeps the highlight; Message Rob is an icon button. The
 * choice is kept on this device (readSide and writeSide, one localStorage key) and comes back on reload. The width animates with
 * the motion tokens, which are zero under Reduce motion. */
const T = COPY.clientApp.side;
const store = () => { try { return window.localStorage; } catch { return null; } };

export default function Side({ client, businesses = [], current = '', atMain = false, atYou = false, tabs = [], tab = '', go, goApp, inert = null, onMessage, settingsPath, onSignedOut }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState(() => readSide(store()));
  const rail = state === 'rail';
  const toggle = () => { const next = rail ? 'open' : 'rail'; setState(next); writeSide(store(), next); };
  /* In the rail every link names itself: the words are hidden, so the title and the aria-label carry them (the kit's tooltip would be
     clipped by the 72px column, so the rail's icon buttons use the title instead). */
  const named = (label) => (rail ? { 'aria-label': label, title: label } : {});
  const signOut = async () => { if (inert) { inert('signOut'); return; } setBusy(true); await appApi.signOut(); setBusy(false); onSignedOut?.(); };
  const settings = () => (inert ? inert('change') : navigate(settingsPath));
  const multi = businesses.length >= 2;
  const nested = tabs.length >= 2 ? tabs : [];
  /* A business's tabs nest under it when open; in the rail they hide and the business itself carries the current place. */
  const showNested = nested.length > 0 && !(multi && rail);
  const tabList = (
    <ul className="pa-side-tabs">
      {nested.map(t => (
        <li key={t.id}>
          <button type="button" className={`pa-side-link pa-side-tab${t.id === tab ? ' is-on' : ''}`} aria-current={t.id === tab ? 'page' : undefined} onClick={() => go(t.path)} {...named(t.label)}>
            <Icon icon={t.icon} size={18} aria-hidden="true" /><span className="pa-side-text">{t.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const name = client?.firstName || client?.business || 'Your portal';
  return (
    <aside className="pa-side" aria-label="Your app" data-side-state={rail ? 'rail' : 'open'}>
      <div className="pa-side-top">
        <div className="pa-side-me" {...(rail ? { title: name } : {})}>
          <Avatar name={name} size="md" />
          <span className="pa-side-name">{name}</span>
        </div>
        <IconButton icon={rail ? 'ChevronRight' : 'ChevronLeft'} label={rail ? T.open : T.close} title={rail ? T.open : T.close} tooltip={false} onClick={toggle} aria-expanded={!rail} data-side="toggle" className="pa-side-toggle" />
      </div>
      <nav className="pa-side-nav" aria-label="Places">
        {multi && (
          <button type="button" className={`pa-side-link${atMain ? ' is-on' : ''}`} aria-current={atMain ? 'page' : undefined} onClick={() => goApp('/')} {...named(T.home)}>
            <Icon icon="Home02" size={20} aria-hidden="true" /><span className="pa-side-text">{T.home}</span>
          </button>
        )}
        {multi ? (
          <>
            <p className="pa-side-h" id="pa-side-biz">{T.businesses}</p>
            <ul className="pa-side-list" aria-labelledby="pa-side-biz">
              {businesses.map(b => {
                const on = b.id === current;
                const here = on && !showNested;
                const short = b.look?.short || 'Business';
                return (
                  <li key={b.id} style={b.look?.color ? { '--pa-brand': b.look.color } : undefined}>
                    <button type="button" className={`pa-side-link pa-side-biz${on ? ' is-open' : ''}${here ? ' is-on' : ''}`} aria-current={here ? 'page' : undefined} onClick={() => goApp(`/b/${b.id}`)}
                      {...named(b.needsCount > 0 ? T.bizWaiting(short, b.needsCount) : short)}>
                      <BizBadge look={b.look} size={28} /><span className="pa-side-text">{short}</span>
                      {b.needsCount > 0 && <span className="pa-count" aria-label={`${b.needsCount} waiting`}>{b.needsCount}</span>}
                    </button>
                    {on && showNested && tabList}
                  </li>
                );
              })}
            </ul>
          </>
        ) : tabList}
      </nav>
      <div className="pa-side-foot">
        {(rail
          ? <IconButton icon="MessageCircle01" label={T.message} title={T.message} tooltip={false} variant="primary" onClick={onMessage} className="pa-msg pa-side-msg" />
          : <Button icon="MessageCircle01" onClick={onMessage} className="pa-msg pa-side-msg">{T.message}</Button>)}
        <button type="button" className={`pa-side-link${atYou ? ' is-on' : ''}`} aria-current={atYou ? 'page' : undefined} onClick={() => go('/you')} {...named(T.you)}><Icon icon="User01" size={20} aria-hidden="true" /><span className="pa-side-text">{T.you}</span></button>
        {(inert || settingsPath) && (rail
          ? <IconButton icon="Settings01" label={T.settings} title={T.settings} tooltip={false} onClick={settings} className="pa-side-settings" />
          : <Button variant="ghost" icon="Settings01" onClick={settings} className="pa-side-settings">{T.settings}</Button>)}
        {(inert || onSignedOut) && (rail
          ? <IconButton icon="LogOut01" label={busy ? T.signingOut : T.signOut} title={T.signOut} tooltip={false} onClick={signOut} disabled={busy} className="pa-side-out" />
          : <Button variant="ghost" icon="LogOut01" onClick={signOut} loading={busy} className="pa-side-out">{busy ? T.signingOut : T.signOut}</Button>)}
      </div>
    </aside>
  );
}
