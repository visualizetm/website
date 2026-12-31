/* The client portal checks (client portal, prompt 1), as one function over an api/ tree so
 * scripts/portal-test.mjs runs them on the real source and scripts/portal-guard-proof.mjs
 * runs them on a copy with one guard cut out. Every check carries the guard it proves, or
 * null for a plain assertion. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
export const repoRoot = path.resolve(here, '..');

const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[String(k).toLowerCase()] = v; }, end() { this.headersSent = true; } });
const LEAD = '507f1f77bcf86cd799439061';
const OTHER = '507f1f77bcf86cd799439062';
/* The prompt's forbidden keys: no card payload may carry any of them. */
export const FORBIDDEN_KEYS = ['_id', 'email', 'phone', 'purchases', 'invoices', 'notes', 'checklists', 'ledgerId', 'note', 'stripeEventId', 'schedule', 'link', 'deliverables', 'testimonials', 'asks', 'token'];
const PRIVATE = ['555-0199', 'owner@sharpless.example', 'internal only note', 'https://drive.example/private', LEAD, 'inv-9001', 'purchase-77', 'ledger-77'];
const keysDeep = (v, out = new Set()) => { if (Array.isArray(v)) v.forEach(x => keysDeep(x, out)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); } return out; };

export async function runPortal(apiSrc = path.join(repoRoot, 'api')) {
  const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'portal-')); const apiDst = path.join(tmp, 'api');
  fs.cpSync(apiSrc, apiDst, { recursive: true });
  /* MongoDB keeps planner when a list read asks for planner.enabled; the fake's list read drops it, and every linked business is read by one, so this copy keeps it. */
  const fake = fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8');
  const nested = fake.replace("(k === '_id' || proj[k])", "(k === '_id' || proj[k] || Object.keys(proj).some(p => p.startsWith(`${k}.`)))");
  if (nested === fake) throw new Error('the fake database changed: look at how its list read projects a nested key');
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), nested);
  /* Every push the doors make to Rob, kept as asked; the real sendPush runs after it. */
  const robSent = []; globalThis.__portalRob = robSent;
  const nt = path.join(apiDst, '_lib', 'notify.js'); const ntSrc = fs.readFileSync(nt, 'utf8'); const ntHead = 'export async function sendPush(db, message, opts = {}) {';
  if (!ntSrc.includes(ntHead)) throw new Error('sendPush changed: look at how this test keeps what Rob is sent');
  fs.writeFileSync(nt, ntSrc.replace(ntHead, `${ntHead}\n  globalThis.__portalRob?.push(message);`));
  process.env.SESSION_SECRET = 'test-not-real'; delete process.env.VERCEL; delete process.env.VAPID_PRIVATE_KEY; delete process.env.CALENDLY_MEETING_LINK;
  const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
  const { _stores, _reset, _log } = await load('_lib/mongo.js');
  const showcase = (await load('showcase.js')).default;
  const adminIndex = (await load('admin/index.js')).default;
  const { signSession } = await load('_lib/auth.js');
  const reg = await load('_lib/portalModules.js');
  const results = [];
  const ok = (c, m, guard = null) => { results.push({ ok: !!c, msg: m, guard }); };
  const cookie = `vz_admin=${signSession()}`;
  const admin = async (body, r = 'call-leads', method = 'PATCH') => { const req = { method, query: { r }, body, headers: { cookie, 'x-forwarded-for': '203.0.113.9' }, url: '/api/admin/index', socket: {} }; const res = fakeRes(); try { await adminIndex(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
  /* The client app (client app job): the portal's door reads the client from the vz_client cookie, so a call with a token signs
   * that client in first (scripts/client-signin.mjs, through the real code door) and sends the cookie; { bare: true } in the
   * headers sends the token alone, the way a link with no session would. */
  const signIn = clientSignIn({ load, stores: _stores });
  const appDoor = async (method, a, query = {}, body) => { const req = { method, query: { r: 'app', a, ...query }, body, headers: { 'x-forwarded-for': '203.0.113.10' }, url: '/api/app', socket: {} }; const res = fakeRes(); try { await showcase(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
  const pub = async (method, query = {}, body, headers = {}) => { const { bare, ...hdrs } = headers || {}; const sess = !bare && !hdrs.cookie && typeof query?.token === 'string' ? await signIn(query.token) : ''; const req = { method, query: { r: 'portal', ...query }, body, headers: { 'x-forwarded-for': '203.0.113.9', ...(sess ? { cookie: sess } : {}), ...hdrs }, url: '/api/portal', socket: {} }; const res = fakeRes(); try { await showcase(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
  const lead = () => _stores.call_leads.find(l => String(l._id) === LEAD);
  const profile = () => _stores.settings.find(s => s._id === 'profile');
  const seed = () => {
    _reset();
    _stores.call_leads = [
      { _id: LEAD, business: 'Sharpless Detailing', stage: 'client', askFor: 'Dan the owner', phone: '555-0199', email: 'owner@sharpless.example', notes: 'internal only note', links: { drive: 'https://drive.example/private' }, purchases: [{ id: 'purchase-77' }], invoices: [{ id: 'inv-9001' }], brand: { primary: '#1d4ed8', colors: ['#fff'] }, showcase: { published: true, slug: 'sharpless-detailing', displayName: 'Sharpless Detailing', logoUrl: 'https://img.example/sharpless.png' }, checklists: [{ id: 'l1', name: 'Kickoff', tasks: [] }] },
      { _id: OTHER, business: 'SS Guns and Ammo', stage: 'client', showcase: { published: false, slug: '' }, checklists: [] },
    ];
    _stores.orders = [];
    _stores.projects = [
      { _id: 'p1', leadId: LEAD, name: 'Website', kind: 'website', stage: 'design', createdAt: '2026-09-01T00:00:00.000Z', invoices: [
        { id: 'inv-9000', label: 'Deposit', amount: 350, dueAt: '2026-09-01', status: 'paid', sentAt: '2026-08-30T00:00:00.000Z', paidAt: '2026-09-01T12:00:00.000Z', note: 'internal only note', ledgerId: 'ledger-77' },
        { id: 'inv-9001', label: 'Balance', amount: 350, dueAt: '2026-10-20', status: 'sent', sentAt: '2026-10-01T00:00:00.000Z', paidAt: '', note: 'internal only note' },
      ] },
      { _id: 'p0', leadId: LEAD, name: 'Old logo', kind: 'brand', stage: 'delivered', deliveredAt: '2026-02-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', invoices: [{ id: 'inv-8000', label: 'Logo', amount: 300, dueAt: '2026-01-05', status: 'paid', sentAt: '2026-01-01T00:00:00.000Z', paidAt: '2026-01-05T00:00:00.000Z' }] },
    ];
    _stores.settings = [{ _id: 'profile', name: 'Rob', phone: '555 0100', email: 'contact@visualizeclients.com', calendlyLink: 'https://calendly.com/visualize/call', hours: 'Weekdays 9 to 5',
      payMethods: { stripe: 'https://buy.stripe.com/test', cashapp: 'visualize', venmo: 'visualize', zelle: 'pay@visualizeclients.com', zelleKind: 'email' }, retainerLinks: { 'content-kit': 'https://buy.stripe.com/content-kit', 'site-care': '', growth: '', 'ad-creatives': '' } }];
  };
  const cardIds = (res) => (res._json?.cards || []).map(c => c.id).join(',');
  const card = (res, id) => (res._json?.cards || []).find(c => c.id === id);

  /* 1. the mirror and the registry contract */
  const body = (p) => fs.readFileSync(p, 'utf8').split('export const PORTAL_MODULE_IDS')[1];
  ok(body(path.join(repoRoot, 'src', 'shared', 'portalModules.js')) === body(path.join(apiSrc, '_lib', 'portalModules.js')), 'api/_lib/portalModules.js is src/shared/portalModules.js below PORTAL_MODULE_IDS');
  ok(reg.PORTAL_MODULES.every(m => typeof m.id === 'string' && typeof m.title === 'string' && Number.isFinite(m.order) && typeof m.sensitive === 'boolean' && reg.PORTAL_STATE_IDS.includes(m.defaultState) && typeof m.auto === 'string' && Array.isArray(m.fields) && typeof m.resolve === 'function'), 'every module carries id, title, order, sensitive, defaultState, auto, fields and resolve');
  ok(reg.PORTAL_MODULES.map(m => m.id).sort().join(',') === [...reg.PORTAL_MODULE_IDS].sort().join(','), 'PORTAL_MODULE_IDS names exactly the registered modules');
  ok(Object.keys(reg.PORTAL_TEMPLATES).sort().join(',') === [...reg.PORTAL_TEMPLATE_IDS].sort().join(',') && Object.values(reg.PORTAL_TEMPLATES).every(t => Object.entries(t).every(([k, v]) => reg.PORTAL_MODULE_IDS.includes(k) && k !== 'home' && reg.PORTAL_STATE_IDS.includes(v))), 'the three templates set only known modules to known states, never home');

  /* 2. the token: minted on the first ask, 24 characters, carried forward, regenerated on request, the old link dead */
  seed();
  let r = await admin({ id: LEAD, set: { portal: {} } });
  const t1 = lead().portal?.token;
  ok(r._status === 200 && typeof t1 === 'string' && t1.length === 24 && /^[A-Za-z0-9_-]+$/.test(t1), `Generate portal link mints a 24 character URL safe token (${r._status}, ${t1})`, 'mint');
  ok(lead().portal.views === 0 && lead().portal.createdAt && lead().portal.regeneratedAt === '' && lead().portal.pin === '' && Array.isArray(lead().portal.documents), 'views start at 0, createdAt is stamped, regeneratedAt and pin empty, documents an array');
  r = await admin({ id: LEAD, set: { portal: { token: 'attacker-chosen-token-123456', views: 99, lastViewedAt: '2020-01-01', createdAt: '1999-01-01' } } });
  ok(lead().portal.token === t1 && lead().portal.views === 0 && !lead().portal.lastViewedAt && lead().portal.createdAt !== '1999-01-01', 'a later portal write carries the token forward and never takes the token, views, lastViewedAt or createdAt from the request', 'carry-forward');
  r = await admin({ id: LEAD, set: { portal: { regenerate: true } } });
  const t2 = lead().portal.token;
  ok(t2 && t2 !== t1 && t2.length === 24 && lead().portal.regeneratedAt, 'Regenerate mints a new token and stamps regeneratedAt', 'regenerate');
  let dead = await pub('GET', { token: t1 });
  let live = await pub('GET', { token: t2 });
  /* The client app: the old link opens no code door any more (404 there) and signs no one in (the portal's 401), the new one resolves. */
  const deadDoor = await appDoor('GET', 'token', { token: t1 });
  ok(dead._status === 401 && deadDoor._status === 404 && live._status === 200, `the old token is dead (${dead._status}, the code door ${deadDoor._status}) and the new one resolves (${live._status})`, 'token-dead');
  const none = await pub('GET', {}); const mal = await pub('GET', { token: 'short' }); const unknown = await pub('GET', { token: 'unknown_token_abcdefghijklmnop' }); const alone = await pub('GET', { token: t2 }, undefined, { bare: true });
  ok([none, mal, unknown, dead, alone].every(x => `${x._status} ${JSON.stringify(x._json)}` === '401 {"error":"sign in"}'), 'no token, a malformed one, an unknown one, a dead one and a live one with no session are the same 401 bytes', 'token-required');
  _stores.call_leads.find(l => String(l._id) === LEAD).deleted = true;
  const gone = await pub('GET', { token: t2 });
  ok(gone._status === 404, 'a deleted record is the same 404', 'deleted-404');
  delete _stores.call_leads.find(l => String(l._id) === LEAD).deleted;

  /* 3. GET resolves exactly the whitelist */
  const top = Object.keys(live._json || {}).sort().join(',');
  ok(top === 'cards,client,needs,paid,pinned,tour,unlocked', `GET answers exactly { client, cards, pinned, unlocked, paid, needs, tour } (${top})`, 'get-whitelist'); // portal next: the one list, and the walkthrough while it is unfinished
  const ck = Object.keys(live._json?.client || {}).sort().join(',');
  ok(ck === 'brandHex,business,firstName,logoUrl', `client is exactly { firstName, business, logoUrl, brandHex } (${ck})`, 'get-whitelist');
  ok(live._json?.client?.firstName === 'Dan' && live._json.client.business === 'Sharpless Detailing' && live._json.client.logoUrl === 'https://img.example/sharpless.png' && live._json.client.brandHex === '#1d4ed8', `the values are the first name, the business, the logo and the first brand colour (${JSON.stringify(live._json?.client)})`);
  const flat = JSON.stringify(live._json);
  ok(PRIVATE.every(v => !flat.includes(v)), 'no private value (phone, email, notes, drive link, invoice, purchase, the record id) leaks through GET', 'get-whitelist');
  const found = [...keysDeep(live._json?.cards || [])].filter(k => FORBIDDEN_KEYS.includes(k));
  ok(found.length === 0, `no card payload carries ${FORBIDDEN_KEYS.join(', ')} (${found.join(',') || 'none'})`, 'card-fields');
  for (const c of live._json?.cards || []) { const m = reg.portalModuleOf(c.id); const extra = Object.keys(c).filter(k => !['id', 'title', 'sensitive', 'locked', ...(m?.fields || [])].includes(k)); ok(m && extra.length === 0, `card ${c.id} carries only its module's fields (${extra.join(',') || 'none extra'})`, 'card-fields'); }
  ok(lead().portal.views === 1 && lead().portal.lastViewedAt, 'the first GET counts one view and stamps lastViewedAt', 'view-count');
  await pub('GET', { token: t2 }); await pub('GET', { token: t2 });
  ok(lead().portal.views === 1, 'two more reads in the same hour do not count again (rate:pview)', 'view-debounce');

  /* 4. the cards all Auto: every module with data renders, in order; the home line reads the newest active project */
  ok(cardIds(live) === 'home,pay,invoices,progress,brand_kit,referral,showcase,retainer,book,notifications,contact', `all Auto with data, in the home order: home, pay, invoices (portal revamp), progress, brand kit, referral, showcase, retainer, book, notifications, contact; documents (empty) and plan (no schedule) do not render (${cardIds(live)})`, 'auto-empty');
  ok(card(live, 'home')?.status === 'Website: Design', `home's status line is the newest active project and its stage label (${card(live, 'home')?.status})`, 'home-status');
  ok(card(live, 'contact')?.sms === 'sms:5550100' && card(live, 'contact')?.mailto === 'mailto:contact@visualizeclients.com' && card(live, 'contact')?.instagram === 'visualizetm' && card(live, 'contact')?.hours === 'Weekdays 9 to 5', `contact carries ready sms: and mailto: hrefs, the Instagram handle and my hours (${JSON.stringify(card(live, 'contact'))})`);
  ok(card(live, 'book')?.url === 'https://calendly.com/visualize/call', 'book carries the Calendly link from Settings, Profile');
  ok(card(live, 'showcase')?.url === 'https://visualizestudio.org/projects/sharpless-detailing' && /Share|made with Visualize/i.test(card(live, 'showcase')?.message || ''), 'showcase carries the public showcase link and a share line');
  _stores.projects = _stores.projects.filter(p => p._id !== 'p1');
  let r2 = await pub('GET', { token: t2 });
  ok(card(r2, 'home')?.status === 'All set', `no active project: the status line is All set (${card(r2, 'home')?.status})`, 'home-status');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); let t3 = lead().portal.token;

  /* 4b. money (prompt 2): the pay card, its methods and links, the schedule, the plan card, the retainer card, the paid thanks */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tM = lead().portal.token;
  let rm = await pub('GET', { token: tM });
  let pay = card(rm, 'pay');
  ok(pay && pay.label === 'Balance' && pay.amount === 350 && pay.amountText === '$350' && pay.due === '2026-10-20' && pay.plan === false, `the pay card is the open, sent invoice (${JSON.stringify({ label: pay?.label, amount: pay?.amount, due: pay?.due })})`);
  ok(pay && pay.methods.map(m => m.id).join(',') === 'card,cashapp,venmo,zelle', `the four ways to pay, in order (${pay?.methods?.map(m => m.id).join(',')})`, 'pay-methods');
  ok(pay && pay.methods[1].url === 'https://cash.app/$visualize/350' && pay.methods[2].url === 'https://venmo.com/u/visualize?txn=pay&amount=350&note=Balance', `Cash App and Venmo links carry the amount and the label (${pay?.methods?.[1]?.url}, ${pay?.methods?.[2]?.url})`, 'pay-links');
  ok(pay && pay.methods[3].copy === 'pay@visualizeclients.com' && pay.methods[3].kind === 'email' && !pay.methods[3].url && /confirm/.test(pay.methods[3].line), 'Zelle is an address to copy, no link, with the confirm line', 'pay-methods');
  ok(pay && pay.hint === 'Sent one of these? It shows as paid once I see it.', 'the quiet line under the manual rows');
  /* Invoices (portal revamp): paid of the total across the client's projects, one line, a row per sent line; no invoice id, no note, no ledger key. */
  { const inv = card(rm, 'invoices');
    ok(inv && inv.paid === 650 && inv.total === 1000 && inv.paidText === '$650' && inv.totalText === '$1,000' && inv.pct === 65 && inv.line === '$350 left.', `the summary is paid of the total with one line, and what is late is never "due before launch" (${JSON.stringify(inv && { paid: inv.paid, total: inv.total, pct: inv.pct, line: inv.line })})`, 'invoices-summary');
    const later = JSON.parse(JSON.stringify(_stores.projects)); later.forEach(p => (p.invoices || []).forEach(l => { if (l.label === 'Balance') l.dueAt = '2099-01-01'; }));
    ok(reg.portalCards(lead(), later, { profile: profile(), meetingLink: '' }, { unlocked: true }).find(c => c.id === 'invoices')?.line === '$350 left, due before launch.', 'and with nothing late it says due before launch', 'invoices-summary');
    ok(inv && inv.rows.map(r => `${r.label}:${r.status}`).join(',') === 'Logo:paid,Deposit:paid,Balance:past-due' && inv.rows.every((r, i) => r.id === `r${i + 1}`), `a row per sent line in due order, each keyed by its place (${inv?.rows?.map(r => `${r.id}:${r.label}:${r.status}`).join(',')})`, 'invoices-rows');
    ok(inv && inv.rows[0].methods.length === 0 && inv.rows[2].methods.map(m => m.id).join(',') === 'card,cashapp,venmo,zelle', 'a paid row has no way to pay; an open one has the four', 'invoices-rows');
    ok(inv && !/inv-9|ledger|internal only|stripeEventId/.test(JSON.stringify(inv)), 'no invoice id, ledger key or note in the invoices card', 'invoices-private');
    const lockedInv = reg.portalCards(lead(), _stores.projects, { profile: profile(), meetingLink: '' }, { unlocked: false }).find(c => c.id === 'invoices');
    ok(lockedInv && lockedInv.locked === true && lockedInv.rows === undefined, 'with a PIN and no unlock the invoices card is locked and empty', 'pin-gate'); }
  ok(pay && pay.methods[0].url === 'https://buy.stripe.com/test' && /enter \$350/.test(pay.methods[0].line), `no link on the invoice: the Settings link with the amount in the line (${pay?.methods?.[0]?.line})`, 'pay-link-invoice');
  _stores.projects.find(p => p._id === 'p1').invoices[1].payUrl = 'https://buy.stripe.com/inv-9001-own'; _stores.projects.find(p => p._id === 'p1').invoices[1].paymentLinkId = 'plink_9001';
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay && pay.methods[0].url === 'https://buy.stripe.com/inv-9001-own' && /amount filled in/.test(pay.methods[0].line) && !JSON.stringify(pay).includes('plink_9001'), `the invoice's own link wins and the link id never leaves (${pay?.methods?.[0]?.url})`, 'pay-link-invoice');
  delete _stores.projects.find(p => p._id === 'p1').invoices[1].payUrl;
  _stores.projects.push({ _id: 'p2', leadId: LEAD, name: 'Cards', kind: 'brand', stage: 'design', createdAt: '2026-09-15T00:00:00.000Z', invoices: [{ id: 'inv-9100', label: 'Cards deposit', amount: 120, dueAt: '2026-10-05', status: 'sent', sentAt: '2026-10-02T00:00:00.000Z' }] });
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay?.label === 'Cards deposit' && pay?.pastDue === true, `two open invoices: the oldest due wins and past due is a quiet flag (${pay?.label}, pastDue ${pay?.pastDue})`, 'pay-oldest');
  _stores.projects.find(p => p._id === 'p2').invoices[0].sentAt = '';
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay?.label === 'Balance', 'a line I have not sent yet is never shown', 'pay-sent-only');
  _stores.projects.push({ _id: 'pr', leadId: LEAD, name: 'Site Care', kind: 'retainer', stage: 'kickoff', createdAt: '2026-05-01T00:00:00.000Z', invoices: [{ id: 'inv-r1', label: 'September', amount: 100, dueAt: '2026-09-15', status: 'sent', sentAt: '2026-09-10T00:00:00.000Z' }] });
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay?.label === 'Balance', 'a retainer line never reaches the pay card (Stripe bills it)', 'pay-no-retainer');
  _stores.projects = _stores.projects.filter(p => p._id !== 'p2' && p._id !== 'pr');
  profile().payMethods = { stripe: '', cashapp: '', venmo: 'visualize', zelle: '', zelleKind: 'email' };
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay && pay.methods.map(m => m.id).join(',') === 'venmo', `a method with no identifier does not render (${pay?.methods?.map(m => m.id).join(',')})`, 'pay-methods');
  profile().payMethods = { stripe: 'https://buy.stripe.com/test', cashapp: '', venmo: '', zelle: '', zelleKind: 'email' };
  rm = await pub('GET', { token: tM }); pay = card(rm, 'pay');
  ok(pay && pay.methods.length === 1 && pay.hint === '', 'card only: no quiet line about manual payments');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tP = lead().portal.token;
  _stores.projects.find(p => p._id === 'p1').invoices.forEach(l => { l.status = 'paid'; l.paidAt = '2026-09-01T00:00:00.000Z'; });
  rm = await pub('GET', { token: tP });
  ok(!card(rm, 'pay'), 'nothing open: no pay card', 'pay-hide');
  ok(!card(rm, 'plan'), 'no schedule: no plan card');
  _stores.projects.push({ _id: 'pp', leadId: LEAD, name: 'Launch', kind: 'combined', stage: 'build', createdAt: '2026-09-20T00:00:00.000Z', plan: { months: 6, monthly: 200 }, invoices: ['2026-08-10', '2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10', '2027-01-10'].map((dueAt, k) => ({ id: `pl${k + 1}`, label: `Payment ${k + 1} of 6`, amount: 200, dueAt, status: k < 2 ? 'paid' : 'sent', sentAt: '2026-08-01T00:00:00.000Z', paidAt: k < 2 ? '2026-08-15T00:00:00.000Z' : '' })).concat([{ id: 'plx', label: 'Extra round', amount: 75, dueAt: '2026-09-01', status: 'sent', sentAt: '2026-08-20T00:00:00.000Z', extra: true }]) });
  rm = await pub('GET', { token: tP }); pay = card(rm, 'pay'); const plan = card(rm, 'plan');
  ok(pay?.plan === true && pay?.label === 'Payment 3 of 6' && pay?.amount === 200, `a payment plan: the pay card is the next installment, not the oldest line (${pay?.label})`, 'pay-schedule');
  ok(plan && plan.n === 3 && plan.of === 6 && plan.dots.join('') === 'paidpaidopenopenopenopen' && plan.nextAmountText === '$200' && plan.line === 'Your files unlock after the last payment.', `the plan card: payment 3 of 6, the dots, the unlock line (${JSON.stringify(plan)})`, 'plan-next');
  { const only = _stores.projects.filter(p => p._id === 'pp').map(p => ({ ...p, kind: 'web' })); ok(reg.portalCards(lead(), only, { profile: profile(), meetingLink: '' }, { unlocked: true }).find(c => c.id === 'plan')?.line === 'Your website files unlock after the last payment.', "a website's plan says it is the website's files that wait", 'plan-next'); }
  /* The next one not sent yet is never asked for (decision 71): the extra round I did send is on the card, then, with that one paid, the month I did send. */
  const pp = _stores.projects.find(p => p._id === 'pp'); const third = pp.invoices.find(l => l.id === 'pl3'); const extraLine = pp.invoices.find(l => l.extra); third.sentAt = '';
  rm = await pub('GET', { token: tP }); pay = card(rm, 'pay');
  ok(pay?.label === 'Extra round' && pay?.plan === false && !('n' in pay), `a plan's next payment not sent yet is not on the pay card: the round I sent is (${JSON.stringify({ label: pay?.label, plan: pay?.plan, n: pay?.n })})`, 'pay-unsent');
  extraLine.status = 'paid'; rm = await pub('GET', { token: tP }); pay = card(rm, 'pay');
  ok(pay?.label === 'Payment 4 of 6' && pay?.n === 4 && pay?.of === 6 && pay?.plan === true, `nor when a later month went out first: that month is, by its own number (${JSON.stringify({ label: pay?.label, n: pay?.n, of: pay?.of })})`, 'pay-unsent');
  third.sentAt = '2026-08-01T00:00:00.000Z'; extraLine.status = 'sent';
  _stores.projects.find(p => p._id === 'pp').invoices.forEach(l => { if (!l.extra) { l.status = 'paid'; l.paidAt = '2026-09-01T00:00:00.000Z'; } });
  rm = await pub('GET', { token: tP });
  ok(!card(rm, 'plan'), 'every installment paid: no plan card', 'plan-next');
  /* the retainer card: the one offer after delivery, null without its link, the active plan, never two */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tR = lead().portal.token;
  rm = await pub('GET', { token: tR }); let ret = card(rm, 'retainer');
  ok(ret?.mode === 'offer' && ret?.name === 'Content Kit' && ret?.url === 'https://buy.stripe.com/content-kit' && ret?.priceText === '$250 a month', `a delivered brand project and no retainer: the Content Kit offer with its link (${JSON.stringify(ret)})`, 'retainer-offer');
  ok((rm._json?.cards || []).filter(c => c.id === 'retainer').length === 1, 'never more than one retainer card');
  profile().retainerLinks['content-kit'] = '';
  rm = await pub('GET', { token: tR });
  ok(!card(rm, 'retainer'), 'the offer needs its link: empty map, no card', 'retainer-link-empty');
  _stores.projects.find(p => p._id === 'p1').deliveredAt = '2026-10-01T00:00:00.000Z'; profile().retainerLinks.growth = 'https://buy.stripe.com/growth';
  rm = await pub('GET', { token: tR }); ret = card(rm, 'retainer');
  ok(ret?.name === 'Growth', 'brand and website both delivered: Growth is the one offer', 'retainer-offer');
  lead().retainer = { planId: 'site-care', amount: 100, status: 'active', billDay: 15, nextBillAt: '2026-11-15', stripeSubscriptionId: 'sub_123' };
  rm = await pub('GET', { token: tR }); ret = card(rm, 'retainer');
  ok(ret?.mode === 'active' && ret?.name === 'Site Care' && ret?.priceText === '$100 a month' && ret?.renews === 'Renews 2026-11-15' && ret?.notice === '30 day cancel notice' && ret?.sms === 'sms:5550100' && !ret?.url, `an active retainer: plan, price, renewal, notice, Message Rob (${JSON.stringify(ret)})`, 'retainer-active');
  ok(!JSON.stringify(ret).includes('sub_123'), 'the Stripe subscription id never leaves', 'card-fields');
  lead().retainer.amount = 0;
  rm = await pub('GET', { token: tR });
  ok(!card(rm, 'retainer'), 'no amount yet ("Set what they pay"): nothing is said to them, never the list price', 'retainer-unset');
  lead().retainer.planId = 'site-social'; lead().retainer.amount = 300;
  rm = await pub('GET', { token: tR }); ret = card(rm, 'retainer');
  ok(ret?.name === 'Site + Social' && ret?.priceText === '$300 a month', `a plan from the monthly picker reads by its name (${ret?.name}, ${ret?.priceText})`, 'retainer-active');
  lead().retainer.planId = 'site-care'; lead().retainer.amount = 100;
  lead().retainer.status = 'paused';
  rm = await pub('GET', { token: tR }); ret = card(rm, 'retainer');
  ok(ret?.mode === 'paused' && ret?.name === 'Site Care' && Object.keys(ret).sort().join(',') === 'id,mode,name,sensitive,title', `a paused retainer says so with its name and nothing to buy (${JSON.stringify(ret)})`, 'retainer-paused');
  lead().retainer.planId = 'gone';
  rm = await pub('GET', { token: tR }); ok(card(rm, 'retainer')?.mode === 'offer', 'a paused plan I no longer sell is not named: the offer', 'retainer-active');
  lead().retainer = { planId: 'site-care', amount: 100, status: 'cancelled', billDay: 15, nextBillAt: '2026-11-15', stripeSubscriptionId: 'sub_123' };
  rm = await pub('GET', { token: tR }); ret = card(rm, 'retainer');
  ok(ret?.mode === 'offer', 'a cancelled retainer is not active: the offer again', 'retainer-active');
  /* the paid thanks: once, server stamped */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tT = lead().portal.token;
  rm = await pub('GET', { token: tT });
  ok(rm._json?.paid === false, 'payments before the link existed do not thank');
  _stores.projects.find(p => p._id === 'p1').invoices[1].status = 'paid'; _stores.projects.find(p => p._id === 'p1').invoices[1].paidAt = new Date(Date.now() + 1000).toISOString();
  rm = await pub('GET', { token: tT });
  ok(rm._json?.paid === true && !card(rm, 'pay') && lead().portal.lastPaidSeenAt, 'a new payment: paid once, the pay card gone, lastPaidSeenAt stamped', 'paid-once');
  rm = await pub('GET', { token: tT });
  ok(rm._json?.paid === false, 'the next read does not thank again', 'paid-once');
  /* sensitive: behind a PIN the money cards come locked, with nothing in them */
  await admin({ id: LEAD, set: { portal: { pin: '4321' } } });
  rm = await pub('GET', { token: tT });
  /* The client app: a signed in session counts as unlocked, so the door serves the card open; the registry still locks it for anyone not unlocked. */
  const openRet = card(rm, 'retainer');
  ok(openRet && openRet.locked === undefined && openRet.name === 'Content Kit' && rm._json?.unlocked === true, `with a PIN and a signed in session the retainer card is open (${JSON.stringify(openRet)})`, 'session-unlocks');
  const lockedRet = reg.portalCards(lead(), _stores.projects, { profile: profile(), meetingLink: '' }, { unlocked: false }).find(c => c.id === 'retainer');
  ok(lockedRet && lockedRet.locked === true && lockedRet.name === undefined && lockedRet.url === undefined, `with a PIN and no unlock the retainer card is locked and empty (${JSON.stringify(lockedRet)})`, 'pin-gate');
  await admin({ id: LEAD, set: { portal: { pin: '' } } });
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4c. project (prompt 2): progress, revisions, needs you */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tJ = lead().portal.token;
  let rj = await pub('GET', { token: tJ }); let prog = card(rj, 'progress');
  ok(prog && prog.name === 'Website' && prog.stage === 'design' && prog.stages.map(x => x.id).join(',') === 'kickoff,design,revisions,build,delivery,delivered' && prog.line === "I'm building your first concepts", `progress is the newest active project with its track and the design line (${JSON.stringify(prog)})`, 'progress-line');
  ok(!card(rj, 'revisions') && !card(rj, 'needs_you'), 'not in revisions and nothing marked for the client: no revisions card, no needs you card', 'revisions-stage');
  /* What you get and Your website (portal revamp): the deliverables as { label, done } with no link, the site only when it is an https address on a web project. */
  { const P = () => _stores.projects.find(p => p._id === 'p1'); const keep = P().deliverables; P().deliverables = [{ label: 'Logo', done: true, url: 'https://drive.example/private' }, { label: 'Homepage', done: false }, { label: '' }];
    lead().links = { website: 'javascript:alert(1)' };
    let rr = await pub('GET', { token: tJ }); let pc = card(rr, 'progress');
    ok(JSON.stringify(pc?.included) === JSON.stringify([{ label: 'Logo', done: true }, { label: 'Homepage', done: false }]) && !JSON.stringify(pc).includes('drive.example'), `What you get is label and done only, never the file link (${JSON.stringify(pc?.included)})`, 'progress-included');
    ok(pc && pc.site === null, 'a site address that is not https is no site', 'progress-site');
    lead().links = { website: 'https://sharpless.example' };
    rr = await pub('GET', { token: tJ }); pc = card(rr, 'progress');
    ok(pc?.site?.url === 'https://sharpless.example', `a web project shows its live address (${JSON.stringify(pc?.site)})`, 'progress-site');
    const hm = card(rr, 'home');
    ok(Array.isArray(hm?.feed) && hm.feed.every(e => Object.keys(e).sort().join(',') === 'at,id,text') && typeof hm.delivered === 'boolean', `the home card carries the feed (each event exactly { id, at, text }) and delivered (${JSON.stringify(hm?.feed?.[0])})`, 'home-feed');
    delete lead().links; P().deliverables = keep; }
  const p1 = () => _stores.projects.find(p => p._id === 'p1');
  p1().stage = 'revisions'; p1().revisions = { max: 2, used: 1, log: [{ at: '2026-10-01', note: '', extra: false }] };
  rj = await pub('GET', { token: tJ }); let rev = card(rj, 'revisions'); prog = card(rj, 'progress');
  ok(rev && rev.used === 1 && rev.max === 2 && rev.last === true && rev.line === 'This is your last included round. Extra rounds are $50 for design and $75 for web.', `the last included round says so with the prices from pricing.js (${JSON.stringify(rev)})`, 'revisions-last');
  ok(prog?.line === 'Round 1 of 2', `the progress line in revisions is the round (${prog?.line})`, 'progress-line');
  p1().revisions.used = 0; p1().revisions.log = [];
  rj = await pub('GET', { token: tJ }); rev = card(rj, 'revisions');
  ok(rev && rev.last === false && rev.line === 'Round 0 of 2 used.', `an earlier round is plain (${rev?.line})`, 'revisions-last');
  p1().stage = 'build';
  rj = await pub('GET', { token: tJ });
  ok(!card(rj, 'revisions') && card(rj, 'progress')?.line === "I'm building it out", 'out of revisions: no revisions card', 'revisions-stage');
  _stores.projects = [];
  rj = await pub('GET', { token: tJ });
  ok(!card(rj, 'progress'), 'no project at all: no progress card', 'auto-empty');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tN = lead().portal.token;
  await admin({ id: LEAD, set: { checklists: [{ id: 'l1', name: 'Kickoff', items: [
    { id: 't1', text: 'Send me the photos', done: false, client: true, url: 'https://drive.google.com/drive/folders/x' },
    { id: 't2', text: 'Rob picks the fonts', done: false, client: false },
    { id: 't3', text: 'Sign the contract', done: true, client: true },
    { id: 't4', text: 'Bad link', done: false, client: true, url: 'javascript:alert(1)' },
  ] }] } });
  ok(lead().checklists[0].items[0].client === true && lead().checklists[0].items[0].url === 'https://drive.google.com/drive/folders/x' && lead().checklists[0].items[1].client === false && lead().checklists[0].items[3].url === '', 'the route stores client and an https url on an item, drops a javascript: one', 'client-field');
  _stores.projects.find(p => p._id === 'p1').checklists = [{ id: 'pl', name: 'Website', items: [{ id: 'pt1', text: 'Fill in the content sheet', done: false, client: true, url: 'https://docs.google.com/x' }] }];
  _stores.projects.find(p => p._id === 'p0').checklists = [{ id: 'dl', name: 'Logo', items: [{ id: 'dt1', text: 'Old delivered item', done: false, client: true }] }];
  rj = await pub('GET', { token: tN }); const needs = card(rj, 'needs_you');
  ok(needs && needs.items.map(i => i.id).join(',') === 't1,t4,pt1', `needs you lists the open client items on the client and the active project, not the delivered one (${needs?.items?.map(i => i.id).join(',')})`, 'needs-client');
  ok(needs && needs.items[0].url === 'https://drive.google.com/drive/folders/x' && needs.items[1].url === '' && needs.items[2].owner === 'Website', 'each row carries its link when it has one and the project it belongs to');
  ok(cardIds(rj).startsWith('home,needs_you,'), `needs you sits right after home (${cardIds(rj)})`, 'needs-order');
  const nk = Object.keys(needs?.items?.[0] || {}).sort().join(',');
  ok(nk === 'id,owner,text,url', `a needs you row is exactly { id, text, url, owner } (${nk})`, 'card-fields');
  lead().checklists[0].items[0].done = true; lead().checklists[0].items[3].client = false; _stores.projects.find(p => p._id === 'p1').checklists = [];
  rj = await pub('GET', { token: tN });
  ok(!card(rj, 'needs_you'), 'done or not for the client: nothing waits, no card', 'needs-open');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4d. files (prompt 2): the gate on the server, both directions; the brand kit after a delivered brand project */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tF = lead().portal.token;
  const pw = () => _stores.projects.find(p => p._id === 'p1');
  pw().deliverables = [{ id: 'd1', group: 'web', label: 'Site source', done: true, link: 'https://github.com/secret/site' }, { id: 'd2', group: 'logo', label: 'Logo files', done: true, link: 'https://drive.google.com/file/d/secret-logo' }, { id: 'd3', group: 'logo', label: 'Not yet', done: false, link: '' }];
  pw().links = { drive: 'https://drive.google.com/drive/folders/secret-drive' };
  let rf = await pub('GET', { token: tF }); let files = card(rf, 'files');
  ok(files && files.unlocked === false && /paid in full/.test(files.line) && files.drive === '' && files.groups.map(g => g.group).join(',') === 'web,logo' && files.groups[0].items[0].label === 'Site source', `an open invoice: the files card lists names only, locked (${JSON.stringify(files)})`, 'files-gate');
  ok(!JSON.stringify(files).includes('secret'), 'no link and no Drive folder leaves the server before full payment', 'files-gate');
  ok(files && files.groups.every(g => g.items.every(it => Object.keys(it).join(',') === 'label')), 'a locked row is exactly { label }', 'files-gate');
  pw().invoices.forEach(l => { l.status = 'paid'; l.paidAt = l.paidAt || '2026-10-02T00:00:00.000Z'; });
  rf = await pub('GET', { token: tF }); files = card(rf, 'files');
  ok(files && files.unlocked === true && files.drive === 'https://drive.google.com/drive/folders/secret-drive' && files.groups[0].items[0].url === 'https://github.com/secret/site' && files.groups[1].items[1].url === '', `every invoice paid: the links and the Drive folder (${JSON.stringify(files)})`, 'files-unlock');
  pw().invoices[1].status = 'sent'; pw().invoices[1].paidAt = ''; pw().deliveredAt = '2026-10-05T00:00:00.000Z'; pw().stage = 'delivered';
  rf = await pub('GET', { token: tF }); files = card(rf, 'files');
  ok(files && files.unlocked === false && !JSON.stringify(files).includes('secret'), 'delivered with an open invoice is still locked', 'files-gate');
  pw().invoices = []; pw().schedule = undefined;
  rf = await pub('GET', { token: tF }); files = card(rf, 'files');
  ok(files && files.unlocked === true, 'delivered with no invoice at all is unlocked (nothing is owed)', 'files-unlock');
  pw().deliveredAt = ''; pw().stage = 'design';
  rf = await pub('GET', { token: tF }); files = card(rf, 'files');
  ok(files && files.unlocked === false, 'no invoice yet and not delivered: unpaid, locked (unsure means unpaid)', 'files-gate');
  /* two projects: what they paid for stays theirs beside the new one's locked files, each behind its own payment */
  {
    const p0 = _stores.projects.find(p => p._id === 'p0'); const was = structuredClone([p0, pw()]);
    p0.deliverables = [{ id: 'l1', group: 'logo', label: 'Logo pack', done: true, link: 'https://drive.google.com/file/d/logo-pack' }]; p0.links = { drive: 'https://drive.google.com/drive/folders/logo-folder' };
    pw().deliverables = [{ id: 'w1', group: 'web', label: 'Site files', done: false, link: 'https://github.com/secret/site' }, { id: 'w2', group: 'logo', label: 'New logo', done: true, link: 'https://drive.google.com/secret-new' }];
    pw().invoices = [{ id: 'fx', label: 'Balance', amount: 350, dueAt: '2026-10-20', status: 'sent', sentAt: '2026-10-01T00:00:00.000Z', paidAt: '' }];
    rf = await pub('GET', { token: tF }); files = card(rf, 'files');
    ok(JSON.stringify(files?.groups) === JSON.stringify([{ group: 'web', unlocked: false, items: [{ label: 'Site files' }] }, { group: 'logo', unlocked: false, items: [{ label: 'New logo' }] }, { group: 'logo', unlocked: true, items: [{ label: 'Logo pack', url: 'https://drive.google.com/file/d/logo-pack' }] }]), `a paid logo stays open beside a new website's locked files (${JSON.stringify(files?.groups)})`, 'files-each');
    ok(files?.unlocked === false && /paid in full/.test(files.line) && files.drive === 'https://drive.google.com/drive/folders/logo-folder', `the card itself speaks for the project they are in, and the folder is the paid one's (${files?.unlocked}, ${files?.drive})`, 'files-each');
    ok(!JSON.stringify(files).includes('secret'), 'and no link of the unpaid project leaves', 'files-gate');
    pw().invoices[0].status = 'paid'; pw().invoices[0].paidAt = '2026-10-02T00:00:00.000Z'; p0.invoices = [{ id: 'fy', label: 'Final', amount: 200, dueAt: '2026-02-01', status: 'sent', sentAt: '2026-01-20T00:00:00.000Z', paidAt: '' }];
    rf = await pub('GET', { token: tF }); files = card(rf, 'files');
    ok(files?.unlocked === true && files.groups.map(g => g.unlocked).join() === 'true,true,false' && !JSON.stringify(files).includes('logo-'), `the other way round: the new one open, the old one that is still owed locked, its folder too (${JSON.stringify(files)})`, 'files-gate');
    for (const [doc, old] of [[p0, was[0]], [pw(), was[1]]]) { for (const f of Object.keys(doc)) delete doc[f]; Object.assign(doc, old); }
  }
  pw().deliverables = [];
  rf = await pub('GET', { token: tF });
  ok(!card(rf, 'files'), 'no deliverables: no files card', 'auto-empty');
  /* the brand kit */
  rf = await pub('GET', { token: tF }); let kit = card(rf, 'brand_kit');
  ok(kit && kit.colors.map(c => c.hex).join(',') === '#1d4ed8,#ffffff' && kit.logoUrl === 'https://img.example/sharpless.png', `a delivered brand project and colours: the kit with the mark and the colours (${JSON.stringify(kit)})`, 'kit-delivered');
  lead().brand.fontDisplay = 'Inter'; lead().brand.fontBody = 'Georgia';
  rf = await pub('GET', { token: tF }); kit = card(rf, 'brand_kit');
  ok(kit && kit.fonts.join(',') === 'Inter,Georgia', 'the fonts come from brand.fontDisplay and brand.fontBody');
  lead().brand = { primary: '', colors: [] };
  rf = await pub('GET', { token: tF });
  ok(!card(rf, 'brand_kit'), 'no colours: no brand kit', 'kit-colors');
  lead().brand = { primary: '#1d4ed8', colors: [] }; _stores.projects.find(p => p._id === 'p0').deliveredAt = ''; _stores.projects.find(p => p._id === 'p0').stage = 'design';
  rf = await pub('GET', { token: tF });
  ok(!card(rf, 'brand_kit'), 'the brand project not delivered: no brand kit', 'kit-delivered');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4e. the token pages as cards (prompt 3): the planner, the concepts, and no other client's token ever */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tK = lead().portal.token;
  const OTHER_PLANNER = 'otherPLANNERtoken0123456789abcdef'; const OTHER_SET = 'otherSETtoken0123456789abcdefgh';
  _stores.call_leads.find(l => String(l._id) === OTHER).planner = { enabled: true, token: OTHER_PLANNER };
  _stores.concept_sets = [
    { _id: 'cs-other', leadId: OTHER, title: 'Theirs', round: 1, status: 'sent', token: OTHER_SET, directions: [] },
    { _id: 'cs-draft', leadId: LEAD, title: 'Draft one', round: 3, status: 'draft', token: 'draftSETtoken0123456789abcdefgh', directions: [] },
    { _id: 'cs-old', leadId: LEAD, title: 'Round one', round: 1, status: 'approved', approvedDirectionId: 'd1', token: 'oldSETtoken0123456789abcdefghij', directions: [{ id: 'd1', order: 0, items: [{ image: 'https://img.example/old.png', order: 0 }] }] },
    { _id: 'cs-new', leadId: LEAD, title: 'Round two', round: 2, status: 'viewed', token: 'newSETtoken0123456789abcdefghij', directions: [{ id: 'a', order: 1, items: [{ image: 'https://img.example/a.png', order: 0 }] }, { id: 'b', order: 0, items: [{ image: 'javascript:alert(1)', order: 0 }, { image: 'https://img.example/b.png', order: 1 }] }] },
  ];
  const { zoneDayKey } = await load('_lib/zone.js');
  const todayKey = zoneDayKey(Date.now()); const [ty, tm, td] = todayKey.split('-').map(Number); const today = new Date(Date.UTC(ty, tm - 1, td)); const key = (d) => d.toISOString().slice(0, 10);
  const dow = (today.getUTCDay() + 6) % 7; const monday = new Date(today.getTime() - dow * 864e5); const inWeek = (n) => key(new Date(monday.getTime() + n * 864e5)); const lastWeek = key(new Date(monday.getTime() - 3 * 864e5));
  _stores.posts = [
    { _id: 'po1', leadId: LEAD, date: inWeek(0), kind: 'post', status: 'review' },
    { _id: 'po2', leadId: LEAD, date: inWeek(2), kind: 'post', status: 'approved' },
    { _id: 'po3', leadId: LEAD, date: inWeek(4), kind: 'post', status: 'making' },
    { _id: 'po4', leadId: LEAD, date: lastWeek, kind: 'post', status: 'review' },
    { _id: 'po5', leadId: LEAD, date: inWeek(1), kind: 'ad', status: 'live' },
    { _id: 'po6', leadId: LEAD, date: lastWeek, kind: 'ad', status: 'live' },
    { _id: 'po7', leadId: LEAD, date: inWeek(3), kind: 'post', status: 'review', deleted: true },
    { _id: 'po8', leadId: OTHER, date: inWeek(0), kind: 'post', status: 'review' },
  ];
  let rk = await pub('GET', { token: tK });
  ok(!card(rk, 'planner'), 'no planner on the client: no planner card', 'planner-gate');
  lead().planner = { enabled: false, token: 'myPLANNERtoken0123456789abcdefgh' };
  rk = await pub('GET', { token: tK });
  ok(!card(rk, 'planner'), 'the planner off keeps its token but shows no card', 'planner-gate');
  lead().planner.enabled = true;
  rk = await pub('GET', { token: tK }); let pl = card(rk, 'planner');
  ok(pl && pl.url === '/posts' && pl.posts === 3 && pl.needYou === 1 && pl.adsLive === 2 && pl.line === 'This week: 3 posts, 1 needs you. 2 ads live', `the planner card: the page with the way back, this week's posts, the one that needs them, the ads live, a deleted post and last week ignored (${JSON.stringify(pl)})`, 'planner-counts');
  let cc = card(rk, 'concepts');
  ok(cc && cc.name === 'Round two' && cc.state === 'waiting' && cc.stateLabel === 'Waiting on you' && cc.url === 'https://visualizestudio.org/concepts/newSETtoken0123456789abcdefghij?from=portal' && cc.cover === 'https://img.example/b.png', `the concepts card: the newest shared set, waiting, the first direction's first real image as the cover (${JSON.stringify(cc)})`, 'concepts-newest');
  ok(cardIds(rk).indexOf('concepts') < cardIds(rk).indexOf('contact') && cardIds(rk).indexOf('concepts') < cardIds(rk).indexOf('progress'), `a waiting set sits near the top, before the project (${cardIds(rk)})`, 'concepts-order');
  _stores.concept_sets.find(x => x._id === 'cs-new').status = 'changes';
  rk = await pub('GET', { token: tK }); cc = card(rk, 'concepts');
  ok(cc?.state === 'changes' && cc?.stateLabel === 'Changes requested', 'changes requested maps', 'concepts-state');
  _stores.concept_sets.find(x => x._id === 'cs-new').approvedDirectionId = 'a';
  await admin({ id: LEAD, set: { portal: { documents: [{ id: 'dk', label: 'Brand guide', url: 'https://drive.google.com/file/d/k', kind: 'pdf' }] } } });
  rk = await pub('GET', { token: tK }); cc = card(rk, 'concepts');
  ok(cc?.state === 'approved' && cc?.stateLabel === 'Approved', 'an approved direction maps to Approved', 'concepts-state');
  ok(cardIds(rk).indexOf('documents') > 0 && cardIds(rk).indexOf('concepts') > cardIds(rk).indexOf('documents'), `an approved set sinks below the documents (${cardIds(rk)})`, 'concepts-order');
  _stores.concept_sets.find(x => x._id === 'cs-new').archived = true;
  rk = await pub('GET', { token: tK }); cc = card(rk, 'concepts');
  ok(cc?.name === 'Round one' && cc?.state === 'approved', 'the newest archived: the older shared set shows', 'concepts-newest');
  _stores.concept_sets.forEach(x => { if (x.leadId === LEAD) x.archived = true; });
  rk = await pub('GET', { token: tK });
  ok(!card(rk, 'concepts'), 'every set archived or a draft: no concepts card', 'concepts-newest');
  const flatK = JSON.stringify(rk._json);
  ok(!flatK.includes(OTHER_PLANNER) && !flatK.includes(OTHER_SET) && !flatK.includes('draftSETtoken'), 'no other client\'s planner or concept token, and no draft token, ever leaves', 'token-isolation');
  /* the portal token never rides in another page's url: the planner, concepts and review cards carry ?from=portal only */
  lead().reviews = { visualize: { token: 'myREVIEWtoken0123456789abcdefgh' }, testimonials: [] }; _stores.projects.find(p => p._id === 'p1').deliveredAt = '2026-10-05T00:00:00.000Z';
  _stores.concept_sets.forEach(x => { if (x.leadId === LEAD && x._id === 'cs-new') x.archived = false; });
  rk = await pub('GET', { token: tK });
  const urls = (rk._json?.cards || []).filter(c => ['planner', 'concepts', 'review'].includes(c.id)).map(c => c.url);
  /* The client app: Posts is the app's own /posts (no token at all); the concepts and review pages stay on the public site and end in ?from=portal. */
  ok(urls.length === 3 && urls[0] === '/posts' && urls.slice(1).every(u => u.startsWith('https://visualizestudio.org/') && u.endsWith('?from=portal')) && urls.every(u => !u.includes(tK)), `the three token page urls: the app's /posts, the others ending in ?from=portal, none carrying the portal token (${urls.join(' ')})`, 'back-no-token');
  ok(!JSON.stringify(rk._json).includes(tK), 'the portal token appears nowhere in the payload', 'back-no-token');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4f. the review ask and their reviews (prompt 3) */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tV = lead().portal.token;
  const OTHER_REVIEW = 'otherREVIEWtoken0123456789abcde';
  _stores.call_leads.find(l => String(l._id) === OTHER).reviews = { visualize: { token: OTHER_REVIEW }, nfcCard: true, googleLink: 'https://g.page/r/other/review', testimonials: [] };
  let rv = await pub('GET', { token: tV });
  ok(!card(rv, 'review') && !card(rv, 'their_reviews'), 'no review link, no card, no Google link: neither review card', 'review-gate');
  lead().reviews = { visualize: { token: 'myREVIEWtoken0123456789abcdefgh' }, nfcCard: false, googleLink: '', testimonials: [], asks: [{ at: '2026-01-01', channel: 'text', result: 'left' }] };
  rv = await pub('GET', { token: tV });
  ok(!card(rv, 'review'), 'the newest project not delivered: no review ask yet', 'review-gate');
  _stores.projects.find(p => p._id === 'p1').deliveredAt = '2026-10-05T00:00:00.000Z';
  rv = await pub('GET', { token: tV }); let ask = card(rv, 'review');
  ok(ask && ask.url === 'https://visualizestudio.org/r/myREVIEWtoken0123456789abcdefgh?from=portal' && /minute of your time/.test(ask.line), `delivered with the link and no review yet: How did I do? with the page and the way back (${JSON.stringify(ask)})`, 'review-gate');
  lead().reviews.testimonials = [{ id: 't1', status: 'pending', consent: true, text: 'Great', name: 'Dan' }];
  rv = await pub('GET', { token: tV });
  ok(!card(rv, 'review'), 'a pending review in: the ask is gone', 'review-submitted');
  lead().reviews.testimonials = [{ id: 't1', status: 'hidden', consent: true, text: 'Great', name: 'Dan' }];
  rv = await pub('GET', { token: tV });
  ok(card(rv, 'review'), 'a hidden one does not count as answered');
  lead().reviews.testimonials = [{ id: 't2', status: 'approved', consent: true, text: 'Great', name: 'Dan' }];
  rv = await pub('GET', { token: tV });
  ok(!card(rv, 'review'), 'an approved review: the ask stays gone', 'review-submitted');
  /* their reviews */
  lead().reviews = { visualize: { token: 'myREVIEWtoken0123456789abcdefgh' }, nfcCard: true, googleLink: '', baseline: { count: 12, rating: 4.3 }, latest: { count: 19, rating: 4.6 }, testimonials: [] };
  rv = await pub('GET', { token: tV }); let theirs = card(rv, 'their_reviews');
  ok(theirs && theirs.nfcCard === true && theirs.googleLink === '' && theirs.count === 19 && theirs.diff === 7 && theirs.line === '19 reviews, up 7 since I started', `a review card and counts: the diff line (${JSON.stringify(theirs)})`, 'reviews-diff');
  lead().reviews.latest = { count: 10, rating: 4.6 }; lead().reviews.googleLink = 'https://g.page/r/sharpless/review';
  rv = await pub('GET', { token: tV }); theirs = card(rv, 'their_reviews');
  ok(theirs && theirs.googleLink === 'https://g.page/r/sharpless/review' && theirs.diff === 0 && theirs.line === '10 reviews', `down since I started: the count alone, and the link (${theirs?.line})`, 'reviews-diff');
  lead().reviews.baseline = null;
  rv = await pub('GET', { token: tV }); theirs = card(rv, 'their_reviews');
  ok(theirs?.line === '10 reviews' && theirs?.diff === 0, 'no baseline: the count alone');
  lead().reviews.nfcCard = false; lead().reviews.googleLink = '';
  rv = await pub('GET', { token: tV });
  ok(!card(rv, 'their_reviews'), 'no card and no link: nothing to show', 'reviews-gate');
  const flatV = JSON.stringify(rv._json);
  ok(!flatV.includes(OTHER_REVIEW) && !flatV.includes('g.page/r/other') && flatV.split('myREVIEWtoken').length === 2 && String(card(rv, 'review')?.url || '').includes('myREVIEWtoken'), 'no other client\'s review token or link leaves, and the review token itself rides once, inside the review card\'s url', 'token-isolation');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4g. the next call (prompt 3): Calendly behind a fifteen minute cache per client, matched by email, the soonest of two */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tC = lead().portal.token;
  const realFetch = globalThis.fetch; let calCalls = 0; let invitees = {};
  const soon = new Date(Date.now() + 2 * 864e5).toISOString(); const later = new Date(Date.now() + 5 * 864e5).toISOString();
  const events = () => ({ collection: [
    { uri: 'https://api.calendly.com/scheduled_events/EVLATER', name: 'Studio meeting', start_time: later, end_time: new Date(Date.parse(later) + 1800e3).toISOString(), location: { join_url: 'https://zoom.us/j/later' } },
    { uri: 'https://api.calendly.com/scheduled_events/EVSOON', name: 'Studio meeting', start_time: soon, end_time: new Date(Date.parse(soon) + 1800e3).toISOString(), location: { join_url: 'https://zoom.us/j/soon' } },
  ] });
  globalThis.fetch = async (url) => { const u = String(url); const json = (o) => ({ ok: true, status: 200, json: async () => o }); if (!u.includes('api.calendly.com')) return realFetch(url); calCalls += 1; if (u.endsWith('/users/me')) return json({ resource: { uri: 'https://api.calendly.com/users/ME' } }); if (u.includes('/scheduled_events?')) return json(events()); const m = /scheduled_events\/(EV\w+)\/invitees/.exec(u); if (m) return json({ collection: invitees[m[1]] || [] }); return { ok: false, status: 404, json: async () => ({}) }; };
  try {
    delete process.env.CALENDLY_TOKEN; delete process.env.CALENDLY_PAT; calCalls = 0;
    let rc = await pub('GET', { token: tC });
    ok(!card(rc, 'meetings') && calCalls === 0, 'no Calendly token: no card and no call', 'cal-token');
    process.env.CALENDLY_TOKEN = 'cal_test_not_real';
    invitees = { EVLATER: [{ email: 'someone@else.example' }], EVSOON: [{ email: 'nobody@else.example' }] }; calCalls = 0;
    rc = await pub('GET', { token: tC });
    ok(!card(rc, 'meetings') && calCalls === 4, `no invitee matches: no card after one lookup (me, events, two invitee reads: ${calCalls} calls)`, 'cal-match');
    ok(_stores.settings.some(d => String(d._id).startsWith('rate:pcal:') && d.data === null), 'a miss is cached too', 'cal-cache');
    calCalls = 0; rc = await pub('GET', { token: tC });
    ok(calCalls === 0, 'a second read within fifteen minutes makes no call', 'cal-cache');
    _stores.settings.find(d => String(d._id).startsWith('rate:pcal:')).at = Date.now() - 16 * 60e3;
    invitees = { EVLATER: [{ email: 'OWNER@sharpless.example' }], EVSOON: [{ email: 'nobody@else.example' }] }; calCalls = 0;
    rc = await pub('GET', { token: tC }); let meet = card(rc, 'meetings');
    ok(calCalls > 0 && meet && meet.at === later && meet.join === 'https://zoom.us/j/later' && meet.name === 'Studio meeting' && meet.end, `after fifteen minutes Calendly is asked again; the email matches whatever its case (${JSON.stringify(meet)})`, 'cal-ttl');
    const mk = Object.keys(meet || {}).sort().join(',');
    ok(mk === 'at,end,id,join,name,phoneCall,sensitive,title', `the card is exactly { at, end, name, join, phoneCall } beside its title (${mk})`, 'card-fields');
    ok(!JSON.stringify(rc._json).includes('sharpless.example') && !JSON.stringify(rc._json).includes('scheduled_events'), 'no email and no Calendly uri leaves');
    _stores.settings = _stores.settings.filter(d => !String(d._id).startsWith('rate:pcal:'));
    invitees = { EVLATER: [{ email: 'owner@sharpless.example' }], EVSOON: [{ email: 'x@y.example' }, { email: 'owner@sharpless.example' }] };
    rc = await pub('GET', { token: tC }); meet = card(rc, 'meetings');
    ok(meet?.at === soon && meet?.join === 'https://zoom.us/j/soon', 'two events match: the soonest wins', 'cal-soonest');
    _stores.settings.find(d => String(d._id).startsWith('rate:pcal:')).data = { at: new Date(Date.now() - 3 * 3600e3).toISOString(), end: '', title: 'Old', join: '' };
    rc = await pub('GET', { token: tC });
    ok(!card(rc, 'meetings'), 'a call that already happened is not shown', 'cal-past');
  } finally { globalThis.fetch = realFetch; delete process.env.CALENDLY_TOKEN; }
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4h. approvals (prompt 3): the list Rob keeps, the client's answers through the door, the task and the guards */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tA = lead().portal.token;
  const otherLead = _stores.call_leads.find(l => String(l._id) === OTHER);
  otherLead.portal = { token: 'otherPORTALtoken0123456789abcd', approvals: [{ id: 'theirs-1', label: 'Their hero', url: '', status: 'pending', note: '', requestedAt: '2026-10-01T00:00:00.000Z', respondedAt: '' }] };
  let ra = await pub('GET', { token: tA });
  ok(!card(ra, 'approvals'), 'no approvals: no card', 'approvals-pending');
  r = await admin({ id: LEAD, set: { portal: { approvals: [{ id: 'ap-1', label: 'Homepage hero', url: 'https://drive.google.com/file/d/hero', back: 'https://img.example/back.png', status: 'pending', note: '' }, { id: 'ap-old', label: 'Old one', status: 'approved', respondedAt: '2026-01-01T00:00:00.000Z', requestedAt: '2025-12-30T00:00:00.000Z' }, { id: 'ap-bad', label: 'Bad link', url: 'javascript:alert(1)', back: 'javascript:alert(2)', status: 'weird' }] } } });
  ok(r._status === 200 && lead().portal.approvals.length === 3 && lead().portal.approvals[0].requestedAt && lead().portal.approvals[2].url === '' && lead().portal.approvals[2].status === 'pending', `the route stores the list: requestedAt stamped, a bad link dropped, an unknown status pending (${JSON.stringify(lead().portal.approvals[2])})`, 'approvals-shape');
  ra = await pub('GET', { token: tA }); let ap = card(ra, 'approvals');
  ok(ap && ap.items.map(a => a.id).join(',') === 'ap-1,ap-bad', `pending items show; an answer older than seven days does not (${ap?.items?.map(a => a.id).join(',')})`, 'approvals-days');
  const ak = Object.keys(ap?.items?.[0] || {}).sort().join(',');
  ok(ak === 'back,id,label,note,requestedAt,respondedAt,status,url', `an item is exactly { id, label, url, back, status, note, requestedAt, respondedAt } (${ak})`, 'card-fields');
  ok(lead().portal.approvals[0].back === 'https://img.example/back.png' && lead().portal.approvals[2].back === '' && ap.items[0].back === 'https://img.example/back.png' && ap.items[1].back === '', 'the back image (portal revamp) is stored through safeUrl and shown only when it is a link: a javascript: back is dropped', 'approval-back');
  /* the door */
  let post = await pub('POST', { token: tA }, { action: 'approve', id: 'ap-1', decision: 'approved' });
  const one = () => lead().portal.approvals.find(a => a.id === 'ap-1');
  ok(post._status === 200 && post._json?.item?.status === 'approved' && one().status === 'approved' && one().respondedAt, `Approve: the item is approved with respondedAt (${post._status})`, 'approve-write');
  const portalList = () => (lead().checklists || []).find(l => l.name === 'Portal');
  ok(portalList() && portalList().items.some(t => t.text === 'Sharpless Detailing approved Homepage hero' && !t.done && t.due), `a Next up task on the client says who approved what (${JSON.stringify(portalList()?.items?.map(t => t.text))})`, 'approve-task');
  post = await pub('POST', { token: tA }, { action: 'approve', id: 'ap-1', decision: 'changes', note: 'again' });
  ok(post._status === 409 && one().status === 'approved', 'an answered item cannot be answered again', 'approve-pending');
  post = await pub('POST', { token: tA }, { action: 'approve', id: 'ap-bad', decision: 'changes', note: '' });
  ok(post._status === 400, 'changes without a note is refused', 'approve-note');
  post = await pub('POST', { token: tA }, { action: 'approve', id: 'ap-bad', decision: 'changes', note: '  Make the <b>red</b> less   bright, please  ' + 'x'.repeat(500) });
  const bad = () => lead().portal.approvals.find(a => a.id === 'ap-bad');
  ok(post._status === 200 && bad().status === 'changes' && bad().note.startsWith('Make the red less bright, please') && bad().note.length <= 400, `Request changes: the note stripped of tags, one spaced and capped (${bad().note.slice(0, 40)}...)`, 'approve-write');
  ok(portalList().items.some(t => t.text.startsWith('Sharpless Detailing wants changes on Bad link: Make the red')), 'the changes task carries the note', 'approve-task');
  ra = await pub('GET', { token: tA }); ap = card(ra, 'approvals');
  ok(!card(ra, 'approvals'), `nothing pending any more: the card is gone (${cardIds(ra)})`, 'approvals-pending');
  post = await pub('POST', { token: tA }, { action: 'approve', id: 'theirs-1', decision: 'approved' });
  ok(post._status === 404 && otherLead.portal.approvals[0].status === 'pending', 'an item from another client is not found and not touched', 'approve-own');
  post = await pub('POST', { token: tA }, { action: 'approve', id: 'nope', decision: 'approved' });
  ok(post._status === 404, 'an unknown id is 404');
  ok(!JSON.stringify(ra._json).includes('theirs-1') && !JSON.stringify(ra._json).includes('Their hero'), 'the other client\'s approvals never show', 'token-isolation');
  /* the limit: twenty an hour per token */
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, label: `Item ${i}`, status: 'pending' }));
  await admin({ id: LEAD, set: { portal: { approvals: many } } });
  const lim = await load('_lib/limit.js'); await lim.rateClear(await (await load('_lib/mongo.js')).getDb(), lim.rateKey('papp', tA));
  let statuses = [];
  for (let i = 0; i < 21; i++) { const pr = await pub('POST', { token: tA }, { action: 'approve', id: `m${i}`, decision: 'approved' }); statuses.push(pr._status); }
  ok(statuses.slice(0, 20).every(x => x === 200) && statuses[20] === 429, `twenty answers an hour, the twenty first is 429 (${statuses.slice(18).join(',')})`, 'approve-limit');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4i. reorder (prompt 4): the picks from their print history, the order and the task through the door, the guards */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tO = lead().portal.token;
  _stores.orders = [];
  _stores.projects.find(p => p._id === 'p0').packageId = 'brand-starter';
  let ro = await pub('GET', { token: tO });
  ok(!card(ro, 'reorder'), 'no print order and no package with print: no reorder card', 'reorder-gate');
  _stores.orders = [{ _id: 'o-old', leadId: LEAD, status: 'delivered', items: [{ productId: 'nfc-card', qty: 1 }] }, { _id: 'o-new', leadId: LEAD, status: 'new', items: [{ productId: 'vinyl', qty: 2 }] }, { _id: 'o-other', leadId: OTHER, status: 'delivered', items: [{ productId: 'cards-500', qty: 1 }] }];
  ro = await pub('GET', { token: tO }); let re = card(ro, 'reorder');
  ok(re && re.picks[0].id === 'nfc-card' && re.picks.length === 5 && re.maxQty === 500, `a delivered order: the picks, theirs first (${re?.picks?.map(p => p.id).join(',')})`, 'reorder-gate');
  ok(re && re.picks.find(p => p.id === 'stickers-50').price === 40 && re.picks.find(p => p.id === 'cards-250').price === 35 && re.picks.find(p => p.id === 'vinyl').price === 15 && re.picks.find(p => p.id === 'nfc-card').priceText === '$25', 'every pick is priced from pricing.js', 'reorder-price');
  _stores.orders = []; _stores.projects.find(p => p._id === 'p0').packageId = 'build-plan';
  ro = await pub('GET', { token: tO }); re = card(ro, 'reorder');
  ok(re && re.picks.slice(0, 3).map(p => p.id).join(',') === 'stickers-50,cards-250,nfc-card', `a delivered Build Plan counts as print (${re?.picks?.map(p => p.id).join(',')})`, 'reorder-package');
  const rk2 = Object.keys(re?.picks?.[0] || {}).sort().join(',');
  ok(rk2 === 'id,label,price,priceText', `a pick is exactly { id, label, price, priceText } (${rk2})`, 'card-fields');
  /* the door */
  let rp = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'stickers-50', qty: 2 }, { id: 'cards-250', qty: 1 }], note: '  Ship to the <b>new</b> shop   please  ' });
  const made = () => _stores.orders.filter(o => o.source === 'client');
  ok(rp._status === 200 && made().length === 1 && made()[0].status === 'new' && made()[0].leadId === LEAD && made()[0].items.length === 2 && made()[0].items[0].productId === 'stickers-50' && made()[0].items[0].qty === 2 && made()[0].items[0].priceTotal === 80 && made()[0].subtotal === 115 && made()[0].notes === 'From their portal: Ship to the new shop please', `Order: one Print Order, status new, linked, priced from pricing.js, the note cleaned (${JSON.stringify({ status: rp._status, n: made().length, subtotal: made()[0]?.subtotal, notes: made()[0]?.notes })})`, 'reorder-order');
  ok(made()[0]?.customer?.email === 'owner@sharpless.example' && rp._json?.subtotalText === '$115' && /payment link/.test(rp._json?.line || ''), 'the order carries their contact for the invoice, and the answer says a payment link is coming');
  const portalList2 = () => (lead().checklists || []).find(l => l.name === 'Portal');
  ok(portalList2() && portalList2().items.some(t => /^Print reorder from Sharpless Detailing: 2 x Stickers, 50 pack, 1 x Business cards, 250\. Send the payment link$/.test(t.text) && !t.done), `one Next up task on the client (${JSON.stringify(portalList2()?.items?.map(t => t.text))})`, 'reorder-task');
  rp = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'card-design', qty: 1 }] });
  ok(rp._status === 400 && made().length === 1, 'a product outside their picks is refused', 'reorder-own');
  rp = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'stickers-50', qty: 501 }] });
  const post0 = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'stickers-50', qty: 0 }] });
  const postF = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'stickers-50', qty: 1.5 }] });
  ok(rp._status === 400 && post0._status === 400 && postF._status === 400 && made().length === 1, `501, 0 and 1.5 are refused (${rp._status},${post0._status},${postF._status})`, 'reorder-qty');
  rp = await pub('POST', { token: tO }, { action: 'reorder', items: [] });
  ok(rp._status === 400, 'nothing picked is refused');
  const lim2 = await load('_lib/limit.js'); await lim2.rateClear(await (await load('_lib/mongo.js')).getDb(), lim2.rateKey('prdr', tO));
  const codes = [];
  for (let i = 0; i < 6; i++) { const pr = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'nfc-card', qty: 1 }] }); codes.push(pr._status); }
  ok(codes.slice(0, 5).every(c => c === 200) && codes[5] === 429 && made().length === 6, `five orders a day per token, the sixth is 429 (${codes.join(',')})`, 'reorder-limit');
  _stores.orders = []; _stores.projects.find(p => p._id === 'p0').packageId = 'brand-starter';
  await lim2.rateClear(await (await load('_lib/mongo.js')).getDb(), lim2.rateKey('prdr', tO));
  rp = await pub('POST', { token: tO }, { action: 'reorder', items: [{ id: 'nfc-card', qty: 1 }] });
  ok(rp._status === 404 && _stores.orders.length === 0, 'the door is shut for a client who never had print', 'reorder-gate');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4j. site changes (prompt 4): the gate (plan and a website project), the door, the task, the image rule, the limit, the last three */
  process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vztest';
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tS = lead().portal.token;
  let sg = await pub('GET', { token: tS });
  ok(!card(sg, 'site_changes'), 'no retainer: no site changes card', 'site-gate-plan');
  lead().retainer = { planId: 'content-kit', amount: 250, status: 'active', billDay: 1, nextBillAt: '2026-11-01', stripeSubscriptionId: 'sub_ck' };
  sg = await pub('GET', { token: tS });
  ok(!card(sg, 'site_changes'), 'a Content Kit retainer is not a site plan: no card', 'site-gate-plan');
  lead().retainer = { planId: 'site-care', amount: 100, status: 'active', billDay: 15, nextBillAt: '2026-11-15', stripeSubscriptionId: 'sub_sc' };
  const webP = _stores.projects.filter(p => p.leadId === LEAD && ['website', 'web', 'combined'].includes(p.kind));
  webP.forEach(p => { p.kind = 'brand'; });
  sg = await pub('GET', { token: tS });
  ok(!card(sg, 'site_changes'), 'Site Care without a website project: no card', 'site-gate-web');
  webP.forEach(p => { p.kind = 'website'; });
  sg = await pub('GET', { token: tS }); let scd = card(sg, 'site_changes');
  ok(scd && scd.max === 600 && Array.isArray(scd.recent) && scd.recent.length === 0 && /change/.test(scd.line), `Site Care and a website project: the card, nothing asked yet (${JSON.stringify(scd)})`, 'site-gate-plan');
  const sk = Object.keys(scd || {}).sort().join(',');
  ok(sk === 'id,line,max,recent,sensitive,title', `the card is exactly its fields (${sk})`, 'card-fields');
  lead().retainer = { planId: 'growth', amount: 300, status: 'active', billDay: 15, nextBillAt: '2026-11-15', stripeSubscriptionId: 'sub_g' };
  sg = await pub('GET', { token: tS });
  ok(!!card(sg, 'site_changes'), 'Growth counts too');
  lead().retainer.status = 'cancelled';
  sg = await pub('GET', { token: tS });
  ok(!card(sg, 'site_changes'), 'a cancelled retainer: no card', 'site-gate-plan');
  lead().retainer.status = 'active';
  /* the door */
  const lim3 = await load('_lib/limit.js'); const db3 = await (await load('_lib/mongo.js')).getDb();
  await lim3.rateClear(db3, lim3.rateKey('psite', tS));
  let sp = await pub('POST', { token: tS }, { action: 'site_change', text: '  Swap the <b>hero</b> photo for the new van, the one from Tuesday, and make the phone number bigger on the contact page   ', image: 'https://res.cloudinary.com/vztest/image/upload/v1/portal/van.jpg' });
  const portalTasks = () => ((lead().checklists || []).find(l => l.name === 'Portal')?.items || []);
  const scTask = () => portalTasks().find(t => /^Site change: /.test(t.text));
  ok(sp._status === 200 && scTask() && scTask().text === 'Site change: Swap the hero photo for the new van, the one from Tuesday, a' && scTask().note.startsWith('Swap the hero photo for the new van') && scTask().url === 'https://res.cloudinary.com/vztest/image/upload/v1/portal/van.jpg' && !scTask().done, `one task: the first sixty characters as the text, the whole ask in the note, the picture as the link (${JSON.stringify({ status: sp._status, task: scTask() })})`, 'site-task');
  ok(Array.isArray(lead().portal.siteChanges) && lead().portal.siteChanges.length === 1 && lead().portal.siteChanges[0].taskId === scTask().id && sp._json?.recent?.[0]?.done === false && sp._json?.recent?.[0]?.image === true && /let you know/.test(sp._json?.line || ''), `the ask is logged on the portal and comes back as the first recent line, open, with a picture (${JSON.stringify(sp._json)})`, 'site-log');
  sp = await pub('POST', { token: tS }, { action: 'site_change', text: 'Change the font', image: 'https://evil.example/van.jpg' });
  const sp2 = await pub('POST', { token: tS }, { action: 'site_change', text: 'Change the font', image: 'https://res.cloudinary.com/othercloud/image/upload/v1/van.jpg' });
  ok(sp._status === 400 && sp2._status === 400 && lead().portal.siteChanges.length === 1, `a picture off the studio's cloud is refused (${sp._status},${sp2._status})`, 'site-image');
  sp = await pub('POST', { token: tS }, { action: 'site_change', text: 'x'.repeat(601) });
  const sp3 = await pub('POST', { token: tS }, { action: 'site_change', text: '   ' });
  ok(sp._status === 400 && sp3._status === 400 && lead().portal.siteChanges.length === 1, `601 characters and a blank ask are refused (${sp._status},${sp3._status})`, 'site-text');
  sp = await pub('POST', { token: tS }, { action: 'site_change', text: 'x'.repeat(600) });
  ok(sp._status === 200 && lead().portal.siteChanges.length === 2, 'exactly 600 is fine, no picture needed');
  for (let i = 0; i < 2; i++) await pub('POST', { token: tS }, { action: 'site_change', text: `Ask number ${i + 3}` });
  sp = await pub('GET', { token: tS }); scd = card(sp, 'site_changes');
  ok(scd.recent.length === 3 && scd.recent[0].text === 'Ask number 4' && scd.recent[2].text === 'x'.repeat(80) && scd.recent.every(r => r.done === false), `the card shows the last three, newest first, each open (${scd.recent.map(r => r.text.slice(0, 12)).join(' | ')})`, 'site-recent');
  const t4 = portalTasks().find(t => t.text === 'Site change: Ask number 4'); t4.done = true;
  const t3id = portalTasks().find(t => t.text === 'Site change: Ask number 3').id;
  lead().checklists = lead().checklists.map(l => ({ ...l, items: l.items.filter(t => t.id !== t3id) }));
  sp = await pub('GET', { token: tS }); scd = card(sp, 'site_changes');
  ok(scd.recent[0].done === true && scd.recent[1].done === true && scd.recent[2].done === false, `a ticked task reads done, a task Rob removed reads done, the rest open (${scd.recent.map(r => r.done).join(',')})`, 'site-done');
  const scodes = [];
  await lim3.rateClear(db3, lim3.rateKey('psite', tS));
  for (let i = 0; i < 11; i++) { const r11 = await pub('POST', { token: tS }, { action: 'site_change', text: `Limit ${i}` }); scodes.push(r11._status); }
  ok(scodes.slice(0, 10).every(c => c === 200) && scodes[10] === 429 && lead().portal.siteChanges.length === 10, `ten a day per token, the eleventh is 429, the log keeps ten (${scodes.join(',')}, ${lead().portal.siteChanges.length})`, 'site-limit');
  await lim3.rateClear(db3, lim3.rateKey('psite', tS));
  lead().retainer.planId = 'content-kit';
  sp = await pub('POST', { token: tS }, { action: 'site_change', text: 'Sneak one in' });
  ok(sp._status === 404 && lead().portal.siteChanges.length === 10, 'the door is shut without a site plan', 'site-gate-plan');
  lead().retainer.planId = 'site-care'; webP.forEach(p => { p.kind = 'brand'; });
  sp = await pub('POST', { token: tS }, { action: 'site_change', text: 'Sneak one in' });
  ok(sp._status === 404, 'the door is shut without a website project', 'site-gate-web');
  webP.forEach(p => { p.kind = 'website'; });
  /* the lead route never drops the log, and the admin cannot write it */
  await admin({ id: LEAD, set: { portal: { modules: { book: 'on' }, siteChanges: [{ id: 'fake', taskId: 'fake', text: 'Planted', at: '2026-01-01T00:00:00.000Z' }] } } });
  ok(lead().portal.siteChanges.length === 10 && !lead().portal.siteChanges.some(e => e.id === 'fake'), 'a portal write from the CRM carries the log forward and never writes it', 'site-carry');
  seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4k. referral (prompt 4): the card after delivery, the code (slug, else the token's first ten), never the token; the form */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tRf = lead().portal.token;
  _stores.projects.filter(p => p.leadId === LEAD).forEach(p => { p.deliveredAt = ''; p.stage = 'design'; });
  let rfr = await pub('GET', { token: tRf });
  ok(!card(rfr, 'referral'), 'nothing delivered: no referral card', 'referral-gate');
  _stores.projects.find(p => p._id === 'p0').deliveredAt = '2026-09-20T00:00:00.000Z';
  lead().showcase = { ...(lead().showcase || {}), published: true, slug: 'sharpless-detailing' };
  rfr = await pub('GET', { token: tRf }); let rc = card(rfr, 'referral');
  ok(rc && rc.code === 'sharpless-detailing' && rc.url === 'https://visualizestudio.org/?ref=sharpless-detailing' && rc.message.includes(rc.url) && rc.message.includes('Sharpless'), `delivered and published: the slug is the code (${JSON.stringify(rc)})`, 'referral-code');
  const rfk = Object.keys(rc || {}).sort().join(',');
  ok(rfk === 'code,id,message,sensitive,title,url', `the card is exactly its fields (${rfk})`, 'card-fields');
  lead().showcase.published = false;
  rfr = await pub('GET', { token: tRf }); rc = card(rfr, 'referral');
  ok(rc && rc.code === tRf.slice(0, 10) && rc.code.length === 10 && !JSON.stringify(rc).includes(tRf), `unpublished: the token's first ten characters, and the token itself never (${rc?.code})`, 'referral-code');
  /* the form: the code resolves to the client, lands on the submission and the new lead; an unknown code keeps the code */
  const subsH = (await load('submissions.js')).default;
  const form = async (body) => { const req = { method: 'POST', body, headers: { 'x-forwarded-for': '203.0.113.77' }, url: '/api/submissions', socket: {} }; const res = fakeRes(); try { await subsH(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
  const brief = { type: 'start', projectType: 'Website', name: 'Dana New', business: 'New Shop', email: 'dana@newshop.example', phone: '', fields: { Budget: '$500' } };
  _stores.submissions = _stores.submissions || [];
  let fr = await form({ ...brief, referredBy: tRf.slice(0, 10) });
  const subOf = (email) => (_stores.submissions || []).find(x => x.email === email);
  const leadOf = (email) => _stores.call_leads.find(x => x.email === email && !x.deleted);
  ok(fr._status === 200 && subOf('dana@newshop.example')?.referredBy?.business === 'Sharpless Detailing' && subOf('dana@newshop.example')?.referredBy?.leadId === LEAD, `the token prefix resolves to the client on the submission (${JSON.stringify(subOf('dana@newshop.example')?.referredBy)})`, 'referral-resolve');
  ok(leadOf('dana@newshop.example')?.referredBy?.business === 'Sharpless Detailing' && leadOf('dana@newshop.example')?.referredBy?.code === tRf.slice(0, 10), `the new lead carries Referred by (${JSON.stringify(leadOf('dana@newshop.example')?.referredBy)})`, 'referral-lead');
  lead().showcase.published = true;
  fr = await form({ ...brief, email: 'eli@second.example', referredBy: 'sharpless-detailing' });
  ok(fr._status === 200 && subOf('eli@second.example')?.referredBy?.business === 'Sharpless Detailing', 'the slug resolves too', 'referral-resolve');
  fr = await form({ ...brief, email: 'fay@third.example', referredBy: 'nobody-here' });
  ok(fr._status === 200 && subOf('fay@third.example')?.referredBy?.code === 'nobody-here' && subOf('fay@third.example')?.referredBy?.business === '' && leadOf('fay@third.example')?.referredBy?.code === 'nobody-here', 'an unknown code is kept as the code, with no business', 'referral-keep');
  fr = await form({ ...brief, email: 'gus@fourth.example', referredBy: 'x' });
  const fr2 = await form({ ...brief, email: 'hal@fifth.example', referredBy: '<script>' });
  ok(fr._status === 200 && fr2._status === 200 && subOf('gus@fourth.example')?.referredBy === undefined && subOf('hal@fifth.example')?.referredBy === undefined, 'a malformed code is dropped', 'referral-shape');
  fr = await form({ ...brief, email: 'ivy@sixth.example', referredBy: tRf.slice(0, 6) });
  ok(subOf('ivy@sixth.example')?.referredBy?.business === '' && subOf('ivy@sixth.example')?.referredBy?.leadId === '', 'six characters of a token never match by prefix', 'referral-prefix');
  fr = await form({ ...brief, email: 'jo@seventh.example' });
  ok(subOf('jo@seventh.example')?.referredBy === undefined && leadOf('jo@seventh.example')?.referredBy === undefined, 'no code, nothing written');
  const aw = await admin({ id: LEAD, set: { referredBy: { code: 'typed', leadId: 'x', business: 'Typed In', extra: 'no' } } });
  ok(aw._status === 200 && lead().referredBy?.business === 'Typed In' && lead().referredBy?.extra === undefined, 'the lead route carries referredBy in its shape and nothing more');
  _stores.submissions = []; seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;

  /* 4l. notifications (prompt 4): the device rows, the owner and client senders kept apart, the keys, one push per six hours,
   * the batch, the hooks (the lead route, the project route, the cron) and the CRM's device count */
  {
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tN = lead().portal.token;
  _stores.push_subscriptions = [{ _id: 'rob1', subscription: { endpoint: 'https://push.example/rob', keys: { p256dh: 'r', auth: 'r' } } }];
  const notify = await load('_lib/notify.js'); const cp = await load('_lib/clientPush.js'); const dbN = await (await load('_lib/mongo.js')).getDb();
  const subBody = (n) => ({ endpoint: `https://push.example/client-${n}`, expirationTime: null, keys: { p256dh: 'BPub'.repeat(5), auth: 'auth1234' } });
  let pn = await pub('GET', { token: tN }); let nc = card(pn, 'notifications');
  ok(nc && nc.devices === 0 && /ping/.test(nc.line), `the card is offered with no device yet (${JSON.stringify(nc)})`);
  const nk = Object.keys(nc || {}).sort().join(',');
  ok(nk === 'devices,id,line,sensitive,title', `the card is exactly its fields (${nk})`, 'card-fields');
  pn = await pub('POST', { token: tN }, { action: 'push_on', subscription: subBody(1) });
  const clientRows = () => _stores.push_subscriptions.filter(x => x.role === 'client');
  ok(pn._status === 200 && pn._json?.on === true && pn._json?.devices === 1 && clientRows().length === 1 && clientRows()[0].leadId === LEAD && clientRows()[0].subscription.endpoint === 'https://push.example/client-1', `push_on saves the device with role client and the client's id (${JSON.stringify(clientRows()[0])})`, 'push-role');
  ok(lead().portal.pushDevices === 1 && !!lead().portal.pushAt, 'the record counts the device (the CRM bell) and stamps when', 'push-devices');
  pn = await pub('POST', { token: tN }, { action: 'push_on', subscription: subBody(1) });
  ok(pn._json?.devices === 1 && clientRows().length === 1, 'the same endpoint twice is one row');
  pn = await pub('POST', { token: tN }, { action: 'push_on', subscription: { endpoint: 'http://plain.example/x', keys: { p256dh: 'a', auth: 'b' } } });
  const pn2 = await pub('POST', { token: tN }, { action: 'push_on', subscription: { endpoint: 'https://push.example/nokeys' } });
  ok(pn._status === 400 && pn2._status === 400 && clientRows().length === 1, 'a plain http endpoint or a subscription without keys is refused');
  await pub('POST', { token: tN }, { action: 'push_on', subscription: subBody(2) });
  ok(lead().portal.pushDevices === 2, 'two devices');
  const owner = await notify.ownerSubs(dbN); const mine = await notify.clientSubs(dbN, LEAD); const theirs = await notify.clientSubs(dbN, OTHER);
  ok(owner.length === 1 && owner[0]._id === 'rob1' && mine.length === 2 && theirs.length === 0, `Rob's sender sees only his devices, the client's only that client's (${owner.length},${mine.length},${theirs.length})`, 'push-filter');
  /* push_off is scoped to this client */
  /* The client app: the seed already holds a record with OTHER's id; it is replaced, not doubled, now that the door finds the client by id. */
  seed(); _stores.call_leads = _stores.call_leads.filter(l => String(l._id) !== OTHER); _stores.call_leads.push({ _id: OTHER, business: 'Other Co', stage: 'client', callStatus: 'booked', portal: { token: 'otherTOKENtoken0123456789ab', createdAt: '2026-01-01T00:00:00.000Z' } });
  await admin({ id: LEAD, set: { portal: {} } }); const tN2 = lead().portal.token;
  _stores.push_subscriptions = [];
  await pub('POST', { token: tN2 }, { action: 'push_on', subscription: subBody(1) });
  pn = await pub('POST', { token: 'otherTOKENtoken0123456789ab' }, { action: 'push_off', endpoint: 'https://push.example/client-1' });
  ok(pn._status === 200 && clientRows().length === 1 && lead().portal.pushDevices === 1, 'another client cannot switch this device off', 'push-own');
  pn = await pub('POST', { token: tN2 }, { action: 'push_off', endpoint: 'https://push.example/client-1' });
  ok(pn._status === 200 && pn._json?.devices === 0 && clientRows().length === 0 && lead().portal.pushDevices === 0, 'push_off removes the row and the count goes to zero', 'push-off');
  const lim4 = await load('_lib/limit.js'); await lim4.rateClear(dbN, lim4.rateKey('ppsh', tN2));
  const pcodes = []; for (let i = 0; i < 11; i++) { const r = await pub('POST', { token: tN2 }, { action: 'push_on', subscription: subBody(100 + i) }); pcodes.push(r._status); }
  ok(pcodes.slice(0, 10).every(c => c === 200) && pcodes[10] === 429, `ten toggles a day per token, the eleventh is 429 (${pcodes.join(',')})`, 'push-limit');
  await lim4.rateClear(dbN, lim4.rateKey('ppsh', tN2));
  /* the keys and the message */
  seed(); await admin({ id: LEAD, set: { portal: {} } }); const tN3 = lead().portal.token; void tN3;
  _stores.push_subscriptions = [];
  const T0 = Date.parse('2026-10-12T15:00:00.000Z');
  lead().checklists = [{ id: 'ckc', name: 'Portal', items: [{ id: 'ct1', text: 'Send the logo files', done: false, client: true, url: '' }, { id: 'ct2', text: 'Rob only', done: false, client: false }, { id: 'ct3', text: 'Done one', done: true, client: true }] }];
  lead().portal.approvals = [{ id: 'apA', label: 'Hero', url: '', status: 'pending', note: '', requestedAt: '2026-10-11T00:00:00.000Z', respondedAt: '' }, { id: 'apB', label: 'Card', url: '', status: 'approved', note: '', requestedAt: '2026-10-01T00:00:00.000Z', respondedAt: '2026-10-02T00:00:00.000Z' }];
  const pf = _stores.projects.find(p => p._id === 'p0'); pf.deliverables = [{ label: 'Logo pack', url: 'https://drive.example/logo' }]; pf.invoices = [{ id: 'invA', label: 'Deposit', amount: 100, dueAt: '2026-09-01', status: 'paid', sentAt: '2026-08-20T00:00:00.000Z', paidAt: '2026-08-25T00:00:00.000Z' }];
  const pw = _stores.projects.find(p => p._id === 'p1'); pw.invoices = [{ id: 'invB', label: 'Balance', amount: 300, dueAt: '2026-10-20', status: 'sent', sentAt: '2026-10-10T00:00:00.000Z' }, { id: 'invC', label: 'Draft', amount: 50, dueAt: '2026-11-01', status: 'draft', sentAt: '' }];
  let keys = cp.clientPushKeys(lead(), _stores.projects, T0);
  ok(keys.length === 4 && keys.includes('needs:ct1') && keys.includes('appr:apA:2026-10-11T00:00:00.000Z') && keys.includes('files:p0') && keys.includes('inv:invB:2026-10-10T00:00:00.000Z'), `the keys: the open client task, the pending approval, the paid files, the sent unpaid invoice (${keys.join(' ')})`, 'push-keys');
  /* only what Needs you shows them: never a task they wrote for themselves, a plan's payment that is weeks away, or a card I switched off */
  {
    const was = structuredClone([lead(), pw]); const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); const now = Date.now();
    lead().checklists.push({ id: 'fromclient', name: 'From Dan', items: [{ id: 'own1', text: 'Order more towels', done: false, client: true, addedBy: 'client' }] });
    let k = cp.clientPushKeys(lead(), _stores.projects, now);
    ok(k.includes('needs:ct1') && !k.includes('needs:own1'), `a task they added for themselves pings nobody (${k.join(' ')})`, 'push-own-task');
    pw.plan = { months: 6, monthly: 200 }; pw.invoices = [2, 33, 64, 95].map((n, i) => ({ id: `mo${i + 3}`, label: `Payment ${i + 3} of 6`, amount: 200, dueAt: day(n), status: 'sent', sentAt: '2026-10-10T00:00:00.000Z' }));
    k = cp.clientPushKeys(lead(), _stores.projects, now);
    ok(k.filter(x => x.startsWith('inv:')).join() === 'inv:mo3:2026-10-10T00:00:00.000Z', `a plan's payments ping one at a time, the one that waits now (${k.join(' ')})`, 'push-owed');
    pw.invoices = pw.invoices.slice(1);
    k = cp.clientPushKeys(lead(), _stores.projects, now);
    ok(!k.some(x => x.startsWith('inv:')), `and the next one says nothing until a week before its day (${k.join(' ')})`, 'push-owed');
    pw.plan = null; lead().portal.modules = { needs_you: 'off', approvals: 'off', pay: 'off', files: 'off' };
    k = cp.clientPushKeys(lead(), _stores.projects, now);
    ok(k.length === 0, `a card I switched off never pings (${k.join(' ')})`, 'push-cards-off');
    const put = (doc, old) => { for (const f of Object.keys(doc)) delete doc[f]; Object.assign(doc, old); };
    put(lead(), was[0]); put(pw, was[1]);
  }
  let msg = cp.clientPushMessage(lead(), keys);
  ok(msg.title === '3 things need you' && msg.body === '1 thing to do, 1 thing to approve, your files are ready, 1 payment to make.' && msg.url === 'https://app.visualizeclients.com/' && !msg.url.includes(lead().portal.token), `one message for the batch, the panel's home on the app host as the link, no token (${JSON.stringify(msg)})`, 'push-message');
  msg = cp.clientPushMessage(lead(), ['files:p0']);
  ok(msg.title === 'Your files are ready' && msg.body === 'Your files are ready.', 'only the files: the title says so');
  /* the tick: one push, then silence for six hours, then only what is new */
  const sentC = []; cp.senders.client = async (db, leadId, m) => { sentC.push({ leadId, ...m }); };
  let tr = await cp.clientPushTick(dbN, LEAD, { now: T0 });
  ok(tr.sent === false && tr.reason === 'no devices' && sentC.length === 0, 'no device: never a push', 'push-devices');
  lead().portal.pushDevices = 1;
  tr = await cp.clientPushTick(dbN, LEAD, { now: T0 });
  ok(tr.sent === true && tr.fresh === 4 && sentC.length === 1 && sentC[0].leadId === LEAD && sentC[0].body.startsWith('1 thing to do') && lead().portal.pushSeen.length === 4 && lead().portal.lastClientPushAt === new Date(T0).toISOString(), `the first tick sends one batched push and stamps what it covered (${JSON.stringify(tr)})`, 'push-batch');
  tr = await cp.clientPushTick(dbN, LEAD, { now: T0 + 60e3 });
  ok(tr.sent === false && tr.reason === 'nothing new' && sentC.length === 1, 'nothing new: no push', 'push-seen');
  lead().checklists[0].items.push({ id: 'ct4', text: 'Pick a font', done: false, client: true, url: '' });
  tr = await cp.clientPushTick(dbN, LEAD, { now: T0 + 2 * 3600e3 });
  ok(tr.sent === false && tr.reason === 'within six hours' && tr.pending === 1 && sentC.length === 1, 'something new two hours later waits: never more than one push per six hours', 'push-gap');
  tr = await cp.clientPushTick(dbN, LEAD, { now: T0 + 6 * 3600e3 + 1 });
  ok(tr.sent === true && tr.fresh === 1 && sentC.length === 2 && sentC[1].body === '1 thing to do.' && lead().portal.pushSeen.length === 5, `six hours on, one push with only the new thing (${sentC[1]?.body})`, 'push-gap');
  lead().checklists[0].items[0].done = true;
  tr = await cp.clientPushTick(dbN, LEAD, { now: T0 + 13 * 3600e3 });
  ok(tr.sent === false && sentC.length === 2, 'a task done is not news');
  /* the hooks: the lead route, the project route, the cron */
  lead().portal.lastClientPushAt = new Date(T0 - 9 * 3600e3).toISOString();
  const beforeHook = sentC.length;
  await admin({ id: LEAD, set: { checklists: [...lead().checklists, { id: 'ckd', name: 'Launch', items: [{ id: 'ct9', text: 'Approve the colours', done: false, client: true, url: '' }] }] } });
  ok(sentC.length === beforeHook + 1 && /thing to do/.test(sentC[sentC.length - 1].body), `a client task written from the CRM pings them (${sentC[sentC.length - 1]?.body})`, 'push-hook-lead');
  lead().portal.lastClientPushAt = new Date(T0 - 9 * 3600e3).toISOString();
  const PX = '507f1f77bcf86cd7994390e1'; _stores.projects.push({ _id: PX, leadId: LEAD, name: 'Site', kind: 'website', stage: 'build', createdAt: '2026-10-01T00:00:00.000Z', invoices: [{ id: 'invX', label: 'Balance', amount: 300, dueAt: '2026-10-20', status: 'sent', sentAt: '2026-10-10T00:00:00.000Z' }], deliverables: [] });
  lead().portal.pushSeen = [...lead().portal.pushSeen, 'inv:invX:2026-10-10T00:00:00.000Z'];
  const pr2 = await admin({ id: PX, set: { deliverables: [{ label: 'Site files', url: 'https://drive.example/site' }], invoices: [{ id: 'invX', label: 'Balance', amount: 300, dueAt: '2026-10-20', status: 'paid', sentAt: '2026-10-10T00:00:00.000Z', paidAt: '2026-10-12T00:00:00.000Z', ledgerId: 'lg1' }] } }, 'projects');
  ok(pr2._status === 200 && sentC.length === beforeHook + 2 && /files/.test(sentC[sentC.length - 1].body), `a project write that unlocks files pings them (${pr2._status}, ${sentC[sentC.length - 1]?.body})`, 'push-hook-project');
  lead().portal.lastClientPushAt = new Date(T0 - 9 * 3600e3).toISOString(); lead().portal.pushSeen = [];
  process.env.CRON_SECRET = 'cron-test-secret';
  const cronH = (await load('_routes/cron-reminders.js')).handler;
  _stores.settings = [..._stores.settings.filter(x => x._id !== 'notifications'), { _id: 'notifications', reminders: {}, sentReminderKeys: [] }];
  const realNow = Date.now; Date.now = () => T0; // 11 AM in New York: the sweep keeps the client's quiet hours, so the clock is not left to chance
  const cres = fakeRes(); await cronH({ method: 'GET', query: {}, headers: { authorization: 'Bearer cron-test-secret' }, url: '/api/cron/reminders', socket: {} }, cres);
  ok(cres._status === 200 && cres._json?.clientPushes === 1 && sentC.length === beforeHook + 3, `the reminders cron sweeps every client with a device and pushes the batch (${cres._status}, ${cres._json?.clientPushes})`, 'push-hook-cron');
  const cres2 = fakeRes(); await cronH({ method: 'GET', query: {}, headers: { authorization: 'Bearer cron-test-secret' }, url: '/api/cron/reminders', socket: {} }, cres2);
  Date.now = realNow;
  ok(cres2._json?.clientPushes === 0 && sentC.length === beforeHook + 3, 'a second sweep in the same six hours sends nothing');
  /* the lead route carries the push fields forward and never takes them from the body */
  await admin({ id: LEAD, set: { portal: { modules: { book: 'on' }, pushDevices: 9, pushSeen: ['x'], lastClientPushAt: '2020-01-01T00:00:00.000Z' } } });
  ok(lead().portal.pushDevices === 1 && !lead().portal.pushSeen.includes('x') && lead().portal.lastClientPushAt !== '2020-01-01T00:00:00.000Z', 'a portal write from the CRM carries the device count and the push stamps forward and never writes them', 'push-carry');
  cp.senders.client = notify.sendClientPush; delete process.env.CRON_SECRET;
  _stores.push_subscriptions = []; seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;
  }

  /* 4m. the activity ring (prompt 4): a counted view and a tap per card, the card id only, fifty kept, carried by the lead route */
  {
    seed(); await admin({ id: LEAD, set: { portal: {} } }); const tA = lead().portal.token;
    const lim5 = await load('_lib/limit.js'); const dbA = await (await load('_lib/mongo.js')).getDb();
    await lim5.rateClear(dbA, lim5.rateKey('pview', tA));
    await pub('GET', { token: tA }); await pub('GET', { token: tA });
    const act = () => (lead().portal.activity || []);
    ok(act().length === 1 && act()[0].t === 'view' && !!act()[0].at && Object.keys(act()[0]).sort().join(',') === 'at,t', `a counted view is one event { t, at } and the hourly debounce keeps it to one (${JSON.stringify(act())})`, 'activity-view');
    let ta = await pub('POST', { token: tA }, { action: 'tap', card: 'pay' });
    await pub('POST', { token: tA }, { action: 'tap', card: 'files' }); await pub('POST', { token: tA }, { action: 'tap', card: 'pay' });
    ok(ta._status === 200 && act().length === 4 && act().filter(e => e.t === 'tap' && e.card === 'pay').length === 2 && Object.keys(act()[1]).sort().join(',') === 'at,card,t', `a tap is { t, card, at } (${JSON.stringify(act().slice(1))})`, 'activity-tap');
    ta = await pub('POST', { token: tA }, { action: 'tap', card: 'owner@sharpless.example' });
    const ta2 = await pub('POST', { token: tA }, { action: 'tap' });
    ok(ta._status === 400 && ta2._status === 400 && act().length === 4, 'a tap must name a card the registry knows: nothing else is stored', 'activity-card');
    for (let i = 0; i < 60; i++) await pub('POST', { token: tA }, { action: 'tap', card: 'planner' });
    ok(act().length === 50 && act()[49].card === 'planner' && !act().some(e => e.t === 'view'), `the ring keeps the last fifty (${act().length})`, 'activity-cap');
    ok(!JSON.stringify(act().map(({ at, ...e }) => e)).includes('sharpless') && !JSON.stringify(act().map(({ at, ...e }) => e)).includes('555'), 'no PII in the ring (the stamps aside: a time can end in .555Z)');
    await admin({ id: LEAD, set: { portal: { modules: { book: 'on' }, activity: [{ t: 'tap', card: 'pay', at: '2020-01-01T00:00:00.000Z' }] } } });
    ok(act().length === 50 && !act().some(e => e.at === '2020-01-01T00:00:00.000Z'), 'a portal write from the CRM carries the ring forward and never writes it', 'activity-carry');
    seed(); await admin({ id: LEAD, set: { portal: {} } }); t3 = lead().portal.token;
  }

  /* 5. module states: off never renders even with data; on renders only with data; auto equals on */
  await admin({ id: LEAD, set: { portal: { modules: { contact: 'off', showcase: 'off' } } } });
  r2 = await pub('GET', { token: t3 });
  ok(!card(r2, 'contact') && !card(r2, 'showcase') && card(r2, 'book') && card(r2, 'pay'), `off never renders even with data (${cardIds(r2)})`, 'state-off');
  await admin({ id: LEAD, set: { portal: { modules: { contact: 'on', showcase: 'on', documents: 'on' } } } });
  r2 = await pub('GET', { token: t3 });
  ok(card(r2, 'contact') && card(r2, 'showcase') && !card(r2, 'documents'), `on renders only when resolve returns data: contact and showcase yes, documents (empty) no (${cardIds(r2)})`, 'state-on-empty');
  profile().phone = ''; profile().email = '';
  r2 = await pub('GET', { token: t3 });
  ok(!card(r2, 'contact'), 'on with nothing to show does not render (contact without my phone or email)', 'state-on-empty');
  profile().phone = '555 0100';
  await admin({ id: LEAD, set: { portal: { modules: { contact: 'auto' } } } });
  const rAuto = await pub('GET', { token: t3 });
  await admin({ id: LEAD, set: { portal: { modules: { contact: 'on' } } } });
  const rOn = await pub('GET', { token: t3 });
  ok(JSON.stringify(card(rAuto, 'contact')) === JSON.stringify(card(rOn, 'contact')) && card(rOn, 'contact'), 'auto equals on for the same data');
  ok(lead().portal.modules.showcase === 'on' && lead().portal.modules.contact === 'on', 'a modules write merges: the states not sent stay', 'modules-merge');
  r = await admin({ id: LEAD, set: { portal: { modules: { home: 'off', contact: 'maybe', bogus: 'on' } } } });
  ok(lead().portal.modules.home === undefined && lead().portal.modules.contact === 'on' && lead().portal.modules.bogus === undefined, 'home cannot be turned off, an unknown state or module is dropped', 'modules-whitelist');
  r2 = await pub('GET', { token: t3 });
  ok(card(r2, 'home'), 'home always renders');
  await admin({ id: LEAD, set: { portal: { template: 'website' } } });
  ok(lead().portal.template === 'website' && Object.entries(reg.PORTAL_TEMPLATES.website).every(([k, v]) => lead().portal.modules[k] === v), 'a template sets the modules to its defaults', 'template');
  await admin({ id: LEAD, set: { portal: { template: 'nope' } } });
  ok(lead().portal.template === '', 'an unknown template is stored as none');

  /* 6. documents: add, reorder, delete, bad links dropped, cap */
  const docs = [{ id: 'd1', label: 'Brand guide', url: 'https://drive.google.com/file/d/abc', kind: 'pdf' }, { id: 'd2', label: 'Content sheet', url: 'https://docs.google.com/spreadsheets/d/x', kind: 'sheet' }];
  r = await admin({ id: LEAD, set: { portal: { documents: docs } } });
  ok(r._status === 200 && lead().portal.documents.length === 2 && lead().portal.documents[0]?.id === 'd1' && lead().portal.documents[0]?.addedAt, 'two documents stored in order, addedAt stamped', 'documents');
  r2 = await pub('GET', { token: t3 });
  ok(card(r2, 'documents')?.items?.length === 2 && card(r2, 'documents').items[0].label === 'Brand guide' && card(r2, 'documents').items[0].kind === 'pdf', `the documents card renders them (${JSON.stringify(card(r2, 'documents'))})`, 'documents');
  const dk = Object.keys(card(r2, 'documents')?.items?.[0] || {}).sort().join(',');
  ok(dk === 'addedAt,id,kind,label,url', `a document item is exactly { id, label, url, kind, addedAt } (${dk})`, 'card-fields');
  await admin({ id: LEAD, set: { portal: { documents: [docs[1], docs[0]] } } });
  ok(lead().portal.documents[0]?.id === 'd2', 'a reorder is the new order', 'documents');
  await admin({ id: LEAD, set: { portal: { documents: [docs[0]] } } });
  ok(lead().portal.documents.length === 1 && lead().portal.documents[0]?.id === 'd1', 'a delete leaves the rest', 'documents');
  await admin({ id: LEAD, set: { portal: { documents: [{ id: 'x', label: 'Evil', url: 'javascript:alert(1)', kind: 'link' }, { id: 'y', label: '', url: 'https://ok.example' }, { id: 'z', label: 'Fine', url: 'https://ok.example', kind: 'weird' }] } } });
  ok(lead().portal.documents.length === 1 && lead().portal.documents[0]?.id === 'z' && lead().portal.documents[0]?.kind === 'link', 'a javascript: link and a blank label are dropped, an unknown kind becomes link', 'documents-safe');
  await admin({ id: LEAD, set: { portal: { documents: Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, label: `Doc ${i}`, url: 'https://ok.example/' + i })) } } });
  ok(lead().portal.documents.length === 50, 'documents cap at 50', 'documents-cap');
  await admin({ id: LEAD, set: { portal: { documents: [] } } });
  r2 = await pub('GET', { token: t3 });
  ok(!card(r2, 'documents'), 'an emptied list renders no documents card', 'auto-empty');

  /* 7. the PIN: hashed, never four digits in the record; a wrong one 401; five tries per fifteen minutes; the right one answers an unlock the GET honours */
  r = await admin({ id: LEAD, set: { portal: { pin: '1234' } } });
  const stored = lead().portal.pin;
  ok(r._status === 200 && stored && stored !== '1234' && !/^\d{4}$/.test(stored), `the PIN is stored hashed (${String(stored).slice(0, 8)}...)`, 'pin-hash');
  r = await admin({ id: LEAD, set: { portal: { pin: '12' } } });
  ok(lead().portal.pin === '' , 'a PIN that is not four digits clears it', 'pin-shape');
  await admin({ id: LEAD, set: { portal: { pin: '1234' } } });
  ok(lead().portal.pin === stored, 'the same PIN hashes the same');
  await admin({ id: LEAD, set: { portal: { modules: { contact: 'on' } } } });
  r2 = await pub('GET', { token: t3 });
  ok(r2._json?.pinned === true && r2._json?.unlocked === true, 'GET says the portal is pinned, and a signed in session is unlocked (the code is stronger than the PIN)', 'session-unlocks');
  let wrong = await pub('POST', { token: t3 }, { action: 'pin', pin: '0000' });
  ok(wrong._status === 401 && !wrong._json?.unlock, `a wrong PIN is 401 with no unlock (${wrong._status})`, 'pin-check');
  for (let i = 0; i < 4; i++) wrong = await pub('POST', { token: t3 }, { action: 'pin', pin: '0000' });
  const sixth = await pub('POST', { token: t3 }, { action: 'pin', pin: '1234' });
  ok(sixth._status === 429 && !sixth._json?.unlock && sixth._headers['retry-after'], `the sixth try in fifteen minutes is 429 even with the right PIN (${sixth._status})`, 'pin-limit');
  const { rateKey, rateClear } = await load('_lib/limit.js'); const { getDb } = await load('_lib/mongo.js');
  await rateClear(await getDb(), rateKey('ppin', t3));
  const right = await pub('POST', { token: t3 }, { action: 'pin', pin: '1234' });
  ok(right._status === 200 && typeof right._json?.unlock === 'string' && right._json.unlock.includes('.'), `the right PIN answers an unlock token (${right._status})`, 'pin-check');
  const bogus = await pub('POST', { token: t3 }, { action: 'nope' });
  ok(bogus._status === 400, 'an unknown action is 400');
  const other = await pub('POST', { token: t3 }, { action: 'pin', pin: 1234 });
  ok(other._status === 200 && other._json?.unlock, 'a numeric 1234 is the same PIN');

  /* 8. a sensitive card (test only) is locked until the device unlocked it; the unlock is bound to this token and expiry */
  const secret = { id: 'secret', title: 'Secret', order: 99, sensitive: true, defaultState: 'auto', auto: 'test', fields: ['amount'], resolve: () => ({ amount: 'owed 1,200', notes: 'internal', phone: '555-0199' }) };
  const withSecret = [...reg.PORTAL_MODULES, secret];
  const settings = { profile: profile(), meetingLink: '' };
  const lockedCards = reg.portalCards(lead(), _stores.projects, settings, { unlocked: false, modules: withSecret });
  const sc = lockedCards.find(c => c.id === 'secret');
  ok(sc && sc.locked === true && sc.amount === undefined && JSON.stringify(sc).includes('555-0199') === false, `locked: the sensitive card comes as { id, title, sensitive, locked } only (${JSON.stringify(sc)})`, 'pin-gate');
  const openCards = reg.portalCards(lead(), _stores.projects, settings, { unlocked: true, modules: withSecret });
  const so = openCards.find(c => c.id === 'secret');
  ok(so && so.amount === 'owed 1,200' && so.notes === undefined && so.phone === undefined && so.locked === undefined, `unlocked: the sensitive card carries only its fields (${JSON.stringify(so)})`, 'card-fields');
  ok(lockedCards.filter(c => !c.sensitive).length === openCards.filter(c => !c.sensitive).length, 'the lock touches only sensitive cards');
  /* The client app: what unlocks now is the session, so the session is what is verified: the signed cookie, its signature and its version. */
  const sess = await signIn(t3);
  r2 = await pub('GET', {}, undefined, { cookie: sess });
  ok(r2._status === 200 && r2._json?.unlocked === true, 'GET with the session says unlocked', 'unlock-verify');
  r2 = await pub('GET', {}, undefined, { cookie: sess.replace(/.$/, c => (c === 'a' ? 'b' : 'a')) });
  ok(r2._status === 401 && r2._json?.unlocked === undefined, 'a tampered session is not unlocked (401, nothing read)', 'unlock-verify');
  const [exp] = right._json.unlock.split('.');
  ok(Number(exp) > Date.now() + 29 * 86400000 && Number(exp) < Date.now() + 31 * 86400000, 'the unlock lasts thirty days', 'unlock-days');
  await admin({ id: LEAD, action: 'reset-code' }, 'client-app', 'POST');
  r2 = await pub('GET', {}, undefined, { cookie: sess });
  ok(r2._status === 401 && r2._json?.unlocked === undefined, 'a Reset code kills the old session too', 'unlock-verify');
  await admin({ id: LEAD, set: { portal: { pin: '' } } });
  r2 = await pub('GET', { token: lead().portal.token });
  ok(lead().portal.pin === '' && r2._json?.pinned === false && r2._json?.unlocked === true, 'an empty PIN clears it; the portal is open again');
  const nopin = await pub('POST', { token: lead().portal.token }, { action: 'pin', pin: '1234' });
  ok(nopin._status === 200 && nopin._json?.unlock === '', 'POST pin on a portal without a PIN answers an empty unlock');

  /* 9. the settings profile: the four new fields are shaped */
  r = await admin({ set: { profile: { phone: '+1 (555) 010-0199 ext', email: 'not an email', calendlyLink: 'javascript:alert(1)', hours: '  Weekdays   9 to 5 ' } } }, 'settings');
  const pr = profile();
  ok(r._status === 200 && pr.phone === '+1 (555) 010-0199' && pr.email === '' && pr.calendlyLink === '' && pr.hours === 'Weekdays 9 to 5', `the profile shapes phone, email, calendlyLink and hours (${JSON.stringify({ phone: pr.phone, email: pr.email, calendlyLink: pr.calendlyLink, hours: pr.hours })})`, 'profile-shape');
  const { MEETING_LINK } = await load('_lib/config.js');
  r2 = await pub('GET', { token: lead().portal.token });
  ok(card(r2, 'book')?.url === MEETING_LINK, `no Calendly link in the profile: the book card falls back to the studio link in the config (${card(r2, 'book')?.url})`);
  process.env.CALENDLY_MEETING_LINK = 'https://calendly.com/visualize/studio';
  r2 = await pub('GET', { token: lead().portal.token });
  ok(card(r2, 'book')?.url === 'https://calendly.com/visualize/studio', 'CALENDLY_MEETING_LINK overrides the config link');
  delete process.env.CALENDLY_MEETING_LINK;
  await admin({ id: LEAD, set: { portal: { modules: { book: 'off' } } } });
  r2 = await pub('GET', { token: lead().portal.token });
  ok(!card(r2, 'book'), 'book off hides the card', 'state-off');

  /* 10. the public door: only GET and POST, the body cap, no admin */
  const del = await pub('DELETE', { token: lead().portal.token });
  ok(del._status === 405, `DELETE is 405 (${del._status})`);

  {
  /* 11. Portal revamp: the three door actions the app's sheets use (message, call_request, review) and the open times read.
   * Each is the session's lead and nothing else, behind its own limiter, capped, $set (and $push with $slice), one Portal task. */
  seed(); await admin({ id: LEAD, set: { portal: {} } });
  const tM = lead().portal.token;
  const portalTasks = () => ((lead().checklists || []).find(l => l.name === 'Portal')?.tasks || (lead().checklists || []).find(l => l.name === 'Portal')?.items || []);
  let m1 = await pub('POST', { token: tM }, { action: 'message', text: '  Can we make the <b>logo</b> bigger\n\n\n\non the van?  ', leadId: OTHER });
  const msgs = lead().portal.messages || [];
  ok(m1._status === 200 && Object.keys(m1._json || {}).sort().join(',') === 'line,ok', `message answers exactly { ok, line } (${m1._status} ${JSON.stringify(m1._json)})`, 'msg-whitelist');
  ok(msgs.length === 1 && Object.keys(msgs[0]).sort().join(',') === 'at,id,text' && msgs[0].text === 'Can we make the logo bigger\n\non the van?', `the message is stored as { id, text, at } with tags stripped (${JSON.stringify(msgs[0])})`, 'msg-shape');
  ok(!(_stores.call_leads.find(l => String(l._id) === OTHER).portal?.messages), 'a leadId in the body is ignored: the message lands on the session\'s own record', 'msg-session');
  ok(portalTasks().some(t => t.text === 'Reply to Sharpless Detailing' && t.due), `a task "Reply to Sharpless Detailing" on the Portal list, due today (${portalTasks().map(t => t.text).join(' | ')})`, 'msg-task');
  const mLong = await pub('POST', { token: tM }, { action: 'message', text: 'x'.repeat(1001) });
  const mEmpty = await pub('POST', { token: tM }, { action: 'message', text: '  <i></i>  ' });
  const mMax = await pub('POST', { token: tM }, { action: 'message', text: 'y'.repeat(1000) });
  ok(mLong._status === 400 && mEmpty._status === 400 && mMax._status === 200, `1001 characters and an empty message are 400, 1000 is fine (${mLong._status}, ${mEmpty._status}, ${mMax._status})`, 'msg-cap');
  const mBare = await pub('POST', { token: tM }, { action: 'message', text: 'token alone' }, { bare: true });
  ok(mBare._status === 401 && !(lead().portal.messages || []).some(x => x.text === 'token alone'), `the token alone is 401 and writes nothing (${mBare._status})`, 'msg-session');
  lead().portal.messages = Array.from({ length: 49 }, (_, i) => ({ id: `old${i}`, text: `old ${i}`, at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }));
  await pub('POST', { token: tM }, { action: 'message', text: 'number fifty' }); await pub('POST', { token: tM }, { action: 'message', text: 'number fifty one' });
  const kept = lead().portal.messages;
  ok(kept.length === 50 && kept[0].id === 'old1' && kept[49].text === 'number fifty one', `portal.messages keeps the last fifty (${kept.length}, first ${kept[0]?.id})`, 'msg-slice');
  const mCodes = []; for (let i = 0; i < 20; i++) mCodes.push((await pub('POST', { token: tM }, { action: 'message', text: `limit ${i}` }))._status);
  ok(mCodes.includes(429) && mCodes.indexOf(429) === 16, `twenty messages a day (four already sent), then 429 (${mCodes.join(',')})`, 'msg-limit');
  await admin({ id: LEAD, set: { portal: { hours: 'Weekdays', messages: [], callRequest: { start: '2099-01-01T15:00:00.000Z' } } } });
  ok(lead().portal.messages.length === 50 && !lead().portal.callRequest && lead().portal.hours === 'Weekdays', 'a CRM portal write carries the messages forward and never takes messages or a call request from the request', 'msg-carry');

  /* the open times: { slots } and nothing else, start times only */
  seed(); await admin({ id: LEAD, set: { portal: {} } });
  const tC = lead().portal.token;
  const tm = await pub('GET', { token: tC, view: 'times' });
  const slots = tm._json?.slots || [];
  ok(tm._status === 200 && Object.keys(tm._json || {}).join(',') === 'slots' && slots.length > 0 && slots.every(x => typeof x === 'string' && new Date(x).toISOString() === x), `?view=times answers exactly { slots }, ISO start times only (${tm._status}, ${slots.length})`, 'times-whitelist');
  const tmBare = await pub('GET', { token: tC, view: 'times' }, undefined, { bare: true });
  ok(tmBare._status === 401 && !tmBare._json?.slots, 'the open times need the session: the token alone is 401', 'times-session');
  const book0 = card(await pub('GET', { token: tC }), 'book');
  ok(book0?.live === true && book0?.request === '', `the book card says the app's own sheet is live, with no request waiting (${JSON.stringify(book0)})`, 'book-live');

  /* call_request: one of the open times, checked again at the write; one at a time; never books, never a meeting */
  const before = JSON.stringify({ meeting: lead().meeting, stage: lead().stage, deal: lead().deal });
  const odd = new Date(Date.parse(slots[0]) + 17 * 60e3).toISOString();
  const cOdd = await pub('POST', { token: tC }, { action: 'call_request', start: odd });
  const cPast = await pub('POST', { token: tC }, { action: 'call_request', start: '2020-01-01T15:00:00.000Z' });
  const cJunk = await pub('POST', { token: tC }, { action: 'call_request', start: 'tomorrow at ten' });
  ok(cOdd._status === 409 && cPast._status === 409 && cJunk._status === 400 && !lead().portal.callRequest, `a time that is not open is 409, a past one 409, junk 400, and nothing is stored (${cOdd._status}, ${cPast._status}, ${cJunk._status})`, 'call-open');
  _stores.call_leads.push({ _id: '507f1f77bcf86cd799439063', business: 'Taken Co', stage: 'booked', meeting: (() => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(slots[0])).reduce((o, x) => ({ ...o, [x.type]: x.value }), {}); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, type: 'call' }; })() });
  const cTaken = await pub('POST', { token: tC }, { action: 'call_request', start: slots[0] });
  ok(cTaken._status === 409 && !lead().portal.callRequest, `a slot a CRM meeting took since the sheet opened is 409 at the write (${cTaken._status})`, 'call-recheck');
  const cBare = await pub('POST', { token: tC }, { action: 'call_request', start: slots[1] }, { bare: true });
  ok(cBare._status === 401 && !lead().portal.callRequest, 'call_request with the token alone is 401', 'call-session');
  const cOk = await pub('POST', { token: tC }, { action: 'call_request', start: slots[1], leadId: OTHER });
  const cr = lead().portal.callRequest || {};
  ok(cOk._status === 200 && Object.keys(cOk._json || {}).sort().join(',') === 'line,ok,request' && cr.start === slots[1] && cr.at && /^cr/.test(cr.taskId || ''), `an open time is stored as portal.callRequest { start, at, taskId } (${cOk._status} ${JSON.stringify(cr)})`, 'call-store');
  ok(portalTasks().some(t => t.id === cr.taskId && t.text === 'Confirm call with Sharpless Detailing'), 'a task "Confirm call with Sharpless Detailing" on the Portal list', 'call-task');
  ok(JSON.stringify({ meeting: lead().meeting, stage: lead().stage, deal: lead().deal }) === before && !lead().gcal && !(_stores.settings || []).some(s => s._id === 'gcal'), 'a call request never books: no meeting, no stage, no deal, nothing on Google', 'call-no-book');
  const cTwo = await pub('POST', { token: tC }, { action: 'call_request', start: slots[2] });
  ok(cTwo._status === 409 && cTwo._json?.pending === true && lead().portal.callRequest.start === slots[1], `one request at a time: a second is 409 pending and the first stands (${cTwo._status})`, 'call-one');
  const book1 = card(await pub('GET', { token: tC }), 'book');
  ok(book1?.request === slots[1], `the book card carries the waiting request for the Home line (${book1?.request})`, 'call-card');
  const rawCard = JSON.stringify(await pub('GET', { token: tC }));
  ok(!rawCard.includes(cr.taskId), 'the request\'s task id never leaves the server', 'call-card');
  /* the CRM: Not this time clears it (and Book it is the same PATCH with the meeting); a client cannot write it */
  await admin({ id: LEAD, set: { portal: { clearRequest: true } } });
  ok(lead().portal.callRequest === null, 'clearRequest from the CRM clears the call request', 'call-clear');
  lead().portal.callRequest = { start: '2020-01-01T15:00:00.000Z', at: '2020-01-01T00:00:00.000Z', taskId: 'crold' };
  const cAfter = await pub('POST', { token: tC }, { action: 'call_request', start: slots[2] });
  ok(cAfter._status === 200 && lead().portal.callRequest.start === slots[2], `a request whose time has passed no longer blocks a new one (${cAfter._status})`, 'call-one');
  const cCodes = []; for (let i = 0; i < 6; i++) { lead().portal.callRequest = null; cCodes.push((await pub('POST', { token: tC }, { action: 'call_request', start: slots[3 + i] }))._status); }
  ok(cCodes.includes(429), `five call requests a day, then 429 (${cCodes.join(',')})`, 'call-limit');

  /* review: the review link's own validation and consent gate, keyed by the client's review token */
  seed(); await admin({ id: LEAD, set: { portal: {} } });
  const tR = lead().portal.token;
  const rNone = await pub('POST', { token: tR }, { action: 'review', rating: 5, text: 'Rob made the whole thing easy from start to finish.', consent: true });
  ok(rNone._status === 404, `no review link on the record: the review action is 404 (${rNone._status})`, 'app-review-gate');
  lead().reviews = { visualize: { token: 'rvTESTreviewtoken0123456789' }, testimonials: [{ id: 'keep1', name: 'Old', text: 'an older review kept', status: 'approved' }] };
  const rShort = await pub('POST', { token: tR }, { action: 'review', rating: 5, text: 'Great', consent: true });
  const rStars = await pub('POST', { token: tR }, { action: 'review', rating: 9, text: 'Rob made the whole thing easy from start to finish.', consent: true });
  const rConsent = await pub('POST', { token: tR }, { action: 'review', rating: 5, text: 'Rob made the whole thing easy from start to finish.', consent: 'yes' });
  const rBare = await pub('POST', { token: tR }, { action: 'review', rating: 5, text: 'Rob made the whole thing easy from start to finish.', consent: true }, { bare: true });
  ok(rShort._status === 400 && rStars._status === 400 && rConsent._status === 400 && rBare._status === 401 && lead().reviews.testimonials.length === 1, `the review link's own rules: short text, a rating past five and consent that is not true or false are 400, the token alone 401 (${rShort._status}, ${rStars._status}, ${rConsent._status}, ${rBare._status})`, 'app-review-rules');
  const rOk = await pub('POST', { token: tR }, { action: 'review', rating: 5, text: 'Rob made the whole thing easy from start to finish.', consent: false, name: 'Someone Else' });
  const tl = lead().reviews.testimonials;
  ok(rOk._status === 200 && tl.length === 2 && tl[0].id === 'keep1' && tl[1].name === 'Dan' && tl[1].business === 'Sharpless Detailing' && tl[1].consent === false && tl[1].status === 'pending' && tl[1].rating === 5, `a review lands pending on the record, the older one kept, the name the contact's, consent as sent (${rOk._status} ${JSON.stringify(tl[1] || {}).slice(0, 160)})`, 'app-review-store');
  const rAgain = await pub('POST', { token: tR }, { action: 'review', rating: 4, text: 'One more review from the same client, ten minutes later.', consent: true });
  ok(rAgain._status === 429 && lead().reviews.testimonials.length === 2, `the review link's limiter holds through the app: a second within ten minutes is 429 (${rAgain._status})`, 'app-review-limit');


  /* 12. Two at once: every door here that adds or moves a task writes the client's whole lists, so each goes through writeLists
   * (api/_lib/listWrite.js), over the lists it read. A read in this fake is a copy, so these really do cross. */
  {
    const items = () => (lead().checklists || []).flatMap(l => l.items || []);
    const texts = () => items().map(t => t.text);
    let tQ; let cQ;
    const fresh = async () => {
      seed(); await admin({ id: LEAD, set: { portal: {} } }); tQ = lead().portal.token;
      lead().checklists = [{ id: 'l1', name: 'Kickoff', items: [{ id: 'k1', text: 'Send your logo files', client: true }, { id: 'k2', text: 'Pick a colour', client: true }] }];
      lead().portal.approvals = [{ id: 'q1', label: 'Hero', status: 'pending', requestedAt: '2026-12-01T00:00:00.000Z' }, { id: 'q2', label: 'Menu', status: 'pending', requestedAt: '2026-12-01T00:00:00.000Z' }];
      lead().retainer = { planId: 'site-care', amount: 100, status: 'active', billDay: 15, nextBillAt: '2026-11-15', stripeSubscriptionId: 'sub_q' };
      _stores.orders = [{ _id: 'oq', leadId: LEAD, source: 'crm', status: 'delivered', items: [{ productId: 'stickers-50', label: 'Stickers, 50 pack', qty: 1 }] }];
      cQ = await signIn(tQ); robSent.length = 0;
    };
    const ask = (body) => pub('POST', { token: tQ }, body, { cookie: cQ });
    await fresh();
    const openAt = (await pub('GET', { token: tQ, view: 'times' }))._json?.slots?.[1];
    const all = await Promise.all([
      ask({ action: 'message', text: 'The van is ready' }), ask({ action: 'call_request', start: openAt }), ask({ action: 'site_change', text: 'Swap the hero' }),
      ask({ action: 'approve', id: 'q1', decision: 'approved' }), ask({ action: 'approve', id: 'q2', decision: 'changes', note: 'Bigger' }),
      ask({ action: 'task_add', title: 'Call the bank', who: 'rob' }), ask({ action: 'task_done', listId: 'l1', itemId: 'k1', done: true }), ask({ action: 'reorder', items: [{ id: 'stickers-50', qty: 2 }] }),
    ]);
    const want = [/^Reply to Sharpless/, /^Confirm call with/, /^Site change: Swap the hero/, /approved Hero$/, /wants changes on Menu: Bigger/, /^Call the bank$/, /^Print reorder from/];
    const lost = want.filter(re => texts().filter(t => re.test(t)).length !== 1).map(String);
    ok(all.every(x => x._status === 200) && !lost.length && items().find(t => t.id === 'k1')?.done === true && items().find(t => t.id === 'k2')?.done !== true, `eight things she does at the same moment: every task is on the record once and the tick stands (${all.map(x => x._status).join(',')}; lost ${lost.join(' ') || 'none'})`, 'lists-race');
    ok((lead().portal.messages || []).length === 1 && lead().portal.callRequest?.start === openAt && (lead().portal.siteChanges || []).length === 1 && lead().portal.approvals.map(a => a.status).join() === 'approved,changes' && robSent.length === 8, `and what each one stored beside its task is there too, each pushed to Rob once (${robSent.length})`, 'lists-race');
    /* Rob writes the same record between her read and her write: fn runs the moment before a write lands, once or every time. */
    const beforeWrite = (fn, { every = false } = {}) => { const L = _stores.call_leads; let n = 0; let busy = false; L.find = function find(...a) { const last = _log.at(-1); if (!busy && last?.op === 'updateOne' && last.collection === 'call_leads' && (every || !n)) { busy = true; n += 1; fn(n); busy = false; } return Array.prototype.find.apply(this, a); }; return () => { delete L.find; }; };
    await fresh();
    let undo = beforeWrite(() => { lead().checklists = [...lead().checklists, { id: 'l2', name: 'Rob', items: [{ id: 'r1', text: 'Order the wrap' }] }]; });
    const mid = await ask({ action: 'message', text: 'Is it on the way?' }); undo();
    ok(mid._status === 200 && texts().includes('Order the wrap') && texts().some(t => /^Reply to/.test(t)), `a task Rob adds between her read and her write is kept beside hers (${mid._status} ${texts().join(' | ')})`, 'lists-race');
    await fresh();
    undo = beforeWrite(() => { lead().portal.approvals = [...lead().portal.approvals, { id: 'q3', label: 'Footer', status: 'pending', requestedAt: '2026-12-02T00:00:00.000Z' }]; });
    const add = await ask({ action: 'approve', id: 'q1', decision: 'approved' }); undo();
    ok(add._status === 200 && lead().portal.approvals.map(a => `${a.id}:${a.status}`).join() === 'q1:approved,q2:pending,q3:pending', `an approval Rob asks for between her read and her answer is kept (${add._status} ${lead().portal.approvals.map(a => `${a.id}:${a.status}`).join()})`, 'approve-rest');
    /* Somebody else writes first every single time: nothing of hers is stored and she is told so. */
    const lose = async (body) => { await fresh(); const stop = beforeWrite((n) => { lead().checklists = [{ id: `z${n}`, name: 'Rob', items: [] }]; }, { every: true }); const x = await ask(body); stop(); return x; };
    const said = [];
    for (const body of [{ action: 'message', text: 'Hello' }, { action: 'call_request', start: openAt }, { action: 'site_change', text: 'Swap it' }, { action: 'approve', id: 'q1', decision: 'approved' }, { action: 'reorder', items: [{ id: 'stickers-50', qty: 2 }] }, { action: 'task_add', title: 'Call the bank', who: 'rob' }]) {
      const x = await lose(body);
      said.push(x._status === 503 && x._json?.error === 'That did not save. Try again.' && !texts().length && !robSent.length && !(lead().portal.messages || []).length && !lead().portal.callRequest && !(lead().portal.siteChanges || []).length && lead().portal.approvals[0].status === 'pending' && _stores.orders.length === 1 ? 'ok' : `${body.action} ${x._status}`);
    }
    ok(said.every(x => x === 'ok'), `a write that never gets its turn is a 503 that says so, with nothing stored and no push (${said.join(', ')})`, 'lists-lost');

    /* one answer on one approval, one tick on one task */
    await fresh();
    let two = await Promise.all([ask({ action: 'approve', id: 'q1', decision: 'approved' }), ask({ action: 'approve', id: 'q1', decision: 'changes', note: 'Bigger' })]);
    ok(two.map(x => x._status).sort().join() === '200,409' && texts().filter(t => /Hero/.test(t)).length === 1 && robSent.length === 1 && lead().portal.approvals[0].status === (two[0]._status === 200 ? 'approved' : 'changes'), `Approve on one phone and Ask for a change on another at the same moment: the first stands, the second is told it is answered, one task and one push (${two.map(x => x._status).join()}, ${robSent.length} pushes)`, 'approve-once');
    await fresh();
    two = await Promise.all([1, 2].map(() => ask({ action: 'task_done', listId: 'l1', itemId: 'k1', done: true })));
    ok(two.every(x => x._status === 200 && x._json?.done === true && x._json?.doneAt === items()[0].doneAt) && robSent.length === 1, `the same task ticked twice at the same moment is one tick and one push (${two.map(x => x._status).join()}, ${robSent.length} pushes)`, 'tick-once');
    const at = items()[0].doneAt; lead().updatedAt = 'still'; robSent.length = 0;
    const again = await ask({ action: 'task_done', listId: 'l1', itemId: 'k1', done: true });
    ok(again._status === 200 && JSON.stringify(again._json) === JSON.stringify({ ok: true, done: true, doneAt: at }) && items()[0].doneAt === at && lead().updatedAt === 'still' && !robSent.length, `a tick on a task that is already done answers the day it was done and writes and pushes nothing (${again._status} ${JSON.stringify(again._json)}, ${robSent.length} pushes)`, 'tick-once');
  }

  /* Portal next, the door: one Needs you list, the facts the pages read (docs/portal-approved/SPEC.md sections 3 and 5). */
  {
    seed(); await admin({ id: LEAD, set: { portal: {} } });
    const tL = lead().portal.token; const P1 = _stores.projects.find(p => p._id === 'p1');
    const NY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
    const today = NY(Date.now()); const day = (n) => NY(Date.parse(`${today}T17:00:00.000Z`) + n * 864e5);
    const read = () => pub('GET', { token: tL }); const kinds = (x) => (x._json?.needs || []).map(n => n.kind).join(',');
    const it = (x, id) => (x._json?.needs || []).find(n => n.id === id);
    P1.invoices[1].dueAt = day(-8);
    lead().portal.approvals = [{ id: 'aa', label: 'Homepage', url: 'https://img.example/home.png', back: 'javascript:alert(1)', status: 'pending', requestedAt: '2026-12-01T00:00:00.000Z' }];
    lead().planner = { enabled: true, token: 'myPLANNERtoken0123456789abcdefgh' };
    _stores.posts = [
      { _id: 'n1', leadId: LEAD, date: day(-7), kind: 'post', status: 'review', reviewAt: '2026-12-20T15:00:00.000Z' },
      { _id: 'n0', leadId: LEAD, date: day(-8), kind: 'post', status: 'review', reviewAt: '2026-12-01T15:00:00.000Z' },
      { _id: 'n9', leadId: LEAD, date: day(3), kind: 'ad', status: 'review', ad: { startDate: day(-8) } },
      { _id: 'n2', leadId: LEAD, date: day(40), kind: 'ad', status: 'review', reviewAt: '2026-12-03T15:00:00.000Z' },
      { _id: 'n3', leadId: LEAD, date: day(0), kind: 'post', status: 'review' },
      { _id: 'n4', leadId: LEAD, date: day(0), kind: 'post', status: 'review', archived: true },
      { _id: 'n5', leadId: LEAD, date: day(0), kind: 'post', status: 'making' },
      { _id: 'n6', leadId: LEAD, date: day(0), kind: 'post', status: 'approved' },
      { _id: 'n7', leadId: LEAD, date: day(0), kind: 'ad', status: 'approved' },
      { _id: 'n8', leadId: LEAD, date: day(9), kind: 'post', status: 'approved' },
    ];
    _stores.forms = [
      { _id: 'fq', leadId: LEAD, title: 'Brand intake', kind: 'form', status: 'sent', sentAt: '2026-12-05T00:00:00.000Z', estimateMin: 5, fields: [{ id: 'h', type: 'heading', label: 'About you' }, { id: 'a', type: 'short', label: 'A' }, { id: 'b', type: 'short', label: 'B' }] },
      { _id: 'fk', leadId: LEAD, title: 'Which van', kind: 'ask', status: 'sent', sentAt: '2026-12-04T00:00:00.000Z', dueAt: day(2), fields: [{ id: 'a1', type: 'long', label: 'Which van do you want on the homepage?' }] },
    ];
    _stores.form_responses = [{ _id: 'd1', formId: 'fq', leadId: LEAD, draft: true, answers: [{ a: 'yes', b: '' }] }];
    lead().checklists = [
      { id: 'k1', name: 'Kickoff', items: [
        { id: 'tk1', text: 'Send the van photos', client: true, note: 'The site opens with your van.', url: 'https://drive.google.com/x', due: new Date(`${today}T22:00:00-05:00`).toISOString() },
        { id: 'tk2', text: 'Pick a colour', client: true, due: new Date(`${today}T00:30:00-05:00`).toISOString() },
        { id: 'tk3', text: 'My own thing', note: 'they are slow to pay' },
        { id: 'scmabc123xyz', text: 'Site change: swap the photo', note: 'their own words', url: 'https://res.cloudinary.com/x/y.jpg', client: true },
        { id: 'tk4', text: 'Ask the bank', client: true, note: 'x', url: 'javascript:alert(1)' },
      ] },
      { id: 'fromclient', name: 'From Dan', items: [{ id: 'ctabc', text: 'Buy a tripod', client: true, addedBy: 'client' }] },
    ];
    let n = await read(); let list = n._json?.needs || [];
    ok(kinds(n) === 'pay,task,task,putup,ask,approval,posts,form,task,task', `one list in one order: the overdue payment, then by day, then the approval and the posts, then the rest (${kinds(n)})`, 'needs-one-order');
    ok(list.findIndex(x => x.kind === 'pay') < list.findIndex(x => x.kind === 'approval') && list[0].pastDue === true, 'an approval never comes before an overdue payment', 'needs-late-first');
    const pay1 = it(n, 'pay');
    ok(pay1 && pay1.label === 'Balance' && pay1.amountText === '$350' && pay1.due === day(-8) && pay1.sentAt === '2026-10-01T00:00:00.000Z' && Array.isArray(pay1.methods) && !('n' in pay1), `a payment carries Rob's own label, the amount, its day and when he sent it (${JSON.stringify({ ...pay1, methods: 0 })})`, 'needs-facts');
    const tk1 = it(n, 't-tk1'); const tk2 = it(n, 't-tk2');
    ok(tk1 && tk1.due === today && tk1.pastDue === false && tk2 && tk2.due === today && tk2.pastDue === false, `a day is New York's: ten tonight and half past midnight are both today and neither is late (${tk1?.due}, ${tk2?.due})`, 'needs-day');
    ok(tk1 && tk1.href === 'https://drive.google.com/x' && tk1.label === 'Send the van photos' && tk1.listId === 'k1' && tk1.itemId === 'tk1', 'a task for them carries its words, where it is and its link, under href', 'needs-facts');
const notes = ['The site opens with your van.', 'their own words', 'slow to pay'];
    ok(list.filter(x => x.kind === 'task').length === 4 && list.filter(x => x.kind === 'task').every(x => !('why' in x)) && notes.every(v => !JSON.stringify(n._json).includes(v)), 'a note never leaves: not on my own task, not on one the server wrote, and not on one marked for them, because the box does not say they can read it', 'needs-why');
    ok(list.filter(x => x.kind === 'task').every(x => (x.href || '') === (card(n, 'needs_you')?.items || []).find(y => `t-${y.id}` === x.id)?.url) && !('href' in it(n, 't-tk4')), 'a task has the link its card already has and no other, never a javascript: one', 'needs-facts');
    ok(!it(n, 't-ctabc') && !JSON.stringify(n._json?.needs).includes('tripod'), 'a task they wrote down for themselves is not something I need', 'needs-own-task');
    const posts = it(n, 'posts');
    ok(posts && posts.count === 3 && posts.sentAt === '2026-12-03T15:00:00.000Z' && list.filter(x => x.kind === 'posts').length === 1, `posts are one item with every post the review queue holds, seven days back and an ad included, eight days back never, since the first came up (${JSON.stringify(posts)})`, 'needs-posts');
    const up = it(n, 'putup');
    ok(JSON.stringify(up) === JSON.stringify({ id: 'putup', kind: 'putup', title: "Put up today's post", verb: 'Open', due: today, pastDue: false, sentAt: '', count: 1, ref: 'n6' }), `a post they put up today is one thing that needs them, its own post, never an ad and never tomorrow's (${JSON.stringify(up)})`, 'needs-putup');
    _stores.posts.push({ _id: 'n10', leadId: LEAD, date: today, kind: 'post', status: 'approved' }, { _id: 'n11', leadId: LEAD, date: today, kind: 'post', status: 'approved', deleted: true });
    const up2 = it(await read(), 'putup');
    ok(up2?.count === 2 && up2.title === 'Put up 2 posts today' && !('ref' in up2), `two on one day are still one thing, with no one post to open (${JSON.stringify(up2)})`, 'needs-putup');
    _stores.posts = _stores.posts.filter(p => p._id !== 'n10' && p._id !== 'n11');
    ok(n._json?.tasksOpen === 1, `the number on their own list comes with Home: theirs that are open, none of what Rob asked for (${n._json?.tasksOpen})`, 'own-tasks-open');
    lead().checklists[1].items[0].done = true;
    ok(!('tasksOpen' in ((await read())._json || {})), 'with nothing open there is no number', 'own-tasks-open');
    delete lead().checklists[1].items[0].done;
    const ask = it(n, 'f-fk'); const form = it(n, 'f-fq');
    ok(ask && ask.kind === 'ask' && ask.label === 'Which van do you want on the homepage?' && ask.due === day(2) && ask.answered === 0 && ask.total === 1 && ask.ref === 'fk', `an ask is its question (${JSON.stringify(ask)})`, 'needs-facts');
    ok(form && form.kind === 'form' && form.label === 'Brand intake' && form.answered === 1 && form.total === 2 && form.estimateMin === 5 && form.sentAt === '2026-12-05T00:00:00.000Z', `a form is its title, how far they are and about how long (${JSON.stringify(form)})`, 'needs-facts');
    const appr = it(n, 'ap-aa');
    ok(appr && appr.label === 'Homepage' && appr.ref === 'aa' && appr.url === 'https://img.example/home.png' && appr.back === '' && appr.sentAt === '2026-12-01T00:00:00.000Z', `an approval carries what Rob called it, its picture and when he sent it, never a javascript: one (${JSON.stringify(appr)})`, 'needs-facts');
    ok(list.every(x => typeof x.title === 'string' && x.title && typeof x.verb === 'string' && x.verb), 'every item still says its old title and verb until the screens have moved over (milestone 4)');
    ok(list.every(x => !('biz' in x) && !('initials' in x) && !('color' in x) && !('short' in x)) && PRIVATE.every(v => !JSON.stringify(n._json).includes(v)), 'on one business no item carries a badge or the record id', 'needs-placeless');
    ok([...keysDeep(n._json?.needs || [])].every(k => !FORBIDDEN_KEYS.includes(k)), 'no item carries a forbidden key: never note, link or token', 'needs-why');
    /* off means off, on the list too */
    lead().portal.modules = { planner: 'off', approvals: 'off', pay: 'off', needs_you: 'off' };
    n = await read(); ok(kinds(n) === 'ask,form', `a card I switched off takes its things off the list (${kinds(n)})`, 'needs-off');
    delete lead().portal.modules; lead().planner.enabled = false;
    n = await read(); ok(!it(n, 'posts'), 'with the planner off no post waits on them', 'needs-posts');
    lead().planner.enabled = true;
    /* a plan's next payment waits from a week before its day */
    P1.invoices = [1, 2, 3].map(k => ({ id: `m${k}`, label: `Month ${k} of 3`, amount: 100, dueAt: day(k === 1 ? -20 : k === 2 ? 10 : 40), status: k === 1 ? 'paid' : 'sent', sentAt: '2026-12-01T00:00:00.000Z', paidAt: k === 1 ? '2026-12-10T03:00:00.000Z' : '' })); P1.plan = { months: 3 };
    n = await read(); ok(!it(n, 'pay') && card(n, 'pay')?.n === 2 && card(n, 'pay')?.of === 3, `a plan's next payment ten days out is on Money and not on the list (${JSON.stringify({ n: card(n, 'pay')?.n, of: card(n, 'pay')?.of })})`, 'needs-owed');
    P1.invoices[1].dueAt = day(5);
    n = await read(); ok(it(n, 'pay')?.n === 2 && it(n, 'pay')?.of === 3 && it(n, 'pay')?.pastDue === false, 'five days out it is on the list, and says which payment it is', 'needs-facts');
    /* the pay card only ever shows the next installment; the list may not lose a payment behind it */
    P1.invoices[1].dueAt = day(10); P1.invoices.push({ id: 'mx', label: 'Extra round 3', amount: 75, dueAt: day(-3), status: 'sent', sentAt: '2026-12-05T00:00:00.000Z', extra: true });
    n = await read(); ok(card(n, 'pay')?.label === 'Month 2 of 3' && it(n, 'pay')?.label === 'Extra round 3' && it(n, 'pay')?.amountText === '$75' && it(n, 'pay')?.pastDue === true && !('n' in it(n, 'pay')) && n._json.needs[0].id === 'pay', `an extra round past due is on the list while the plan's next payment is not (${JSON.stringify({ label: it(n, 'pay')?.label, pastDue: it(n, 'pay')?.pastDue })})`, 'needs-past-plan');
    P1.invoices[3].dueAt = day(6); P1.invoices[1].dueAt = day(2);
    n = await read(); ok(it(n, 'pay')?.label === 'Month 2 of 3' && it(n, 'pay')?.n === 2 && n._json.needs.filter(x => x.kind === 'pay').length === 1, 'with both owed it is the one due first, and only one payment is asked for at a time', 'needs-past-plan');
    P1.invoices[1].status = 'draft'; P1.invoices[1].sentAt = '';
    n = await read(); ok(it(n, 'pay')?.label === 'Extra round 3', `an installment I have not sent is never asked for (${it(n, 'pay')?.label})`, 'needs-unsent');
    P1.invoices[1].status = 'sent'; P1.invoices[1].sentAt = '2026-12-01T00:00:00.000Z'; P1.invoices[1].dueAt = day(5); P1.invoices.pop();
    ok(!JSON.stringify(n._json).includes('_sentAt'), 'the stamp the order needs never leaves on the card', 'card-fields');
    /* the review ask is always last */
    P1.stage = 'delivered'; P1.deliveredAt = '2026-12-20T00:00:00.000Z'; lead().reviews = { visualize: { token: 'myREVIEWtoken0123456789abcdefgh' }, testimonials: [] };
    n = await read(); list = n._json?.needs || []; const last = list[list.length - 1];
    ok(last?.kind === 'review' && last.site === true && last.delivered === true && !('url' in last) && list.filter(x => x.kind === 'review').length === 1, `the review ask comes last and says why, its link left on its own card (${JSON.stringify(last)})`, 'needs-review');
    lead().portal.modules = { review: 'off' };
    n = await read(); ok(!it(n, 'review'), 'with the review card off there is no review ask', 'needs-off');
    delete lead().portal.modules; delete lead().reviews; P1.stage = 'design'; P1.deliveredAt = '';

    /* the facts the pages read */
    n = await read();
    const pl2 = card(n, 'planner');
    ok(pl2 && pl2.waiting === 3 && pl2.goingOut === 1 && pl2.needYou === 1, `the posts card says how many wait in any month and how many posts go out this week, never an ad (${JSON.stringify(pl2)})`, 'fact-posts');
    const row = card(n, 'invoices')?.rows?.find(x => x.label === 'Month 1 of 3');
    ok(row?.paidAt === '2026-12-09' && card(n, 'invoices').rows.filter(x => x.status !== 'paid').every(x => !('paidAt' in x)), `a paid row says the day it was paid, New York's, and an open one says nothing (${JSON.stringify({ paidAt: row?.paidAt })})`, 'fact-paid');
    P1.invoices[0].paidAt = '';
    n = await read(); ok(!('paidAt' in (card(n, 'invoices')?.rows?.find(x => x.label === 'Month 1 of 3') || {})), 'a payment nobody stamped has no day', 'fact-paid');
    lead().portal.documents = [{ id: 'da', label: 'Contract', url: 'https://drive.google.com/c', kind: 'pdf', addedAt: '2026-12-16T01:30:00.000Z' }, { id: 'db', label: 'Old one', url: 'https://drive.google.com/o', kind: 'pdf' }];
    n = await read(); const docsN = card(n, 'documents')?.items || [];
    ok(docsN[0]?.addedAt === '2026-12-15' && docsN[1] && !('addedAt' in docsN[1]), `a document says the day it was added when that is stamped, and nothing when it is not (${JSON.stringify(docsN.map(d => d.addedAt))})`, 'fact-doc-day');
    P1.stageNotes = { revisions: 'You tell me what to move and I move it.' };
    n = await read(); const pg = card(n, 'progress');
    ok(JSON.stringify(pg?.next) === JSON.stringify({ id: 'revisions', label: 'Revisions', line: 'You tell me what to move and I move it.' }), `what happens next is the next stage in my own line (${JSON.stringify(pg?.next)})`, 'fact-next');
    P1.stage = 'delivered'; n = await read(); ok(card(n, 'progress') && !('next' in card(n, 'progress')), 'on the last stage nothing comes next', 'fact-next');
    P1.stage = 'design';
    lead().portal.approvals = [
      { id: 'o1', label: 'Logo', url: 'https://img.example/logo.png', back: 'javascript:x', status: 'approved', requestedAt: '2026-01-01T00:00:00.000Z', respondedAt: '2026-01-02T02:00:00.000Z' },
      { id: 'o2', label: 'Van wrap', url: '', status: 'changes', note: 'Make it red', requestedAt: '2026-02-01T00:00:00.000Z', respondedAt: '2026-02-02T15:00:00.000Z' },
      { id: 'o3', label: 'Waiting', status: 'pending', requestedAt: '2026-12-01T00:00:00.000Z' },
      ...Array.from({ length: 45 }, (_, i) => ({ id: `x${i}`, label: `Older ${i}`, status: 'approved', respondedAt: '2025-01-01T00:00:00.000Z' })),
    ];
    n = await read(); const doneA = n._json?.approvalsDone || [];
    ok(doneA.length === 40 && doneA[0].id === 'o2' && doneA[1].id === 'o1' && !doneA.some(a => a.id === 'o3'), `things they approved: every answer whatever its age, newest first, at most forty (${doneA.length}, ${doneA.slice(0, 2).map(a => a.id).join(',')})`, 'fact-approved');
    ok(JSON.stringify(doneA[1]) === JSON.stringify({ id: 'o1', label: 'Logo', url: 'https://img.example/logo.png', back: '', status: 'approved', said: '', at: '2026-01-01' }) && doneA[0].said === 'Make it red', `each is exactly { id, label, url, back, status, said, at } (${JSON.stringify(doneA[1])})`, 'fact-approved');
    lead().portal.modules = { approvals: 'off' }; n = await read(); ok(!('approvalsDone' in (n._json || {})), 'with Approvals off the list is not sent at all', 'fact-approved');
    delete lead().portal.modules;

    /* the same number everywhere: a business's own list, its count on Main and its share of Main's list, however much there is */
    const TWO = '507f1f77bcf86cd799439071';
    lead().portal.approvals = []; lead().portal.businesses = [LEAD, TWO]; lead().checklists = [];
    _stores.call_leads.push({ _id: TWO, business: 'Second Shop', stage: 'client', askFor: 'Dan', portal: { homeId: LEAD, shown: true }, checklists: [{ id: 'big', name: 'Big', items: Array.from({ length: 55 }, (_, i) => ({ id: `b${i}`, text: `Thing ${i}`, client: true })) }] });
    _stores.posts = [{ _id: 'old', leadId: LEAD, date: day(-7), kind: 'post', status: 'review' }, { _id: 'gone', leadId: LEAD, date: '2024-01-01', kind: 'post', status: 'review' }, ...Array.from({ length: 420 }, (_, i) => ({ _id: `f${i}`, leadId: LEAD, date: day(-(i % 6)), kind: 'post', status: 'posted' }))];
    const counts = async () => { const main = await pub('GET', { token: tL }); const out = []; for (const b of main._json?.account?.businesses || []) { const own = await pub('GET', { token: tL, biz: b.id }); out.push({ biz: b.id, count: b.needsCount, own: own._json?.needs?.length, share: main._json.account.needs.filter(x => x.biz === b.id).length, json: own }); } return { main, out }; };
    const c = await counts();
    ok(c.out.length === 2 && c.out.every(x => x.count > 0 && x.count === x.own && x.count === x.share) && c.out[1].count === 40 && c.main._json.account.needs.length === c.out[0].count + 40, `a business's own list, its count and its share of the pool are one number, at most forty a business (${JSON.stringify(c.out.map(x => [x.count, x.own, x.share]))})`, 'needs-count');
    ok(c.out[0].json._json.needs.find(x => x.id === 'posts')?.count === 1 && c.main._json.account.needs.find(x => x.id === 'posts')?.count === 1 && card(c.out[0].json, 'planner')?.waiting === 1, 'the oldest post still waiting is counted the same on Main, on the business and on its posts card, however many posts came after it, and one long past its day on none', 'needs-old-post');
    seed();
  }

  /* The portal builder (portal builder job): one client, a Main portal, a portal per business. */
  {
    seed(); await admin({ id: LEAD, set: { portal: {} } });
    const tH = lead().portal.token;
    const TRUCK = '507f1f77bcf86cd799439064'; const ACC2 = '507f1f77bcf86cd799439065'; const L2 = '507f1f77bcf86cd799439066'; const CODED = '507f1f77bcf86cd799439067';
    _stores.call_leads.push(
      { _id: TRUCK, business: 'Thomas Trucking', stage: 'lead', askFor: 'Dan', brand: { primary: '#0f766e' }, checklists: [{ id: 'tl1', name: 'Setup', items: [{ id: 'ti1', text: 'Send the DOT number', client: true, due: '2026-12-20T14:00:00.000Z' }, { id: 'ti2', text: 'Order the trailer wrap', share: true }, { id: 'ti3', text: 'My own task' }] }] },
      { _id: ACC2, business: 'Second Account', stage: 'client', portal: { token: 'acc2TOKENabcdefghijklmnop', businesses: [ACC2, L2] } },
      { _id: L2, business: 'Not Hers', stage: 'client', portal: { homeId: ACC2, shown: true }, checklists: [{ id: 'x1', name: 'X', items: [{ id: 'xi1', text: 'Theirs', client: true }] }] },
      { _id: CODED, business: 'Coded Co', stage: 'client', portal: { token: 'codedTOKENabcdefghijklmno', code: { hash: 'h', salt: 's', version: 1 } } },
    );
    const L = (id) => _stores.call_leads.find(l => String(l._id) === id);
    const portalOp = (body) => admin({ action: 'portal', ...body });
    const preview = async (query) => { const req = { method: 'GET', query: { r: 'client-app', view: 'portal', ...query }, headers: { cookie, 'x-forwarded-for': '203.0.113.9' }, url: '/api/admin/index', socket: {} }; const res = fakeRes(); try { await adminIndex(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };

    /* linking and its refusals */
    let r = await portalOp({ op: 'link', id: LEAD, leadId: TRUCK });
    ok(r._status === 200 && L(TRUCK).portal?.homeId === LEAD && L(TRUCK).portal?.shown === true && JSON.stringify(lead().portal.businesses) === JSON.stringify([LEAD, TRUCK]), `linking a lead writes its homeId and shown, and the home's list with the home first (${r._status} ${JSON.stringify(lead().portal.businesses)})`, 'pb-link-write');
    const rCode = await portalOp({ op: 'link', id: LEAD, leadId: CODED });
    ok(rCode._status === 409 && !L(CODED).portal.homeId, `a lead with its own code is refused (${rCode._status})`, 'pb-link-code');
    const rElse = await portalOp({ op: 'link', id: LEAD, leadId: L2 });
    ok(rElse._status === 409 && L(L2).portal.homeId === ACC2, `a lead already under another client is refused (${rElse._status})`, 'pb-link-elsewhere');
    const rThird = await portalOp({ op: 'link', id: TRUCK, leadId: OTHER });
    const rHome = await portalOp({ op: 'link', id: LEAD, leadId: ACC2 });
    ok(rThird._status === 409 && rHome._status === 409 && !L(OTHER).portal?.homeId && !L(ACC2).portal.homeId, `no third level: a linked lead cannot take a business, and a client with businesses cannot go under another (${rThird._status}, ${rHome._status})`, 'pb-link-third');
    const rBad = await portalOp({ op: 'link', id: LEAD, leadId: { $ne: null } });
    ok(rBad._status === 404 && rBad._status !== 599, `an operator for a lead id is cast away: 404, nothing thrown (${rBad._status})`, 'pb-link-cast');
    const rNew = await portalOp({ op: 'link', id: LEAD, create: { name: 'Dan', business: 'Thomas Logistics' } });
    const fresh = _stores.call_leads.find(l => l.business === 'Thomas Logistics');
    ok(rNew._status === 200 && fresh && fresh.portal.homeId === LEAD && fresh.stage === (['client', 'won'].includes(lead().stage) ? 'client' : (lead().stage || 'lead')) && (!['client', 'won'].includes(lead().stage) || !!fresh.clientSince) && lead().portal.businesses.length === 3, `a new business is made under this client at its stage (a client's is a client with clientSince; portal fixes, M2) (${rNew._status} ${fresh?.stage})`, 'pb-link-create');
    const rOrder = await portalOp({ op: 'order', id: LEAD, order: [String(fresh._id), TRUCK] });
    const rOrderBad = await portalOp({ op: 'order', id: LEAD, order: [TRUCK] });
    ok(rOrder._status === 200 && JSON.stringify(lead().portal.businesses) === JSON.stringify([LEAD, String(fresh._id), TRUCK]) && rOrderBad._status === 400, `the order keeps the home first and must name every business once (${rOrder._status}, ${rOrderBad._status})`, 'pb-order');
    await portalOp({ op: 'unlink', id: LEAD, leadId: String(fresh._id) });
    ok(fresh.portal.homeId === '' && fresh.portal.shown === false && !lead().portal.businesses.includes(String(fresh._id)), 'unlink clears its homeId and shown and takes it off the list', 'pb-unlink');

    /* the generic PATCH: a forged homeId, layout or list is dropped; a portal save keeps what the builder wrote */
    await admin({ id: OTHER, set: { portal: { homeId: LEAD, shown: true, businesses: [OTHER, LEAD], layout: { tabs: [{ blocks: [{ type: 'text', text: 'x' }] }] }, look: { short: 'Forged' } } } });
    ok(!L(OTHER).portal.homeId && !L(OTHER).portal.shown && !L(OTHER).portal.businesses && !L(OTHER).portal.layout && !L(OTHER).portal.look, 'a homeId, shown, list, layout or look sent through the lead PATCH is dropped', 'pb-forged-home');
    await admin({ id: LEAD, set: { portal: { hours: 'Weekdays' } } });
    ok(JSON.stringify(lead().portal.businesses) === JSON.stringify([LEAD, TRUCK]), 'a portal save through the lead PATCH keeps the list the builder wrote', 'pb-carry-builder');

    /* the Main portal */
    lead().portal.approvals = [{ id: 'a9', label: 'Logo', status: 'pending', requestedAt: '2026-12-01T00:00:00.000Z' }];
    _stores.forms = [{ _id: 'f-other', leadId: L2, title: 'Not hers', status: 'sent', fields: [] }];
    let main = await pub('GET', { token: tH });
    const acc = main._json?.account;
    ok(main._status === 200 && Object.keys(main._json || {}).sort().join(',') === 'account,cards,client,main,paid,tour' && acc && JSON.stringify(acc.businesses.map(b => b.id)) === JSON.stringify([LEAD, TRUCK]), `no biz with two shown businesses is the Main portal: { account, main, client, cards, paid, tour } and the businesses in order (${main._status} ${Object.keys(main._json || {}).join(',')})`, 'pb-account-read');
    ok(acc && acc.businesses[1].look.short === 'Thomas Trucking' && acc.businesses[1].look.initials === 'TT' && acc.businesses[1].look.color === '#0f766e' && acc.businesses[1].needsCount === 1, `each business carries its look and how many things wait there (${JSON.stringify(acc?.businesses?.[1])})`, 'pb-account-read');
    ok(acc && acc.needs.map(n => `${n.kind}:${n.biz === TRUCK ? 'T' : 'S'}`).join(',') === 'pay:S,task:T,approval:S', `Needs you pools every shown business, most urgent first: past due, then by date, undated last (${acc?.needs?.map(n => `${n.kind}:${n.due}`).join(',')})`, 'pb-needs-sort');
    ok(acc && !JSON.stringify(acc).includes('Not hers') && !JSON.stringify(acc).includes('Theirs'), 'nothing from another account is in her Main portal', 'pb-needs-own');
    ok(acc && acc.needs[0].verb === 'Pay $350' && acc.needs[1].due === '2026-12-20', 'the most urgent carries its verb (Pay $350) and a task its due day', 'pb-needs-sort');
    const nTruck = await pub('GET', { token: tH, biz: TRUCK }); const nHome = await pub('GET', { token: tH, biz: LEAD });
    const plain = (list) => JSON.stringify(list.map(({ biz, initials, color, short, ...x }) => x));
    ok(acc && plain(acc.needs.filter(n => n.biz === TRUCK)) === JSON.stringify(nTruck._json?.needs) && plain(acc.needs.filter(n => n.biz === LEAD)) === JSON.stringify(nHome._json?.needs) && acc.businesses.every(b => b.needsCount === acc.needs.filter(n => n.biz === b.id).length), 'Main holds the very items each business reads on its own Home, and the counts are of the same list', 'needs-pool');
    ok(JSON.stringify(acc?.businesses?.[0]?.project) === JSON.stringify({ name: 'Website', stage: 'design', label: 'Design', n: 2, of: 6 }) && !('project' in (acc?.businesses?.[1] || {})), `a business's card says its project, the step it is on and its place, and nothing with no project (${JSON.stringify(acc?.businesses?.map(b => b.project || null))})`, 'fact-biz-project');
    L(TRUCK).planner = { enabled: true, token: 'truckPLANNERabcdefghijklmn' };
    _stores.posts.push(...[new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), '2027-02-01'].map((date, i) => ({ _id: `tp${i}`, leadId: TRUCK, date, kind: 'post', status: 'review', reviewAt: `2026-12-1${i}T15:00:00.000Z` })));
    const withPosts = await pub('GET', { token: tH }); const held = (withPosts._json?.account?.needs || []).filter(n => n.kind === 'posts');
    ok(held.length === 1 && held[0].biz === TRUCK && held[0].count === 2 && held[0].sentAt === '2026-12-10T15:00:00.000Z' && held[0].initials === 'TT', `posts waiting on a linked business are one item on Main with that business's badge (${JSON.stringify(held)})`, 'needs-pool');
    delete L(TRUCK).planner; _stores.posts = _stores.posts.filter(p => p.leadId !== TRUCK);
    const mainKeys = [...keysDeep(main._json)].filter(k => FORBIDDEN_KEYS.includes(k) && k !== 'token');
    ok(mainKeys.length === 0 && !JSON.stringify(main._json).includes(tH), `the Main portal carries no forbidden key and no token (${mainKeys.join(',') || 'none'})`, 'pb-account-read');

    /* one business's own read, and the 404s */
    /* Portal fixes M1: the next call is one rule (nextMeetingOf). The trucking record's own booked call, no email, no Calendly,
     * is on its card; the Main portal shows the soonest across her businesses, tagged; a call within a day is on Needs you. */
    {
      const nyAt = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` }; };
      const soon = nyAt(Date.now() + 3 * 3600e3); const later = nyAt(Date.now() + 5 * 864e5);
      L(TRUCK).meeting = { ...soon, type: 'call', location: '', gcal: { eventId: 'evtT', htmlLink: '', meetUrl: '', invitedAt: '' } };
      lead().meeting = { ...later, type: 'call', location: '', gcal: { eventId: 'evtL', htmlLink: '', meetUrl: 'https://meet.google.com/aaa-bbbb-ccc', invitedAt: '' } };
      const own = await pub('GET', { token: tH, biz: TRUCK });
      const tm = card(own, 'meetings');
      ok(tm && tm.phoneCall === true && tm.join === '' && Math.abs(Date.parse(tm.at) - (Date.now() + 3 * 3600e3)) < 61e3 && !('biz' in tm), `the trucking record's own booked call is its Next call: a phone call, no Join, no email needed (${JSON.stringify(tm)})`, 'meet-crm');
      const m1 = await pub('GET', { token: tH });
      const mm = card(m1, 'meetings');
      ok(mm && mm.biz === TRUCK && mm.short === 'Thomas Trucking' && mm.initials === 'TT' && mm.phoneCall === true, `the Main portal shows the soonest call across her businesses, tagged with that business (${JSON.stringify(mm)})`, 'meet-main');
      /* Portal next (SPEC 3): a call is not something they owe me, so it is on its own card and never on the list. */
      ok(!(m1._json?.account?.needs || []).some(n => n.kind === 'meeting') && !(own._json?.needs || []).some(n => n.kind === 'meeting') && (m1._json?.account?.needs || []).length > 0, `a call three hours away is on its card and not on Needs you, on Main or on its own business (${(m1._json?.account?.needs || []).map(n => n.kind).join(',')})`, 'meet-needs');
      const keysM = [...keysDeep(m1._json)].filter(k => FORBIDDEN_KEYS.includes(k));
      ok(keysM.length === 0 && !JSON.stringify(m1._json).includes('evtT') && !JSON.stringify(m1._json).includes('"gcal"'), `the call carries no event id, no raw meeting and no forbidden key (${keysM.join(',') || 'none'})`, 'meet-main');
      L(TRUCK).meeting = { ...nyAt(Date.now() - 2 * 3600e3), type: 'call', location: '' };
      const m2 = await pub('GET', { token: tH });
      const mm2 = card(m2, 'meetings');
      ok(mm2 && mm2.biz === LEAD && mm2.join === 'https://meet.google.com/aaa-bbbb-ccc', `two hours past its start the trucking call hides and Main shows the next one, Legacy's, with its Meet link (${JSON.stringify(mm2)})`, 'meet-main');
      delete L(TRUCK).meeting; delete lead().meeting;
    }
    const truck = await pub('GET', { token: tH, biz: TRUCK });
    ok(truck._status === 200 && truck._json?.look?.short === 'Thomas Trucking' && Array.isArray(truck._json?.cards) && truck._json.client.business === 'Thomas Trucking', `biz is that business's own read, with its look (${truck._status})`, 'pb-biz-read');
    /* a phone is the account's: every business and All businesses count the same ones, in my preview too */
    lead().portal.pushDevices = 1;
    const phones = []; for (const b of [undefined, LEAD, TRUCK]) for (const see of [() => pub('GET', b ? { token: tH, biz: b } : { token: tH }), () => preview(b ? { id: LEAD, biz: b } : { id: LEAD })]) phones.push(card(await see(), 'notifications')?.devices);
    ok(phones.join() === '1,1,1,1,1,1', `the phone that has pings on is counted on All businesses and in every business (${phones.join()})`, 'devices-account');
    lead().portal.pushDevices = 0;
    /* a payment for a linked business, made from All businesses, is thanked there: once, and never one from before the account */
    {
      const inv = (id, amount, over = {}) => ({ id, label: 'Deposit', amount, dueAt: '2026-10-20', status: 'sent', sentAt: '2026-10-01T00:00:00.000Z', paidAt: '', ...over });
      _stores.projects.push({ _id: 'ptk', leadId: TRUCK, name: 'Truck wrap', kind: 'print', stage: 'design', createdAt: '2026-09-01T00:00:00.000Z', invoices: [inv('tk0', 50, { status: 'paid', paidAt: '2020-01-01T00:00:00.000Z' }), inv('tk1', 150)] });
      let m = await pub('GET', { token: tH });
      ok(m._json?.paid === false && !L(TRUCK).portal.lastPaidSeenAt, `a payment from before this account is not news (${m._json?.paid})`, 'paid-since');
      Object.assign(_stores.projects.at(-1).invoices[1], { status: 'paid', paidAt: new Date(Date.now() + 1000).toISOString() });
      const looked = await preview({ id: LEAD });
      ok(looked._json?.paid === true && !L(TRUCK).portal.lastPaidSeenAt, 'my preview reads it and stamps nothing', 'main-paid');
      m = await pub('GET', { token: tH });
      ok(m._json?.paid === true && L(TRUCK).portal.lastPaidSeenAt === _stores.projects.at(-1).invoices[1].paidAt && !JSON.stringify(m._json.account).includes('"paid"'), `paid for the second business: All businesses says it landed (${m._json?.paid}, ${L(TRUCK).portal.lastPaidSeenAt})`, 'main-paid');
      m = await pub('GET', { token: tH }); const own = await pub('GET', { token: tH, biz: TRUCK });
      ok(m._json?.paid === false && own._json?.paid === false, 'and says it once, there or in the business', 'main-paid');
      _stores.projects.pop(); delete L(TRUCK).portal.lastPaidSeenAt;
    }
    const other = await pub('GET', { token: tH, biz: L2 });
    const otherPost = await pub('POST', { token: tH }, { action: 'message', text: 'hello', biz: L2 });
    ok(other._status === 404 && otherPost._status === 404 && !(L(L2).portal.messages || []).length, `another account's business is the same 404 on a read and an action (${other._status}, ${otherPost._status})`, 'pb-biz-other');
    const unknown = await pub('GET', { token: tH, biz: '507f1f77bcf86cd799439099' });
    const opBiz = await pub('GET', { token: tH, biz: { $in: [TRUCK] } });
    ok(unknown._status === 404 && opBiz._status === 404, `an unknown business and an operator are the same 404 (${unknown._status}, ${opBiz._status})`, 'pb-biz-cast');
    const msg = await pub('POST', { token: tH }, { action: 'message', text: 'About the truck', biz: TRUCK });
    ok(msg._status === 200 && (L(TRUCK).portal.messages || []).length === 1 && !(lead().portal.messages || []).length, `an action with biz runs on that business's own record (${msg._status})`, 'pb-biz-actions');

    /* her tick */
    const tOther = await pub('POST', { token: tH, biz: TRUCK }, { action: 'task_done', listId: 'tl1', itemId: 'ti3', done: true });
    const tShared = await pub('POST', { token: tH, biz: TRUCK }, { action: 'task_done', listId: 'tl1', itemId: 'ti2', done: true });
    const tWrong = await pub('POST', { token: tH }, { action: 'task_done', listId: 'x1', itemId: 'xi1', done: true });
    ok(tOther._status === 404 && tShared._status === 404 && tWrong._status === 404 && !L(TRUCK).checklists[0].items[2].done && !L(TRUCK).checklists[0].items[1].done && !L(L2).checklists[0].items[0].done, `a task not marked for her (mine, a shared one, another account's) is refused and nothing moves (${tOther._status}, ${tShared._status}, ${tWrong._status})`, 'pb-task-client');
    const tOk = await pub('POST', { token: tH, biz: TRUCK }, { action: 'task_done', listId: 'tl1', itemId: 'ti1', done: true, text: 'rewritten', client: false });
    const it1 = L(TRUCK).checklists[0].items[0];
    ok(tOk._status === 200 && it1.done === true && !!it1.doneAt, `her tick flips done and stamps doneAt (${tOk._status} ${JSON.stringify(it1).slice(0, 120)})`, 'pb-task-done');
    ok(it1.text === 'Send the DOT number' && it1.client === true, `and nothing else she sent moves (${JSON.stringify(it1).slice(0, 120)})`, 'pb-task-only');
    const tBack = await pub('POST', { token: tH, biz: TRUCK }, { action: 'task_done', listId: 'tl1', itemId: 'ti1', done: false });
    ok(tBack._status === 200 && L(TRUCK).checklists[0].items[0].done === false && L(TRUCK).checklists[0].items[0].doneAt === '', 'an undo puts it back', 'pb-task-done');

    /* a layout through the builder */
    const rSave = await portalOp({ op: 'save', id: TRUCK, layout: { tabs: [{ id: 'home', name: 'Trucks', icon: 'calls', blocks: [{ type: 'button', action: 'link', url: 'javascript:alert(1)' }, { type: 'text', text: 'Hi' }, { type: 'needs' }, { type: 'tasks' }] }] }, look: { short: 'Trucking', initials: 'tt', color: '#123', status: 'Getting started' } });
    const sl = L(TRUCK).portal.layout;
    ok(rSave._status === 200 && sl.tabs[0].blocks.map(b => b.type).join(',') === 'text,tasks' && L(TRUCK).portal.look.color === '#112233', `a saved layout goes through sanitizeLayout: the javascript: link and a Main portal block on a business are dropped (${sl?.tabs?.[0]?.blocks?.map(b => b.type).join(',')})`, 'pb-save-sanitize');
    const truck2 = await pub('GET', { token: tH, biz: TRUCK });
    ok(truck2._json?.layout?.tabs?.[0]?.name === 'Trucks' && truck2._json?.tasks?.mine?.[0]?.itemId === 'ti1' && truck2._json?.tasks?.rob?.map(t => `${t.text}:${t.state}`).join(',') === 'Order the trailer wrap:next' && !JSON.stringify(truck2._json).includes('My own task'), `her read carries the layout and its tasks: hers to tick, mine shared read only, an unshared one never (${JSON.stringify(truck2._json?.tasks?.rob)})`, 'pb-layout-read');
    const rMainOnLinked = await portalOp({ op: 'save', id: TRUCK, main: { greet: 'x' } });
    ok(rMainOnLinked._status === 409, 'only the home business has a Main portal', 'pb-save-sanitize');
    await portalOp({ op: 'reset', id: TRUCK });
    ok(!('layout' in L(TRUCK).portal) && L(TRUCK).portal.look.short === 'Trucking', 'Reset to default unsets the layout and nothing else', 'pb-reset');

    /* hidden, the code door, Rob's preview, templates */
    const pv = await preview({ id: LEAD, biz: TRUCK }); const pvOther = await preview({ id: LEAD, biz: L2 }); const pvMain = await preview({ id: LEAD });
    ok(pv._status === 200 && pv._json?.look?.short === 'Trucking' && pvOther._status === 404 && pvMain._json?.account, `Rob's preview takes ?biz= by the same rule (${pv._status}, ${pvOther._status})`, 'pb-preview-biz');
    await portalOp({ op: 'shown', id: LEAD, leadId: TRUCK, shown: false });
    const hidden = await pub('GET', { token: tH, biz: TRUCK });
    const back = await pub('GET', { token: tH });
    ok(hidden._status === 404 && Object.keys(back._json || {}).sort().join(',') === 'cards,client,needs,paid,pinned,tour,unlocked', `a hidden business is 404, and with one business left her app is today's read (${hidden._status}, ${Object.keys(back._json || {}).join(',')})`, 'pb-biz-hidden');
    L(TRUCK).portal.token = 'truckTOKENabcdefghijklmno';
    const door = await appDoor('GET', 'token', { token: 'truckTOKENabcdefghijklmno' });
    ok(door._status === 404, `a business linked under another client opens no code door of its own (${door._status})`, 'pb-link-no-code');
    const rTpl = await portalOp({ op: 'templates', templates: [{ name: 'Trucking', kind: 'business', layout: { tabs: [{ blocks: [{ type: 'button', action: 'link', url: 'javascript:x' }, { type: 'divider' }] }] } }] });
    const gTpl = await admin(undefined, 'call-leads', 'GET');
    const tplDoc = (_stores.settings || []).find(x => x._id === 'portal');
    ok(rTpl._status === 200 && tplDoc?.templates?.[0]?.layout?.tabs?.[0]?.blocks?.map(b => b.type).join(',') === 'divider', `templates are stored through sanitizeTemplates (${JSON.stringify(tplDoc?.templates?.[0]?.layout?.tabs?.[0]?.blocks?.map(b => b.type))})`, 'pb-templates');
    ok(gTpl._status === 200, 'the lead list still reads', null);
  }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return results;
}
