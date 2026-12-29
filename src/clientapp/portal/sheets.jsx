import { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet, Button, Textarea, Input, Chip, Avatar, EmptyState } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { newYorkDay } from '../../shared/portalNeeds';
import { changeAreas, roundLine, smsLink, mailLink, nowPaid, paidLine, paidMayOpen, payLine } from '../../lib/portalApp';
import { memo } from '../memory';
import { usePortal, copyText } from './parts';
import { usePaying, wentToPay } from './paying';
import { OpenTimes } from './CallCard';
import { formStyles } from '../forms/forms.styles';
import { PRACTICE, WORDS as TOUR } from '../tour/practice';
import { PracticeLine } from '../tour/Tour';
import '../icons';

/* The portal's sheets (portal next, SPEC sections 4 and 5): the kit's Sheet (drag to close, Escape, focus kept), never a back stack
 * entry. Each has one filled button.
 *   Message Rob      one message to the door's `message` action, or Text me and Email me from the contact card's ready links
 *   Ask for a change one message: an approval's change goes through `approve` with its reason, a website change through
 *                    `site_change` (or `message` when the client has no Site Care), anything else through `message`. The Approve
 *                    screen hands in onSent, so its own change ends on Done there; from anywhere else it is a message at the bottom
 *   Ask for a time   the open start times and Ask for this time (CallCard's own OpenTimes): never a booking, I confirm it
 *   Pay              the amount, one card button (Stripe, Apple Pay), then Zelle, Cash App and Venmo, each with Copy. There is no
 *                    "I paid" control: I mark those paid when they land
 *   Add a task       what needs doing and who is doing it, Me or Rob, to the door's `task_add`
 * Message Rob and Add a task are the walkthrough's practice ones when they open from its own step (`practice`): they say so over the
 * button, what they send is answered in the browser, what is typed in them is kept apart from a real one, and Text me and Email me, which
 * would be real, are not there.
 * What was typed is kept in memory until it is sent, so a sheet closed by a tap outside, or a send that failed, loses nothing.
 * Rob's preview (docs/PREVIEW-EXACT-DECISIONS.md) opens every sheet as for her: the open times come from the admin read
 * (`part=times`), each send goes through the portal's post (the preview toast, nothing sent, the sheet stays as typed), and a pay
 * link (the card, Cash App, Venmo) shows the pay toast instead of opening. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;
const N = COPY.clientApp.now;
const TASK_MAX = 120;
const MESSAGE_MAX = 1000;
const NOTE_MAX = 400;
const SITE_MAX = 600;
const failLine = (r) => (r.status === 429 ? 'That is a lot for one day. Try again tomorrow, or text me.' : r.data?.error ? `${String(r.data.error)[0].toUpperCase()}${String(r.data.error).slice(1)}`.replace(/([^.!?])$/, '$1.') : N.failed);

/** What they are typing in one sheet: [value, set, sent]. It comes back when the sheet opens again, until sent() lets it go. */
function useTyped(open, name, empty) {
  const { api } = usePortal();
  const key = `${api}|${name}`;
  const first = useRef(empty); first.current = empty;
  const [value, setValue] = useState(() => memo('typed').get(key) ?? empty);
  useEffect(() => { if (open) setValue(memo('typed').get(key) ?? first.current); }, [open, key]);
  const set = useCallback((v) => { memo('typed').set(key, v); setValue(v); }, [key]);
  const sent = useCallback(() => { memo('typed').delete(key); }, [key]);
  return [value, set, sent];
}

