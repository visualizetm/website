import { useEffect, useId, useState } from 'react';
import { Button, Card, Icon, ProgressBar, Pill, Toggle, ConfirmDialog } from '../../ui';
import { smsHref } from '../../lib/linkSend';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { teamLinkText, blockSpan, callNext } from '../../lib/portalApp';
import { TAB_ICON_GLYPH, tipKeyOf } from '../../shared/portalBlocks';
import { usePortal, OverrideCtx, BizBadge, EmptyLine, copyText } from './parts';
import { MyTasks } from './Tasks';
import Project, { StageProgress } from './Project';
import Money from './Money';
import Files from './Files';
import NextThing, { useOpenNeed } from './NextThing';
import { CallCard, callDraws, callWants, ApprovalsCard, ROW_CARDS, RowCard, rowDraws } from './BuiltCards';
import { pageBlocks, frameNeeds, listTasks, isNextBlock, isCallBlock } from './blockRule';
import Tip, { usePageTip, useDid } from './Tip';
import { tipDone } from './tipRule';
import InlineForm from '../forms/InlineForm';

/* A page Rob built from blocks (portal builder job, docs/PORTAL-DESIGN.md "The builder"; portal next, docs/portal-approved/SPEC.md
 * section 7): All businesses, and a business portal drawn from a layout. Blocks only draw what the door read; nothing here decides
 * what they may see. An empty live block draws nothing (Rob's builder says "Empty right now" on its row).
 *
 *   heading, text, divider, picture, button     Rob's words, links and one tap actions
 *   card                                        one module: the next call, a row that opens its own screen, or its card from Project,
 *                                               Money or Files (`only`), with Rob's title and words over it
 *   form, tasks, projects                       a form as one row that opens in its place, their own list, each project
 *   needs, businesses                           the next thing, and on All businesses a card per business
 *
 * His first tab leads with the next thing, drawn once: above his blocks, or where he put his own Needs you (blockRule.js). While it
 * has the filled button, every other block's buttons are quiet ones. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;
const B = COPY.clientApp.built;
const CARD_SCREEN = { progress: Project, revisions: Project, site_changes: Project, pay: Money, invoices: Money, plan: Money, retainer: Money, files: Files, brand_kit: Files, documents: Files };
const STATE_PILL = { next: ['Up next', 'neutral'], progress: ['In progress', 'progress'], done: ['Done', 'booked'] };
/* Preview exact job: the Steps block's state for a tapped step (client copy, Rob as I). */
const STEP_STATE = { done: 'Done', now: 'Happening now', next: 'Coming up' };

/** The tab bar's tabs for a layout: the first at the root, the rest at /t/:id, each with its icon. */
export const layoutTabs = (layout) => (layout?.tabs || []).map((t, i) => ({ id: t.id, label: t.name, icon: TAB_ICON_GLYPH[t.icon] || 'Home02', path: i === 0 ? '/' : `/t/${t.id}` }));

/* ── The page ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const formOf = (b, data) => (data?.forms || []).find(x => x.id === b.ref);
const canPay = (byId) => !!(byId.pay && !byId.pay.locked);

/** The one approval a button of his opens: the first in the list, else the first on the card. */
const nextApproval = ({ needs, byId }) => (needs || []).find(n => n.kind === 'approval')
  || (byId.approvals?.items || []).filter(a => a.status === 'pending').map(a => ({ kind: 'approval', ref: a.id }))[0] || null;

