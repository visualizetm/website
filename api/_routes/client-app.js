import { getDb } from '../_lib/mongo.js';
import { leadKey, codeStatus } from '../_lib/clientSession.js';
import { portalAnswer, portalLeadById, portalTasks, portalPreviewPart } from './portal-public.js';
import { plannerRead, plannerLeadById, plannerMonth } from '../planner.js';

/* The CRM's side of the client app (client app job), behind route() and the admin cookie.
 *
 *   POST /api/admin/client-app { action: 'reset-code', id }
 *        Clears the client's code and unlocks it, and bumps portal.code.version, so every device signed in with the old code
 *        is signed out on its next request. The client sets a new code from the link Rob sends. Answers the code's status
 *        (codeStatus: set, setAt, locked, lockedUntil, fails), never the hash, the salt or the version. Nothing sends. The phones
 *        that got this account's pushes are forgotten with it (this client's own rows only): a phone that is signed out goes quiet.
 *   GET  /api/admin/client-app?view=portal&id=x[&biz=y] Rob's read only preview: exactly what the client's /api/portal answers,
 *   GET  /api/admin/client-app?view=planner&id=x[&biz=y][&month=YYYY-MM][&post=z] and /api/planner, for that client, read the same way and
 *        stamping nothing (no view, no activity, no lastViewedAt, no paid thanks moved). No client cookie is ever made for Rob.
 *   GET  /api/admin/client-app?view=portal&part=forms|form|times|tour&id=x[&biz=y][&form=f] the rest of her app's reads, the same way
 *        (preview exact job: formsHome, formView, open times, the walkthrough's steps; no limiter, no stamp).
 *        A client with no portal (or the planner off) is the door's own 404. */
const idStr = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v ?? '')) ? String(v) : '');

export async function handler(req, res) {
  const db = await getDb();
  const col = db.collection('call_leads');
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (req.method === 'GET') {
    const id = idStr(req.query?.id);
    const view = String(req.query?.view || '');
    if (!id || (view !== 'portal' && view !== 'planner' && view !== 'tasks')) return res.status(400).json({ error: 'view and id required' });
    res.setHeader('Cache-Control', 'no-store');
    if (view === 'tasks') {
      /* Portal asks job: her Tasks screen in Rob's preview, read the same way as her door's ?view=tasks; read only, stamps nothing. */
      const lead = await portalLeadById(db, leadKey(id));
      const t = lead ? await portalTasks(db, lead, req.query?.biz === undefined ? undefined : String(req.query.biz)) : null;
      return t ? res.status(200).json(t) : res.status(404).json({ error: 'not found' });
    }
    if (view === 'portal') {
      const lead = await portalLeadById(db, leadKey(id));
      if (!lead) return res.status(404).json({ error: 'not found' });
      /* Preview exact job: the rest of what her app reads, each the door's own function, read only, stamping nothing:
         part=forms (her form_get {}), part=form&form=<id> (her form_get { id }), part=times (her ?view=times), part=tour (her ?view=tour). */
      const part = String(req.query?.part || '');
      if (part) {
        if (!['forms', 'form', 'times', 'tour'].includes(part)) return res.status(400).json({ error: 'unknown part' });
        const r = await portalPreviewPart(db, lead, req.query?.biz === undefined ? undefined : String(req.query.biz), part, idStr(req.query?.form));
        return res.status(r.status).json(r.body);
      }
      /* The portal builder: ?biz= previews one business on the account, the same accountLead rule as her door. */
      const answer = await portalAnswer(db, lead, req.query?.biz === undefined ? undefined : String(req.query.biz), { preview: true });
      return answer ? res.status(200).json(answer) : res.status(404).json({ error: 'not found' });
    }
    /* The planner's own rules for biz, the month and ?post=, the query handed over as it came. */
    const lead = await plannerLeadById(db, leadKey(id), req.query?.biz);
    if (!lead) return res.status(404).json({ error: 'not found' });
    return res.status(200).json(await plannerRead(db, lead, await plannerMonth(db, lead, req.query), { preview: true }));
  }
  if (req.method === 'POST' && b.action === 'reset-code') {
    const id = idStr(b.id);
    if (!id) return res.status(400).json({ error: 'id required' });
    const lead = await col.findOne({ _id: leadKey(id), deleted: { $ne: true } }, { projection: { 'portal.code': 1, 'portal.pushDevices': 1, 'planner.pushDevices': 1 } });
    if (!lead) return res.status(404).json({ error: 'not found' });
    const version = (Math.round(Number(lead.portal?.code?.version)) || 0) + 1;
    const code = { hash: '', salt: '', setAt: '', version, fails: 0, lockedUntil: '', locked: false, resetAt: new Date().toISOString() };
    await col.updateOne({ _id: lead._id }, { $set: { 'portal.code': code, updatedAt: new Date() } });
    await db.collection('push_subscriptions').deleteMany({ role: 'client', leadId: String(lead._id) });
    const counts = Object.fromEntries(['portal', 'planner'].filter(k => lead[k]?.pushDevices !== undefined).map(k => [`${k}.pushDevices`, 0]));
    if (Object.keys(counts).length) await col.updateOne({ _id: lead._id }, { $set: counts });
    return res.status(200).json({ ok: true, code: codeStatus(code) });
  }
  return res.status(400).json({ error: 'unknown action' });
}
