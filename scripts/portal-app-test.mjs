#!/usr/bin/env node
/* The portal app's pure half (portal revamp): src/lib/portalApp.js. Every module lands on one tab by the decision rule and none
 * is dropped; Next up holds what waits on the client and nothing else; the project bar; the change sheet's areas and its
 * round line; the contact links checked again; the small labels; and (portal asks) the stage panel's line and date from that
 * stage alone (never another stage's date, never today) and the side menu's kept choice (readSide and writeSide). And (portal
 * next, SPEC sections 3, 4 and 8) what needs them: src/shared/portalNeeds.js and its mirror byte for byte, the one order, every
 * sentence a row says, the counts of posts; the greeting by the device's clock, the small cards, the call as the next thing, the
 * welcome's one line. Then the screens themselves, run in node (scripts/hook-run.mjs). The whole file runs twice, in New York and in Tokyo, because the greeting reads the process's own clock.
 *   node scripts/portal-app-test.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hooks } from './hook-run.mjs';
const SELF = fileURLToPath(import.meta.url);
if (!process.env.PORTAL_APP_ZONE) {
  let bad = 0; let passed = 0; let failed = 0;
  for (const tz of ['America/New_York', 'Asia/Tokyo']) {
    console.log(`\n# process zone ${tz}`);
    const run = spawnSync(process.execPath, [SELF], { env: { ...process.env, TZ: tz, PORTAL_APP_ZONE: tz }, encoding: 'utf8' });
    process.stdout.write(run.stdout); process.stderr.write(run.stderr);
    const m = /(\d+) passed, (\d+) failed/.exec(run.stdout);
    if (m) { passed += Number(m[1]); failed += Number(m[2]); }
    if (run.status !== 0 || !m) bad++;
  }
  console.log(`\nboth zones: ${bad ? 'FAIL' : 'ok'}, ${passed} passed, ${failed} failed`);
  process.exit(bad ? 1 : 0);
}
const ROOT = process.env.PORTAL_APP_ROOT ? path.resolve(process.env.PORTAL_APP_ROOT) : path.resolve(new URL('..', import.meta.url).pathname);
const L = await import(pathToFileURL(path.join(ROOT, 'src/lib/portalApp.js')).href);
const { PORTAL_MODULE_IDS, portalFeed, FEED_MAX, portalModuleOf } = await import(pathToFileURL(path.join(ROOT, 'src/shared/portalModules.js')).href);

let fails = 0, passes = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else { passes++; console.log('ok  ', m); } };
const eq = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), `${m} (${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(want) ? '' : `, wanted ${JSON.stringify(want)}`})`);

console.log('1. The tabs and where every card lives.');
eq(L.PORTAL_TABS.map(t => `${t.id}:${t.path}`), ['home:/', 'project:/project', 'money:/money', 'files:/files'], 'four tabs: Home, Project, Money, Files');
for (const id of PORTAL_MODULE_IDS) ok(['home', 'project', 'money', 'files', 'you', 'sheet'].includes(L.CARD_TAB[id]), `${id} has a place (${L.CARD_TAB[id]})`);
eq(L.tabOfCard('something-new'), 'you', 'a card the app does not know goes to You, never dropped');
for (const [id, tab] of [['approvals', 'project'], ['pay', 'money'], ['invoices', 'money'], ['files', 'files'], ['brand_kit', 'files'], ['review', 'you'], ['needs_you', 'home'], ['contact', 'sheet']]) eq(L.tabOfCard(id), tab, `${id} is on ${tab}`);
const g = L.cardsByTab([{ id: 'pay', a: 1 }, { id: 'approvals' }, { id: 'odd' }, null, { id: 3 }, { id: 'files' }]);
eq([g.money.length, g.project.length, g.you.length, g.files.length], [1, 1, 1, 1], 'cards group by tab; null and a card with no id are skipped');
eq(g.byId.pay.a, 1, 'byId keeps the card whole');

console.log('2. Next up from you: an approval waiting, an unpaid invoice, an open task; nothing else.');
const byId = {
  approvals: { items: [{ id: 'a1', label: 'Logo', status: 'pending' }, { id: 'a2', label: 'Card', status: 'approved' }] },
  pay: { label: 'Final payment', amountText: '$250', pastDue: true },
  needs_you: { items: [{ id: 't1', text: 'Send photos', url: 'https://x.example/a' }, { id: 't2', text: '' }] },
};
const next = L.nextUpFrom(byId);
eq(next.map(n => n.kind), ['approval', 'pay', 'task'], 'one approval (the answered one is not), the invoice, one task (a blank task is not)');
eq(next[0].title, 'Approve: Logo', 'the approval names what waits, as an action');
eq([next[1].title, next[1].action], ['Pay: Final payment', 'Pay $250'], 'the invoice speaks in an action: Pay: <label>, and its button Pay $<amount>');
ok(next[1].pastDue, 'past due rides along');
eq(L.nextUpFrom({ pay: { locked: true, amountText: '$250' } }), [], 'a locked pay card (behind a PIN) is not shown as Next up');
eq(L.nextUpFrom({}), [], 'nothing waiting, nothing in Next up');
eq(L.statusLine(byId), '3 things need you.', 'the status line counts what waits');
eq(L.statusLine({ home: { status: 'Website: Design' } }), 'Website: Design.', 'with nothing waiting it is the project status');
eq(L.statusLine({}), 'All set.', 'and with nothing at all, All set.');

console.log('3. The project bar: done, now, the rest; Now: and a percent.');
const bar = L.projectBar({ stages: [{ id: 'kickoff', label: 'Kickoff' }, { id: 'design', label: 'Design' }, { id: 'revisions', label: 'Revisions' }, { id: 'build', label: 'Build' }, { id: 'delivered', label: 'Delivered' }], stage: 'revisions' });
eq(bar.segments.map(s => s.state), ['done', 'done', 'now', 'next', 'next'], 'done before, now at the stage, next after');
eq([bar.now, bar.pct], ['Revisions', 50], 'Now: Revisions, 50 percent');
eq(L.projectBar({ stages: [{ id: 'a' }, { id: 'b' }], stage: 'b' }).pct, 100, 'the last stage is 100');
eq(L.projectBar({ stages: [] }), null, 'no stages, no bar');
eq(L.doneLine([{ done: true }, { done: false }, { done: true }]), '2 of 3 done', 'the checklist line');

console.log('4. Ask for a change: the areas, and the round line.');
eq(L.changeAreas(byId).map(a => a.id), ['ap:a1', 'else'], 'a pending approval by name, then Something else');
eq(L.changeAreas({ site_changes: {} }).map(a => `${a.id}:${a.via || ''}`), ['website:site_change', 'else:'], 'Website goes through the site change door on Site Care');
eq(L.changeAreas({ approvals: { items: [{ id: 'c', status: 'pending', label: 'Your business card' }, { id: 'd', status: 'pending', label: 'the menu' }, { id: 'e', status: 'pending', label: 'Your' }] }, site_changes: {}, planner: {} }).map(a => `${a.label}:${a.via || a.kind}`), ['Business card:approval', 'Menu:approval', 'Your:approval', 'Website:site_change', 'Posts:message', 'Something else:else'], 'the chips say the thing itself, and Posts is one when their posts are on');
eq(L.changeAreas({ progress: { site: { url: 'https://x.example' } } }).map(a => `${a.id}:${a.via || ''}`), ['website:message', 'else:'], 'a live site without Site Care asks as a message');
eq(L.roundLine({ used: 1, max: 2 }), 'This starts round 2 of 2.', 'the round line');
eq(L.roundLine({ used: 2, max: 2 }), '', 'no rounds left, no line');
eq(L.roundLine(null), '', 'no revisions card, no line');
{ /* The switcher's numbers: a business read since the account counts from its own list; one read before it, or never, keeps the account's. */
  const list = [{ id: 'a', needsCount: 2, look: { short: 'A' } }, { id: 'b', needsCount: 1 }, { id: 'c', needsCount: 0 }];
  const now = L.countedNow(list, (id) => ({ a: [{}], b: null, c: [{}, {}] }[id]));
  eq(now.map(b => b.needsCount), [1, 1, 2], 'a business counts from its own newer list, else as the account said'); ok(now[0].look.short === 'A' && now[1] === list[1] && list[0].needsCount === 2, 'and nothing else about it changes');
  eq([L.countedNow(null, () => []), L.countedNow(list, () => undefined)], [[], list], 'no list, or nothing newer, changes nothing');
}

console.log('5. The contact links, checked again at the render; the labels.');
eq(L.smsLink('sms:5550100'), 'sms:5550100', 'an sms: with digits'); eq(L.smsLink('javascript:alert(1)'), '', 'anything else is no link'); eq(L.smsLink('sms:555;body=x'), '', 'no extras');
eq(L.mailLink('mailto:rob@x.example'), 'mailto:rob@x.example', 'a mailto: with one address'); eq(L.mailLink('mailto:a@b.c?bcc=x@y.z'), '', 'no headers smuggled');
eq([L.folderName('01'), L.folderName('04'), L.folderName('zz')], ['Brand Files', 'Source Files', 'Files'], 'folder names');
eq(L.helloOf({ firstName: 'Damian', business: 'B' }), 'Hi Damian', 'Hi and the first name'); eq(L.helloOf({ business: 'Sharp Co' }), 'Hi Sharp Co', 'else the business');
eq(L.initialsOf('Lead Business 12'), 'LB', 'two initials'); eq(L.initialsOf(''), 'V', 'and a V when there is no name');
ok(L.isImageUrl('https://x.example/a.png') && !L.isImageUrl('https://drive.google.com/file/d/x') && !L.isImageUrl('javascript:a.png'), 'artwork shows as an image only when it is one');
ok(/\d{1,2}:\d{2} (AM|PM)$/.test(L.callTime('2026-12-15T22:30:00Z')) && / at /.test(L.callTime('2026-12-15T22:30:00Z')), 'a call time reads "Tue, Dec 15 at 5:30 PM"');
eq(L.callTime('nope'), '', 'a bad date is blank');

console.log('6. From Rob: built on read from stamped fields, newest first, five at most, never invented.');
{
  const NOW = Date.parse('2026-12-13T17:00:00Z');
  const day = (n) => new Date(NOW - n * 864e5).toISOString();
  const client = { _id: 'L1', links: { website: 'https://sharp.example' }, portal: { approvals: [
    { id: 'a1', label: 'Logo', status: 'approved', requestedAt: day(9), respondedAt: day(8) },
    { id: 'a2', label: 'Card back', status: 'changes', requestedAt: day(3), respondedAt: day(2) },
    { id: 'a3', label: 'Flyer', status: 'pending', requestedAt: day(1), respondedAt: '' },
    { id: 'a4', label: '', status: 'pending', requestedAt: day(0.5) },
  ] } };
  const projects = [
    { _id: 'P1', leadId: 'L1', kind: 'website', name: 'Website', createdAt: day(30), deliveredAt: day(0.2), stage: 'delivered', revisions: { log: [{ at: day(6), note: 'x' }, { at: day(5), extra: true }, { at: day(4) }] },
      invoices: [{ id: 'i1', amount: 250, status: 'paid', paidAt: day(7) }, { id: 'i2', amount: 250, status: 'sent', sentAt: day(1) }, { id: 'i3', amount: 99, status: 'paid', paidAt: new Date(NOW + 864e5).toISOString() }],
      deliverables: [{ label: 'Logo', done: true }] },
    { _id: 'P2', leadId: 'OTHER', kind: 'brand', name: 'Not theirs', createdAt: day(0.1) },
    { _id: 'P3', leadId: 'L1', kind: 'retainer', name: 'Site Care', createdAt: day(0.3) },
  ];
  const all = portalFeed(client, projects, NOW, Infinity);
  const feed = portalFeed(client, projects, NOW);
  eq(feed.length, FEED_MAX, 'five at most');
  eq(feed.map(e => e.text), ['Your site is live.', 'I sent Flyer for your OK.', 'You asked for changes on Card back.', 'I sent Card back for your OK.', 'Round 2 of changes is in.'], 'newest first, in Rob\'s words');
  ok(feed.every(e => e.id && e.at && e.text) && feed.every((e, i) => i === 0 || feed[i - 1].at >= e.at), 'each event has an id, a time and a line, in order');
  ok(!all.some(e => /Not theirs|Site Care/.test(e.text)), 'another client\'s project and a retainer make no event');
  ok(!all.some(e => e.text === 'I sent  for your OK.'), 'an approval with no label makes no event');
  ok(!all.some(e => /\$250/.test(e.text) && e.id.endsWith('i2')), 'an unpaid line makes no payment event');
  ok(!all.some(e => /\$99/.test(e.text)), 'a stamp in the future is not an event yet');
  ok(portalFeed(client, projects, NOW + 2 * 864e5, Infinity).some(e => e.text === 'Payment received: $99.'), 'and it is once its time has passed');
  ok(all.some(e => e.text === 'Payment received: $250.') && all.some(e => e.text === 'I started Website.') && all.some(e => e.text === 'You approved Logo.'), 'payments, kickoff and answers are events');
  eq(all.filter(e => /^Round/.test(e.text)).map(e => e.text), ['Round 2 of changes is in.', 'Round 1 of changes is in.'], 'an extra round is not counted as an included round');
  eq(portalFeed({ _id: 'L1' }, [{ _id: 'P1', leadId: 'L1', kind: 'brand', name: 'Brand', deliveredAt: day(1) }], NOW).map(e => e.text), ['Brand is delivered.'], 'a project with no createdAt has no kickoff event; delivered reads in its own name');
  eq(portalFeed({ _id: 'L1' }, [{ _id: 'P1', leadId: 'L1', kind: 'website', name: 'Site', deliveredAt: day(1) }], NOW).map(e => e.text), ['Site is delivered.'], 'a web project with no site address is delivered, not live');
  eq(portalFeed({ _id: 'L1' }, [], NOW), [], 'nothing stamped, no feed');
  ok(portalModuleOf('home').fields.includes('feed') && portalModuleOf('home').fields.includes('delivered'), 'the home card carries the feed and delivered');
  const h = portalModuleOf('home').resolve(client, projects);
  ok(Array.isArray(h.feed) && h.delivered === true, 'the home card resolves the feed, and delivered when no project is active');
}