/** Whether a button block draws at all: ButtonBlock's own conditions. */
function buttonDraws(b, ctx) {
  const { byId, data } = ctx;
  switch (b.action) {
    case 'calendly': return !!(safeHref(b.url) || safeHref(byId.book?.url) || byId.book?.live);
    case 'link': return !!safeHref(b.url);
    case 'form': case 'message': case 'upload': return true;
    case 'pay': return canPay(byId);
    case 'call': case 'text': return !!(b.ref || byId.contact?.sms);
    case 'request': return !!byId.book?.live;
    case 'review': return !!byId.review;
    case 'approve': return !!nextApproval(ctx);
    case 'business': return (data?.account?.businesses || []).some(x => x.id === b.ref);
    default: return false;
  }
}
/** Whether a block has anything to show right now. A heading or a line alone is not something to show. */
function blockDraws(b, ctx) {
  const { byId, data } = ctx;
  if (isNextBlock(b) || b.type === 'tasks') return true;
  if (b.type === 'button') return buttonDraws(b, ctx);
  if (b.type === 'form') return !!formOf(b, data);
  if (b.type === 'projects') return (data?.projects || []).length > 0;
  if (b.type === 'businesses') return (data?.account?.businesses || []).length > 0;
  if (b.type !== 'card') return b.type === 'steps' || b.type === 'picture' || b.type === 'text';
  if (isCallBlock(b)) return callDraws(byId);
  if (b.ref === 'approvals') return !!nextApproval({ byId });
  return ROW_CARDS.includes(b.ref) ? rowDraws(b.ref, byId) : !!byId[b.ref];
}
/** Whether a block would draw a filled button right now. A closed form draws none, so it asks only with Rob's Start open on. */
function wantsPrimary(b, ctx) {
  if (b.type === 'form') { const f = formOf(b, ctx.data); return !!f && b.startOpen === true && (isCollected(f) || f.state !== 'sent'); }
  if (b.type === 'button') return buttonDraws(b, ctx);
  if (b.type !== 'card') return false;
  if (isCallBlock(b)) return callWants(ctx.byId);
  return (b.ref === 'pay' || b.ref === 'invoices') && canPay(ctx.byId);
}

/* 16 between his cards, and from a tip to its card, at every width (the approved 6a and 6c). */
const GAP = { gap: 'var(--v-space-4)' };

export default function Blocks({ blocks: all = [] }) {
  const ctx = usePortal();
  const { data, byId, needs } = ctx;
  const { did } = useDid();
  /* His first tab is Home. It is told by the tab's own list, so the frame passes nothing new. */
  const layout = data?.account ? data.main?.layout : data?.layout;
  const { lead, blocks } = pageBlocks(all, { first: layout?.tabs?.[0]?.blocks === all, booked: !!byId.meetings?.at, callCard: callDraws(byId) });
  /* One filled button on a screen: the next thing's while there is one, else the first block in his order that would fill one, else
     the first form they can still open. Message Rob (the round button, the side menu) is chrome and stays red. */
  const next = lead || blocks.some(isNextBlock);
  const live = next ? callNext(byId.meetings, Date.now()) : null;
  const taken = next && (live ? !!live.join : (needs || []).length > 0);
  const owner = taken ? '' : (blocks.find(b => wantsPrimary(b, ctx)) || blocks.find(b => b.type === 'form' && formOf(b, data) && formOf(b, data).state !== 'sent'))?.id || '';
  /* One tip on the page (tipRule.js), above the block it is about and in that block's own grid item, so the two come and go together. */
  const tips = blocks.map(b => tipOf(b, { data, byId, did })).filter(Boolean);
  const tipAt = usePageTip(tips);
  const tip = tips.find(t => t.id === tipAt) || null;
  const empty = !lead && !blocks.some(b => blockDraws(b, ctx));
  /* The grid (portal revamp 2): one item per block in Rob's order, each spanning what its type sets (blockSpan: 1, 2 or 3 of the
     three columns a computer draws; a phone is one column). A block that draws nothing leaves no wrapper behind (.pa-gi's :empty
     rule), so Rob's preview is exactly what they see. */
  return (
    <div className="pa-stack pa-grid" data-blocks="true" style={GAP}>
      {lead && <div className="pa-gi" data-span={blockSpan({ type: 'needs' })} data-type="next"><NextThing items={frameNeeds(needs, blocks, data?.forms)} /></div>}
      {blocks.map(b => (
        <div key={b.id} className="pa-gi" data-span={blockSpan(b)} data-type={b.type} style={GAP}>
          {tip && tip.id === b.id && <Tip id={tip.id} kind={tip.kind} text={tip.text} done={tip.done} />}
          <Block b={b} primary={b.id === owner} />
        </div>
      ))}
      {empty && <div className="pa-gi" data-span="3"><Card className="pa-sec" data-tab-empty="true"><EmptyLine icon="LayersThree01" line={B.emptyPage} /></Card></div>}
    </div>
  );
}

/** A block's tip as a candidate for the page's one place: Rob's own words or its stock kind, and whether they have done it already.
 *  A live card or a form with nothing to draw has none, so a tip never stands alone. */
