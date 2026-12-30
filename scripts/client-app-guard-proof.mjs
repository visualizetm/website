#!/usr/bin/env node
/* Each wall of the client app's code door put back as its fault in a copy of api/, in turn: with the fault in place
 * scripts/client-app-test.mjs must exit 1 and fail the check named for it. A fault the test lets through is reported as
 * not proven and the run exits 1. A cut that no longer finds its text is a failed proof too. The repository is never touched.
 *   node scripts/client-app-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });

const CUTS = [
  { name: 'weak-code-accepted', what: 'the server accepts a weak code (isWeakCode in api/_lib/clientCode.js answers no)', file: '_lib/clientCode.js',
    from: 'export function isWeakCode(v) {\n  const c = codeShape(v);', to: 'export function isWeakCode(v) {\n  const c = codeShape(v); if (c) return false;', expect: ['set-weak'] },
  { name: 'code-in-response', what: 'the sign in answer carries portal.code', file: '_routes/app-public.js',
    from: "return res.status(200).json({ ok: true, home: homeOf(lead), portal: hasPortal(lead), planner: hasPlanner(lead) });", to: "return res.status(200).json({ ok: true, home: homeOf(lead), portal: hasPortal(lead), planner: hasPlanner(lead), code: lead.portal?.code });", expect: ['never-send'] },
  { name: 'no-lock-at-5', what: 'five wrong in a row do not lock the code', file: '_lib/clientSession.js',
    from: 'export const SOFT_LOCK_AT = 5;', to: 'export const SOFT_LOCK_AT = 500;', expect: ['soft-lock'] },
  { name: 'no-hard-lock-at-10', what: 'ten wrong in a row do not lock the code until Rob resets it', file: '_lib/clientSession.js',
    from: 'export const HARD_LOCK_AT = 10;', to: 'export const HARD_LOCK_AT = 1000;', expect: ['hard-lock'] },
  { name: 'reset-keeps-devices', what: 'Reset code only unlocks: the code and its version stay, so signed in devices stay in', file: '_routes/client-app.js',
    from: "await col.updateOne({ _id: lead._id }, { $set: { 'portal.code': code, updatedAt: new Date() } });", to: "await col.updateOne({ _id: lead._id }, { $set: { 'portal.code.fails': 0, 'portal.code.locked': false, updatedAt: new Date() } });", expect: ['reset-signout'] },
  { name: 'unknown-phone-differs', what: 'an unknown phone answers 404 instead of the one 401', file: '_routes/app-public.js',
    from: "    if (!lead || !code?.hash) return noMatch(res);", to: "    if (!lead) return notFound(res);\n    if (!code?.hash) return noMatch(res);", expect: ['same-401'] },
  { name: 'cookie-without-version', what: 'the cookie is signed over the lead and the expiry only, not the version', file: '_lib/clientSession.js',
    from: 'const payload = (leadId, version, expiresAt) => `client:${leadId}:${version}:${expiresAt}`;', to: 'const payload = (leadId, version, expiresAt) => `client:${leadId}:${expiresAt}`;', expect: ['cookie-version'] },
  { name: 'token-reads-data', what: 'a setup link alone reads the client (their first name and business)', file: '_routes/app-public.js',
    from: "return res.status(200).json({ step: code?.hash ? 'signin' : 'set', lock: lock ? { hard: lock.hard, minutes: lock.minutes } : null });", to: "return res.status(200).json({ step: code?.hash ? 'signin' : 'set', lock: lock ? { hard: lock.hard, minutes: lock.minutes } : null, firstName: firstNameOf(lead), business: lead.business });", expect: ['token-data'] },
  { name: 'planner-reads-token', what: 'the planner reads the client by the token when there is no session', file: 'planner.js',
    from: "  if (!home) return { signIn: true };\n  if (home.deleted === true", to: "  if (!home) { const t = String(req.query?.token || ''); const byToken = t ? await db.collection('call_leads').findOne({ 'planner.token': t, deleted: { $ne: true } }) : null; if (!byToken) return { signIn: true }; return { home: byToken, lead: byToken }; }\n  if (home.deleted === true", expect: ['token-alone'] },
  { name: 'portal-reads-token', what: 'the portal reads the client by the token when there is no session', file: '_routes/portal-public.js',
    from: "  if (!lead) return { signIn: true };\n  return tokenStr", to: "  if (!lead) { const t = tokenStr(req.query?.token); const byToken = t ? await db.collection('call_leads').findOne({ 'portal.token': t, deleted: { $ne: true } }, { projection: PROJECTION }) : null; return byToken || { signIn: true }; }\n  return tokenStr", expect: ['token-alone'] },
  { name: 'preview-stamps', what: "Rob's portal preview counts as the client's view", file: '_routes/portal-public.js',
    from: "    const st = preview ? { exceeded: true } : await rateState(db, key, { max: 1, windowMs: HOUR });", to: "    const st = await rateState(db, key, { max: 1, windowMs: HOUR });", expect: ['preview-no-stamp'] },
  { name: 'preview-public', what: "the preview route reachable without the admin cookie", file: 'admin/index.js',
    from: "  'client-app': route(clientApp, { methods: ['GET', 'POST'], maxBody: 4 * 1024 }),", to: "  'client-app': route(clientApp, { methods: ['GET', 'POST'], admin: false, maxBody: 4 * 1024 }),", expect: ['preview-admin'] },
  { name: 'email-keeps-token', what: 'an email carries the setup link with the token after the client has a code', file: '_lib/portalModules.js',
    from: "export const codeIsSet = (client) => { const c = client?.portal?.code; return !!(c && (c.hash || c.set === true)); };", to: "export const codeIsSet = () => false;", expect: ['email-no-token'] },
  { name: 'no-ip-limit', what: 'the per IP limiter on the sign in door removed', file: '_routes/app-public.js',
    from: "    if (await limited(db, req, res, 'appsign')) return undefined;\n", to: '\n', expect: ['ip-limit'] },
  { name: 'no-dummy-scrypt', what: 'no lead means no scrypt, so a miss answers faster than a wrong code', file: '_lib/clientSession.js',
    from: "export function codeMatches(stored, given) {\n", to: "export function codeMatches(stored, given) {\n  if (!stored?.hash) return false;\n", expect: ['same-work'] },
  { name: 'right-code-keeps-fails', what: 'a right code does not clear the count of wrong ones', file: '_routes/app-public.js',
    from: "const set = { 'portal.code.fails': fails, ...(right", to: "const set = { ...(right ? {} : { 'portal.code.fails': fails }), ...(right", expect: ['fails-clear'] },
  /* Many at once: read first and counted later, as it was. */
  { name: 'tries-counted-later', what: 'the per IP limiter reads the count and writes it back later, so tries sent at once never see each other', file: '_lib/limit.js',
    from: "  const col = db.collection('settings'); const now = Date.now();\n", to: "  const col = db.collection('settings'); const now = Date.now();\n  { const st = await rateState(db, key, { max, windowMs }); if (st.exceeded) return { ok: false, hits: st.hits, retryAfter: st.retryAfter }; await rateHit(db, key, st.hits); return { ok: true, hits: [...st.hits, now], retryAfter: 0 }; }\n", expect: ['burst-ip'] },
  { name: 'code-counted-later', what: 'a try answered on the count it read, whatever was counted since', file: '_routes/app-public.js',
    from: "{ _id: lead._id, ...asRead({ portal: { code: held } }, ['portal.code.version', 'portal.code.fails']) }", to: "{ _id: lead._id }", expect: ['burst-code'] },
  { name: 'code-reset-under', what: 'a code reset while it was being checked still signs in', file: '_routes/app-public.js',
    from: "      if (!held?.hash || held.version !== code.version) return noMatch(res); // reset while it was being checked\n", to: '', expect: ['burst-reset'] },
  { name: 'reset-keeps-pushes', what: "Reset code leaves the client's phones on, so a signed out phone still gets the pushes", file: '_routes/client-app.js',
    from: "    await db.collection('push_subscriptions').deleteMany({ role: 'client', leadId: String(lead._id) });\n", to: '', expect: ['reset-pushes'] },
  { name: 'reset-every-phone', what: "Reset code forgets every client's phones", file: '_routes/client-app.js',
    from: "deleteMany({ role: 'client', leadId: String(lead._id) })", to: "deleteMany({ role: 'client' })", expect: ['reset-pushes'] },
  { name: 'crm-reads-hash', what: 'the CRM list read returns portal.code whole, hash and salt', file: '_lib/clientSession.js',
    from: "export function withoutCode(lead) {\n", to: "export function withoutCode(lead) {\n  return lead;\n", expect: ['crm-read', 'backup'] },
  { name: 'linked-planner-link', what: "a linked business's old planner link opens the code door and gives it a code of its own", file: '_routes/app-public.js',
    from: "  if (byPlanner?.portal?.homeId) return null; // nor does its old planner link: one account, one code\n", to: '', expect: ['linked-link'] },
  { name: 'crm-drops-code', what: 'a portal save from the CRM drops the code (the carry forward removed)', file: '_routes/call-leads.js',
    from: "        ...(had.code && typeof had.code === 'object' ? { code: had.code } : {}),", to: '', expect: ['crm-carry'] },
];