console.log('9. The team link as the card shows it (portal UX fixes).');
eq(L.teamLinkText('https://app.visualizeclients.com/f/shrTESTlegacyTestimon1'), 'app.visualizeclients.com/f/…mon1', 'never the raw URL: host, /f/, an ellipsis and the last four');
eq([L.teamLinkText(''), L.teamLinkText('not a link')], ['', ''], 'no link, nothing');

console.log('10. Progress you can tap and the side menu (portal asks, docs/PORTAL-ASKS-DECISIONS.md C3 and C9).');
{
  const prog = { stage: 'build', stages: [
    { id: 'kickoff', label: 'Kickoff', line: 'We agree on the plan.', at: '2026-11-01T00:00:00.000Z' },
    { id: 'design', label: 'Design', line: '  I draw the first look.  ' },
    { id: 'build', label: 'Build', line: 'I build the pages.', at: '' },
    { id: 'delivered', label: 'Delivered', at: 'not a date' },
  ] };
  const bar = L.projectBar(prog);
  eq(bar.segments.map(s => Object.keys(s).sort().join(',')), Array(4).fill('at,id,label,line,state'), 'every segment carries line and at beside id, label and state');
  eq(bar.segments.map(s => s.line), ['We agree on the plan.', 'I draw the first look.', 'I build the pages.', ''], "each segment's line is its own stage's, '' when it has none");
  eq(bar.segments.map(s => s.at), ['2026-11-01T00:00:00.000Z', '', '', ''], "each segment's at is its own stamp; none, or not a date, is ''");
  eq(bar.segments.map(s => s.state), ['done', 'done', 'now', 'next'], 'the states still read done, now, next');
  eq(L.stagePanel(prog, 'kickoff'), { id: 'kickoff', label: 'Kickoff', state: 'done', text: 'We agree on the plan.', at: '2026-11-01T00:00:00.000Z' }, 'stagePanel: the tapped stage, its text and its own date');
  const now = L.stagePanel(prog, 'build');
  eq([now.text, now.at, now.state], ['I build the pages.', '', 'now'], "a stage with no stamp has at '': never another stage's date");
  const today = new Date().toISOString().slice(0, 10);
  ok(['design', 'build', 'delivered'].every(id => { const p = L.stagePanel(prog, id); return p.at === '' && !String(p.at).includes(today) && p.at !== prog.stages[0].at; }), 'never today, never the kickoff date borrowed');
  eq(L.stagePanel(prog, 'delivered').at, '', 'a stamp that is not a date is not shown');
  eq([L.stagePanel(prog, 'nope'), L.stagePanel(prog, ''), L.stagePanel(null, 'kickoff'), L.stagePanel({ stages: [] }, 'kickoff')], [null, null, null, null], 'an unknown stage, or no stages, is null');
  ok(!('note' in (L.stagePanel(prog, 'kickoff') || {})) && bar.segments.every(s => !('note' in s)), 'no note key anywhere (a card payload never carries one, decision 12)');
  eq(L.SIDE_KEY, 'vz-portal-side', 'the side menu keeps its choice under vz-portal-side');
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
  const st = mem();
  eq(L.readSide(st), 'open', 'nothing kept reads open');
  L.writeSide(st, 'rail'); eq([L.readSide(st), st.m.get('vz-portal-side')], ['rail', 'rail'], 'rail is kept and read back');
  L.writeSide(st, 'open'); eq(L.readSide(st), 'open', 'and open');
  L.writeSide(st, 'sideways'); eq(L.readSide(st), 'open', 'anything else is written as open');
  st.m.set('vz-portal-side', 'junk'); eq(L.readSide(st), 'open', 'a junk value reads open');
  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  eq(L.readSide(throwing), 'open', 'a storage that throws reads open');
  let threw = false; try { L.writeSide(throwing, 'rail'); L.writeSide(null, 'rail'); L.writeSide(undefined, 'open'); } catch { threw = true; }
  ok(!threw, 'writeSide never throws, whatever the storage');
  eq([L.readSide(null), L.readSide(undefined)], ['open', 'open'], 'no storage at all reads open');
}

const N = await import(pathToFileURL(path.join(ROOT, 'src/shared/portalNeeds.js')).href);
const { FORM_TEMPLATES } = await import(pathToFileURL(path.join(ROOT, 'src/shared/formFields.js')).href);
const { reviewQueue } = await import(pathToFileURL(path.join(ROOT, 'src/lib/plannerView.js')).href);
const TODAY = '2026-12-28'; // a Monday in New York
const T = { todayKey: TODAY };
const said = []; // every sentence this file makes, read again at the end for the words they never see
const words = (item, opts = T) => { const w = N.needWords(item, opts); said.push(w.title, w.line, w.verb); return w; };
const row = (item, opts) => { const w = words(item, opts); return [w.title, w.line, w.verb, w.late]; };

console.log('11. What needs them: one file in two places, and one order.');
{
  const a = fs.readFileSync(path.join(ROOT, 'src/shared/portalNeeds.js')); const b = fs.readFileSync(path.join(ROOT, 'api/_lib/portalNeeds.js'));
  ok(a.equals(b), 'api/_lib/portalNeeds.js is src/shared/portalNeeds.js byte for byte');
  const code = a.toString('utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/ .*$/gm, '');
  ok(!/\bimport\b|\brequire\(/.test(code), 'it imports nothing');
  ok(!/Date\.now|new Date\(\s*\)|toLocale/.test(code) && (code.match(/Intl\./g) || []).length === 1 && /timeZone: 'America\/New_York'/.test(code), 'and reads no clock and no zone but New York, named once');

  const ids = (list) => N.orderNeeds(list).map(x => x.id).join(' ');
  const perms = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => perms([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest])));
  /* The picture 3b-Needs: the payment due today, the questions due Wednesday, the posts, the card, the photos. */
  const damian = [{ id: 'pay', kind: 'pay', due: TODAY }, { id: 'form', kind: 'form', due: '2026-12-30' }, { id: 'posts', kind: 'posts', due: '', sentAt: '2026-12-27T15:00:00Z' },
    { id: 'card', kind: 'approval', due: '', sentAt: '2026-12-27T18:00:00Z' }, { id: 'photos', kind: 'task', due: '' }];
  ok(perms(damian).every(p => ids(p) === 'pay form posts card photos'), "the picture's order, whatever order they arrive in (120 ways)");
  /* Sharon on All businesses (logic.js): the deposit, the DOT number, the home page. */
  const sharon = [{ id: 'home page', kind: 'approval', due: '', pastDue: false }, { id: 'DOT', kind: 'task', due: '2026-12-22', pastDue: true }, { id: 'deposit', kind: 'pay', due: '2026-12-20', pastDue: true }];
  ok(perms(sharon).every(p => ids(p) === 'deposit DOT home page'), "Sharon's three, two businesses in one list");
  eq(ids([{ id: 'approval', kind: 'approval', sentAt: '2026-12-01T10:00:00Z' }, { id: 'pay', kind: 'pay', due: '2026-12-20', pastDue: true }]), 'pay approval', 'an overdue payment is above an approval, even one sent first');
  eq(ids([{ id: 'soon', kind: 'pay', due: '2026-12-29' }, { id: 'late', kind: 'task', due: '2026-12-27', pastDue: true }]), 'late soon', 'past due is above due tomorrow');
  eq(ids([{ id: 'today', kind: 'pay', due: TODAY, sentAt: '2026-12-01T00:00:00Z' }, { id: 'this morning', kind: 'task', due: TODAY, pastDue: true, sentAt: '2026-12-20T00:00:00Z' }, { id: 'no day', kind: 'form', due: '', pastDue: true }]), 'this morning no day today', 'late is above not late on the same day, and with no day at all');
  eq(ids([{ id: 'b', kind: 'task', due: '2026-12-22', pastDue: true }, { id: 'none', kind: 'task', due: '', pastDue: true }, { id: 'a', kind: 'form', due: '2026-11-30', pastDue: true }]), 'a b none', 'past due goes oldest day first, one with no day after those with one');
  eq(ids([{ id: 'c', kind: 'pay', due: '2027-01-04' }, { id: 'a', kind: 'task', due: TODAY }, { id: 'b', kind: 'ask', due: '2026-12-31' }]), 'a b c', 'then the soonest day, across the new year');
  eq(ids([{ id: 'dated post', kind: 'posts', due: '2027-02-01' }, { id: 'approval', kind: 'approval', due: '' }]), 'dated post approval', 'anything with a day is above anything without one');
  eq(ids([{ id: 'ask', kind: 'ask', sentAt: '2026-01-01T00:00:00Z' }, { id: 'approval', kind: 'approval', sentAt: '2026-12-28T00:00:00Z' }]), 'approval ask', 'posts and approvals are above the rest with no day');
  eq(ids([{ id: 'unknown', kind: 'approval' }, { id: 'second', kind: 'approval', sentAt: '2026-12-02T00:00:00Z' }, { id: 'first', kind: 'posts', sentAt: '2026-12-01T00:00:00Z' }]), 'first second unknown', 'a tie goes to what was sent first, an unknown time last');
  eq(ids([{ id: 'late one', kind: 'pay', due: TODAY, sentAt: '2026-12-02T00:00:00Z' }, { id: 'early one', kind: 'task', due: TODAY, sentAt: '2026-12-01T23:59:00-05:00' }, { id: 'earliest', kind: 'form', due: TODAY, sentAt: '2026-12-01T00:00:00Z' }]), 'earliest late one early one', 'sent times are read as moments, not as text');
  eq(ids(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].map(id => ({ id, kind: 'task' }))), 'a b c d e f g h i j k l', 'with nothing to tell them apart, the order given stands');
  eq(ids([{ id: 'junk', kind: 'task', due: '2026-02-31' }, { id: 'real', kind: 'task', due: '2027-05-01' }, { id: 'odd', kind: 'approval', due: 'soon', sentAt: 'yesterday' }]), 'real odd junk', 'a day that does not exist is no day');
  eq(ids([{ id: 'stamp', kind: 'task', due: '2026-12-30T05:00:00.000Z' }, { id: 'key', kind: 'task', due: '2026-12-29' }]), 'key stamp', 'a stamp is read by its day');
  for (const extra of [{}, { due: '2026-12-01' }, { due: '2026-12-01', pastDue: true }, { sentAt: '2020-01-01T00:00:00Z' }]) ok(ids([{ id: 'review', kind: 'review', ...extra }, { id: 'task', kind: 'task' }, { id: 'pay', kind: 'pay', due: '2027-06-01' }]) === 'pay task review', `the review ask is last${Object.keys(extra).length ? ` with ${JSON.stringify(extra)}` : ''}`);
  const given = [{ id: 2, kind: 'task' }, null, { id: 1, kind: 'pay', due: TODAY }]; const before = JSON.stringify(given);
  const out = N.orderNeeds(given);
  ok(JSON.stringify(given) === before && out !== given && out[0] === given[2], 'the list handed in is left alone, its items are the same objects');
  eq([N.orderNeeds(null), N.orderNeeds(undefined), N.orderNeeds({}), N.orderNeeds([])], [[], [], [], []], 'no list, an empty list');
}