function tipOf(b, { data, byId, did }) {
  if (b.type === 'card' && !byId?.[b.ref]) return null;
  const form = b.type === 'form' ? formOf(b, data) : null;
  if (b.type === 'form' && !form) return null;
  const kind = tipKeyOf(b, { ask: form?.kind === 'ask' });
  if (!kind && !b.tip) return null;
  return { id: b.id, kind, text: b.tip || '', own: !!b.tip, done: tipDone(kind, { form, byId, tasks: data?.tasks, did: did(kind) }) };
}

function Block({ b, primary }) {
  const { needs } = usePortal();
  if (b.type === 'heading') return <h2 className="pa-bh" data-block={b.type}>{b.title}</h2>;
  if (b.type === 'text') return <p className="pa-btext pa-pre" data-block={b.type}>{b.text}</p>;
  if (b.type === 'divider') return <hr className="pa-div" data-block={b.type} />;
  if (b.type === 'picture') { const src = safeHref(b.url); return src ? <figure className="pa-pic" data-block={b.type}><img src={src} alt={b.title || ''} loading="lazy" decoding="async" />{b.title && <figcaption className="pa-row-line">{b.title}</figcaption>}</figure> : null; }
  if (b.type === 'steps') return <StepsBlock b={b} />;
  if (b.type === 'button') return <ButtonBlock b={b} primary={primary} />;
  /* His own Needs you is the next thing, in his place, with his title and words over it (decision 49). */
  if (isNextBlock(b)) return <OverrideCtx.Provider value={{ ref: 'needs_you', title: b.title, text: b.text, primary: true }}><div className="pa-cardblock" data-block={b.type} data-ref={b.ref || undefined}><NextThing items={needs} /></div></OverrideCtx.Provider>;
  if (b.type === 'card') return <CardBlock b={b} primary={primary} />;
  if (b.type === 'form') return <FormBlock b={b} primary={primary} />;
  if (b.type === 'tasks') return <TasksBlock b={b} />;
  if (b.type === 'projects') return <ProjectsBlock b={b} />;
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
  const { mark } = useDid();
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
            <button type="button" className="pa-step-hit" data-step={i} aria-label={st} aria-describedby={`${panelId}-s${i}`} aria-expanded={i === shown} aria-controls={panelId} onClick={() => { mark('steps'); setOpen(o => (o === i ? -1 : i)); }}>
              <span className="pa-step-seg" aria-hidden="true" />
            </button>
            <span id={`${panelId}-s${i}`} hidden>{STEP_STATE[stateOf(i)]}</span>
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

/** One tap. Each action opens what the door already gave them, on its own screen or sheet; with nothing behind it the button does
 *  not draw. A page Rob built has no Project, Money, Files or You of the frame's to land on, so none of these goes to one. */
function ButtonBlock({ b, primary }) {
  const ctx = usePortal();
  const { byId, data, go, goApp, openSheet } = ctx;
  const open = useOpenNeed();
  if (!buttonDraws(b, ctx)) return null;
  const phone = b.ref || String(byId.contact?.sms || '').replace(/^sms:/, '');
  const look = { full: true, variant: primary ? 'primary' : 'secondary', 'data-block': 'button', 'data-action': b.action };
  const out = (href, icon = 'LinkExternal01') => <Button {...look} href={href} target="_blank" rel="noreferrer" iconEnd={icon}>{b.label}</Button>;
  const tap = (fn, icon) => <Button {...look} icon={icon} onClick={fn}>{b.label}</Button>;
  switch (b.action) {
    case 'calendly': { const cal = safeHref(b.url) || safeHref(byId.book?.url); return cal ? out(cal, 'Calendar') : tap(() => go('/call'), 'Calendar'); }
    case 'request': return tap(() => go('/call'), 'Calendar');
    case 'link': return out(safeHref(b.url));
    case 'form': return tap(() => go(`/${formOf(b, data)?.kind === 'ask' ? 'ask' : 'forms'}/${b.ref}`), 'ClipboardCheck');
    case 'pay': return tap(() => openSheet('pay'), 'CreditCard01');
    case 'message': return tap(() => openSheet('message'), 'MessageCircle01');
    case 'upload': return tap(() => openSheet('message', { text: C.fileAsk }), 'Upload01');
    case 'call': return <Button {...look} href={`tel:${phone}`} icon="Phone">{b.label}</Button>;
    case 'text': return <Button {...look} href={`sms:${phone}`} icon="MessageCircle01">{b.label}</Button>;
    case 'review': return tap(() => go('/review'), 'Star01');
    case 'approve': return tap(() => open(nextApproval(ctx)), 'Check');
    case 'business': return tap(() => goApp(`/b/${b.ref}`), 'ChevronRight');
    default: return null;
  }
}

/** One module's card with Rob's title and words over it: the next call, what waits for their OK, the row that opens its own screen,
 *  or the card from the page it lives on. */
function CardBlock({ b, primary }) {
  const Screen = CARD_SCREEN[b.ref];
  const card = isCallBlock(b) ? <CallCard b={b} primary={primary} />
    : b.ref === 'approvals' ? <ApprovalsCard b={b} />
      : ROW_CARDS.includes(b.ref) ? <RowCard b={b} />
        : Screen ? <Screen only={[b.ref]} /> : null;
  return card && <OverrideCtx.Provider value={{ ref: b.ref, title: b.title, text: b.text, primary }}><div className="pa-cardblock" data-block="card" data-ref={b.ref}>{card}</div></OverrideCtx.Provider>;
}

/** A form as one row that opens in its place (InlineForm: the form screen's own fields and autosave). A collect form that gathers
 *  more than one entry (Testimonials) opens on Add yours, and under it, while it is open, what is collected and, while Rob lets them
 *  manage it, the team link (decision 51). */
const isCollected = (f) => !!(f?.collect && f.collected && (f.share || f.collected.team > 0 || f.repeat));
function FormBlock({ b, primary }) {
  const { data } = usePortal();
  const f = formOf(b, data);
  if (!f) return null;
  if (!isCollected(f)) return <InlineForm b={b} f={f} primary={primary && f.state !== 'sent'} />;
  return (
    <InlineForm b={b} f={f} entry primary={primary && !f.share?.on}
      after={<><CollectedCard b={b} f={f} />{f.share && f.share.shareable !== false && <TeamLinkCard f={f} primary={primary} />}</>} />
  );
}

const initialsFromName = (n) => String(n || '').split(/[\s.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
/** What is collected: the count, how many came from their team, and the newest rows. */
function CollectedCard({ b, f }) {
  const c = f.collected;
  const hid = `pa-c-${b.id}`;
  return (
    <Card as="section" className="pa-sec pa-collected" aria-labelledby={hid} data-block="form" data-collect="true">
      <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || f.title}</h2></div>
      <div className="pa-collected-n"><span className="pa-cnum" data-count={c.count}>{c.count}</span><span className="pa-row-line">{c.team > 0 ? C.fromTeam(c.team) : C.collected}</span></div>
      {c.rows.length ? (
        <ul className="pa-list pa-quotes">
          {c.rows.slice(0, 5).map(r => (
            <li key={r.id} className="pa-quote">
              <span className="pa-quote-i" aria-hidden="true">{initialsFromName(r.name || r.from)}</span>
              <span className="pa-row-text">{r.quote ? <span className="pa-quote-text">{r.quote}</span> : <span className="pa-row-title">{r.name}</span>}<span className="pa-row-line">{[r.name, r.from ? C.fromWho(r.from) : C.fromYou].filter(Boolean).join(', ')}</span></span>
            </li>
          ))}
        </ul>
      ) : <p className="pa-line">{C.collectedNone}</p>}
    </Card>
  );
}

/** Let your team add some: the switch, the link, the PIN behind Show, Text it to my team (an sms: link, opened only by her tap),
 *  Copy link and PIN, New PIN behind a confirm. Her writes are share_toggle, share_pin_new and share_view_pin. Rob's preview
 *  draws every control as she sees it (preview exact job); it never reads the PIN (share_view_pin is hers alone), so the PIN
 *  stays dots and Show stays off, and a switch or New PIN goes to post, which only says what would have happened. */
function TeamLinkCard({ f, primary }) {
  const { post, toast, readOnly, data, inert } = usePortal();
  const { did, mark } = useDid();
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
  const inertTap = (e) => { if (!readOnly) { mark('team'); return; } e.preventDefault(); inert?.('send'); };
  const copy = async () => { const okd = await copyText(msg); if (okd) { mark('team'); toast.success(C.copied); } else toast.error('Copy did not work here. Hold the link to copy it.'); };
  const copyLinkOnly = async () => { const okd = await copyText(link); if (okd) { mark('team'); toast.success(C.linkCopied); } else toast.error('Copy did not work here. Try Text it to my team.'); };
  const hid = `pa-t-${f.id}`;
  return (
    <>
    <Tip id={`team-${f.id}`} kind="team" done={did('team')} />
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
            <Button full variant={primary ? 'primary' : 'secondary'} href={ready ? smsHref('', msg) : undefined} onClick={inertTap} disabled={!ready} icon="MessageCircle01" data-action="text-team">{C.textTeam}</Button>
            <Button full variant="secondary" icon="Copy01" onClick={readOnly ? inertTap : copy} disabled={!ready} data-action="copy-team">{needPin ? C.copyBoth : C.copyLink}</Button>
            {needPin && <Button variant="ghost" onClick={() => setAsk(true)} data-action="new-pin" className="pa-team-newpin">{C.newPin}</Button>}
          </div>
          {needPin && <p className="pa-line">{C.newPinLine}</p>}
        </>
      )}
      <ConfirmDialog className="pa-dialog" open={ask} onClose={() => setAsk(false)} onConfirm={newPin} title={C.newPinAsk} body={C.newPinBody} confirmLabel={C.newPin} icon="RefreshCw01" />
    </Card>
    </>
  );
}

