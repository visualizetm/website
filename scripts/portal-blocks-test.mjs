#!/usr/bin/env node
/* The portal builder's blocks (portal builder job, milestone 1): src/shared/portalBlocks.js and its mirror. The mirror byte for
 * byte; every cap; every link through the caller's safeUrl and a picture only on the studio's cloud; an unknown type, an unknown
 * action and a Main portal block on a business dropped; defaultLayout equal to today's four tabs for each template; the share
 * flag on a task kept on both sides.
 *   node scripts/portal-blocks-test.mjs        (PORTAL_BLOCKS_ROOT=<copy> runs it against a copy, the guard proof's way) */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const ROOT = process.env.PORTAL_BLOCKS_ROOT ? path.resolve(process.env.PORTAL_BLOCKS_ROOT) : path.resolve(new URL('..', import.meta.url).pathname);
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const B = await load('api/_lib/portalBlocks.js');
const S = await load('src/shared/portalBlocks.js');
const { PORTAL_MODULES, PORTAL_TEMPLATES, PORTAL_MODULE_IDS } = await load('src/shared/portalModules.js');
const { PORTAL_TABS, CARD_TAB } = await load('src/lib/portalApp.js');
const { safeUrl } = await load('api/_lib/url.js');
const TR = await load('src/shared/taskRules.js');
const TRA = await load('api/_lib/taskRules.js');

let fails = 0, passes = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else { passes++; console.log('ok  ', m); } };
const eq = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), `${m} (${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(want) ? '' : `, wanted ${JSON.stringify(want)}`})`);
const CLOUD = 'https://res.cloudinary.com/visualize/';
const check = { url: (v) => safeUrl(v, 600), file: (v) => { const u = safeUrl(v, 600); return u.startsWith(CLOUD) ? u : ''; } };
const lay = (blocks, kind = 'business') => B.sanitizeLayout({ tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks }] }, { kind, check });
const one = (b, kind) => lay([b], kind)?.tabs[0].blocks[0] || null;

