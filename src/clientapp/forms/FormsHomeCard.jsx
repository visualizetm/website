import { Card, Button, Pill, ErrorState, ProgressBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { usePortal } from '../portal/parts';
import { useFormsList, dueOf } from './formsData';
import { formStyles } from './forms.styles';

/* Custom forms, the client's Home card (custom forms job, subagent C; docs/FORMS-CONTRACT.md): "A few questions for you", one row
 * per open form (the door's form_get {}): its title, one line of its intro, the Due pill when it has a due date, how far she is
 * (portal asks job: a bar and "5 of 12 answered", the door's own count of non empty answers) and one button by where she is:
 * Start, Continue, or Look over your answers on a collect form she sent. Asks are not here: Home draws each as its own card
 * (AskCard). Nothing renders while it loads or when no form is open; a failed read is one line with Try again. Rob's preview
 * draws it exactly as for her, over the admin read of her forms (useFormsList). FormsCard draws over Home's own read, so Home
 * reads once. */
const P = COPY.clientApp.portal;
const A = COPY.clientApp.asks;
const B = COPY.clientApp.built;

/** Where she is on a form: the door's state, else what older answers carried. */
const stateOf = (f) => (f.state === 'new' || f.state === 'progress' || f.state === 'sent' ? f.state : f.hasDraft ? 'progress' : 'new');

export default function FormsHomeCard({ primary = true }) {
  return <FormsCard primary={primary} list={useFormsList()} />;
}

/** The card over a read Home already made (Home reads once for its asks and this card). */
export function FormsCard({ primary = true, list }) {
  const { go } = usePortal() || {};
  const { status, forms: all, retry } = list;
  if (status === 'failed') {
    return (
      <Card as="section" className="pa-sec fm-home" data-forms="home-card" data-state="failed" aria-label={B.askedTitle}>
        <ErrorState title="I could not check for forms." description="Try again in a moment." onRetry={retry} className="fm-home-error" />
        <style>{formStyles}</style>
      </Card>
    );
  }
  const forms = (all || []).filter(f => f.kind !== 'ask');
  if (status !== 'ready' || !forms.length) return null;
  /* A form already sent back that takes another answer stays as Send more: not waiting, no due date. */
  const isMore = (f) => f.status === 'answered' && !f.hasDraft && stateOf(f) !== 'sent';
  const isWaiting = (f) => stateOf(f) !== 'sent' && !isMore(f);
  const waiting = forms.filter(isWaiting).length;
  /* What is waiting first, then what can take more or she can look over. */
  const rows = [...forms.filter(isWaiting), ...forms.filter(f => !isWaiting(f))];
  /* One filled button per screen (portal UX fixes): only the first waiting form, and only when Home has no other primary. */
  const lead = primary ? rows.find(isWaiting) : null;
  return (
    <Card as="section" className="pa-sec fm-home" data-forms="home-card" aria-labelledby="fm-home-h">
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id="fm-home-h">{waiting ? B.askedTitle : B.moreTitle}</h2>
        {waiting > 0 && <span className="pa-count" aria-label={`${waiting} waiting`}>{waiting}</span>}
      </div>
      <ul className="pa-list">
        {rows.map(f => {
          const st = stateOf(f);
          const more = isMore(f);
          const due = more || st === 'sent' ? null : dueOf(f.dueAt);
          const total = Number(f.total) || 0;
          const answered = Math.min(Math.max(Number(f.answered) || 0, 0), total);
          const tid = `fm-home-${f.id}`;
          const label = st === 'sent' ? A.lookOver : more ? 'Send more' : st === 'progress' ? B.go : P.formStart;
          return (
            <li key={f.id} className="fm-item" data-forms="home-row" data-form={f.id} data-state={st}>
              <span className="fm-item-text">
                <span className="pa-next-title" id={tid}>{f.title}</span>
                {f.intro && <span className="pa-row-line fm-clamp">{f.intro}</span>}
                {total > 0 && <ProgressBar className="fm-bar" size="sm" value={(answered / total) * 100} tone={st === 'sent' ? 'booked' : 'progress'} label={A.answered(answered, total)} />}
                {due && <span className="fm-item-due"><Pill tone={due.tone} label={due.label} icon="Calendar" size="sm" /></span>}
              </span>
              <Button size="md" variant={f === lead ? 'primary' : 'secondary'} className="fm-item-btn" aria-describedby={tid} onClick={() => go?.(`/forms/${encodeURIComponent(f.id)}`)}>
                {label}
              </Button>
            </li>
          );
        })}
      </ul>
      <style>{formStyles}</style>
    </Card>
  );
}