console.log('12. What a row says: a payment.');
{
  const plan = (x) => row({ kind: 'pay', label: 'Month 3 of 6', n: 3, of: 6, amountText: '$200', ...x });
  eq(plan({ due: TODAY }), ['Payment 3 of 6 is due today', '$200', 'Pay $200', false], 'the picture: due today');
  eq(plan({ due: '2026-12-29' })[0], 'Payment 3 of 6 is due tomorrow', 'due tomorrow');
  eq(plan({ due: '2026-12-30' })[0], 'Payment 3 of 6 is due Wed', 'inside the week, the weekday');
  eq(plan({ due: '2027-01-03' })[0], 'Payment 3 of 6 is due Sun', 'six days out is still the weekday');
  eq(plan({ due: '2027-01-04' })[0], 'Payment 3 of 6 is due Mon, Jan 4', 'seven days out, the date too: a bare Mon would be today');
  eq(plan({ due: '2027-01-13' })[0], 'Payment 3 of 6 is due Wed, Jan 13', 'past a week, the whole day');
  eq(plan({ due: '2026-12-20', pastDue: true }), ['Payment 3 of 6 is past due', '$200 · Was due Sun, Dec 20', 'Pay $200', true], 'past due says so, and when it was, and still how much');
  eq(plan({ due: TODAY, pastDue: true }), ['Payment 3 of 6 is past due', '$200 · Was due today', 'Pay $200', true], 'a time that passed today');
  eq(plan({ due: '2026-12-27' })[3], true, 'a day behind them is late even when the flag was not sent');
  eq(plan({}), ['Payment 3 of 6 is ready to pay', '$200', 'Pay $200', false], 'no day, none invented');
  eq(row({ kind: 'pay', label: 'Launch Plan: Month 2 of 6', amountText: '$98', due: TODAY })[0], 'Payment 2 of 6 is due today', 'the count is read off the label when it is not sent');
  eq(row({ kind: 'pay', label: 'Deposit for the supervision site', amountText: '$150', due: '2026-12-20', pastDue: true }, { ...T, place: 'Legacy Therapy' }), ['Pay the $150 deposit', 'Legacy Therapy · Was due Sun, Dec 20', 'Pay $150', true], "Sharon's deposit, with the business in front");
  eq(row({ kind: 'pay', label: 'Deposit', amountText: '$150', due: '2026-12-30' }), ['Pay the $150 deposit', 'Due Wed', 'Pay $150', false], 'a deposit on its way');
  eq(row({ kind: 'pay', label: 'Cards deposit', amountText: '$25' }), ['Pay the $25 deposit', '', 'Pay $25', false], 'a deposit with no day has no line');
  eq(row({ kind: 'pay', label: 'Deposit', amountText: '$25' }, { ...T, place: 'Thomas Trucking' })[1], 'Thomas Trucking', 'the business stands alone when there is nothing to add');
  eq(row({ kind: 'pay', label: 'Final payment', amountText: '$250', due: '2026-12-31' }), ['Final payment is due Thu', '$250', 'Pay $250', false], 'an invoice by its own label');
  eq(row({ kind: 'pay', label: 'Setup fee', amountText: '$100', due: '2026-12-22', pastDue: true }), ['Setup fee is past due', '$100 · Was due Tue, Dec 22', 'Pay $100', true], 'and late');
  eq(row({ kind: 'pay', label: 'Extra round 1', amountText: '$35' })[0], 'Extra round 1 is ready to pay', 'an extra round');
  eq(row({ kind: 'pay', label: 'Business cards, 500', amountText: '$50', due: TODAY }), ['Pay for your business cards, 500', '$50 · Due today', 'Pay $50', false], 'something they bought is paid for, never "cards is due"');
  eq(row({ kind: 'pay', label: 'Stickers, 50 pack', amountText: '$45', due: '2026-12-20', pastDue: true }), ['Pay for your stickers, 50 pack', '$45 · Was due Sun, Dec 20', 'Pay $45', true], 'and late');
  eq(row({ kind: 'pay', label: 'September', amountText: '$100' })[0], 'Pay for September', 'a month keeps its capital');
  eq(row({ kind: 'pay', label: 'Pay the setup fee', amountText: '$100' })[0], 'Pay the setup fee', 'a label that already says it stands alone');
  for (const label of ['', 'Invoice']) eq(row({ kind: 'pay', label, amountText: '$80', due: TODAY })[0], 'Your invoice is due today', `${label ? 'the plain label Invoice' : 'no label'} is your invoice`);
  eq(row({ kind: 'pay', label: 'Balance' }), ['Balance is ready to pay', '', 'Pay', false], 'no amount sent, none said');
  eq(N.needWords({ kind: 'pay', label: 'Balance', due: '2026-12-30' }).title, 'Balance is due Wed, Dec 30', 'with no today the whole day is said');
  eq([N.payName({ label: 'Cards deposit' }), N.payName({ label: 'Month 3 of 6' }), N.payName({ label: 'Yours', n: 2, of: 4 }), N.payName({ label: 'Setup fee' }), N.payName({})], ['Deposit', 'Payment 3 of 6', 'Payment 2 of 4', 'Setup fee', 'Invoice'], 'what a payment is called on its own');
  const planned = (due, x) => N.payOwed({ plan: true, amountText: '$200', due, ...x }, TODAY);
  eq([planned('2027-01-28'), planned('2027-01-05'), planned('2027-01-04'), planned(TODAY), planned('2026-12-01'), planned('2027-01-28', { pastDue: true }), planned('')], [false, false, true, true, true, true, true], "a plan's next payment waits from seven days before its day, not from the moment the last one is paid");
  eq([N.payOwed({ amountText: '$150', due: '2027-03-01' }, TODAY), N.payOwed({ amountText: '$150', locked: true }, TODAY), N.payOwed({ locked: true }, TODAY), N.payOwed(null, TODAY)], [true, false, false, false], 'any other invoice waits once it is sent; a locked one is never spoken of');
}

console.log('13. What a row says: a form. Every title Rob has reads as English after the verb.');
{
  /* title: [in progress, not started] */
  const TITLES = {
    'Business questions': ['Finish your business questions', 'Start your business questions'],
    'Website change request': ['Finish your website change request', 'Start your website change request'],
    'Brand intake': ['Finish your brand intake', 'Start your brand intake'],
    'Content or post request': ['Finish your content or post request', 'Start your content or post request'],
    'Feedback on a design': ['Send me your feedback on a design', 'Send me your feedback on a design'],
    'Print order': ['Finish your print order', 'Start your print order'],
    'Photos and files needed': ['Send me your photos and files', 'Send me your photos and files'],
    Testimonials: ['Send me your testimonials', 'Send me your testimonials'],
    'Tell me about the trucks': ['Tell me about the trucks', 'Tell me about the trucks'],
    'What drivers say': ['Finish the questions about what drivers say', 'Answer the questions about what drivers say'],
    'Your brand': ['Finish the questions about your brand', 'Answer the questions about your brand'],
    'Logo files': ['Send me your logo files', 'Send me your logo files'],
    'Business Questions': ['Finish your business questions', 'Start your business questions'],
    'Your business questions': ['Finish your business questions', 'Start your business questions'],
    'Legacy Therapy questions': ['Finish your Legacy Therapy questions', 'Start your Legacy Therapy questions'],
    'SS Guns intake': ['Finish your SS Guns intake', 'Start your SS Guns intake'],
    'LLC and insurance forms': ['Finish your LLC and insurance forms', 'Start your LLC and insurance forms'],
    'Questions about your brand': ['Finish my questions about your brand', 'Answer my questions about your brand'],
    'About your business': ['Finish the questions about your business', 'Answer the questions about your business'],
    'The website': ['Finish the questions about the website', 'Answer the questions about the website'],
    'Details for your website': ['Finish the details for your website', 'Start the details for your website'],
    'Photos of your work': ['Send me photos of your work', 'Send me photos of your work'],
    'How you work': ['Finish the questions about how you work', 'Answer the questions about how you work'],
    'What do you haul?': ['What do you haul?', 'What do you haul?'],
    'Services page': ['Finish "Services page"', 'Start "Services page"'],
    'Untitled form': ['Finish your form', 'Start your form'],
    '': ['Finish your form', 'Start your form'],
  };
  for (const [label, [going, fresh]] of Object.entries(TITLES)) {
    eq([words({ kind: 'form', label, answered: 5, total: 12 }).title, words({ kind: 'form', label, answered: 0, total: 12 }).title], [going, fresh], `"${label}"`);
  }
  const missing = FORM_TEMPLATES.map(t => t.title).filter(t => !(t in TITLES));
  eq(missing, [], `every template's title is read above (${FORM_TEMPLATES.length} templates); a new one has to be added and read`);
  const biz = { kind: 'form', label: 'Business questions', total: 12, due: '2026-12-30' };
  eq(row({ ...biz, answered: 5 }), ['Finish your business questions', '5 of 12 answered · Due Wed', 'Continue', false], 'the picture: in progress');
  eq(row({ ...biz, answered: 0, estimateMin: 5 }), ['Start your business questions', '12 questions · About 5 min · Due Wed', 'Start', false], 'not started: how long it is, then when');
  eq(row({ ...biz, answered: 0, due: '' })[1], '12 questions', 'no time set and no day, neither said');
  eq(row({ kind: 'form', label: 'Your brand', total: 1 })[1], '1 question', 'one question');
  eq(row({ ...biz, answered: 5, due: '2026-12-22', pastDue: true }), ['Finish your business questions', '5 of 12 answered · Was due Tue, Dec 22', 'Continue', true], 'late keeps the count');
  eq(row({ ...biz, answered: 12 })[2], 'Continue', 'all answered and not sent yet is still theirs to finish');
  eq(row({ ...biz, answered: 5 }, { ...T, place: 'Legacy Therapy' })[1], 'Legacy Therapy · 5 of 12 answered · Due Wed', 'the business in front');
}

