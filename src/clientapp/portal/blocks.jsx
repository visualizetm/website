import { useEffect, useState } from 'react';
import { Button, Card, Icon, ProgressBar, Pill, Stagger, Toggle, ConfirmDialog, useMediaQuery } from '../../ui';
import { smsHref } from '../../lib/linkSend';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { helloOf, callTime, splitColumns, brandPrimary, callCardState, teamLinkText } from '../../lib/portalApp';
import { TAB_ICON_GLYPH } from '../../shared/portalBlocks';
import { usePortal, OverrideCtx, BizBadge, YouButton, copyText, bpStyle } from './parts';
import Home from './Home';
import Project from './Project';
import Money from './Money';
import Files from './Files';
import You from './You';

/* A portal Rob built from blocks (portal builder job, docs/PORTAL-DESIGN.md "The builder"): the Main portal (every business at
 * a glance) and a business portal drawn from a layout. Blocks only draw what the door read; nothing here decides what she may
 * see. An empty live block draws nothing for her (Rob's builder says "Empty right now" on its row).
 *
 *   heading, text, divider, picture, button     Rob's words, links and one tap actions
 *   card                                        one module's card from the tab screens (`only`), Rob's title and words over it
 *   form, tasks, projects                       a form with its progress, her tasks to tick and mine read only, each project
 *   needs, businesses                           the Main portal: what waits on her everywhere, a card per business
 *
 * Her writes are the door's own actions: task_done (with Undo), and the sheets (Pay, Message Rob, Book a call). */