/** Their own list (a real checkbox each, task_done, Undo) and what I am on, read only. A task of mine that still waits on them is the
 *  next thing or a row in Needs you, so it is not in this list too. Exported for the CRM's Portal tasks page, which draws it read
 *  only as its live mini preview, with every task in it. */
export function TasksBlock({ b }) {
  const { data, needs, openSheet } = usePortal();
  const [leftNow, setLeftNow] = useState(null); // MyTasks' count, ticks included
  const mine = listTasks(data?.tasks?.mine, needs);
  const rob = data?.tasks?.rob || [];
  /* Empty, it keeps its Add a task (portal asks job), their one way to add on a page Rob built; Rob's preview draws it exactly the
     same (preview exact job), and the sheet's send goes to post, which saves nothing there. */
  const left = leftNow ?? mine.filter(t => !t.done).length;
  const hid = `pa-t-${b.id}`;
  const add = <div className="pa-actions"><Button size="md" variant="secondary" icon="Plus" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button></div>;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="tasks">
      {(mine.length > 0 || !rob.length) && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || B.tasks}</h2>{mine.length > 0 && <span className="pa-row-line pa-num" aria-live="polite">{B.tasksLeft(left)}</span>}</div>
        {b.text && <p className="pa-line pa-pre">{b.text}</p>}
        {mine.length ? <MyTasks list={mine} label={b.title || B.tasks} onLeft={setLeftNow} /> : <p className="pa-line">{T.mineEmpty}</p>}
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
  const { mark } = useDid();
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
                <button type="button" className="pa-row pa-proj-btn" aria-expanded={isOpen} aria-controls={pid} onClick={() => { mark('steps'); setOpen(o => (o === i ? -1 : i)); }}>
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

/** A card per business: its badge, its name, where it stands (what Rob typed, else its project and the step it is on), and what waits
 *  there in words. The whole card is the one control. Three across on a computer. */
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
          const pill = C.bizNeeds(x.needsCount);
          const line = x.look.status || (x.project?.label ? B.bizStep(x.project.name, x.project.label) : '');
          return (
            <li key={x.id}>
              <Card className="pa-biz" data-biz={x.id}>
                <button type="button" className="pa-biz-btn v-stretch" onClick={() => goApp(`/b/${x.id}`)} aria-label={B.bizOpen(x.look.short)} aria-describedby={`${hid}-${x.id}`} />
                <BizBadge look={x.look} size={40} />
                <span className="pa-arrow-dot pa-biz-go" aria-hidden="true"><Icon icon="ArrowRight" size={18} /></span>
                <span className="pa-row-text"><span className="pa-biz-title">{x.look.short}</span>{line && <span className="pa-row-line">{line}</span>}</span>
                <span className={`pa-bizpill ${x.needsCount > 0 ? 'is-needs' : 'is-set'}`} id={`${hid}-${x.id}`}>{pill}</span>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