function MessageSheet({ open, onClose, prefill = '', task = false, practice = false }) {
  const { post, toast, reload, byId } = usePortal();
  const [text, setText, sent] = useTyped(open, practice ? PRACTICE.message : `message|${prefill}`, prefill);
  const [busy, setBusy] = useState(false);
  const sms = !practice && smsLink(byId.contact?.sms); const mail = !practice && mailLink(byId.contact?.mailto);
  const send = async () => {
    const t = text.trim(); if (!t || busy) return;
    setBusy(true); const r = await post({ action: 'message', text: t.slice(0, MESSAGE_MAX), ...(practice ? { id: PRACTICE.message } : {}) }); setBusy(false);
    if (r.preview || r.status === 401) return;
    if (r.practice) { sent(); onClose(); return; } // the walkthrough says what it was for
    if (r.ok) { sent(); toast.success(task ? N.sentTick : N.sent); onClose(); reload(); } else toast.error(failLine(r));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Message Rob" className="pa-sheet" footer={<>{practice && <PracticeLine />}<Button size="lg" full onClick={send} loading={busy} disabled={!text.trim()} icon="Send01" data-action="send-message">Send</Button></>}>
      <div className="pa-who"><Avatar name="Rob" size="md" /><span className="pa-row-text"><span className="pa-row-title">Rob</span><span className="pa-row-line">{N.readEvery}</span></span></div>
      <Textarea label="Your message" rows={5} maxLength={MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value.slice(0, MESSAGE_MAX))} hint={N.hintOf(text.length, MESSAGE_MAX)} />
      {task && (sms || mail) && <p className="pa-line" data-send-files="true">{N.sendFiles(!!sms, !!mail)}</p>}
      {(sms || mail) && (
        <div className="pa-actions">
          {sms && <Button variant="secondary" icon="MessageCircle01" href={sms}>Text me</Button>}
          {mail && <Button variant="secondary" icon="Mail01" href={mail}>Email me</Button>}
        </div>
      )}
    </Sheet>
  );
}

function ChangeSheet({ open, onClose, area: start = '', onSent }) {
  const { post, toast, reload, byId, data } = usePortal();
  const areas = changeAreas(byId);
  const [typed, setTyped, sent] = useTyped(open, `change|${start}`, { area: start, text: '' });
  const [busy, setBusy] = useState(false);
  const a = areas.find(x => x.id === typed.area) || areas.find(x => x.id === start) || areas[0];
  const { text } = typed;
  const about = a.via === 'message' ? `${a.label} change: ` : ''; // what a plain message says it is for
  const max = a.kind === 'approval' ? NOTE_MAX : a.via === 'site_change' ? SITE_MAX : MESSAGE_MAX - about.length;
  const over = Math.max(0, text.trim().length - max); // written for a longer one, then moved to a shorter: said, never cut
  const round = a.kind === 'approval' ? roundLine(byId.revisions) : '';
  const send = async () => {
    const t = text.trim(); if (!t || over || busy) return;
    const body = a.kind === 'approval' ? { action: 'approve', id: a.approvalId, decision: 'changes', note: t }
      : a.via === 'site_change' ? { action: 'site_change', text: t, image: '' }
      : { action: 'message', text: `${about}${t}` };
    setBusy(true); const r = await post(body); setBusy(false);
    if (r.preview || r.status === 401) return;
    if (!r.ok) { toast.error(r.status === 429 && a.kind === 'approval' ? N.tooManyAnswers : failLine(r)); if (r.status === 409 || r.status === 404) { onClose(); reload(); } return; }
    sent(); onClose();
    if (onSent && a.id === start) { onSent(); return; } // its own screen says so, and reads the portal again
    toast.success(a.kind === 'approval' ? N.changeSent : a.via === 'site_change' && !data?.layout && !data?.account ? N.changeFollow : N.sent);
    reload();
  };
  return (
    <Sheet open={open} onClose={onClose} title={N.askChange} className="pa-sheet" footer={<Button size="lg" full onClick={send} loading={busy} disabled={!text.trim() || over > 0} data-action="send-change">Send changes</Button>}>
      <div className="pa-chips" role="group" aria-label="What is the change for?">
        {areas.map(x => <Chip key={x.id} label={x.label} selected={x.id === a.id} onClick={() => setTyped({ area: x.id, text })} />)}
      </div>
      <p className="pa-line">{C.oneMessage}</p>
      <Textarea label="Your changes" rows={5} maxLength={max} value={text} onChange={(e) => setTyped({ area: a.id, text: e.target.value })} hint={N.hintOf(text.length, max)} error={over ? N.tooLong(over) : undefined} />
      {round && <p className="pa-line" data-round>{round}</p>}
    </Sheet>
  );
}

const BookSheet = ({ open, onClose }) => <Sheet open={open} onClose={onClose} title={C.askTime} className="pa-sheet"><OpenTimes on={open} onAsked={onClose} /></Sheet>;

