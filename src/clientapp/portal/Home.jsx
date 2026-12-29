import { appPath } from '../../lib/adminPaths';
import { safeHref } from '../../lib/safeUrl';
import { Button } from '../../ui';
import { COPY } from '../../shared/copy';
import { dueWords } from '../../lib/portalApp';
import { usePortal, usePrimary, Section } from './parts';
import CallCard from './CallCard';
import NextThing, { LatestFromMe, StatusCards } from './NextThing';

/* Home (portal next, docs/portal-approved/SPEC.md section 4). The frame (PortalApp) draws the greeting and the one line under it;
 * Home is, in this order: the one next thing, at most three small cards with no action in any, and Latest from me. Everything else
 * that lived here moved where docs/PORTAL-NEXT-DECISIONS.md says: Needs you, Our call, Project, Money, Posts and You. It all comes
 * from the portal's one read. A part with nothing to show is not drawn. On a computer the small cards stand to the right of the
 * next thing, and Latest from me is under it.
 *
 * lead is the walkthrough's place: a card above the next thing, whose own button is then the screen's filled one (quiet).
 *
 * `only` (the portal builder) draws one module's card inside a page Rob built: needs_you is the next thing in his place, meetings
 * and book are the call card, planner is what waits on Posts. */
const C = COPY.clientApp.portal;

/** Urgency in words lives in src/lib/portalApp.js (`dueWords`), shared with Money so a day reads the same everywhere. */
export { dueWords };

/** A count with its words, 44px and tabular, for a page Rob built. */
export function HeroCount({ n, id, as: Tag = 'h2' }) {
  return <Tag className="pa-hero-count" id={id}><span className="pa-count pa-hero-n">{n}</span> <span className="pa-hero-w">{C.needsCount(n)}</span></Tag>;
}

/** The review ask and the open asks no longer lead a page of Rob's: they are the next thing or rows in Needs you, as on every Home
 *  (decision 47). Kept while the frame still calls it. */
export function LayoutAsks() { return null; }

/** The content planner as a card on a page Rob built: what waits, and Open. */
function PlannerCard() {
  const { byId } = usePortal();
  const mayPrimary = usePrimary();
  const p = byId.planner;
  const url = p ? (p.url === '/posts' ? appPath('/posts') : safeHref(p.url)) : '';
  if (!url) return null;
  const n = Number(p.waiting ?? p.needYou) || 0;
  return (
    <Section id="planner" title="Content planner" count={n} mod="planner">
      <p className="pa-line">{n ? C.postsLine(n) : `${p.line}.`}</p>
      <div className="pa-actions"><Button href={url} variant={n && mayPrimary ? 'primary' : 'secondary'} icon="Calendar">Open</Button></div>
    </Section>
  );
}

export default function Home({ only = null, lead = null }) {
  const { needs } = usePortal();
  if (only) {
    const show = (...ids) => ids.some(i => only.includes(i));
    return <div className="pa-stack">{show('needs_you') && <NextThing items={needs} />}{show('meetings', 'book') && <CallCard />}{show('planner') && <PlannerCard />}</div>;
  }
  return (
    <div className="pa-grid pa-home hm" data-home="grid">
      <div className="pa-gi" data-span="2">{lead}<NextThing items={needs} quiet={!!lead} /></div>
      <div className="pa-gi hm-side" data-span="1"><StatusCards /></div>
      <div className="pa-gi" data-span="2"><LatestFromMe /></div>
    </div>
  );
}
