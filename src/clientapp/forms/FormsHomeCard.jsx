import { Card, Button, Pill, ErrorState } from '../../ui';
import { usePortal } from '../portal/parts';
import { useFormsList, dueOf } from './formsData';
import { formStyles } from './forms.styles';

/* Custom forms, the client's Home card (custom forms job, subagent C; docs/FORMS-CONTRACT.md): "Rob needs a few things", one row
 * per open form (the door's form_get {}): its title, one line of its intro, the Due pill when it has a due date, and one button,
 * Fill it in, or Finish the form when a draft is saved. Nothing renders while it loads or when no form is open; a failed read
 * is one line with Try again. Rob's read only portal preview never posts, so the card is not drawn there. */
export default function FormsHomeCard({ primary = true }) {
  const { go } = usePortal() || {};
  const { status, forms, retry } = useFormsList();
  if (status === 'failed') {
    return (
      <Card as="section" className="pa-sec fm-home" data-forms="home-card" data-state="failed" aria-label="Forms from Rob">
        <ErrorState title="I could not check for forms." description="Try again in a moment." onRetry={retry} className="fm-home-error" />
        <style>{formStyles}</style>
      </Card>
    );
  }
  if (status !== 'ready' || !forms.length) return null;
  const isWaiting = (f) => f.status !== 'answered' || f.hasDraft;
  const waiting = forms.filter(isWaiting).length;
  /* What is waiting first, then what can take more. */
  const rows = [...forms.filter(isWaiting), ...forms.filter(f => !isWaiting(f))];
  /* One filled button per screen (portal UX fixes): only the first waiting form, and only when Home has no other primary. */
  const lead = primary ? rows.find(f => !f.hasDraft && f.status !== 'answered') : null;
  return (
    <Card as="section" className="pa-sec fm-home" data-forms="home-card" aria-labelledby="fm-home-h">
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id="fm-home-h">{waiting ? 'Rob needs a few things' : 'Send Rob more'}</h2>
        {waiting > 0 && <span className="pa-count" aria-label={`${waiting} waiting`}>{waiting}</span>}
      </div>
      <ul className="pa-list">
        {rows.map(f => {
          /* A form already sent back that takes another answer stays as Send more: not waiting, no due date. */
          const more = f.status === 'answered' && !f.hasDraft;
          const due = more ? null : dueOf(f.dueAt);
          const tid = `fm-home-${f.id}`;
          return (
            <li key={f.id} className="fm-item" data-form={f.id}>
              <span className="fm-item-text">
                <span className="pa-next-title" id={tid}>{f.title}</span>
                {f.intro && <span className="pa-row-line fm-clamp">{f.intro}</span>}
                {due && <span className="fm-item-due"><Pill tone={due.tone} label={due.label} icon="Calendar" size="sm" /></span>}
              </span>
              <Button size="md" variant={f === lead ? 'primary' : 'secondary'} className="fm-item-btn" aria-describedby={tid} onClick={() => go?.(`/forms/${encodeURIComponent(f.id)}`)}>
                {f.hasDraft ? 'Finish the form' : more ? 'Send more' : 'Fill it in'}
              </Button>
            </li>
          );
        })}
      </ul>
      <style>{formStyles}</style>
    </Card>
  );
}