console.log('1. The mirror and the shape.');
ok(fs.readFileSync(path.join(ROOT, 'src/shared/portalBlocks.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'api/_lib/portalBlocks.js'), 'utf8'), 'api/_lib/portalBlocks.js mirrors src/shared/portalBlocks.js byte for byte');
const K = await load('src/shared/portalCards.js');
ok(fs.readFileSync(path.join(ROOT, 'src/shared/portalCards.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'api/_lib/portalCards.js'), 'utf8'), 'api/_lib/portalCards.js mirrors src/shared/portalCards.js byte for byte');
for (const n of ['CARD_TAB', 'CARD_TIP', 'TAB_ICON_GLYPH', 'tipKeyOf']) ok(K[n] !== undefined && S[n] === K[n], `portalBlocks.js hands on ${n} from portalCards.js, the one copy`);
eq(K.layoutTabs({ tabs: [{ id: 'a', name: 'Home', icon: 'home' }, { id: 'b', name: 'Shoots', icon: 'nope' }] }), [{ id: 'a', label: 'Home', icon: 'Home02', path: '/' }, { id: 'b', label: 'Shoots', icon: 'Home02', path: '/t/b' }], "a layout as the app's pages: the first at the root, an icon nobody has is the house");
eq(K.layoutTabs(null), [], 'no layout has no pages of its own');
eq(Object.keys(one({ type: 'heading', title: 'Hi', extra: 'x', html: '<b>' })), ['id', 'type', 'title', 'text', 'label', 'action', 'url', 'ref'], 'a block is always the one shape; a key the whitelist does not know is not kept');
eq(B.TAB_ICONS, ['home', 'tasks', 'money', 'files', 'calls', 'project', 'star'], 'seven tab icons');
for (const i of B.TAB_ICONS) ok(typeof B.TAB_ICON_GLYPH[i] === 'string', `${i} draws a glyph`);
eq(S.CARD_TAB, CARD_TAB, 'the app reads the same card map (src/lib/portalApp.js re-exports it)');

console.log('2. The caps.');
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const big = B.sanitizeLayout({ tabs: many(6, i => ({ id: `t${i}`, name: 'N'.repeat(40), icon: 'home', blocks: many(45, j => ({ type: 'text', text: `x${j}` })) })) }, { check });
eq(big.tabs.length, 4, 'at most four tabs');
eq(big.tabs.map(t => t.blocks.length), [30, 30, 30, 30], 'at most thirty blocks a tab');
eq(big.tabs[0].name.length, 20, 'a tab name is cut at 20');
const capped = one({ type: 'button', action: 'message', title: 'T'.repeat(200), text: 'W'.repeat(900), label: 'L'.repeat(90) });
eq([capped.title.length, capped.text.length, capped.label.length], [80, 400, 40], 'title 80, words 400, button words 40');
eq(one({ type: 'text', text: '<script>alert(1)</script>Hello' }).text, 'alert(1)Hello', 'tags are stripped from words');
eq(B.sanitizeLayout({ tabs: [] }, { check }), null, 'no tab is no layout');
eq(B.sanitizeLayout({ tabs: [{ id: 'a', blocks: [] }, { id: 'a', blocks: [] }] }, { check }).tabs.map(t => t.id), ['a', 'a-2'], 'tab ids are unique');
eq(lay([{ id: 'x', type: 'divider' }, { id: 'x', type: 'divider' }]).tabs[0].blocks.map(b => b.id), ['x', 'x-2'], 'block ids are unique');
eq(B.sanitizeLayout({ tabs: [{ icon: 'rocket', name: '' }] }, { check }).tabs[0], { id: 't1', name: 'Home', icon: 'home', blocks: [] }, 'an unknown icon is home, an empty name is Home, a missing id is made');

console.log('3. Links through safeUrl, pictures on the studio cloud.');
eq(one({ type: 'button', action: 'link', url: 'javascript:alert(1)' }), null, 'a javascript: link drops the link button');
eq(one({ type: 'button', action: 'link', url: 'https://example.com/a' }).url, 'https://example.com/a', 'a https link stays');
eq(one({ type: 'button', action: 'link', url: '' }), null, 'a link button with no link is dropped');
eq(one({ type: 'button', action: 'calendly', url: 'javascript:x' }).url, '', 'a bad Calendly link is cleared (it falls back to the one in Settings)');
eq(one({ type: 'button', action: 'calendly' }).label, 'Book a call', 'a button with no words gets its action\'s word');
eq(one({ type: 'picture', url: 'https://evil.example/a.png' }), null, 'a picture off the studio cloud is dropped');
eq(one({ type: 'picture', url: `${CLOUD}image/upload/a.png`, title: 'Truck' }).url, `${CLOUD}image/upload/a.png`, 'a picture on the cloud stays');
eq(one({ type: 'picture', url: `${CLOUD}a.png` }, 'business') && B.sanitizeBlock({ type: 'picture', url: `${CLOUD}a.png` }, {}), null, 'with no check given, no link survives');
eq(one({ type: 'button', action: 'call', ref: '(555) 123-4567' }).ref, '5551234567', 'a call button keeps the digits');
eq(one({ type: 'button', action: 'call', ref: 'abc' }).ref, '', 'a phone that is not one is cleared (Rob\'s own number then)');

console.log('4. Unknown types, actions and refs dropped.');
eq(one({ type: 'iframe', url: 'https://x.example' }), null, 'an unknown type is dropped');
eq(one({ type: 'button', action: 'delete-account' }), null, 'an unknown action is dropped');
eq(one({ type: 'card', ref: 'home' }), null, 'home is not a card block (it is the header)');
eq(one({ type: 'card', ref: 'contact' }), null, 'contact is not a card block (it is the Message Rob sheet)');
eq(one({ type: 'card', ref: 'nope' }), null, 'a module that does not exist is dropped');
eq(one({ type: 'card', ref: 'pay', title: 'Your deposit' }).title, 'Your deposit', 'a card keeps Rob\'s title');
eq(one({ type: 'form', ref: 'bad id!' }), null, 'a form ref that is not an id is dropped');
eq(one({ type: 'button', action: 'business', ref: '' }), null, 'a business button with no business is dropped');
eq(one({ type: 'needs' }), null, 'Needs you is not a business block');
eq(one({ type: 'businesses' }), null, 'Businesses is not a business block');
eq(one({ type: 'needs' }, 'main').type, 'needs', 'Needs you is a Main portal block');
eq(one({ type: 'heading', title: '' }), null, 'an empty heading is dropped');
eq(one({ type: 'text', text: '  ' }), null, 'empty words are dropped');
for (const id of B.CARD_REFS) ok(PORTAL_MODULE_IDS.includes(id), `card ref ${id} is a module`);

console.log('5. defaultLayout is today\'s four tabs, for each template.');
const fourTabs = PORTAL_TABS.map(t => t.id);
const expectFor = (lead) => fourTabs.map(tab => PORTAL_MODULES.filter(m => m.id !== 'home' && CARD_TAB[m.id] === tab).sort((a, b) => a.order - b.order).filter(m => { const s = lead.portal?.modules?.[m.id]; return (['off', 'on', 'auto'].includes(s) ? s : m.defaultState) !== 'off'; }).map(m => m.id));
for (const [tpl, modules] of [['none', null], ...Object.entries(PORTAL_TEMPLATES)]) {
  const lead = { _id: 'L1', portal: modules ? { modules: Object.fromEntries(PORTAL_MODULES.filter(m => !m.fixed).map(m => [m.id, modules[m.id] || 'off'])) } : {} };
  const d = B.defaultLayout(lead);
  eq(d.tabs.map(t => t.id), fourTabs, `${tpl}: the tabs are Home, Project, Money, Files`);
  eq(d.tabs.map(t => t.blocks.map(b => b.ref)), expectFor(lead), `${tpl}: each tab holds its modules in the registry's order, none that is off`);
  ok(d.tabs.every(t => t.blocks.every(b => b.type === 'card')), `${tpl}: every block is a card`);
  eq(B.sanitizeLayout(d, { check }), { tabs: d.tabs }, `${tpl}: the default goes through sanitizeLayout unchanged`);
}
const off = B.defaultLayout({ portal: { modules: { pay: 'off' } } });
ok(!off.tabs[2].blocks.some(b => b.ref === 'pay'), 'a module turned off is not in the default');
eq(B.layoutOf({ portal: {} }).custom, false, 'a lead with no layout draws the default');
eq(B.layoutOf({ portal: { layout: { tabs: [{ id: 'x', name: 'Trucks', icon: 'star', blocks: [{ type: 'divider' }] }] } } }).tabs[0].name, 'Trucks', 'a saved layout draws');
eq(B.layoutOf({ portal: { layout: { tabs: 'nope' } } }).custom, false, 'a broken saved layout falls back to the default');

console.log('6. The look, the Main portal and the templates.');
eq(B.sanitizeLook({ short: 'Legacy Therapy & Supervision Services LLC of the Tri State Area', initials: 'l.t.s.x', color: 'ABC', status: '<i>Busy</i>', x: 1 }), { short: 'Legacy Therapy & Supervision Services LL', initials: 'LTS', color: '#aabbcc', status: 'Busy' }, 'the look: 40, three letters upper case, a hex, tags stripped, nothing else');
eq(B.sanitizeLook({ color: 'red' }).color, '', 'a colour that is not a hex is cleared');
eq(B.lookOf({ business: 'Thomas Trucking', brand: { primary: '#123456' } }), { short: 'Thomas Trucking', initials: 'TT', color: '#123456', status: '' }, 'with no look set, the record\'s name, its initials and its brand colour');
eq(B.lookOf({ business: 'Thomas Trucking', brand: { primary: '#123456', logoLink: 'https://res.cloudinary.com/x/image/upload/tt.png' } }).logo, 'https://res.cloudinary.com/x/image/upload/tt.png', 'the badge takes the brand logo link (portal UX fixes)');
eq(['javascript:alert(1)', 'http://x.test/a.png', 'https://x.test/a b.png', ''].map(l => 'logo' in B.lookOf({ business: 'T', brand: { logoLink: l } })), [false, false, false, false], 'a logo link that is not plain https is no logo: the initials show');
const main = B.sanitizeMain({ greet: 'G'.repeat(120), intro: 'I'.repeat(300), layout: { tabs: [{ blocks: [{ type: 'needs' }, { type: 'businesses' }, { type: 'nope' }] }] } }, { check });
eq([main.greet.length, main.intro.length, main.layout.tabs[0].blocks.map(b => b.type)], [80, 200, ['needs', 'businesses']], 'the Main portal: greet 80, intro 200, needs and businesses kept');
eq(B.sanitizeMain({}, { check }).layout, B.defaultMain().layout, 'no Main layout is the default: the next thing and the businesses');
/* Portal next, decision 30: the next call and Book a call are on All businesses only when Rob put them there. */
eq(B.defaultMain().layout.tabs[0].blocks.map(b => `${b.type}${b.ref ? `:${b.ref}` : ''}${b.action ? `:${b.action}` : ''}`), ['needs', 'businesses'], 'the default Main portal');
const tpls = B.sanitizeTemplates([{ name: 'Trucking', kind: 'business', layout: { tabs: [{ blocks: [{ type: 'needs' }, { type: 'divider' }] }] } }, { name: '', layout: { tabs: [{}] } }, { name: 'Bad', layout: null }, { id: 'x', name: 'Main', kind: 'main', layout: { tabs: [{ blocks: [{ type: 'needs' }] }] } }], { check });
eq(tpls.map(t => `${t.name}:${t.kind}:${t.layout.tabs[0].blocks.map(b => b.type).join('+')}`), ['Trucking:business:divider', 'Main:main:needs'], 'templates: a name and a layout each, sanitized for their kind');
eq(B.sanitizeTemplates(many(30, i => ({ name: `T${i}`, layout: { tabs: [{}] } })), { check }).length, 20, 'at most twenty templates');

console.log('7. The share flag on a task, both sides.');
const lists = [{ id: 'l1', name: 'Work', items: [{ id: 'a', text: 'Logo', share: true }, { id: 'b', text: 'Mine', share: 'yes' }, { id: 'c', text: 'Theirs', client: true }] }];
eq(TR.normalizeChecklists(lists)[0].items.map(i => i.share), [true, true, false], 'share is kept as a boolean');
eq(TRA.normalizeChecklists(lists), TR.normalizeChecklists(lists), 'the server mirror reads it the same');

console.log('8. The builder, Rob\'s side (src/lib/portalBuilder.js).');
const PB = await load('src/lib/portalBuilder.js');
const acctLeads = [
  { _id: 'H', business: 'Legacy Therapy', portal: { businesses: ['H', 'K', 'GONE', 'X'], code: { set: true } } },
  { _id: 'K', business: 'Thomas Trucking', portal: { homeId: 'H', shown: false } },
  { _id: 'X', business: 'Elsewhere', portal: { homeId: 'OTHER', shown: true } },
  { _id: 'F', business: 'Free one', portal: {} },
  { _id: 'C', business: 'Has a code', portal: { code: { set: true } } },
  { _id: 'P', business: 'Has businesses', portal: { businesses: ['P', 'Q'] } },
];
const acct = PB.accountOf(acctLeads, 'K');
eq([String(acct.home._id), acct.businesses.map(b => `${b.id}:${b.shown}:${b.home}`), acct.hasMain, acct.focus], ['H', ['H:true:true', 'K:false:false'], true, 'K'], 'the account from a linked record: its home, the businesses that really sit under it (a gone one and one under someone else left out), hidden kept as hidden');
eq(PB.accountOf(acctLeads, 'F').businesses.length, 1, 'a client with no businesses is an account of one, no Main portal');
eq(PB.accountOf(acctLeads, 'nope'), null, 'no record, no account');
eq(PB.linkable(acctLeads, acctLeads[0]).map(l => l._id), ['F'], 'only a record with no code, no home elsewhere, not already here and no businesses of its own can be added');
let L = { tabs: [{ id: 't1', name: 'Home', icon: 'home', blocks: [] }] };
for (let i = 0; i < 5; i++) L = PB.addTab(L);
eq(L.tabs.length, 4, 'four tabs at most');
eq(new Set(L.tabs.map(t => t.icon)).size, 4, 'a new tab takes an icon no other tab has');
L = PB.renameTab(L, L.tabs[1].id, { name: 'X'.repeat(40), icon: 'nope' });
eq([L.tabs[1].name.length, PB.deleteTab({ tabs: [L.tabs[0]] }, L.tabs[0].id).tabs.length], [20, 1], 'a tab name is 20 at most, an unknown icon is ignored, the last tab cannot go');
const types = ['heading', 'text', 'button', 'divider', 'card', 'tasks', 'projects'];
let T = { tabs: [{ id: 'h', name: 'Home', icon: 'home', blocks: [] }] };
for (const t of types) T = PB.addBlock(T, 'h', PB.newBlock(t));
eq(B.sanitizeLayout(T, { check }).tabs[0].blocks.map(b => b.type), types, 'every new block the sheet makes goes through sanitizeLayout as it is');
for (let i = 0; i < 40; i++) T = PB.addBlock(T, 'h', PB.newBlock('divider'));
eq(T.tabs[0].blocks.length, 30, 'thirty blocks a tab at most');
let M = { tabs: [{ id: 'h', name: 'Home', icon: 'home', blocks: ['a', 'b', 'c'].map(id => ({ ...PB.newBlock('divider'), id })) }] };
eq(PB.moveBlock(M, 'h', 'a', -1).tabs[0].blocks.map(b => b.id), ['a', 'b', 'c'], 'the top block does not move up');
eq(PB.moveBlock(M, 'h', 'a', 1).tabs[0].blocks.map(b => b.id), ['b', 'a', 'c'], 'down one place');
eq(PB.moveBlock(M, 'h', 'c', 1).tabs[0].blocks.map(b => b.id), ['a', 'b', 'c'], 'the last block does not move down');
eq(PB.removeBlock(M, 'h', 'b').tabs[0].blocks.map(b => b.id), ['a', 'c'], 'remove');
eq(PB.updateBlock(M, 'h', 'b', { title: 'x' }).tabs[0].blocks[1].title, 'x', 'update');
const btn = PB.newBlock('button');
const toLink = PB.setAction(btn, 'link');
eq([toLink.label, toLink.action, PB.blockNeeds(toLink)], ['Open', 'link', 'Needs a link'], 'a button set to Open a link: its words follow, it needs a link');
eq(PB.blockNeeds({ ...toLink, url: 'https://example.com' }), '', 'with a link it is ready');
eq(PB.setAction({ ...btn, label: 'My words' }, 'pay').label, 'My words', 'words Rob typed stay when the action changes');
eq(PB.setAction({ ...toLink, url: 'https://x.com' }, 'pay').url, '', 'what the old action needed goes');
eq(PB.blockNeeds(PB.setAction(btn, 'form')), 'Pick a form', 'a form button needs a form');
eq(PB.actionOptions('business').some(a => a.id === 'business'), false, 'Open a business is a Main portal choice only');
eq(PB.blockGroups('business').flatMap(g => g.types.map(t => t.id)).includes('needs'), false, 'Needs you and Businesses only on Main');
eq(PB.blockRow({ type: 'card', ref: 'pay' }, { liveCards: ['meetings'] }).empty, true, 'a live card the client would not see right now: Empty right now on Rob\'s row');
eq(PB.blockRow({ type: 'card', ref: 'meetings', title: '' }, { liveCards: ['meetings'] }), { title: 'Next call', kind: 'Live card: Next call', icon: 'LayersThree01', needs: '', empty: false, hidden: null }, 'a card row: its own name when Rob gave it no title');
const tpl = { name: 'X', kind: 'business', layout: { tabs: [{ id: 'a', name: 'Home', icon: 'home', blocks: [{ ...PB.newBlock('divider'), id: 'z' }] }] } };
const copied = PB.fromTemplate(tpl);
ok(copied.tabs[0].id !== 'a' && copied.tabs[0].blocks[0].id !== 'z' && tpl.layout.tabs[0].id === 'a', 'a template is copied with new ids, never linked, and left as it was');
eq(PB.asTemplate('Y'.repeat(80), 'main', T, many(25, () => ({}))).length, 20, 'twenty templates kept at most');
eq(PB.asTemplate('Y'.repeat(80), 'main', T, [])[0].name.length, 60, 'a template name is 60 at most');
eq(PB.templatesFor([{ kind: 'main' }, { kind: 'business' }], 'main').length, 1, 'the Main portal offers Main templates only');
const shownAcct = PB.accountOf([{ ...acctLeads[0], portal: { businesses: ['H', 'K'] } }, { ...acctLeads[1], portal: { homeId: 'H', shown: true } }], 'H');
const two = { tabs: [{ id: 'home', blocks: [] }, { id: 'money', blocks: [] }] };
eq([PB.previewRel(shownAcct, 'main', two, 'home'), PB.previewRel(shownAcct, 'K', two, 'money', true), PB.previewRel(shownAcct, 'K', two, 'money', false), PB.previewRel(shownAcct, 'H', two, 'home')], ['', '/b/K/t/money', '/b/K/money', '/b/H'], 'the preview follows the portal and the tab: Main at the root, a business under /b/, a built tab under /t/, today\'s tabs by name');
eq(PB.previewRel(acct, 'K', two, 'home'), null, 'a hidden business does not preview');
eq(PB.previewRel(PB.accountOf(acctLeads, 'F'), 'F', two, 'money'), '/money', 'one business, no Main portal: no /b/');
eq(PB.saveBody('H', 'main', { greet: 'Hi', intro: '', layout: two, custom: true }), { action: 'portal', op: 'save', id: 'H', main: { greet: 'Hi', intro: '', layout: two } }, 'a Main save sends greet, intro and layout');
eq(Object.keys(PB.saveBody('K', 'business', { layout: two, look: {}, custom: false })).sort(), ['action', 'id', 'layout', 'look', 'op'], 'a business save sends its layout and its look');


console.log('\nM2. Portal fixes: the Steps block, the short name, unready blocks, Move.');
{
  const st = one({ id: 's1', type: 'steps', title: 'Your trucking setup', steps: ['Paperwork', ' ', 'Insurance', 'x'.repeat(90), 'Trucks'], current: 2 });
  eq(st && { steps: st.steps.map(x => x.length), current: st.current, text: st.text }, { steps: [9, 9, 40, 6], current: 2, text: '' }, 'Steps: blanks dropped, labels cut at 40, the current step kept');
  ok(one({ id: 's2', type: 'steps', steps: ['Only one'] }) === null, 'Steps: fewer than two labels is no block');
  eq(one({ id: 's3', type: 'steps', steps: Array.from({ length: 12 }, (_, i) => `S${i}`), current: 99 })?.steps.length, 8, 'Steps: at most eight labels');
  eq(one({ id: 's4', type: 'steps', steps: ['A', 'B', 'C'], current: 99 })?.current, 2, 'Steps: a current past the end is the last step');
  eq(one({ id: 's5', type: 'steps', steps: ['A', 'B'], current: -4 })?.current, 0, 'Steps: a negative current is the first');
  ok(!('<b>' + '').includes('x') && one({ id: 's6', type: 'steps', steps: ['<b>One</b>', 'Two'] })?.steps[0] === 'One', 'Steps: no markup in a label');
  ok(S.blockKindLine({ type: 'steps', steps: ['A', 'B', 'C'], current: 1 }) === 'Steps: 2 of 3', 'Steps: Rob\'s row says where they are');
  /* Preview exact job: an optional line per step, aligned to the steps, 160 each, kept only when one is set. */
  const sl = one({ id: 's7', type: 'steps', steps: ['Paperwork', ' ', 'Insurance', 'Trucks'], lines: ['Sign the lease', 'dropped with its blank step', 'y'.repeat(300), '<i>Pick</i> them'], current: 1 });
  eq(sl && { steps: sl.steps, lines: sl.lines.map(x => x.length), last: sl.lines[2] }, { steps: ['Paperwork', 'Insurance', 'Trucks'], lines: [14, 160, 9], last: 'Pick them' }, 'Steps lines: aligned when a blank step drops, cut at 160, no markup');
  ok(!('lines' in (one({ id: 's8', type: 'steps', steps: ['A', 'B'], lines: ['', ' '] }) || {})), 'Steps lines: none set is no lines key');
  ok(S.LAYOUT_CAPS.stepLine === 160, 'Steps lines: the cap is 160');
  eq(PB.newBlock('steps').steps.length, 3, 'a new Steps block starts with three labels');
  eq(PB.stepsSet({ steps: ['A', 'B', 'C'], current: 2 }, { steps: ['A', 'B'] }), { steps: ['A', 'B'], current: 1 }, 'removing a step keeps current inside the list');
  eq(S.shortNameOf('Parker Trucking, LLC'), 'Parker Trucking', 'short name: , LLC goes');
  eq(S.shortNameOf('Legacy Therapy, Inc.'), 'Legacy Therapy', 'short name: , Inc. goes');
  eq(S.shortNameOf('Smith & Sons Hauling'), 'Smith', 'short name: anything after & goes');
  eq(S.lookOf({ business: 'Parker Trucking, LLC', portal: { look: { short: 'Trucking' } } }).short, 'Trucking', 'the short name Rob set wins');
  eq(S.lookOf({ business: 'Parker Trucking, LLC' }).short, 'Parker Trucking', 'no short name: the business name made short');
  eq(B.sanitizeLook({ short: 'x'.repeat(60) }).short.length, 40, 'a short name is at most forty characters');
  const live = ['pay', 'files'];
  eq(PB.blockHidden({ type: 'button', action: 'review' }, { liveCards: live }), { why: 'there is a review link', fix: 'review' }, 'Leave a review with no review link: hidden until there is one, fix Make the review link');
  eq(PB.blockHidden({ type: 'card', ref: 'files' }, { liveCards: ['pay'] })?.fix, 'files', 'a Files card with no folder: fix Add a Drive folder');
  eq(PB.blockHidden({ type: 'card', ref: 'meetings' }, { liveCards: live })?.fix, 'call', 'a Next call card with no call: fix Book a call');
  eq(PB.blockHidden({ type: 'form', ref: '' }, { forms: [] })?.fix, 'form', 'a form block with no form: fix Pick a form');
  ok(PB.blockHidden({ type: 'form', ref: 'f1' }, { forms: [{ id: 'f1', status: 'draft' }] }) === null, 'a draft form placed on the portal is not hidden: placing opens it in their app (inline forms job)');
  ok(PB.blockHidden({ type: 'form', ref: 'f1' }, { forms: [{ id: 'f1', status: 'sent' }] }) === null && PB.blockHidden({ type: 'card', ref: 'pay' }, { liveCards: live }) === null && PB.blockHidden({ type: 'heading', title: 'x' }, {}) === null, 'a block that draws says nothing');
  ok(PB.blockHidden({ type: 'card', ref: 'files' }, { liveCards: null }) === null, 'the Main portal (no live cards known) is not second guessed');
  ok(PB.blockRow({ type: 'button', action: 'review', label: 'Leave a review' }, { liveCards: live }).hidden?.fix === 'review', 'the row carries the hint');
  const FM = await load('src/lib/formMove.js');
  const leads = [{ _id: 'H', business: 'Legacy', portal: { businesses: ['H', 'K', 'Z'] } }, { _id: 'K', business: 'Trucking', portal: { homeId: 'H' } }, { _id: 'Z', business: 'Gone', portal: { homeId: 'Q' } }, { _id: 'O', business: 'Other' }];
  eq(FM.moveTargets(leads, 'H').map(x => x.id), ['K'], 'Move: from the home, only a business that is really under it');
  eq(FM.moveTargets(leads, 'K').map(x => x.id), ['H'], 'Move: from a linked business, back to the home');
  eq(FM.moveTargets(leads, 'O'), [], 'Move: a client with no account has nowhere to move to');
  ok(FM.canMoveForm({ status: 'draft', sentAt: '' }, 0) && !FM.canMoveForm({ status: 'draft', sentAt: '2026-12-01' }, 0) && !FM.canMoveForm({ status: 'sent' }, 0) && !FM.canMoveForm({ status: 'draft' }, 1), 'Move: only a draft never sent with no answers');
}

console.log('9. Tips (inline forms job): a block\'s own tip, Show tips, the stock kinds, Reset tips.');
{
  eq(one({ type: 'tasks', tip: '  Tick <b>these</b>   off  ' })?.tip, 'Tick these off', 'a tip is one line: tags stripped, spaces folded');
  eq(one({ type: 'tasks', tip: 'x'.repeat(200) })?.tip.length, 140, 'a tip is at most 140 characters');
  ok(!('tip' in one({ type: 'tasks', tip: '   ' })) && !('tip' in one({ type: 'heading', title: 'Hi' })), 'an empty tip is not stored: the block reads the stock tip');
  eq(Object.keys(one({ type: 'heading', title: 'Hi', tip: 'Read this' })), ['id', 'type', 'title', 'text', 'label', 'action', 'url', 'ref', 'tip'], 'a tip rides on the one shape, only when Rob wrote one');
  eq(one({ type: 'card', ref: 'pay', tip: 'Pay here' })?.tip, 'Pay here', 'a live card keeps its tip');
  eq(B.sanitizeLook({ short: 'A', tipsOn: false }).tipsOn, false, 'Show tips off is kept on the look');
  ok(!('tipsOn' in B.sanitizeLook({ short: 'A', tipsOn: true })) && !('tipsOn' in B.sanitizeLook({ tipsOn: 'no' })), 'Show tips on (the default) and anything not false store nothing');
  eq(B.lookOf({ business: 'T', portal: { look: { tipsOn: false } } }).tipsOn, false, 'her read of the look carries Show tips off');
  ok(!('tipsOn' in B.lookOf({ business: 'T' })), 'and nothing when tips are on');
  eq(B.sanitizeMain({ tipsOn: false }, { check }).tipsOn, false, 'the Main portal keeps Show tips off');
  ok(!('tipsOn' in B.sanitizeMain({ tipsOn: true }, { check })), 'and stores nothing when on');
  const kinds = [{ type: 'form', ref: 'f' }, { type: 'tasks' }, { type: 'steps' }, { type: 'projects' }, { type: 'card', ref: 'meetings' }, { type: 'card', ref: 'book' }, { type: 'card', ref: 'pay' }, { type: 'card', ref: 'invoices' }, { type: 'card', ref: 'files' }, { type: 'card', ref: 'progress' }, { type: 'card', ref: 'review' }, { type: 'heading', title: 'x' }, { type: 'needs' }];
  eq(kinds.map(b => B.tipKeyOf(b)), ['form', 'tasks', 'steps', 'steps', 'call', 'call', 'pay', 'pay', 'files', 'steps', '', '', ''], 'the stock tip for each kind of block, none where the table has none');
  eq(B.tipKeyOf({ type: 'form', ref: 'f' }, { ask: true }), 'ask', 'a form that is an ask reads the ask\'s tip');
  const CP = await load('src/shared/copy.js');
  ok(B.TIP_KEYS.every(k => typeof CP.COPY.clientApp.tips[k] === 'string' && CP.COPY.clientApp.tips[k].length > 0), 'every stock tip has its words');
  ok(Object.values(CP.COPY.clientApp.tips).every(t => !/\bwe\b|\bour\b|\u2014/i.test(t)), 'the tips are in Rob\'s I, never we, and carry no em dash');
  const PB2 = await load('src/lib/portalBuilder.js');
  const d = { layout: { tabs: [{ id: 'h', blocks: [{ id: 'a', type: 'tasks', tip: 'Mine' }, { id: 'b', type: 'steps' }] }] }, look: { short: 'A' } };
  ok(PB2.tipsOnOf('business', d) && !PB2.tipsOnOf('business', PB2.setTipsOn('business', d, false)), 'Show tips: on by default, off on the look');
  eq(PB2.setTipsOn('business', PB2.setTipsOn('business', d, false), true).look, { short: 'A' }, 'turning it back on takes the key away');
  eq(PB2.saveBody('H', 'main', PB2.setTipsOn('main', { greet: '', intro: '', layout: d.layout }, false)).main.tipsOn, false, 'the Main portal\'s save carries Show tips off');
  ok(!('tipsOn' in PB2.saveBody('H', 'main', { greet: '', intro: '', layout: d.layout }).main), 'and nothing when on');
  ok(PB2.hasOwnTips(d.layout) && !PB2.hasOwnTips(PB2.resetTips(d.layout)), 'Reset tips takes every block\'s own tip away');
  eq(PB2.resetTips(d.layout).tabs[0].blocks.map(b => b.id), ['a', 'b'], 'and nothing else');
  eq(PB2.stockTipKey({ type: 'form', ref: 'q' }, [{ id: 'q', kind: 'ask' }]), 'ask', 'the builder\'s placeholder for an ask is the ask\'s tip');
  eq(PB2.mainDraft({ portal: { main: { tipsOn: false } } }).tipsOn, false, 'the Main draft reads Show tips off');
}

console.log('10. Portal next: Start open, an untouched All businesses, what a page draws and when a tip shows.');
{
  const PB3 = await load('src/lib/portalBuilder.js');
  const R = await load('src/clientapp/portal/blockRule.js');
  const T = await load('src/clientapp/portal/tipRule.js');
  /* Start open: a boolean on a form block and nowhere else. */
  eq(one({ type: 'form', ref: 'f1', startOpen: true })?.startOpen, true, 'Start open is kept on a form block');
  ok(['yes', 1, 'true', false, null, {}].every(v => !('startOpen' in one({ type: 'form', ref: 'f1', startOpen: v }))), 'anything but true stores nothing, so a form starts as one row');
  ok([{ type: 'tasks' }, { type: 'text', text: 'x' }, { type: 'card', ref: 'pay' }, { type: 'button', action: 'form', ref: 'f1' }, { type: 'steps', steps: ['a', 'b'] }].every(b => !('startOpen' in one({ ...b, startOpen: true }))), 'and no other block keeps it');
  eq(S.sanitizeLayout({ tabs: [{ blocks: [{ type: 'form', ref: 'f1', startOpen: true }] }] }).tabs[0].blocks[0].startOpen, true, 'the builder keeps it the same way the server does');
  const six = { tabs: [{ id: 'h', blocks: many(6, i => ({ id: `b${i}`, type: 'divider' })) }, { id: 'x', blocks: many(7, i => ({ id: `c${i}`, type: 'divider' })) }] };
  eq([PB3.tabIsLong(six, 'h'), PB3.tabIsLong(six, 'x'), PB3.tabIsLong(six, 'nope'), PB3.canAddBlock(six, 'x')], [false, true, false, true], 'the note shows over six blocks, on that tab only, and never stops him adding one');

  /* All businesses: the four blocks it used to start with, saved along with a greeting, are nobody's choice. */
  const was = () => [{ id: 'm-needs', type: 'needs' }, { id: 'm-businesses', type: 'businesses' }, { id: 'd-meetings', type: 'card', ref: 'meetings' }, { id: 'm-book', type: 'button', action: 'calendly', label: 'Book a call' }];
  const mainOf = (blocks, extra = {}) => ({ greet: 'Hi Sharon', ...extra, layout: { tabs: [{ id: 'main', name: 'Home', icon: 'home', blocks }] } });
  const drawn = (m) => B.sanitizeMain(m, { check }).layout.tabs[0].blocks.map(b => b.id);
  eq(drawn(mainOf(was())), ['m-needs', 'm-businesses'], 'the old start, saved with only a greeting, reads as never touched');
  eq(B.sanitizeMain(mainOf(was()), { check }).greet, 'Hi Sharon', 'and his greeting stays');
  eq(drawn(mainOf(was().slice(0, 3))), ['m-needs', 'm-businesses', 'd-meetings'], 'once he changed it, it is his: the call card stays');
  eq(drawn(mainOf(was().map(b => (b.id === 'd-meetings' ? { ...b, title: 'Our next call' } : b)))).length, 4, 'a title of his on one of them is a change');
  eq(drawn(mainOf(was().map(b => (b.id === 'm-book' ? { ...b, url: 'https://calendly.com/rob' } : b)))).length, 4, 'and so is his own link on the button');
  eq([PB3.mainDraft({ portal: { main: mainOf(was()) } }).custom, PB3.mainDraft({ portal: { main: mainOf(was()) } }).layout.tabs[0].blocks.length, PB3.mainDraft({ portal: { main: mainOf(was().slice(0, 3)) } }).custom], [false, 2, true], 'the builder opens on what they see');

  /* What a page draws: his order, the next thing once, nothing twice. */
  const ids = (list, o) => { const r = R.pageBlocks(list, o); return [r.lead, r.blocks.map(b => b.id).join(' ')]; };
  const b = (id, type, rest = {}) => ({ id, type, ...rest });
  const page = [b('a', 'steps'), b('b', 'text'), b('c', 'tasks'), b('d', 'form', { ref: 'f1' }), b('e', 'card', { ref: 'meetings' })];
  eq(ids(page, { first: true, booked: true, callCard: true }), [true, 'a b c d e'], 'his first tab: the next thing above his blocks, his blocks in his order');
  eq(ids(page, { booked: true, callCard: true }), [false, 'a b c d e'], 'his other tabs are his blocks alone');
  eq(ids([b('a', 'text'), b('n', 'card', { ref: 'needs_you' })], { first: true }), [false, 'a n'], 'his own Needs you card draws in his place, and the frame leaves its copy out');
  eq(ids([b('a', 'text'), b('n', 'needs'), b('m', 'card', { ref: 'needs_you' }), b('k', 'needs')], { first: true }), [false, 'a n'], 'and once, however many he placed');
  eq(ids([b('m', 'card', { ref: 'meetings' }), b('k', 'card', { ref: 'book' })], { booked: true, callCard: true })[1], 'm', 'Next call and Book a call are one card: the call when there is one');
  eq(ids([b('m', 'card', { ref: 'meetings' }), b('k', 'card', { ref: 'book' })], { callCard: true })[1], 'k', 'else the way to book one');
  eq(ids([b('m', 'card', { ref: 'meetings' }), b('u', 'button', { action: 'calendly' }), b('r', 'button', { action: 'request' }), b('p', 'button', { action: 'pay' })], { booked: true, callCard: true })[1], 'm p', 'his Book a call buttons go when the call card covers them');
  eq(ids([b('m', 'card', { ref: 'meetings' }), b('u', 'button', { action: 'calendly' })], {})[1], 'm u', 'and stay when it has nothing to say');
  eq(ids([b('x', 'card', { ref: 'pay' }), b('y', 'card', { ref: 'pay' }), b('z', 'card', { ref: 'invoices' }), b('f', 'form', { ref: 'f1' }), b('g', 'form', { ref: 'f1' }), b('h', 'form', { ref: 'f2' }), b('t', 'tasks'), b('v', 'tasks')])[1], 'x z f h t', 'the same card, form or list draws once on a tab');
  eq(ids([b('a', 'text'), b('b', 'text'), b('c', 'divider'), b('d', 'divider'), b('e', 'button', { action: 'link' }), b('f', 'button', { action: 'link' })])[1], 'a b c d e f', 'his words, lines and links may repeat');
  eq([R.pageBlocks(null), R.pageBlocks([null, b('a', 'text')]).blocks.length], [{ lead: false, blocks: [] }, 1], 'a tab with nothing on it is no error');
  /* Their list holds what is not already the next thing or a row in Needs you. */
  const mine = [{ itemId: '1', text: 'mine, open' }, { itemId: '2', text: 'theirs', addedBy: 'client' }, { itemId: '3', text: 'mine, ticked', done: true }, { itemId: '4', text: 'past the forty' }];
  const need = [{ kind: 'task', itemId: '1' }, { kind: 'task', itemId: '3' }, { kind: 'pay', itemId: '4' }];
  eq(R.listTasks(mine, need).map(t => t.itemId), ['2', '3', '4'], 'a task of mine that waits is in Needs you, not in their list too');
  eq([R.listTasks(mine, null).length, R.listTasks(mine, undefined).length, R.listTasks(null, need).length], [4, 4, 0], 'with no list to look in, every task shows here');

  /* Tips: one on a page, none for a thing done, one new one a day. */
  const day = { today: '2026-12-29', lastNew: '' };
  const at = (list, o = day) => T.pickTip(list, o)?.id || '';
  eq(at([{ id: 'a' }, { id: 'b' }]), 'a', 'the first in the page\'s order');
  eq(at([{ id: 'a' }, { id: 'b', own: true }]), 'b', 'Rob\'s own words come before a stock line');
  eq(at([{ id: 'a', done: true }, { id: 'b', held: '1' }, { id: 'c' }]), 'c', 'never one they have done or one they hid');
  eq(at([{ id: 'a' }], { ...day, lastNew: day.today }), '', 'a second new one waits for another day');
  eq(at([{ id: 'a' }, { id: 'b', held: 'seen' }], { ...day, lastNew: day.today }), 'b', 'one shown before may come back');
  eq(at([{ id: 'a' }], { ...day, lastNew: day.today, daily: false }), 'a', 'Rob\'s preview has no daily limit');
  eq([T.tipDone('form', { form: { state: 'sent' } }), T.tipDone('form', { form: { state: 'draft' } }), T.tipDone('tasks', { tasks: { mine: [{ done: true }] } }), T.tipDone('call', { byId: {} }), T.tipDone('steps', { did: true }), T.tipDone('steps', {})], [true, false, true, true, true, false], 'done: a form they sent, a task they ticked, no call to join, a step they opened');
  eq([T.tipKey('b1', '/api/portal'), T.tipKey('b1', '/api/portal', true)], ['vz-tip:/api/portal:b1', 'vz-tip:preview:/api/portal:b1'], 'a tip they hid before stays hidden, and Rob\'s preview keeps its own');
}

/* What the frame's next thing counts above his blocks (SPEC section 7: it drops its own copy of what his blocks already show). */
{
  const { frameNeeds } = await load('src/clientapp/portal/blockRule.js');
  const need = (id, kind, x = {}) => ({ id, kind, ref: id, ...x });
  const ids = (l) => l.map(n => n.id).join(',');
  const list = [need('p1', 'pay'), need('f1', 'form'), need('f2', 'form'), need('i1', 'pay'), need('t1', 'task')];
  const blocks = [{ id: 'b1', type: 'form', ref: 'f1' }, { id: 'b2', type: 'card', ref: 'invoices' }, { id: 'b3', type: 'text' }];
  eq(ids(frameNeeds(list, blocks, [{ id: 'f1' }, { id: 'f2' }])), 'p1,f2,t1', 'a form and an invoice his blocks show are not counted again; the first thing, another form and a task stay');
  eq(ids(frameNeeds([need('f1', 'form'), need('t1', 'task')], blocks, [{ id: 'f1' }])), 'f1,t1', 'the first thing always leads, even one a block shows');
  eq(ids(frameNeeds(list, blocks, [{ id: 'f2' }])), 'p1,f1,f2,t1', 'a form block that draws nothing (her door does not send it) hides nothing');
  eq(ids(frameNeeds(list.map(n => ({ ...n, biz: 'L41' })), blocks, [{ id: 'f1' }])), 'p1,f1,f2,i1,t1', 'All businesses keeps every one: its things are on other pages');
  eq(frameNeeds(null, blocks, []), null, 'no list from the door stays no list');

  /* A button of his with nothing behind it is not drawn, so it is never the page's one red button either. */
  const { buttonDraws } = await load('src/clientapp/portal/blockRule.js');
  const draws = (action, ctx = {}, x = {}) => buttonDraws({ type: 'button', action, ...x }, { byId: {}, data: {}, needs: [], ...ctx });
  const forms = { data: { forms: [{ id: 'f1', state: 'new' }, { id: 'f2', state: 'sent' }] } };
  eq([draws('form', forms, { ref: 'f1' }), draws('form', forms, { ref: 'f2' }), draws('form', forms, { ref: 'gone' }), draws('form', { data: { forms: [] } }, { ref: 'f1' })], [true, true, false, false], 'Open a form draws while the form is theirs to open, and goes once it is closed or deleted');
  eq(draws('form', { data: { account: { businesses: [] } } }, { ref: 'f1' }), true, 'on All businesses, which is sent no forms, it stays');
  eq([draws('pay'), draws('pay', { byId: { pay: {} } }), draws('pay', { byId: { pay: { locked: true } } }), draws('link', {}, { url: 'javascript:alert(1)' }), draws('link', {}, { url: 'https://x.example' }), draws('message'), draws('nope'), draws('approve', { byId: { approvals: { items: [{ id: 'a', status: 'approved' }] } } }), draws('approve', { needs: [{ kind: 'approval', ref: 'a' }] })], [false, true, false, false, true, true, false, false, true], 'and the others as before: a payment, a safe link, something to approve');
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
