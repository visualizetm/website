import { Button, LogoTile, SkeletonBlock, StageBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { logoOf } from '../../lib/clientLogo';
import { once } from '../../lib/once';
import { Fact, NextLine, OwesValue, PayLine, PostsLine, QuietMeter, SocialTag, lastText } from './parts';

/* The three shapes a client takes on the Clients page (desktop job, Part 4), one per section. Each has one real control, the stretched button
 * that opens the quick look; the two buttons on a quiet row sit above it on a computer. `f` is what clientFacts answered. */
const C = COPY.clients;
const Shell = ({ f, look, picked, className, children }) => (
  <article className={`cl-card ${className}`} data-row-id={f.id} aria-current={picked ? 'true' : undefined}>
    <button type="button" className="v-stretch" onClick={() => look(f.id)} aria-label={`Open ${f.lead.business}`}>{`Open ${f.lead.business}`}</button>
    {children}
  </article>
);

/** Pays every month: the wide card. */
export function MonthlyCard({ f, look, picked }) {
  return (
    <Shell f={f} look={look} picked={picked} className="cl-mcard">
      <div className="cl-card-top">
        <LogoTile src={logoOf(f.lead)} name={f.lead.business} className="cl-logo" />
        <div className="cl-card-main">
          <div className="cl-nameline"><h3 className="cl-name">{f.lead.business}</h3>{f.social && <SocialTag />}</div>
          <PayLine monthly={f.monthly} />
          <NextLine next={f.next} />
          <PostsLine posts={f.posts} />
        </div>
      </div>
      <dl className="cl-facts">
        <Fact label={C.lastTalked}>{lastText(f)}</Fact>
        <Fact label={C.working}>{f.job ? <>{f.job.name}<span className="cl-sub">{f.job.text}</span></> : <span className="cl-none">Nothing</span>}</Fact>
        <Fact label={C.owes}><OwesValue owes={f.owes} /></Fact>
      </dl>
    </Shell>
  );
}
/* A line of text while it loads, as tall as the line it stands for. */
const Line = ({ width, h = 'sm', n = 1 }) => <SkeletonBlock width={width} height={`calc(${n} * var(--v-lh-${h}))`} />;
const FactsSk = ({ count, n = 1 }) => <div className="cl-facts">{Array.from({ length: count }, (_, i) => <div key={i} className="cl-fact"><Line width="60%" h="xs" /><Line width="80%" n={n} /></div>)}</div>;
MonthlyCard.Skeleton = function MonthlyCardSkeleton({ phone }) {
  return (
    <div className="cl-card cl-mcard" aria-hidden="true">
      <div className="cl-card-top"><SkeletonBlock className="cl-logo cl-logo-sk" width="var(--cl-logo)" height="var(--cl-logo)" radius="var(--v-radius-lg)" />
        <div className="cl-card-main"><Line width="60%" h="md" /><Line width="75%" /><Line width="85%" /></div></div>
      <FactsSk count={3} n={phone ? 2 : 1} />
    </div>
  );
};

/** A job is open: the logo, the job and where it stands. */
export function WorkingCard({ f, look, picked }) {
  return (
    <Shell f={f} look={look} picked={picked} className="cl-wcard">
      <div className="cl-card-top">
        <LogoTile src={logoOf(f.lead)} name={f.lead.business} className="cl-logo" />
        <div className="cl-card-main"><div className="cl-nameline"><h3 className="cl-name">{f.lead.business}</h3>{f.social && <SocialTag />}</div><p className="cl-job">{f.job.name}</p></div>
      </div>
      <StageBar n={f.job.n} of={f.job.of} text={f.job.text} />
      <NextLine next={f.next} />
      <dl className="cl-facts">
        <Fact label={C.lastTalked}>{lastText(f)}</Fact>
        <Fact label={C.owes}><OwesValue owes={f.owes} /></Fact>
      </dl>
    </Shell>
  );
}
WorkingCard.Skeleton = function WorkingCardSkeleton() {
  return (
    <div className="cl-card cl-wcard" aria-hidden="true">
      <div className="cl-card-top"><SkeletonBlock className="cl-logo cl-logo-sk" width="var(--cl-logo)" height="var(--cl-logo)" radius="var(--v-radius-lg)" /><div className="cl-card-main"><Line width="70%" h="md" /><Line width="45%" /></div></div>
      <StageBar.Skeleton />
      <Line width="80%" />
      <FactsSk count={2} />
    </div>
  );
};

/** No job right now: a row. On a phone its two moves are in the quick look and the long press. */
export function QuietRow({ f, look, picked, phone, onDraft, onTalked }) {
  return (
    <Shell f={f} look={look} picked={picked} className="cl-row">
      <LogoTile src={logoOf(f.lead)} name={f.lead.business} size={phone ? 'md' : 'sm'} className="cl-logo" />
      <div className="cl-card-main"><div className="cl-nameline"><h3 className="cl-name">{f.lead.business}</h3>{f.social && <SocialTag />}</div><p className="cl-job">{f.lastJob ? C.lastJob(f.lastJob) : C.noLastJob}</p></div>
      <div className="cl-row-quiet"><QuietMeter quiet={f.quiet} />{f.last && <span className="cl-sub">{f.last.text}</span>}</div>
      {!phone && <div className="cl-row-acts v-above">
        <Button variant="secondary" icon="MessageCircle01" onClick={once(() => onDraft(f))} aria-label={`${C.draft}: ${f.lead.business}`}>{C.draft}</Button>
        <Button variant="secondary" icon="Check" onClick={once(() => onTalked(f))} aria-label={`${C.talked}: ${f.lead.business}`}>{C.talked}</Button>
      </div>}
    </Shell>
  );
}
QuietRow.Skeleton = function QuietRowSkeleton({ phone }) {
  const s = phone ? 64 : 40;
  return (
    <div className="cl-card cl-row" aria-hidden="true">
      <SkeletonBlock width={s} height={s} radius="var(--v-radius-md)" className="cl-logo" />
      <div className="cl-card-main"><Line width="55%" h="md" /><Line width="40%" /></div>
      <div className="cl-row-quiet"><Line width="70%" /><SkeletonBlock width="100%" height={6} radius="var(--v-radius-pill)" /></div>
      {!phone && <div className="cl-row-acts"><SkeletonBlock width={148} height={44} radius="var(--v-radius-md)" /><SkeletonBlock width={168} height={44} radius="var(--v-radius-md)" /></div>}
    </div>
  );
};
