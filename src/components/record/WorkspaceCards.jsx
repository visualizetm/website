import { Fragment, useState } from 'react';
import { Button, Checkbox, EmptyState, Icon, LogoTile, Pill, ProgressBar, SkeletonBlock, useToast } from '../../ui';
import { relativeTime, fmtWeekdayDateTime } from '../../shared/dates';
import { showcaseStatus, plannerStatus, tasksStatus, conceptsStatus, docsStatus, portalStatus } from '../../lib/workspace';
import { generatePortalPatch, portalHomeOf, portalLinkOf, activityLine, callRequestOf, clearRequestPatch, portalMessagesOf, portalMessageCount } from '../../lib/portal';
import { meetingOfSlot } from '../../lib/meetingGcal';
import PortalSheet from './PortalSheet';
import PortalTour from './PortalTour';
import DocRow from '../docs/DocRow';
import { COPY } from '../../shared/copy';
import { completePatch, taskDueLabel, isOverdue } from '../../lib/taskWrite';
import { safeHref } from '../../lib/safeUrl';
import { onPortalCount } from '../../lib/portalTasks';
import { usePushRel } from '../../shell/nav-history';

/* The workspace (client page workspace redesign, section 2): four cards,
 * one per thing Rob does for a client. Each shows a status line, a tiny
 * visual and one primary action; the whole card opens the full view (one
 * stretched button, the controls inside it sit above). Every number comes
 * from src/lib/workspace.js, the same selectors the menu used, so the card
 * and any other line that names it can never disagree. */

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DIR_STATE = { approved: 'Approved', changes: 'Needs changes', pass: 'Passed', picked: 'Picked', waiting: 'Waiting', reference: 'For reference' };

/* Docs (client docs job, part 1): full width under the four cards (it spans the whole grid at every width), the count, New doc, the three
 * most recently edited rows with the pinned ones first, and All docs. One stretched button per row opens that doc. The count and the rows
 * come from src/lib/workspace.js, the same list the More page and search read. */
function DocsCard({ rec }) {
  const { lead, shell, readOnly } = rec;
  const api = shell?.docsApi;
  if (!api) return null;
  const st = docsStatus(api.docs, lead._id);
  const now = Date.now();
  const newDoc = () => api.newDoc(lead);
  return (
    <section className="rc-ws-card rc-docs" data-ws="docs" aria-label="Docs">
      <div className="rc-docs-head">
        <div className="rc-ws-head"><Icon icon="File02" size={16} className="rc-ws-icon" /><h3 className="rc-ws-title">Docs</h3>{st.count > 0 && <span className="rc-docs-count" aria-label={`${st.count} docs`}>{st.count}</span>}</div>
        {!readOnly && <Button variant="secondary" size="md" icon="Plus" onClick={newDoc} className="rc-docs-new">New doc</Button>}
      </div>
      {api.loading ? (
        <div className="rc-docs-rows" aria-hidden="true">{[0, 1, 2].map(i => <SkeletonBlock key={i} height={56} radius="var(--v-radius-md)" />)}</div>
      ) : api.error ? (
        <div className="rc-docs-err" role="alert"><span>Docs did not load.</span><Button variant="secondary" size="md" onClick={api.reload}>Retry</Button></div>
      ) : st.count === 0 ? (
        <EmptyState size="sm" className="rc-docs-empty" title={COPY.empty['clients.docs'].title} description={COPY.empty['clients.docs'].description} action={readOnly ? undefined : { label: 'New doc', icon: 'Plus', onClick: newDoc }} />
      ) : (
        <>
          <ul className="rc-docs-rows" aria-label="Recent docs">
            {st.rows.map(d => <DocRow key={d._id} doc={d} now={now} onOpen={api.openDoc} />)}
          </ul>
          <div className="rc-docs-foot v-above"><Button variant="secondary" size="md" onClick={() => api.openClientDocs(lead)} className="rc-docs-all rc-ws-btn">{st.more > 0 ? `All docs, ${st.count}` : 'All docs'}</Button></div>
        </>
      )}
    </section>
  );
}

/* Portal (client portal, prompt 1): the one link, its views and last open, the PIN and the documents; the whole card opens the
 * Portal sheet (PortalSheet.jsx), where every control lives. Full width under the four, like Docs. */
/* Portal revamp: a time the client asked for in the app is a row on this card, "<business> asked for <time>", with Book it (the
 * lead PATCH: the meeting through bookMeeting with the slot checked again, the request cleared and the Confirm call task done,
 * one write) and Not this time (the request cleared, the task done). Neither invites anyone; the invite stays the Invite
 * sheet's on the meeting. Their messages sit under it, newest first. */
