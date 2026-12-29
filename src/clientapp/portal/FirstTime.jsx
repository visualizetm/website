import { useLayoutEffect, useRef, useState } from 'react';
import { Button, useFocusTrap, useScrollLock } from '../../ui';
import { pagesLine } from '../../lib/portalApp';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { usePortal } from './parts';

/* The first welcome (portal next, docs/portal-approved/SPEC.md section 8, the picture 1a-Main): once an account, right after the code
 * is set, over Home. It says what is here and waits for a tap. Both buttons slide it up and stamp the walkthrough's first step, so it
 * never comes back on any device; Show me around starts the walkthrough when the page has one. It is a page of its own and not a
 * box over one: Home is there and ready but neither drawn nor reachable until they leave, and a keyboard starts at its top. */
const W = COPY.clientApp.waits;
const UP_MS = 320;

export default function FirstTime({ name, tabs, onGone }) {
  const { tour, post } = usePortal();
  const [up, setUp] = useState(false);
  const ref = useRef(null);
  const leave = (show) => {
    if (up) return;
    setUp(true);
    post({ action: 'tour', step: 'code' });
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => { onGone(); if (show) tour?.start?.(); }, still ? 0 : UP_MS);
  };
  useFocusTrap(ref, !up, { onEscape: () => leave(false), initialFocus: ref });
  useLayoutEffect(() => {
    if (up) return undefined;
    const under = [...(ref.current?.parentElement?.children || [])].filter(e => e !== ref.current && !e.inert && !/^(STYLE|SCRIPT)$/.test(e.tagName));
    under.forEach(e => { e.inert = true; e.style.visibility = 'hidden'; });
    return () => under.forEach(e => { e.inert = false; e.style.visibility = ''; });
  }, [up]);
  useScrollLock(true);
  return (
    <section ref={ref} tabIndex={-1} className={`ft${up ? ' is-up' : ''}`} aria-labelledby="ft-h" aria-describedby="ft-l" data-first-time="true">
      <div className="ft-in">
        <span className="ft-i img-fit img-fit--1x1 img-fit--contain"><img src="/brand/svg/visualize-icon-reversed.svg" width="56" height="56" alt="" /></span>
        <h1 className="ft-h" id="ft-h">{W.welcome(name)}</h1>
        <p className="ft-l" id="ft-l">{pagesLine(tabs)}</p>
      </div>
      <div className="ft-f">
        <Button size="lg" full onClick={() => leave(true)}>{W.showMe}</Button>
        <Button size="lg" full variant="ghost" onClick={() => leave(false)}>{W.look}</Button>
      </div>
    </section>
  );
}
