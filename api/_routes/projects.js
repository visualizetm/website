import { ObjectId } from 'mongodb';
import { clientPushTick } from '../_lib/clientPush.js';
import { getDb } from '../_lib/mongo.js';
import { safeUrl } from '../_lib/url.js';
import { PROJECT_KIND_IDS, PROJECT_STAGE_IDS, DELIVERY_STEP_IDS, CRON_RULE_IDS } from '../_semantics.js';
import { sanitizeNextAction } from '../_lib/nextAction.js';
import { sanitizeChecklists } from '../_lib/checklists.js';
import { needsSync, syncTaskEvents } from '../_lib/taskGcal.js';
import { sanitizeInvoices, legacyToInvoice, invoicesOf } from '../_lib/invoices.js';
import { draftEmail } from '../_lib/email/drafts.js';
import { testStamp } from '../_lib/testClient.js';

/* Projects (Prompt 10): one client (a call_leads doc with stage 'client') has
 * many projects over time. Money lives on the lead's purchases[] ledger; a
 * invoice (CRM revamp, step 5: invoices[] replaced schedule[], the shape in
 * api/_lib/invoices.js; a write that still says schedule is accepted and
 * stored as invoices until scripts/migrate-invoices.mjs has run) points at
 * its ledger entry through ledgerId.
 *
 *   GET   /api/admin/projects?leadId=<id>      { items } for one client
 *   GET   /api/admin/projects                  { items } every live project (limit 1000)
 *   GET   /api/admin/projects?archived=1       archived ones
 *   POST  { leadId, name, kind, ... }          { ok, item }
 *   PATCH { id, set }                          $set only the keys sent (sanitized)
 *
 * Every write goes through sanitize(); nothing is ever renamed or dropped. */

const str = (v, max = 400) => String(v ?? '').slice(0, max);
const num = (v, max = 1000000) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Number(v))) : 0);
const oid = (v) => { try { return new ObjectId(String(v)); } catch { return null; } };