function PortalAsks({ rec, ctx }) {
  const { lead, readOnly, patch } = rec;
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const req = callRequestOf(lead);
  const msgs = portalMessagesOf(lead, 3);
  const total = portalMessageCount(lead);
  if (!req && !msgs.length) return null;
  const done = () => (req?.taskId && (lead.checklists || []).some(l => (l.items || []).some(t => t.id === req.taskId)) ? completePatch(lead, req.taskId, true, ctx, Date.now()) : {});
  const book = async () => {
    setBusy('book');
    const ok = await patch({ ...done(), meeting: meetingOfSlot(req.start), ...clearRequestPatch(), checkSlot: true });
    setBusy('');
    if (ok) toast.success(`Booked ${fmtWeekdayDateTime(req.start)}. Invite them from the meeting when you are ready.`);
  };
  const decline = async () => { setBusy('no'); const ok = await patch({ ...done(), ...clearRequestPatch() }); setBusy(''); if (ok) toast.info('Cleared. Message them a time that works.'); };
  return (
    <div className="rc-ws-asks v-above">
      {req && (
        <div className="rc-ws-ask" data-ask="call">
          <p className="rc-ws-line rc-ws-ask-line">{lead.business || 'They'} asked for {fmtWeekdayDateTime(req.start)}</p>
          {!readOnly && (
            <div className="rc-ws-ask-actions">
              <Button size="md" icon="CalendarCheck01" onClick={book} loading={busy === 'book'} disabled={!!busy} className="rc-ws-book">Book it</Button>
              <Button size="md" variant="ghost" onClick={decline} loading={busy === 'no'} disabled={!!busy} className="rc-ws-decline">Not this time</Button>
            </div>
          )}
        </div>
      )}
      {msgs.length > 0 && (
        <ul className="rc-ws-msgs" aria-label={`Messages from ${lead.business || 'them'}, newest first`}>
          {msgs.map(m => <li key={m.id} className="rc-ws-msg"><span className="rc-ws-msg-text">{m.text}</span><span className="rc-ws-sub">{relativeTime(m.at)}</span></li>)}
          {total > msgs.length && <li className="rc-ws-sub">{total - msgs.length} more in the portal sheet.</li>}
        </ul>
      )}
    </div>
  );
}

function PortalCard({ rec, ctx }) {
  const { lead, readOnly, patch, shell } = rec;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /* A business linked to another client has no link of its own to make: it is on when that client's is (portalLinkOf), and the sheet says whose app. */
  const own = portalStatus(lead); const linked = !!lead?.portal?.homeId;
  const st = linked ? { ...own, on: !!portalLinkOf(lead, portalHomeOf(lead, shell?.leads)) } : own;
  const generate = async () => { setBusy(true); await patch(generatePortalPatch(lead, false)); setBusy(false); setOpen(true); };
  const label = st.on || linked ? 'Open portal' : 'Set up the portal';
  return (
    <>
      <CardShell id="portal" title="Portal" icon="Grid01" open={() => setOpen(true)} openLabel={label}
        action={<>
          {st.on || readOnly || linked ? <Button variant="secondary" size="md" full onClick={() => setOpen(true)} className="rc-ws-btn">{label}</Button> : <Button variant="secondary" size="md" full onClick={generate} loading={busy} className="rc-ws-btn rc-ws-portal-gen">{COPY.empty['clients.portal'].action}</Button>}
          {/* The portal builder: every portal on this client's account, from blocks (/clients/:id/portal). */}
          {!readOnly && <Button variant="ghost" size="md" full icon="LayoutAlt01" onClick={() => shell?.openPortalBuilder?.(lead)} className="rc-ws-btn rc-ws-edit-portal">Edit portal</Button>}
        </>}>
        <div className="rc-ws-row">
          <Pill tone={st.on ? 'booked' : 'neutral'} label={st.on ? 'Link on' : 'No link'} size="sm" icon={false} variant="soft" />
          {st.on && st.pinned && <Pill tone="progress" label="PIN" size="sm" icon={false} variant="soft" />}
          {st.on && st.sentAt && <Pill tone="neutral" label="Sent" size="sm" icon={false} variant="soft" />}
          {st.on && Number(lead?.portal?.pushDevices) > 0 && <Pill tone="booked" label="Pushes" size="sm" icon="Bell01" variant="soft" className="rc-ws-bell" aria-label="Gets pushes on their phone" />}
        </div>
        <p className="rc-ws-line">{!st.on ? COPY.empty['clients.portal'].title + '.' : st.views ? `${plural(st.views, 'view')}${st.lastViewedAt ? `, last opened ${relativeTime(st.lastViewedAt)}` : ''}.` : st.sentAt ? 'Sent, not opened yet.' : 'Not sent yet.'}</p>
        {st.on && <p className="rc-ws-sub rc-ws-activity">{activityLine(lead)}</p>}
        {st.on && !lead?.portal?.homeId && <PortalTour lead={lead} readOnly={readOnly} shell={shell} />}
        {st.on && <PortalAsks rec={rec} ctx={ctx} />}
        {st.on && <p className="rc-ws-sub">{[st.template ? `${st.template[0].toUpperCase()}${st.template.slice(1)} template` : 'No template', st.off ? `${st.off} of ${st.modules} cards off` : 'every card on Auto', plural(st.documents, 'document')].join(', ')}</p>}
      </CardShell>
      {open && <PortalSheet rec={rec} onClose={() => setOpen(false)} />}
    </>
  );
}

