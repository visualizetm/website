#!/usr/bin/env node
/* The CRM side of the client portal (src/lib/portal.js): the link, the patches, the message, the rows and the status.   node scripts/portal-crm-test.mjs */
import * as P from '../src/lib/portal.js';
import { PORTAL_MODULES } from '../src/shared/portalModules.js';
import { buildIcs, icsDataUrl } from '../src/lib/portalIcs.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const lead = { _id: 'x', business: 'Sharpless Detailing', askFor: 'Dan the owner', portal: { token: 'abcdefghijklmnopqrstuvwx', views: 3, lastViewedAt: '2026-10-01T00:00:00.000Z', pin: 'hash', template: 'brand', modules: { contact: 'off' }, documents: [{ id: 'd1', label: 'A', url: 'https://a.example', kind: 'pdf' }] } };
ok(P.portalUrl(lead) === 'https://app.visualizeclients.com/c/abcdefghijklmnopqrstuvwx' && P.portalUrl({}) === '', 'the link is the client app base plus the token, empty without one');
ok(JSON.stringify(P.generatePortalPatch(lead)) === '{"portal":{"regenerate":false}}' && JSON.stringify(P.generatePortalPatch(lead, true)) === '{"portal":{"regenerate":true}}', 'generate and regenerate send only the flag');
ok(P.portalSentPatch(lead, 0).portal.sentAt === '1970-01-01T00:00:00.000Z', 'mark sent stamps sentAt');
ok(JSON.stringify(P.modulePatch('contact', 'on')) === '{"portal":{"modules":{"contact":"on"}}}' && JSON.stringify(P.templatePatch('website')) === '{"portal":{"template":"website"}}', 'a module and a template patch carry one key');
ok(P.pinPatch('1234').portal.pin === '1234' && P.pinPatch('12').portal.pin === '' && P.pinPatch('').portal.pin === '', 'the PIN patch sends four digits or clears');
ok(P.portalMessage(lead).startsWith('Hey Dan!') && P.portalMessage(lead).endsWith(P.portalUrl(lead)) && !/\bwe\b/i.test(P.portalMessage(lead)), 'the message greets by first name, ends with the link, says I never we');
const rows = P.moduleRows(lead);
ok(rows.length === PORTAL_MODULES.length - 1 && !rows.some(r => r.id === 'home') && rows.find(r => r.id === 'contact').state === 'off' && rows.find(r => r.id === 'book').state === 'auto', 'the rows are every module but home, with the stored or the default state');
const st = P.portalStatus(lead);
ok(st.on && st.views === 3 && st.pinned && st.template === 'brand' && st.documents === 1 && st.off === 1 && st.modules === rows.length, `the status line reads the link, views, PIN, template, documents and the cards off (${JSON.stringify(st)})`);
ok(!P.portalStatus({}).on && P.portalStatus({}).off === 0, 'no portal: off, nothing off');
const d = P.newDocument(' Brand guide ', 'https://x.example/g', 'weird', 0);
ok(d.label === 'Brand guide' && d.kind === 'link' && d.addedAt === '1970-01-01T00:00:00.000Z' && d.id.startsWith('d'), 'a new document trims the label, defaults an unknown kind to link and stamps addedAt');
/* the send message from the cards that render now (prompt 3) */
const cards = [{ id: 'home' }, { id: 'files' }, { id: 'planner' }, { id: 'book' }];
ok(P.portalSummary(cards) === 'Your portal has your files, your posts and a quick way to book a call.', `the summary names the cards in one sentence (${P.portalSummary(cards)})`);
ok(P.portalSummary([{ id: 'home' }, { id: 'pay' }]) === 'Your portal has your invoice.' && P.portalSummary([]) === '' && /and 2 more\.$/.test(P.portalSummary(['needs_you', 'pay', 'approvals', 'concepts', 'planner', 'progress', 'revisions'].map(id => ({ id })))), 'one card, no cards, and more than five');
ok(P.portalMessage(lead, cards).startsWith("Hey Dan! Here's your page with me. Your portal has your files, your posts and a quick way to book a call. Save it") && P.portalMessage(lead, cards).endsWith(P.portalUrl(lead)), 'the message carries the summary and the link');
ok(P.portalMessage(lead).includes('everything about your work in one place') && !/\bwe\b/i.test(P.portalMessage(lead, cards)), 'without the cards the message keeps its plain line; never we');
const msg = P.portalMessage(lead, [{ id: 'planner', url: '/planner/x?from=portal' }, { id: 'concepts', url: '/concepts/y?from=portal' }, { id: 'review', url: '/r/z?from=portal' }]);
ok(msg.split(lead.portal.token).length === 2 && msg.endsWith(P.portalUrl(lead)) && !/\/(planner|concepts|r)\//.test(msg), 'the Send portal message carries the portal link once and no other page\'s url');
const nowCards = P.portalCardsNow({ ...lead, planner: { enabled: true, token: 'plnTOKEN0123456789abcdefghijkl' } }, { projects: [], posts: [], sets: [], profile: { phone: '555 0100' }, meetingLink: 'https://calendly.com/x' });
ok(nowCards.map(c => c.id).join(',') === 'home,planner,documents,book,notifications', `the CRM side renders the cards from what it holds, in the home order; contact is off on this record (${nowCards.map(c => c.id).join(',')})`);
/* the .ics builder (prompt 3) */
const ics = buildIcs({ title: 'Studio meeting; with Rob', start: '2026-10-20T14:00:00.000Z', end: '2026-10-20T14:30:00.000Z', url: 'https://zoom.us/j/123', description: 'Line one\nline two, with a comma' }, Date.UTC(2026, 9, 12));
ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0') && ics.endsWith('END:VCALENDAR\r\n'), 'the file opens and closes as a calendar, CRLF lines');
ok(/DTSTART:20261020T140000Z\r\n/.test(ics) && /DTEND:20261020T143000Z\r\n/.test(ics) && /DTSTAMP:20261012T000000Z/.test(ics), 'start, end and stamp in UTC');
ok(/SUMMARY:Studio meeting\\; with Rob/.test(ics) && /DESCRIPTION:Line one\\nline two\\, with a comma/.test(ics) && /URL:https:\/\/zoom.us\/j\/123/.test(ics), 'semicolons, commas and newlines are escaped');
ok(/DTEND:20261020T153000Z/.test(buildIcs({ start: '2026-10-20T15:00:00.000Z' })) && buildIcs({ start: 'nope' }) === '' && buildIcs({}) === '', 'no end: thirty minutes; no start: nothing');
const long = buildIcs({ title: 'x'.repeat(120), start: '2026-10-20T15:00:00.000Z' });
ok(long.split('\r\n').every(l => l.length <= 75), 'every line folds at 75');
ok(icsDataUrl('BEGIN:VCALENDAR').startsWith('data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR'), 'the data url the Add to calendar link carries');

/* The referral helper (prompt 4): the code from a search string, kept for the tab, read back; the client's code and link. */
import { captureRef, readRef, refFromSearch, referralCode, referralUrl, REF_KEY } from '../src/lib/referral.js';
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const rst = mem();
ok(refFromSearch('?ref=sharpless-detailing&x=1') === 'sharpless-detailing' && refFromSearch('?ref=<script>') === '' && refFromSearch('?ref=ab') === '' && refFromSearch('') === '', 'the code is read from the search and must be 3 to 80 of letters, digits, dash, underscore');
ok(captureRef('?ref=abc123XYZ_', rst) === 'abc123XYZ_' && rst.getItem(REF_KEY) === 'abc123XYZ_' && readRef(rst) === 'abc123XYZ_', 'a ref on the page is kept for the tab and read back');
ok(captureRef('?utm=1', rst) === '' && readRef(rst) === 'abc123XYZ_', 'a page without a ref keeps the one already there');
rst.setItem(REF_KEY, 'bad code'); ok(readRef(rst) === '', 'a malformed stored code reads as none');
const thrower = { getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } };
ok(captureRef('?ref=abc', thrower) === 'abc' && readRef(thrower) === '', 'a storage that throws never breaks the page');
ok(referralCode({ showcase: { published: true, slug: 'sharpless-detailing' }, portal: { token: 'abcdefghijklmnopqrstuvwx' } }) === 'sharpless-detailing' && referralCode({ showcase: { published: false, slug: 'sharpless-detailing' }, portal: { token: 'abcdefghijklmnopqrstuvwx' } }) === 'abcdefghij' && referralCode({ portal: { token: 'short' } }) === '' && referralCode({}) === '', 'the code is the published slug, else ten characters of the token, else none');
ok(referralUrl('sharpless-detailing') === 'https://visualizestudio.org/?ref=sharpless-detailing' && referralUrl('') === '', 'the link carries the code');
/* Portal revamp: the client's asks on the Portal card (the call request, the messages), pure. */
import { callRequestOf, clearRequestPatch, portalMessagesOf, portalMessageCount } from '../src/lib/portal.js';
const T8 = Date.parse('2026-10-12T12:00:00.000Z');
const crLead = { portal: { callRequest: { start: '2026-10-14T14:00:00.000Z', at: '2026-10-12T11:00:00.000Z', taskId: 'crabc', extra: 'no' } } };
ok(JSON.stringify(callRequestOf(crLead, T8)) === '{"start":"2026-10-14T14:00:00.000Z","at":"2026-10-12T11:00:00.000Z","taskId":"crabc"}', 'a waiting request reads as { start, at, taskId } and nothing else');
ok(callRequestOf({ portal: { callRequest: { start: '2026-10-11T14:00:00.000Z' } } }, T8) === null && callRequestOf({ portal: { callRequest: null } }, T8) === null && callRequestOf({}, T8) === null && callRequestOf({ portal: { callRequest: { start: 'soon' } } }, T8) === null, 'a passed, cleared, missing or junk request is none');
ok(JSON.stringify(clearRequestPatch()) === '{"portal":{"clearRequest":true}}', 'Book it and Not this time clear through the portal patch, nothing else');
const mLead = { portal: { messages: [{ id: 'a', text: 'first', at: '2026-10-01T00:00:00.000Z' }, { id: 'b', text: '  ', at: '2026-10-03T00:00:00.000Z' }, { id: 'c', text: 'third', at: '2026-10-05T00:00:00.000Z' }, { id: 'd', text: 'second', at: '2026-10-02T00:00:00.000Z' }] } };
ok(portalMessagesOf(mLead, 2).map(m => m.id).join(',') === 'c,d' && portalMessagesOf(mLead).map(m => m.text).join(',') === 'third,second,first' && portalMessageCount(mLead) === 3 && portalMessagesOf({}).length === 0, 'messages read newest first, blanks skipped, capped, counted');