function sanitize(b) {
  return {
    leadId: b.leadId !== undefined ? str(b.leadId, 64) : undefined,
    name: b.name !== undefined ? str(b.name, 160) : undefined,
    kind: b.kind !== undefined ? (PROJECT_KIND_IDS.includes(b.kind) ? b.kind : 'brand') : undefined,
    packageId: b.packageId !== undefined ? str(b.packageId, 40) : undefined,
    custom: b.custom && typeof b.custom === 'object' ? { name: str(b.custom.name, 160), total: num(b.custom.total) } : b.custom === null ? null : undefined,
    stage: b.stage !== undefined ? (PROJECT_STAGE_IDS.includes(b.stage) ? b.stage : 'kickoff') : undefined,
    stages: Array.isArray(b.stages) ? b.stages.filter(s => PROJECT_STAGE_IDS.includes(s)).slice(0, 8) : undefined,
    /* Portal asks job: my one line per stage for the client's progress panel, plain text, 160 each; an empty line drops it. */
    stageNotes: b.stageNotes && typeof b.stageNotes === 'object' && !Array.isArray(b.stageNotes) ? Object.fromEntries(PROJECT_STAGE_IDS.filter(id => typeof b.stageNotes[id] === 'string').map(id => [id, b.stageNotes[id].replace(/<\/?[a-z!][^>]*>/gi, '').replace(/\s+/g, ' ').trim().slice(0, 160)]).filter(([, v]) => v)) : undefined,
    total: b.total !== undefined ? num(b.total) : undefined,
    // CRM revamp, step 5: invoices[] (api/_lib/invoices.js). An old schedule[] write lands here too, mapped (paid stays paid, the rest sent).
    invoices: Array.isArray(b.invoices) ? sanitizeInvoices(b.invoices) : Array.isArray(b.schedule) ? b.schedule.slice(0, 120).map(legacyToInvoice) : undefined,
    revisions: b.revisions && typeof b.revisions === 'object' ? {
      max: Math.max(0, Math.min(20, Math.round(num(b.revisions.max, 20)))),
      used: Math.max(0, Math.min(50, Math.round(num(b.revisions.used, 50)))),
      log: Array.isArray(b.revisions.log) ? b.revisions.log.slice(-50).map(r => ({ at: str(r?.at, 40), note: str(r?.note, 600), extra: !!r?.extra })) : [],
    } : undefined,
    plan: b.plan && typeof b.plan === 'object' ? { months: Math.round(num(b.plan.months, 60)), monthly: num(b.plan.monthly), stripeCancelled: !!b.plan.stripeCancelled, stripeSubscriptionId: str(b.plan.stripeSubscriptionId, 80), stripeCancelledAt: str(b.plan.stripeCancelledAt, 40) } : b.plan === null ? null : undefined,
    links: b.links && typeof b.links === 'object' ? { drive: safeUrl(b.links.drive, 400), ...(b.links.contract !== undefined ? { contract: safeUrl(b.links.contract, 400) } : {}) } : undefined,
    deliverables: Array.isArray(b.deliverables)
      ? b.deliverables.slice(0, 60).map(d => ({ id: str(d?.id, 40), group: str(d?.group, 8), label: str(d?.label, 120), done: !!d?.done, link: safeUrl(d?.link, 400) })) : undefined,
    delivery: b.delivery && typeof b.delivery === 'object' ? { driveShared: !!b.delivery.driveShared, emailSent: !!b.delivery.emailSent, pitchSent: !!b.delivery.pitchSent, reviewLinkSent: !!b.delivery.reviewLinkSent, followUpLeadCallbackAt: str(b.delivery.followUpLeadCallbackAt, 40),
      // CRM revamp, step 7: each step's dueAt and doneAt.
      steps: Object.fromEntries(DELIVERY_STEP_IDS.filter(id => b.delivery.steps && typeof b.delivery.steps === 'object' && b.delivery.steps[id] && typeof b.delivery.steps[id] === 'object').map(id => [id, { dueAt: /^\d{4}-\d{2}-\d{2}$/.test(String(b.delivery.steps[id].dueAt || '')) ? String(b.delivery.steps[id].dueAt) : '', doneAt: str(b.delivery.steps[id].doneAt, 40) }])) } : undefined,
    deliveredAt: b.deliveredAt !== undefined ? str(b.deliveredAt, 40) : undefined,
    addonIds: Array.isArray(b.addonIds) ? b.addonIds.slice(0, 12).map(x => str(x, 40)).filter(Boolean) : undefined,
    // The daily cron's rule keys (CRM revamp, step 7): which condition each rule already fired for.
    cronRules: b.cronRules && typeof b.cronRules === 'object' ? Object.fromEntries(CRON_RULE_IDS.filter(id => b.cronRules[id] !== undefined).map(id => [id, str(b.cronRules[id], 60)])) : undefined,
    releasedAt: b.releasedAt !== undefined ? str(b.releasedAt, 40) : undefined,
    monthly: Array.isArray(b.monthly)
      ? b.monthly.slice(-60).map(m => ({
          month: str(m?.month, 7), included: Math.round(num(m?.included, 1000)), delivered: Math.round(num(m?.delivered, 10000)),
          log: Array.isArray(m?.log) ? m.log.slice(-100).map(l => ({ at: str(l?.at, 40), count: Math.round(num(l?.count, 1000)), note: str(l?.note, 400) })) : [],
        })) : undefined,
    // Retainer projects: which plan and when it bills.
    retainer: b.retainer && typeof b.retainer === 'object' ? { planId: str(b.retainer.planId, 40), billDay: Math.max(1, Math.min(28, Math.round(num(b.retainer.billDay, 28)) || 1)), startedAt: str(b.retainer.startedAt, 40) } : undefined,
    archived: b.archived !== undefined ? !!b.archived : undefined,
    // CRM revamp, step 2: the project's own next action (chase an invoice, pitch the retainer).
    nextAction: sanitizeNextAction(b.nextAction, str),
    // The task system: a project carries checklists the same way a lead does.
    checklists: sanitizeChecklists(b.checklists),
  };
}
const compact = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };

export async function handler(req, res) {
  const db = await getDb();
  const col = db.collection('projects');

  if (req.method === 'GET') {
    const q = { archived: req.query?.archived === '1' ? true : { $ne: true } };
    if (req.query?.leadId) q.leadId = String(req.query.leadId);
    const items = await col.find(q).sort({ createdAt: -1 }).limit(1000).toArray();
    return res.status(200).json({ items });
  }

  if (req.method === 'POST') {
    const doc = compact(sanitize(req.body || {}));
    if (!doc.leadId || !doc.name) return res.status(400).json({ error: 'leadId and name required' });
    const now = new Date();
    const item = { stage: 'kickoff', invoices: [], deliverables: [], monthly: [], archived: false, ...doc, ...await testStamp(db, doc.leadId), createdAt: now, updatedAt: now };
    const r = await col.insertOne(item);
    return res.status(200).json({ ok: true, item: { ...item, _id: r.insertedId } });
  }

  if (req.method === 'PATCH') {
    /* Task to Google (Calendar job): Retry on a project task row. */
    if (req.body?.action === 'gcal-task-retry') {
      const pid = oid(req.body.id);
      const rec = pid ? await col.findOne({ _id: pid }) : null;
      if (!rec) return res.status(404).json({ error: 'not found' });
      const s = await syncTaskEvents(db, rec, rec.checklists || [], { leadId: rec.leadId });
      await col.updateOne({ _id: pid }, { $set: { checklists: s.lists, gcalTaskOwed: s.owed, updatedAt: new Date() } });
      const owed = s.lists.some(l => (l.items || []).some(it => it.gcalPending)) || s.owed.length > 0;
      return res.status(owed ? 502 : 200).json(owed ? { error: 'Google did not answer. Try again in a minute.', checklists: s.lists } : { ok: true, checklists: s.lists });
    }
    const { id, set } = req.body || {};
    const _id = oid(id);
    if (!_id || !set || typeof set !== 'object') return res.status(400).json({ error: 'id and set required' });
    const clean = sanitize(set);
    const allowed = {};
    for (const key of Object.keys(clean)) if ((key in set || (key === 'invoices' && 'schedule' in set)) && clean[key] !== undefined) allowed[key] = clean[key];
    delete allowed.leadId; // a project never moves between clients
    if (!Object.keys(allowed).length) return res.status(400).json({ error: 'nothing to update' });
    allowed.updatedAt = new Date();
    /* The email system (milestone 6): a line marked paid by hand drafts the payment received email, like the webhook does. */
    const before = allowed.invoices ? await col.findOne({ _id }, { projection: { leadId: 1, invoices: 1, schedule: 1 } }) : null;
    const wasPaid = before ? new Set(invoicesOf(before).filter(o => o.status === 'paid').map(o => o.id)) : null;
    /* Task to Google (Calendar job): Rob's own write is the one that moves a task's Google event (api/_lib/taskGcal.js). */
    let syncedLists = null;
    if (allowed.checklists) {
      const tb = await col.findOne({ _id }, { projection: { checklists: 1, gcalTaskOwed: 1, leadId: 1 } });
      if (tb && needsSync(tb, allowed.checklists)) { const s = await syncTaskEvents(db, tb, allowed.checklists, { leadId: tb.leadId }); allowed.checklists = s.lists; allowed.gcalTaskOwed = s.owed; syncedLists = s.lists; }
    }
    await col.updateOne({ _id }, { $set: allowed });
    if (before) { for (const n of allowed.invoices) { if (n.status === 'paid' && !wasPaid.has(n.id)) { try { await draftEmail(db, { recordId: String(before.leadId), projectId: String(_id), invoiceId: n.id, templateId: 'payment_received' }); } catch { /* the line is paid; the draft can be made from the record */ } } } }
    if (allowed.deliverables || allowed.invoices || allowed.deliveredAt !== undefined || allowed.stage || allowed.checklists) { try { const p = await col.findOne({ _id }, { projection: { leadId: 1 } }); if (p?.leadId) await clientPushTick(db, oid(p.leadId) || p.leadId); } catch { /* the write is done; the sweep tries again */ } }
    return res.status(200).json({ ok: true, ...(syncedLists ? { checklists: syncedLists } : {}) });
  }

  res.setHeader('Allow', 'GET, POST, PATCH');
  return res.status(405).json({ error: 'method not allowed' });
}