import { useState } from 'react';
import { Button, SkeletonBlock } from '../../ui';
import { COPY } from '../../shared/copy';
import { clientFacts } from '../../lib/clientStanding';
import useClientMoves from '../clients/useClientMoves';
import Treat from '../clients/Treat';
import Reach from '../clients/Reach';
import DraftText from '../clients/DraftText';
import { JobLine, MoneyLine, NextLine, PostPics, QuietMeter, lastText } from '../clients/parts';
import NextActionStrip from './NextActionStrip';
import ProfileCard from './ProfileCard';
import WorkspaceCards from './WorkspaceCards';

/* The client's record on a computer (desktop job, Part 4): under the header, the ways to reach them, then three columns. Left, how I treat
 * them and their links; middle, the next step, the job and the posts; right, when we last talked, the money and the docs. Every number is
 * clientFacts, the same the Clients page and its quick look read; what each card opens is what it always opened. Under 1024 the record is
 * the one column it was. */
const C = COPY.clients;
const ColCard = ({ id, title, children }) => <section className="rc-ws-card" data-col={id} aria-label={title}><h3 className="rc-ws-title">{title}</h3><div className="rc-col-body">{children}</div></section>;

export default function ClientColumns({ rec, suggest = null, onOpenProfile }) {
  const { lead, shell, readOnly, next, openTask, cw, projects } = rec;
  const [draft, setDraft] = useState(false);
  const moves = useClientMoves(rec.onPatch);
  const f = clientFacts(lead, projects, shell?.posts || [], Date.now());
  const email = () => (shell?.openCompose ? shell.openCompose(lead, { project: cw.current || null }) : (window.location.href = `mailto:${lead.email}`));
  return (
    <div className="rc-colwrap">
      <div className="rc-reachbar"><Reach f={f} moves={moves} readOnly={readOnly} onDraft={() => setDraft(true)} onEmail={email} onCall={() => rec.run('call')} onAdd={onOpenProfile} /></div>
      <div className="rc-cols">
        <div className="rc-col rc-col--start">
          <ColCard id="treat" title={C.treat}><Treat lead={lead} moves={moves} readOnly={readOnly} /></ColCard>
          <ProfileCard rec={rec} links onOpenProfile={() => onOpenProfile('')} onAdd={onOpenProfile} />
          <WorkspaceCards rec={rec} only={['portal']} label="Portal" />
        </div>
        <div className="rc-col rc-col--mid">
          {next && !next.doneAt ? <NextActionStrip rec={rec} /> : (
            <ColCard id="next" title={C.next}><NextLine next={f.next} />{!f.next && !readOnly && <Button variant="secondary" icon="CheckCircle" onClick={openTask} className="rc-set-next">Set task</Button>}</ColCard>
          )}
          {suggest}
          <ColCard id="job" title={C.working}><JobLine f={f} /></ColCard>
          <WorkspaceCards rec={rec} only={['planner']} label="Posts" pics={<PostPics posts={f.posts} />} />
          <div className="rc-two"><WorkspaceCards rec={rec} only={['tasks', 'concepts']} label="Tasks and concepts" /></div>
        </div>
        <div className="rc-col rc-col--end">
          <ColCard id="talked" title={C.lastTalked}><p className="rc-col-big">{lastText(f)}</p>{f.last && <QuietMeter quiet={f.quiet} />}</ColCard>
          <ColCard id="money" title={C.money}><MoneyLine owes={f.owes} /></ColCard>
          <WorkspaceCards rec={rec} only={['showcase', 'docs']} label="Showcase and docs" />
        </div>
      </div>
      {draft && <DraftText lead={lead} lastJob={f.lastJob} onClose={() => setDraft(false)} />}
    </div>
  );
}

/** The same three columns while the record loads, each card at the height a typical client makes it. */
ClientColumns.Skeleton = function ClientColumnsSkeleton() {
  const btn = (w, k) => <SkeletonBlock key={k} width={w} height={44} radius="var(--v-radius-md)" />;
  const card = (k, h, foot = 0) => <div key={k} className="rc-ws-card"><SkeletonBlock width={88} height={16} /><div className="rc-ws-body" style={{ minHeight: h }}><SkeletonBlock width="80%" height={16} /></div>{Array.from({ length: foot }, (_, i) => <SkeletonBlock key={i} width="100%" height={44} radius="var(--v-radius-md)" />)}</div>;
  return (
    <div className="rc-colwrap" aria-hidden="true">
      <div className="rc-reachbar"><div className="cl-reach"><div className="cl-reach-row">{[88, 85, 92].map(btn)}</div><div className="cl-reach-moves">{btn(164, 0)}</div></div></div>
      <div className="rc-cols">
        <div className="rc-col rc-col--start">{card('treat', 96)}{card('links', 170)}{card('portal', 48, 2)}</div>
        <div className="rc-col rc-col--mid">
          <div className="rc-next"><SkeletonBlock width={18} height={18} /><span className="rc-next-text" style={{ height: 26 }}><SkeletonBlock width={160} height={16} /></span><SkeletonBlock width={72} height={44} radius="var(--v-radius-md)" /></div>
          {card('job', 58)}{card('planner', 72, 1)}
          <div className="rc-two"><div className="rc-ws-grid">{card('tasks', 174, 1)}{card('concepts', 174, 1)}</div></div>
        </div>
        <div className="rc-col rc-col--end">{card('talked', 60)}{card('money', 24)}{card('showcase', 72, 1)}{card('docs', 240, 1)}</div>
      </div>
    </div>
  );
};
