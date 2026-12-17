import { useState } from 'react';
import { Button, ConfirmDialog, SegmentedControl, ProgressBar, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { projectBar, doneLine, isImageUrl, shortDate } from '../../lib/portalApp';
import { usePortal, Section, RowLink, TabEmpty } from './parts';
import YourRequests from '../forms/YourRequests';

/* Project (portal revamp): Needs your OK (the real artwork, Front and Back when there are two, Approve and Ask for a change,
 * both through the door's approve action), Where we are, Revisions, What you get, Your website, and the concepts. */
const C = COPY.clientApp.portal;
const STATE_WORD = { done: 'Done', now: 'You are here', next: 'Up next' };

function Approval({ a }) {
  const { post, toast, reload, openSheet, readOnly } = usePortal();
  const [side, setSide] = useState('front');
  const [asking, setAsking] = useState(false);
  const front = safeHref(a.url); const back = safeHref(a.back);
  const shown = side === 'back' && back ? back : front;
  const approve = async () => {
    const r = await post({ action: 'approve', id: a.id, decision: 'approved' });
    if (r.ok) { toast.success(`Approved. I'll take it from here.`); reload(); return true; }
    toast.error(r.status === 429 ? 'That is a lot of answers. Give it an hour.' : r.status === 409 ? 'That one is already answered.' : 'That did not go through. Try again.');
    return false;
  };
  return (
    <li className="pa-appr" data-approval={a.id}>
      <p className="pa-appr-label">{a.label}</p>
      {shown && isImageUrl(shown) ? (
        <figure className="pa-art img-fit img-fit--16x10 img-fit--contain"><img src={shown} width="800" height="500" alt={`${a.label}${back ? `, ${side}` : ''}`} loading="lazy" decoding="async" /></figure>
      ) : front ? <RowLink href={front} icon="Image01" title="Open the artwork" line="Opens in a new tab" trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} /> : null}
      {back && isImageUrl(back) && <SegmentedControl label={`${a.label}: which side`} value={side} onChange={setSide} options={[{ id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }]} full />}
      {!readOnly && (
        <div className="pa-actions">
          <Button icon="Check" onClick={() => setAsking(true)}>Approve</Button>
          <Button variant="secondary" onClick={() => openSheet('change', { area: `ap:${a.id}` })}>Ask for a change</Button>
        </div>
      )}
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={async () => { const ok = await approve(); if (ok) setAsking(false); }} title={`Approve ${a.label}?`} body="This one is final: once it goes, I start on it." confirmLabel="Yes, approve it" cancelLabel="Not yet" />
    </li>
  );
}

export default function Project({ only = null }) {
  const { byId, openSheet, readOnly } = usePortal();
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const items = Array.isArray(byId.approvals?.items) ? byId.approvals.items : [];
  const pending = items.filter(a => a.status === 'pending');
  const answered = items.filter(a => a.status !== 'pending');
  const p = byId.progress; const bar = projectBar(p); const rev = byId.revisions;
  const dels = Array.isArray(p?.included) ? p.included : [];
  const site = safeHref(p?.site?.url);
  const recent = Array.isArray(byId.site_changes?.recent) ? byId.site_changes.recent : [];
  const concepts = byId.concepts && safeHref(byId.concepts.url) ? byId.concepts : null;
  if (!only && !pending.length && !answered.length && !bar && !concepts && !rev) return <div className="pa-stack"><YourRequests /><TabEmpty icon="Briefcase01" title={C.projectEmpty} line={C.projectEmptyLine} /></div>;
  return (
    <div className="pa-stack">
      {!only && <YourRequests />}
      {show('approvals') && pending.length > 0 && (
        <Section id="ok" title="Needs your OK" count={pending.length} mod="approvals">
          <ul className="pa-list pa-appr-list">{pending.map(a => <Approval key={a.id} a={a} />)}</ul>
        </Section>
      )}
      {show('progress') && bar && (
        <Section id="where" title="Where we are" mod="progress">
          <p className="pa-line">{p.name}{p.line ? `: ${p.line}` : ''}</p>
          <ol className="pa-steps">
            {bar.segments.map(s => <li key={s.id} className={`pa-step is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}><span className="pa-step-dot" aria-hidden="true" /><span className="pa-step-label">{s.label}</span><span className="pa-step-state">{STATE_WORD[s.state]}</span></li>)}
          </ol>
        </Section>
      )}
      {show('revisions') && rev && Number(rev.max) > 0 && (
        <Section id="rev" title="Revisions" mod="revisions">
          <p className="pa-big">{rev.used} of {rev.max} rounds used</p>
          <ProgressBar value={Math.min(100, Math.round((Number(rev.used) / Number(rev.max)) * 100))} label={`${rev.used} of ${rev.max} rounds used`} />
          <p className="pa-line">{C.roundExplain}</p>
          {rev.last && rev.line && <p className="pa-line pa-warn">{rev.line}</p>}
        </Section>
      )}
      {show('progress') && dels.length > 0 && (
        <Section id="get" title="What you get" action={<span className="pa-row-line">{doneLine(dels)}</span>}>
          <ul className="pa-checks">{dels.map((d, i) => <li key={`${d.label}-${i}`} className={`pa-check${d.done ? ' is-done' : ''}`}><span className="pa-check-box" aria-hidden="true">{d.done && <Icon icon="Check" size="var(--v-icon-xs, 14px)" />}</span><span>{d.label}</span><span className="v-sr-only">{d.done ? ', done' : ', not done yet'}</span></li>)}</ul>
        </Section>
      )}
      {show('progress', 'site_changes') && site && (
        <Section id="site" title="Your website" mod="site_changes">
          <p className="pa-line pa-url">{site.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
          <div className="pa-actions">
            <Button href={site} target="_blank" rel="noreferrer" iconEnd="LinkExternal01">Visit site</Button>
            {!readOnly && <Button variant="secondary" onClick={() => openSheet('change', { area: 'website' })}>Request a change</Button>}
          </div>
          {recent.length > 0 && <ul className="pa-list">{recent.map(r => <li key={r.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{r.text}</span><span className="pa-row-line">{shortDate(r.at)}{r.image ? ', with a picture' : ''}</span></span><span className={`pa-tag${r.done ? ' is-done' : ''}`}>{r.done ? 'Done' : 'Open'}</span></li>)}</ul>}
        </Section>
      )}
      {show('concepts') && concepts && (
        <Section id="concepts" title="Concepts" mod="concepts">
          <RowLink href={concepts.url} external={false} icon="Palette" title={concepts.name} line={concepts.stateLabel} trailing={<Icon icon="ChevronRight" size="var(--v-icon-sm)" />} />
        </Section>
      )}
      {show('approvals') && answered.length > 0 && (
        <Section id="answered" title="Answered">
          <ul className="pa-list">{answered.map(a => <li key={a.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{a.label}</span><span className="pa-row-line">{a.status === 'approved' ? 'You approved this' : `You asked for changes: ${a.note}`}</span></span></li>)}</ul>
        </Section>
      )}
    </div>
  );
}
