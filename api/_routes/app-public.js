import { getDb } from '../_lib/mongo.js';
import { adminOrigin } from '../_lib/config.js';
import { route, clientIp } from '../_lib/handler.js';
import { rateKey, rateTake, rateClear } from '../_lib/limit.js';
import { asRead } from '../_lib/listWrite.js';
import { sendPush } from '../_lib/notify.js';
import { codeShape, isWeakCode, identifierOf, phoneKey, emailKey } from '../_lib/clientCode.js';
import { signClient, clientCookie, verifyClient, sessionLead, hashCode, codeMatches, SOFT_LOCK_AT, SOFT_LOCK_MS, HARD_LOCK_AT } from '../_lib/clientSession.js';
import { shareTarget, shareOpenView, shareSubmit, pinMatches, signForm, formCookie, shareTokenStr, NOT_OPEN, PIN_WRONG_LOCK, PIN_LOCK_MS } from '../_lib/formShare.js';

/* The client app's code door (client app job), served by route from the public function: vercel.json rewrites
 * /api/app/:action to /api/showcase?r=app&a=:action, the ride the portal and the concepts take.
 *
 *   GET  /api/app/me                 { signedIn, portal, planner, home, firstName } for this device's vz_client cookie, else
 *                                    { signedIn: false, textRob }: Rob's own number from Settings, for the Forgot it line
 *   GET  /api/app/token?token=x      { step: 'set' | 'signin' | 'in', lock: { hard, minutes } | null } for a portal or planner setup link; an unknown,
 *                                    malformed or switched off token is the same 404. Nothing about the client is in it;
 *                                    'in' only when this device is already signed in as that same client.
 *   POST /api/app/set     { token, code, again }   the first code for that client: four digits twice, never a weak one
 *                                    (api/_lib/clientCode.js); a client who has one is 409. Signs this device in.
 *   POST /api/app/signin  { token, code } or { identifier, code }   a phone (last ten digits) or an email among the leads
 *                                    with a link and a code; no match, two matches and a wrong code are one answer,
 *                                    401 { error: 'did not match' }, after the same scrypt. Five wrong in a row lock the
 *                                    code fifteen minutes, ten lock it until Rob resets it (and push Rob once). The lock is
 *                                    told (423) only to the holder of the link or of the right code.
 *   POST /api/app/signout             clears the cookie on this device.
 *
 * Twenty tries an hour per IP on set and on signin (rate:appset, rate:appsign), so nobody sprays codes across phones.
 * No response carries any part of portal.code.
 *
 * Forms shared by link (portal fixes, M3; api/_lib/formShare.js), no session:
 *   GET  /api/app/share_open?token=x  { title, business, look, sharedBy, pin, full, form } for an open link; every other token
 *                                    (unknown, rotated, off, closed, deleted) is the one 404 { error: "This link isn't open" }.
 *   POST /api/app/share_pin { token, pin }   the PIN, decrypted and compared in constant time; five wrong on one link from one
 *                                    address lock it there fifteen minutes (423); a right one sets vz_form (30 minutes, this form
 *                                    and this share version only) and answers the form.
 *   POST /api/app/share_submit { token, senderName, answers }   one response, with vz_form unless no PIN is asked.
 * Twenty tries an hour per IP on share_open and share_pin (rate:appfopen, rate:appfpin), sixty sends an hour (rate:appfsub). */

