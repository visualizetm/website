import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Avatar, Button, Icon } from '../../ui';
import { appApi } from '../appApi';
import { BizBadge } from './parts';

/* The portal on a computer (portal fixes, M4; docs/PORTAL-DESIGN.md, "Sizes"): a 264px sidebar replaces the tab bar and the Fab
 * from 1024px up. The avatar and the name; Home (the Main portal, only with two or more businesses); Businesses with their
 * badges, the open one's tabs nested under it and the current place highlighted with the business colour bar; at the bottom
 * Message Rob (the primary, Visualize red), You (the head's person button on a phone), Settings and Sign out. Rob's preview draws it with no write control. */

export default function Side({ client, businesses = [], current = '', atMain = false, atYou = false, tabs = [], tab = '', go, goApp, readOnly, onMessage, settingsPath, onSignedOut }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const signOut = async () => { setBusy(true); await appApi.signOut(); setBusy(false); onSignedOut?.(); };
  const nested = tabs.length >= 2 ? tabs : [];
  const tabList = (
    <ul className="pa-side-tabs">
      {nested.map(t => (
        <li key={t.id}>
          <button type="button" className={`pa-side-link pa-side-tab${t.id === tab ? ' is-on' : ''}`} aria-current={t.id === tab ? 'page' : undefined} onClick={() => go(t.path)}>
            <Icon icon={t.icon} size={18} /><span className="pa-side-text">{t.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const name = client?.firstName || client?.business || 'Your portal';
  return (
    <aside className="pa-side" aria-label="Your app">
      <div className="pa-side-me">
        <Avatar name={name} size="md" />
        <span className="pa-side-name">{name}</span>
      </div>
      <nav className="pa-side-nav" aria-label="Places">
        {businesses.length >= 2 && (
          <button type="button" className={`pa-side-link${atMain ? ' is-on' : ''}`} aria-current={atMain ? 'page' : undefined} onClick={() => goApp('/')}>
            <Icon icon="Home02" size={20} /><span className="pa-side-text">Home</span>
          </button>
        )}
        {businesses.length >= 2 ? (
          <>
            <p className="pa-side-h" id="pa-side-biz">Businesses</p>
            <ul className="pa-side-list" aria-labelledby="pa-side-biz">
              {businesses.map(b => {
                const on = b.id === current;
                return (
                  <li key={b.id} style={b.look?.color ? { '--pa-brand': b.look.color } : undefined}>
                    <button type="button" className={`pa-side-link pa-side-biz${on ? ' is-open' : ''}${on && !nested.length ? ' is-on' : ''}`} aria-current={on && !nested.length ? 'page' : undefined} onClick={() => goApp(`/b/${b.id}`)}>
                      <BizBadge look={b.look} size={28} /><span className="pa-side-text">{b.look?.short || 'Business'}</span>
                      {b.needsCount > 0 && <span className="pa-count" aria-label={`${b.needsCount} waiting`}>{b.needsCount}</span>}
                    </button>
                    {on && tabList}
                  </li>
                );
              })}
            </ul>
          </>
        ) : tabList}
      </nav>
      <div className="pa-side-foot">
        {!readOnly && <Button icon="MessageCircle01" onClick={onMessage} className="pa-msg pa-side-msg">Message Rob</Button>}
        <button type="button" className={`pa-side-link${atYou ? ' is-on' : ''}`} aria-current={atYou ? 'page' : undefined} onClick={() => go('/you')}><Icon icon="User01" size={20} /><span className="pa-side-text">You</span></button>
        {!readOnly && settingsPath && <Button variant="ghost" icon="Settings01" onClick={() => navigate(settingsPath)} className="pa-side-settings">Settings</Button>}
        {!readOnly && onSignedOut && <Button variant="ghost" icon="LogOut01" onClick={signOut} loading={busy} className="pa-side-out">{busy ? 'Signing out' : 'Sign out'}</Button>}
      </div>
    </aside>
  );
}