const NEW_TASK = { title: '', who: 'me' };
function TaskSheet({ open, onClose, practice = false }) {
  const { post, toast, reload } = usePortal();
  const [typed, setTyped, sent] = useTyped(open, practice ? PRACTICE.task : 'task', NEW_TASK);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) setErr(''); }, [open]);
  const { title, who } = typed;
  const add = async () => {
    const t = title.replace(/\s+/g, ' ').trim().slice(0, TASK_MAX);
    if (!t || busy) return;
    setBusy(true); const r = await post({ action: 'task_add', title: t, who, ...(practice ? { id: PRACTICE.task } : {}) }); setBusy(false);
    if (r.preview) return;
    if (r.practice) { sent(); onClose(); return; } // it is on their list already, with its tag
    if (r.ok) { sent(); toast.success(who === 'rob' ? N.addedForMe : T.added); onClose(); reload(); return; }
    if (r.status === 400) { setErr(r.data?.error ? failLine(r) : T.badTitle); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  return (
    <Sheet open={open} onClose={onClose} title={T.sheetTitle} className="pa-sheet">
      <div className="tk-sheet" data-sheet="task-add">
        <Input label={T.what} placeholder={practice ? TOUR.taskHint : undefined} maxLength={TASK_MAX} value={title} error={err || undefined} onChange={(e) => { setTyped({ title: e.target.value.slice(0, TASK_MAX), who }); setErr(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <fieldset className="tk-who">
          <legend className="fm-q-label" id="tk-who-l">{T.who}</legend>
          <div className="fm-opts" role="radiogroup" aria-labelledby="tk-who-l">
            {[['me', T.me], ['rob', T.rob]].map(([id, label]) => (
              <label key={id} className={`fm-opt${who === id ? ' is-on' : ''}`}>
                <input type="radio" name="tk-who" value={id} checked={who === id} onChange={() => setTyped({ title, who: id })} />
                <span className="fm-opt-dot" aria-hidden="true" />
                <span className="fm-opt-text">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="pa-line">{N.taskHelp}</p>
        {practice && <PracticeLine />}
        {/* The button sits inside the sheet's own body so the whole sheet is one [data-sheet] (the kit's Sheet takes no data attribute). */}
        <Button size="lg" full onClick={add} loading={busy} disabled={!title.trim()} icon="Plus">{T.addTask}</Button>
      </div>
      <style>{formStyles}</style>
    </Sheet>
  );
}

const handleOf = (m) => (m.id === 'zelle' ? m.copy : m.id === 'cashapp' ? (/cash\.app\/(\$[A-Za-z0-9_-]+)/.exec(m.url || '') || [])[1] : m.id === 'venmo' ? `@${(/venmo\.com\/u\/([A-Za-z0-9_.-]+)/.exec(m.url || '') || [])[1] || ''}` : '') || '';
const OTHER = ['zelle', 'cashapp', 'venmo'];

/* A card payment happens on Stripe, outside the app, and the portal learns of it on a later read (decision 65). So a tap on the card
 * button, on Open or on Zelle's Copy is remembered for half an hour, coming back to the app reads the portal again (three times, because Stripe can take a few
 * seconds to tell me), and the read that says it landed, or whose own row for it is paid now, opens Done: only while they are still at the Pay sheet, on a page or on the
 * list with no other sheet open, never over something they are writing. Anywhere else it stays the message at the bottom. */
const PAID = memo('paid');
const TRY_MS = 30 * 60e3;
const AGAIN = [0, 5e3, 15e3];
function usePaidLanding(atPay, otherSheet, onClose) {
  const { door, byId, api, client, screen, reload, go } = usePortal();
  const calm = paidMayOpen({ atPay, otherSheet, screen }); // never over something they are in the middle of
  useEffect(() => {
    let timers = [];
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const look = () => {
      stop();
      if (document.visibilityState !== 'visible') return;
      const tried = PAID.get('tried');
      if (!tried || tried.api !== api) return;
      if (Date.now() - tried.at > TRY_MS) { PAID.delete('tried'); return; }
      timers = AGAIN.map(ms => setTimeout(() => { if (PAID.has('tried')) reload(); }, ms));
    };
    document.addEventListener('visibilitychange', look);
    return () => { stop(); document.removeEventListener('visibilitychange', look); };
  }, [api, reload]);
  /* 'ready' tells the frame that Done will say it, so its own message at the bottom stays quiet. */
  useEffect(() => { PAID.set('ready', calm && PAID.get('tried')?.api === api); });
  useEffect(() => {
    const tried = PAID.get('tried');
    if (!tried || tried.api !== api || tried.door === door || !(door?.paid || nowPaid(tried.pay, byId.invoices))) return;
    PAID.delete('tried');
    if (!calm) return;
    PAID.set('done', { title: N.paid(String(client?.firstName || '').trim()), line: paidLine(tried.pay, byId.plan) });
    onClose(); go('/needs');
  }, [door]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* Pay (portal builder, the spec's sheet): the amount at 34px and the invoice line, one primary "Pay with card or Apple Pay",
 * then a row each for Zelle, Cash App and Venmo (Open when there is a link, Copy for the handle) and the line that I mark those
 * paid when they land. Once they have opened one, that line tells them they are done if they paid. There is no "I paid" control. */
function PaySheet({ open, onClose, invoice, otherSheet }) {
  const { api, door, bizId, byId, toast, data, client, inert } = usePortal();
  usePaidLanding(open, otherSheet, onClose);
  /* Rob's preview: a pay link is a write, so it shows the pay toast and never opens (a middle click included). */
  const payLink = inert ? { onClick: (e) => { e.preventDefault(); inert('pay'); }, onAuxClick: (e) => e.preventDefault() } : {};
  const line = invoice || byId.pay || null;
  const paying = usePaying(line, bizId);
  const tried = () => { if (inert) return; PAID.set('tried', { api, door, at: Date.now(), pay: line }); PAID.set('ready', true); wentToPay(line, bizId); };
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
      {line && <p className="pa-line" data-pay-line="true">{payLine(line, newYorkDay(Date.now()))}</p>}
      {!methods.length ? <EmptyState size="sm" icon="CreditCard01" title={N.noPay} description={N.noPayLine} />
        : <>
          {cardUrl && <Button size="lg" full href={cardUrl} target="_blank" rel="noreferrer" icon="CreditCard01" data-pay="card" onClick={tried} onAuxClick={tried} {...payLink}>{C.payCard}</Button>}
          {others.length > 0 && (
            <ul className="pa-list" aria-label="Other ways to pay">
              {others.map(m => {
                const url = safeHref(m.url); const h = handleOf(m);
                return (
                  <li key={m.id} className="pa-pay" data-pay={m.id}>
                    <span className="pa-row-text"><span className="pa-row-title">{m.name}</span><span className="pa-row-line">{h.includes('@', 1) ? <>{h.split('@')[0]}@<wbr />{h.split('@')[1]}</> : h || m.line}</span></span>
                    <span className="pa-pay-do">
                      {url && <Button size="sm" variant="secondary" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${m.name}`} onClick={tried} onAuxClick={tried} {...payLink}>Open</Button>}
                      {h && <Button size="sm" variant="ghost" icon="Copy01" aria-label={`Copy ${m.name} ${h}`} title={`Copy ${h}`} onClick={async () => { if (m.id === 'zelle') tried(); if (await copyText(h)) toast.success(`Copied ${h}.`); else toast.info(h); }}>Copy</Button>}
                    </span>
                    {m.id === 'zelle' && amountDigits && (
                      <span className="pa-pay-extra" data-pay="zelle-extra">
                        <span className="pa-row-line">{zelleNote}</span>
                        <Button size="sm" variant="secondary" icon="Copy01" data-action="copy-amount" aria-label={`Copy amount, ${amount}`} onClick={async () => { tried(); if (await copyText(amountDigits)) toast.success(`Copied ${amount}.`); else toast.info(amount); }}>{C.copyAmount}</Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {(paying || others.length > 0) && <p className={paying ? 'pa-say' : 'pa-line'} role="status" data-paying={paying || undefined}>{paying ? N.paying : C.payOther}</p>}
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
      <MessageSheet open={is('message')} onClose={onClose} prefill={s.kind === 'message' ? s.text || '' : ''} task={s.kind === 'message' && !!s.task} practice={s.kind === 'message' && !!s.practice} />
      <ChangeSheet open={is('change')} onClose={onClose} area={s.kind === 'change' ? s.area || '' : ''} onSent={s.kind === 'change' ? s.onSent : undefined} />
      <BookSheet open={is('book')} onClose={onClose} />
      <PaySheet open={is('pay')} onClose={onClose} invoice={s.kind === 'pay' ? s.invoice : null} otherSheet={!!sheet && sheet.kind !== 'pay'} />
      <TaskSheet open={is('task')} onClose={onClose} practice={s.kind === 'task' && !!s.practice} />
    </>
  );
}
