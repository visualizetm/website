import LinkSend from '../LinkSend';
import ClientCode from './ClientCode';
import { useEffect, useRef, useState } from 'react';
import Copy01 from '@untitled-ui/icons-react/build/esm/Copy01';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import { Sheet, Button, Row, Stack, Pill, QrCode, SegmentedControl, Input, Select, InlineEdit, Menu, EmptyState, useConfirm, useMediaQuery } from '../../ui';
import { COPY } from '../../shared/copy';
import { relativeTime, fmtDate } from '../../shared/dates';
import { apiFetch } from '../../shared/api';
import { previewPath } from '../../lib/adminPaths';
import { CALENDLY_URL } from '../../marketing/links';
import { activityLine, portalCardsNow, approvalsPatch, approvalsOf, newApproval, resendApproval, portalOf, portalHomeOf, portalLinkOf, generatePortalPatch, portalSentPatch, portalMessage, modulePatch, templatePatch, hoursPatch, documentsPatch, documentsOf, newDocument, moduleRows, DOCUMENT_KINDS, PORTAL_TEMPLATE_OPTIONS, PORTAL_STATE_OPTIONS, portalMessagesOf } from '../../lib/portal';

/* The Portal sheet (client portal, prompt 1): everything about one client's
 * portal link, opened from the workspace's Portal card. The link (copy,
 * open as the client, the QR, regenerate behind a confirm), Send it (the
 * message in my voice, copy, share, mark as sent), the template, one
 * three way control per module with its Auto rule under it, the PIN, the
 * hours line and the documents (label, link, kind; drag to reorder on a
 * desktop, the row menu on a phone; delete with undo). Every write goes
 * through rec.patch with one portal patch from src/lib/portal.js, and the
 * server merges it, so a control never has to resend what it did not
 * touch. Read only hides the controls. */

const copyText = async (toast, text, what) => { try { await navigator.clipboard.writeText(text); toast.success(`${what} copied.`); } catch { toast.error(COPY.error.copy); } };
const opts = (pairs) => pairs.map(([id, label]) => ({ id, label }));

function DocumentsEditor({ lead, patch, toast, readOnly }) {
  const docs = documentsOf(lead);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState('link');
  const [busy, setBusy] = useState(false);
  const drag = useRef(null);
  const [dragging, setDragging] = useState(null);
  const desktop = useMediaQuery('(hover: hover) and (pointer: fine)');
  const save = (next) => patch(documentsPatch(next));
  const move = (i, d) => { const n = [...docs]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; save(n); };
  const drop = (i) => { const from = drag.current; drag.current = null; setDragging(null); if (from == null || from === i) return; const n = [...docs]; const [x] = n.splice(from, 1); n.splice(i, 0, x); save(n); };
  const add = async () => {
    const d = newDocument(label, url, kind);
    if (!d.label || !/^https?:\/\//i.test(d.url)) { toast.error('A label and a link that starts with https.'); return; }
    setBusy(true); const ok = await save([...docs, d]); setBusy(false);
    if (ok) { setLabel(''); setUrl(''); setKind('link'); }
  };
  const remove = (i) => { const gone = docs[i]; save(docs.filter((_, j) => j !== i)); toast.undo(`${gone.label} removed.`, () => save([...documentsOf(lead).slice(0, i), gone, ...documentsOf(lead).slice(i)]), { seconds: 6 }); };
  const edit = (i, set) => save(docs.map((d, j) => (j === i ? { ...d, ...set } : d)));
  return (
    <Stack gap={2} className="ps-docs" data-section="documents">
      {docs.length === 0 && <p className="dt-muted">No documents yet. A link here is a row on their Your documents card.</p>}
      {docs.map((d, i) => (
        <div key={d.id} className={`ps-doc${dragging === i ? ' is-dragging' : ''}`} data-doc={d.id} draggable={desktop && !readOnly} onDragStart={() => { drag.current = i; setDragging(i); }} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(i)} onDragEnd={() => { drag.current = null; setDragging(null); }}>
          <div className="ps-doc-row">
            {readOnly ? <span className="ps-doc-label">{d.label}</span> : <InlineEdit value={d.label} onSave={(v) => edit(i, { label: String(v).trim().slice(0, 120) })} label="Label" className="ps-doc-label" />}
            <Pill tone="neutral" label={(DOCUMENT_KINDS.find(k => k[0] === d.kind) || DOCUMENT_KINDS[4])[1]} size="sm" icon={false} variant="soft" />
            {!readOnly && <Menu label={`${d.label} actions`} items={[
              { id: 'up', label: 'Move up', icon: 'ChevronUp', disabled: i === 0, onSelect: () => move(i, -1) },
              { id: 'down', label: 'Move down', icon: 'ChevronDown', disabled: i === docs.length - 1, onSelect: () => move(i, 1) },
              ...DOCUMENT_KINDS.filter(k => k[0] !== d.kind).map(([id, l]) => ({ id: `kind-${id}`, label: `Mark as ${l}`, onSelect: () => edit(i, { kind: id }) })),
              { id: 'remove', label: 'Remove', icon: 'Trash01', danger: true, onSelect: () => remove(i) },
            ]} />}
          </div>
          {readOnly ? <span className="ps-doc-url lay-truncate">{d.url}</span> : <InlineEdit value={d.url} onSave={(v) => edit(i, { url: String(v).trim().slice(0, 600) })} label="Link" type="url" className="ps-doc-url" />}
        </div>
      ))}
      {!readOnly && (
        <div className="ps-add">
          <Input label="Label" value={label} onChange={(e) => setLabel(e.target.value.slice(0, 120))} placeholder="Brand guide" />
          <Input label="Link" type="url" value={url} onChange={(e) => setUrl(e.target.value.slice(0, 600))} placeholder="https://drive.google.com/..." onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Select label="Kind" value={kind} onChange={(e) => setKind(e.target.value)} options={opts(DOCUMENT_KINDS)} />
          <Button variant="secondary" icon={Plus} onClick={add} loading={busy} className="ps-add-btn">Add</Button>
        </div>
      )}
    </Stack>
  );
}