const HOUR = 60 * 60 * 1000;
const TRIES_PER_HOUR = 20;
const CODE_TURNS = 8; // more than a lock needs: every turn lost is a try somebody else had counted
const tokenStr = (v) => { const t = String(v ?? '').trim(); return /^[A-Za-z0-9_-]{16,64}$/.test(t) ? t : ''; };
const PROJECTION = { business: 1, isTest: 1, askFor: 1, phone: 1, email: 1, 'showcase.displayName': 1, 'portal.token': 1, 'portal.code': 1, 'portal.homeId': 1, 'planner.token': 1, 'planner.enabled': 1 };
/* The phone and email lookup reads whole top level fields, so the shape is the same under every driver. */
const LOOKUP_PROJECTION = { isTest: 1, business: 1, askFor: 1, phone: 1, email: 1, showcase: 1, portal: 1, planner: 1 };
const notFound = (res) => res.status(404).json({ error: 'not found' });
const noMatch = (res) => res.status(401).json({ error: 'did not match' });
const notOpen = (res) => res.status(404).json({ error: NOT_OPEN });
const hasPortal = (lead) => !!tokenStr(lead?.portal?.token);
const hasPlanner = (lead) => !!(lead?.planner?.enabled && tokenStr(lead?.planner?.token));
const homeOf = (lead) => (hasPortal(lead) ? 'portal' : 'planner');
const firstNameOf = (lead) => String(lead?.askFor || '').trim().split(/\s+/)[0].slice(0, 40);
const minutesLeft = (until, now) => Math.max(1, Math.ceil((until - now) / 60000));

/** The lead behind a setup link: a portal token, or a planner token whose planner is on. Never a business linked under another client. */
async function tokenLead(db, token) {
  if (!token) return null;
  const col = db.collection('call_leads');
  const byPortal = await col.findOne({ 'portal.token': token, deleted: { $ne: true } }, { projection: PROJECTION });
  /* The portal builder: a business linked under another client signs in through that client's code, never a code of its own. */
  if (byPortal) return byPortal.portal?.homeId ? null : byPortal;
  const byPlanner = await col.findOne({ 'planner.token': token, deleted: { $ne: true } }, { projection: PROJECTION });
  if (byPlanner?.portal?.homeId) return null; // nor does its old planner link: one account, one code
  return byPlanner && hasPlanner(byPlanner) ? byPlanner : null;
}
/** The one lead a phone or an email names, among the leads that have a link and a code; none or two is null. */
async function identifierLead(db, raw) {
  const id = identifierOf(raw);
  if (!id) return null;
  const rows = await db.collection('call_leads').find({ deleted: { $ne: true }, 'portal.code.hash': { $exists: true } }).project(LOOKUP_PROJECTION).limit(5000).toArray();
  const hits = rows.filter(l => l?.portal?.code?.hash && (hasPortal(l) || hasPlanner(l)) && (id.kind === 'phone' ? phoneKey(l.phone) === id.key : emailKey(l.email) === id.key));
  return hits.length === 1 ? hits[0] : null;
}
function lockOf(code, now) {
  if (code?.locked) return { hard: true, minutes: 0 };
  const until = Date.parse(code?.lockedUntil || '') || 0;
  return until > now ? { hard: false, minutes: minutesLeft(until, now) } : null;
}
const lockedAnswer = (res, lock) => res.status(423).json({ error: 'locked', hard: lock.hard, minutes: lock.minutes });
function signIn(res, lead, version) {
  res.setHeader('Set-Cookie', clientCookie(signClient(String(lead._id), version)));
  return res.status(200).json({ ok: true, home: homeOf(lead), portal: hasPortal(lead), planner: hasPlanner(lead) });
}
async function limited(db, req, res, scope, max = TRIES_PER_HOUR) {
  const st = await rateTake(db, rateKey(scope, clientIp(req)), { max, windowMs: HOUR });
  if (st.ok) return false;
  res.setHeader('Retry-After', String(st.retryAfter));
  res.status(429).json({ error: 'That is a lot of tries. Give it an hour.' });
  return true;
}

