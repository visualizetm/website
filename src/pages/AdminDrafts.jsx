import { useMemo, useState } from 'react';
import { PageShell, ScrollArea, Section, Stack, Row, Card, ListBar, FilterSheet, Pill, IconTile, ListRow, EmptyState, NoResults, ErrorState, Stagger, QuickLook, useMediaQuery } from '../ui';
import { COPY } from '../shared/copy';
import { isTest } from '../lib/testClient';
import TestTag from '../components/TestTag';
import { fmtDateTime } from '../shared/dates';
import { useShell, useTopBar } from '../shell/ShellContext';
import { templateName, statusOf } from '../lib/compose';
import DraftLook, { DraftActions, draftLookStyles } from '../components/work/DraftLook';
import { PaneRow, PaneRowsSkeleton, paneListStyles } from '../components/work/PaneList';
import usePick from '../components/work/usePick';
import { DRAFT_CHIPS, filterDrafts, whyLine, firstLines, recipientOf, waiting } from '../lib/sendTimes';

/* Drafts (email safety, prompt 1 of 3), /drafts: every email and text written for Rob that has not gone, newest due first. One
 * segment (All, Email, Text, each with its count); what went in the last thirty days is Sent, behind Filter. Rows only (Less
 * Clutter): who it goes to, the subject, two lines and why it exists, no button on a row. The whole row is one control and it
 * opens the send sheet (src/components/email/SendSheet.jsx), where preview, edit, Later, Open in Mail and Send now live: nothing
 * leaves from this list, only from the sheet, after he read it. The list is the shell's (AdminApp loads /api/admin/email/drafts
 * once and after every change), so Home's Drafts row agrees with it.
 * From 1024px the picked draft reads beside the list (src/components/work/DraftLook.jsx): To, Subject, the words and the same buttons,
 * and every one of them opens the send sheet, so what leaves still leaves from there only. */
