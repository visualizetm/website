import { Button, Card, LogoTile, Menu, Pill, SkeletonBlock, StageBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { money } from '../../shared/format';
import { logoOf } from '../../lib/clientLogo';
import { jobOf } from '../../lib/clientStanding';

const D = COPY.desk.task;
const C = COPY.clients;
const Fact = ({ label, children }) => <div className="tk-fact"><dt>{label}</dt><dd>{children}</dd></div>;
/* A double click is one press: the pane has moved to the next task by the second one, and that task was never meant. */
const once = (fn) => (e) => { if (!(e?.detail > 1)) fn?.(e); };

/**
 * The task beside Today's list on a computer: what it is, the same buttons its row has, then who it is for.
 * @param {object} props
 * @param {object} props.t what the row says: { title, when, late, kind, note, main, more, menu } (src/pages/AdminTasksHome.jsx rowOf)
 * @param {object} props.f the client's facts (src/lib/clientStanding.js)
 * @param {object|null} [props.project] the project the task is on
 * @param {() => void} props.onFull
 */
export default function TaskPane({ t, f, project = null, onFull }) {
  const { lead } = f;
  const job = (project && jobOf(lead, [project])) || f.job;
  return (
    <div className="tk">
      <Card as="section" padding={5} className="tk-card" aria-label={D.label}>
        <h2 className="tk-title">{t.title}</h2>
        <p className="tk-meta">{t.when && <span className={`tk-when${t.late ? ' is-late' : ''}`}>{t.when}</span>}{t.kind && <Pill tone={t.kind.tone} label={t.kind.label} size="sm" icon={false} variant="soft" />}</p>
        {t.note && <p className="tk-note">{t.note}</p>}
        <div className="tk-acts">
          <Button icon={t.main.icon} onClick={once(t.main.onClick)} className="tk-main">{t.main.text}</Button>
          {t.more.map(b => <Button key={b.text} variant="secondary" icon={b.icon} onClick={once(b.onClick)}>{b.text}</Button>)}
          {t.menu.length > 0 && <Menu label={`More for ${t.title}`} items={t.menu} />}
        </div>
      </Card>
      <Card as="section" padding={5} className="tk-card" aria-label={lead.business}>
        <div className="tk-who">
          <LogoTile src={logoOf(lead)} name={lead.business} />
          <h3 className="tk-name">{lead.business}</h3>
        </div>
        <dl className="tk-facts">
          <Fact label={D.job}>{job ? <><span className="tk-job">{job.name}</span><StageBar n={job.n} of={job.of} text={job.text} /></> : <span className="tk-none">{f.lastJob ? C.lastJob(f.lastJob) : C.noLastJob}</span>}</Fact>
          <Fact label={D.money}>
            {f.owes.amount > 0 ? <span className={f.owes.late ? 'tk-late' : ''}>{C.owes} {money(f.owes.amount)}{f.owes.late ? ', late' : ''}</span> : <span className="tk-none">{C.owesNothing}</span>}
            {f.monthly && <span className="tk-none">{f.monthly.unset ? C.setPay : C.aMonth(money(f.monthly.amount))}</span>}
          </Fact>
          <Fact label={D.lastTalked}>{f.last ? f.last.text : <span className="tk-none">{C.never}</span>}</Fact>
        </dl>
        <Button variant="secondary" iconEnd="ArrowRight" onClick={onFull} className="tk-full" aria-label={`${C.openFull}: ${lead.business}`}>{C.openFull}</Button>
      </Card>
    </div>
  );
}
TaskPane.Skeleton = function TaskPaneSkeleton({ heights = [] }) {
  const fact = (w, more = null) => <div className="tk-fact"><dt><SkeletonBlock width={72} height={20} /></dt><dd><SkeletonBlock width={w} height={24} />{more}</dd></div>;
  return (
    <div className="tk" aria-hidden="true">
      <Card padding={5} className="tk-card" style={{ minHeight: heights[0] }}>
        <SkeletonBlock width="60%" height={26} />
        <SkeletonBlock width={140} height={24} />
        <div className="tk-acts">{(heights[0] ? [88, 150, 142] : [88, 150, 142, 136, 44]).map(w => <SkeletonBlock key={w} width={w} height={44} radius="var(--v-radius-md)" />)}</div>
      </Card>
      <Card padding={5} className="tk-card" style={{ minHeight: heights[1] }}>
        <div className="tk-who"><SkeletonBlock width={64} height={64} radius="var(--v-radius-lg)" /><SkeletonBlock width="45%" height={24} /></div>
        <dl className="tk-facts">{fact('60%', <StageBar.Skeleton />)}{fact('50%')}{fact('50%')}</dl>
        <SkeletonBlock width={180} height={44} radius="var(--v-radius-md)" />
      </Card>
    </div>
  );
};

export const taskPaneStyles = `
  .tk { display: flex; flex-direction: column; gap: var(--v-space-4); container-type: inline-size; }
  .v-card.tk-card { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .tk-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  .tk-meta { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); min-height: var(--v-lh-md); }
  .tk-when { font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .tk-when.is-late, .tk-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .tk-note { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); overflow-wrap: anywhere; }
  .tk-acts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); margin-top: var(--v-space-1); }
  .tk-who { display: flex; align-items: center; gap: var(--v-space-4); min-width: 0; }
  .tk-name { margin: 0; min-width: 0; font-family: var(--v-font-display); font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  .tk-facts { margin: 0; display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); gap: var(--v-space-4) var(--v-space-6); }
  .tk-fact { min-width: 0; display: flex; flex-direction: column; gap: var(--v-space-1); }
  .tk-fact dt { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .tk-fact dd { margin: 0; display: flex; flex-direction: column; gap: var(--v-space-2); font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .tk-none { font-weight: var(--v-weight-regular); color: var(--v-text-2); }
  .tk-full { align-self: flex-start; margin-top: var(--v-space-1); }
  @container (max-width: 559px) { .tk-facts { grid-template-columns: minmax(0, 1fr); } }
`;