console.log('14. What a row says: an ask, posts, an approval, a task, the review.');
{
  eq(row({ kind: 'ask', label: 'What hours does dispatch answer the phone?', due: '2026-12-30' }), ['What hours does dispatch answer the phone?', 'Due Wed', 'Answer it', false], 'an ask is its own question');
  eq(row({ kind: 'ask', label: 'Do you want your MC number on the site?' }), ['Do you want your MC number on the site?', '', 'Answer it', false], 'with no day, no line');
  eq(row({ kind: 'posts', count: 3 }), ['Review 3 posts', 'Nothing goes out without your yes', 'Review 3 posts', false], 'three posts');
  eq(row({ kind: 'posts', count: 1 }), ['Review 1 post', 'Nothing goes out without your yes', 'Review it', false], 'one post');
  eq([row({ kind: 'putup', count: 1, due: TODAY }), row({ kind: 'putup', count: 2, due: TODAY })], [["Put up today's post", 'It takes 4 taps', 'Open it', false], ['Put up 2 posts today', 'Each one takes 4 taps', 'Open them', false]], 'a post to put up today, and two');
  eq(row({ kind: 'approval', label: 'Business card', why: 'Then I print it' }), ['Approve your business card', 'Then I print it', 'Take a look', false], 'an approval with its reason');
  eq(row({ kind: 'approval', label: 'Home page', why: 'Then I build it' }, { ...T, place: 'Legacy Therapy' }), ['Approve your home page', 'Legacy Therapy · Then I build it', 'Take a look', false], "Sharon's home page");
  eq(row({ kind: 'approval', label: 'Logo' }), ['Approve your logo', '', 'Take a look', false], 'no reason sent, none made up');
  const APPROVALS = { 'Business Card': 'your business card', 'Homepage hero, round two': 'your homepage hero, round two', 'the homepage': 'the homepage', 'Your business card': 'your business card', 'SS Guns logo': 'your SS Guns logo',
    'LLC paperwork': 'your LLC paperwork', 'SS Guns LLC Business Card': 'your SS Guns LLC Business Card', 'Legacy Therapy logo': 'your Legacy Therapy logo', 'NFC Card': 'your NFC card', 'Services page': 'your Services page',
    'Front of the flyer': 'the front of the flyer', 'Option B': 'option B', "Damian's card": "Damian's card", 'Home Depot sign': 'your Home Depot sign', 'Yard signs, 18 x 24': 'your yard signs, 18 x 24', 'Both logos': 'both logos' };
  for (const [label, want] of Object.entries(APPROVALS)) eq(words({ kind: 'approval', label }).title, `Approve ${want}`, `"${label}"`);
  eq([words({ kind: 'approval', label: 'Pick a logo' }).title, words({ kind: 'approval', label: '' }).title], ['Pick a logo', 'Approve what I made'], 'a label that says what to do stands alone; no label at all');
  eq(row({ kind: 'task', label: 'Send me your DOT number', due: '2026-12-22', pastDue: true, why: 'It goes at the bottom of your site.' }, { ...T, place: 'Thomas Trucking' }), ['Send me your DOT number', 'Thomas Trucking · Was due Tue, Dec 22', 'Open it', true], "Sharon's task: late comes before the reason");
  eq(row({ kind: 'task', label: 'Send me the photos from the shoot', why: 'To finish your Services page', due: '2027-01-06' }), ['Send me the photos from the shoot', 'To finish your Services page', 'Open it', false], 'a reason comes before the day');
  eq(row({ kind: 'task', label: 'Send me the photos from the shoot', due: '2026-12-30' })[1], 'Due Wed', 'else the day');
  eq(row({ kind: 'task', label: 'iPhone photos, please' })[0], 'iPhone photos, please', "a task is Rob's words untouched");
  eq(row({ kind: 'review', site: true, delivered: true }), ['How did I do?', 'Your site is live', 'Leave a review', false], 'the review, once their site is live');
  eq(row({ kind: 'review', delivered: true })[1], 'Your project is done', 'or their project is done');
  eq(row({ kind: 'review', due: '2026-12-01', pastDue: true }), ['How did I do?', '', 'Leave a review', false], 'it is never late');
  eq([N.needsLine(5), N.needsLine(1), N.needsLine(0), N.needsLine(undefined)], ['5 things need you.', '1 thing needs you.', "Here's where things stand.", "Here's where things stand."], 'the line under the greeting');
  eq([N.moreLine(4), N.moreLine(1), N.moreLine(0)], ['4 more things', '1 more thing', ''], 'the way into the rest');
  said.push(N.needsLine(5), N.needsLine(1), N.needsLine(0), N.moreLine(4), N.moreLine(1));
  let threw = ''; for (const bad of [null, undefined, {}, 'pay', { kind: 'pay', label: 7, amountText: 200, due: 20261228 }, { kind: 'form', answered: 'x', total: -1 }, { kind: 'posts' }, { kind: 'approval', label: null }]) { try { const w = words(bad); if (!w.title || !w.verb || /undefined|null|NaN/.test(Object.values(w).join(' '))) threw = JSON.stringify(bad); } catch (e) { threw = String(e); } }
  eq(threw, '', 'half an item still reads as a sentence, never "undefined"');
}

console.log("15. Posts: the counts the planner's own rule gives, and the week.");
{
  const p = (x) => ({ kind: 'post', status: 'review', date: '2026-12-30', time: '10:00', ...x });
  const posts = [p({ id: 1 }), p({ id: 2, date: '2027-02-02' }), p({ id: 3, date: '2026-12-01' }), p({ id: 4, kind: 'ad' }), p({ id: 5, deleted: true }), p({ id: 6, archived: true }), p({ id: 7, status: 'making' }),
    p({ id: 8, status: 'approved', date: '2026-12-28' }), p({ id: 9, status: 'approved', date: '2027-01-03' }), p({ id: 10, status: 'approved', date: '2027-01-04' }), p({ id: 11, status: 'approved', date: '2026-12-27' }),
    p({ id: 12, status: 'approved', kind: 'ad' }), p({ id: 13, status: 'approved', deleted: true }), p({ id: 14, status: 'approved', date: '2026-12-31', archived: true }), p({ id: 15, status: 'posted' }), p({ id: 16, status: 'approved', kind: undefined }), null];
  /* A week past its day a post still waiting leaves with everything else of it (N.STALE_DAYS). */
  const gone = [p({ id: 20, date: '2026-12-23' }), p({ id: 21, date: '2026-12-22' }), p({ id: 22, date: '' }), p({ id: 23, kind: 'ad', date: '2027-02-01', ad: { startDate: '2026-12-22' } }), p({ id: 24, kind: 'ad', date: '2026-01-01', ad: { startDate: '2027-01-05' } })];
  eq(gone.map(x => N.stillWaiting(x, '2026-12-30')), [true, false, true, false, true], 'seven days past its day it waits, eight it does not, one with no day waits, an ad goes by the day it starts');
  eq(gone.map(x => N.staleReview(x, '2026-12-30')), [false, true, false, true, false], 'and the other way round for what leaves');
  eq([N.staleReview(p({ status: 'approved', date: '2026-01-01' }), '2026-12-30'), N.staleReview(p({ status: 'making', date: '2026-01-01' }), '2026-12-30'), N.staleReview(null, '2026-12-30')], [false, false, false], 'only one still waiting for a yes can be stale');
  eq([N.postsWaiting(gone, '2026-12-30'), N.postsWaiting(gone, '2026-12-31'), N.postsWaiting(gone)], [3, 2, 5], 'the count goes by the day it is, and with no day given everything waits');
  const up = [p({ id: 30, status: 'approved' }), p({ id: 31, status: 'approved', date: '2026-12-31' }), p({ id: 32, status: 'approved', kind: 'ad' }), p({ id: 33, status: 'posted' }), p({ id: 34, status: 'approved', deleted: true }), p({ id: 35, status: 'approved', archived: true }), p({ id: 36 }), null];
  eq(N.postsToPutUp(up, '2026-12-30').map(x => x.id), [30], 'to put up today: approved, dated today, a post and not an ad, nothing deleted, archived or already up');
  eq([N.postsToPutUp(up, ''), N.postsToPutUp(null, '2026-12-30')], [[], []], 'no day or no posts, none');
  eq(N.postsWaiting(posts), 4, 'waiting: status review, any month, a day gone by and an ad included');
  eq(N.postsWaiting(posts), reviewQueue(posts.filter(x => x && !x.deleted && !x.archived)).length, 'exactly what the review queue holds, over what the planner door sends');
  const week = N.weekOf(TODAY);
  eq(week, { fromKey: '2026-12-28', toKey: '2027-01-03' }, 'the week is Monday to Sunday');
  eq([N.weekOf('2027-01-03'), N.weekOf('2026-12-31'), N.weekOf('nope')], [week, week, null], 'Sunday and Thursday are in the same one');
  eq(N.postsGoingOut(posts, week), 3, 'going out: approved, in the week with both ends, no ad, nothing deleted or archived');
  eq([N.postsGoingOut(posts), N.postsGoingOut(null, week), N.postsWaiting(null)], [0, 0, 0], 'no week or no posts, none');
}

console.log(`16. The greeting by the clock in their hand (${process.env.PORTAL_APP_ZONE}).`);
{
  const damian = { firstName: 'Damian', business: 'Northside Detailing' };
  const at = (h, m, d = 28) => new Date(2026, 11, d, h, m);
  const tokyo = process.env.PORTAL_APP_ZONE === 'Asia/Tokyo';
  eq(at(5, 0).toISOString(), tokyo ? '2026-12-27T20:00:00.000Z' : '2026-12-28T10:00:00.000Z', 'this run really is in its own zone');
  for (const [h, m, part] of [[4, 59, 'evening'], [5, 0, 'morning'], [11, 59, 'morning'], [12, 0, 'afternoon'], [16, 59, 'afternoon'], [17, 0, 'evening'], [23, 59, 'evening'], [0, 0, 'evening']]) {
    eq([L.partOfDay(at(h, m)), L.greetingOf(at(h, m), damian), L.greetingOf(at(h, m), {})], [part, `Good ${part}, Damian`, `Good ${part}`], `${h}:${String(m).padStart(2, '0')}`);
  }
  const one = new Date('2026-12-28T15:00:00Z');
  eq([L.greetingOf(one, damian), L.partKey(one)], tokyo ? ['Good evening, Damian', '2026-12-28 evening'] : ['Good morning, Damian', '2026-12-28 morning'], 'one moment, each clock its own greeting');
  eq([L.partOfDay(one.getTime()), L.partOfDay(one.toISOString())], [L.partOfDay(one), L.partOfDay(one)], 'a number or a stamp reads the same');
  eq([L.greetingOf(at(18, 0), { business: 'Sharp Co' }), L.greetingOf(at(18, 0), { firstName: '  ' }), L.greetingOf(at(18, 0), null)], ['Good evening, Sharp Co', 'Good evening', 'Good evening'], 'no first name, the business; neither, just the greeting');
  eq([L.greetingOf(at(8, 0), damian, 'Hey Sharon, big week'), L.greetingOf(at(8, 0), damian, '   ')], ['Hey Sharon, big week', 'Good morning, Damian'], 'what Rob typed wins, a blank does not');
  eq([L.partKey(at(16, 59)), L.partKey(at(17, 0)), L.partKey(at(23, 59)), L.partKey(at(0, 0, 29)), L.partKey(at(4, 59, 29)), L.partKey(at(5, 0, 29))],
    ['2026-12-28 afternoon', '2026-12-28 evening', '2026-12-28 evening', '2026-12-28 evening', '2026-12-28 evening', '2026-12-29 morning'], 'the evening that runs past midnight is one part');
  eq([L.partKey(new Date(2027, 0, 1, 2, 0)), L.partKey(new Date(2027, 2, 14, 1, 30)), L.partKey(new Date(2027, 2, 14, 4, 30))], ['2026-12-31 evening', '2027-03-13 evening', '2027-03-13 evening'], 'over the new year, and over the night the clocks change');
}