/* Approvals (prompt 3): what Rob asks the client to sign off on. Add, Resend (pending again, requestedAt now), Delete with undo. */
const APPROVAL_TONE = { pending: 'new', approved: 'booked', changes: 'danger' };
const APPROVAL_LABEL = { pending: 'Waiting', approved: 'Approved', changes: 'Changes' };
function ApprovalsEditor({ lead, patch, toast, readOnly }) {
  const list = approvalsOf(lead);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [back, setBack] = useState('');
  const [busy, setBusy] = useState(false);
  const save = (next) => patch(approvalsPatch(next));
  const add = async () => {
    const a = newApproval(label, url, Date.now(), back);
    if (!a.label) { toast.error('Give it a label.'); return; }
    if ((a.url && !/^https?:\/\//i.test(a.url)) || (a.back && !/^https?:\/\//i.test(a.back))) { toast.error('A link that starts with https.'); return; }
    if (a.back && !a.url) { toast.error('Add the front first, then the back.'); return; }
    setBusy(true); const ok = await save([...list, a]); setBusy(false);
    if (ok) { setLabel(''); setUrl(''); setBack(''); toast.success(`${a.label} is on their portal, waiting on them.`); }
  };
  const resend = async (a) => { const ok = await save(list.map(x => (x.id === a.id ? resendApproval(x) : x))); if (ok) toast.success(`${a.label} is waiting on them again.`); };
  const remove = (a) => { const i = list.findIndex(x => x.id === a.id); save(list.filter(x => x.id !== a.id)); toast.undo(`${a.label} removed.`, () => save([...approvalsOf(lead).slice(0, i), a, ...approvalsOf(lead).slice(i)]), { seconds: 6 }); };
  return (
    <Stack gap={2} className="ps-approvals" data-section="approvals">
      {list.length === 0 && <p className="dt-muted">Nothing waiting on them. An item here is a row on their Approvals card with Approve and Request changes.</p>}
      {list.map(a => (
        <div key={a.id} className="ps-doc" data-approval={a.id}>
          <div className="ps-doc-row">
            <span className="ps-doc-label lay-truncate">{a.label}</span>
            <Pill tone={APPROVAL_TONE[a.status] || 'neutral'} label={APPROVAL_LABEL[a.status] || a.status} size="sm" icon={false} variant={a.status === 'pending' ? 'solid' : 'soft'} />
            {!readOnly && <Menu label={`${a.label} actions`} items={[
              { id: 'resend', label: 'Resend', icon: 'RefreshCw01', onSelect: () => resend(a) },
              { id: 'remove', label: 'Delete', icon: 'Trash01', danger: true, onSelect: () => remove(a) },
            ]} />}
          </div>
          {a.url && <span className="ps-doc-url lay-truncate">{a.url}</span>}
          {a.back && <span className="ps-doc-url lay-truncate">Back: {a.back}</span>}
          {a.note && <span className="ps-doc-url">They said: {a.note}</span>}
          <span className="ps-doc-url">{a.status === 'pending' ? `Asked ${relativeTime(a.requestedAt)}` : `Answered ${relativeTime(a.respondedAt)}`}</span>
        </div>
      ))}
      {!readOnly && (
        <div className="ps-add ps-add--two">
          <Input label="What to approve" value={label} onChange={(e) => setLabel(e.target.value.slice(0, 120))} placeholder="Homepage hero, round two" />
          <Input label="Link (optional)" type="url" value={url} onChange={(e) => setUrl(e.target.value.slice(0, 600))} placeholder="https://... (an image, a doc)" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Input label="Back image (optional)" type="url" value={back} onChange={(e) => setBack(e.target.value.slice(0, 600))} placeholder="https://... the back of a card" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Button variant="secondary" icon={Plus} onClick={add} loading={busy} className="ps-add-approval">Ask</Button>
        </div>
      )}
    </Stack>
  );
}

export default function PortalSheet({ rec, onClose }) {
  const { lead, readOnly, patch, toast, shell } = rec;
  const [confirm, confirmDialog] = useConfirm();
  /* The send message names what is in the portal right now (prompt 3): the cards the registry renders from what the CRM holds, the
   * profile fetched once when the shell does not carry it. Rebuilt on every render, so it is live when the button is tapped. */
  const [profile, setProfile] = useState(() => shell?.profile || null);
  useEffect(() => { if (profile) return undefined; let live = true; apiFetch('/api/admin/settings', { silent: true }).then(r => { if (live && r.ok && r.data?.profile) setProfile(r.data.profile); }); return () => { live = false; }; }, [profile]);
  const cardsNow = portalCardsNow(lead, { projects: shell?.projects || [], posts: shell?.posts || [], sets: shell?.sets || [], profile, meetingLink: CALENDLY_URL });
  const [busy, setBusy] = useState(false);
  const p = portalOf(lead) || {};
  /* A business linked to another client opens in that client's app: the link is theirs and so is the code, and a new link is made from
   * their record. A business hidden from the app is not in it, so its text names nothing it could not show. */
  const linked = !!p.homeId; const home = portalHomeOf(lead, shell?.leads); const hidden = linked && p.shown !== true;
  const homeName = home ? home.showcase?.displayName || home.business || 'the client it is linked to' : 'the client it is linked to';
  const account = linked ? home : lead;
  const url = portalLinkOf(lead, home);
  const message = portalMessage(lead, hidden ? null : cardsNow, url);
  const preview = !linked ? previewPath('portal', lead._id) : hidden ? '' : `${previewPath('portal', p.homeId)}?biz=${encodeURIComponent(String(lead._id))}`;
  const rows = moduleRows(lead);
  const generate = async (regenerate = false) => {
    setBusy(true);
    const ok = await patch(generatePortalPatch(lead, regenerate));
    setBusy(false);
    if (ok) toast.success(regenerate ? 'New link made. The old one is dead.' : 'Portal link ready.');
    return ok;
  };
  const regenerate = async () => {
    if (!(await confirm({ title: 'Make a new link?', body: 'The old link and the old QR stop working the moment the new one exists; anyone who opens them sees the expired page. Phones already signed in with their code stay signed in.', danger: true, confirmLabel: 'Regenerate' }))) return;
    await generate(true);
  };
  /* Sent is stamped by Text it or Share (LinkSend), no manual sent tap. */
  const markSent = async (via) => { const ok = await patch(portalSentPatch(lead, Date.now(), via)); if (ok) toast.success('Marked sent.'); };
  const slug = lead.showcase?.slug || String(lead.business || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <Sheet open onClose={onClose} title="Portal" description={lead.business} tall className="ps-sheet" label="Portal">
      {!url && linked ? (
        <EmptyState size="sm" icon="Grid01" title={COPY.empty['clients.portal'].title} description={`This business opens in the app of ${homeName}, and they have no portal link yet. Generate it on their record.`} />
      ) : !url ? (
        <EmptyState size="sm" icon="Grid01" title={COPY.empty['clients.portal'].title} description={COPY.empty['clients.portal'].description} action={readOnly ? undefined : { label: COPY.empty['clients.portal'].action, onClick: () => generate(false), loading: busy }} />
      ) : (
        <Stack gap={4}>
          <Stack gap={2} data-section="link">
            <p className="pb-card-h">The link</p>
            {linked && <p className="dt-muted ps-linked">{hidden ? `This business is hidden from the app of ${homeName}, so the link opens their app. Show it under Business details in the portal builder.` : `Opens this business in the app of ${homeName}, with their code.`}</p>}
            <Row gap={2} align="center" wrap={false}><span className="ps-url lay-truncate">{url}</span><Button variant="secondary" size="md" icon={Copy01} onClick={() => copyText(toast, url, 'Link')} className="ps-copy" aria-label="Copy the portal link">Copy</Button></Row>
            <Row gap={3} align="start" wrap>
              <QrCode value={url} size={160} icon label={`QR code for ${lead.business}'s portal`} downloadName={`${slug}-portal-qr`} />
              <Stack gap={2} className="ps-side">
                <p className="dt-muted ps-stats">{Number(p.views) || 0} view{Number(p.views) === 1 ? '' : 's'}{p.lastViewedAt ? `, last opened ${relativeTime(p.lastViewedAt)}` : ', not opened yet'}.</p>
                <p className="dt-muted ps-stats ps-activity">{activityLine(lead)}</p>
                {p.sentAt ? <Pill tone="booked" label={`Sent ${fmtDate(p.sentAt)}`} size="sm" icon={false} /> : <Pill tone="neutral" label="Not sent yet" size="sm" icon={false} />}
                <Row gap={2} wrap>
                  {preview && <Button variant="secondary" size="md" icon="LinkExternal01" href={preview} target="_blank" rel="noopener noreferrer" className="ps-open">Preview as the client</Button>}
                  {!readOnly && !linked && <Button variant="ghost" size="md" icon="RefreshCw01" onClick={regenerate} loading={busy} className="ps-regen">Regenerate</Button>}
                </Row>
              </Stack>
            </Row>
          </Stack>
          {portalMessagesOf(lead, 50).length > 0 && (
            <Stack gap={2} data-section="messages">
              <p className="pb-card-h">Their messages</p>
              <ul className="rc-ws-msgs" aria-label="Their messages, newest first">
                {portalMessagesOf(lead, 50).map(m => <li key={m.id} className="rc-ws-msg"><span className="rc-ws-msg-text">{m.text}</span><span className="rc-ws-sub">{relativeTime(m.at)}</span></li>)}
              </ul>
            </Stack>
          )}
          <Stack gap={2} data-section="send">
            <p className="pb-card-h">Send it</p>
            <p className="ps-msg">{message}</p>
            <LinkSend lead={lead} message={message} url={url} title="Your client portal" templateId="kickoff" sentAt={p.sentAt} sentVia={p.sentVia} onSent={markSent} readOnly={readOnly} />
          </Stack>
          <Stack gap={2} data-section="template">
            <p className="pb-card-h">Template</p>
            <p className="dt-muted">Sets every card below to the template's defaults; change any card after.</p>
            {readOnly ? <p className="rc-ws-line">{p.template ? `${p.template[0].toUpperCase()}${p.template.slice(1)}` : 'None'}</p>
              : <SegmentedControl label="Template" size="sm" full options={opts(PORTAL_TEMPLATE_OPTIONS)} value={p.template || ''} onChange={(id) => patch(templatePatch(id))} className="ps-template" />}
          </Stack>
          <Stack gap={0} data-section="modules">
            <p className="pb-card-h">Cards</p>
            <p className="dt-muted">Off never shows. On shows when there is something to show. Auto is the same as On today; home is always on.</p>
            {rows.map(r => (
              <div key={r.id} className="ps-mod" data-module={r.id}>
                <div className="ps-mod-head">
                  <span className="ps-mod-title">{r.title}</span>
                  {readOnly ? <Pill tone="neutral" label={r.state[0].toUpperCase() + r.state.slice(1)} size="sm" icon={false} variant="soft" />
                    : <SegmentedControl label={`${r.title} state`} size="sm" options={opts(PORTAL_STATE_OPTIONS)} value={r.state} onChange={(id) => patch(modulePatch(r.id, id))} className="ps-mod-ctl" />}
                </div>
                <p className="ps-mod-auto">{r.auto}</p>
              </div>
            ))}
          </Stack>
          {/* The client app: the client's own code, its lock and Reset code (one block, shared with the planner's Their link card). */}
          <ClientCode lead={account} readOnly={readOnly} onReset={(status) => shell?.leadOps?.applyLocal?.(account._id, { portal: { ...(account.portal || {}), code: status } })} />
          <Stack gap={2} data-section="hours">
            <p className="pb-card-h">Hours on their card</p>
            {readOnly ? <p className="rc-ws-line">{p.hours || 'From Settings'}</p> : <InlineEdit value={p.hours || ''} onSave={(v) => patch(hoursPatch(v))} placeholder="Leave empty for the hours in Settings" label="Hours on their card" className="ps-hours" />}
          </Stack>
          <Stack gap={2} data-section="approvals-section">
            <p className="pb-card-h">Approvals</p>
            <ApprovalsEditor lead={lead} patch={patch} toast={toast} readOnly={readOnly} />
          </Stack>
          <Stack gap={2} data-section="documents">
            <p className="pb-card-h">Documents</p>
            <DocumentsEditor lead={lead} patch={patch} toast={toast} readOnly={readOnly} />
          </Stack>
        </Stack>
      )}
      {confirmDialog}
    </Sheet>
  );
}