const C = COPY.clientApp.portal;
const SCREEN = { home: Home, project: Project, money: Money, files: Files, you: You };
const CARD_SCREEN = { needs_you: 'home', meetings: 'home', book: 'home', planner: 'home', progress: 'project', approvals: 'project', revisions: 'project', concepts: 'project', site_changes: 'project', pay: 'money', invoices: 'money', plan: 'money', retainer: 'money', files: 'files', brand_kit: 'files', documents: 'files', review: 'you', referral: 'you', reorder: 'you', notifications: 'you', their_reviews: 'you', showcase: 'you' };
const dueText = (d) => { if (!d) return ''; const t = new Date(`${d}T12:00:00`); return Number.isNaN(t.getTime()) ? '' : `due ${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; };
const STATE_PILL = { next: ['Up next', 'neutral'], progress: ['In progress', 'progress'], done: ['Done', 'booked'] };
const FORM_PILL = { new: ['Not started', 'neutral'], progress: ['In progress', 'progress'], sent: ['Sent', 'booked'] };

/** The tab bar's tabs for a layout: the first at the root, the rest at /t/:id, each with its icon. */
export const layoutTabs = (layout) => (layout?.tabs || []).map((t, i) => ({ id: t.id, label: t.name, icon: TAB_ICON_GLYPH[t.icon] || 'Home02', path: i === 0 ? '/' : `/t/${t.id}` }));

/* ── The headers ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** The Main portal's head: her avatar and name, the greeting at 32px, the line under it. */
export function MainHead() {
  const { client, data, go } = usePortal();
  const acc = data?.account || {};
  return (
    <div className="pa-stack pa-head">
      <div className="pa-home-top">
        <YouButton client={client} go={go} />
        <span className="pa-home-name">{client.firstName || client.business || 'Your portal'}</span>
      </div>
      <div className="pa-hello-block">
        <h1 className="pa-hello pa-hello--main">{acc.greet || helloOf(client)}</h1>
        {acc.intro && <p className="pa-status">{acc.intro}</p>}
      </div>
    </div>
  );
}
/** A business portal's head: its badge, name and status. */
export function BizHead({ look }) {
  const { go, client } = usePortal();
  return (
    <div className="pa-home-top pa-biz-head">
      <BizBadge look={look} size={44} />
      <span className="pa-row-text"><h1 className="pa-biz-name">{look.short}</h1>{look.status && <span className="pa-row-line">{look.status}</span>}</span>
      <YouButton client={client} go={go} />
    </div>
  );
}

/* ── The blocks ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Whether a block would draw a filled button right now, from what the door read (the same conditions the blocks draw by). */
function wantsPrimary(b, { data, byId, readOnly }) {
  if (b.type === 'needs') return (data?.account?.needs || []).length > 0;
  if (b.type === 'form') {
    const f = (data?.forms || []).find(x => x.id === b.ref);
    if (!f) return false;
    if (f.collect && f.collected) return !readOnly;
    return f.state !== 'sent';
  }
  if (b.type === 'card') {
    if (b.ref === 'meetings' || b.ref === 'book') return !!(byId.meetings?.at || (!readOnly && byId.book && (byId.book.live || safeHref(byId.book.url))));
    if (b.ref === 'pay' || b.ref === 'invoices') return !readOnly && !!(byId.pay && !byId.pay.locked);
    if (b.ref === 'planner') return !!byId.planner?.needYou;
    return false;
  }
  if (b.type === 'button') return buttonDraws(b, { byId, readOnly });
  return false;
}
/** A Book a call button on a tab that also has the call card: the card books (and shows Book a call only with no call booked). */
const isBookButton = (b) => b.type === 'button' && (b.action === 'calendly' || b.action === 'request');

export default function Blocks({ blocks: all = [] }) {
  const { readOnly, data, byId } = usePortal();
  /* Main's Book a call button goes when the call card on the same tab already covers it: a call booked (then the card offers
     Message me for another time) or the card's own Book a call. Without either, Rob's button stays. */
  const cardBooks = !!(byId.meetings?.at || (byId.book && (byId.book.live || safeHref(byId.book.url))));
  const hasCall = cardBooks && all.some(b => b.type === 'card' && b.ref === 'meetings');
  const blocks = hasCall ? all.filter(b => !isBookButton(b)) : all;
  /* One primary per screen (portal UX fixes): the first block in Rob's order that would draw a filled button owns it; every other
     block draws its buttons as secondary. Message Rob (the Fab, the sidebar) is chrome and stays red. */
  /* Preview fidelity (portal fixes, M2): Rob's read only preview renders settled, never mid entrance, and a block that draws nothing
     leaves no wrapper behind (.pa-stack's :empty rule), so the preview is exactly what they see. */
  const wide = useMediaQuery('(min-width: 1024px)');
  /* The call follows the clock (portal UX fixes): on a phone's Main, a call within seven days moves up right under Needs you;
     otherwise Rob's order holds. A computer keeps its columns. */
  const soon = !wide && !!data?.account && callCardState(byId.meetings, Date.now()).soon;
  const callIdx = soon ? blocks.findIndex(b => b.type === 'card' && b.ref === 'meetings') : -1;
  const needsIdx = blocks.findIndex(b => b.type === 'needs');
  const ordered = callIdx > -1 && needsIdx > -1 && callIdx !== needsIdx + 1
    ? (() => { const rest = blocks.filter((_, i) => i !== callIdx); const at = rest.findIndex(b => b.type === 'needs'); return [...rest.slice(0, at + 1), blocks[callIdx], ...rest.slice(at + 1)]; })()
    : blocks;
  const owner = ordered.find(b => wantsPrimary(b, { data, byId, readOnly }))?.id || '';
  const list = (bs, col) => <Stagger className="pa-stack" data-blocks="true" data-col={col} play={!readOnly}>{bs.map(b => <Block key={b.id} b={b} primary={b.id === owner} />)}</Stagger>;
  /* A computer: two columns, 8 and 4, each block in the column its type sets (splitColumns), Rob's order kept inside each. */
  if (wide) { const { left, right } = splitColumns(blocks); if (left.length && right.length) return <div className="pa-cols">{list(left, 'left')}{list(right, 'right')}</div>; }
  return list(ordered);
}

function Block({ b, primary }) {
  if (b.type === 'heading') return <h2 className="pa-bh" data-block={b.type}>{b.title}</h2>;
  if (b.type === 'text') return <p className="pa-btext pa-pre" data-block={b.type}>{b.text}</p>;
  if (b.type === 'divider') return <hr className="pa-div" data-block={b.type} />;
  if (b.type === 'picture') { const src = safeHref(b.url); return src ? <figure className="pa-pic" data-block={b.type}><img src={src} alt={b.title || ''} loading="lazy" decoding="async" />{b.title && <figcaption className="pa-row-line">{b.title}</figcaption>}</figure> : null; }
  if (b.type === 'steps') return <StepsBlock b={b} />;
  if (b.type === 'button') return <ButtonBlock b={b} primary={primary} />;
  if (b.type === 'card') return <CardBlock b={b} primary={primary} />;
  if (b.type === 'form') return <FormBlock b={b} primary={primary} />;
  if (b.type === 'tasks') return <TasksBlock b={b} />;
  if (b.type === 'projects') return <ProjectsBlock b={b} />;
  if (b.type === 'needs') return <NeedsBlock b={b} primary={primary} />;
  if (b.type === 'businesses') return <BusinessesBlock b={b} />;
  return null;
}

/** Steps (portal fixes, M2): a segmented bar, Step n of m and the step they are on, in the business colour once the app sets it. */
function StepsBlock({ b }) {
  const steps = Array.isArray(b.steps) ? b.steps.filter(Boolean) : [];
  if (steps.length < 2) return null;
  const now = Math.min(Math.max(Number(b.current) || 0, 0), steps.length - 1);
  return (
    <Card as="section" className="pa-sec pa-steps" aria-label={b.title || C.stepOf(now + 1, steps.length)} data-block="steps">
      {b.title && <div className="pa-sec-head"><h2 className="pa-sec-h">{b.title}</h2></div>}
      <ol className="pa-steps-bar" aria-label={C.stepsAria(now + 1, steps.length, steps[now])}>
        {steps.map((st, i) => <li key={i} className={`pa-step${i <= now ? ' is-done' : ''}${i === now ? ' is-now' : ''}`} aria-current={i === now ? 'step' : undefined}><span className="v-sr-only">{st}</span></li>)}
      </ol>
      <p className="pa-steps-now">{steps[now]}</p>
      <p className="pa-steps-of">{C.stepOf(now + 1, steps.length)}</p>
    </Card>
  );
}

/** Whether a button block draws at all: ButtonBlock's own conditions, read by the primary owner. */
function buttonDraws(b, { byId, readOnly }) {
  const phone = b.ref || String(byId.contact?.sms || '').replace(/^sms:/, '');
  switch (b.action) {
    case 'calendly': return !!(safeHref(b.url) || safeHref(byId.book?.url) || (byId.book?.live && !readOnly));
    case 'link': return !!safeHref(b.url);
    case 'form': case 'business': return true;
    case 'pay': return !!(byId.pay && !byId.pay.locked && !readOnly);
    case 'message': case 'upload': return !readOnly;
    case 'call': case 'text': return !!phone;
    case 'request': return !!(byId.book?.live && !readOnly);
    case 'review': return !!byId.review;
    case 'approve': return !!byId.approvals;
    default: return false;
  }
}

/** One tap. Each action uses what the door already gave her; with nothing behind it the button does not draw. */
function ButtonBlock({ b, primary }) {
  const { byId, go, goApp, openSheet, readOnly } = usePortal();
  const variant = primary ? 'primary' : 'secondary';
  const phone = b.ref || String(byId.contact?.sms || '').replace(/^sms:/, '');
  const ext = (href, icon) => (href ? <Button full variant={variant} href={href} target="_blank" rel="noreferrer" iconEnd={icon || 'LinkExternal01'} data-block="button" data-action={b.action}>{b.label}</Button> : null);
  const tap = (fn, icon) => <Button full variant={variant} icon={icon} onClick={fn} data-block="button" data-action={b.action}>{b.label}</Button>;
  switch (b.action) {
    case 'calendly': { const cal = safeHref(b.url) || safeHref(byId.book?.url); return cal ? ext(cal, 'Calendar') : byId.book?.live && !readOnly ? tap(() => openSheet('book'), 'Calendar') : null; }
    case 'link': return ext(safeHref(b.url));
    case 'form': return tap(() => go(`/forms/${b.ref}`), 'ClipboardCheck');
    case 'pay': return byId.pay && !byId.pay.locked && !readOnly ? tap(() => openSheet('pay'), 'CreditCard01') : null;
    case 'message': return readOnly ? null : tap(() => openSheet('message'), 'MessageCircle01');
    case 'call': return phone ? <Button full variant={variant} href={`tel:${phone}`} icon="Phone" data-block="button" data-action="call">{b.label}</Button> : null;
    case 'text': return phone ? <Button full variant={variant} href={`sms:${phone}`} icon="MessageCircle01" data-block="button" data-action="text">{b.label}</Button> : null;
    case 'request': return byId.book?.live && !readOnly ? tap(() => openSheet('book'), 'Calendar') : null;
    case 'upload': return readOnly ? null : tap(() => openSheet('message', { text: C.fileAsk }), 'Upload01');
    case 'review': return byId.review ? tap(() => go('/you'), 'Star01') : null;
    case 'approve': return byId.approvals ? tap(() => go('/project'), 'Check') : null;
    case 'business': return tap(() => goApp(`/b/${b.ref}`), 'ChevronRight');
    default: return null;
  }
}

/** A module's own card, through the screen it lives on, showing only that module; Rob's title and words over its main section. */
function CardBlock({ b, primary }) {
  const Screen = SCREEN[CARD_SCREEN[b.ref]];
  if (!Screen) return null;
  return <OverrideCtx.Provider value={{ ref: b.ref, title: b.title, text: b.text, primary }}><div className="pa-cardblock" data-block="card" data-ref={b.ref}><Screen only={[b.ref]} /></div></OverrideCtx.Provider>;
}

/** A form: its title, where she is (a pill and a bar), and one full width button into the form screen. A collect form is Collected
 *  instead (portal fixes, M4): the count, how many came from her team, the newest rows, Add one yourself, and, while Rob lets her
 *  manage it, the team link card. */
function FormBlock({ b, primary }) {
  const { data, go } = usePortal();
  const f = (data?.forms || []).find(x => x.id === b.ref);
  if (!f) return null;
  if (f.collect && f.collected) return <CollectedBlock b={b} f={f} primary={primary} />;
  const [word, tone] = FORM_PILL[f.state] || FORM_PILL.new;
  const verb = f.state === 'sent' ? C.formView : f.state === 'progress' ? C.formKeep : C.formStart;
  const hid = `pa-f-${b.id}`;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="form">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || f.title}</h2><Pill tone={tone}>{word}</Pill></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <ProgressBar value={f.pct} label={C.formHow} />
      {f.due && f.state !== 'sent' && <p className="pa-line">{dueText(f.due)}</p>}
      <Button full variant={f.state === 'sent' || !primary ? 'secondary' : 'primary'} onClick={() => go(`/forms/${f.id}`)}>{verb}</Button>
    </Card>
  );
}

const initialsFromName = (n) => String(n || '').split(/[\s.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
function CollectedBlock({ b, f, primary }) {
  const { go } = usePortal();
  const c = f.collected;
  const hid = `pa-c-${b.id}`;
  return (
    <>
      <Card as="section" className="pa-sec pa-collected" aria-labelledby={hid} data-block="form" data-collect="true">
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || f.title}</h2></div>
        <div className="pa-collected-n"><span className="pa-cnum" data-count={c.count}>{c.count}</span><span className="pa-row-line">{c.team > 0 ? C.fromTeam(c.team) : C.collected}</span></div>
        {c.rows.length ? (
          <ul className="pa-list pa-quotes">
            {c.rows.slice(0, 5).map(r => (
              <li key={r.id} className="pa-quote">
                <span className="pa-quote-i" aria-hidden="true">{initialsFromName(r.name || r.from)}</span>
                <span className="pa-row-text"><span className="pa-quote-text">{r.quote || r.name}</span><span className="pa-row-line">{[r.name, r.from ? C.fromWho(r.from) : C.fromYou].filter(Boolean).join(', ')}</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="pa-line">{C.collectedNone}</p>}
        <Button full variant={f.share?.on || !primary ? 'secondary' : 'primary'} icon="Plus" onClick={() => go(`/forms/${f.id}`)}>{C.addYourself}</Button>
      </Card>
      {f.share && f.share.shareable !== false && <TeamLinkCard f={f} primary={primary} />}
    </>
  );
}

/** Let your team add some: the switch, the link, the PIN behind Show, Text it to my team (an sms: link, opened only by her tap),
 *  Copy link and PIN, New PIN behind a confirm. Her writes are share_toggle, share_pin_new and share_view_pin. Rob's preview
 *  draws the card with no write control. */
function TeamLinkCard({ f, primary }) {
  const { post, toast, readOnly, data } = usePortal();
  const [on, setOn] = useState(!!f.share.on);
  const [link, setLink] = useState(f.share.link || '');
  const [pin, setPin] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState('');
  const [ask, setAsk] = useState(false);
  const biz = data?.look?.short || data?.client?.business || '';
  const needPin = f.share.pinRequired !== false; // Rob may turn the PIN off: the link alone then, and no PIN row
  useEffect(() => {
    if (readOnly || !on || !needPin) return undefined;
    let live = true;
    post({ action: 'share_view_pin', id: f.id }).then(r => { if (live && r.ok) setPin(String(r.data?.pin || '')); });
    return () => { live = false; };
  }, [readOnly, on, needPin, f.id, post]);
  const toggle = async (next) => {
    setBusy('toggle'); setOn(next);
    const r = await post({ action: 'share_toggle', id: f.id, on: next });
    setBusy('');
    if (!r.ok) { setOn(!next); toast.error('That did not go through. Try again.'); return; }
    setLink(r.data?.share?.link || link);
    toast.undo(next ? C.shareOnDone : C.shareOff, async () => { const u = await post({ action: 'share_toggle', id: f.id, on: !next }); if (u.ok) setOn(!next); });
  };
  const newPin = async () => {
    const r = await post({ action: 'share_pin_new', id: f.id });
    if (!r.ok) { toast.error('That did not go through. Try again.'); return; }
    setPin(String(r.data?.pin || '')); setShow(true); setAsk(false); toast.success(C.newPinDone);
  };
  const msg = needPin ? C.shareMsg(biz, f.title, link, pin) : C.shareMsgOpen(biz, f.title, link);
  const ready = !needPin || !!pin;
  const copy = async () => { const okd = await copyText(msg); if (okd) toast.success(C.copied); else toast.error('Copy did not work here. Hold the link to copy it.'); };
  const copyLinkOnly = async () => { const okd = await copyText(link); if (okd) toast.success(C.linkCopied); else toast.error('Copy did not work here. Try Text it to my team.'); };
  const hid = `pa-t-${f.id}`;
  return (
    <Card as="section" className="pa-sec pa-team" aria-labelledby={hid} data-block="team-link">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{C.shareTitle}</h2></div>
      <Toggle checked={on} onChange={toggle} label={C.shareOn} description={C.shareLine} disabled={readOnly || busy === 'toggle'} />
      {on && link && (
        <>
          <div className="pa-team-row"><span className="pa-team-k">{C.shareLink}</span><span className="pa-team-link" data-link="true" title={teamLinkText(link)}>{teamLinkText(link)}</span>
            {!readOnly && <Button variant="secondary" size="md" icon="Copy01" onClick={copyLinkOnly} data-action="copy-link" aria-label={`${C.copyOnly} the team link`}>{C.copyOnly}</Button>}</div>
          {needPin && <div className="pa-team-row">
            <span className="pa-team-k">{C.sharePin}</span>
            <span className="pa-team-pin" aria-live="polite">{show && pin ? pin : <span aria-label={C.pinHidden}>••••</span>}</span>
            {!readOnly && <Button variant="ghost" size="sm" icon={show ? 'EyeOff' : 'Eye'} onClick={() => setShow(v => !v)} aria-pressed={show} disabled={!pin}>{show ? C.pinHide : C.pinShow}</Button>}
          </div>}
          {!readOnly && (
            <div className="pa-team-actions">
              <Button full variant={primary ? 'primary' : 'secondary'} href={ready ? smsHref('', msg) : undefined} disabled={!ready} icon="MessageCircle01" data-action="text-team">{C.textTeam}</Button>
              <Button full variant="secondary" icon="Copy01" onClick={copy} disabled={!ready} data-action="copy-team">{needPin ? C.copyBoth : C.copyLink}</Button>
              {needPin && <Button variant="ghost" onClick={() => setAsk(true)} data-action="new-pin" className="pa-team-newpin">{C.newPin}</Button>}
            </div>
          )}
          {needPin && <p className="pa-line">{C.newPinLine}</p>}
        </>
      )}
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} onConfirm={newPin} title={C.newPinAsk} body={C.newPinBody} confirmLabel={C.newPin} icon="RefreshCw01" />
    </Card>
  );
}

/** Her tasks to tick (26px boxes, task_done, Undo) and what I am on, read only. */
function TasksBlock({ b }) {
  const { data, post, toast, readOnly } = usePortal();
  const [flip, setFlip] = useState({}); // itemId -> done, ahead of the next read
  const mine = (data?.tasks?.mine || []).map(t => ({ ...t, done: flip[t.itemId] ?? t.done }));
  const rob = data?.tasks?.rob || [];
  if (!mine.length && !rob.length) return null;
  const left = mine.filter(t => !t.done).length;
  const send = async (t, done) => {
    setFlip(f => ({ ...f, [t.itemId]: done }));
    const r = await post({ action: 'task_done', listId: t.listId, itemId: t.itemId, done });
    if (!r.ok) { setFlip(f => ({ ...f, [t.itemId]: !done })); toast.error(r.status === 429 ? 'That is a lot of ticks. Give it a minute.' : 'That did not go through. Try again.'); return false; }
    return true;
  };
  const tick = async (t) => {
    const done = !t.done;
    if (await send(t, done)) toast.undo(done ? C.tickedUndo(t.text) : C.untickedUndo(t.text), () => { send(t, !done); });
  };
  const hid = `pa-t-${b.id}`;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="tasks">
      {mine.length > 0 && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || C.forYou}</h2><span className="pa-row-line pa-num" aria-live="polite">{left} left</span></div>
        {b.text && <p className="pa-line pa-pre">{b.text}</p>}
        <ul className="pa-list" aria-label={b.title || C.forYou}>
          {mine.map(t => (
            <li key={`${t.listId}-${t.itemId}`} className={`pa-task${t.done ? ' is-done' : ''}`}>
              {readOnly
                ? <span className="pa-task-box" aria-hidden="true">{t.done && <Icon icon="Check" size="var(--v-icon-sm)" />}</span>
                : <button type="button" role="checkbox" aria-checked={t.done} className="pa-task-hit" onClick={() => tick(t)} aria-label={t.text} title={t.done ? 'Mark not done' : 'Mark done'}><span className="pa-task-box" aria-hidden="true">{t.done && <Icon icon="Check" size="var(--v-icon-sm)" />}</span></button>}
              <span className="pa-row-text"><span className="pa-row-title">{t.text}</span>{(t.owner || t.due) && <span className="pa-row-line">{[t.owner, t.done ? '' : dueText(t.due)].filter(Boolean).join(', ')}</span>}</span>
            </li>
          ))}
        </ul>
      </>}
      {rob.length > 0 && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={mine.length ? undefined : hid}>{C.working}</h2></div>
        <ul className="pa-list">
          {rob.map(t => { const [word, tone] = STATE_PILL[t.state] || STATE_PILL.next; return <li key={t.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{t.text}</span></span><Pill tone={tone}>{word}</Pill></li>; })}
        </ul>
      </>}
    </Card>
  );
}

/** Each project: its name, its stage and how far along. */
function ProjectsBlock({ b }) {
  const { data } = usePortal();
  const list = data?.projects || [];
  if (!list.length) return null;
  const hid = `pa-p-${b.id}`;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="projects">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || C.projects}</h2></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <ul className="pa-list">
        {list.map((p, i) => <li key={`${p.name}-${i}`} className="pa-projrow"><span className="pa-proj-now"><span>{p.name}</span><span className="pa-row-line">{p.stage}</span></span><ProgressBar value={p.pct} label={`${p.name}: ${p.stage}, ${p.pct} percent`} /></li>)}
      </ul>
    </Card>
  );
}

/** Needs you: a red count, the most urgent with its business and one full width verb, the rest as rows; all caught up when none. */
function NeedsBlock({ b, primary }) {
  const { data, goApp, openSheet, post, toast, readOnly } = usePortal();
  const [gone, setGone] = useState(() => new Set());
  const items = (data?.account?.needs || []).filter(n => !gone.has(`${n.biz}:${n.id}`));
  const hid = `pa-n-${b.id}`;
  const title = b.title || C.needsYou;
  const hide = (n, on) => setGone(g => { const x = new Set(g); if (on) x.add(`${n.biz}:${n.id}`); else x.delete(`${n.biz}:${n.id}`); return x; });
  const tick = async (n) => {
    hide(n, true);
    const r = await post({ action: 'task_done', biz: n.biz, listId: n.listId, itemId: n.itemId, done: true });
    if (!r.ok) { hide(n, false); toast.error('That did not go through. Try again.'); return; }
    toast.undo(C.tickedUndo(n.title), async () => { hide(n, false); await post({ action: 'task_done', biz: n.biz, listId: n.listId, itemId: n.itemId, done: false }); });
  };
  const open = (n) => {
    if (n.kind === 'pay') return openSheet('pay', { invoice: { label: n.label || n.title, amountText: n.amountText, methods: n.methods, due: n.due, short: n.short } });
    if (n.kind === 'form') return goApp(`/b/${n.biz}/forms/${n.ref}`);
    if (n.kind === 'approval') return goApp(`/b/${n.biz}/project`);
    if (n.kind === 'meeting' && safeHref(n.join)) { window.open(safeHref(n.join), '_blank', 'noopener,noreferrer'); return undefined; }
    return goApp(`/b/${n.biz}`);
  };
  if (!items.length) return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="needs" data-empty="true">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{title}</h2></div>
      <p className="pa-caught"><span className="pa-caught-i" aria-hidden="true"><Icon icon="Check" size="var(--v-icon-sm)" /></span><span><strong>{C.caughtUp}</strong> {C.caughtUpLine}</span></p>
    </Card>
  );
  const [top, ...rest] = items;
  const writes = top.kind === 'task' || top.kind === 'pay';
  const when = (n) => (n.kind === 'meeting' ? callTime(n.at) : n.pastDue ? 'Past due' : dueText(n.due));
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="needs">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{title}</h2><span className="pa-count" aria-label={`${items.length} waiting`}>{items.length}</span></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <div className="pa-need-top" data-kind={top.kind}>
        <div className="pa-need-head"><BizBadge look={{ initials: top.initials, color: top.color }} size={32} /><span className="pa-row-text"><span className="pa-need-title">{top.title}</span><span className={`pa-row-line${top.pastDue ? ' pa-warn' : ''}`}>{[top.short, when(top)].filter(Boolean).join(', ')}</span></span></div>
        {!(readOnly && writes) && <div className="pa-bp" style={bpStyle(brandPrimary(top.color))}><Button full variant={primary ? 'primary' : 'secondary'} onClick={() => (top.kind === 'task' ? tick(top) : open(top))}>{top.verb}</Button></div>}
      </div>
      {rest.length > 0 && (
        <ul className="pa-list">
          {rest.map(n => (
            <li key={`${n.biz}:${n.id}`}>
              <button type="button" className="pa-row" onClick={() => open(n)} disabled={readOnly && n.kind === 'pay'} aria-label={`${n.title}, ${n.short}${when(n) ? `, ${when(n)}` : ''}`}>
                <BizBadge look={{ initials: n.initials, color: n.color }} size={28} />
                <span className="pa-row-text"><span className="pa-row-title">{n.title}</span><span className={`pa-row-line${n.pastDue ? ' pa-warn' : ''}`}>{[n.short, when(n)].filter(Boolean).join(', ')}</span></span>
                <Icon icon="ChevronRight" size="var(--v-icon-sm)" className="pa-chev" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** A card per business: the badge, the name, its status and, in the same top right spot on every card, what waits there. */
function BusinessesBlock({ b }) {
  const { data, goApp } = usePortal();
  const list = data?.account?.businesses || [];
  if (!list.length) return null;
  const hid = `pa-b-${b.id}`;
  return (
    <section className="pa-bizs" aria-labelledby={hid} data-block="businesses">
      <h2 className="pa-bh" id={hid}>{b.title || C.businesses}</h2>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <ul className="pa-bizlist">
        {list.map(x => {
          const pill = x.needsCount > 0 ? `${x.needsCount} thing${x.needsCount === 1 ? '' : 's'} for you` : 'All set';
          return (
            <li key={x.id}>
              <Card className="pa-biz" data-biz={x.id}>
                <button type="button" className="pa-biz-btn v-stretch" onClick={() => goApp(`/b/${x.id}`)} aria-label={`${x.look.short}, ${pill}. Open`} />
                <BizBadge look={x.look} size={44} />
                <span className="pa-row-text"><span className="pa-biz-title">{x.look.short}</span>{x.look.status && <span className="pa-row-line">{x.look.status}</span>}</span>
                <span className={`pa-bizpill ${x.needsCount > 0 ? 'is-needs' : 'is-set'}`}>{pill}</span>
                <Icon icon="ChevronRight" size="var(--v-icon-sm)" className="pa-biz-chev" />
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