console.log('17. The small cards: three at most, no action in any, and nothing made up.');
{
  const NY = 'America/New_York';
  const now = Date.parse('2026-12-28T15:00:00Z'); // Monday 10:00 AM in New York
  const STAGES = ['kickoff', 'design', 'revisions', 'build', 'delivery', 'delivered'].map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) }));
  const progress = { name: 'Website', stage: 'revisions', stages: STAGES };
  const call = { at: '2026-12-31T20:00:00Z', end: '2026-12-31T20:30:00Z', join: 'https://meet.google.com/abc-defg-hij' };
  const pay = { label: 'Deposit for the supervision site', amountText: '$150', due: '2026-12-30', plan: false };
  const cards = (x) => { const c = L.homeCards({ now, zone: NY, ...x }); c.forEach(k => said.push(k.title, k.value, k.line)); return c; };
  const kinds = (x) => cards(x).map(c => c.kind).join(' ');
  eq(cards({ progress }), [{ id: 'project', kind: 'project', icon: 'Briefcase01', title: 'Project', value: 'Revisions', line: 'Step 3 of 6 · Website', segments: STAGES.map((s, i) => ({ id: s.id, state: i < 2 ? 'done' : i === 2 ? 'now' : 'next' })) }], 'the project alone');
  eq(cards({ call }), [{ id: 'call', kind: 'call', icon: 'PhoneCall01', title: 'Our call', value: 'Thu, 3:00 PM', line: 'Dec 31' }], 'the call alone');
  eq(cards({ posts: 3 }), [{ id: 'posts', kind: 'posts', icon: 'Calendar', title: 'Posts', value: '3 going out', line: 'This week' }], 'the posts alone');
  eq(cards({ pay }), [{ id: 'pay', kind: 'pay', icon: 'CreditCard01', title: 'Payments', value: '$150 due', line: 'Deposit' }], 'the payment alone');
  eq([cards({}), L.homeCards(), cards({ progress: null, call: null, pay: null, posts: 0 })], [[], [], []], 'nothing, no cards');
  eq(kinds({ progress, call, posts: 3, pay }), 'project call pay', 'all four true: three, and the posts are the one that goes');
  eq([kinds({ progress, call, posts: 3 }), kinds({ progress, posts: 3, pay }), kinds({ call, posts: 3, pay })], ['project call posts', 'project posts pay', 'call posts pay'], 'any three keep the one order');
  let most = 0; let acts = 0;
  for (let bits = 0; bits < 16; bits++) for (const nextKind of ['', 'pay', 'call', 'posts', 'form']) {
    const c = L.homeCards({ now, nextKind, progress: bits & 1 ? progress : null, call: bits & 2 ? call : null, posts: bits & 4 ? 2 : 0, pay: bits & 8 ? pay : null });
    most = Math.max(most, c.length); acts += c.filter(k => 'action' in k || 'verb' in k || 'url' in k || 'join' in k).length;
  }
  eq([most, acts], [3, 0], 'every mix of the four with every next thing: never over three, never an action');
  eq([kinds({ pay, nextKind: 'pay' }), kinds({ pay, nextKind: 'form' })], ['', 'pay'], 'a payment that is already the next thing is not said twice');
  eq([cards({ pay: { ...pay, due: '2026-12-20', pastDue: true } })[0].value, cards({ pay: { label: 'Month 3 of 6', amountText: '$200', due: '2026-12-30', plan: true } })[0].line], ['$150 past due', 'Payment 3 of 6'], 'late says so; a plan names its payment');
  eq([kinds({ pay: { ...pay, plan: true, due: '2027-01-28' } }), kinds({ pay: { locked: true } }), kinds({ pay: { locked: true, amountText: '$150' } })], ['', '', ''], "a plan's next month, and a card behind the PIN, are not owed here");
  eq([kinds({ progress: { ...progress, stage: 'delivered' } }), kinds({ progress: { ...progress, stage: 'nope' } }), kinds({ progress: { stage: 'design', stages: [] } })], ['', '', ''], 'a delivered project, or a stage the track does not have, is no step');
  eq(cards({ progress: { ...progress, name: 'Your project' } })[0].line, 'Step 3 of 6', 'a project with no name of its own is not named');
  const on = (iso, x) => L.homeCards({ now: Date.parse(iso), zone: NY, call, ...x }).map(c => c.value).join(' ');
  eq([on('2026-12-24T19:59:00Z'), on('2026-12-24T20:00:00Z')], ['', 'Thu, 3:00 PM'], 'the call shows from seven days before');
  eq([on('2026-12-31T19:49:59Z'), on('2026-12-31T19:50:00Z'), on('2026-12-31T21:30:00Z')], ['Today, 3:00 PM', '', ''], 'today says Today; ten minutes before it leaves for the next thing, and it does not come back');
  eq(kinds({ call, nextKind: 'call' }), '', 'nor while the call is the next thing');
  const west = L.homeCards({ now, call, zone: 'America/Los_Angeles' })[0];
  eq([west.value, west.line], ['Thu, 12:00 PM', 'Dec 31 · PST'], 'their own clock, named when it is not New York');

  const t = (iso) => Date.parse(iso);
  eq([L.callIsNext(call, t('2026-12-31T19:49:59Z')), L.callIsNext(call, t('2026-12-31T19:50:00Z')), L.callIsNext(call, t('2026-12-31T21:00:00Z')), L.callIsNext(call, t('2026-12-31T21:00:01Z')), L.callIsNext(null, now)], [false, true, true, false, false], 'the call is the next thing from ten minutes before to an hour after its start');
  const nextCall = (c, iso) => { const w = L.callNext(c, t(iso), { zone: NY }); if (w) said.push(w.title, w.line, w.verb); return w; };
  eq(nextCall(call, '2026-12-31T19:55:00Z'), { kind: 'call', title: 'Our call is at 3:00 PM', line: 'Google Meet · 30 min', verb: 'Join', join: call.join }, 'before it starts: when, and Join');
  eq(nextCall(call, '2026-12-31T20:05:00Z').title, 'Our call started at 3:00 PM', 'once it has started');
  eq(nextCall({ at: call.at, phoneCall: true }, '2026-12-31T19:55:00Z'), { kind: 'call', title: 'Our call is at 3:00 PM', line: "Phone call · I'll call you", verb: '', join: '' }, 'a phone call has nothing to join');
  eq([nextCall(call, '2026-12-31T12:00:00Z'), nextCall(call, '2026-12-31T22:00:00Z'), nextCall(null, '2026-12-31T20:00:00Z')], [null, null, null], 'and it is nothing at any other time');

  console.log('18. The welcome: one true line, and the pages they have.');
  const line = (x) => { const w = L.welcomeLine({ now, zone: NY, ...x }); said.push(w); return w; };
  const later = { at: '2026-12-28T20:00:00Z' };
  eq([line({ needs: 5, known: true }), line({ needs: 1, known: true, call: later }), line({ needs: [{}, {}], known: true })], ['5 things need you.', '1 thing needs you.', '2 things need you.'], 'what needs them, before any call');
  eq(line({ needs: 0, call: later, known: true }), 'Your call with me is today at 3:00 PM.', 'nothing waits and a call is today');
  eq([line({ needs: 0, call, known: true }), line({ needs: 0, known: true })], ["You're all caught up.", "You're all caught up."], 'a call on Thursday is not today; nothing at all');
  eq(line({ needs: 0, call: { at: '2026-12-28T13:30:00Z' }, known: true }), "You're all caught up.", 'a call that is over is not said');
  eq([line({}), line({ needs: 5 }), line({ call: later }), L.welcomeLine()], ['', '', '', ''], 'before the answer is in, nothing is said');
  eq([line({ known: true }), line({ known: true, needs: null }), line({ known: true, needs: NaN }), line({ known: true, needs: [] })], ['', '', '', "You're all caught up."], 'an answer with no count in it is not a clear list');
  eq(L.welcomeLine({ needs: 0, known: true, now: t('2026-12-29T04:00:00Z'), call: { at: '2026-12-29T14:00:00Z' }, zone: NY }), "You're all caught up.", 'tomorrow morning is not today, though it is the same day in UTC');
  const pages = (list) => { const w = L.pagesLine(list); said.push(w); return w; };
  eq([pages(L.pagesOfSteps(['code', 'switch', 'needs', 'task', 'find', 'message'])), pages(L.pagesOfSteps(['code', 'switch', 'approve', 'idea', 'find'])), pages(L.pagesOfSteps(undefined))],
    ['Your payments, files and anything I need from you are all here.', 'Your posts, payments, files and anything I need from you are all here.', 'Anything I need from you shows up here.'], 'two businesses open on All businesses, whose menu is Home alone: the welcome names what they have between them');
  eq(pages(['home', 'posts', 'project', 'money', 'files']), 'Your posts, payments, files and anything I need from you are all here.', "Damian's pages");
  eq(pages([{ id: 'home' }, { id: 'project' }, { id: 'money' }, { id: 'files' }]), 'Your payments, files and anything I need from you are all here.', "Sharon's");
  eq([pages(['files', 'posts']), pages(['home', 'project']), pages(['home']), pages(null)], ['Your posts, files and anything I need from you are all here.', 'Your project and anything I need from you are all here.', 'Anything I need from you shows up here.', 'Anything I need from you shows up here.'], 'only the pages they have');
}

console.log('19. Odd inputs: stamps, counts that cannot be, capitals, names with accents, labels that already say it.');
{
  const pay = (label, x) => row({ kind: 'pay', label, amountText: '$200', due: TODAY, ...x })[0];
  const form = (label) => words({ kind: 'form', label, answered: 5, total: 12 }).title;
  const appr = (label) => words({ kind: 'approval', label }).title;
  /* A form's or a task's day is stored as a moment. 11:59 PM in New York is the next day in UTC. */
  const due = (d) => row({ kind: 'task', label: 'Send me the logo', due: d })[1];
  eq([due('2026-12-29T04:59:00.000Z'), due('2026-12-29T05:00:00.000Z'), due('2026-12-28T23:59:00-05:00'), due('2026-12-29T14:00:00.000Z'), due('2026-12-29'), due('2026-12-29T09:00')], ['Due today', 'Due tomorrow', 'Due today', 'Due tomorrow', 'Due tomorrow', 'Due tomorrow'], 'a stamp is the day it is in New York, a day key is that day');
  eq([N.newYorkDay(Date.parse('2026-11-01T03:59:00Z')), N.newYorkDay(Date.parse('2026-11-02T04:59:00Z')), N.newYorkDay(Date.parse('2027-03-14T04:59:00Z')), N.newYorkDay(Date.parse('2027-03-15T04:00:00Z'))], ['2026-10-31', '2026-11-01', '2027-03-13', '2027-03-15'], 'midnight in New York on both clock change days');
  eq(row({ kind: 'form', label: 'Business questions', answered: 5, total: 12, due: '2026-12-31T02:00:00Z' }, { todayKey: '2026-12-29T01:00:00Z' })[1], '5 of 12 answered · Due Wed', 'today can be a stamp too');
  eq(N.orderNeeds([{ id: 'b', due: '2026-12-29' }, { id: 'a', due: '2026-12-29T04:00:00Z' }, { id: 'c', due: '2026-12-29T15:00:00Z', sentAt: '2026-12-01T00:00:00Z' }]).map(x => x.id).join(' '), 'a c b', 'and the order reads the same day the words do');
  eq([pay('Month 7 of 6'), pay('Month 0 of 6'), pay('Month 1 of 1'), pay('Website', { n: 7, of: 6 }), pay('Month 3 of 6', { n: 9, of: 6 }), pay('Payment 2/3')], ['Your payment is due today', 'Your payment is due today', 'Your payment is due today', 'Pay for your website', 'Payment 3 of 6 is due today', 'Payment 2 of 3 is due today'], 'never payment 7 of 6, and never 1 of 1');
  eq([pay('Balance after deposit'), pay('Final payment, less deposit'), pay('50% deposit'), pay('Deposit, rest at launch')], ['Balance after deposit is due today', 'Final payment, less deposit is due today', 'Pay the $200 deposit', 'Pay the $200 deposit'], 'the half after the deposit is not the deposit');
  eq([pay('Final'), pay('FINAL PAYMENT'), pay('Setup Fee.'), pay('Half up front'), pay('INV-1042'), pay('...')], ['Final payment is due today', 'Final payment is due today', 'Setup fee is due today', 'Half up front is due today', 'INV-1042 is due today', 'Your invoice is due today'], 'short and shouted labels');
  eq(row({ kind: 'pay', label: 'Final payment', amountText: '$1,198.50', pastDue: true }), ['Final payment is past due', '$1,198.50', 'Pay $1,198.50', true], 'cents stay; late with no day');
  eq([N.payOwed({ amountText: '$0' }, TODAY), N.payOwed({ amountText: '$0.00', pastDue: true }, TODAY), N.payOwed({ amountText: '$0.50' }, TODAY)], [false, false, true], 'nothing owed is not owed');
  eq([appr('BUSINESS CARD'), appr('NFC CARD'), appr("DAMIAN'S CARD"), appr('Three post templates'), appr('One page site'), appr("Men's hoodies")], ['Approve your business card', 'Approve your NFC card', "Approve DAMIAN'S card", 'Approve your three post templates', 'Approve your one page site', "Approve your men's hoodies"], 'capitals');
  eq([appr('Approve: logo'), appr('Approval: Homepage'), appr('For approval - flyer'), appr('Approve the logo'), appr('Is this right?'), appr('Check out page'), appr("Let's pick a logo"), appr("Here's the homepage")], ['Approve your logo', 'Approve your homepage', 'Approve your flyer', 'Approve the logo', 'Is this right?', 'Approve your check out page', "Let's pick a logo", 'Approve "Here\'s the homepage"'], 'a label that already says approve says it once');
  eq([appr("José's card"), appr('Zoë logo'), form('Élan Questions'), form("Zoë's questions"), form("Zoë's photos")], ["Approve José's card", 'Approve your Zoë logo', 'Finish your Élan questions', "Finish Zoë's questions", "Send me Zoë's photos"], 'names with accents, and nobody is "your Zoë\'s"');
  eq([form('BUSINESS QUESTIONS'), form('Business questions.'), form('Sign up form'), form('Sign up for the list'), form('Client Onboarding'), form('Quick questions')], ['Finish your business questions', 'Finish your business questions', 'Finish your sign up form', 'Sign up for the list', 'Finish your client onboarding', 'Finish your quick questions'], 'a form by its noun, whatever it opens with');
  eq([form('About your photos'), form('About your order'), form('How you want your logo'), form('What do you haul?')], ['Finish the questions about your photos', 'Finish the questions about your order', 'Finish the questions about how you want your logo', 'What do you haul?'], 'a subject is a subject, even when it ends on a thing they could send');
  eq([form('Need your logo'), form('I need your photos'), form('Photos needed by Friday'), form('I need a few things'), form('Hours'), form('DOT and MC numbers')], ['Send me your logo', 'Send me your photos', 'Send me your photos by Friday', 'Finish "I need a few things"', 'Send me your hours', 'Send me your DOT and MC numbers'], 'what I need from them');
  const long = `Tell me ${'more '.repeat(30)}about it`;
  eq([form(long), appr('x'.repeat(160))], [long, `Approve your ${'x'.repeat(160)}`], 'a long title is never cut here, the screen does that');
  eq(row({ kind: 'form', label: 'Business questions', answered: 3 }), ['Finish your business questions', '3 answered', 'Continue', false], 'started, with no total sent, is still started');
  eq(row({ kind: 'form', label: 'Business questions', answered: 13, total: 12 })[1], '12 of 12 answered', 'never 13 of 12');
  eq(row({ kind: 'review', due: '2026-12-20', pastDue: true }), ['How did I do?', '', 'Leave a review', false], 'the review ask is never late');
  eq([row({ kind: 'posts', count: 1 })[0], row({ kind: 'posts', count: 100 })[0], row({ kind: 'posts', count: 0 })[0]], ['Review 1 post', 'Review 100 posts', 'Review your posts'], 'one post, a hundred, none known');
  const live = Date.parse('2026-12-31T19:50:01Z'); // 9 minutes 59 seconds before
  const call = { at: '2026-12-31T20:00:00Z' };
  eq([L.callNext({ ...call, join: 'https://meet.google.com/a' }, live, { zone: 'America/New_York' }).verb, L.callNext({ ...call, join: 'javascript:alert(1)' }, live, { zone: 'America/New_York' }).join], ['Join', ''], 'Join only ever opens a real link');
  eq([L.homeCards({ now: live, posts: 100 }), L.homeCards({ now: live, posts: 2.5 }), L.homeCards({ now: live, posts: -1 }), L.homeCards({ now: live, posts: Infinity })].map(c => c.map(k => k.value).join()), ['100 going out', '2 going out', '', ''], 'a hundred posts, and counts that are not counts');
  eq(L.homeCards({ now: live, pay: { label: 'Balance', amountText: '$0' } }), [], 'no card for nothing owed');
}

