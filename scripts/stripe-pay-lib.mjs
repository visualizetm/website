/* The per invoice Stripe link and the webhook's match (client portal, prompt 2 fix), as one function over an api/ tree so
 * scripts/stripe-pay-test.mjs runs it on the real source and scripts/stripe-pay-guard-proof.mjs on a copy with one guard
 * cut out. fetch is stubbed: Stripe's prices and payment_links endpoints answer in shape, the email hook answers ok. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const here = path.dirname(new URL(import.meta.url).pathname);
export const repoRoot = path.resolve(here, '..');
const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[String(k).toLowerCase()] = v; }, end() { this.headersSent = true; } });
const LEAD = '507f1f77bcf86cd799439071';

export async function runStripePay(apiSrc = path.join(repoRoot, 'api')) {
  const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'stripe-pay-')); const apiDst = path.join(tmp, 'api');
  fs.cpSync(apiSrc, apiDst, { recursive: true });
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
  process.env.SESSION_SECRET = 'test-not-real'; process.env.STRIPE_SECRET_KEY = 'sk_test_not_real'; process.env.ZAPIER_HOOK_INVOICE = 'https://hooks.example/catch/1/abc'; delete process.env.VERCEL;
  const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
  const { _stores, _reset, _log } = await load('_lib/mongo.js');
  const S = await load('_lib/stripe.js');
  const adminIndex = (await load('admin/index.js')).default;
  const { signSession } = await load('_lib/auth.js');
  const results = []; const ok = (c, m, guard = null) => { results.push({ ok: !!c, msg: m, guard }); };
  /* the fetch stub: every call is recorded; Stripe answers a price then a link; the hook answers ok; `fail` makes Stripe refuse */
  const calls = []; let fail = false; let n = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url); const body = String(init.body || ''); calls.push({ url: u, body });
    const json = (o, status = 200) => ({ ok: status < 300, status, json: async () => o });
    if (u.includes('api.stripe.com')) { if (fail) return json({ error: { message: 'refused' } }, 400); n += 1; if (u.endsWith('/prices')) return json({ id: `price_${n}` }); if (u.endsWith('/payment_links')) return json({ id: `plink_${n}`, url: `https://buy.stripe.com/test_${n}` }); return json({}, 404); }
    return json({ ok: true });
  };
  const stripeCalls = () => calls.filter(c => c.url.includes('api.stripe.com'));
  try {
    /* 1. the link: a price for the amount, then a payment link with the ids in its metadata */
    calls.length = 0;
    const made = await S.createPaymentLink({ amount: 350, label: 'Balance', invoiceId: 'inv-1', leadId: LEAD, projectId: 'p1' });
    ok(made && /^https:\/\/buy\.stripe\.com\//.test(made.url) && made.id.startsWith('plink_'), `a link is made: { url, id } (${JSON.stringify(made)})`, 'link-made');
    ok(stripeCalls().length === 2 && stripeCalls()[0].url.endsWith('/prices') && /unit_amount=35000/.test(stripeCalls()[0].body) && /currency=usd/.test(stripeCalls()[0].body), `the price carries the amount in cents (${stripeCalls()[0]?.body})`, 'link-made');
    ok(stripeCalls()[1]?.url.endsWith('/payment_links') && /metadata%5BinvoiceId%5D=inv-1/.test(stripeCalls()[1].body) && new RegExp(`metadata%5BleadId%5D=${LEAD}`).test(stripeCalls()[1].body) && /line_items%5B0%5D%5Bprice%5D=price_1/.test(stripeCalls()[1].body), `the link carries the invoice and lead ids in its metadata (${stripeCalls()[1]?.body})`, 'link-metadata');
    fail = true; calls.length = 0;
    ok((await S.createPaymentLink({ amount: 350, label: 'Balance', invoiceId: 'inv-1', leadId: LEAD })) === null, 'Stripe refusing: null, the caller falls back', 'link-made');
    fail = false;
    delete process.env.STRIPE_SECRET_KEY;
    ok((await S.createPaymentLink({ amount: 350, label: 'Balance', invoiceId: 'inv-1', leadId: LEAD })) === null && (await S.attachPaymentLink({ id: 'inv-1', amount: 350, label: 'Balance' }, { leadId: LEAD })).payUrl === undefined, 'no key: null, and attach leaves the invoice as it was');
    process.env.STRIPE_SECRET_KEY = 'sk_test_not_real';
    ok((await S.createPaymentLink({ amount: 0, label: 'Zero', invoiceId: 'inv-z', leadId: LEAD })) === null, 'a zero amount makes no link');
    calls.length = 0;
    const kept = await S.attachPaymentLink({ id: 'inv-2', amount: 100, label: 'Has one', payUrl: 'https://buy.stripe.com/already', paymentLinkId: 'plink_old' }, { leadId: LEAD });
    ok(kept.payUrl === 'https://buy.stripe.com/already' && stripeCalls().length === 0, 'an invoice that has a link keeps it, no Stripe call', 'link-keep');

    /* 2. the invoice email makes the link, sends it and stores it on the line */
    _reset();
    _stores.call_leads = [{ _id: LEAD, business: 'Sharpless Detailing', askFor: 'Dan', email: 'dan@sharpless.example', stage: 'client', contactLog: [] }];
    _stores.projects = [{ _id: '507f1f77bcf86cd799439081', leadId: LEAD, name: 'Website', kind: 'website', stage: 'design', invoices: [{ id: 'inv-1', label: 'Balance', amount: 350, dueAt: '2026-10-20', status: 'draft', sentAt: '', paidAt: '', note: '' }] }];
    _stores.settings = [{ _id: 'profile', name: 'Rob' }];
    calls.length = 0;
    const cookie = `vz_admin=${signSession()}`;
    const req = { method: 'POST', query: { r: 'send-email' }, body: { kind: 'invoice', leadId: LEAD, projectId: '507f1f77bcf86cd799439081', invoiceId: 'inv-1' }, headers: { cookie, 'x-forwarded-for': '203.0.113.9' }, url: '/api/admin/index', socket: {} };
    const res = fakeRes(); try { await adminIndex(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; }
    const line = () => _stores.projects[0].invoices.find(i => i.id === 'inv-1');
    const hookCall = calls.find(c => c.url.startsWith('https://hooks.example'));
    ok(res._status === 200 && line().status === 'sent' && /^https:\/\/buy\.stripe\.com\/test_\d+$/.test(line().payUrl || '') && /^plink_\d+$/.test(line().paymentLinkId || ''), `the invoice email makes the link and stores it on the sent line (${res._status}, ${JSON.stringify({ status: line().status, payUrl: line().payUrl })})`, 'link-stored');
    ok(hookCall && line().payUrl && hookCall.body.includes(`"payUrl":"${line().payUrl}"`), 'the email payload carries the same link', 'link-stored');

    /* 3. the webhook's match: the link id first, then the amount, then the oldest open line with the mismatch written on it */
    const seedPay = () => {
      _reset();
      _stores.call_leads = [{ _id: LEAD, business: 'Sharpless Detailing', email: 'dan@sharpless.example', stage: 'client', purchases: [] }];
      _stores.projects = [{ _id: 'p1', leadId: LEAD, name: 'Website', kind: 'website', stage: 'design', invoices: [
        { id: 'a', label: 'Deposit', amount: 350, dueAt: '2026-09-01', status: 'sent', sentAt: '2026-08-30T00:00:00.000Z', paidAt: '', note: '', payUrl: 'https://buy.stripe.com/a', paymentLinkId: 'plink_a' },
        { id: 'b', label: 'Balance', amount: 350, dueAt: '2026-09-15', status: 'sent', sentAt: '2026-09-10T00:00:00.000Z', paidAt: '', note: '', payUrl: 'https://buy.stripe.com/b', paymentLinkId: 'plink_b' },
        { id: 'c', label: 'Extra', amount: 75, dueAt: '2026-09-20', status: 'sent', sentAt: '2026-09-18T00:00:00.000Z', paidAt: '', note: '', extra: true },
        { id: 'd', label: 'Draft', amount: 500, dueAt: '2026-09-01', status: 'draft', sentAt: '', paidAt: '', note: '' },
      ] }];
      _stores.settings = [];
    };
    const { getDb } = await load('_lib/mongo.js'); const db = await getDb();
    const lead = () => _stores.call_leads[0]; const inv = (id) => _stores.projects[0].invoices.find(i => i.id === id);
    const row = (over) => ({ id: `evt_${Math.random().toString(36).slice(2, 8)}`, type: 'checkout.session.completed', amount: 350, description: 'Payment', at: '2026-09-12T10:00:00.000Z', paymentLinkId: '', ...over });
    seedPay();
    let r = await S.applyPayment(db, row({ paymentLinkId: 'plink_b' }), lead());
    ok(r.marked?.itemId === 'b' && inv('b').status === 'paid' && inv('b').ledgerId === r.ledgerId && inv('a').status === 'sent' && !inv('b').stripeMismatch, `the line whose own link was used is paid, even though an older line has the same amount (${r.marked?.itemId})`, 'link-match');
    seedPay();
    r = await S.applyPayment(db, row({ amount: 350 }), lead());
    ok(r.marked?.itemId === 'a' && inv('a').status === 'paid' && !inv('a').stripeMismatch, `no link id: the first open line with the same amount, due or past due (${r.marked?.itemId})`, 'amount-match');
    seedPay();
    r = await S.applyPayment(db, row({ amount: 300 }), lead());
    ok(r.marked?.itemId === 'a' && inv('a').status === 'paid' && /Paid \$300 against \$350/.test(inv('a').stripeMismatch || ''), `no amount matches: the oldest open sent line is paid with the mismatch written on it (${r.marked?.itemId}, ${inv('a').stripeMismatch})`, 'fallback-oldest');
    ok(inv('d').status === 'draft', 'a draft never takes a payment');
    ok(lead().purchases.length === 1 && lead().purchases[0].amount === 300 && lead().purchases[0].id === r.ledgerId, 'the ledger entry carries the real amount paid');
    seedPay();
    r = await S.applyPayment(db, row({ amount: 300 }), lead());
    ok(!!inv('a').stripeMismatch && r.marked?.mismatch === inv('a').stripeMismatch, 'the mismatch note is returned with the mark', 'mismatch-note');
    seedPay(); _stores.projects[0].invoices.forEach(i => { if (i.status === 'sent') { i.status = 'paid'; i.ledgerId = 'old'; } });
    r = await S.applyPayment(db, row({ amount: 300 }), lead());
    ok(!r.marked && lead().purchases.length === 1, 'nothing open: the ledger entry alone, no line touched');

    /* 4. one payment, two or three events: a plan of six at $200, payment 3 due now and payment 4 in January. The events carry what
     * Stripe's do: the session its link and its intent, the charge its intent and no link, the invoice sometimes no intent at all. */
    const plan = () => {
      _reset();
      _stores.call_leads = [{ _id: LEAD, business: 'Ortiz Law', email: 'damian@ortiz.example', stage: 'client', purchases: [] }];
      _stores.projects = [{ _id: 'p1', leadId: LEAD, name: 'Website', kind: 'website', stage: 'design', invoices: [1, 2, 3, 4, 5, 6].map(i => ({ id: `n${i}`, label: `Payment ${i} of 6`, amount: 200, dueAt: `20${i > 3 ? 99 : 26}-0${i}-10`, status: i < 3 ? 'paid' : 'sent', sentAt: '2026-01-01T00:00:00.000Z', paidAt: '', note: '', ...(i < 3 ? { ledgerId: `old${i}` } : {}), payUrl: `https://buy.stripe.com/${i}`, paymentLinkId: `plink_${i}` })) }];
      _stores.settings = [];
    };
    const T0 = 1798000000; let evN = 0;
    const ev = (type, over = {}, secs = 0) => ({ id: `evt_${++evN}`, type, created: T0 + secs, data: { object: { amount: 20000, amount_total: 20000, currency: 'usd', customer_email: 'damian@ortiz.example', ...over } } });
    const session = (n, pi, secs = 0) => ev('checkout.session.completed', { object: 'checkout.session', payment_link: `plink_${n}`, payment_intent: pi }, secs);
    const charge = (pi, secs = 1) => ev('charge.succeeded', { object: 'charge', payment_intent: pi }, secs);
    const bill = (pi, secs = 2) => ev('invoice.paid', { object: 'invoice', amount_paid: 20000, ...(pi ? { payment_intent: pi } : {}) }, secs);
    const paid = () => _stores.projects[0].invoices.filter(i => i.status === 'paid').map(i => i.id).join(); const money = () => lead().purchases.length;
    const says = () => `${paid()}, ${money()} in the ledger`;
    plan(); for (const e of [session(3, 'pi_1'), charge('pi_1'), bill('pi_1')]) await S.ingestEvent(db, e);
    ok(paid() === 'n1,n2,n3' && money() === 1 && new Set(_stores.stripe_events.map(e => e.ledgerId)).size === 1 && _stores.stripe_events.every(e => e.ledgerId === lead().purchases[0].id), `the checkout, the charge and the invoice of one payment pay one line and make one ledger entry (${says()})`, 'one-payment');
    ok(lead().purchases[0].projectId === 'p1' && inv('n3').ledgerId === lead().purchases[0].id && !('paymentIntentId' in lead().purchases[0]), 'the entry names its project and carries no new field');
    plan(); for (const e of [charge('pi_1', 0), session(4, 'pi_1', 1)]) await S.ingestEvent(db, e);
    ok(paid() === 'n1,n2,n4' && money() === 1 && inv('n3').status === 'sent' && !inv('n3').ledgerId && !inv('n3').paidAt && inv('n4').ledgerId === lead().purchases[0].id, `the charge first and then the session that names the line: the payment moves to the line whose link was used (${says()})`, 'link-moves');
    for (const order of [(a, b) => [a, b], (a, b) => [b, a]]) {
      plan(); await Promise.all(order(session(4, 'pi_1'), charge('pi_1')).map(e => S.ingestEvent(db, e)));
      ok(paid() === 'n1,n2,n4' && money() === 1, `the charge and the session at the same moment pay the line whose link was used, and only that one (${says()})`, 'one-line-race');
    }
    /* The same two, each held right before it writes its line while the other one runs: the line that is named is on this project, or on a second one. */
    const held = (fn) => { let hit = 0; return { collection: (name) => { const c = db.collection(name); return name === 'projects' ? { ...c, updateOne: async (...a) => { if (!hit) { hit = 1; await fn(); } return c.updateOne(...a); } } : c; } }; };
    for (const on of ['p1', 'p2']) for (const first of ['session', 'charge']) {
      plan(); if (on === 'p2') { const P = _stores.projects[0]; _stores.projects.push({ ...P, _id: 'p2', name: 'Signs', invoices: P.invoices.filter(i => i.id === 'n4') }); P.invoices = P.invoices.filter(i => i.id !== 'n4'); }
      if (first === 'session') await S.ingestEvent(held(() => S.ingestEvent(db, session(4, 'pi_1'))), charge('pi_1'));
      else {
        let go; const reading = new Promise(r => { go = r; }); let named;
        const guessed = S.ingestEvent(held(async () => { named = S.ingestEvent(held(async () => { go(); await guessed; }), session(4, 'pi_1')); await Promise.race([reading, named]); }), charge('pi_1'));
        await guessed; await named;
      }
      const lines = _stores.projects.flatMap(p => p.invoices).filter(i => i.status === 'paid' || i.ledgerId).map(i => i.id).sort().join();
      ok(lines === 'n1,n2,n4' && money() === 1 && lead().purchases[0].projectId === on, `the ${first} lands while the other is about to write, the named line on ${on === 'p1' ? 'the same project' : 'a second project'}: one line, the named one (${lines}, ${money()} in the ledger, on ${lead().purchases[0].projectId})`, 'one-line-race');
    }
    plan(); await Promise.all([session(3, 'pi_1'), charge('pi_1'), bill('pi_1')].map(e => S.ingestEvent(db, e)));
    ok(paid() === 'n1,n2,n3' && money() === 1, `all three at the same moment are still one (${says()})`, 'one-payment-race');
    plan(); for (const e of [session(3, 'pi_1'), charge('pi_1'), session(4, 'pi_2', 300), charge('pi_2', 301)]) await S.ingestEvent(db, e);
    ok(paid() === 'n1,n2,n3,n4' && money() === 2, `two real payments of the same amount five minutes apart are two (${says()})`, 'two-payments');
    plan(); for (const e of [session(3, 'pi_1'), charge('pi_2', 30), session(4, 'pi_2', 31), charge('pi_1', 32)]) await S.ingestEvent(db, e);
    ok(paid() === 'n1,n2,n3,n4' && money() === 2, `and two whose events arrive crossed are two as well (${says()})`, 'two-payments');
    plan(); await Promise.all([session(3, 'pi_1'), session(4, 'pi_2')].map(e => S.ingestEvent(db, e)));
    ok(paid() === 'n1,n2,n3,n4' && money() === 2, `and two at the same moment both stay in the ledger and on their lines (${says()})`, 'one-payment-race');
    /* No intent on one of them (Stripe's newer invoice events): the same client, amount and half hour, and a kind of event this payment has not had yet. */
    plan(); for (const e of [charge('pi_1', 0), bill('', 60), bill('', 90)]) await S.ingestEvent(db, e);
    ok(money() === 2, `an invoice with no intent beside its charge is that payment, a second invoice is another one (${says()})`, 'no-intent');
    plan(); for (const e of [charge('pi_1', 0), bill('', 45 * 60)]) await S.ingestEvent(db, e);
    ok(money() === 2, `one that comes forty five minutes later is its own payment (${says()})`, 'no-intent-window');
    /* A refund says nothing here, and the same amount paid again later is a new payment. */
    plan(); for (const e of [session(3, 'pi_1'), charge('pi_1'), charge('pi_9', 600)]) await S.ingestEvent(db, e);
    ok(money() === 2, `the same amount paid again ten minutes later on another card is a payment of its own (${says()})`, 'two-payments');
    /* Something of mine beside it: a line I mark paid by hand while Stripe is writing is not put back. */
    plan(); { const P = _stores.projects; let hit = 0; P.find = function find(...a) { if (!hit && _log.at(-1)?.op === 'updateOne' && _log.at(-1).collection === 'projects') { hit = 1; this[0].invoices = this[0].invoices.map(i => (i.id === 'n5' ? { ...i, status: 'paid', ledgerId: 'mine' } : i)); } return Array.prototype.find.apply(this, a); }; await S.ingestEvent(db, session(3, 'pi_1')); delete P.find; }
    ok(paid() === 'n1,n2,n3,n5', `a line I mark paid while a payment is being written stays paid (${says()})`, 'lines-race');
  } finally {
    globalThis.fetch = realFetch;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return results;
}
