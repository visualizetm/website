import { useEffect, useState } from 'react';
import { Sheet, Button, Textarea, Input, Chip, Avatar, EmptyState, ErrorState, SkeletonBlock } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { changeAreas, roundLine, callTime, smsLink, mailLink } from '../../lib/portalApp';
import { usePortal, copyText } from './parts';
import { previewPartUrl, previewGet } from '../previewApi';
import { formStyles } from '../forms/forms.styles';

/* The portal's four sheets (portal revamp): the kit's Sheet (drag to close, Escape, focus kept), never a back stack entry.
 *   Message Rob      one message to the door's `message` action, or Text me and Email me from the contact card's ready links
 *   Ask for a change one message: an approval's change goes through `approve` with its reason, a website change through
 *                    `site_change` (or `message` when the client has no Site Care), anything else through `message`
 *   Book a call      the open start times from the door (`?view=times`, start times only) and Ask for this time (`call_request`);
 *                    it never books: I confirm it, and Google emails the invite. No times, the Calendly link.
 *   Pay              the amount, one primary card button (Stripe, Apple Pay), then Zelle, Cash App and Venmo, each with Copy.
 *                    There is no "I paid" control: I mark those paid when they land.
 *   Add a task       (portal asks job) what needs doing and who is doing it, Me or Rob, to the door's `task_add`.
 * Rob's preview (docs/PREVIEW-EXACT-DECISIONS.md) opens every sheet as for her: the open times come from the admin read
 * (`part=times`), each send goes through the portal's post (the preview toast, nothing sent, the sheet stays as typed), and a pay
 * link (the card, Cash App, Venmo) shows the pay toast instead of opening. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;
const TASK_MAX = 120;
const MESSAGE_MAX = 1000;
const NOTE_MAX = 400;
const SITE_MAX = 600;
const failLine = (r) => (r.status === 429 ? 'That is a lot for one day. Try again tomorrow, or text me.' : r.data?.error ? `${String(r.data.error)[0].toUpperCase()}${String(r.data.error).slice(1)}`.replace(/([^.!?])$/, '$1.') : 'That did not go through. Try again.');

function MessageSheet({ open, onClose, prefill = '' }) {
  const { post, toast, reload, byId } = usePortal();
  const [text, setText] = useState(prefill);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setText(prefill); }, [open, prefill]);
  const sms = smsLink(byId.contact?.sms); const mail = mailLink(byId.contact?.mailto);
  const send = async () => {
    const t = text.trim(); if (!t) return;
    setBusy(true); const r = await post({ action: 'message', text: t.slice(0, MESSAGE_MAX) }); setBusy(false);
    if (r.preview) return;
    if (r.ok) { toast.success("Sent. I'll get back to you."); onClose(); reload(); } else toast.error(failLine(r));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Message Rob" className="pa-sheet" footer={<Button full onClick={send} loading={busy} disabled={!text.trim()} icon="Send01">Send</Button>}>
      <div className="pa-who"><Avatar name="Rob" size="md" /><span className="pa-row-text"><span className="pa-row-title">Rob</span><span className="pa-row-line">{C.replies}</span></span></div>
      <Textarea label="Your message" rows={5} maxLength={MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value.slice(0, MESSAGE_MAX))} hint={`${text.length} of ${MESSAGE_MAX}.`} />
      {(sms || mail) && (
        <div className="pa-actions">
          {sms && <Button variant="secondary" icon="MessageCircle01" href={sms}>Text me</Button>}
          {mail && <Button variant="secondary" icon="Mail01" href={mail}>Email me</Button>}
        </div>
      )}
    </Sheet>
  );
}

function ChangeSheet({ open, onClose, area: start = '' }) {
  const { post, toast, reload, byId } = usePortal();
  const areas = changeAreas(byId);
  const [area, setArea] = useState(start || areas[0]?.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setArea(start && areas.some(a => a.id === start) ? start : areas[0]?.id); setText(''); } }, [open, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = areas.find(x => x.id === area) || areas[areas.length - 1];
  const max = a?.kind === 'approval' ? NOTE_MAX : a?.kind === 'website' && a.via === 'site_change' ? SITE_MAX : MESSAGE_MAX;
  const round = a?.kind === 'approval' ? roundLine(byId.revisions) : '';
  const send = async () => {
    const t = text.trim().slice(0, max); if (!t || !a) return;
    const body = a.kind === 'approval' ? { action: 'approve', id: a.approvalId, decision: 'changes', note: t }
      : a.via === 'site_change' ? { action: 'site_change', text: t, image: '' }
      : { action: 'message', text: a.kind === 'website' ? `Website change: ${t}`.slice(0, MESSAGE_MAX) : t };
    setBusy(true); const r = await post(body); setBusy(false);
    if (r.preview) return;
    if (r.ok) { toast.success("Got it. I'll start on your changes."); onClose(); reload(); } else toast.error(failLine(r));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Ask for a change" className="pa-sheet" footer={<Button full onClick={send} loading={busy} disabled={!text.trim()}>Send changes</Button>}>
      <div className="pa-chips" role="group" aria-label="What is the change for?">
        {areas.map(x => <Chip key={x.id} label={x.label} selected={x.id === a?.id} onClick={() => setArea(x.id)} />)}
      </div>
      <p className="pa-line">{C.oneMessage}</p>
      <Textarea label="Your changes" rows={6} maxLength={max} value={text} onChange={(e) => setText(e.target.value.slice(0, max))} hint={`${text.length} of ${max}.`} />
      {round && <p className="pa-line" data-round>{round}</p>}
    </Sheet>
  );
}

function BookSheet({ open, onClose }) {
  const { api, post, toast, reload, byId, readOnly } = usePortal();
  const [state, setState] = useState('loading'); // loading | ready | failed
  const [slots, setSlots] = useState([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState(0);
  const cal = safeHref(byId.book?.url);
  useEffect(() => {
    if (!open) return undefined;
    let live = true; setState('loading'); setPick('');
    (readOnly
      ? previewGet(previewPartUrl(api, 'times')).then(r => (r.ok ? r.data : Promise.reject(r.status)))
      : fetch(`${api}${api.includes('?') ? '&' : '?'}view=times`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status))))
      .then(d => { if (!live) return; setSlots((Array.isArray(d?.slots) ? d.slots : []).filter(s => typeof s === 'string' && !Number.isNaN(Date.parse(s))).slice(0, 24)); setState('ready'); })
      .catch(() => { if (live) setState('failed'); });
    return () => { live = false; };
  }, [open, api, gen, readOnly]);
  const ask = async () => {
    if (!pick) return;
    setBusy(true); const r = await post({ action: 'call_request', start: pick }); setBusy(false);
    if (r.preview) return;
    if (r.ok) { toast.success(C.requested(callTime(pick))); onClose(); reload(); return; }
    if (r.status === 409 && !r.data?.pending) { toast.info('That time just went. Pick another.'); setGen(g => g + 1); return; }
    toast.error(failLine(r));
  };
  let body;
  if (state === 'loading') body = <div className="pa-slots" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <SkeletonBlock key={i} height={44} radius="var(--v-radius-md)" />)}</div>;
  else if (state === 'failed') body = <ErrorState title="I could not load my open times." description={cal ? 'Try again, or pick a time on my booking page.' : 'Try again in a moment.'} onRetry={() => setGen(g => g + 1)} />;
  else if (!slots.length) body = <EmptyState size="sm" icon="Calendar" title="No open times this week." description={cal ? 'My booking page has more.' : 'Message me and we will find one.'} />;
  else body = (
    <div className="pa-slots" role="radiogroup" aria-label="Open times">
      {slots.map(s => <button key={s} type="button" role="radio" aria-checked={pick === s} className={`pa-slot${pick === s ? ' is-on' : ''}`} onClick={() => setPick(s)} aria-label={callTime(s)}><span className="pa-slot-day">{callTime(s).split(' at ')[0]}</span><span className="pa-slot-time">{callTime(s).split(' at ')[1]}</span></button>)}
    </div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Book a call" className="pa-sheet"
      footer={slots.length && state === 'ready' ? <Button full onClick={ask} loading={busy} disabled={!pick}>Ask for this time</Button> : cal ? <Button full variant="secondary" href={cal} target="_blank" rel="noreferrer" iconEnd="LinkExternal01">Open my booking page</Button> : null}>
      <p className="pa-line">{C.bookLine}</p>
      {body}
    </Sheet>
  );
}

function TaskSheet({ open, onClose }) {
  const { post, toast, reload } = usePortal();
  const [title, setTitle] = useState('');
  const [who, setWho] = useState('me');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setTitle(''); setWho('me'); setErr(''); } }, [open]);
  const add = async () => {
    const t = title.replace(/\s+/g, ' ').trim().slice(0, TASK_MAX);
    if (!t || busy) return;
    setBusy(true); const r = await post({ action: 'task_add', title: t, who }); setBusy(false);
    if (r.preview) return;
    if (r.ok) { toast.success(r.data?.line || T.added); onClose(); reload(); return; }
    if (r.status === 400) { setErr(r.data?.error ? failLine(r) : T.badTitle); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  return (
    <Sheet open={open} onClose={onClose} title={T.sheetTitle} className="pa-sheet">
      <div className="tk-sheet" data-sheet="task-add">
        <Input label={T.what} maxLength={TASK_MAX} value={title} error={err || undefined} onChange={(e) => { setTitle(e.target.value.slice(0, TASK_MAX)); setErr(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <fieldset className="tk-who">
          <legend className="fm-q-label" id="tk-who-l">{T.who}</legend>
          <div className="fm-opts" role="radiogroup" aria-labelledby="tk-who-l">
            {[['me', T.me], ['rob', T.rob]].map(([id, label]) => (
              <label key={id} className={`fm-opt${who === id ? ' is-on' : ''}`}>
                <input type="radio" name="tk-who" value={id} checked={who === id} onChange={() => setWho(id)} />
                <span className="fm-opt-dot" aria-hidden="true" />
                <span className="fm-opt-text">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="pa-line">{T.help}</p>
        {/* The button sits inside the sheet's own body so the whole sheet is one [data-sheet] (the kit's Sheet takes no data attribute). */}
        <Button full onClick={add} loading={busy} disabled={!title.trim()} icon="Plus">{T.addTask}</Button>
      </div>
      <style>{formStyles}</style>
    </Sheet>
  );
}

