/* The test client's checks (desktop job, Part 7): one module, two users, the shape of scripts/stickies-lib.mjs.
 *   scripts/test-client-test.mjs          runs every check against the real api/ and src/
 *   scripts/test-client-guard-proof.mjs   runs it against a copy with ONE guard cut and expects that guard's named check to fail
 *
 * The real handlers over the in memory mongo, the real push door over a stub of web-push, every fetch recorded and answered here, the
 * clock pinned to a Thursday at 11:00 in New York: Google, Stripe and Resend are never reached and nothing is ever sent.
 *
 * Every exclusion is checked with twins: the same record twice, one of them the test client's. The real one must come through and the
 * pretend one must not, so a filter that drops both fails as loudly as one that drops neither. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
export const repoRoot = path.resolve(here, '..');
const NOW = Date.parse('2026-10-15T15:00:00Z'); // 11:00 in New York
const DAY = 864e5; const HOUR = 3600e3; const MIN = 60e3; const TODAY = '2026-10-15';
const PUSH_STUB = "export const calls = [];\nexport default { setVapidDetails() {}, async sendNotification(sub, payload) { calls.push({ to: sub.endpoint, ...JSON.parse(payload) }); return { statusCode: 201 }; } };\n";

/* The reads and pushes a source scan accepts without the filter or the word, each with why. A new one that is neither fails. */
const READS_FROM_REAL = { // file: [a piece of the call, why]
  '_routes/cron-daily.js': [["projects.findOne({ _id: pid })", 'the project of a retainer already read as real'], ["projects.find({ leadId: { $in: wiped", 'of the wiped rows, already real'], ["projects.find({ leadId: String(l._id) })", 'of a row already real'],
    ["leads.find({ _id: { $in: homeOids }", 'the homes of linked rows; the test client links to nobody'], ["leads.find({ _id: { $in: ruleLeadIds", 'the owners of projects already real']],
  '_routes/cron-reminders.js': [["collection(t.coll).findOne({ _id: t._id }", 'the row a reminder just came from']],
  '_lib/coveragePush.js': [["findOne({ amount: row.amount", 'the ledger, not a client']],
  '_lib/email/rules.js': [],
  '_routes/analytics.js': [],
  '_routes/caller.js': [["findOne({ _id, deleted", 'one lead, answered only when callerMay says so'], ["find({ archived: { $ne: true } })", 'looked up by the id of a lead he may see'], ["find({ deleted: { $ne: true }, archived: { $ne: true } })", 'the same'], ["findOne({ _id: lead._id })", 'the lead he just booked']],
  'showcase.js': [],
  '_lib/lists.js': [["find({ _id: { $in: askedOids }", 'which of the asked leads are linked businesses; the test client is dropped beside it']],
};
const PUSHES_ABOUT_NOBODY = ['${n(drafted.length', "title: 'Visualize test'", "title: 'Reminders have not run'", 'imported`', 'finished a session`', '{ kind: \'event\', ...message }', '{ ...message, kind }'];