console.log('20. What opens over Home: the icon and the path of each thing, the Done button, an approval, the Pay sheet, the tasks.');
{
  const { COPY } = await import(pathToFileURL(path.join(ROOT, 'src/shared/copy.js')).href);
  const { matchPortal } = await import(pathToFileURL(path.join(ROOT, 'src/clientapp/portal/routes.js')).href);
  const C = COPY.clientApp.now;
  const KINDS = ['pay', 'form', 'ask', 'posts', 'approval', 'task', 'review'];
  eq(KINDS.map(kind => L.needIcon({ kind })), ['CreditCard01', 'File06', 'MessageCircle01', 'Calendar', 'Image01', 'CheckCircle', 'Star01'], 'each kind has its icon');
  eq([L.needIcon({ kind: 'later' }), L.needIcon(null)], ['CheckCircle', 'CheckCircle'], 'anything else is a task');
  const item = (kind) => ({ kind, ref: 'r1', itemId: 't1' });
  eq(KINDS.map(k => L.needPath(item(k))), ['', '/forms/r1', '/ask/r1', '/posts/review', '/approve/r1', '/task/t1', '/review'], 'each opens on its own screen, a payment where they stand');
  eq(KINDS.map(k => L.needPath({ ...item(k), biz: 'b1' })), ['', '/b/b1/forms/r1', '/b/b1/ask/r1', '/b/b1/posts/review', '/b/b1/approve/r1', '/b/b1/task/t1', '/b/b1/review'], 'inside its business on All businesses');
  eq([L.needPath({ kind: 'approval' }), L.needPath({ kind: 'task', itemId: '../../you' }), L.needPath({ kind: 'form', ref: 'a/b' }), L.needPath({ kind: 'review', biz: 'b/../..' }), L.needPath(null)], ['/needs', '/needs', '/needs', '/review', '/needs'], 'an id a path cannot hold is the list, never a broken link');
  eq([L.needPath({ kind: 'putup', ref: '68a1b2c3d4e5f60718293a4b', biz: 'b1' }), L.needPath({ kind: 'putup' }), L.needPath({ kind: 'putup', ref: '../../you' }), matchPortal(L.needPath({ kind: 'putup', ref: '68a1b2c3d4e5f60718293a4b' })).screen, L.needIcon ? L.needIcon({ kind: 'putup' }) : 'Calendar'], ['/b/b1/posts/68a1b2c3d4e5f60718293a4b', '/posts', '/posts', 'post', 'Calendar'], 'a post to put up opens on that post, two or a bad id on Posts');
  eq(KINDS.filter(k => k !== 'pay').map(k => matchPortal(L.needPath({ ...item(k), ref: '68a1b2c3d4e5f60718293a4b' })).screen), ['form', 'ask', 'posts-review', 'approve', 'task', 'review'], "every path opens a screen the app's own table has");

  const next = (it) => { const v = L.nextVerb(it, words(it)); said.push(v); return v; };
  eq(next({ kind: 'pay', label: 'Payment 3 of 6', amountText: '$200', n: 3, of: 6, due: '2026-12-28' }), 'Next: pay $200', 'the Done button says the amount');
  eq([next({ kind: 'posts', count: 3 }), next({ kind: 'approval', label: 'Business card' }), next({ kind: 'form', label: 'Business questions', answered: 5, total: 12 })], ['Next: review 3 posts', 'Next: approve your business card', 'Next: finish your questions'], 'and what the next thing is, in the middle of a line');
  eq(next({ kind: 'form', label: 'Business questions', answered: 0, total: 12 }).startsWith('Next: ') && next({ kind: 'form', label: 'Business questions', answered: 0, total: 12 }) !== 'Next: finish your questions', true, 'questions not started are not finished');
  eq([next({ kind: 'ask', label: 'What do you haul?' }), next({ kind: 'review', delivered: true }), next({ kind: 'task', label: 'NFC card names' })], ['Next: answer my question', 'Next: leave a review', 'Next: NFC card names'], 'a question of mine is not repeated on a button, and a name keeps its capitals');
  eq(next({ kind: 'task', label: 'Send me every photo from the shoot on Saturday at the yard' }), 'Next: one more thing', 'a long one is never cut');

  const approval = (label) => { const t = words({ kind: 'approval', label }).title; const w = [L.approvalName(t), L.approveAsk(t)]; said.push(...w); return w; };
  eq(approval('Business card'), ['Your business card', 'Approve your business card?'], 'the picture has its name and the last question asks for a yes');
  eq([approval('The homepage'), approval('Pick a logo'), approval('')], [['The homepage', 'Approve the homepage?'], ['Pick a logo', 'Approve this one?'], ['What I made', 'Approve what I made?']], 'any label reads as English');

  const fed = (text) => { const w = L.feedWords({ id: 'x', text }); said.push(w); return w; };
  eq([fed('I sent Your business card for your OK.'), fed('You approved Home page design.'), fed('You approved Logo, final.'), fed('You asked for changes on The homepage.')], ['I sent your business card for your OK.', 'You approved your home page design.', 'You approved your logo, final.', 'You asked for changes on the homepage.'], 'Latest from me says a thing by the name its ask gives it');
  eq([fed('Payment received: $1,250.50.'), fed('I started Website.'), fed('I started Trucking site.'), fed('Your site is live.'), fed('Round 1 of changes is in.'), L.feedWords({}), L.feedWords(null)], ['I got your payment of $1,250.50. Thank you.', 'I started your website.', 'I started your Trucking site.', 'Your site is live.', 'Round 1 of changes is in.', '', ''], 'a payment gets a thank you, what I started is theirs, and any other line is said as it came');

  const doing = (p, r) => { const w = L.doingLine(p, r); said.push(w); return w; };
  eq(doing({ stage: 'revisions', line: 'Revisions, round 2' }, { used: 2, max: 2 }), "I'm on round 2 of your changes now.", 'caught up says the round I am on');
  eq(doing({ stage: 'revisions', stages: [{ id: 'revisions' }, { id: 'build' }] }, { used: 1, max: 2 }), "I'm on round 1 of your website changes now.", 'and says website when the project is one');
  eq([doing({ stage: 'revisions' }, { used: 0, max: 2 }), doing({ stage: 'revisions' }), doing({ stage: 'build', line: "I'm building it out" }), doing({ stage: 'delivered', line: 'Delivered' }), doing({ stage: 'odd', line: 'Odd' }), doing(null)], ['', '', "I'm building it out.", '', '', ''], 'a round not started, a project that is done and a stage I do not know say nothing');

  const pay = (x) => { const w = L.payLine(x, '2026-12-28'); said.push(w); return w; };
  const plan = { label: 'Payment 3 of 6', n: 3, of: 6 };
  eq([pay({ ...plan, due: '2026-12-28' }), pay({ ...plan, due: '2026-12-29' }), pay({ ...plan, due: '2026-12-30' })], ['Payment 3 of 6. Due today.', 'Payment 3 of 6. Due tomorrow.', 'Payment 3 of 6. Due Wed, Dec 30.'], 'the Pay sheet says which one and when');
  eq([pay({ label: 'Deposit', due: '2026-12-20' }), pay({ label: 'Deposit', due: '2026-12-28', pastDue: true }), pay({ label: 'Deposit', pastDue: true }), pay({ label: 'Deposit', due: '2026-12-30', pastDue: true })], ['Deposit. Was due Sun, Dec 20.', 'Deposit. Was due today.', 'Deposit. Past due.', 'Deposit. Due Wed, Dec 30.'], 'a day behind them is said whole, and the day decides');
  eq([pay({ label: 'Balance' }), pay({}), L.payLine(null), L.payLine({ label: 'Balance', due: '2026-12-30' })], ['Balance.', 'Invoice.', '', 'Balance. Due Wed, Dec 30.'], 'no day, no label, no payment, no today');
  eq([L.payLine({ ...plan, due: '2026-03-08' }, '2026-03-07'), L.payLine({ ...plan, due: '2026-11-02' }, '2026-11-01')], ['Payment 3 of 6. Due tomorrow.', 'Payment 3 of 6. Due tomorrow.'], 'a clock change moves no day');
  eq([L.paidLine({ n: 3, of: 6 }), L.paidLine({ n: 6, of: 6 }), L.paidLine({ n: 1, of: 1 }), L.paidLine({ n: 7, of: 6 }), L.paidLine({ label: 'Deposit' }), L.paidLine(null)], ["That's 3 of 6.", "That's all 6.", '', '', '', ''], 'Done after a payment counts a plan and nothing else');
  const after = { n: 4, of: 6, nextAmountText: '$200', nextDue: '2027-01-28' };
  const rows = (status, x = {}) => ({ rows: [{ label: 'Payment 2 of 6', due: '2026-11-28', status: 'paid' }, { label: 'Payment 3 of 6', due: '2026-12-28', status, ...x }] }); const third = { label: 'Payment 3 of 6', due: '2026-12-28' };
  eq([L.nowPaid(third, rows('paid')), L.nowPaid(third, rows('due')), L.nowPaid(third, rows('paid', { due: '2027-01-28' })), L.nowPaid({ due: '2026-12-28' }, rows('paid')), L.nowPaid(third, null), L.nowPaid(null, rows('paid'))], [true, false, false, false, false, false], 'a payment they went to make reads as paid by its own row, the same name and day, and by nothing else');
  eq([L.paidLine({ n: 3, of: 6 }, after), L.paidLine({ n: 2, of: 6 }, after), L.paidLine({ n: 3, of: 6 }, { ...after, nextDue: '' }), L.paidLine({ n: 6, of: 6 }, null)], ["That's 3 of 6. The next one is $200 on Thu, Jan 28.", "That's 2 of 6.", "That's 3 of 6.", "That's all 6."], 'and the next one only when it is the very next, with its day');

  /* A payment they went to pay reads as on its way until it lands: the same payment and no other. */
  const went = { label: 'Payment 3 of 6', amountText: '$200', due: '2026-12-28' };
  eq([L.payKey(went, 'a') === L.payKey({ ...went, methods: [] }, 'a'), L.payKey(went, 'a') === L.payKey({ ...went, biz: 'a' })], [true, true], 'the same payment from the Pay sheet, Needs you, Money and All businesses is one payment');
  eq([{ ...went, label: 'Payment 4 of 6' }, { ...went, due: '2027-01-28' }, { ...went, amountText: '$35' }].map(x => L.payKey(x, 'a') === L.payKey(went, 'a')).concat(L.payKey(went, 'b') === L.payKey(went, 'a')), [false, false, false, false], 'and another one, another day, another amount or another business is not');
  const day = 86400000; eq([0, 1, 2.9, 3, 30, -1].map(d => L.stillPaying(100 * day, (100 + d) * day)).concat(L.stillPaying(undefined, day), L.stillPaying('x', day)), [true, true, true, false, false, false, false, false], 'it is said for three days and no longer');

  const mine = [{ itemId: 'r1', text: 'Mine from Rob, open' }, { itemId: 'c1', text: 'Theirs, done', addedBy: 'client', done: true }, { itemId: 'r2', text: 'From Rob, done', done: true }, { itemId: 'c2', text: 'Theirs, open', addedBy: 'client' }];
  eq(L.ownTasks(mine, [{ kind: 'task', itemId: 'r1' }]).map(t => t.itemId), ['c2', 'c1', 'r2'], 'Your tasks: theirs first, the done ones last, never one that is in the list above');
  eq(L.ownTasks(mine, []).map(t => t.itemId), ['c2', 'r1', 'c1', 'r2'], 'one of mine the list above does not hold stays reachable');
  eq([L.ownTasks(null, null), L.ownTasks([null], undefined)], [[], []], 'nothing, no list');

  /* The words these screens type are read for the same faults, and none of them promises when I answer. */
  const typed = []; const fill = { artwork: ['Your card', 'Front'], tasksLeft: [2], ownLeft: [1], sendFiles: [true, true], about: ['Send photos'], gotIt: ['Dana'], paid: ['Dana'], asked: ['Thu, Dec 31 at 3:00 PM'], hintOf: [5, 1000], tooLong: [2] };
  for (const [k, v] of Object.entries(C)) typed.push(typeof v === 'function' ? v(...(fill[k] || [])) : v);
  said.push(...typed.map(x => (typeof x === 'string' ? x.replace(/ $/, '') : x))); // "About ...: " waits for what they type after it
  eq(typed.filter(x => /same day|within \d|in \d+ (minutes?|hours?|days?)\b|right away|get back to you/i.test(x)), [], 'no time I answer in is promised');
  eq([C.gotIt(''), C.paid('')], ['Got it. Thank you.', 'Paid. Thank you.'], 'no name, no comma');
}

