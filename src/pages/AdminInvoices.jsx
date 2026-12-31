import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageShell, ScrollArea, Section, Stack, Row, Card, Button, FilterBar, ListBar, FilterSheet, HoldMenu, Table, Menu, Pill, EmptyState, SkeletonBlock, SkeletonText, ErrorState, SwipeRow, Stagger, useToast, useMediaQuery } from '../ui';
import { COPY } from '../shared/copy';
import { apiFetch } from '../shared/api';
import { fmtDate } from '../shared/dates';
import { useShell, useTopBar } from '../shell/ShellContext';
import { money } from '../lib/projects';
import { INVOICE_STATUS_LABELS, nextUnpaidInvoice, replaceInvoice, invoicesOf } from '../lib/invoices';
import { INVOICE_CHIPS, CHIP_IDS, invoiceRows, invoiceSections, chipRows, chipCount, chipTotal, owedTotal, paidByHand } from '../lib/invoiceList';
import { WhoCell, Lines, Amount, useSort, SENT_COLUMN, workTableStyles } from '../components/work/WorkTable';

/* Invoices (prompt 3 of 3, milestone 1; Less Clutter), /invoices: every invoice across projects, deals, plans and retainers in one
 * list, a view over what exists (no collection of its own). One segment (Unpaid, Past due, Paid, each with its count); Plans is behind
 * Filter; the numbers elsewhere open it on the right view (?chip=). Sections inside a view: Past due (longest late first, days late,
 * reminded N times), Due soon, Plans (month N of M), Retainers, Paid last 30 days. Rows are flat and carry no button on a phone:
 * swipe right is Mark paid (the same fields the Stripe webhook writes, src/lib/invoiceList.js paidByHand; a deal's first payment is
 * the conversion, so a deal row opens the deal instead), swipe left drafts a reminder (the invoice reminder email into Drafts through
 * the send sheet, never sent from here), and both are in the row's menu and its long press.
 * From 768px (desktop job) the segment is a bar of totals that filters (a tap on the one that is on shows everything) and the rows are
 * one table in the sections' order: the client with their logo, what for, sent, where it stands, the amount on the right edge, one
 * action (Mark paid; Open where that is not possible) and the rest in the row's menu. */
const SEGS = [{ id: 'unpaid', label: 'Unpaid' }, { id: 'past-due', label: 'Past due' }, { id: 'paid30', label: 'Paid' }];
const BOXES = [{ id: 'unpaid', label: 'Unpaid', tone: 'progress' }, { id: 'past-due', label: 'Past due', tone: 'danger' }, { id: 'paid30', label: 'Paid, last 30 days', tone: 'booked' }];
const SORTS = { who: r => r.business, sent: r => r.inv.sentAt || '', stands: r => r.inv.paidAt || r.inv.dueAt || '', amount: r => Number(r.inv.amount) || 0 };
const TONE = { 'past-due': 'danger', due: 'progress', sent: 'neutral', paid: 'booked' };

