import { LogoTile, SkeletonBlock, StageBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { logoOf } from '../../lib/clientLogo';
import Reach from './Reach';
import Treat from './Treat';
import { JobLine, MoneyLine, NextLine, PostsLine, QuietMeter } from './parts';

const C = COPY.clients;
const Part = ({ label, children }) => <section className="cl-lk-part"><h3 className="cl-lab">{label}</h3>{children}</section>;

/**
 * The quick look at a client (desktop job, Part 4): who they are, when we last talked and how to reach them, how I treat them, then what is
 * going on. It goes inside the kit's QuickLook, whose footer opens the full page.
 */
export default function ClientLook({ f, moves, onDraft, onEmail }) {
  const { lead } = f;
  return (
    <div className="cl-lk">
      <div className="cl-lk-head">
        <LogoTile src={logoOf(lead)} name={lead.business} className="cl-logo" />
        <h2 className="cl-lk-name">{lead.business}</h2>
        <p className="cl-lk-last">{f.last ? `${C.lastTalked}: ${f.last.text}` : C.never}</p>
        {f.standing === 'none' && f.last && <QuietMeter quiet={f.quiet} />}
      </div>
      <Reach f={f} moves={moves} onDraft={onDraft} onEmail={onEmail} />
      <Treat lead={lead} moves={moves} />
      <Part label={C.next}><NextLine next={f.next} /></Part>
      <Part label={C.working}><JobLine f={f} /></Part>
      <Part label={C.posts}>{f.posts.waiting || f.posts.approved ? <PostsLine posts={f.posts} /> : <p className="cl-none">{C.noPosts}</p>}</Part>
      <Part label={C.money}><MoneyLine owes={f.owes} /></Part>
    </div>
  );
}
/** The same panel while the clients load: the logo and the name, the ways to reach them, the two switches, then what is going on. */
ClientLook.Skeleton = function ClientLookSkeleton() {
  const btn = (key) => <SkeletonBlock key={key} height={44} radius="var(--v-radius-md)" />;
  return (
    <div className="cl-lk" aria-hidden="true">
      <div className="cl-lk-head"><SkeletonBlock width="var(--cl-logo)" height="var(--cl-logo)" radius="var(--v-radius-lg)" /><SkeletonBlock width="70%" height="var(--v-lh-xl)" /><SkeletonBlock width="55%" height="var(--v-lh-sm)" /></div>
      <div className="cl-reach"><div className="cl-reach-row">{[0, 1, 2].map(btn)}</div><div className="cl-reach-moves">{btn('talked')}</div></div>
      <div className="cl-treat">{[0, 1].map(btn)}</div>
      {[0, 1, 2, 3].map(i => <div key={i} className="cl-lk-part"><SkeletonBlock width="30%" height="var(--v-lh-xs)" /><SkeletonBlock width="75%" height="var(--v-lh-sm)" />{i === 1 && <StageBar.Skeleton />}</div>)}
    </div>
  );
};
