import { useState } from 'react';
import { Card, ErrorState, SkeletonBlock, Toggle } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { needsHomeScreenForPush } from '../../device';
import usePosts from '../../posts/usePosts';
import { hasAlerts, tellsWhen } from '../../../lib/portalApp';
import { usePortal } from '../parts';
import { usePings } from '../usePings';
import { Gone } from './Gone';

/* Alerts (/alerts, under You; the bell opens it): the only place with switches. This phone first (usePings), then Tell me when: a post
 * to review, a post going up today, an answer to an idea, for each business with Posts. Those three are stored on the business, so
 * they go to the planner's own door with its business on it, and never turn a phone on or off. With two or more businesses that have
 * Posts there is one card for each, under its name (decision 45). An iPhone outside the Home Screen app is shown how to add it in
 * place of a switch that could not work, and a browser that cannot get pings says so.
 * All businesses has this screen too. The read there does not say which businesses have Posts, so each one is asked, and one whose
 * Posts are off draws nothing. */
const P = COPY.clientApp.pages;
const KINDS = Object.keys(P.tell);

/** The three switches for one business. A flip shows at once and goes back, with words, when it did not save. */
function TellMe({ biz = '', name = '' }) {
  const { plannerApi, readOnly, inert, reload } = usePortal();
  const posts = usePosts({ api: plannerApi, biz, readOnly, inert, onSignIn: reload });
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState({ text: '', bad: false });
  const title = name || P.tellMe;
  if (posts.state === 'dead') return null; // no Posts for this business
  let body;
  if (posts.state === 'error') body = <ErrorState title={P.tellFailed} description={P.tellFailedLine} onRetry={posts.retry} className="pa-error" />;
  else if (!posts.client) body = <div className="pa-tell-skel" role="status" aria-busy="true" aria-label={title}>{KINDS.map(k => <SkeletonBlock key={k} height={48} radius="var(--v-radius-md)" />)}</div>;
  else {
    const alerts = posts.client.alerts || {};
    const isOn = (k) => alerts[k] !== false;
    const flip = async (k) => {
      if (readOnly) { inert?.('change'); return; }
      if (busy) return;
      const next = !isOn(k);
      setBusy(k); setSaid({ text: '', bad: false });
      posts.setAlerts({ ...alerts, [k]: next });
      const r = await posts.write({ action: 'alerts', alerts: { [k]: next } });
      setBusy('');
      if (r.ok) { posts.setAlerts({ ...alerts, [k]: next, ...(r.data?.alerts || {}) }); setSaid({ text: P.tellSaved(`${P.tell[k][0]}: ${next ? P.on : P.off}.`), bad: false }); return; }
      posts.setAlerts(alerts);
      setSaid({ text: r.status === 429 ? P.tooMany : P.tellNot, bad: true });
    };
    body = KINDS.map(k => <Toggle key={k} className="pa-push" checked={isOn(k)} onChange={() => flip(k)} label={P.tell[k][0]} description={P.tell[k][1]} data-alert={k} />);
  }
  return (
    <Card as="section" className="pa-sec pa-sws" aria-label={name ? `${P.tellMe}, ${name}` : P.tellMe} data-section="tell" data-biz={biz || undefined}>
      <div className="pa-sec-head"><h2 className="pa-sec-h">{title}</h2></div>
      {body}
      <p className={said.bad ? 'pa-line is-late' : 'v-sr-only'} role="status" aria-live="polite">{said.text}</p>
    </Card>
  );
}

export default function Alerts() {
  const { byId, data, bizId, inert } = usePortal();
  const { on, busy, supported, toggle, note } = usePings();
  const card = byId.notifications || null;
  const businesses = data?.account?.businesses || [];
  if (!hasAlerts(byId, !!data?.account)) return <Gone icon="Bell01" line={COPY.clientApp.screens.noAlerts} />;
  const ios = !inert && needsHomeScreenForPush();
  /* What to tell them matters once a phone gets pings: this one, or another of theirs. */
  const tells = tellsWhen(on, card, !!data?.account);
  return (
    <div className="pa-stack pa-pg" data-page="alerts">
      <Card as="section" className="pa-sec" aria-label={P.pings} data-section="alerts" data-supported={supported}>
        {supported
          ? <Toggle className="pa-push" checked={on} onChange={toggle} disabled={busy} label={P.pings} description={P.pingsLine} />
          : <div className="pa-tell-no" role="note"><p className="pa-row-title">{P.pings}</p><p className="pa-line">{ios ? P.pingsIos : P.pingsNo}</p></div>}
        <p className={note && !on ? 'pa-line' : 'v-sr-only'} role="status" aria-live="polite">{note}</p>
      </Card>
      {tells && (businesses.length ? <Everywhere list={businesses} /> : <TellMe biz={bizId} />)}
    </div>
  );
}

/** All businesses: Tell me when, once for each that has Posts. */
function Everywhere({ list }) {
  return list.map(b => <TellMe key={b.id} biz={b.id} name={b.look?.short || ''} />);
}