export default function AdminInvoices({ leads = [], projects = [], loading = false, error = false, onRetry, onPatchLead, onPatchProject }) {
  const shell = useShell(); const toast = useToast();
  const phone = useMediaQuery('(max-width: 767px)');
  const roomy = useMediaQuery(SENT_COLUMN);
  const [params, setParams] = useSearchParams();
  const chip = CHIP_IDS.includes(params.get('chip')) ? params.get('chip') : 'unpaid';
  const setChip = (id) => setParams(id === 'unpaid' ? {} : { chip: id }, { replace: true });
  const [busy, setBusy] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [held, setHeld] = useState(null); // { el, r }: the row a long press lifted
  useTopBar(null);
  const now = Date.now();
  const all = useMemo(() => invoiceRows(leads, projects, now), [leads, projects]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => chipRows(all, chip, now), [all, chip]); // eslint-disable-line react-hooks/exhaustive-deps
  const sections = useMemo(() => invoiceSections(rows, now).filter(s => s.rows.length), [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = loading && !leads.length;
  const hasPlans = chipCount(all, 'plans', now) > 0 || chip === 'plans';
  const inOrder = useMemo(() => sections.flatMap(s => s.rows), [sections]);
  const [tableRows, sort, setSort] = useSort(inOrder, SORTS);
  const countNote = (n) => `${n} ${n === 1 ? 'invoice' : 'invoices'}`;
  const owedLine = `${money(owedTotal(all))} owed across ${countNote(chipCount(all, 'unpaid', now))}`;
  const leadOf = (id) => leads.find(l => String(l._id) === String(id)) || null;
  const projectOf = (id) => projects.find(p => String(p._id) === String(id)) || null;
  const open = (r) => { const l = leadOf(r.leadId); if (l) shell?.openLead?.(l, 'payments'); };

  const markPaid = async (r) => {
    const lead = leadOf(r.leadId); const project = projectOf(r.projectId);
    if (!lead || !project) { open(r); return false; }
    const w = paidByHand(lead, project, r.inv, {}, Date.now());
    if (!w) return false;
    setBusy(r.key);
    try {
      const prevInvoices = invoicesOf(project); const prevPurchases = lead.purchases || []; const prevRetainer = lead.retainer;
      const leadSet = { ...w.leadSet };
      if (project.kind === 'retainer' && lead.retainer) { const nx = nextUnpaidInvoice(replaceInvoice(prevInvoices, w.line)); leadSet.retainer = { ...lead.retainer, nextBillAt: nx?.dueAt || '' }; }
      const ok1 = await onPatchLead(lead._id, leadSet);
      if (!ok1) { toast.error(COPY.error.save); return false; }
      const ok2 = await onPatchProject(project._id, w.projectSet);
      if (!ok2) { await onPatchLead(lead._id, { purchases: prevPurchases, ...(prevRetainer ? { retainer: prevRetainer } : {}) }); toast.error(COPY.error.save); return false; }
      toast.undo(`${money(w.entry.amount)} from ${r.business} marked paid.`, async () => { await onPatchProject(project._id, { invoices: prevInvoices }); await onPatchLead(lead._id, { purchases: prevPurchases, ...(prevRetainer ? { retainer: prevRetainer } : {}) }); }, { seconds: 6 });
      return true;
    } finally { setBusy(''); }
  };
  const draftReminder = async (r) => {
    setBusy('d:' + r.key);
    try {
      const res = await apiFetch('/api/admin/email/send', { method: 'POST', body: { templateId: r.st === 'past-due' ? 'invoice_past_due' : 'invoice_reminder', recordId: r.leadId, ...(r.projectId ? { projectId: r.projectId } : {}), invoiceId: r.inv.id, reason: 'Reminder from Invoices' } });
      if (!res.ok) { toast.error(res.data?.error || COPY.error.save); return; }
      window.dispatchEvent(new CustomEvent('vz:drafts-changed'));
      if (res.data?.logId && shell?.openSendSheet) shell.openSendSheet({ _id: res.data.logId }); else toast.success('The reminder is in Drafts.');
    } finally { setBusy(''); }
  };

  const lineOf = (r) => {
    const bits = [];
    if (r.st === 'past-due') bits.push(`${r.late} ${r.late === 1 ? 'day' : 'days'} late`);
    else if (r.st === 'paid') bits.push(`Paid ${fmtDate(r.inv.paidAt)}${r.byHand ? ', logged by hand' : ''}`);
    else bits.push(`Due ${fmtDate(r.inv.dueAt)}`);
    if (r.st !== 'paid' && r.inv.reminders) bits.push(`reminded ${r.inv.reminders} ${r.inv.reminders === 1 ? 'time' : 'times'}`);
    if (r.plan) bits.push(`month ${r.plan.n} of ${r.plan.of}, ends ${fmtDate(r.plan.endsAt)}, stops after month ${r.plan.stopsAfter}${r.plan.cancelled ? ', Stripe cancelled' : ''}`);
    return bits.join(' · ');
  };
  const itemsOf = (r) => {
    const canPay = r.st !== 'paid' && r.src === 'project';
    return r.st === 'paid' ? [{ id: 'open', label: 'Open', icon: 'ChevronRight', onSelect: () => open(r) }] : [
      ...(canPay ? [{ id: 'pay', label: 'Mark paid', icon: 'Check', disabled: !!busy, onSelect: () => markPaid(r) }] : []),
      { id: 'remind', label: 'Draft a reminder', icon: 'Mail01', disabled: !!busy, onSelect: () => draftReminder(r) },
      { id: 'open', label: r.src === 'deal' ? 'Open the deal' : 'Open', icon: 'ChevronRight', onSelect: () => open(r) },
    ];
  };
  const whatFor = (r) => (r.src === 'deal' ? 'Deal' : r.name);
  const columns = [
    { id: 'who', label: 'Client', width: roomy ? '32%' : '28%', sortable: true, always: true, render: (r) => <WhoCell lead={leadOf(r.leadId)} name={r.business} /> },
    { id: 'what', label: 'What for', width: roomy ? undefined : '26%', render: (r) => <Lines top={r.inv.label || 'Invoice'} sub={[whatFor(r), !roomy && r.inv.sentAt && `sent ${fmtDate(r.inv.sentAt)}`].filter(Boolean).join(', ')} /> },
    roomy && { id: 'sent', label: 'Sent', sortable: true, defaultDir: 'desc', render: (r) => <span className="wt-day">{r.inv.sentAt ? fmtDate(r.inv.sentAt) : 'Not yet'}</span> },
    { id: 'stands', label: 'Where it stands', sortable: true, render: (r) => <span className="wt-stand iv-stand"><Pill tone={TONE[r.st] || 'neutral'} label={INVOICE_STATUS_LABELS[r.st] || r.st} size="sm" icon={false} /><span className={`wt-sub${r.st === 'past-due' ? ' is-late' : ''}`}>{lineOf(r)}</span></span> },
    { id: 'amount', label: 'Amount', sortable: true, defaultDir: 'desc', align: 'end', render: (r) => <Amount>{money(r.inv.amount)}</Amount> },
  ].filter(Boolean);
  const rowActions = (r) => (
    <span className="wt-acts">
      {r.st !== 'paid' && r.src === 'project'
        ? <Button variant="secondary" loading={busy === r.key} disabled={!!busy} onClick={() => markPaid(r)} className="iv-pay" aria-label={`Mark paid, ${r.business}, ${money(r.inv.amount)}`}>Mark paid</Button>
        : <Button variant="ghost" onClick={() => open(r)} className="iv-open" aria-label={`Open ${r.business}${r.src === 'deal' ? ', the deal' : ''}`}>{r.src === 'deal' ? 'Open the deal' : 'Open'}</Button>}
      {r.st !== 'paid' && <Menu label={`${r.business} invoice actions`} items={itemsOf(r)} />}
    </span>
  );
  let body;
  if (error && !leads.length) body = <Card><ErrorState title="Invoices did not load" description="Nothing was lost. Try again." onRetry={onRetry} /></Card>;
  else if (waiting) body = (
    /* The loaded shape: the bar of totals over the table on a computer; on a phone the segment, then a header over flat rows of three lines. */
    !phone ? <Stack gap={5} aria-busy="true" aria-hidden="true"><FilterBar.Skeleton count={3} /><div className="wt iv-table"><Table.Skeleton rows={5} cols={roomy ? 5 : 4} selectable={false} actions widths={['75%', '70%', 80, 110, 60]} /></div></Stack>
    : <Stack gap={4} aria-busy="true" aria-hidden="true">
      <ListBar.Skeleton filter width={271} />
      <Stack gap={2}>
        <SkeletonBlock width={96} height={16} />
        <div className="iv-rows">{[0, 1, 2].map(i => <div key={i} className="iv-row"><SkeletonText lines={3} /></div>)}</div>
      </Stack>
    </Stack>
  );
  else if (!all.length) { const E = COPY.empty.invoices; body = <EmptyState icon="CurrencyDollarCircle" title={E.title} description={E.description} action={{ label: E.action, onClick: () => shell?.go?.('deals') }} />; }
  else if (!sections.length) { const E = COPY.empty['invoices.none']; body = <EmptyState icon="CurrencyDollarCircle" title={E.title} description={E.description} action={{ label: E.action, onClick: () => setChip('unpaid') }} />; }
  else if (!phone) body = (
    <Table className="wt iv-table" aria-label="Invoices" columns={columns} rows={tableRows} rowKey={(r) => r.key} columnChooser={false} sort={sort} onSort={setSort}
      onRowClick={open} rowActions={rowActions} rowClassName={(r) => `iv-tr is-${r.st} is-${r.src}`} />
  );
  else body = (
    <Stack gap={5}>
      {sections.map(sec => (
        <Stack key={sec.id} gap={2} className={`iv-sec iv-sec--${sec.id}`} data-section={sec.id}>
          <h2 className="iv-h">{sec.label}<span className="iv-n">{sec.rows.length}</span></h2>
          <Stagger className="iv-rows" cap={6}>
            {sec.rows.map(r => {
              const canPay = r.st !== 'paid' && r.src === 'project'; const items = itemsOf(r);
              return (
                <SwipeRow key={r.key} enabled={r.st !== 'paid'} onHold={(el) => setHeld({ el, items, name: r.business })}
                  right={canPay ? { label: 'Mark paid', icon: 'Check', tone: 'primary', onCommit: () => markPaid(r) } : undefined}
                  left={{ label: 'Remind', icon: 'Mail01', tone: 'callback', onCommit: () => draftReminder(r) }}>
                  <div data-row-id={r.key} data-src={r.src} className={`iv-row is-${r.st}`}>
                    <button type="button" className="v-stretch" onClick={() => open(r)} aria-label={`Open ${r.business}, ${r.inv.label || 'invoice'}, ${money(r.inv.amount)}`}>{r.business}</button>
                    <Row gap={3} align="start" wrap={false} style={{ minWidth: 0 }}>
                      <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
                        <span className="iv-who lay-truncate">{r.business}</span>
                        <span className="iv-label lay-truncate">{r.inv.label || 'Invoice'}{r.name && r.src === 'project' ? ` · ${r.name}` : r.src === 'deal' ? ' · deal' : ''}</span>
                        <span className="iv-line">{lineOf(r)}</span>
                      </Stack>
                      <Stack gap={1} align="end">
                        <span className="iv-amt">{money(r.inv.amount)}</span>
                        <Pill tone={TONE[r.st] || 'neutral'} label={INVOICE_STATUS_LABELS[r.st] || r.st} size="sm" icon={false} />
                      </Stack>
                      {/* A phone's visible equivalent of the two swipes: the row's menu. */}
                      {r.st !== 'paid' && <span className="v-above iv-menu"><Menu label={`${r.business} invoice actions`} items={items} /></span>}
                    </Row>
                  </div>
                </SwipeRow>
              );
            })}
          </Stagger>
        </Stack>
      ))}
    </Stack>
  );
  return (
    <PageShell className="aa-main aa-main--wide iv-shell">
      <ScrollArea wide className="iv-page">
        {!phone && <Section description={waiting ? undefined : owedLine} loading={waiting}
          action={waiting ? <SkeletonBlock width={94} height={44} radius="var(--v-radius-md)" /> : hasPlans ? <Button variant="secondary" icon="FilterLines" className="v-lbar-filter" data-filters={chip === 'plans' ? 1 : 0} aria-label={chip === 'plans' ? 'Filter, 1 on' : 'Filter'} onClick={() => setFilterOpen(true)}>{chip === 'plans' ? 'Filter, 1' : 'Filter'}</Button> : null} />}
        {phone && <p className="iv-count" aria-live="polite">{waiting ? ' ' : owedLine}</p>}
        {!phone && all.length > 0 && <FilterBar label={COPY.desk.totals.invoices} value={chip} onChange={(id) => setChip(id || 'all')}
          items={BOXES.map(b => ({ ...b, value: money(chipTotal(all, b.id, now)), note: countNote(chipCount(all, b.id, now)) }))} />}
        {phone && all.length > 0 && <ListBar segments={SEGS.map(c => ({ ...c, count: chipCount(all, c.id, now) }))} value={chip} onChange={setChip} filter={hasPlans ? { count: chip === 'plans' ? 1 : 0, onOpen: () => setFilterOpen(true) } : null} />}
        <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} noun="invoices" resultCount={rows.length}
          groups={[{ id: 'show', label: 'Show', single: true, base: 'unpaid', options: INVOICE_CHIPS.map(c => ({ id: c.id, label: c.label, count: chipCount(all, c.id, now) })) }]}
          value={{ show: chip }} onChange={(_, id) => setChip(id)} onClear={() => setChip('unpaid')} />
        {body}
        <HoldMenu target={held?.el || null} label={`${held?.name || 'Invoice'} actions`} items={held?.items || []} onClose={() => setHeld(null)} />
      </ScrollArea>
      <style>{ivStyles}</style>
    </PageShell>
  );
}
const ivStyles = `${workTableStyles}
  .iv-page { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .iv-count { margin: 0; min-height: var(--v-lh-sm); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .iv-h { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; color: var(--v-text-3); font-weight: var(--v-weight-semibold); }
  .iv-n { font-variant-numeric: tabular-nums; }
  /* Flat rows (Less Clutter): a hairline between, no card. */
  .iv-rows { display: flex; flex-direction: column; }
  .iv-row { display: flex; flex-direction: column; gap: var(--v-space-2); position: relative; padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); background: var(--v-ground); }
  .iv-rows > :last-child .iv-row, .iv-rows > .iv-row:last-child { border-bottom: 0; }
  .iv-row:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-md); }
  .iv-menu { position: relative; flex: 0 0 auto; margin-right: calc(-1 * var(--v-space-2)); }
  .iv-who { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .iv-label { font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .iv-line { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .iv-amt { font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: 1; font-variant-numeric: tabular-nums; }
`;