const SEGS = [{ id: 'all', label: 'All' }, { id: 'email', label: 'Email' }, { id: 'text', label: 'Text' }];
export default function AdminDrafts({ drafts, loading = false, error = false, onRetry, leads = [] }) {
  const shell = useShell();
  const phone = useMediaQuery('(max-width: 767px)');
  useTopBar(null);
  const [chip, setChip] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const n = (id) => filterDrafts(drafts || [], id).length;
  const rows = useMemo(() => filterDrafts(drafts || [], chip), [drafts, chip]);
  const { pane, current, curId, isOn, pick } = usePick(rows, { ready: !!drafts, total: (drafts || []).length, view: chip });
  const leadOf = (id) => leads.find(l => String(l._id) === String(id)) || null;
  const openSheet = (row, opts) => shell?.openSendSheet?.(row, opts);
  const count = (drafts || []).filter(waiting).length;
  const E = COPY.empty.drafts;
  let body;
  if (error && !drafts) body = <Card><ErrorState title="Drafts did not load" description="Nothing was lost. Try again." onRetry={onRetry} /></Card>;
  else if (loading && !drafts) body = pane ? <PaneRowsSkeleton rows={4} logo /> : <Stack gap={2} aria-busy="true">{[1, 2, 3].map(i => <ListRow.Skeleton key={i} />)}</Stack>;
  else if (!(drafts || []).length) body = <EmptyState icon="Mail01" title={E.title} description={E.description} action={{ label: E.action, onClick: () => shell?.go?.('leads') }} />;
  else if (!rows.length) body = <NoResults noun={chip === 'sent' ? 'sent emails' : chip === 'text' ? 'texts' : 'emails'} filters={[DRAFT_CHIPS.find(c => c.id === chip)?.label || chip]} onClear={() => setChip('all')} />;
  else if (pane) body = (
    <ul className="wp-list dr-rows">
      {rows.map(r => {
        const st = statusOf(r.status); const isText = r.channel === 'text'; const who = leadOf(r.recordId)?.business || 'A record';
        const title = isText ? `Text ${who}` : (r.subject || templateName(r.templateId));
        return (
          <PaneRow key={r._id} id={String(r._id)} name={title} label={`Read ${title}, to ${recipientOf(r)}`} on={isOn(r)} onPick={pick} className={isText ? 'is-text' : ''}
            logo={<IconTile icon={isText ? 'MessageCircle01' : 'Mail01'} tone={r.status === 'failed' ? 'danger' : waiting(r) ? 'progress' : 'neutral'} size="sm" />}
            sub={`${isTest(leadOf(r.recordId) || r) ? `${COPY.testClient.tag}, ` : ''}${isText ? recipientOf(r) : who}`} end={<Pill tone={st.tone} label={st.label} size="sm" icon={false} />} />
        );
      })}
    </ul>
  );
  else body = (
    <Stagger className="dr-rows" cap={6}>
      {rows.map(r => {
        const l = leadOf(r.recordId); const st = statusOf(r.status); const isText = r.channel === 'text'; const open = waiting(r);
        const who = l?.business || 'A record';
        const title = isText ? `Text ${who}` : (r.subject || templateName(r.templateId));
        return (
          <div key={r._id} data-row-id={r._id} className={`dr-row${isText ? ' is-text' : ''}`}>
            <button type="button" className="v-stretch" onClick={() => openSheet(r)} aria-label={`Open ${title}, to ${recipientOf(r)}`}>{title}</button>
            <Row gap={3} align="start" wrap={false} style={{ minWidth: 0 }}>
              <IconTile icon={isText ? 'MessageCircle01' : 'Mail01'} tone={r.status === 'failed' ? 'danger' : open ? 'progress' : 'neutral'} size="sm" />
              <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
                <span className="dr-to lay-truncate">{who} · {recipientOf(r)}</span>
                <span className="dr-subject lay-truncate">{title}</span>
                <span className="dr-peek">{firstLines(r.text)}</span>
                <Row gap={2} align="center" wrap>
                  <Pill tone={st.tone} label={r.status === 'queued' && r.sendAt ? `Queued, ${fmtDateTime(r.sendAt)}` : st.label} size="sm" icon={false} />
                  <TestTag row={l || r} />
                  <span className="dr-why">{whyLine(r, templateName(r.templateId))}</span>
                  {r.gmailDraftId && <span className="dr-gmail">In Gmail</span>}
                </Row>
              </Stack>
            </Row>
          </div>
        );
      })}
    </Stagger>
  );
  return (
    <PageShell className="aa-main aa-main--wide dr-shell">
      <div className="v-split">
      <ScrollArea wide className="dr-page">
        {!phone && <Section description={loading && !drafts ? undefined : `${count} waiting for your tap`} loading={loading && !drafts} />}
        {phone && <p className="dr-count">{loading && !drafts ? ' ' : `${count} waiting for your tap`}</p>}
        {(drafts || []).length > 0 && <ListBar segments={SEGS.map(c => ({ ...c, count: n(c.id) }))} value={chip} onChange={setChip} filter={{ count: chip === 'sent' ? 1 : 0, onOpen: () => setFilterOpen(true) }} />}
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun={chip === 'sent' ? 'sent' : 'drafts'} resultCount={rows.length}
          groups={[{ id: 'show', label: 'Show', single: true, base: 'all', options: DRAFT_CHIPS.map(c => ({ id: c.id, label: c.id === 'sent' ? 'Sent, the last 30 days' : c.label, count: n(c.id) })) }]}
          value={{ show: chip }} onChange={(_, id) => setChip(id)} onClear={() => setChip('all')} />
        {body}
        <p className="dr-note">Nothing sends until you open it and tap Send.</p>
      </ScrollArea>
      <QuickLook pane open={pane && ((loading && !drafts) || (drafts || []).length > 0)} id={curId} label={current ? `The draft: ${current.subject || 'a text'}` : 'The draft'} footer={current && waiting(current) ? <DraftActions row={current} onOpen={openSheet} /> : null}>
        {loading && !drafts ? <DraftLook.Skeleton /> : current ? <DraftLook row={current} lead={leadOf(current.recordId)} /> : <p className="wp-pick">{COPY.desk.pick('a draft')}</p>}
      </QuickLook>
      </div>
      <style>{`${drStyles}${paneListStyles}${draftLookStyles}`}</style>
    </PageShell>
  );
}
const drStyles = `
  .dr-page { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .dr-count { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  /* Flat rows (Less Clutter): one control each, a hairline between. */
  .dr-rows { display: flex; flex-direction: column; }
  .dr-row { position: relative; padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); }
  .dr-rows > .dr-row:last-child { border-bottom: 0; }
  .dr-row:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-md); }
  .dr-to { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .dr-subject { font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .dr-peek { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .dr-why { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .dr-gmail { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-status-progress-text); }
  .dr-note { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
`;