export async function runTestClient(root = repoRoot) {
  const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'test-client-')); const apiDst = path.join(tmp, 'api');
  fs.cpSync(path.join(root, 'api'), apiDst, { recursive: true });
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
  const stub = path.join(tmp, 'node_modules', 'web-push'); fs.mkdirSync(stub, { recursive: true });
  fs.writeFileSync(path.join(stub, 'package.json'), JSON.stringify({ name: 'web-push', type: 'module', main: 'index.js', version: '0.0.0-test' }));
  fs.writeFileSync(path.join(stub, 'index.js'), PUSH_STUB);
  const envBefore = { ...process.env };
  Object.assign(process.env, { SESSION_SECRET: 'test-not-real', CRON_SECRET: 'cron-test', VAPID_PUBLIC_KEY: 'test-public', VAPID_PRIVATE_KEY: 'test-private' });
  for (const k of ['VERCEL', 'STRIPE_SECRET_KEY', 'RESEND_API_KEY', 'ZAPIER_HOOK_INVOICE', 'CALENDLY_MEETING_LINK', 'CALENDLY_TOKEN', 'CALENDLY_PAT', 'GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN', 'WEB3FORMS_NOTIFY_KEY']) delete process.env[k];

  const RealDate = globalThis.Date; const clock = { now: NOW };
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } };
  const realFetch = globalThis.fetch; const web = []; let made = 0;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url); web.push({ url: u, body: String(init.body || '') });
    const json = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
    if (u.endsWith('/prices')) return json({ id: `price_${++made}` });
    if (u.endsWith('/payment_links')) return json({ id: `plink_${++made}`, url: `https://buy.stripe.com/test_${made}` });
    return json({ id: 'ok' });
  };
  const quiet = console.error; console.error = () => {};

  const out = [];
  const check = (id, desc, pass) => out.push({ id, desc, pass: !!pass });
  let part = 0;
  const section = async (name, fn) => { part++; try { await fn(); } catch (e) { check(`section-${part}`, `${name}: ran to its end (${String(e?.stack || e).split('\n').slice(0, 3).join(' ').slice(0, 260)})`, false); } };

  try {
    const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
    const src = async (rel) => import(pathToFileURL(path.join(root, 'src', rel)).href);
    const { _stores, _reset, _log, getDb } = await load('_lib/mongo.js');
    const db = await getDb();
    const { calls: pushes } = await import(pathToFileURL(path.join(stub, 'index.js')).href);
    const adminIndex = (await load('admin/index.js')).default;
    const showcase = (await load('showcase.js')).default;
    const { signSession } = await load('_lib/auth.js');
    const { TEST_COLLECTIONS } = await load('_lib/testReset.js');
    const { CLIENT_APP_BASE } = await load('_lib/portalModules.js');
    const cookie = `vz_admin=${signSession()}`;
    const signIn = clientSignIn({ load, stores: _stores });

    let ip = 0;
    const fakeRes = () => ({ _status: 200, _json: null, _body: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = JSON.parse(JSON.stringify(p)); this.headersSent = true; return this; }, send(b) { this._body = String(b); this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; return this; }, getHeader(k) { return this._headers[k]; }, end() { this.headersSent = true; return this; } });
    const req = (o) => ({ headers: { 'x-forwarded-for': `203.0.113.${(ip++ % 250) + 1}`, ...(o.cookie ? { cookie: o.cookie } : {}) }, socket: {}, url: '/api/admin/index', method: 'GET', query: {}, ...o });
    const admin = async (r, method, { query = {}, body, withCookie = true, as } = {}) => { const res = fakeRes(); await adminIndex(req({ method, query: { r, ...query }, body, cookie: as || (withCookie ? cookie : '') }), res); return res; };
    const door = async (r, token, body, query = {}) => { const res = fakeRes(); await showcase(req({ method: body ? 'POST' : 'GET', query: { r, ...query }, body, cookie: await signIn(token), url: `/api/${r}` }), res); return res; };
    const reset = (body, opts) => admin('call-leads', 'PATCH', { body: { action: 'test-reset', ...body }, ...opts });

    let n = 0x100; const oid = () => `507f1f77bcf86cd7994${(n++).toString(16).padStart(5, '0')}`;
    const iso = (t) => new RealDate(t).toISOString();
    const copy = (v) => (v instanceof RealDate ? new RealDate(v.getTime()) : Array.isArray(v) ? v.map(copy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
    const rows = (c) => (_stores[c] ||= []);
    const get = (c, id) => rows(c).find(x => String(x._id) === String(id)) || {};
    const clear = () => { _reset(); pushes.length = 0; web.length = 0; };
    const add = (c, doc) => { const d = { _id: oid(), ...copy(doc) }; rows(c).push(d); return String(d._id); };
    const lead = (business, extra = {}) => add('call_leads', { business, askFor: 'Sam Reed', email: `${business.toLowerCase().replace(/[^a-z]/g, '')}@example.com`, phone: '555-0100', stage: 'lead', callStatus: 'not-called', socials: {}, callLog: [], notes: '', createdAt: new RealDate(NOW - 20 * DAY), updatedAt: new RealDate(NOW - 20 * DAY), ...extra });
    /* The same client twice, the second one the test client's, with the same documents. fields and docs may be a function of the lead's id. */
    const twins = (name, fields = {}, docs = {}) => {
      const mk = (word, own) => {
        const _id = oid(); lead(`${word} ${name}`, { _id, ...(typeof fields === 'function' ? fields(_id) : fields), ...own });
        const ids = {}; for (const [c, list] of Object.entries(docs)) ids[c] = (typeof list === 'function' ? list(_id) : list).map(d => add(c, { leadId: _id, ...d, ...own }));
        return { id: _id, ...ids };
      };
      return { real: mk('Real', {}), test: mk('Pretend', { isTest: true }) };
    };
    const names = (text, name) => { const t = String(text || ''); return `${t.includes(`Real ${name}`) ? 'real' : ''}${t.includes(`Pretend ${name}`) ? 'test' : ''}`; };
    const pushText = () => pushes.map(p => `${p.title} ${p.body}`).join('\n');
    const device = (leadId) => add('push_subscriptions', { ...(leadId ? { role: 'client', leadId } : {}), subscription: { endpoint: leadId ? `client:${leadId}` : 'rob', keys: {} }, updatedAt: new RealDate(NOW) });
    const plain = (v) => JSON.stringify(v, (k, x) => (/^(_id|id|token|leadId|projectId|ledgerId|createdAt|updatedAt|.*At|.*Id)$/.test(k) ? undefined : x));

    /* ── 1. Made, one at a time, admin only ─────────────────────── */
    await section('made', async () => {
      clear();
      const T = lead('Pretend Paint', { notes: 'My own note', portal: { pushDevices: 2, pushAt: iso(NOW - DAY) } }); const O = lead('Northside Paint');
      check('admin-only', 'test-reset with no admin cookie is a 401 and nothing changes', (await reset({ id: T, make: true }, { withCookie: false }))._status === 401 && !rows('projects').length && !get('call_leads', T).isTest);
      check('unknown', 'an id nobody has, an operator and no id are the same 404', (await Promise.all([reset({ id: oid(), make: true }), reset({ id: { $ne: '' }, make: true }), reset({ make: true })])).every(r => r._status === 404));
      check('refuses-plain', 'Start fresh on a lead that is not the test client is a 409 and makes nothing', (await reset({ id: T }))._status === 409 && (await reset({ id: T, off: true }))._status === 409 && !rows('posts').length && !get('call_leads', T).isTest);
      _log.length = 0;
      const r = await reset({ id: T, make: true }); const L = get('call_leads', T);
      check('made', 'it answers what it made: a project, twelve posts, two forms and a doc', r._status === 200 && JSON.stringify(r._json.made) === JSON.stringify({ projects: 1, posts: 12, forms: 2, docs: 1 }) && r._json.off === false);
      const docs = TEST_COLLECTIONS.flatMap(c => rows(c));
      check('marked', 'everything it made carries isTest and the lead\'s id, and so does the lead', docs.length === 16 && docs.every(d => d.isTest === true && d.leadId === T) && L.isTest === true && r._json.item?.isTest === true);
      const p = rows('projects')[0];
      check('the-project', 'a website at Build with a paid 250 and an unpaid 250 invoice', p.kind === 'web' && p.stage === 'build' && p.invoices.map(i => `${i.amount} ${i.status}`).join() === '250 paid,250 sent' && p.invoices[1].dueAt === '2026-10-22' && L.purchases.length === 1 && L.purchases[0].projectId === String(p._id));
      const posts = rows('posts');
      check('the-posts', 'twelve posts, eight approved and four waiting, each with its own picture in public/test-client', posts.filter(x => x.status === 'approved').length === 8 && posts.filter(x => x.status === 'review').length === 4 && posts.every((x, i) => x.imageUrl === `${CLIENT_APP_BASE}/test-client/post-${i + 1}.png` && fs.existsSync(path.join(repoRoot, 'public', 'test-client', `post-${i + 1}.png`))));
      check('the-forms', 'one change form and one collect form, sent', rows('forms').map(f => f.mode).sort().join() === 'change,collect' && rows('forms').every(f => f.status === 'sent' && f.fields.length));
      check('the-plan', 'Site Care at 100 with a bill day, social on, the planner and the portal on', L.stage === 'client' && L.retainer.planId === 'site-care' && L.retainer.amount === 100 && L.retainer.billDay === 1 && L.retainer.status === 'active' && L.runsSocial === true && L.planner.enabled === true && !!L.portal.token);
      check('no-code', 'and no code yet: no hash anywhere on the lead or in the answer', !L.portal.code?.hash && !/"(hash|salt)":/.test(JSON.stringify(r._json)));
      check('keeps-who', 'the lead keeps its name, phone, email, notes and devices', L.business === 'Pretend Paint' && L.phone === '555-0100' && L.email === 'pretendpaint@example.com' && L.notes === 'My own note' && L.portal.pushDevices === 2);
      const wrote = _log.filter(x => x.collection === 'call_leads' && !/^(find|count)/.test(x.op)).map(x => `${x.op} ${Object.keys(x.update || {})}`);
      check('set-only', `the lead is only ever written with $set (${[...new Set(wrote)].join(', ')})`, wrote.length > 0 && wrote.every(x => /^\S+One \$set$/.test(x)));
      const two = await reset({ id: O, make: true });
      check('one-at-a-time', 'a second one is a 409 that names the one there is', two._status === 409 && /Pretend Paint/.test(two._json.error) && two._json.testId === T && !get('call_leads', O).isTest && rows('projects').length === 1);
      check('nothing-sent', 'nothing was sent, pushed or asked of Stripe', !web.length && !pushes.length && !rows('email_log').length);
    });

    /* ── 2. The switch belongs to the action ─────────────────────── */
    await section('the switch', async () => {
      clear();
      const T = lead('Pretend Paint', { isTest: true, stage: 'client' }); const O = lead('Northside Paint');
      await admin('call-leads', 'PATCH', { body: { id: O, set: { isTest: true, notes: 'a' } } }); await admin('call-leads', 'PATCH', { body: { id: T, set: { isTest: false, notes: 'b' } } });
      check('patch-cannot', 'the plain PATCH turns it neither on nor off', !get('call_leads', O).isTest && get('call_leads', O).notes === 'a' && get('call_leads', T).isTest === true && get('call_leads', T).notes === 'b');
      await admin('call-leads', 'PATCH', { body: { ids: [O, T], set: { isTest: true, priority: 'hot' } } });
      const added = await admin('call-leads', 'POST', { body: { business: 'New Co', isTest: true } });
      check('create-cannot', 'nor does a new lead or a bulk edit', !get('call_leads', O).isTest && added._status === 200 && !added._json.item?.isTest && rows('call_leads').filter(l => l.isTest === true).length === 1);
      const gone = lead('Old Pretend', { isTest: true, deleted: true, deletedAt: iso(NOW - DAY) });
      const back = await admin('call-leads', 'PATCH', { body: { action: 'restore', id: gone, ids: [gone] } });
      check('restore-second', 'a deleted test client does not come back beside another', back._status === 409 && get('call_leads', gone).deleted === true);
    });

    /* ── 3. Real work is refused ─────────────────────────────────── */
    await section('real work', async () => {
      const bad = [];
      const tryOne = async (what, extra, coll) => { clear(); const id = lead('Busy Co', extra); if (coll) add(coll, { leadId: id, name: 'Real work', title: 'Real work' }); const r = await reset({ id, make: true }); if (r._status !== 409 || !/real work/.test(r._json.error) || get('call_leads', id).isTest || (coll && rows(coll).length !== 1)) bad.push(what); };
      for (const c of TEST_COLLECTIONS) await tryOne(c, {}, c);
      check('refuses-work', `a lead with a project, a post, a quote, a doc, a form or its answers, a concept set, an idea, a print order or an email of its own is refused (${bad.join() || 'all ten'})`, !bad.length && TEST_COLLECTIONS.length === 10);
      bad.length = 0;
      await tryOne('a purchase', { purchases: [{ id: 'x', amount: 10 }] }); await tryOne('a paid invoice', { deal: { invoices: [{ id: 'i', amount: 10, status: 'paid' }] } });
      await tryOne('a Stripe id', { retainer: { amount: 0, stripeSubscriptionId: 'sub_x' } }); await tryOne('a code', { portal: { code: { hash: 'x', salt: 'y', version: 1 } } }); await tryOne('a second business', { portal: { businesses: ['507f1f77bcf86cd799430001'] } });
      check('refuses-money', `nor one with money, a Stripe id, a code or a second business (${bad.join() || 'all five'})`, !bad.length);
      /* Making it writes over these with no Undo, so each one alone is enough to refuse. */
      bad.length = 0;
      const held = [
        ['a monthly plan', { retainer: { planId: 'site-care', amount: 100, status: 'active' } }], ['social', { runsSocial: true }], ['an invoice sent', { deal: { invoices: [{ id: 'i', amount: 10, status: 'sent' }] } }],
        ['a time we talked', { contactLog: [{ type: 'talk', at: iso(NOW - DAY) }] }], ['a call', { callLog: [{ outcome: 'answered', at: iso(NOW - DAY) }] }], ['a callback', { callbackAt: iso(NOW + DAY) }], ['a meeting', { meeting: { date: '2026-11-02', time: '10:00' } }],
        ['a task', { checklists: [{ id: 'l', name: 'To do', items: [{ id: 't', text: 'Send the proof', done: false }] }] }], ['a next step I set', { nextAction: { kind: 'custom', label: 'Send the proof', auto: false } }],
        ['the Clients page of the site', { showcase: { published: true } }], ['a review', { reviews: { testimonials: [{ id: 'r', text: 'Great work' }] } }], ['a declined record', { declined: { at: iso(NOW - DAY), reason: 'no-fit' } }],
        ['a planner link', { planner: { token: 'tokenPLANtokenPLANtoken1' } }], ['a portal link', { portal: { token: 'tokenPORTtokenPORTtoken1' } }], ['a file on the portal', { portal: { documents: [{ id: 'd', name: 'Contract', url: 'https://example.com/a.pdf' }] } }], ['a message', { portal: { messages: [{ at: iso(NOW - DAY), text: 'Hello' }] } }],
      ];
      for (const [what, extra] of held) await tryOne(what, extra);
      check('refuses-held', `nor one with anything it would write over: a plan, a talk, a call, a meeting, a task, a review, a link, a file (${bad.join() || `all ${held.length}`})`, !bad.length);
      clear(); await admin('call-leads', 'POST', { body: { business: 'Brand New Co', stage: 'client' } }); const fresh = String(rows('call_leads')[0]?._id);
      check('takes-a-new-one', 'a client just added by hand, with nothing on it yet, can be made the test client', (await reset({ id: fresh, make: true }))._status === 200 && get('call_leads', fresh).isTest === true);
      get('call_leads', fresh).callLog = [{ outcome: 'answered', at: iso(NOW) }]; await reset({ id: fresh, off: true });
      check('again-after-off', 'and one that was turned off can be made it again, the calls logged on it gone', get('call_leads', fresh).callLog.length === 0 && (await reset({ id: fresh, make: true }))._status === 200);
      clear(); const T = lead('Pretend Paint', { isTest: true, portal: { token: 'tokenTESTtokenTESTtoken1' } }); const O = lead('Northside Paint', { stage: 'client', portal: { token: 'tokenREALtokenREALtoken1' } });
      const link = (home, target) => admin('call-leads', 'PATCH', { body: { action: 'portal', id: home, op: 'link', leadId: target, businessId: target, target } });
      const a = await link(O, T); const b = await link(T, O);
      check('no-linking', `it is one business: nothing links under it and it links under nobody (${a._status} ${b._status})`, a._status === 409 && b._status === 409 && !get('call_leads', T).portal.homeId && !get('call_leads', O).portal.homeId);
    });

    /* ── 4. Start fresh and off ──────────────────────────────────── */
    await section('start fresh', async () => {
      clear();
      const T = lead('Pretend Paint'); const O = lead('Northside Paint');
      add('lists', { name: 'Tuesday', leadIds: [T, O], status: 'open' });
      const first = await reset({ id: T, make: true });
      const was = plain({ lead: get('call_leads', T), ...Object.fromEntries(TEST_COLLECTIONS.map(c => [c, rows(c)])) });
      /* A week of using it: her answers, a code, a tick, more of everything. */
      Object.assign(get('call_leads', T), { checklists: [{ id: 'c', name: 'Portal', items: [{ id: 'i', text: 'Mine' }] }], reviews: { testimonials: [{ rating: 5 }] }, deal: { invoices: [] }, callbackAt: iso(NOW), listId: 'x', contactLog: [{ at: iso(NOW) }] });
      Object.assign(get('call_leads', T).portal, { code: { hash: 'h', salt: 's', version: 4 }, tour: { done: true }, messages: [{ text: 'hi' }], pushDevices: 1 });
      for (const c of TEST_COLLECTIONS) add(c, { leadId: T, isTest: true, name: 'More of it' });
      const mine = add('projects', { leadId: T, name: 'A real one' }); const others = add('posts', { leadId: O, isTest: true, caption: 'On another lead' }); const real = add('posts', { leadId: O, caption: 'A real post' });
      const r = await reset({ id: T, collections: ['call_leads'], filter: {}, leadId: O });
      const L = get('call_leads', T);
      check('fresh-only-its-own', 'a real document on the same lead and a marked one on another lead both stay, whatever the request says', r._status === 200 && !!get('projects', mine).name && !!get('posts', others).caption && !!get('posts', real).caption && rows('call_leads').length === 2);
      check('fresh-clears', 'everything else that was made for it is gone and made again', TEST_COLLECTIONS.every(c => rows(c).every(d => d.name !== 'More of it')) && JSON.stringify(r._json.made) === JSON.stringify(first._json.made) && !rows('form_responses').length && !rows('email_log').length);
      check('fresh-lead', 'the lead starts over: no code (and its old session is out), no walkthrough, messages, tasks, reviews, deal or callback', !L.portal.code.hash && L.portal.code.version === 5 && !L.portal.tour && !L.portal.messages.length && !L.checklists.length && !L.reviews.testimonials && L.deal === null && !L.callbackAt && !L.contactLog.length && L.portal.pushDevices === 1);
      rows('projects').splice(rows('projects').findIndex(d => String(d._id) === mine), 1); rows('posts').splice(0, rows('posts').length, ...rows('posts').filter(d => d.leadId === T)); delete L.portal.code; delete L.portal.pushDevices; delete L.portal.pushAt;
      check('same-twice', 'and it is the same as the first time', plain({ lead: get('call_leads', T), ...Object.fromEntries(TEST_COLLECTIONS.map(c => [c, rows(c)])) }) === was);
      check('off-the-list', 'it is on no dial list', !rows('lists')[0].leadIds.includes(T) && rows('lists')[0].leadIds.includes(O));
      const keep = add('docs', { leadId: T, title: 'A real doc' });
      const off = await reset({ id: T, off: true }); const P = get('call_leads', T);
      check('off', 'turned off it is a plain lead with nothing pretend left, and what is real stays', off._status === 200 && off._json.off === true && P.isTest === false && P.stage === 'lead' && P.retainer === null && !P.planner.enabled && !P.portal.token && P.business === 'Pretend Paint' && TEST_COLLECTIONS.flatMap(c => rows(c)).filter(d => d.leadId === T).length === 1 && !!get('docs', keep).title);
      check('then-another', 'and another lead can be the test client', (await reset({ id: O, make: true }))._status === 200 && get('call_leads', O).isTest === true);
      check('fresh-nothing-sent', 'none of it sent, pushed or asked anything', !web.length && !pushes.length);
    });

    /* ── 4b. It works for real ───────────────────────────────────── */
    await section('works for real', async () => {
      clear(); const T = lead('Pretend Paint'); await reset({ id: T, make: true });
      const L = () => get('call_leads', T); const planner = (await load('planner.js')).default;
      const plan = async (body) => { const res = fakeRes(); await planner(req({ method: body ? 'POST' : 'GET', query: { month: '2026-10' }, body, cookie: await signIn(L().portal.token), url: '/api/planner' }), res); return res; };
      const home = await door('portal', L().portal.token);
      check('works-portal', `its setup link sets a code and the portal opens (${home._status})`, home._status === 200 && !!L().portal.code?.hash);
      const wait = rows('posts').find(p => p.status === 'review'); const read = await plan(); const yes = await plan({ action: 'approve', postId: String(wait._id) });
      check('works-planner', `Posts opens with its pictures and a post can be approved (${read._status} ${yes._status})`, read._status === 200 && /test-client\/post-1\.png/.test(JSON.stringify(read._json)) && yes._status === 200 && get('posts', wait._id).status === 'approved');
      const f = rows('forms').find(x => x.mode === 'collect'); const open = await door('portal', L().portal.token, { action: 'form_get', id: String(f._id) });
      check('works-forms', `and a form (${open._status})`, open._status === 200 && JSON.stringify(open._json).includes(f.fields[0].id));
    });

    /* ── 5. What is made for it afterwards is marked too ─────────── */
    await section('the stamp', async () => {
      clear(); clock.now = NOW;
      const t = twins('Stamp Co', (id) => ({ stage: 'client', planner: { enabled: true, token: `plan${id}` }, portal: { token: `port${id}`, modules: {} } }));
      const both = async (id, desc, make, pick) => {
        const a = await make(t.real); const b = await make(t.test); const x = pick(a, t.real); const y = pick(b, t.test);
        check(id, `${desc}: marked on the test client, never on a real one (${[a, b].map(v => v?._status ?? v?.status ?? '').join(' ').trim() || 'ok'}${b?.error || b?._json?.error ? ` ${b.error || b._json.error}` : ''})`, [a, b].every(v => (v?._status ?? v?.status ?? 200) === 200) && !!x && !!y && x.isTest !== true && y.isTest === true);
      };
      const last = (c) => (a, w) => rows(c).filter(d => String(d.leadId || d.recordId) === w.id).slice(-1)[0];
      const post = (r, body, query) => (w) => admin(r, 'POST', { body: { leadId: w.id, isTest: w === t.real, ...body }, query });
      await both('stamp-projects', 'a new project', post('projects', { name: 'Site', kind: 'web' }), last('projects'));
      await both('stamp-posts', 'a new post', post('posts', { date: TODAY, month: '2026-10', caption: 'Hi' }), last('posts'));
      await both('stamp-quotes', 'a new quote', post('quotes', {}), last('quotes'));
      await both('stamp-docs', 'a new doc', post('docs', { type: 'brief', title: 'Brief', blocks: [] }), last('docs'));
      await both('stamp-forms', 'a new form', post('forms', { templateId: 'website-change' }), last('forms'));
      await both('stamp-ask', 'a question asked', post('forms', { question: 'Which logo?' }, { a: 'ask' }), last('forms'));
      await both('stamp-concepts', 'a new concept set', post('concept-sets', { title: 'Directions' }), last('concept_sets'));
      await both('stamp-orders', 'a print order', post('orders', { items: [] }), last('orders'));
      const planner = (await load('planner.js')).default;
      await both('stamp-ideas', 'an idea they send', async (w) => { const res = fakeRes(); await planner(req({ method: 'POST', body: { action: 'suggest', subject: 'A sale' }, cookie: await signIn(`plan${w.id}`), url: '/api/planner' }), res); return res; }, last('suggestions'));
      await both('stamp-email', 'an email draft', async (w) => admin('email', 'POST', { query: { a: 'send' }, body: { templateId: 'intro_call', recordId: w.id } }), last('email_log'));
      check('stamp-email-lead', 'and the draft carries the lead\'s id there, so Start fresh finds it', rows('email_log').find(d => d.isTest)?.leadId === t.test.id && !rows('email_log').find(d => !d.isTest)?.leadId);
      const F = await load('_lib/forms.js'); const FS = await load('_lib/formShare.js');
      const form = (w) => ({ leadId: w.id, title: 'Tell me', mode: 'collect', status: 'sent', kind: 'form', allowRepeat: true, fields: [{ id: 'q1', type: 'short', label: 'Name', required: false }] });
      await both('stamp-draft', 'an answer half typed', async (w) => { const f = add('forms', form(w)); return F.saveDraft(db, get('call_leads', w.id), get('forms', f), [{ q1: 'Half' }]); }, last('form_responses'));
      rows('form_responses').length = 0;
      await both('stamp-answers', 'answers they send', async (w) => { const f = add('forms', form(w)); return F.submitForm(db, get('call_leads', w.id), get('forms', f), [{ q1: 'All' }], NOW, {}); }, last('form_responses'));
      rows('form_responses').length = 0;
      const consentForm = (w) => ({ ...form(w), fields: [{ id: 'q1', type: 'short', label: 'Words' }, { id: 'ok', type: 'checks', label: 'You can show it', required: true, options: ['Yes'] }], share: { on: true, token: 'shareTOKENshareTOKEN12', pinRequired: false, version: 1 } });
      await both('stamp-share', 'a link answer', async (w) => { const f = add('forms', consentForm(w)); return FS.shareSubmit(db, req({}), { form: get('forms', f), lead: get('call_leads', w.id), home: get('call_leads', w.id) }, { senderName: 'Pat', answers: { q1: 'Good', ok: ['Yes'] } }, NOW); }, last('form_responses'));
const PM = await load('_lib/portalModules.js'); const pick = PM.REORDER_PICK_IDS[0];
      for (const w of [t.real, t.test]) { const own = w === t.test ? { isTest: true } : {}; add('orders', { leadId: w.id, status: 'delivered', items: [{ productId: pick, qty: 1 }], ...own }); add('projects', { leadId: w.id, name: 'Site', kind: 'web', stage: 'build', archived: false, invoices: [], ...own }); Object.assign(get('call_leads', w.id), { retainer: { status: 'active', planId: 'site-care', amount: 100 } }); }
      await both('stamp-reorder', 'a print reorder', (w) => door('portal', `port${w.id}`, { action: 'reorder', items: [{ id: pick, qty: 1 }] }), last('orders'));
      rows('form_responses').length = 0;
      await both('stamp-change', 'a site change they ask for', (w) => door('portal', `port${w.id}`, { action: 'site_change', text: 'Swap the phone number' }), last('form_responses'));
      const Q = (id) => rows('quotes').find(q => q.leadId === id);
      const q = Q(t.test.id); await admin('quotes', 'PATCH', { body: { id: String(q._id), set: { leadId: t.real.id } } }); const movedOut = get('quotes', q._id).isTest;
      await admin('quotes', 'PATCH', { body: { id: String(q._id), set: { leadId: t.test.id } } });
      check('stamp-moves', 'a quote moved to a real lead loses the mark, and gets it back when it moves back', movedOut === false && get('quotes', q._id).isTest === true);
    });

    /* ── 6. Pushes: Rob's say Test:, its own devices hear it plainly ─ */
    await section('pushes', async () => {
      clear();
      const t = twins('Push Co', (id) => ({ stage: 'client', planner: { enabled: true, token: `plan${id}` }, portal: { token: `port${id}`, pushDevices: 1, modules: {} } }), { posts: [{ date: TODAY, month: '2026-10', status: 'approved', kind: 'post', caption: 'x' }] });
      device(''); device(t.real.id); device(t.test.id);
      const planner = (await load('planner.js')).default;
      for (const w of [t.real, t.test]) { const res = fakeRes(); await planner(req({ method: 'POST', body: { action: 'posted', postId: w.posts[0] }, cookie: await signIn(`plan${w.id}`), url: '/api/planner' }), res); }
      const rob = () => pushes.filter(p => p.to === 'rob').map(p => p.title);
      check('push-says-test', `Rob's push about it starts with "Test:" and a real client's does not (${rob().join(' | ')})`, rob().length === 2 && /^Real Push Co/.test(rob()[0]) && /^Test: Pretend Push Co/.test(rob()[1]));
      pushes.length = 0;
      for (const w of [t.real, t.test]) await door('portal', `port${w.id}`, { action: 'message', text: 'Hello' });
      check('push-message', 'their message too', rob().length === 2 && !/^Test:/.test(rob()[0]) && /^Test: /.test(rob()[1]));
      pushes.length = 0;
      for (const w of [t.real, t.test]) await admin('forms', 'POST', { query: { a: 'ask' }, body: { leadId: w.id, question: 'Which logo?' } });
      const own = pushes.filter(p => p.to !== 'rob');
      check('push-own-devices', 'its own phone gets what a client\'s phone gets, with no "Test:"', own.length === 2 && own[1].to === `client:${t.test.id}` && own[0].title === own[1].title && !/Test:/.test(own[1].title));
      pushes.length = 0;
      const { paymentPush } = await load('_lib/coveragePush.js');
      for (const w of [t.real, t.test]) await paymentPush(db, { id: `ev${w.id}`, amount: 250 }, get('call_leads', w.id));
      check('push-paid', `a payment matched to it too (${rob().join(' | ')})`, rob().length === 2 && /^Paid: /.test(rob()[0]) && /^Test: Paid: /.test(rob()[1]));
      /* Every push about one lead says whose it is. */
      const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) files.push(p); } }; walk(apiDst);
      const missing = [];
      for (const f of files) {
        const text = fs.readFileSync(f, 'utf8');
        for (const m of text.matchAll(/(?:await sendPush|: sendPush|enders\.rob)\(/g)) {
          let depth = 0; let end = m.index + m[0].length - 1; for (; end < text.length; end++) { if (text[end] === '(') depth++; else if (text[end] === ')' && !--depth) break; }
          let call = text.slice(m.index, end + 1); const v = /\(db, (\w+)\)$/.exec(call); if (v) call = text.slice(text.lastIndexOf(`const ${v[1]} = {`, m.index), m.index);
          if (!/\btest: /.test(call) && !PUSHES_ABOUT_NOBODY.some(a => call.includes(a))) missing.push(`${path.relative(apiDst, f)}: ${call.slice(0, 90)}`);
        }
      }
      check('push-scan', `every push about one lead passes test (${missing.join(' ; ') || 'all of them'})`, !missing.length);
    });

    /* ── 7. Stripe and email ─────────────────────────────────────── */
    await section('money and email', async () => {
      clear();
      const t = twins('Mail Co', { stage: 'client' }, { projects: [{ name: 'Site', kind: 'web', stage: 'build', invoices: [{ id: 'inv1', label: 'Balance', amount: 250, dueAt: TODAY, status: 'sent', sentAt: '', paidAt: '', note: '' }] }] });
      add('settings', { _id: 'profile', name: 'Rob' });
      process.env.STRIPE_SECRET_KEY = 'sk_test_not_real'; process.env.RESEND_API_KEY = 're_test_not_real';
      const stripe = () => web.filter(c => /api\.stripe\.com/.test(c.url)).length; const mail = () => web.filter(c => /api\.resend\.com/.test(c.url)).length;
      const S = await load('_lib/email/send.js'); const L = await load('_lib/email/log.js'); const Q = await load('_lib/email/queue.js');
      const stamp = { approval: { approvedAt: iso(NOW), approvedBy: 'rob' } };
      const invoice = async (w) => { const ctx = await S.loadContext(db, { recordId: w.id, projectId: w.projects[0], invoiceId: 'inv1' }); return S.sendComposed(db, ctx, { templateId: 'invoice', recordId: w.id, projectId: w.projects[0], invoiceId: 'inv1' }, stamp); };
      const b = await invoice(t.test); const s1 = stripe(); const line = get('projects', t.test.projects[0]).invoices[0];
      check('no-stripe', `its invoice email asks Stripe for nothing and carries no link (${b.status})`, b.status === 200 && s1 === 0 && !line.payUrl && !line.paymentLinkId);
      check('no-number', `nor does it take a number out of the real run (${line.number})`, line.number === 'TEST' && !rows('settings').some(s => /TEST/.test(JSON.stringify(s))));
      await invoice(t.real);
      check('real-stripe', 'a real client\'s makes its link as it always did', stripe() > 0 && /buy\.stripe\.com/.test(get('projects', t.real.projects[0]).invoices[0].payUrl) && /\d/.test(get('projects', t.real.projects[0]).invoices[0].number));
      web.length = 0;
      process.env.ZAPIER_HOOK_INVOICE = 'https://hooks.example/invoice'; get('projects', t.test.projects[0]).invoices[0].payUrl = '';
      const older = async (w) => { web.length = 0; get('projects', w.projects[0]).invoices[0].payUrl = ''; await admin('send-email', 'POST', { body: { kind: 'invoice', leadId: w.id, projectId: w.projects[0], invoiceId: 'inv1' } }); return stripe(); };
      delete process.env.RESEND_API_KEY; const asked = [await older(t.real), await older(t.test)]; process.env.RESEND_API_KEY = 're_test_not_real';
      check('no-stripe-hook', `nor through the older invoice door, which asks for a real one (${asked.join()})`, asked[0] > 0 && asked[1] === 0);
      web.length = 0;
      const ctxOf = (w) => S.loadContext(db, { recordId: w.id });
      const to = async (w, address, cc = []) => S.sendComposed(db, await ctxOf(w), { templateId: 'intro_call', recordId: w.id }, { ...stamp, to: address, cc, confirmDuplicate: true });
      const other = await to(t.test, ['someone.real@example.com']); const copied = await to(t.test, ['pretendmailco@example.com'], ['someone.real@example.com']); const none = mail();
      check('email-address', `an email about it to any other address is refused in plain words (${other.status} ${other.body?.error || ''})`, other.status === 400 && copied.status === 400 && /test client/.test(other.body?.error || '') && none === 0);
      const own = await to(t.test, ['PretendMailCo@example.com']); const elsewhere = await to(t.real, ['someone.real@example.com']);
      check('email-own', 'to its own address it goes, and a real client\'s goes where Rob says', own.status === 200 && elsewhere.status === 200 && mail() === 2);
      web.length = 0;
      const q = await L.writeLog(db, { recordId: t.test.id, templateId: 'onboarding', class: 'transactional', to: ['someone.real@example.com'], subject: 'Queued', text: 'q', html: '<p>q</p>', status: 'queued', sendAt: iso(NOW - MIN), approvedAt: iso(NOW - HOUR), approvedBy: 'rob' });
      await Q.runQueuedSends(db, NOW, { byDay: false });
      check('email-queue', 'one queued to another address before it was the test client goes back to Drafts, not out', mail() === 0 && get('email_log', q._id).status === 'draft' && /test client/.test(get('email_log', q._id).error || ''));
      for (const k of ['STRIPE_SECRET_KEY', 'RESEND_API_KEY', 'ZAPIER_HOOK_INVOICE']) delete process.env[k];
    });

    /* ── 8. The daily job ────────────────────────────────────────── */
    await section('the daily job', async () => {
      clear();
      const inv = (o) => ({ id: oid().slice(-6), label: 'Month 1', amount: 100, status: 'sent', sentAt: iso(NOW - 40 * DAY), paidAt: '', note: '', ledgerId: '', ...o });
      const since = { stage: 'client', clientSince: '2026-01-01' };
      const no = (d) => ({ at: iso(NOW - d * DAY), outcome: 'no-answer', note: '', meeting: '', email: '' });
      const T = {
        bill: twins('Bill Co', { ...since, retainer: { status: 'active', amount: 100, billDay: 10, nextBillAt: '2026-10-10', planId: 'site-care', projectId: '' } }),
        wiped: twins('Wiped Co', { stage: '', clientSince: '2026-01-01' }),
        since: twins('Since Co', { stage: 'client', clientSince: '' }),
        deal: twins('Deal Co', { stage: 'booked', callStatus: 'booked', meeting: { date: TODAY, time: '08:00', type: 'call' } }),
        plan: twins('Plan Co', since, { projects: [{ name: 'Plan', kind: 'web', stage: 'build', archived: false, plan: { months: 3, monthly: 100 }, invoices: [inv({ dueAt: '2026-09-15', status: 'paid' })] }] }),
        cold: twins('Cold Co', { stage: 'lead', priority: 'warm', callStatus: 'no-answer', callLog: [no(3), no(2)] }),
        last: twins('Last Co', since, { projects: [{ name: 'Last', kind: 'web', stage: 'build', archived: false, plan: { months: 2, monthly: 100 }, invoices: [inv({ dueAt: '2026-10-20', status: 'paid' }), inv({ dueAt: '2026-11-20' })] }] }),
        next: twins('Next Co', { stage: 'lead', callStatus: 'callback', callbackAt: iso(NOW - HOUR), callLog: [{ at: iso(NOW - DAY), outcome: 'callback' }] }),
        kick: twins('Kick Co', since, { projects: [{ name: 'Kick', kind: 'web', stage: 'kickoff', archived: false, invoices: [inv({ dueAt: '2026-10-01' })] }] }),
        parked: twins('Parked Co', { stage: 'nurture', nurture: { until: '2026-10-01', reason: 'Later' } }),
        score: twins('Score Co', { industry: 'Barber', intel: { gaps: ['No website'] }, score: -1 }),
        scan: twins('Scan Co', { enrichment: { lastScanAt: iso(NOW - HOUR) }, sourceId: 'x' }),
      };
      const kids = twins('Kid Co', { stage: 'lead' }); const home = lead('Home Co', { ...since, portal: { token: 'homeTOKEN', businesses: [kids.real.id, kids.test.id] } });
      for (const w of [kids.real, kids.test]) get('call_leads', w.id).portal = { homeId: home, shown: true };
      get('call_leads', T.scan.real.id).createdAt = new RealDate(NOW - 3 * HOUR); get('call_leads', T.scan.test.id).createdAt = new RealDate(NOW - HOUR);
      const cron = (await load('_routes/cron-daily.js')).handler; const res = fakeRes();
      await cron({ method: 'GET', query: {}, headers: { authorization: 'Bearer cron-test' }, socket: {} }, res);
      const h = rows('settings').find(s => s._id === 'health') || {};
      const L = (w) => get('call_leads', w.id); const P = (w) => get('projects', w.projects[0]);
      const only = (id, desc, pair, moved) => check(id, `${desc}: the real one, not the test client`, moved(pair.real) && !moved(pair.test));
      check('daily-runs', `the daily job ran (${res._status})`, res._status === 200 && res._json.ok === true);
      only('daily-bills', 'a bill day rolls', T.bill, w => L(w).retainer.nextBillAt === '2026-11-10');
      only('daily-heal', 'a wiped stage heals', T.wiped, w => L(w).stage === 'client');
      only('daily-linked', 'a linked business becomes a client', kids, w => L(w).stage === 'client');
      only('daily-since', 'a client with no start date gets one', T.since, w => !!L(w).clientSince);
      only('daily-deals', 'a booked call an hour past becomes a deal', T.deal, w => L(w).stage === 'deal');
      only('daily-plan', 'a plan\'s next month is drafted', T.plan, w => P(w).invoices.length === 2);
      only('daily-lead-rules', 'two no answers go cold', T.cold, w => L(w).priority === 'cold');
      only('daily-project-rules', 'the last payment asks for the files', T.last, w => /last payment/.test(P(w).nextAction?.label || ''));
      only('daily-next-leads', 'a lead\'s next step is written again', T.next, w => !!L(w).nextAction);
      only('daily-next-projects', 'a project\'s too', T.kick, w => !!P(w).nextAction);
      only('daily-callbacks', 'Callbacks due fills', T.next, w => (rows('lists').find(l => l.system)?.leadIds || []).includes(w.id));
      only('daily-nurture', 'a parked lead comes back to Triage', T.parked, w => L(w).stage === 'triage');
      only('daily-score', 'the score is counted', T.score, w => L(w).score !== -1);
      check('daily-scans', `the scans count one lead (${h.enrichment?.leadsScannedLast24h})`, h.enrichment?.leadsScannedLast24h === 1);
      check('daily-scraper', `the scraper's numbers count one lead, and the newest is the real one (${JSON.stringify(h.scraper)})`, h.scraper?.insertedLast24h === 1 && h.scraper?.insertedLast7d === 1 && h.scraper?.lastInsertAt === iso(NOW - 3 * HOUR));
    });

    /* ── 9. The reminders job, every minute ──────────────────────── */
    await section('the reminders job', async () => {
      clear();
      const task = (text) => [{ id: 'l', name: 'Tasks', items: [{ id: `t${text.length}`, text, done: false, due: iso(NOW - MIN), remindAt: iso(NOW - MIN) }] }];
      const sent = (o) => ({ id: oid().slice(-6), label: 'Balance', amount: 300, status: 'sent', sentAt: iso(NOW - 40 * DAY), dueAt: '2026-10-01', paidAt: '', note: '', ledgerId: '', ...o });
      add('settings', { _id: 'notifications', reminders: { meetings: true, callbacks: true, bills: true, reviews: true, tasks: true }, sentReminderKeys: [] });
      add('settings', { _id: 'cronGates', leadSweepAt: iso(NOW - HOUR), leadSweepMark: NOW - HOUR });
      twins('Callback Co', { callStatus: 'callback', callbackAt: iso(NOW - 2 * MIN), callLog: [{ at: iso(NOW - DAY), outcome: 'callback' }] });
      twins('Meeting Co', { stage: 'booked', callStatus: 'booked', meeting: { date: TODAY, time: '11:00', type: 'call' } });
      twins('Task Co', { checklists: task('Order the sign') });
      twins('Job Co', { stage: 'client' }, { projects: [{ name: 'Job', kind: 'web', stage: 'build', archived: false, invoices: [], checklists: task('Export the files') }] });
      twins('Bill Co', { stage: 'client', retainer: { status: 'active', amount: 120, nextBillAt: TODAY } });
      twins('Ask Co', { stage: 'client' }, { projects: [{ name: 'Done', kind: 'web', stage: 'delivered', archived: false, invoices: [], releasedAt: iso(NOW - 10 * DAY) }] });
      const owed = twins('Owed Co', { stage: 'client' }, { projects: [{ name: 'Site', kind: 'web', stage: 'build', archived: false, invoices: [sent({})] }] });
      twins('Owing Co', { stage: 'deal', callStatus: 'booked', deal: { invoices: [sent({})] } });
      twins('Scraped Co', { stage: 'triage', sourceId: 'x', createdAt: new RealDate(NOW - 10 * MIN) });
      const nudge = twins('Nudge Co', { stage: 'deal', callStatus: 'booked', deal: { checkpoints: { onboardingSent: { at: iso(NOW - 6 * DAY), by: 'rob' } }, invoices: [] } });
      const phone = twins('Phone Co', (id) => ({ stage: 'client', portal: { token: `port${id}`, pushDevices: 1, modules: { money: 'on', approvals: 'on' } } }), { projects: [{ name: 'Site', kind: 'web', stage: 'build', archived: false, invoices: [sent({ dueAt: '2026-10-30' })] }] });
      const today = twins('Today Co', (id) => ({ stage: 'client', planner: { enabled: true, token: `plan${id}`, pushDevices: 1, alerts: { today: true } }, portal: { token: `tod${id}`, modules: {} } }), { posts: [{ date: TODAY, month: '2026-10', status: 'approved', kind: 'post', caption: 'x' }] });
      const due = twins('Due Co', (id) => ({ stage: 'client', portal: { token: `due${id}`, modules: {} } }), { forms: [{ title: 'Tell me', mode: 'collect', status: 'sent', kind: 'form', fields: [{ id: 'q', type: 'short', label: 'Q' }], dueAt: iso(NOW + DAY) }] });
      const kids = twins('Kid Co', { stage: 'client' }, { projects: [{ name: 'Site', kind: 'web', stage: 'build', archived: false, invoices: [sent({ dueAt: '2026-10-30' })] }] });
      const home = lead('Home Co', { stage: 'client', portal: { token: `home${'T'.repeat(20)}`, pushDevices: 1, modules: {}, businesses: [kids.real.id, kids.test.id] } });
      for (const w of [kids.real, kids.test]) get('call_leads', w.id).portal = { token: `kid${w.id}`, homeId: home, shown: true, modules: { money: 'on' } };
      device(''); for (const x of [phone, today, due]) { device(x.real.id); device(x.test.id); } device(home);
      const { runReminders } = await load('_routes/cron-reminders.js');
      const r = await runReminders(db, NOW); const said = pushText();
      check('reminders-run', `the reminders job ran (${r.checked} due, ${pushes.length} pushes)`, r.ok === true && pushes.length > 5);
      const only = (id, desc, name) => check(id, `${desc}: the real one, not the test client (${names(said, name) || 'neither'})`, names(said, name) === 'real');
      only('rem-callback', 'a callback that is due', 'Callback Co'); only('rem-meeting', 'a meeting that starts', 'Meeting Co'); only('rem-task-lead', 'a task on a lead', 'Task Co'); only('rem-task-project', 'a task on a project', 'Job Co');
      only('rem-digest-bill', 'the morning digest\'s bills', 'Bill Co'); only('rem-digest-review', 'and its review asks', 'Ask Co');
      only('rem-overdue-project', 'a late invoice on a project', 'Owed Co'); only('rem-overdue-deal', 'a late invoice on a deal', 'Owing Co'); only('rem-scraped', 'a lead the scraper wrote', 'Scraped Co');
      const drafted = (w) => rows('email_log').some(e => e.recordId === w.id);
      check('rem-email-lead', 'the email rules draft for the real lead only', drafted(nudge.real) && !drafted(nudge.test));
      check('rem-email-project', 'and for the real project only', drafted(owed.real) && !drafted(owed.test));
      const got = (w, re) => pushes.some(p => p.to === `client:${w.id}` && re.test(p.title));
      check('rem-client-push', 'the client push sweep reaches the real client\'s phone only', got(phone.real, /./) && !got(phone.test, /./));
      const kid = pushes.filter(p => p.to === `client:${home}`).map(p => p.url).join(' ');
      check('rem-client-linked', `and the real linked business only (${kid})`, kid.includes(kids.real.id) && !kid.includes(kids.test.id));
      check('rem-today', 'the 9:00 post push reaches the real client\'s phone only', got(today.real, /goes up today/) && !got(today.test, /./));
      check('rem-form-due', 'the day before a form is due too', got(due.real, /due tomorrow/) && !got(due.test, /./));
    });

    /* ── 10. The public site ─────────────────────────────────────── */
    await section('the public site', async () => {
      clear();
      const quote = (o) => ({ id: oid(), name: 'Sam', text: 'Great work from start to end', rating: 5, consent: true, status: 'approved', featured: true, source: 'website', published: true, createdAt: iso(NOW - DAY), approvedAt: iso(NOW - DAY), ...o });
      const t = twins('Shown Co', (id) => ({ stage: 'client', clientSince: '2024-01-01', showcase: { published: true, slug: `slug-${id}`, displayName: '', services: ['Logo'], featured: true } }), { projects: [{ name: 'Site', stage: 'delivered', deliveredAt: iso(NOW - DAY), archived: false, invoices: [] }] });
      const q = twins('Quoted Co', { stage: 'client' }); get('call_leads', q.real.id).reviews = { testimonials: [quote({ rating: 5 })] }; get('call_leads', q.test.id).reviews = { testimonials: [quote({ rating: 1, text: 'Pretend words nobody said' })] };
      const read = async (query = {}) => { const res = fakeRes(); await showcase(req({ query, url: '/api/showcase' }), res); return res; };
      const all = await read(); const text = JSON.stringify(all._json);
      check('site-list', `the client list shows the real one only (${names(text, 'Shown Co')})`, all._status === 200 && names(JSON.stringify(all._json.clients), 'Shown Co') === 'real');
      const slugs = [await read({ slug: `slug-${t.real.id}` }), await read({ slug: `slug-${t.test.id}` })].map(r => r._status).join();
      check('site-slug', `its page is a 404 (${slugs})`, slugs === '200,404');
      check('site-quotes', 'its review is on no page', text.includes('Great work from start') && !text.includes('Pretend words'));
      const drop = (fn) => { for (const c of Object.keys(_stores)) _stores[c] = _stores[c].filter(fn); };
      const with_ = JSON.stringify(all._json.landing?.stats); drop(d => d.isTest !== true); const without = JSON.stringify((await read())._json.landing?.stats);
      check('site-numbers', `clients served, projects delivered and the average are the same without it (${with_})`, !!with_ && with_ === without);
    });

    /* ── 11. Analytics, both copies ──────────────────────────────── */
    await section('analytics', async () => {
      clear();
      twins('Sum Co', { stage: 'client', clientSince: TODAY, createdAt: new RealDate(NOW - DAY), purchases: [{ id: 'p', amount: 500, at: TODAY }], retainer: { status: 'active', amount: 90, nextBillAt: TODAY }, callLog: [{ at: iso(NOW - HOUR), outcome: 'booked' }], meeting: { date: TODAY, time: '10:00' } }, { projects: [{ name: 'Site', packageId: '', kind: 'web', archived: false, invoices: [{ id: 'i', amount: 200, status: 'sent', dueAt: '2026-10-01' }] }] });
      const ask = async () => { const q = await admin('analytics', 'GET', { query: { range: 'month' } }); return { ...q._json, now: undefined }; };
      const bothL = copy(rows('call_leads')); const bothP = copy(rows('projects')); const withIt = JSON.stringify(await ask());
      const real = (list) => list.filter(d => d.isTest !== true);
      _stores.call_leads = real(bothL); _stores.projects = real(bothP); const without = JSON.stringify(await ask());
      _stores.projects = bothP; const projectOnly = JSON.stringify(await ask()); _stores.call_leads = []; _stores.projects = []; const none = JSON.stringify(await ask());
      check('analytics-leads', 'the page\'s numbers are the same without it, and are not empty', withIt === without && without !== none);
      check('analytics-projects', 'its projects add nothing either', projectOnly === without);
      for (const [id, M] of [['analytics-api', await load('_lib/analytics.js')], ['analytics-src', await src('lib/analytics.js')]]) {
        const sum = (l, p) => JSON.stringify(M.computeAnalytics(l, p, { range: 'month', now: NOW }));
        check(id, `${id === 'analytics-src' ? 'the browser\'s' : 'the server\'s'} rules skip it by themselves, lead and project`, sum(bothL, bothP) === sum(real(bothL), real(bothP)) && sum(real(bothL), bothP) === sum(real(bothL), real(bothP)) && sum([], []) !== sum(real(bothL), real(bothP)));
      }
      for (const [id, M] of [['score-api', await load('_lib/score.js')], ['score-src', await src('lib/score.js')]]) {
        const three = (isTest) => [1, 2, 3].map(i => ({ _id: `${isTest}${i}`, stage: 'client', industry: isTest ? 'Pretend trade' : 'Barber', ...(isTest ? { isTest: true } : {}) }));
        const top = JSON.stringify([...M.topClientIndustries([...three(true), ...three(false)])]);
        check(id, `the trades I win most leave it out (${top})`, /barber/i.test(top) && !/pretend/i.test(top));
      }
    });

    /* ── 12. Dial lists and Billy ────────────────────────────────── */
    await section('dial lists and Billy', async () => {
      clear();
      const t = twins('Dial Co', { callStatus: 'callback', callbackAt: iso(NOW - HOUR) }); const ids = [t.real.id, t.test.id];
      const made = await admin('lists', 'POST', { body: { name: 'Tuesday', leadIds: ids } }); const listId = String(made._json?.item?._id);
      check('list-post', 'a new dial list takes the real one only', JSON.stringify(get('lists', listId).leadIds) === JSON.stringify([t.real.id]));
      get('lists', listId).leadIds = []; await admin('lists', 'PATCH', { body: { id: listId, set: { leadIds: ids } } });
      check('list-patch', 'and so does one that is filled later', JSON.stringify(get('lists', listId).leadIds) === JSON.stringify([t.real.id]));
      const A = await load('_lib/lists.js'); get('lists', listId).leadIds = [];
      await A.putOnList(db, ids, get('lists', listId));
      check('list-put', 'the write that puts leads on a list drops it', JSON.stringify(get('lists', listId).leadIds) === JSON.stringify([t.real.id]) && !get('call_leads', t.test.id).listId);
      const S = await src('lib/lists.js');
      check('callbacks-api', 'Callbacks due leaves it out on the server', JSON.stringify(A.callbacksDueIds(rows('call_leads'), NOW)) === JSON.stringify([t.real.id]));
      check('callbacks-src', 'and in the browser', JSON.stringify(S.callbacksDueIds(rows('call_leads'), NOW)) === JSON.stringify([t.real.id]));

      twins('Booked Co', { stage: 'booked', callStatus: 'booked', meeting: { date: '2026-10-20', time: '11:00' }, bookedBy: { who: 'billy', at: iso(NOW - DAY) }, deal: { invoices: [] } });
      await admin('team', 'PATCH', { body: { set: { email: 'billy@example.com', name: 'Billy' } } });
      const passcode = (await admin('team', 'POST', { body: { action: 'reset-passcode' } }))._json?.passcode;
      const login = await admin('caller-door', 'POST', { query: { a: 'login' }, body: { email: 'billy@example.com', passcode }, withCookie: false });
      const as = String(login._headers['Set-Cookie'] || '').split(';')[0];
      const home = (await admin('caller', 'GET', { query: { a: 'home' }, as }))._json || {};
      check('billy-leads', `Billy's leads hold the real one only (${names(JSON.stringify(home.leads), 'Dial Co') || 'neither'})`, names(JSON.stringify(home.leads), 'Dial Co') === 'real');
      check('billy-booked', `and what he booked too (${names(JSON.stringify(home.booked), 'Booked Co') || 'neither'})`, names(JSON.stringify(home.booked), 'Booked Co') === 'real');
      const save = (w) => admin('caller', 'POST', { query: { a: 'contact' }, body: { leadId: w.id, owner: 'Kim' }, as });
      const s = [await save(t.real), await save(t.test)].map(r => r._status).join();
      check('billy-single', `opening or writing it is the 404 a lead that is not there gets (${s})`, s === '200,404' && get('call_leads', t.test.id).askFor === 'Sam Reed');
    });

    /* ── 13. The Clients page and the link picker, in the browser ─── */
    await section('the Clients rules', async () => {
      clear();
      const t = twins('Card Co', { stage: 'client', clientSince: '2026-06-01', retainer: { status: 'active', amount: 100 } }, { projects: [{ name: 'Site', stage: 'build', archived: false, invoices: [{ id: 'i', amount: 200, status: 'sent', dueDate: '2026-10-01' }] }] });
      const C = await src('lib/clientStanding.js'); const facts = rows('call_leads').map(l => C.clientFacts(l, rows('projects').filter(x => x.leadId === String(l._id)), [], NOW));
      const real = facts.filter(f => String(f.lead._id) === t.real.id); const seen = (x) => JSON.stringify(x);
      check('clients-bar', 'the boxes on Clients count the real one only', facts.length === 2 && seen(C.clientBar(facts)) === seen(C.clientBar(real)) && seen(C.clientBar(real)) !== seen(C.clientBar([])));
      check('clients-sections', 'and it is in no section', seen(C.clientSections(facts)) === seen(C.clientSections(real)) && seen(C.clientSections(real)) !== seen(C.clientSections([])));
      const B = await src('lib/portalBuilder.js'); const home = { _id: 'be57c1e000000000000000ff' };
      check('link-picker', 'Link another client never offers it', seen(B.linkable(rows('call_leads'), home).map(l => String(l._id))) === seen([t.real.id]));
    });

    /* ── 14. The export, and no read forgotten ───────────────────── */
    await section('the export and the scan', async () => {
      clear();
      const t = twins('File Co'); const sub = (w, name) => add('submissions', { type: 'start', name, business: name, email: 'a@example.com', linkedLeadId: w, fields: {}, createdAt: new RealDate(NOW - DAY) });
      sub(t.real.id, 'Real File Co'); sub(t.test.id, 'Pretend File Co'); add('submissions', { type: 'contact', name: 'Loose File', fields: {}, createdAt: new RealDate(NOW) });
      const r = await admin('export', 'GET', { query: { type: 'submissions', format: 'csv' } }); const text = String(r._body || JSON.stringify(r._json));
      check('export', `the file leaves out what came in from it (${names(text, 'File Co')})`, names(text, 'File Co') === 'real' && text.includes('Loose File'));
      const bad = [];
      for (const [f, ok] of Object.entries(READS_FROM_REAL)) {
        const s = fs.readFileSync(path.join(apiDst, f), 'utf8');
        const reads = [...s.matchAll(/(?:leads|projects|leadsCol|collection\((?:'(?:call_leads|projects|posts|quotes|forms|concept_sets|docs)'|t\.coll)\))\.(?:find|findOne|countDocuments|aggregate)\(/g)];
        for (const [i, m] of reads.entries()) {
          const call = s.slice(m.index, Math.min(m.index + 160, reads[i + 1]?.index ?? Infinity)); // never the next read's own filter
          if (!/NOT_TEST/.test(call) && !ok.some(([piece]) => call.includes(piece))) bad.push(`${f}: ${call.slice(0, 80)}`);
        }
      }
      check('scan-reads', `no read in the crons, the pushes, the email rules or the numbers forgets the filter (${bad.join(' ; ') || 'none'})`, !bad.length);
    });
  } finally {
    globalThis.Date = RealDate; globalThis.fetch = realFetch; console.error = quiet;
    for (const k of Object.keys(process.env)) if (!(k in envBefore)) delete process.env[k];
    Object.assign(process.env, envBefore);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}
