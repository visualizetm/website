#!/usr/bin/env node
/* The portal app's pure half (portal revamp): src/lib/portalApp.js. Every module lands on one tab by the decision rule and none
 * is dropped; Next up holds what waits on the client and nothing else; the project bar; the change sheet's areas and its
 * round line; the contact links checked again; the small labels; and (portal asks) the stage panel's line and date from that
 * stage alone (never another stage's date, never today) and the side menu's kept choice (readSide and writeSide).
 *   node scripts/portal-app-test.mjs */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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
eq(L.changeAreas({ progress: { site: { url: 'https://x.example' } } }).map(a => `${a.id}:${a.via || ''}`), ['website:message', 'else:'], 'a live site without Site Care asks as a message');
eq(L.roundLine({ used: 1, max: 2 }), 'This starts round 2 of 2.', 'the round line');
eq(L.roundLine({ used: 2, max: 2 }), '', 'no rounds left, no line');
eq(L.roundLine(null), '', 'no revisions card, no line');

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

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
