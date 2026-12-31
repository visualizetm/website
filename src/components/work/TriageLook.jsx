import { Button, Pill, Icon, SkeletonBlock, SkeletonText } from '../../ui';
import { COPY } from '../../shared/copy';
import { displayIndustry } from '../../shared/semantics';
import { formatPhone, telHref } from '../../shared/phone';
import { relativeTime } from '../../shared/dates';
import { SCORE_RULES, scoreRulesMet } from '../../lib/score';
import { intelLines, SOURCE_TONE } from '../../lib/triage';
import ScoreBadge from '../record/ScoreBadge';
import SocialsStrip from '../record/SocialsStrip';

/* The lead beside the pile in Triage on a computer: who and where, the score and why, how to reach them, their links and what is written
 * about them, all read only (Open the full page is where it is edited). The answers sit under it, in TriageAnswers. */
const text = (v) => String(v || '').trim();
export default function TriageLook({ lead, score, source, ctx, onOpen }) {
  const why = scoreRulesMet(lead, ctx).map(id => SCORE_RULES.find(r => r.id === id)).filter(Boolean);
  const intel = intelLines(lead, 12);
  const facts = [
    lead.phone && ['Phone', <a key="p" className="wp-link" href={telHref(lead.phone)}><Icon icon="Phone" size="var(--v-icon-sm)" />{formatPhone(lead.phone)}</a>],
    text(lead.email) && ['Email', <a key="e" className="wp-link" href={`mailto:${text(lead.email)}`}><Icon icon="Mail01" size="var(--v-icon-sm)" />{text(lead.email)}</a>],
    text(lead.askFor) && ['Ask for', text(lead.askFor)],
    text(lead.bestWindow) && ['Best time', text(lead.bestWindow)],
    text(lead.address) && ['Address', text(lead.address)],
  ].filter(Boolean);
  return (
    <div className="wp-body tr-look">
      <div>
        <div className="wp-head"><h2 className="wp-title">{lead.business || 'Unnamed'}</h2><ScoreBadge score={score} /></div>
        <p className="wp-under">{[lead.industry ? displayIndustry(lead.industry) : '', lead.area || lead.descriptor].filter(Boolean).join(', ') || 'No details yet'}</p>
        <div className="wp-acts tr-look-from"><Pill label={source.label} tone={SOURCE_TONE[source.id] || 'neutral'} icon={false} size="sm" />{lead.createdAt && <span className="wp-sub">Added {relativeTime(lead.createdAt)}</span>}</div>
      </div>
      {facts.length > 0 && <dl className="wp-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <SocialsStrip rec={{ lead, readOnly: true }} />
      <section className="wp-sec" aria-label="Why this score">
        <h3 className="wp-sec-h">Why {score}</h3>
        {why.length ? <ul className="tr-why">{why.map(r => <li key={r.id}><Icon icon="Check" size="var(--v-icon-sm)" /><span>{r.label}</span><span className="tr-why-n">{r.points}</span></li>)}</ul> : <p className="wp-sub">Nothing on file earns a point yet.</p>}
      </section>
      {(text(lead.angle) || intel.length > 0) && (
        <section className="wp-sec" aria-label="The scan">
          <h3 className="wp-sec-h">What the scan found</h3>
          {text(lead.angle) && <p className="wp-text-p">{text(lead.angle)}</p>}
          {intel.length > 0 && <ul className="tr-found">{intel.map((t, i) => <li key={i}>{t}</li>)}</ul>}
        </section>
      )}
      {text(lead.notes) && <section className="wp-sec" aria-label="Notes"><h3 className="wp-sec-h">Notes</h3><p className="wp-text-p">{text(lead.notes)}</p></section>}
      <div className="wp-acts"><Button variant="ghost" icon="ArrowRight" onClick={onOpen} className="tr-look-open">{COPY.clients.openFull}</Button></div>
    </div>
  );
}

/** The three answers under the lead, each with its key; the rest of the keys are named under them. */
export function TriageAnswers({ lead, onAnswer }) {
  const T = COPY.desk.triage;
  return (
    <div className="tr-answers-box">
      <div className="tr-answers" role="group" aria-label={`Answer for ${lead.business || 'this lead'}`}>
        <Button icon="Check" onClick={() => onAnswer('keep')} className="tr-keep" aria-keyshortcuts="K">{T.keep}<kbd aria-hidden="true">K</kbd></Button>
        <Button variant="secondary" icon="Clock" onClick={() => onAnswer('later')} className="tr-later" aria-keyshortcuts="L">{T.later}<kbd aria-hidden="true">L</kbd></Button>
        <Button variant="secondary" icon="SlashCircle01" onClick={() => onAnswer('decline')} className="tr-decline" aria-keyshortcuts="D">{T.decline}<kbd aria-hidden="true">D</kbd></Button>
      </div>
      <p className="wp-keys tr-keyline">Up and Down move through the pile, B bins it, A keeps it and adds it to a list.</p>
    </div>
  );
}
TriageLook.Skeleton = function TriageLookSkeleton() {
  return (
    <div className="wp-body tr-look" aria-busy="true" aria-hidden="true">
      <div>
        <div className="wp-head"><SkeletonBlock width="60%" height={30} /><SkeletonBlock width={40} height={28} radius="var(--v-radius-pill)" /></div>
        <SkeletonBlock width="45%" height={18} style={{ marginTop: 'var(--v-space-2)' }} />
        <SkeletonBlock width={150} height={22} radius="var(--v-radius-pill)" style={{ marginTop: 'var(--v-space-3)' }} />
      </div>
      <div className="wp-facts">{[1, 2, 3].map(i => <div key={i} className={i === 1 ? 'tr-skel-fact' : undefined}><SkeletonBlock width={64} height={14} /><SkeletonBlock width="70%" height={20} style={{ marginTop: 'var(--v-space-2)' }} /></div>)}</div>
      <div>
        <div className="wp-head tr-skel-links"><SkeletonBlock width={72} height={14} /><SkeletonBlock width={130} height={44} radius="var(--v-radius-md)" /></div>
        <SkeletonText lines={6} />
      </div>
    </div>
  );
};
TriageAnswers.Skeleton = function TriageAnswersSkeleton() {
  return (
    <div className="tr-answers-box" aria-hidden="true">
      <div className="tr-answers">{[1, 2, 3].map(i => <SkeletonBlock key={i} height={44} radius="var(--v-radius-md)" />)}</div>
      <p className="wp-keys tr-keyline"><SkeletonBlock width="80%" height={20} /></p>
    </div>
  );
};
export const triageLookStyles = `
  .tr-look-from { margin-top: var(--v-space-3); }
  .tr-skel-fact { min-height: calc(var(--v-lh-sm) + var(--v-tap)); } .tr-skel-links { justify-content: space-between; align-items: center; margin-bottom: var(--v-space-3); }
  .wp-facts { margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: var(--v-space-3) var(--v-space-4); }
  .wp-facts dt { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .wp-facts dd { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); overflow-wrap: anywhere; }
  .wp-link { display: inline-flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); color: var(--v-text); font-weight: var(--v-weight-semibold); text-decoration: none; }
  .wp-link:hover { text-decoration: underline; }
  .wp-link:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
  .tr-why, .tr-found { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--v-space-2); font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); }
  .tr-why li { display: flex; align-items: center; gap: var(--v-space-2); max-width: 420px; }
  .tr-why-n { margin-left: auto; color: var(--v-text-3); font-variant-numeric: tabular-nums; }
  .tr-found { padding-left: var(--v-space-5); list-style: disc; }
  .wp-text-p + .tr-found { margin-top: var(--v-space-2); }
  .tr-answers-box { container-type: inline-size; min-width: 0; }
  @container (max-width: 459px) { .tr-answers .v-btn { padding: 0 var(--v-space-2); } .tr-answers .v-btn-inner > :not(.v-btn-label) { display: none; } } /* no room for the icon: the word and its key stay whole */
  .tr-answers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--v-space-2); }
  .tr-answers kbd { display: inline-block; min-width: 20px; margin-left: var(--v-space-1); padding: 0 var(--v-space-1); border: 1px solid currentColor; border-radius: var(--v-radius-sm); font-family: var(--v-font-body); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); text-align: center; }
`;