export async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const a = String(req.query?.a || '');
  const db = await getDb();

  if (req.method === 'GET') {
    if (a === 'me') {
      const lead = verifyClient(req) ? await sessionLead(db, req, PROJECTION) : null;
      if (!lead || lead.deleted === true) {
        /* Signed out: the sign in screen's "Forgot it? Text me" needs Rob's own number (Settings > Profile), digits only. Nothing about a client. */
        const profile = await db.collection('settings').findOne({ _id: 'profile' }, { projection: { phone: 1 } });
        const digits = String(profile?.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
        return res.status(200).json({ signedIn: false, textRob: digits.replace(/\D/g, '').length >= 7 ? digits : '' });
      }
      return res.status(200).json({ signedIn: true, portal: hasPortal(lead), planner: hasPlanner(lead), home: homeOf(lead), firstName: firstNameOf(lead) });
    }
    if (a === 'share_open') {
      if (await limited(db, req, res, 'appfopen', 120)) return undefined;
      const target = await shareTarget(db, req.query?.token);
      return target ? res.status(200).json(await shareOpenView(db, req, target)) : notOpen(res);
    }
    if (a === 'token') {
      const lead = await tokenLead(db, tokenStr(req.query?.token));
      if (!lead) return notFound(res);
      const code = lead.portal?.code;
      /* This device is already signed in as the client the link belongs to: straight in, no code asked again. */
      const me = code?.hash && verifyClient(req) ? await sessionLead(db, req, PROJECTION) : null;
      if (me && me.deleted !== true && String(me._id) === String(lead._id)) return res.status(200).json({ step: 'in', lock: null });
      const lock = code?.hash ? lockOf(code, Date.now()) : null;
      return res.status(200).json({ step: code?.hash ? 'signin' : 'set', lock: lock ? { hard: lock.hard, minutes: lock.minutes } : null });
    }
    return notFound(res);
  }

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (a === 'signout') {
    res.setHeader('Set-Cookie', clientCookie('', 0));
    return res.status(200).json({ ok: true });
  }

  if (a === 'share_pin') {
    if (await limited(db, req, res, 'appfpin')) return undefined;
    const target = await shareTarget(db, b.token);
    if (!target) return notOpen(res);
    /* The lock is per link and per address: five wrong in fifteen minutes and that address waits, whatever it types. The try is taken
     * before it is compared, so a handful sent at once are five as well; a right one clears the count. */
    const lockKey = rateKey('appfpinlock', `${shareTokenStr(b.token)}|${clientIp(req)}`);
    const st = await rateTake(db, lockKey, { max: PIN_WRONG_LOCK, windowMs: PIN_LOCK_MS });
    if (!st.ok) return res.status(423).json({ error: 'locked', minutes: Math.max(1, Math.ceil(st.retryAfter / 60)) });
    if (!pinMatches(target.form.share.pinEnc, b.pin)) {
      const left = PIN_WRONG_LOCK - st.hits.length;
      return left > 0 ? res.status(401).json({ error: 'did not match', left }) : res.status(423).json({ error: 'locked', minutes: Math.round(PIN_LOCK_MS / 60000) });
    }
    await rateClear(db, lockKey);
    res.setHeader('Set-Cookie', formCookie(signForm(String(target.form._id), target.form.share.version)));
    return res.status(200).json({ ok: true, ...(await shareOpenView(db, req, target, { unlocked: true })) });
  }

  if (a === 'share_submit') {
    if (await limited(db, req, res, 'appfsub', 60)) return undefined;
    const target = await shareTarget(db, b.token);
    if (!target) return notOpen(res);
    const r = await shareSubmit(db, req, target, b);
    return r.ok ? res.status(200).json(r) : res.status(r.status).json({ error: r.error, missing: r.missing || [] });
  }

  if (a === 'set') {
    if (await limited(db, req, res, 'appset')) return undefined;
    const lead = await tokenLead(db, tokenStr(b.token));
    if (!lead) return notFound(res);
    if (lead.portal?.code?.hash) return res.status(409).json({ error: 'already set' });
    const code = codeShape(b.code);
    if (!code) return res.status(400).json({ error: 'four digits' });
    if (String(b.again ?? '') !== code) return res.status(400).json({ error: 'mismatch' });
    if (isWeakCode(code)) return res.status(400).json({ error: 'weak' });
    const version = (Math.round(Number(lead.portal?.code?.version)) || 0) + 1;
    const { hash, salt } = hashCode(code);
    /* Over exactly what was read: of two sent at the same moment one is the code, and the other hears there is one already. */
    const took = await db.collection('call_leads').updateOne({ _id: lead._id, ...asRead(lead, ['portal.code.hash', 'portal.code.version']) }, { $set: { 'portal.code': { hash, salt, setAt: new Date().toISOString(), version, fails: 0, lockedUntil: '', locked: false }, updatedAt: new Date() } });
    if (!took.matchedCount) return res.status(409).json({ error: 'already set' });
    return signIn(res, lead, version);
  }

  if (a === 'signin') {
    if (await limited(db, req, res, 'appsign')) return undefined;
    const viaToken = !!tokenStr(b.token);
    const lead = viaToken ? await tokenLead(db, tokenStr(b.token)) : await identifierLead(db, b.identifier);
    const given = codeShape(b.code);
    const code = lead?.portal?.code;
    const right = codeMatches(code, given || 'none'); // one scrypt whether or not there is a lead
    if (!lead || !code?.hash) return noMatch(res);
    const now = Date.now();
    const lock = lockOf(code, now);
    if (lock) return viaToken || right ? lockedAnswer(res, lock) : noMatch(res); // a try during a lock is not counted
    /* A try is counted in the same write that answers it, over exactly the count it saw, so guesses sent at the same moment are
     * counted one after another: whoever finds a lock that was not there when they came in is the plain 401, the right code too. */
    const col = db.collection('call_leads');
    for (let turn = 0, held = code; turn < CODE_TURNS; turn += 1) {
      if (turn) held = (await col.findOne({ _id: lead._id }, { projection: { 'portal.code': 1 } }))?.portal?.code;
      if (!held?.hash || held.version !== code.version) return noMatch(res); // reset while it was being checked
      const shut = lockOf(held, now);
      if (shut) return viaToken ? lockedAnswer(res, shut) : noMatch(res);
      const fails = right ? 0 : (Math.round(Number(held.fails)) || 0) + 1;
      const hard = fails >= HARD_LOCK_AT; const soft = !hard && fails > 0 && fails % SOFT_LOCK_AT === 0;
      const set = { 'portal.code.fails': fails, ...(right ? { 'portal.code.lockedUntil': '', 'portal.code.lastSignInAt': new Date(now).toISOString() } : {}),
        ...(hard ? { 'portal.code.locked': true, 'portal.code.lockedUntil': '' } : soft ? { 'portal.code.lockedUntil': new Date(now + SOFT_LOCK_MS).toISOString() } : {}) };
      const took = await col.updateOne({ _id: lead._id, ...asRead({ portal: { code: held } }, ['portal.code.version', 'portal.code.fails']) }, { $set: set });
      if (!took.matchedCount) continue;
      if (right) return signIn(res, lead, code.version);
      if (hard) {
        try {
          const base = adminOrigin();
          const name = String(lead.showcase?.displayName || lead.business || 'A client').slice(0, 120);
          await sendPush(db, { title: `${name}: their code is locked`, body: '10 wrong tries in a row. Reset the code from their record when they ask.', url: `${base}/clients/${encodeURIComponent(String(lead._id))}`, category: 'client', test: lead.isTest === true, tag: `client-code-locked-${String(lead._id)}` });
        } catch { /* the lock holds; the push is a convenience */ }
      }
      return viaToken && (hard || soft) ? lockedAnswer(res, hard ? { hard: true, minutes: 0 } : { hard: false, minutes: Math.round(SOFT_LOCK_MS / 60000) }) : noMatch(res);
    }
    return noMatch(res);
  }

  return notFound(res);
}

/* 24 KB: a shared form's answers (the caps in formFields.js hold each one); the code actions read four digits and a token. */
export default route(handler, { methods: ['GET', 'POST'], admin: false, maxBody: 24 * 1024 });