let unproven = 0;
for (const c of CUTS) {
  const dir = fs.mkdtempSync(path.join(tmpBase, 'clientapp-cut-'));
  try {
    fs.cpSync(path.join(repoRoot, 'api'), path.join(dir, 'api'), { recursive: true });
    const p = path.join(dir, 'api', c.file);
    const src = fs.readFileSync(p, 'utf8');
    if (!src.includes(c.from)) { unproven++; console.log(`FAIL ${c.name}: the cut's text is not in api/${c.file} any more`); continue; }
    fs.writeFileSync(p, src.replace(c.from, c.to));
    const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'client-app-test.mjs')], { env: { ...process.env, API_SRC: path.join(dir, 'api') }, encoding: 'utf8', timeout: 300000 });
    const out = r.stdout || '';
    const failLines = out.split('\n').filter(l => l.startsWith('FAIL '));
    const named = c.expect.every(id => failLines.some(l => l.includes(`[${id}]`)));
    const good = r.status === 1 && named;
    if (!good) unproven++;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${c.name}: ${good ? `${failLines.length} check(s) fail` : `exit ${r.status}, expected ${c.expect.join(' and ')} to fail`}  (${c.what})`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
console.log(unproven ? `\n${unproven} cut(s) not proven.` : `\nall ${CUTS.length} cuts are caught.`);
process.exit(unproven ? 1 : 0);
