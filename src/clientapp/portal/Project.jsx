import { useId, useState } from 'react';
import { Button, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { projectBar, stagePanel, doneLine } from '../../lib/portalApp';
import { usePortal, Part, Section, RowLink, TabEmpty, SegBar } from './parts';
import { FoldCard, hasBlock, shortDay } from './pageParts';
import { useFormsList } from '../forms/formsData';
import YourRequests, { ThingsYouApproved, YourAnswers } from '../forms/YourRequests';
import '../icons';

/* Project (portal next, SPEC 6): where we are and what happens next, then Your requests, What you get, Your website, Concepts and
 * their page on my site, and, closed, Things you approved and Your answers. What waits for their yes is not here: it is the next
 * thing on Home and its own screen (/approve/<id>). A block on a page I built draws one card of these through `only`. */
const C = COPY.clientApp.portal;
const G = COPY.clientApp.progress;
const P = COPY.clientApp.pages;

/** The stages in words and for the bar: a project standing on its last stage (delivered) is finished, so every segment reads
 *  done and the count is m of m. Otherwise the bar's own states. */
function stageCount(bar) {
  const segs = bar ? bar.segments : [];
  const finished = segs.length > 1 && bar.at === segs.length - 1;
  return { segments: finished ? segs.map(s => ({ ...s, state: 'done' })) : segs, done: finished ? segs.length : segs.filter(s => s.state === 'done').length, of: segs.length };
}
/** "Round 1 of 2" once a round is used, "2 rounds of changes" before, '' without rounds. */
const roundOf = (rev) => { const used = Number(rev?.used) || 0; const max = Number(rev?.max) || 0; return !(max > 0) ? '' : used > 0 ? P.round(Math.min(used, max), max) : P.rounds(max); };

/* The round's money words. The door says the extra price in its own line from the round before the last one on, and calls that one the
 * last (it counts the rounds already used). Beside "Round 1 of 2" that reads as a mistake, so the card warns on the last round they
 * have, and until then the panel under the Revisions stage says how many are left and what one more costs. */
const extraOf = (rev) => /Extra rounds are [^.]+\./.exec(String(rev?.line || ''))?.[0] || '';
const roundsOf = (rev) => { const used = Number(rev?.used) || 0; const max = Number(rev?.max) || 0; return { left: Math.max(0, max - used), last: max > 0 && used >= max }; };
const lastWords = (rev) => (roundsOf(rev).last ? [P.lastRound, extraOf(rev)].filter(Boolean).join(' ') : '');
const leftWords = (rev) => (roundsOf(rev).left ? [P.roundsLeft(roundsOf(rev).left), extraOf(rev)].filter(Boolean).join(' ') : '');

/* Where we are: the segmented bar (decorative, the same said in words under it), "n of m done", then one chip per stage. A chip
 * opens one panel under the chips with my line for that stage and its own stamped date (stagePanel); a stage with no stamp shows
 * no date, never an invented one; a second tap closes it. Last, what happens next: the stage after this one, in its own line, left
 * out when the door sends none. StageProgress is drawn from a plain project { name, line?, stages, stage, next? } (stage the stage
 * id), so a projects block on a layout draws exactly what this page draws. `head` false leaves out the name, the bar and the count
 * when the row above already shows them; `rev` (the revisions card) says the round under the name in place of the project's line. */
export function StageProgress({ p, head = true, rev = null }) {
  const [open, setOpen] = useState('');
  const panelId = useId();
  const bar = projectBar(p);
  if (!bar) return null;
  const panel = open ? stagePanel(p, open) : null;
  const n = stageCount(bar);
  const line = roundOf(rev) || p.line;
  const next = p.next?.line || p.next?.label || '';
  return (
    <div className="pa-pj">
      {head && (
        <div className="pa-pj-head">
          <p className="pa-pj-name">{p.name}</p>
          {line && <p className="pa-line">{line}</p>}
          {lastWords(rev) && <p className="pa-line pa-warn">{lastWords(rev)}</p>}
        </div>
      )}
      {head && (
        <div className="pa-pj-bar">
          <SegBar segments={n.segments} />
          <p className="pa-pj-meta"><span>{G.now(bar.now)}</span><span className="pa-num">{n.done} of {n.of} done</span></p>
        </div>
      )}
      <ul className="pa-prog" aria-label={G.stages}>
        {bar.segments.map(s => (
          <li key={s.id}>
            <button type="button" data-stage={s.id} className={`pa-prog-stage is-${s.state}${open === s.id ? ' is-open' : ''}`} aria-expanded={open === s.id} aria-controls={panelId}
              aria-current={s.state === 'now' ? 'step' : undefined} onClick={() => setOpen(o => (o === s.id ? '' : s.id))}>
              <span className="pa-prog-dot" aria-hidden="true">{s.state === 'done' && <Icon icon="Check" size={12} />}</span>
              <span className="pa-prog-label">{s.label}</span>
              <span className="pa-prog-state v-sr-only">, {G.state[s.state]}</span>
            </button>
          </li>
        ))}
      </ul>
      <div id={panelId} className="pa-prog-panel" data-portal={panel ? 'stage-panel' : undefined} role="region" aria-label={panel ? panel.label : G.stages} hidden={!panel}>
        {panel && (
          <>
            <p className="pa-prog-panel-h">{panel.label}<span className="pa-prog-panel-state"> {G.state[panel.state]}</span></p>
            {panel.text && <p className="pa-line pa-pre">{panel.text}</p>}
            {panel.id === 'revisions' && <p className="pa-line">{[C.roundExplain, leftWords(rev)].filter(Boolean).join(' ')}</p>}
            {panel.at && shortDay(panel.at) && <p className="pa-row-line"><time dateTime={panel.at}>{G.on(shortDay(panel.at))}</time></p>}
          </>
        )}
      </div>
      {head && next && <div className="pa-nexthap" data-next={p.next.id}><span className="pa-nexthap-k">{P.next}</span><p className="pa-say">{next}</p></div>}
    </div>
  );
}

/** What waits for their yes, on a page I built that asks for it here: one row each, opening its own screen. */
function Waiting({ items }) {
  const { go } = usePortal();
  return (
    <Section id="ok" title={P.approve} count={items.length} mod="approvals">
      <ul className="pa-list">
        {items.map(a => <li key={a.id}><RowLink className="pa-trow" icon="Image01" title={a.label} line={shortDay(a.requestedAt) ? P.sentOn(shortDay(a.requestedAt)) : ''} data-approval={a.id} onClick={() => go(`/approve/${a.id}`)} trailing={<Icon icon="ChevronRight" size={18} className="pa-chev" />} /></li>)}
      </ul>
    </Section>
  );
}

function Cards({ only, list = null }) {
  const { byId, data, openSheet } = usePortal();
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const pending = (Array.isArray(byId.approvals?.items) ? byId.approvals.items : []).filter(a => a.status === 'pending');
  const p = byId.progress; const bar = projectBar(p); const rev = byId.revisions && Number(byId.revisions.max) > 0 ? byId.revisions : null;
  const dels = Array.isArray(p?.included) ? p.included : [];
  const site = safeHref(p?.site?.url);
  const concepts = byId.concepts && safeHref(byId.concepts.url) ? byId.concepts : null;
  const showcase = safeHref(byId.showcase?.url);
  /* Request a change is on Your website; with no website it is at the foot of What you get, else of Where we are. */
  const change = <div className="pa-actions"><Button variant="secondary" onClick={() => openSheet('change', { area: 'else' })}>{P.change}</Button></div>;
  const siteHere = !!site && (show('site_changes') || (!!only && only.includes('progress') && !hasBlock(data, 'site_changes')));
  return (
    <>
      {only && show('approvals') && pending.length > 0 && <Waiting items={pending} />}
      {show('progress') && bar && (
        <Section id="where" title={P.where} mod="progress">
          <StageProgress p={p} rev={rev} />
          {!site && !dels.length && change}
        </Section>
      )}
      {!only && <YourRequests list={list} />}
      {only && show('revisions') && rev && (
        <Section id="rev" title={P.roundsTitle} mod="revisions">
          <p className="pa-pj-name pa-num">{roundOf(rev)}</p>
          <p className="pa-line">{[C.roundExplain, leftWords(rev)].filter(Boolean).join(' ')}</p>
          {lastWords(rev) && <p className="pa-line pa-warn">{lastWords(rev)}</p>}
        </Section>
      )}
      {show('progress') && dels.length > 0 && (
        <Section id="get" title={P.get} action={<span className="pa-pj-count pa-num">{doneLine(dels)}</span>}>
          <ul className="pa-checks">{dels.map((d, i) => <li key={`${d.label}-${i}`} className={`pa-check${d.done ? ' is-done' : ''}`}><span className="pa-check-box" aria-hidden="true">{d.done && <Icon icon="Check" size={14} />}</span><span>{d.label}</span><span className="v-sr-only">{d.done ? P.isDone : P.notDone}</span></li>)}</ul>
          {!site && change}
        </Section>
      )}
      {siteHere && (
        <Section id="site" title={P.site} mod="site_changes">
          <p className="pa-line pa-url">{site.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
          <div className="pa-actions">
            <Button variant="secondary" href={site} target="_blank" rel="noreferrer" iconEnd="LinkExternal01">{P.visit}</Button>
            <Button variant="secondary" onClick={() => openSheet('change', { area: 'website' })}>{P.change}</Button>
          </div>
        </Section>
      )}
      {only && show('concepts') && concepts && (
        <Section id="concepts" title={P.concepts} mod="concepts">
          <RowLink href={concepts.url} external={false} className="pa-trow" icon="Palette" title={concepts.name || P.concepts} line={concepts.stateLabel} trailing={<Icon icon="ChevronRight" size={18} className="pa-chev" />} />
        </Section>
      )}
      {!only && (concepts || showcase) && (
        <FoldCard label={P.showing} data-section="concepts">
          <ul className="pa-list">
            {concepts && <li><RowLink href={concepts.url} external={false} className="pa-trow" icon="Palette" title={P.concepts} line={[concepts.name === P.concepts ? '' : concepts.name, concepts.stateLabel].filter(Boolean).join(', ')} data-ref="concepts" trailing={<Icon icon="ChevronRight" size={18} className="pa-chev" />} /></li>}
            {showcase && <li><RowLink href={showcase} className="pa-trow" icon="Globe01" title={P.show} line={P.showLine} data-ref="showcase" trailing={<Icon icon="LinkExternal01" size={18} className="pa-chev" />} /></li>}
          </ul>
        </FoldCard>
      )}
    </>
  );
}

/** The whole page: one read of the forms door for both Your requests and Your answers. */
function Page() {
  const { byId } = usePortal();
  const list = useFormsList();
  const bare = !projectBar(byId.progress) && !byId.concepts && !byId.showcase;
  return (
    <div className="pa-stack pa-pg pa-pg--full" data-page="project">
      {bare && <TabEmpty icon="Briefcase01" title={C.projectEmpty} />}
      <Part><Cards only={null} list={list} /></Part>
      <Part><ThingsYouApproved /></Part>
      <Part><YourAnswers list={list} /></Part>
    </div>
  );
}

export default function Project({ only = null }) {
  if (!only) return <Page />;
  return <div className="pa-stack pa-pg" data-page="project"><Cards only={only} /></div>;
}
