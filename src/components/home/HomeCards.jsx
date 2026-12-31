import { useState } from 'react';
import { Button, LogoTile, SkeletonBlock, StageBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { money } from '../../shared/format';
import { useShell } from '../../shell/ShellContext';
import { logoOf } from '../../lib/clientLogo';
import { clientSections, sayHiTo } from '../../lib/clientStanding';
import { movingJobs, moneyOwed } from '../../lib/homeRows';
import HomeBlock from './HomeBlock';
import DraftText from '../clients/DraftText';

const D = COPY.desk.home;
const C = COPY.clients;
const LEVEL = { red: ' is-red', yellow: ' is-yellow' };

/** One client on Home: their logo, their name whole, a line under it, what sits on the right. The row opens them. */
function ClientRow({ lead, label, sub, subClass = '', onOpen, children }) {
  return (
    <li className="hb-row" data-row-id={lead._id}>
      <button type="button" className="v-stretch" onClick={onOpen} aria-label={label}>{label}</button>
      <LogoTile src={logoOf(lead)} name={lead.business} size="sm" />
      <span className="hb-text"><span className="hb-name">{lead.business}</span>{sub && <span className={`hb-sub${subClass}`}>{sub}</span>}</span>
      {children && <span className="hb-right">{children}</span>}
    </li>
  );
}

/** Jobs moving: the logo, the job and where it stands. A row opens the job on its client. */
export function JobsMoving({ facts, loading, error }) {
  const shell = useShell();
  return (
    <HomeBlock id="moving" title={D.moving} right="bar" cap={6} loading={loading} error={error} empty={D.noMoving} items={movingJobs(facts)}
      row={(f) => (
        <ClientRow key={f.id} lead={f.lead} sub={f.job.name} label={`Open ${f.lead.business}, ${f.job.name}, ${f.job.text}`} onOpen={() => shell?.openRecord?.(f.lead, 'projects')}>
          <StageBar n={f.job.n} of={f.job.of} text={f.job.text} />
        </ClientRow>
      )} />
  );
}

/** Money: what came in this month, what is owed, what is late. Each opens its own invoices. */
export function MoneyCard({ leads, projects, loading, failed, analytics }) {
  const shell = useShell();
  const income = analytics.data?.kpis?.income?.value;
  const { owed, late } = loading ? { owed: 0, late: 0 } : moneyOwed(leads, projects);
  const go = (path) => () => shell?.goPath?.(path);
  const wait = <SkeletonBlock width={72} height={18} />;
  return (
    <HomeBlock id="money" title={D.money}>
      <div>
        {income === undefined && analytics.error
          ? <button type="button" className="hb-line" onClick={analytics.retry} aria-label="In this month did not load. Try again"><span>In this month</span><b>Try again</b></button>
          : <button type="button" className="hb-line" onClick={go('/invoices?chip=paid30')}><span>In this month</span>{income === undefined ? wait : <b>{money(income)}</b>}</button>}
        {!failed && <button type="button" className="hb-line" onClick={go('/invoices')}><span>Owed to me</span>{loading ? wait : <b>{money(owed)}</b>}</button>}
        {!failed && <button type="button" className={`hb-line${late > 0 ? ' is-late' : ''}`} onClick={go('/invoices?chip=past-due')}><span>Late</span>{loading ? wait : <b>{late > 0 ? money(late) : 'Nothing'}</b>}</button>}
      </div>
    </HomeBlock>
  );
}

/** Pay me every month: who, and how much. No amount yet says so, on top. */
export function MonthlyCard({ facts, loading }) {
  const shell = useShell();
  const items = [...clientSections(facts).monthly].sort((a, b) => Number(b.monthly.unset) - Number(a.monthly.unset) || b.monthly.amount - a.monthly.amount);
  const total = items.reduce((n, f) => n + f.monthly.amount, 0);
  return (
    <HomeBlock id="monthly" title={D.monthly} loading={loading} empty={D.noMonthly} items={items} note={total > 0 ? C.aMonth(money(total)) : ''}
      row={(f) => (
        <ClientRow key={f.id} lead={f.lead} sub={f.monthly.unset ? C.setPay : ''} subClass={f.monthly.unset ? LEVEL.yellow : ''} label={`Open ${f.lead.business}, ${f.monthly.unset ? C.setPay : C.aMonth(money(f.monthly.amount))}`} onOpen={() => shell?.openRecord?.(f.lead)}>
          {!f.monthly.unset && money(f.monthly.amount)}
        </ClientRow>
      )} />
  );
}

/** Say hi to: the three quietest clients, longest first, each with Draft a text. */
export function SayHiCard({ facts, loading }) {
  const shell = useShell();
  const [hi, setHi] = useState(null);
  return (
    <>
      <HomeBlock id="hi" title={D.hi} right="button" loading={loading} empty={D.noHi} items={sayHiTo(facts)}
        row={(f) => (
          <ClientRow key={f.id} lead={f.lead} sub={f.quiet.text} subClass={LEVEL[f.quiet.level] || ''} label={`Open ${f.lead.business}, ${f.quiet.text}`} onOpen={() => shell?.openRecord?.(f.lead)}>
            <Button variant="secondary" onClick={() => setHi(f)} aria-label={`${C.draft} to ${f.lead.business}`}>{C.draft}</Button>
          </ClientRow>
        )} />
      {hi && <DraftText key={hi.id} lead={hi.lead} lastJob={hi.lastJob} onClose={() => setHi(null)} />}
    </>
  );
}