const handleOf = (m) => (m.id === 'zelle' ? m.copy : m.id === 'cashapp' ? (/cash\.app\/(\$[A-Za-z0-9_-]+)/.exec(m.url || '') || [])[1] : m.id === 'venmo' ? `@${(/venmo\.com\/u\/([A-Za-z0-9_.-]+)/.exec(m.url || '') || [])[1] || ''}` : '') || '';
const OTHER = ['zelle', 'cashapp', 'venmo'];
const dueLine = (d) => { if (!d) return ''; const t = new Date(`${d}T12:00:00`); return Number.isNaN(t.getTime()) ? '' : `Due ${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; };
/* Pay (portal builder, the spec's sheet): the amount at 34px and the invoice line, one primary "Pay with card or Apple Pay",
 * then a row each for Zelle, Cash App and Venmo (Open when there is a link, Copy for the handle) and the line that I mark those
 * paid when they land. There is no "I paid" control. */
function PaySheet({ open, onClose, invoice }) {
  const { byId, toast, data, client, inert } = usePortal();
  /* Rob's preview: a pay link is a write, so it shows the pay toast and never opens (a middle click included). */
  const payLink = inert ? { onClick: (e) => { e.preventDefault(); inert('pay'); }, onAuxClick: (e) => e.preventDefault() } : {};
  const line = invoice || byId.pay || null;
  /* Zelle (portal UX fixes): Copy amount, and the note that lets me match the payment to the business. */
  const short = line?.short || data?.look?.short || client?.business || 'Your business';
  const zelleNote = C.zelleNote(short, /deposit/i.test(String(line?.label || '')) ? 'deposit' : 'invoice');
  const amountDigits = String(line?.amountText || '').replace(/[^0-9.]/g, '');
  const methods = Array.isArray(line?.methods) ? line.methods : [];
  const card = methods.find(m => m.id === 'card');
  const cardUrl = safeHref(card?.url);
  const others = OTHER.map(id => methods.find(m => m.id === id)).filter(Boolean);
  const amount = line?.amountText || '';
  return (
    <Sheet open={open} onClose={onClose} title="Pay" className="pa-sheet pa-paysheet">
      {amount && <p className="pa-pay-amt pa-num" data-amount>{amount}</p>}
      {line?.label && <p className="pa-line">{[line.label, dueLine(line.due)].filter(Boolean).join('. ')}</p>}
      {!methods.length ? <EmptyState size="sm" icon="CreditCard01" title="No way to pay here yet." description="Message me and I'll send you a link." />
        : <>
          {cardUrl && <Button full href={cardUrl} target="_blank" rel="noreferrer" icon="CreditCard01" data-pay="card" {...payLink}>{C.payCard}</Button>}
          {others.length > 0 && (
            <ul className="pa-list" aria-label="Other ways to pay">
              {others.map(m => {
                const url = safeHref(m.url); const h = handleOf(m);
                return (
                  <li key={m.id} className="pa-pay" data-pay={m.id}>
                    <span className="pa-row-text"><span className="pa-row-title">{m.name}</span><span className="pa-row-line">{h || m.line}</span></span>
                    <span className="pa-pay-do">
                      {url && <Button size="sm" variant="secondary" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${m.name}`} {...payLink}>Open</Button>}
                      {h && <Button size="sm" variant="ghost" icon="Copy01" aria-label={`Copy ${m.name} ${h}`} title={`Copy ${h}`} onClick={async () => { if (await copyText(h)) toast.success(`Copied ${h}.`); else toast.info(h); }}>Copy</Button>}
                    </span>
                    {m.id === 'zelle' && amountDigits && (
                      <span className="pa-pay-extra" data-pay="zelle-extra">
                        <span className="pa-row-line">{zelleNote}</span>
                        <Button size="sm" variant="secondary" icon="Copy01" data-action="copy-amount" aria-label={`Copy amount, ${amount}`} onClick={async () => { if (await copyText(amountDigits)) toast.success(`Copied ${amount}.`); else toast.info(amount); }}>{C.copyAmount}</Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {others.length > 0 && <p className="pa-line">{C.payOther}</p>}
        </>}
    </Sheet>
  );
}

/** Every sheet stays mounted so it can close with its own motion; the last one opened keeps its options while it closes. */
export default function Sheets({ sheet, onClose }) {
  const [last, setLast] = useState(sheet);
  useEffect(() => { if (sheet) setLast(sheet); }, [sheet]);
  const s = sheet || last || {};
  const is = (k) => !!sheet && sheet.kind === k;
  return (
    <>
      <MessageSheet open={is('message')} onClose={onClose} prefill={s.kind === 'message' ? s.text || '' : ''} />
      <ChangeSheet open={is('change')} onClose={onClose} area={s.kind === 'change' ? s.area || '' : ''} />
      <BookSheet open={is('book')} onClose={onClose} />
      <PaySheet open={is('pay')} onClose={onClose} invoice={s.kind === 'pay' ? s.invoice : null} />
      <TaskSheet open={is('task')} onClose={onClose} />
    </>
  );
}