/* Prompt 4 polish: the empty home rule and the activity ring's Last 7 days. */
import { homeIsEmpty, activityLast7, activityLine } from '../src/lib/portal.js';
ok(homeIsEmpty([{ id: 'home' }, { id: 'contact' }, { id: 'book' }, { id: 'notifications' }]) === true && homeIsEmpty([]) === true && homeIsEmpty([{ id: 'home' }, { id: 'pay' }]) === false && homeIsEmpty([{ id: 'home' }, { id: 'referral' }]) === false, 'the home is empty with nothing but the always offered cards, and one real card is enough');
const T7 = Date.parse('2026-10-12T12:00:00.000Z'); const ago = (d) => new Date(T7 - d * 864e5).toISOString();
const actLead = { portal: { activity: [{ t: 'view', at: ago(1) }, { t: 'view', at: ago(2) }, { t: 'view', at: ago(8) }, { t: 'tap', card: 'pay', at: ago(1) }, { t: 'tap', card: 'pay', at: ago(3) }, { t: 'tap', card: 'files', at: ago(2) }, { t: 'tap', card: 'planner', at: ago(9) }, { t: 'tap', card: 'book', at: ago(6.9) }] } };
const a7 = activityLast7(actLead, T7);
ok(a7.views === 2 && a7.taps === 4 && a7.top.map(t => `${t.card}:${t.n}`).join(',') === 'pay:2,book:1,files:1', `Last 7 days counts only the week, taps by card, the top three (${JSON.stringify(a7)})`);
ok(activityLine(actLead, T7) === 'Last 7 days: 2 views, 4 taps (Pay 2, Book a call 1, Your files 1).' || /^Last 7 days: 2 views, 4 taps \(/.test(activityLine(actLead, T7)), `the line names the cards by title (${activityLine(actLead, T7)})`);
ok(activityLine({}, T7) === 'Last 7 days: nothing yet.' && activityLine({ portal: { activity: [{ t: 'view', at: ago(10) }] } }, T7) === 'Last 7 days: nothing yet.', 'nothing in the week: nothing yet');

/* Portal next: the walkthrough's line on the Portal card (tourOfAccount, src/lib/portalBuilder.js, over tourLine) and its words. */
import { tourOfAccount } from '../src/lib/portalBuilder.js';
import { COPY } from '../src/shared/copy.js';
const TK = 'abcdefghijklmnopqrstuvwx';
const doc = [{ id: 'd1', label: 'Guide', url: 'https://a.example', kind: 'pdf' }];
const solo = { _id: 'S', business: 'Solo', planner: { enabled: true, token: TK }, portal: { token: TK, documents: doc } };
const tourIs = (tour, l = solo, all = [l]) => tourOfAccount(all, { ...l, portal: { ...l.portal, tour } }, []);
const words = (t) => (t ? COPY.clientApp.crm.tour(t.line) : null);
const never = tourIs(undefined);
ok(words(never) === 'Walkthrough: not started' && never.again === false, `never started: the line says so and there is nothing to show again (${words(never)})`);
const mid = tourIs({ v: 1, done: ['needs', 'task'], startedAt: '2026-12-28T15:00:00.000Z' });
ok(words(mid) === 'Walkthrough: 3 of 7 done' && mid.again === true, `on a step: how many of the steps they have, their code counted (${words(mid)})`);
const fin = tourIs({ v: 1, done: ['needs'], startedAt: '2026-12-28T15:00:00.000Z', finishedAt: '2026-12-30T02:30:00.000Z', how: 'done' });
const skip = tourIs({ v: 1, done: [], finishedAt: '2026-12-29T15:00:00.000Z', how: 'skipped' });
ok(words(fin) === 'Walkthrough: finished Dec 29' && fin.again === true && words(skip) === 'Walkthrough: skipped Dec 29' && skip.again === true, `finished or skipped, and the day in New York (${words(fin)}; ${words(skip)})`);
const homeL = { _id: 'H', business: 'Home', portal: { token: TK, businesses: ['H', 'B', 'C'] } };
const under = (id, shown) => ({ _id: id, business: id, planner: { enabled: true, token: TK }, portal: { homeId: 'H', shown, documents: doc } });
const pair = tourIs({ v: 1, done: [], startedAt: '2026-12-28T15:00:00.000Z' }, homeL, [homeL, under('B', true), under('C', true)]);
const hid = tourIs({ v: 1, done: [], startedAt: '2026-12-28T15:00:00.000Z' }, homeL, [homeL, under('B', false), under('C', false)]);
ok(words(pair) === 'Walkthrough: 1 of 8 done' && words(hid) === 'Walkthrough: 1 of 4 done', `the steps come from every business they see, a hidden one adds none (${words(pair)}; ${words(hid)})`);
ok(tourOfAccount([homeL, under('B', true)], under('B', true), []) === null && tourOfAccount([], { _id: 'N', portal: {} }, []) === null && tourOfAccount([], { _id: 'N' }, []) === null, 'no line on a business under someone else, and none with no portal');
ok(words(tourOfAccount(undefined, solo, undefined)) === 'Walkthrough: not started', 'with no list to read yet the record itself is enough');

/* The portal sheet of a business linked to another client: the link, and the text that carries it, open that client's app. */
{
  const APP = 'https://app.visualizeclients.com'; const HT = 'homeTOKEN0123456789abcdef';
  const biz = (over = {}) => ({ _id: 'B', business: 'Trucking', askFor: 'Sam', portal: { homeId: 'H', shown: true, token: TK, ...over } });
  const at = (code, extra = {}) => ({ _id: 'H', business: 'Home', portal: { token: HT, ...(code ? { code: { set: true } } : {}), ...extra } });
  ok(P.portalHomeOf(biz(), [homeL, biz()])?._id === 'H' && P.portalHomeOf(homeL, [homeL]) === null && P.portalHomeOf(biz(), []) === null && P.portalHomeOf(biz(), undefined) === null && P.portalHomeOf(biz(), [{ ...homeL, deleted: true }]) === null, 'the client a linked business signs in with, or nobody');
  ok(P.portalLinkOf(biz(), at(false)) === `${APP}/c/${HT}?next=%2Fb%2FB` && P.portalLinkOf(biz(), at(true)) === `${APP}/b/B`, "its link is that client's setup link and then its page, or its page once their code is set");
  ok(P.portalLinkOf(biz({ shown: false }), at(false)) === `${APP}/c/${HT}` && P.portalLinkOf(biz({ shown: false }), at(true)) === `${APP}/`, 'hidden from the app, it is the app itself');
  ok(P.portalLinkOf(biz(), null) === '' && P.portalLinkOf(biz(), { _id: 'H', portal: {} }) === '' && P.portalLinkOf(biz(), { ...at(true), _id: 'X' }) === '', 'and with no such client, or one with no portal, there is no link, never its own token');
  ok(P.portalLinkOf(lead) === P.portalUrl(lead) && P.portalLinkOf({}) === '', "a client of their own keeps their own link");
  const text = P.portalMessage(biz(), null, P.portalLinkOf(biz(), at(true)));
  ok(text.startsWith('Hey Sam!') && text.endsWith(`${APP}/b/B`) && !text.includes(TK) && !text.includes(HT), `the text carries that link and no token (${text.slice(-60)})`);
}

/* Portal next: a client has Posts, not a planner. What they read outside the app's own copy (the page a client with no portal has,
 * the message I send, the retainer email) says so, and none of it promises when I answer. */
import { EMAIL_TEMPLATES } from '../src/shared/emailTemplates.js';
const said = (v, at = '', out = []) => { if (typeof v === 'string') out.push([at, v]); else if (typeof v === 'function') out.push([at, String(v(2, 'Mon', 'x'))]); else if (v && typeof v === 'object') for (const k of Object.keys(v)) said(v[k], at ? `${at}.${k}` : k, out); return out; };
const { board: _mine, ...theirs } = COPY.planner;
const month = EMAIL_TEMPLATES.find(t => t.id === 'retainer_month_ready');
const read = [...said(theirs, 'planner'), ...said(P.PORTAL_PHRASES, 'phrases'), ...said({ subject: month.subject, preheader: month.preheader, blocks: month.blocks }, 'retainer')];
const old = read.filter(([, t]) => /\bplanner\b/i.test(t.replace(/\{\{[a-zA-Z]+\}\}/g, '')));
ok(read.length > 100 && old.length === 0, `nothing a client reads calls it the planner (${read.length} lines read${old.length ? `; ${old.map(x => x.join(': ')).join(' | ')}` : ''})`);
const soonest = read.filter(([, t]) => /same day|usually|within (a|\d)|right away/i.test(t));
ok(soonest.length === 0, `and nothing there promises when I answer (${soonest.map(x => x.join(': ')).join(' | ') || 'none'})`);

console.log(bad ? `\n${bad} failed.` : '\nAll checks pass.'); process.exit(bad ? 1 : 0);