console.log('21. The words they never see, in every sentence above.');
{
  const NEVER = /\b(modules?|blocks?|assets?|pending|submit\w*|simply|oops|please note|we|our team|rob needs|undefined|null|NaN)\b|\u2014|\u2013|\s{2,}|\s[.,]|· ·|^·|·$/i;
  const bad = [...new Set(said)].filter(x => typeof x !== 'string' || NEVER.test(x));
  eq(bad, [], `${new Set(said).size} sentences read`);
}

console.log('22. The screens themselves, run in node (scripts/hook-run.mjs): what a tap opens, what a card says, what may open by itself.');
{
  const UI = ['Avatar', 'Button', 'Card', 'Chip', 'EmptyState', 'ErrorState', 'Icon', 'IconButton', 'Input', 'Pill', 'ProgressBar', 'Sheet', 'SkeletonBlock', 'SkeletonText', 'Textarea', 'Toggle', 'ConfirmDialog', 'useToast', 'motionReduced', 'durationMs', 'iconFor', 'addIcons'];
  const F = await hooks({ root: ROOT,
    from: { 'src/clientapp/portal/NextThing.jsx': ['default as NextThing', 'useOpenNeed', 'StatusCards'], 'src/clientapp/portal/sheets.jsx': ['default as Sheets'], 'src/clientapp/portal/Files.jsx': ['default as Files'], 'src/clientapp/portal/Money.jsx': ['default as Money'],
      'src/clientapp/portal/You.jsx': ['default as You'], 'src/clientapp/portal/screens/Alerts.jsx': ['default as Alerts'], 'src/clientapp/forms/YourRequests.jsx': ['requestRows'], 'src/clientapp/memory.js': ['memo'] },
    stubs: { '/ui$': UI, '/parts$': ['usePortal', 'usePrimary', 'OverrideCtx', 'BizBadge', 'SegBar', 'bpStyle', 'Section', 'BigMoney', 'RowLink', 'TabEmpty', 'EmptyLine', 'PlayMark', 'copyText', 'PortalCtx', 'PrimaryCtx', 'useSpan', 'PartFailed', 'Part', 'Skel', 'PracticeLine', 'PracticeTag'], '/CallCard$': ['useCall', 'OpenTimes', 'useBooking'], '/usePings$': ['usePings'] } });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const dayOff = (n) => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
  const gone = []; let ctx = {};
  const portal = (x = {}) => { ctx = { api: '/api/portal', byId: {}, data: {}, client: {}, needs: [], go: (p) => gone.push(`go ${p}`), goApp: (p) => gone.push(`app ${p}`), openSheet: (k, o) => gone.push([k, o]), reload: () => {}, toast: {}, setTitle: () => {}, ...x }; gone.length = 0; };
  globalThis.document ??= { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  let clockWas = Date.now(); let pings = { on: false, supported: true };
  globalThis.__stub = { usePortal: () => ctx, useCall: () => ({ meet: null, now: clockWas }), usePings: () => pings };
  const nodes = (n, out = []) => { if (Array.isArray(n)) n.forEach(x => nodes(x, out)); else if (n && typeof n === 'object') { out.push(n); if (n.props) Object.values(n.props).forEach(v => { if (v && typeof v === 'object' && (Array.isArray(v) || 'props' in v)) nodes(v, out); }); } return out; };
  const words = (n) => (Array.isArray(n) ? n.map(words).join('') : n && typeof n === 'object' ? words(n.props?.children) : n === null || n === undefined || typeof n === 'boolean' ? '' : String(n));
  const draw = (C, props = {}) => { const h = F.run(() => C(props)); const out = nodes(h.out); h.unmount(); return { out, words: words(h.out), at: (k, v) => out.find(n => n.props && (v === undefined ? k in n.props : n.props[k] === v)) }; };

  /* A plan with an extra round past due: the list says $75, the pay card says $200. */
  const extra = { kind: 'pay', label: 'Extra revision round', amountText: '$75', due: dayOff(-5), pastDue: true, methods: [{ id: 'card', url: 'https://buy.stripe.com/x' }] };
  const planPay = { label: 'Payment 2 of 3', amountText: '$200', due: dayOff(14), pastDue: false, plan: true, n: 2, of: 3, methods: [] };
  portal({ needs: [extra], byId: { pay: planPay } });
  draw(F.NextThing, { items: [extra] }).at('data-action', 'pay').props.onClick();
  eq(gone.map(([k, o]) => [k, o?.invoice?.label, o?.invoice?.amountText, o?.invoice?.methods?.length, o?.invoice?.pastDue]), [['pay', 'Extra revision round', '$75', 1, true]], 'Pay $75 opens the sheet on that $75, with its own ways to pay');
  portal({ needs: [{ kind: 'task', label: 'Send photos', due: dayOff(-9), pastDue: true }, extra], byId: { pay: planPay } });
  const st = draw(F.StatusCards); ok(/\$75 past due/.test(st.words) && /Extra revision round/.test(st.words), `and with an overdue task leading, the Payments card says it too (${st.words})`);
  portal({ needs: [], byId: { pay: { ...planPay, due: dayOff(3) } } });
  ok(/\$200 due/.test(draw(F.StatusCards).words), 'with no payment on the list it is still the pay card');

  /* The app left open overnight: with no call booked its clock stands still at the day it was opened. */
  clockWas = Date.now() - 864e5; const dep = { kind: 'pay', label: 'Deposit', amountText: '$150', due: today, pastDue: false, methods: [] };
  portal({ needs: [dep] }); const big = draw(F.NextThing, { items: [dep] }).words;
  ok(/Due today/.test(big) && !/tomorrow/i.test(big), `the day after, the big card says today's day (${big})`);
  portal({ needs: [], byId: { pay: { ...planPay, due: dayOff(-1), pastDue: false } } });
  ok(/\$200 past due/.test(draw(F.StatusCards).words), 'and so do the small ones');
  clockWas = Date.now();

  /* A card payment lands while Message Rob is open over Home. */
  const lands = (sheet, screen = 'home') => {
    const d1 = {}; portal({ door: d1, screen, client: { firstName: 'Dana' } });
    F.memo('paid').clear(); F.memo('paid').set('tried', { api: '/api/portal', door: d1, at: Date.now(), pay: { label: 'Deposit' } });
    let closed = 0; const onClose = () => { closed += 1; };
    const pay = nodes(F.run(() => F.Sheets({ sheet, onClose })).out).find(n => n.props && 'invoice' in n.props);
    const h = F.run(() => pay.type(pay.props)); ctx = { ...ctx, door: { paid: true } }; h.render();
    const r = [closed, gone.join(), F.memo('paid').has('done'), F.memo('paid').has('tried')]; h.unmount(); return r;
  };
  eq(lands(null), [1, 'go /needs', true, false], 'paid, on Home with nothing open: Done opens');
  eq(lands({ kind: 'pay' }), [1, 'go /needs', true, false], 'and at the Pay sheet');
  eq([lands({ kind: 'message' }), lands({ kind: 'task' }), lands(null, 'ask')], [[0, '', false, false], [0, '', false, false], [0, '', false, false]], 'never over Message Rob, Add a task or a question they are answering: nothing closes and they stay where they are');

  /* Files: a logo paid in June, a website that is not. */
  const two = { unlocked: false, line: 'x', drive: 'https://drive.google.com/logo', groups: [{ group: 'files', unlocked: false, items: [{ label: 'Website login' }] }, { group: 'files', unlocked: true, items: [{ label: 'Logo pack', url: 'https://x.example/logo.zip' }] }] };
  eq(L.fileGroups(two).map(x => [x.open, x.items.map(i => [i.label, i.href])]), [[false, [['Website login', '']]], [true, [['Logo pack', 'https://x.example/logo.zip']]]], 'a project paid already keeps its links while another one is locked');
  eq(L.fileGroups({ unlocked: true, groups: [{ group: 'logo', items: [{ label: 'A', url: 'https://x.example/a' }, { label: 'B', url: 'javascript:alert(1)' }] }] }).map(x => [x.open, x.items.map(i => i.href)]), [[true, ['https://x.example/a', '']]], 'a group that does not say goes by the card, and a link is checked again');
  eq([L.fileGroups({ unlocked: false, groups: [{ group: 'logo', items: [{ label: 'A', url: 'https://x.example/a' }] }] })[0].items[0].href, L.fileGroups(null), L.fileGroups({ groups: [null] })], ['', [], []], 'a locked one shows no link even if one came, and nothing is no groups');
  portal({ byId: { files: two, pay: { amountText: '$750' } } });
  const f = draw(F.Files); const rows = f.out.filter(n => n.props?.row).map(n => n.props.row);
  ok(!!f.at('data-files-locked') && rows.some(r => r.title === 'Logo pack' && r.ready && !r.locked) && rows.some(r => r.title === 'Website login' && r.locked) && f.at('href', two.drive), 'so the page has the locked card, the logo pack to open, a dimmed website file and the Drive folder');
  eq(new Set(rows.filter(r => r.kind === 'file').map(r => r.key)).size, 2, 'and two projects with the same folder keep their rows apart');
  const spot = (x, k, v) => x.out.findIndex(n => n.props && (v === undefined ? k in n.props : n.props[k] === v)); const firstRow = (x) => x.out.slice(spot(x, 'data-section', 'newest')).find(n => n.props?.row)?.props.row.title;
  ok(spot(f, 'data-section', 'newest') >= 0 && spot(f, 'data-section', 'newest') < spot(f, 'data-files-locked') && spot(f, 'data-files-locked') < spot(f, 'data-section', 'folders') && firstRow(f) === 'Logo pack', 'the logo is the first row on the page, then the locked card, then the folders: nothing is above it');
  /* One payment is not the whole project: the locked card says what is left in all, and nothing once nothing is. */
  const left = (paid, line) => { portal({ byId: { files: two, pay: { amountText: '$200' }, invoices: { paid, total: 1280, line } } }); const p = draw(F.Files).out.find(n => n.props?.['data-amount'] === 'left'); return p ? p.props.children : ''; };
  eq([left(480, '$800 left, due before launch.'), left(1280, 'Paid in full. Thank you!')], ['$800 left, due before launch.', ''], 'and says what is left in all beside Pay $200, only while something is');
  const docs = [1, 2, 3].map(n => ({ id: `d${n}`, label: `Paper ${n}`, url: `https://x.example/${n}.pdf`, kind: 'pdf', addedAt: dayOff(-n) }));
  portal({ byId: { files: two, documents: { items: docs } } });
  const led = draw(F.Files); eq([firstRow(led), led.words.includes('Newest')], ['Logo pack', true], 'and it leads three papers with newer days');
  portal({ byId: { files: two, brand_kit: { logoUrl: 'https://x.example/mark.png', colors: [], fonts: [] } } });
  eq(firstRow(draw(F.Files)), 'Your logo', 'the logo I uploaded goes before a file that says logo');
  portal({ byId: { files: { ...two, groups: [two.groups[0]] }, pay: { amountText: '$750' } } });
  const shut = draw(F.Files); ok(shut.at('data-files-locked') && !shut.at('data-section', 'newest') && spot(shut, 'data-files-locked') < spot(shut, 'data-section', 'folders'), 'with nothing ready to open the locked card is the first thing there');

  /* Posts with my Notifications card off: the three switches are nowhere else. */
  eq([L.hasAlerts({ planner: {} }), L.hasAlerts({ notifications: {} }), L.hasAlerts({}, true), L.hasAlerts({}), L.hasAlerts(null)], [true, true, true, false, false], 'Alerts is theirs with pings or with Posts, and on All businesses');
  eq([L.tellsWhen(false, null), L.tellsWhen(false, { devices: 0 }), L.tellsWhen(false, { devices: 2 }), L.tellsWhen(true, { devices: 0 }), L.tellsWhen(false, null, true)], [true, false, true, true, false], 'Tell me when shows once a phone gets pings, or when nothing says how many do');
  portal({ byId: { planner: { url: 'x' } }, data: {}, bizId: 'b1' });
  const al = draw(F.Alerts); ok(al.at('data-page', 'alerts') && al.at('biz', 'b1'), 'the screen opens with its switches for that business');
  ok(draw(F.You).at('id', 'alerts'), 'and You has its row');
  portal({}); ok(!draw(F.Alerts).at('data-page', 'alerts') && !draw(F.You).at('id', 'alerts'), 'with neither, no row and no switches');

  /* A plan I paused for them is theirs still. */
  const RET = { mode: 'paused', name: 'Site Care' };
  eq([L.monthlyOf(RET, true), L.monthlyOf({ mode: 'active' }, true).offer, L.monthlyOf({ mode: 'offer', name: 'Site Care' }, true).offer, L.monthlyOf(null, true).offer, L.monthlyOf(null).offer, L.monthlyOf({ mode: 'active', locked: true }).active], [{ active: null, paused: RET, offer: false }, false, true, true, false, null], 'one at a time: theirs, paused, or what I can offer');
  portal({ byId: { retainer: RET, home: { delivered: true } } });
  const mo = draw(F.Money); ok(/Site Care is paused\./.test(mo.words) && !mo.at('data-section', 'after') && !mo.out.some(n => Array.isArray(n.props?.plans)), 'Payments says Site Care is paused and does not offer it again');
  portal({ byId: { home: { delivered: true } } }); ok(draw(F.Money).at('data-section', 'after'), 'a delivered client with no plan still sees After launch');
  /* Work they sent back stands beside their other requests, so it says I have it like they do; an old one says nothing it does not know. */
  const now = Date.parse('2026-12-28T12:00:00Z'); const back = (days) => F.requestRows({ approvals: [{ id: 'a', label: 'Business card', status: 'changes', said: 'Bigger number', at: new Date(now - days * 864e5).toISOString() }], now });
  eq([back(1).open.map(r => r.pill), back(20).done.map(r => r.pill)], [['I have it'], ['']], 'an approval they sent back carries I have it for two weeks');
  eq([F.requestRows({ approvals: [{ id: 'a', label: 'Home', status: 'changes', said: 'Softer, like lavender?', at: new Date(now).toISOString() }], now }).open[0].line], ['You asked for changes: Softer, like lavender? Dec 28'], 'and their own question mark ends it, with no comma after');
  /* One change asked for on their site is a line on their record and a request of mine: they see it once. */
  const at = new Date(now).toISOString(); const site = [{ id: 'sc1', text: 'Make the blue darker', at, image: false, done: false }, { id: 'sc0', text: 'An older one', at, image: true, done: true }];
  const mine = (o = {}) => ({ id: 'r1', responseId: 'x', formTitle: 'Ask for a change', title: 'Make the blue darker', page: '', files: [], status: 'new', createdAt: at, updatedAt: at, ...o });
  const both = F.requestRows({ requests: [mine()], siteChanges: site, now });
  eq([both.open.map(r => [r.title, r.line, r.pill, r.kind]), both.done.map(r => r.title)], [[['Make the blue darker', 'Your website, Dec 28', 'I have it', 'form']], ['An older one']], 'a change on their site is one row, in its own words, and one with no request of mine still shows');
  eq(F.requestRows({ requests: [mine({ status: 'need_info', question: 'Which blue?' })], siteChanges: site, now }).open.map(r => [r.status, r.question]), [['need_info', 'Which blue?']], 'and my question about it is on that row');
  eq(F.requestRows({ requests: [], siteChanges: site, now }).open.map(r => r.line), ['Your website, Dec 28'], 'when my requests could not be read, their own line stands');
  eq(F.requestRows({ requests: [mine({ formTitle: 'Your feedback' })], siteChanges: site, now }).open.length, 2, 'the same words sent through a form are another ask');
  ok(/formTitle: 'Ask for a change'/.test(fs.readFileSync(path.join(ROOT, 'api/_lib/forms.js'), 'utf8')), 'the door names a site change the way the page looks for it');
  delete globalThis.__stub;
}

console.log('23. My preview plays the welcome: morning, afternoon, evening, first time (SPEC section 11).');
{
  const had = ['window', 'document', 'localStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const heard = new Map(); const kept = []; const els = { '.vz-wel-h': { textContent: '' }, '.vz-wel-l': { textContent: 'old' } }; const anim = { animationName: 'vz-up', currentTime: 100 }; let still = false;
  const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  set('document', { documentElement: { dataset: {} }, querySelector: (q) => els[q] || null, getAnimations: () => [anim] });
  const O = await import(pathToFileURL(path.join(ROOT, 'src/clientapp/open.js')).href);
  eq(['morning', 'evening', 'first', 'night', '', null, 'toString', ['morning']].map(O.cleanPlay), ['morning', 'evening', 'first', '', '', '', '', 'morning'], 'the four there are and nothing else');
  const now = new Date(2026, 11, 28, 3, 20); const said = (p) => L.greetingOf(O.playedAt(p, now), { firstName: 'Damian' });
  eq([said('morning'), said('afternoon'), said('evening')], ['Good morning, Damian', 'Good afternoon, Damian', 'Good evening, Damian'], 'each says its own hello, whatever the hour is where I sit');
  eq([O.playedAt('', now).getTime(), O.playedAt('first', now).getTime(), O.playedAt('evening', now).getDate(), now.getHours()], [now.getTime(), now.getTime(), 28, 3], 'with none picked it is now, and nothing moves the clock it was given');

  /* The one I pick runs on my own address, where the page's first script does not: a tap ends it and its end takes it away. */
  const fire = (n, e = {}) => [...(heard.get(n) || [])].forEach(f => f(e));
  set('localStorage', { getItem: () => null, setItem: (k) => kept.push(k), removeItem() {} });
  const events = { addEventListener: (n, f) => heard.set(n, [...(heard.get(n) || []), f]), removeEventListener: (n, f) => heard.set(n, (heard.get(n) || []).filter(x => x !== f)) };
  set('window', { ...events, matchMedia: () => ({ matches: still }), location: { origin: 'https://x', host: 'x', hostname: 'x', pathname: '/preview/portal/a1', search: '' }, history: { state: null, replaceState: (...x) => kept.push(x[2]) } });
  still = true; O.welcome.show('Good evening, Damian'); ok(!O.welcome.on(), 'nothing plays with Reduce motion, as on their phone');
  still = false; O.welcome.show('Good evening, Damian'); O.welcome.say({ line: '5 things need you.' });
  eq([O.welcome.on(), els['.vz-wel-h'].textContent, els['.vz-wel-l'].textContent, kept.length], [true, 'Good evening, Damian', '5 things need you.', 0], 'it is up with its words, and this device keeps nothing of it');
  fire('pointerdown'); ok(anim.currentTime === 1200, 'a tap sends it up');
  fire('animationend', { animationName: 'pa-rise' }); const mid = O.welcome.on(); fire('animationend', { animationName: 'vz-up' });
  ok(mid && !O.welcome.on() && [...heard.values()].every(l => !l.length), 'its end takes it away with everything that listened for it');

  /* The control in the bar. */
  const UI = ['uiStyles', 'Button', 'ErrorState', 'SegmentedControl', 'Select', 'SkeletonBlock'];
  const V = await hooks({ root: ROOT, from: { 'src/clientapp/PreviewFrame.jsx': ['default as Frame'] }, stubs: { '/ui$': UI, '/previewApi$': ['BUILD', 'previewGet'] } });
  let asked = 0; const acct = { client: { firstName: 'Sharon' }, account: { businesses: [{ id: 'b1', look: { short: 'Legacy' } }, { id: 'b2', look: { short: 'Trucking' } }] }, main: {} };
  globalThis.__stub = { previewGet: async () => { asked += 1; return { ok: true, status: 200, data: acct }; } };
  const wait = () => new Promise(r => { setTimeout(r, 5); });
  const all = (n, out = []) => { if (Array.isArray(n)) n.forEach(x => all(x, out)); else if (n && typeof n === 'object' && 'props' in n) { out.push(n); Object.values(n.props || {}).forEach(v => { if (v && typeof v === 'object') all(v, out); }); } return out; };
  const h = V.run(() => V.Frame({ id: 'a1', pathBiz: 'b2', pathTab: '/project' })); await wait();
  const at = (k, v) => all(h.out).find(n => n.props?.[k] === v)?.props; const src = () => at('data-preview-iframe', '').src;
  const w = at('data-control', 'welcome');
  eq([w?.label, w?.value, (w?.options || []).map(o => o.label)], ['Welcome', '', ['Morning', 'Afternoon', 'Evening', 'First time']], 'one control, with the four');
  const first = src(); const urls = [];
  for (const v of ['evening', 'evening', 'first', 'nope']) { at('data-control', 'welcome').onChange({ target: { value: v } }); await wait(); urls.push(src(), at('data-control', 'welcome').value); }
  eq([first, ...urls], ['/preview/portal/a1/b/b2/project?bare=1', '/preview/portal/a1?bare=1&play=evening', '', '/preview/portal/a1?bare=1&play=evening', '', '/preview/portal/a1?bare=1&play=first', '', '/preview/portal/a1?bare=1&play=first', ''], "each opens the app's own Home with that welcome, the same one again too, and nothing else plays");
  ok(!kept.some(u => /play=/.test(u)), "it is never in my own page's address, so a reload of it plays nothing");
  at('data-control', 'reload').onClick(); await wait(); ok(src() === '/preview/portal/a1?bare=1' && asked > 0, 'Reload is only a reload'); h.unmount();
  delete globalThis.__stub; had.forEach(([k, d]) => { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });

  const app = fs.readFileSync(path.join(ROOT, 'src/clientapp/portal/PortalApp.jsx'), 'utf8'); const pv = fs.readFileSync(path.join(ROOT, 'src/clientapp/Preview.jsx'), 'utf8');
  ok(/readOnly play=\{PLAY_DOC\}/.test(pv) && /const due = readOnly && !played/.test(app) && /firstTime = \(readOnly \? play === 'first' && !tour\.met : notWelcomed\)/.test(app) && /if \(!readOnly\) welcome\.mark/.test(app), "her app takes it in the preview alone, once a page, and never marks this device as welcomed");
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