function CardShell({ id, title, icon, open, openLabel, children, action }) {
  return (
    <div className={`rc-ws-card rc-ws-card--${id}`} data-ws={id}>
      <button type="button" className="v-stretch" onClick={open} aria-label={openLabel}>{openLabel}</button>
      <div className="rc-ws-head"><Icon icon={icon} size={16} className="rc-ws-icon" /><span className="rc-ws-title">{title}</span></div>
      <div className="rc-ws-body">{children}</div>
      <div className="rc-ws-foot v-above">{action}</div>
    </div>
  );
}

/* `only` picks cards and their order: the record's columns on a computer (desktop job) spread them out; everywhere else they are one grid. `pics` is
 * their newest posts' pictures, drawn on the Planner card there. */
const ALL_CARDS = ['showcase', 'planner', 'tasks', 'concepts', 'portal', 'docs'];
export default function WorkspaceCards({ rec, only = ALL_CARDS, label = 'Workspace', pics = null }) {
  const { lead, shell, readOnly, patch } = rec;
  const sc = showcaseStatus(lead);
  const pl = plannerStatus(shell?.posts || [], lead);
  const tk = tasksStatus(lead, 2);
  const pushRel = usePushRel();
  /* Portal tasks (inline forms job): a client with a portal has one way into the page that picks what shows on it. */
  const hasPortal = !readOnly && !!(lead?.portal?.token || lead?.portal?.homeId);
  const portalCount = hasPortal ? onPortalCount(lead, shell?.projects || []) : 0;
  const cc = conceptsStatus(shell?.sets || [], lead._id);
  const ctx = { projects: shell?.projects || [], sets: shell?.sets || [] };
  const now = Date.now();
  const openShowcase = () => shell?.openShowcase?.(lead);
  const openPlanner = () => shell?.openPlanner?.(lead);
  const openTasks = () => shell?.openTasks?.(lead);
  const openConcepts = () => shell?.openConcepts?.(lead);
  const plannerLine = pl.total
    ? [pl.inReview ? `${pl.inReview} in review` : '', pl.approved ? `${pl.approved} approved` : '', pl.live ? `${pl.live} live` : ''].filter(Boolean).join(', ') || `${plural(pl.total, 'item')} this month`
    : 'Nothing this month yet';
  const cards = {
    showcase: (
      <CardShell id="showcase" title="Showcase" icon="Image01" open={openShowcase} openLabel="Open showcase"
        action={<Button variant="secondary" size="md" full onClick={openShowcase} className="rc-ws-btn">Open showcase</Button>}>
        <div className="rc-ws-row">
          {lead.showcase?.cover ? <span className="img-fit img-fit--1x1 rc-ws-thumb"><img src={safeHref(lead.showcase.cover)} alt="" width={40} height={40} loading="lazy" decoding="async" /></span>
            : sc.cover && <LogoTile src={safeHref(sc.cover)} name={lead.business} size="sm" />}
          <Pill tone={sc.empty ? 'new' : sc.state === 'published' ? 'booked' : sc.state === 'ready' ? 'progress' : 'neutral'} label={sc.empty ? 'No images yet' : sc.state === 'none' ? 'None yet' : sc.state[0].toUpperCase() + sc.state.slice(1)} size="sm" icon={false} variant={sc.state === 'published' && !sc.empty ? 'solid' : 'soft'} />
        </div>
        <p className="rc-ws-line">{sc.state === 'none' ? 'Nothing built yet.' : sc.empty ? 'Published, no images yet.' : sc.state === 'published' ? `${plural(sc.images, 'image')} on the page.` : `${sc.done} of ${sc.total} filled, ${plural(sc.images, 'image')}.`}</p>
      </CardShell>
    ),
    planner: (
      <CardShell id="planner" title="Planner" icon="Calendar" open={openPlanner} openLabel="Open planner"
        action={<Button variant="secondary" size="md" full onClick={openPlanner} className="rc-ws-btn">Open planner</Button>}>
        <div className="rc-ws-row">
          <Pill tone={pl.enabled ? 'booked' : 'neutral'} label={pl.enabled ? 'Link on' : 'Link off'} size="sm" icon={false} variant="soft" />
          {pl.inReview > 0 && <Pill tone="new" label={`${pl.inReview} in review`} size="sm" icon={false} variant="solid" />}
        </div>
        <p className="rc-ws-line">{plannerLine}</p>
        {pics}
        {pl.total > 0 && <p className="rc-ws-sub">{plural(pl.posts, 'post')}, {plural(pl.ads, 'ad')}</p>}
      </CardShell>
    ),
    tasks: (
      <CardShell id="tasks" title="Tasks" icon="CheckDone01" open={openTasks} openLabel="All tasks"
        action={<Button variant="secondary" size="md" full onClick={openTasks} className="rc-ws-btn">All tasks</Button>}>
        {tk.total
          ? <ProgressBar value={tk.pct} size="sm" tone={tk.done === tk.total ? 'booked' : 'progress'} label={`${tk.done} of ${tk.total} done`} className="rc-ws-bar" />
          : <p className="rc-ws-line">No tasks yet.</p>}
        {tk.next.length > 0 && (
          <div className="rc-ws-tasks v-above">
            {tk.next.map(t => (
              <Checkbox key={t.id} checked={false} disabled={readOnly} className={`rc-ws-task${isOverdue(t, now) ? ' is-overdue' : ''}`}
                onChange={() => patch(completePatch(lead, t.id, true, ctx, now))}
                label={<span className="rc-ws-task-text"><span className="rc-ws-task-title">{t.text}</span>{taskDueLabel(t, now) && <span className="rc-ws-task-due">{taskDueLabel(t, now)}</span>}</span>} />
            ))}
          </div>
        )}
        {hasPortal && (
          <div className="v-above">
            <Button variant="ghost" size="md" icon="Monitor01" onClick={() => pushRel(`/clients/${encodeURIComponent(lead._id)}/portal-tasks`, { selectedId: lead._id })}
              className="rc-ws-portal-tasks" data-row="portal-tasks">{COPY.portalTasks.cardRow(portalCount)}</Button>
          </div>
        )}
      </CardShell>
    ),
    concepts: (
      <CardShell id="concepts" title="Concepts" icon="LayersThree01" open={openConcepts} openLabel={cc.set ? 'Open concepts' : 'Make a concept set'}
        action={<Button variant="secondary" size="md" full onClick={openConcepts} className="rc-ws-btn">{cc.set ? 'Open concepts' : 'Make a concept set'}</Button>}>
        <div className="rc-ws-row">
          {cc.status ? <Pill tone={cc.status.tone} label={cc.status.label} size="sm" icon={false} variant={cc.status.id === 'approved' ? 'solid' : 'soft'} /> : <Pill tone="neutral" label="None yet" size="sm" icon={false} variant="soft" />}
        </div>
        <p className="rc-ws-line">{cc.review ? `${cc.review}.` : cc.set ? `${plural(cc.count, 'set')}, ${plural(cc.items, 'item')} in round ${cc.set.round || 1}.` : 'Nothing to show them yet.'}</p>
        {cc.rows.length > 0 && (
          <ul className="rc-ws-dirs" aria-label="Directions">
            {cc.rows.map(r => <li key={r.id} className={`rc-ws-dir is-${r.state}`}><span className="rc-ws-dir-name">{r.name}</span><span className="rc-ws-dir-state">{DIR_STATE[r.state]}</span></li>)}
          </ul>
        )}
        {cc.set && <p className="rc-ws-sub">{cc.answeredAt ? `Answers sent ${relativeTime(cc.answeredAt)}` : cc.lastViewedAt ? `Viewed ${relativeTime(cc.lastViewedAt)}` : cc.set.status === 'draft' ? 'Not sent yet' : 'Not opened yet'}</p>}
      </CardShell>
    ),
    portal: <PortalCard rec={rec} ctx={ctx} />,
    docs: <DocsCard rec={rec} />,
  };
  return <div className="rc-ws-grid" role="group" aria-label={label}>{only.map(id => <Fragment key={id}>{cards[id]}</Fragment>)}</div>;
}
