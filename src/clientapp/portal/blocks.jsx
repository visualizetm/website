import { Fragment, useEffect, useId, useState } from 'react';
import { Button, Card, Icon, ProgressBar, Pill, Stagger, Toggle, ConfirmDialog, useMediaQuery } from '../../ui';
import { smsHref } from '../../lib/linkSend';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { helloOf, callTime, splitColumns, brandPrimary, callCardState, teamLinkText } from '../../lib/portalApp';
import { TAB_ICON_GLYPH, tipKeyOf } from '../../shared/portalBlocks';
import { usePortal, OverrideCtx, BizBadge, YouButton, copyText, bpStyle } from './parts';
import { MyTasks } from './Tasks';
import Home from './Home';
import Project, { StageProgress } from './Project';
import ReviewAsk from './ReviewAsk';
import Money from './Money';
import Files from './Files';
import You from './You';
import Tip from './Tip';
import InlineForm, { wantForm } from '../forms/InlineForm';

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
const T = COPY.clientApp.tasks;
const SCREEN = { home: Home, project: Project, money: Money, files: Files, you: You };
const CARD_SCREEN = { needs_you: 'home', meetings: 'home', book: 'home', planner: 'home', progress: 'project', approvals: 'project', revisions: 'project', concepts: 'project', site_changes: 'project', pay: 'money', invoices: 'money', plan: 'money', retainer: 'money', files: 'files', brand_kit: 'files', documents: 'files', review: 'you', referral: 'you', reorder: 'you', notifications: 'you', their_reviews: 'you', showcase: 'you' };
const dueText = (d) => { if (!d) return ''; const t = new Date(`${d}T12:00:00`); return Number.isNaN(t.getTime()) ? '' : `due ${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; };
const STATE_PILL = { next: ['Up next', 'neutral'], progress: ['In progress', 'progress'], done: ['Done', 'booked'] };
/* Preview exact job: the words these blocks add (client copy, Rob as I). The Steps block's state for a tapped step, and how much
   of a form or an ask she has answered on Main's Needs you (nothing when the form has no questions to count). */
const STEP_STATE = { done: 'Done', now: 'Happening now', next: 'Coming up' };
const answeredLine = (n, m) => `${n} of ${m} answered`;
const answeredOf = (n) => (n.kind === 'form' && Number(n.total) > 0 ? answeredLine(Math.min(Math.max(Number(n.answered) || 0, 0), Number(n.total)), Number(n.total)) : '');

/** The tab bar's tabs for a layout: the first at the root, the rest at /t/:id, each with its icon. */
export const layoutTabs = (layout) => (layout?.tabs || []).map((t, i) => ({ id: t.id, label: t.name, icon: TAB_ICON_GLYPH[t.icon] || 'Home02', path: i === 0 ? '/' : `/t/${t.id}` }));

/* ── The headers ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** The Main portal's head: her avatar and name, the greeting at 32px, the line under it. */
export function MainHead() {
  const { client, data, go } = usePortal();
  const acc = data?.account || {};
  /* Main leads with the review ask (preview exact, contract 9): the first shown business that is delivered and not reviewed, posted
     for that business. */
  const review = acc.review && acc.review.biz ? acc.review : null;
  return (
    <>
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
      {review && <ReviewAsk card={review} biz={review.biz} primary={false} />}
    </>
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
function wantsPrimary(b, { data, byId }) {
  if (b.type === 'needs') return (data?.account?.needs || []).length > 0;
  if (b.type === 'form') {
    const f = (data?.forms || []).find(x => x.id === b.ref);
    if (!f) return false;
    if (isCollected(f)) return true;
    return f.state !== 'sent';
  }
  if (b.type === 'card') {
    if (b.ref === 'meetings' || b.ref === 'book') return !!(byId.meetings?.at || (byId.book && (byId.book.live || safeHref(byId.book.url))));
    if (b.ref === 'pay' || b.ref === 'invoices') return !!(byId.pay && !byId.pay.locked);
    if (b.ref === 'planner') return !!byId.planner?.needYou;
    return false;
  }
  if (b.type === 'button') return buttonDraws(b, { byId });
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
  const owner = ordered.find(b => wantsPrimary(b, { data, byId }))?.id || '';
  /* Tips (inline forms job): each block's line sits in the block's own stagger item, above it, so the two arrive and go together. */
  const list = (bs, col) => <Stagger className="pa-stack" data-blocks="true" data-col={col} play={!readOnly}>{bs.map(b => { const tip = blockTip(b, { data, byId }); return <Fragment key={b.id}>{tip && <Tip id={b.id} kind={tip.kind} text={tip.text} />}<Block b={b} primary={b.id === owner} /></Fragment>; })}</Stagger>;
  /* A computer: two columns, 8 and 4, each block in the column its type sets (splitColumns), Rob's order kept inside each. */
  if (wide) { const { left, right } = splitColumns(blocks); if (left.length && right.length) return <div className="pa-cols">{list(left, 'left')}{list(right, 'right')}</div>; }
  return list(ordered);
}

/** A block's tip (inline forms job): Rob's own words or its stock kind, or null. A live card or a form with nothing to draw gets
 *  none, so a tip never stands alone (the stylesheet hides one whose block still draws nothing). */
function blockTip(b, { data, byId }) {
  if (b.type === 'card' && !byId?.[b.ref]) return null;
  const f = b.type === 'form' ? (data?.forms || []).find(x => x.id === b.ref) : null;
  if (b.type === 'form' && !f) return null;
  const kind = tipKeyOf(b, { ask: f?.kind === 'ask' });
  return kind || b.tip ? { kind, text: b.tip || '' } : null;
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

/** Steps (portal fixes, M2): a segmented bar, Step n of m and the step they are on, in the business colour once the app sets it.
 *  Each segment is a 44px button (preview exact job) that opens one panel under the bar: the step's name, where it stands (Done,
 *  Happening now, Coming up) and Rob's line for it when he wrote one (b.lines, one per step). One open at a time; a second tap
 *  closes it. */
function StepsBlock({ b }) {
  const [open, setOpen] = useState(-1);
  const panelId = useId();
  const steps = Array.isArray(b.steps) ? b.steps.filter(Boolean) : [];
  if (steps.length < 2) return null;
  const now = Math.min(Math.max(Number(b.current) || 0, 0), steps.length - 1);
  const lines = Array.isArray(b.lines) ? b.lines : [];
  const stateOf = (i) => (i < now ? 'done' : i === now ? 'now' : 'next');
  const shown = open >= 0 && open < steps.length ? open : -1;
  const line = shown > -1 && typeof lines[shown] === 'string' ? lines[shown].trim() : '';
  return (
    <Card as="section" className="pa-sec pa-steps" aria-label={b.title || C.stepOf(now + 1, steps.length)} data-block="steps">
      {b.title && <div className="pa-sec-head"><h2 className="pa-sec-h">{b.title}</h2></div>}
      <ol className="pa-steps-bar" aria-label={C.stepsAria(now + 1, steps.length, steps[now])}>
        {steps.map((st, i) => (
          <li key={i} className={`pa-step${i <= now ? ' is-done' : ''}${i === now ? ' is-now' : ''}${i === shown ? ' is-open' : ''}`} aria-current={i === now ? 'step' : undefined}>
            <button type="button" className="pa-step-hit" data-step={i} aria-expanded={i === shown} aria-controls={panelId} onClick={() => setOpen(o => (o === i ? -1 : i))}>
              <span className="pa-step-seg" aria-hidden="true" />
              <span className="v-sr-only">{`${st}, ${STEP_STATE[stateOf(i)]}`}</span>
            </button>
          </li>
        ))}
      </ol>
      <div id={panelId} className="pa-prog-panel" data-portal={shown > -1 ? 'step-panel' : undefined} role="region" aria-label={shown > -1 ? steps[shown] : C.stepOf(now + 1, steps.length)} hidden={shown < 0}>
        {shown > -1 && (
          <>
            <p className="pa-prog-panel-h">{steps[shown]}<span className="pa-prog-panel-state"> {STEP_STATE[stateOf(shown)]}</span></p>
            {line && <p className="pa-line pa-pre">{line}</p>}
          </>
        )}
      </div>
      <p className="pa-steps-now">{steps[now]}</p>
      <p className="pa-steps-of">{C.stepOf(now + 1, steps.length)}</p>
    </Card>
  );
}

/** Whether a button block draws at all: ButtonBlock's own conditions, read by the primary owner. */
function buttonDraws(b, { byId }) {
  const phone = b.ref || String(byId.contact?.sms || '').replace(/^sms:/, '');
  switch (b.action) {
    case 'calendly': return !!(safeHref(b.url) || safeHref(byId.book?.url) || byId.book?.live);
    case 'link': return !!safeHref(b.url);
    case 'form': case 'business': return true;
    case 'pay': return !!(byId.pay && !byId.pay.locked);
    case 'message': case 'upload': return true;
    case 'call': case 'text': return !!phone;
    case 'request': return !!byId.book?.live;
    case 'review': return !!byId.review;
    case 'approve': return !!byId.approvals;
    default: return false;
  }
}

/** One tap. Each action uses what the door already gave her; with nothing behind it the button does not draw. */
function ButtonBlock({ b, primary }) {
  const { byId, go, goApp, openSheet } = usePortal();
  const variant = primary ? 'primary' : 'secondary';
  const phone = b.ref || String(byId.contact?.sms || '').replace(/^sms:/, '');
  const ext = (href, icon) => (href ? <Button full variant={variant} href={href} target="_blank" rel="noreferrer" iconEnd={icon || 'LinkExternal01'} data-block="button" data-action={b.action}>{b.label}</Button> : null);
  const tap = (fn, icon) => <Button full variant={variant} icon={icon} onClick={fn} data-block="button" data-action={b.action}>{b.label}</Button>;
  switch (b.action) {
    case 'calendly': { const cal = safeHref(b.url) || safeHref(byId.book?.url); return cal ? ext(cal, 'Calendar') : byId.book?.live ? tap(() => openSheet('book'), 'Calendar') : null; }
    case 'link': return ext(safeHref(b.url));
    case 'form': return tap(() => go(`/forms/${b.ref}`), 'ClipboardCheck');
    case 'pay': return byId.pay && !byId.pay.locked ? tap(() => openSheet('pay'), 'CreditCard01') : null;
    case 'message': return tap(() => openSheet('message'), 'MessageCircle01');
    case 'call': return phone ? <Button full variant={variant} href={`tel:${phone}`} icon="Phone" data-block="button" data-action="call">{b.label}</Button> : null;
    case 'text': return phone ? <Button full variant={variant} href={`sms:${phone}`} icon="MessageCircle01" data-block="button" data-action="text">{b.label}</Button> : null;
    case 'request': return byId.book?.live ? tap(() => openSheet('book'), 'Calendar') : null;
    case 'upload': return tap(() => openSheet('message', { text: C.fileAsk }), 'Upload01');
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

/** A form (inline forms job): drawn and answered right here (InlineForm, the form screen's own fields and autosave), with a quiet
 *  Open full screen. A collect form that gathers more than one entry is Collected (portal fixes, M4): her own entry first, titled
 *  Add yours, then the count, how many came from her team and the newest rows, then, while Rob lets her manage it, the team link
 *  card. */
const isCollected = (f) => !!(f?.collect && f.collected && (f.share || f.collected.team > 0 || f.repeat));
function FormBlock({ b, primary }) {
  const { data } = usePortal();
  const f = (data?.forms || []).find(x => x.id === b.ref);
  if (!f) return null;
  if (isCollected(f)) return <CollectedBlock b={b} f={f} primary={primary} />;
  return <InlineForm b={b} f={f} primary={primary && f.state !== 'sent'} />;
}

const initialsFromName = (n) => String(n || '').split(/[\s.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
function CollectedBlock({ b, f, primary }) {
  const c = f.collected;
  const hid = `pa-c-${b.id}`;
  return (
    <>
      <InlineForm b={b} f={f} entry primary={primary && !f.share?.on} />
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
      </Card>
      {f.share && f.share.shareable !== false && <TeamLinkCard f={f} primary={primary} />}
    </>
  );
}

/** Let your team add some: the switch, the link, the PIN behind Show, Text it to my team (an sms: link, opened only by her tap),
 *  Copy link and PIN, New PIN behind a confirm. Her writes are share_toggle, share_pin_new and share_view_pin. Rob's preview
 *  draws every control as she sees it (preview exact job); it never reads the PIN (share_view_pin is hers alone), so the PIN
 *  stays dots and Show stays off, and a switch or New PIN goes to post, which only says what would have happened. */
function TeamLinkCard({ f, primary }) {
  const { post, toast, readOnly, data, inert } = usePortal();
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
    if (r.preview) { setOn(!next); return; } // nothing was saved: the switch goes back, no second toast
    if (!r.ok) { setOn(!next); toast.error('That did not go through. Try again.'); return; }
    setLink(r.data?.share?.link || link);
    toast.undo(next ? C.shareOnDone : C.shareOff, async () => { const u = await post({ action: 'share_toggle', id: f.id, on: !next }); if (u.ok) setOn(!next); });
  };
  const newPin = async () => {
    const r = await post({ action: 'share_pin_new', id: f.id });
    if (r.preview) { setAsk(false); return; }
    if (!r.ok) { toast.error('That did not go through. Try again.'); return; }
    setPin(String(r.data?.pin || '')); setShow(true); setAsk(false); toast.success(C.newPinDone);
  };
  const msg = needPin ? C.shareMsg(biz, f.title, link, pin) : C.shareMsgOpen(biz, f.title, link);
  /* Preview exact job: Rob's preview never reads the PIN (decision 3), but it draws her controls as she has them: Text it stays
     her sms: link and Copy stays a button, each a preview toast that sends and copies nothing. */
  const ready = !needPin || !!pin || readOnly;
  const inertTap = (e) => { if (!readOnly) return; e.preventDefault(); inert?.('send'); };
  const copy = async () => { const okd = await copyText(msg); if (okd) toast.success(C.copied); else toast.error('Copy did not work here. Hold the link to copy it.'); };
  const copyLinkOnly = async () => { const okd = await copyText(link); if (okd) toast.success(C.linkCopied); else toast.error('Copy did not work here. Try Text it to my team.'); };
  const hid = `pa-t-${f.id}`;
  return (
    <>
    <Tip id={`team-${f.id}`} kind="team" />
    <Card as="section" className="pa-sec pa-team" aria-labelledby={hid} data-block="team-link">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{C.shareTitle}</h2></div>
      <Toggle checked={on} onChange={toggle} label={C.shareOn} description={C.shareLine} disabled={busy === 'toggle'} />
      {on && link && (
        <>
          <div className="pa-team-row"><span className="pa-team-k">{C.shareLink}</span><span className="pa-team-link" data-link="true" title={teamLinkText(link)}>{teamLinkText(link)}</span>
            <Button variant="secondary" size="md" icon="Copy01" onClick={copyLinkOnly} data-action="copy-link" aria-label={`${C.copyOnly} the team link`}>{C.copyOnly}</Button></div>
          {needPin && <div className="pa-team-row">
            <span className="pa-team-k">{C.sharePin}</span>
            <span className="pa-team-pin" aria-live="polite">{show && pin ? pin : <span aria-label={C.pinHidden}>••••</span>}</span>
            <Button variant="ghost" size="sm" icon={show ? 'EyeOff' : 'Eye'} onClick={() => setShow(v => !v)} aria-pressed={show} disabled={!pin && !readOnly}>{show ? C.pinHide : C.pinShow}</Button>
          </div>}
          <div className="pa-team-actions">
            <Button full variant={primary ? 'primary' : 'secondary'} href={ready ? smsHref('', msg) : undefined} onClick={readOnly ? inertTap : undefined} disabled={!ready} icon="MessageCircle01" data-action="text-team">{C.textTeam}</Button>
            <Button full variant="secondary" icon="Copy01" onClick={readOnly ? inertTap : copy} disabled={!ready} data-action="copy-team">{needPin ? C.copyBoth : C.copyLink}</Button>
            {needPin && <Button variant="ghost" onClick={() => setAsk(true)} data-action="new-pin" className="pa-team-newpin">{C.newPin}</Button>}
          </div>
          {needPin && <p className="pa-line">{C.newPinLine}</p>}
        </>
      )}
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} onConfirm={newPin} title={C.newPinAsk} body={C.newPinBody} confirmLabel={C.newPin} icon="RefreshCw01" />
    </Card>
    </>
  );
}

/** Her tasks to tick (26px boxes, task_done, Undo) and what I am on, read only. Exported for the CRM's Portal tasks page, which draws it read only as its live mini preview. */
export function TasksBlock({ b }) {
  const { data, openSheet } = usePortal();
  const [leftNow, setLeftNow] = useState(null); // MyTasks' count, ticks included
  const mine = data?.tasks?.mine || [];
  const rob = data?.tasks?.rob || [];
  /* Empty, it keeps its Add a task (portal asks job), her one way to add on a layout; Rob's preview draws it exactly the same
     (preview exact job), and the sheet's send goes to post, which saves nothing there. */
  const left = leftNow ?? mine.filter(t => !t.done).length;
  const hid = `pa-t-${b.id}`;
  const add = <div className="pa-actions"><Button size="md" variant="secondary" icon="Plus" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button></div>;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="tasks">
      {(mine.length > 0 || !rob.length) && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || C.forYou}</h2>{mine.length > 0 && <span className="pa-row-line pa-num" aria-live="polite">{left} left</span>}</div>
        {b.text && <p className="pa-line pa-pre">{b.text}</p>}
        {mine.length ? <MyTasks list={mine} label={b.title || C.forYou} onLeft={setLeftNow} /> : <p className="pa-line">{T.mineEmpty}</p>}
        {add}
      </>}
      {rob.length > 0 && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={mine.length ? undefined : hid}>{C.working}</h2></div>
        <ul className="pa-list">
          {rob.map(t => { const [word, tone] = STATE_PILL[t.state] || STATE_PILL.next; return <li key={t.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{t.text}</span>{t.addedBy === 'client' && <span className="pa-row-line">{T.youAdded}</span>}</span><Pill tone={tone}>{word}</Pill></li>; })}
        </ul>
        {!mine.length && add}
      </>}
    </Card>
  );
}

/** Each project (preview exact job, contract 8): one project draws the Project tab's own Where we are (the stages as buttons, the
 *  panel with Rob's line and a date only when stamped); with more than one, each is a row that opens to its own stages. A project
 *  with no stages keeps its name, stage and bar. No amounts. */
const projectOfRow = (r) => ({ name: r.name, line: r.line, stages: Array.isArray(r.stages) ? r.stages : [], stage: r.stageId });
const hasStages = (r) => Array.isArray(r?.stages) && r.stages.some(x => x && x.id);
function ProjectsBlock({ b }) {
  const { data } = usePortal();
  const [open, setOpen] = useState(-1);
  const uid = useId();
  const list = data?.projects || [];
  if (!list.length) return null;
  const hid = `pa-p-${b.id}`;
  const plainRow = (p) => <><span className="pa-proj-now"><span>{p.name}</span><span className="pa-row-line">{p.stage}</span></span><ProgressBar value={p.pct} label={`${p.name}: ${p.stage}, ${p.pct} percent`} /></>;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="projects">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || C.projects}</h2></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      {list.length === 1 ? (
        hasStages(list[0]) ? <div className="pa-projone" data-project="0"><StageProgress p={projectOfRow(list[0])} /></div> : <div className="pa-projrow">{plainRow(list[0])}</div>
      ) : (
        <ul className="pa-list">
          {list.map((p, i) => {
            if (!hasStages(p)) return <li key={`${p.name}-${i}`} className="pa-projrow">{plainRow(p)}</li>;
            const isOpen = open === i; const pid = `${uid}-p${i}`;
            return (
              <li key={`${p.name}-${i}`} className="pa-projrow" data-project={i}>
                <button type="button" className="pa-row pa-proj-btn" aria-expanded={isOpen} aria-controls={pid} onClick={() => setOpen(o => (o === i ? -1 : i))}>
                  <span className="pa-row-text"><span className="pa-row-title">{p.name}</span><span className="pa-row-line">{p.stage}</span></span>
                  <Icon icon={isOpen ? 'ChevronUp' : 'ChevronDown'} size="var(--v-icon-sm)" className="pa-chev" aria-hidden="true" />
                </button>
                <ProgressBar value={p.pct} label={`${p.name}: ${p.stage}, ${p.pct} percent`} />
                <div id={pid} className="pa-projone" hidden={!isOpen}>{isOpen && <StageProgress p={projectOfRow(p)} head={false} />}</div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Needs you: a red count, the most urgent with its business and one full width verb, the rest as rows; all caught up when none.
 *  Every open ask and form from every business is here (preview exact, contract 9), each with its business and how much she has
 *  answered. Rob's preview draws every verb and row as she sees them; a tick goes to post, which saves nothing there. */
function NeedsBlock({ b, primary }) {
  const { data, goApp, openSheet, post, toast } = usePortal();
  const [gone, setGone] = useState(() => new Set());
  const items = (data?.account?.needs || []).filter(n => !gone.has(`${n.biz}:${n.id}`));
  const hid = `pa-n-${b.id}`;
  const title = b.title || C.needsYou;
  const hide = (n, on) => setGone(g => { const x = new Set(g); if (on) x.add(`${n.biz}:${n.id}`); else x.delete(`${n.biz}:${n.id}`); return x; });
  const tick = async (n) => {
    hide(n, true);
    const r = await post({ action: 'task_done', biz: n.biz, listId: n.listId, itemId: n.itemId, done: true });
    if (r.preview) { hide(n, false); return; } // nothing was ticked: the row comes back, no second toast, no Undo
    if (!r.ok) { hide(n, false); toast.error('That did not go through. Try again.'); return; }
    toast.undo(C.tickedUndo(n.title), async () => { hide(n, false); await post({ action: 'task_done', biz: n.biz, listId: n.listId, itemId: n.itemId, done: false }); });
  };
  const open = (n) => {
    if (n.kind === 'pay') return openSheet('pay', { invoice: { label: n.label || n.title, amountText: n.amountText, methods: n.methods, due: n.due, short: n.short } });
    /* A form placed on that business's page (inline forms job): its Home (or the tab that holds it), the form scrolled into view. */
    if (n.kind === 'form' && n.blockId) { wantForm(n.ref, n.blockId); return goApp(`/b/${n.biz}${/^[A-Za-z0-9_-]{1,32}$/.test(String(n.tabId || '')) ? `/t/${n.tabId}` : ''}`); }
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
  const when = (n) => (n.kind === 'meeting' ? callTime(n.at) : n.pastDue ? 'Past due' : dueText(n.due));
  const sub = (n) => [n.short, answeredOf(n), when(n)].filter(Boolean).join(', ');
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="needs">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{title}</h2><span className="pa-count" aria-label={`${items.length} waiting`}>{items.length}</span></div>
      {b.text && <p className="pa-line pa-pre">{b.text}</p>}
      <div className="pa-need-top" data-kind={top.kind}>
        <div className="pa-need-head"><BizBadge look={{ initials: top.initials, color: top.color }} size={32} /><span className="pa-row-text"><span className="pa-need-title">{top.title}</span><span className={`pa-row-line${top.pastDue ? ' pa-warn' : ''}`}>{sub(top)}</span></span></div>
        <div className="pa-bp" style={bpStyle(brandPrimary(top.color))}><Button full variant={primary ? 'primary' : 'secondary'} onClick={() => (top.kind === 'task' ? tick(top) : open(top))}>{top.verb}</Button></div>
      </div>
      {rest.length > 0 && (
        <ul className="pa-list">
          {rest.map(n => (
            <li key={`${n.biz}:${n.id}`}>
              <button type="button" className="pa-row" onClick={() => open(n)} data-kind={n.kind} data-ask={n.ask ? 'true' : undefined} aria-label={`${n.title}, ${sub(n)}`}>
                <BizBadge look={{ initials: n.initials, color: n.color }} size={28} />
                <span className="pa-row-text"><span className="pa-row-title">{n.title}</span><span className={`pa-row-line${n.pastDue ? ' pa-warn' : ''}`}>{sub(n)}</span></span>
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
