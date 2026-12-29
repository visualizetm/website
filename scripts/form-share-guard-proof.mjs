#!/usr/bin/env node
/* Proof that each guard on forms shared by link is what stops its fault (portal fixes, M3; api/_lib/formShare.js). For every cut:
 * copy api/ to a temp tree under .tmp-verify/, put that one fault back (exact string replacements, each must be found), run
 * scripts/form-share-test.mjs against the copy (FORM_SHARE_ROOT) and require it to FAIL. A cut whose source text is missing is a
 * failure itself, so a renamed guard cannot pass quietly; a copy that throws counts as caught and the line says so.
 *   node scripts/form-share-guard-proof.mjs
 *   GUARD_ONLY=pin-lock,cap node scripts/form-share-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LIB = 'api/_lib/formShare.js';
const APP = 'api/_routes/app-public.js';
const DOOR = 'api/_routes/portal-public.js';
const BACKUP = 'api/_routes/backup.js';

const CUTS = {
  'off-open': { what: 'a link that is switched off still answering', edits: [[LIB, "if (!form || form.share?.on !== true || form.share.token !== t || !shareable(form)) return null;", 'if (!form || form.share.token !== t || !shareable(form)) return null;']] },
  'change-shared': { what: 'a change request form allowed a share', edits: [[LIB, "!!form && form.mode === 'collect' && form.deleted !== true", '!!form && form.deleted !== true']] },
  'no-consent-shared': { what: 'a form with no consent question allowed a share', edits: [[LIB, "form.status !== 'closed' && hasConsent(form);", "form.status !== 'closed';"]] },
  'closed-open': { what: 'a closed form\'s link still answering', edits: [[LIB, " && form.status !== 'closed' && hasConsent(form);", ' && hasConsent(form);']] },
  'pin-lock': { what: 'five wrong PINs not locking the link', edits: [[APP, "    if (!st.ok) return res.status(423).json({ error: 'locked', minutes: Math.max(1, Math.ceil(st.retryAfter / 60)) });\n", '']] },
  'pin-counted-later': { what: 'the PIN lock reading the count first and writing it back later, so PINs sent at once never see each other', edits: [['api/_lib/limit.js', "  const col = db.collection('settings'); const now = Date.now();\n", "  const col = db.collection('settings'); const now = Date.now();\n  { const st = await rateState(db, key, { max, windowMs }); if (st.exceeded) return { ok: false, hits: st.hits, retryAfter: st.retryAfter }; await rateHit(db, key, st.hits); return { ok: true, hits: [...st.hits, now], retryAfter: 0 }; }\n"]] },
  'pin-lock-everyone': { what: 'the lock keyed on the link alone, locking every address out', edits: [[APP, "rateKey('appfpinlock', `${shareTokenStr(b.token)}|${clientIp(req)}`)", "rateKey('appfpinlock', shareTokenStr(b.token))"]] },
  'ip-limiter': { what: 'share_pin outside the shared limiter', edits: [[APP, "    if (await limited(db, req, res, 'appfpin')) return undefined;\n", '']] },
  'cookie-any-form': { what: 'one form\'s cookie opening another', edits: [[LIB, "!!c && c.formId === String(form._id) && c.version", '!!c && c.version']] },
  'cookie-version': { what: 'a cookie surviving a new link or PIN', edits: [[LIB, "c.formId === String(form._id) && c.version === versionOf(form.share?.version);", 'c.formId === String(form._id);']] },
  'link-no-bump': { what: 'New link leaving the version alone', edits: [[LIB, "token: mintShareToken(), version: versionOf(s.version) + 1, rotatedAt: at", 'token: mintShareToken(), rotatedAt: at']] },
  'pin-no-bump': { what: 'New PIN leaving the version alone', edits: [[LIB, "pinEnc: encryptPin(pin || mintPin()), version: versionOf(s.version) + 1, rotatedAt: at", 'pinEnc: encryptPin(pin || mintPin()), rotatedAt: at']] },
  'submit-no-cookie': { what: 'share_submit taking a send with no PIN entered', edits: [[LIB, "  if (form.share.pinRequired !== false && !unlocked(req, form)) return { ok: false, status: 401, error: 'pin' };\n", '']] },
  'cookie-name': { what: 'the share cookie set under the client app\'s name', edits: [[LIB, "export const SHARE_COOKIE = 'vz_form';", "export const SHARE_COOKIE = 'vz_client';"]] },
  'cookie-flags': { what: 'the share cookie readable by scripts and long lived', edits: [[LIB, '; Path=/api/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${value ? minutes * 60 : 0}', '; Path=/; Max-Age=${value ? minutes * 600 : 0}']] },
  'sender-name': { what: 'a link response with no name', edits: [[LIB, "...(senderName ? [] : [{ group: 0, field: 'senderName', label: 'Your name' }])", '']] },
  'consent': { what: 'the consent not required of a link responder', edits: [[LIB, "{ strict: true, check: RESPONDER_CHECK }", '{ strict: false, check: RESPONDER_CHECK }'], [LIB, "  if (!consent) return { ok: false, status: 400, error: 'answer the questions marked required', missing: [{ group: 0, field: consentField(f)?.id || '', label: 'Consent' }] };\n", '']] },
  'upload': { what: 'an upload riding in through a share link', edits: [[LIB, "fields: (Array.isArray(form?.fields) ? form.fields : []).filter(f => f.type !== 'file') });", 'fields: Array.isArray(form?.fields) ? form.fields : [] });'], [LIB, "file: () => '' };", 'file: (v) => v };']] },
  'cap': { what: 'more than 200 link responses on a form', edits: [[LIB, "if ((await linkCount(db, form)) >= LINK_RESPONSES) return { ok: false, status: 409, error: 'full' };", "if ((await linkCount(db, form)) >= LINK_RESPONSES * 10) return { ok: false, status: 409, error: 'full' };"]] },
  'push-text': { what: 'Rob\'s push carrying the answers', edits: [[LIB, "body: 'From a shared link. Open the form to read it.'", 'body: `${senderName}: ${JSON.stringify(a.groups[0])}`.slice(0, 300)']] },
  'share-biz': { what: "the push about a team member's answer going to the account's first page, hidden business or not", edits: [[LIB, "await tellClient(db, lead._id, (l) => (appBase(l) ? '' : '/'), { title:", "await formSenders.client(db, String(target.home._id), { url: `${CLIENT_APP_BASE}/`, title:"]] },
  'client-quiet': { what: 'the client pushed in her quiet hours', edits: [[LIB, '  if (!clientQuiet(now)) {\n', '  {\n']] },
  'weak-mint': { what: 'a minted PIN that may be weak', edits: [[LIB, 'if (!isWeakCode(p)) return p;', 'return p;']] },
  'weak-typed': { what: 'Rob typing a weak PIN', edits: [[LIB, "      if (isWeakCode(pin)) return { status: 400, error: 'That PIN is too easy to guess. Pick another.' };\n", '']] },
  'pinenc-admin': { what: 'the admin route answering the sealed PIN', edits: [[LIB, "  const { share, ...rest } = form;\n  return { ...rest, id: String(form._id), ...(share ? { share: shareView(share, { withPin }) } : {}) };", '  return { ...form, id: String(form._id) };']] },
  'pinenc-open': { what: 'share_open answering the share', edits: [[LIB, "title: String(form.title || ''), business:", "share: form.share, title: String(form.title || ''), business:"]] },
  'backup': { what: 'the backup keeping pinEnc', edits: [[BACKUP, ", 'pinEnc']);", ']);']] },
  'client-manage': { what: 'her share actions without Rob\'s Let them manage it', edits: [[DOOR, "if (!form || form.mode !== 'collect' || !form.share?.clientCanManage) return res.status(404)", "if (!form || form.mode !== 'collect') return res.status(404)"]] },
  'client-own-form': { what: 'her share actions on another client\'s form', edits: [[DOOR, "await db.collection('forms').findOne({ _id, leadId: String(lead._id), deleted: { $ne: true } }) : null;\n  if (!form || form.mode !== 'collect'", "await db.collection('forms').findOne({ _id, deleted: { $ne: true } }) : null;\n  if (!form || form.mode !== 'collect'"]] },
  'seen-all': { what: 'Mark all seen stamping nothing', edits: [['api/_routes/forms.js', "{ formId: String(_id), via: 'link', seenAt: '' }, { $set: { seenAt: isoNow() } }", "{ formId: String(_id), via: 'none' }, { $set: { seenAt: isoNow() } }"]] },
};

const only = (process.env.GUARD_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const ids = Object.keys(CUTS).filter(id => !only.length || only.includes(id));
const base = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(base, { recursive: true });
let bad = 0;
for (const id of ids) {
  const { what, edits } = CUTS[id];
  const root = fs.mkdtempSync(path.join(base, `fshare-cut-${id}-`));
  fs.cpSync(path.join(repoRoot, 'api'), path.join(root, 'api'), { recursive: true });
  let missing = '';
  for (const [file, from, to] of edits) {
    const f = path.join(root, file);
    const src = fs.readFileSync(f, 'utf8');
    if (!src.includes(from)) { missing = `${file}: ${from.slice(0, 60)}`; break; }
    fs.writeFileSync(f, src.replace(from, to));
  }
  if (missing) { bad++; console.log(`FAIL ${id}: the guard's source was not found in ${missing}`); fs.rmSync(root, { recursive: true, force: true }); continue; }
  const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'form-share-test.mjs')], { env: { ...process.env, FORM_SHARE_ROOT: root }, encoding: 'utf8', timeout: 300000 });
  const failed = (r.stdout || '').split('\n').filter(l => /^\s*FAIL /.test(l)).map(l => l.trim().slice(5, 110));
  if (r.status !== 0) console.log(`ok   ${id} (${what}): form-share-test fails (${failed.length} check${failed.length === 1 ? '' : 's'}${failed[0] ? `, first: ${failed[0]}` : `, it threw: ${String(r.stderr || '').split('\n').find(Boolean) || 'no output'}`})`);
  else { bad++; console.log(`FAIL ${id} (${what}): form-share-test still passes with the fault put back`); }
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(`\n${ids.length - bad} of ${ids.length} guards proven`);
process.exit(bad ? 1 : 0);
