#!/usr/bin/env node
/* The task system (the planner dashboard and task system): the one Next up rule in src/shared/taskRules.js and its
 * server mirror, ties, undated tasks, the pinned override, completing a task moving Next up, template due date math,
 * the checklist sanitizer on both routes, the next action a client's task becomes, and the retainer delivered count.
 * Portal tasks (inline forms job, src/lib/portalTasks.js): P is the flags, Hide, a new portal task, From them and another
 * client; P2 the edges (a pin kept, the business chosen, any task of hers read only, the account guard, hideRob in the count).
 *   node scripts/tasks-test.mjs */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };
const section = (t) => console.log(`\n${t}`);
const body = (p) => fs.readFileSync(path.join(repoRoot, p), 'utf8').split('const uid = ()')[1];

section('0. the mirror');
ok(body('src/shared/taskRules.js') === body('api/_lib/taskRules.js'), 'api/_lib/taskRules.js is src/shared/taskRules.js byte for byte below the header');

const T = await import(pathToFileURL(path.join(repoRoot, 'src', 'shared', 'taskRules.js')).href);
const A = await import(pathToFileURL(path.join(repoRoot, 'api', '_lib', 'taskRules.js')).href);
const NOW = Date.UTC(2026, 9, 5, 14, 0); // Mon Oct 5 2026, 10:00 New York
const DAY = 864e5;
const iso = (t) => new Date(t).toISOString();

section('1. the Next up rule');
{
  const rec = { checklists: [
    { id: 'a', name: 'Onboarding', items: [{ id: 'a1', text: 'Intro email', done: true, due: iso(NOW - 3 * DAY) }, { id: 'a2', text: 'Client form', done: false, due: iso(NOW + 2 * DAY) }, { id: 'a3', text: 'Contract', done: false, due: '' }] },
    { id: 'b', name: 'Brand', items: [{ id: 'b1', text: 'Build concepts', done: false, due: iso(NOW - DAY) }, { id: 'b2', text: 'Present', done: false, due: iso(NOW + DAY) }] },
  ] };
  for (const [name, M] of [['client', T], ['server', A]]) {
    ok(M.taskNextUp(rec, NOW)?.id === 'b1', `${name}: the overdue task wins over the sooner future one`);
    const noOverdue = { checklists: rec.checklists.map(l => ({ ...l, items: l.items.map(it => (it.id === 'b1' ? { ...it, done: true } : it)) })) };
    ok(M.taskNextUp(noOverdue, NOW)?.id === 'b2', `${name}: the earliest due open task wins (b2 before a2)`);
    const tie = { checklists: [{ id: 'x', name: 'X', items: [{ id: 'x1', text: 'one', done: false, due: iso(NOW + DAY) }, { id: 'x2', text: 'two', done: false, due: iso(NOW + DAY) }] }, { id: 'y', name: 'Y', items: [{ id: 'y1', text: 'three', done: false, due: iso(NOW + DAY) }] }] };
    ok(M.taskNextUp(tie, NOW)?.id === 'x1', `${name}: a tie breaks by checklist order then task order`);
    const tie2 = { checklists: [{ id: 'x', name: 'X', items: [{ id: 'x1', text: 'one', done: false, due: iso(NOW + DAY), order: 5 }, { id: 'x2', text: 'two', done: false, due: iso(NOW + DAY), order: 1 }] }] };
    ok(M.taskNextUp(tie2, NOW)?.id === 'x2', `${name}: within a list the task order field breaks the tie`);
    const undated = { checklists: [{ id: 'x', name: 'X', items: [{ id: 'u1', text: 'no date', done: false, due: '' }, { id: 'u2', text: 'later', done: false, due: '' }] }] };
    ok(M.taskNextUp(undated, NOW)?.id === 'u1', `${name}: with nothing dated the first undated task wins`);
    ok(M.taskNextUp(rec, NOW)?.id !== 'a3', `${name}: an undated task never wins while a dated one is open`);
    const pinned = { checklists: rec.checklists.map(l => ({ ...l, items: l.items.map(it => (it.id === 'a3' ? { ...it, pinned: true } : it)) })) };
    ok(M.taskNextUp(pinned, NOW)?.id === 'a3', `${name}: the pinned task wins over every date`);
    const pinnedDone = { checklists: rec.checklists.map(l => ({ ...l, items: l.items.map(it => (it.id === 'a3' ? { ...it, pinned: true, done: true } : it)) })) };
    ok(M.taskNextUp(pinnedDone, NOW)?.id === 'b1', `${name}: a done task never counts, pinned or not`);
    ok(M.taskNextUp({ checklists: [] }, NOW) === null && M.taskNextUp({}, NOW) === null, `${name}: no tasks, no Next up`);
    const after = M.setTaskDone(rec.checklists, 'b1', true, NOW);
    ok(after[1].items[0].done && !!after[1].items[0].doneAt && M.taskNextUp({ checklists: after }, NOW)?.id === 'b2', `${name}: completing a task moves Next up to the next one and stamps doneAt`);
    const pinThenDone = M.setTaskDone(M.setTaskPinned(rec.checklists, 'a2'), 'a2', true, NOW);
    ok(!pinThenDone[0].items[1].pinned && M.taskNextUp({ checklists: pinThenDone }, NOW)?.id === 'b1', `${name}: completing the pinned task clears the pin and Next up falls back to the rule`);
    const repinned = M.setTaskPinned(M.setTaskPinned(rec.checklists, 'a2'), 'b2');
    ok(!repinned[0].items[1].pinned && repinned[1].items[1].pinned, `${name}: pinning another task unpins the first`);
    ok(M.setTaskPinned(repinned, '').every(l => l.items.every(it => !it.pinned)), `${name}: Auto clears every pin`);
    const act = M.taskAsAction(M.taskNextUp(rec, NOW), true);
    ok(act.kind === 'custom' && act.label === 'Build concepts' && act.auto === true && act.taskId === 'b1' && act.remindAt === '' && act.dueAt === iso(NOW - DAY), `${name}: the task becomes a custom action carrying its id and no reminder of its own`);
    ok(M.taskCounts(rec).done === 1 && M.taskCounts(rec).total === 5 && M.taskCounts(rec).pct === 20, `${name}: the counts (1 of 5, 20 percent)`);
  }
}

section('2. normalize, add, remove, templates');
{
  const legacy = [{ name: 'Old', items: [{ text: 'first', done: true }, { text: 'second', done: false }] }];
  const n = T.normalizeChecklists(legacy);
  ok(n[0].id === 'list0' && n[0].items[0].id === 'list0item0' && n[0].items[1].id === 'list0item1' && n[0].items[1].order === 1 && n[0].items[0].done === true && n[0].items[0].text === 'first', 'a legacy list gains ids and order and keeps what it had');
  ok(JSON.stringify(T.normalizeChecklists(legacy)) === JSON.stringify(n), 'the ids a legacy list gets are the same on every read (a tick lands on the row that was ticked)');
  ok(T.normalizeChecklists(n)[0].items[0].id === n[0].items[0].id, 'a normalized list keeps its ids on the next pass');
  const added = T.addTask(n, n[0].id, { text: 'third', due: iso(NOW + DAY), source: 'suggestion', suggestionId: 's1' });
  ok(added[0].items.length === 3 && added[0].items[2].text === 'third' && added[0].items[2].source === 'suggestion' && added[0].items[2].order === 2, 'addTask appends to the list by id with its source');
  const addedNew = T.addTask(n, '', { text: 'loose', listName: 'Ideas' });
  ok(addedNew.length === 2 && addedNew[1].name === 'Ideas' && addedNew[1].items[0].text === 'loose', 'addTask with no list makes one');
  ok(T.removeTask(added, added[0].items[2].id)[0].items.length === 2, 'removeTask drops it');
  ok(T.patchTask(n, n[0].items[1].id, { note: 'hi', due: iso(NOW) })[0].items[1].note === 'hi', 'patchTask sets fields');
  const big = T.normalizeChecklists(Array.from({ length: 14 }, (_, i) => ({ name: `L${i}`, items: Array.from({ length: 60 }, (_, j) => ({ text: `t${j}` })) })));
  ok(big.length === 10 && big[0].items.length === 50, 'the caps hold: 10 lists of 50');
  const tpl = T.templateOf('brand');
  const list = T.applyTemplate(tpl, '2026-10-05');
  ok(list.templateId === 'brand' && list.items.length === 7 && list.items.every(it => it.source === 'template'), 'a template makes a list with its id and source on every task');
  ok(list.items[0].due === '2026-10-08' && list.items[6].due === '2026-10-28', `template due dates are the start plus each offset (got ${list.items[0].due}, ${list.items[6].due})`);
  const zoned = T.applyTemplate(tpl, '2026-10-30', (k) => `${k}T13:00:00.000Z`);
  ok(zoned.items[0].due === '2026-11-02T13:00:00.000Z', 'a dueAtFor callback turns each day key into an instant and crosses the month end');
  ok(T.applyTemplate(T.templateOf('onboarding'), '').items.every(it => it.due === ''), 'no start date, no due dates');
  ok(T.CHECKLIST_TEMPLATES.map(t => t.id).join(',') === 'onboarding,brand,website,content-month,delivery,ads-launch', 'the six templates are seeded');
}

section('3. the next action a client or a project carries');
{
  const client = await import(pathToFileURL(path.join(repoRoot, 'src', 'lib', 'nextAction.js')).href);
  const server = await import(pathToFileURL(path.join(repoRoot, 'api', '_lib', 'nextAction.js')).href);
  const lead = { _id: 'c1', business: 'C', stage: 'client', callStatus: 'booked', reviews: { asks: [] }, checklists: [{ id: 'l', name: 'L', items: [{ id: 't1', text: 'Send the proof', done: false, due: iso(NOW + DAY) }] }] };
  const released = [{ _id: 'p1', leadId: 'c1', releasedAt: iso(NOW - 10 * DAY) }];
  for (const [name, M] of [['client', client], ['server', server]]) {
    const got = M.nextActionFor(lead, { projects: released }, NOW);
    ok(got?.kind === 'custom' && got.taskId === 't1' && got.auto === true, `${name}: a client's open task is its Next up even when a pipeline rule would fire`);
    const noTasks = M.nextActionFor({ ...lead, checklists: [] }, { projects: released }, NOW);
    ok(noTasks?.kind === 'review-ask', `${name}: with no open task the pipeline rule speaks`);
    const asLead = M.nextActionFor({ ...lead, stage: 'lead', callStatus: 'callback', callbackAt: iso(NOW + DAY) }, {}, NOW);
    ok(asLead?.kind === 'callback', `${name}: a lead keeps the pipeline rules even with tasks`);
    const project = { _id: 'p2', leadId: 'c1', stage: 'design', invoices: [], checklists: [{ id: 'l', name: 'L', items: [{ id: 'pt', text: 'Design pages', done: false, due: iso(NOW + 2 * DAY) }] }] };
    ok(M.nextActionFor(project, {}, NOW)?.taskId === 'pt', `${name}: a project's open task is its Next up`);
    const pinned = { ...lead, nextAction: { kind: 'custom', label: 'Call about the sign', dueAt: iso(NOW + 5 * DAY), auto: false, doneAt: '', remindAt: '', notifiedAt: '', taskId: 't9' } };
    const resolved = M.resolveNextAction(pinned, M.nextActionFor(pinned, {}, NOW));
    ok(resolved.taskId === 't9' && resolved.auto === false, `${name}: a pinned (auto false) action still wins over the computed one`);
    ok(!M.sameAction({ kind: 'custom', label: 'x', dueAt: '', auto: true, doneAt: '', taskId: 'a' }, { kind: 'custom', label: 'x', dueAt: '', auto: true, doneAt: '', taskId: 'b' }), `${name}: two tasks with the same words are different actions`);
  }
}

section('4. the checklist sanitizer on both routes, and the retainer delivered count');
{
  const server = await import(pathToFileURL(path.join(repoRoot, 'api', '_lib', 'nextAction.js')).href);
  const clean = server.sanitizeNextAction({ kind: 'custom', label: 'x', taskId: 'abcdefgh', junk: 1 }, (v, max) => String(v ?? '').slice(0, max));
  ok(clean.taskId === 'abcdefgh' && !('junk' in clean), 'sanitizeNextAction keeps taskId and nothing unknown');
  const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'tasks-')); const apiDst = path.join(tmp, 'api');
  fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
  process.env.SESSION_SECRET = 'test-secret-not-real'; delete process.env.VERCEL;
  const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
  const { _stores, _reset } = await load('_lib/mongo.js');
  const leadsH = (await load('_routes/call-leads.js')).handler;
  const projectsH = (await load('_routes/projects.js')).handler;
  const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, status(c) { this._status = c; return this; }, json(p) { this._json = p; return this; }, setHeader() {} });
  const call = async (fn, method, body) => { const res = fakeRes(); await fn({ method, query: {}, body, headers: {}, url: '/api/x', socket: {} }, res); return res; };
  const L = '507f1f77bcf86cd7994390e1', P = '507f1f77bcf86cd7994390e2';
  _reset();
  _stores.call_leads = [{ _id: L, business: 'Task Co', stage: 'client', callStatus: 'booked', socials: {}, callLog: [], checklists: [] }];
  _stores.projects = [{ _id: P, leadId: L, name: 'Sign', kind: 'print', stage: 'design', invoices: [] }];
  _stores.settings = []; _stores.lists = []; _stores.concept_sets = []; _stores.submissions = []; _stores.posts = [];
  const lists = [{ name: 'Onboarding', items: [{ text: 'Intro email', due: iso(NOW + DAY), note: 'x'.repeat(400), remindAt: iso(NOW), pinned: true, source: 'template', extra: 'dropped' }] }];
  let r = await call(leadsH, 'PATCH', { id: L, set: { checklists: lists } });
  const stored = _stores.call_leads[0].checklists;
  ok(r._status === 200 && stored[0].id && stored[0].items[0].id && stored[0].items[0].note.length === 300 && stored[0].items[0].pinned === true && stored[0].items[0].source === 'template' && !('extra' in stored[0].items[0]), 'call-leads stores the task shape, stamps ids, caps the note and drops unknown keys');
  r = await call(projectsH, 'PATCH', { id: P, set: { checklists: lists } });
  const storedP = _stores.projects[0].checklists;
  ok(r._status === 200 && storedP && storedP[0].items[0].text === 'Intro email' && storedP[0].items[0].id, 'projects stores checklists the same way');
  r = await call(leadsH, 'PATCH', { id: L, set: { checklists: [{ name: 'X', items: [{ text: 'a', source: 'bogus', due: { $gt: '' } }] }] } });
  ok(_stores.call_leads[0].checklists[0].items[0].source === 'manual' && typeof _stores.call_leads[0].checklists[0].items[0].due === 'string', 'an unknown source reads as manual and a non string due is a string');
  fs.rmSync(tmp, { recursive: true, force: true });

  const Po = await import(pathToFileURL(path.join(repoRoot, 'src', 'lib', 'posts.js')).href);
  const posts = [
    { _id: 1, leadId: 'c', month: '2026-10', kind: 'post', status: 'approved' }, { _id: 2, leadId: 'c', month: '2026-10', status: 'posted' }, { _id: 3, leadId: 'c', month: '2026-10', kind: 'ad', status: 'live' },
    { _id: 4, leadId: 'c', month: '2026-10', kind: 'ad', status: 'finished' }, { _id: 5, leadId: 'c', month: '2026-10', kind: 'ad', status: 'review' }, { _id: 6, leadId: 'c', month: '2026-09', status: 'posted' }, { _id: 7, leadId: 'd', month: '2026-10', status: 'posted' },
  ];
  const ck = Po.deliveredFor(posts, 'c', '2026-10', 'content-kit'); const ad = Po.deliveredFor(posts, 'c', '2026-10', 'ad-creatives'); const gr = Po.deliveredFor(posts, 'c', '2026-10', 'growth');
  ok(ck.counted === 2 && ck.posts === 2 && ck.ads === 2, `Content Kit counts the posts (got ${ck.counted})`);
  ok(ad.counted === 2, `Ad Creatives counts the ads, live and finished, not one in review (got ${ad.counted})`);
  ok(gr.counted === 4, `Growth counts both (got ${gr.counted})`);
  ok(Po.kindOf({}) === 'post' && Po.isAd({ kind: 'ad' }) && Po.formatOf({ format: 'video' }) === 'video' && Po.formatOf({}) === 'portrait', 'kindOf and formatOf read old rows as a portrait post');
  ok(Po.missingForReview({ format: 'video', kind: 'ad' }).join(',') === 'a concept or the video,an ad name' && Po.missingForReview({ format: 'video', concept: 'A quick tour' }).length === 0, 'a planned video with a concept is ready; an ad needs a name');
}

section('N. one row everywhere (prompt 3 of 3)');
{
  const TR = await import(pathToFileURL(path.join(process.env.TASKS_SRC ? path.resolve(process.env.TASKS_SRC) : path.join(repoRoot, 'src'), 'lib', 'taskRows.js')).href);
  const NA = await import(pathToFileURL(path.join(repoRoot, 'src', 'lib', 'nextAction.js')).href);
  const lead = { _id: 'L1', business: 'Dana Detailing', phone: '3025550100', stage: 'client' };
  const emailRec = { ...lead, checklists: [{ id: 'c', name: 'Emails', items: [{ id: 'e1', text: 'Send the intro', done: false, due: iso(NOW - 3600e3), emailId: 'EL9' }] }] };
  const plainRec = { ...lead, checklists: [{ id: 'c', name: 'Tasks', items: [{ id: 't1', text: 'Drop off the proof', done: false, due: iso(NOW + 2 * 3600e3) }] }] };
  const q = NA.nextUpItems([emailRec, { ...plainRec, _id: 'L2', business: 'Bravo' }, { ...lead, _id: 'L3', business: 'Callum', callStatus: 'callback', callbackAt: iso(NOW - 600e3), stage: 'lead' }], [], [], NOW);
  const all = [...q.overdue, ...q.today, ...q.later];
  const byBiz = (b) => all.find(i => i.lead.business === b);
  const e = byBiz('Dana Detailing'); const t = byBiz('Bravo'); const c = byBiz('Callum');
  ok(!!e && !!t && !!c, `three items in the queue (${all.length})`);
  const ve = TR.rowView(e, NOW); const vt = TR.rowView(t, NOW); const vc = TR.rowView(c, NOW);
  ok(ve.email?.emailId === 'EL9' && ve.primary.id === 'preview' && /^Preview the email/.test(ve.primary.label), 'an email task\'s action is Preview, never Send');
  ok(vc.check === 'outcome' && vc.primary.id === 'call', 'a callback\'s check opens the outcome and its action is Call (never done)');
  ok(vt.check === 'task' && vt.kind.label === 'Task' && vt.primary === null, 'a plain task: the check completes it, the kind pill says Task');
  ok(ve.title === NA.homeRowAction(e, NOW).title && vt.when === NA.homeRowAction(t, NOW).time, 'the row view is homeRowAction\'s: the same title and time Home shows');
  ok(TR.rowView(e, NOW).biz === 'Dana Detailing' && JSON.stringify(TR.rowView(e, NOW)) === JSON.stringify(TR.rowView(e, NOW)), 'the same item reads the same way twice');
  ok(TR.chipOf(e) === 'emails' && TR.chipOf(c) === 'calls' && TR.chipOf(t) === 'tasks', 'chips: emails, calls, tasks');
  ok(TR.filterItems(all, 'calls').map(i => i.lead.business).join() === 'Callum' && TR.filterItems(all, 'all', 'bra').map(i => i.lead.business).join() === 'Bravo' && TR.filterItems(all, 'tasks', 'zzz').length === 0, 'a chip and a client search narrow the rows');
  /* No row sends: the two screens and the row draw it from rowView, nothing on them posts a send or a stamp. */
  const srcRoot = process.env.TASKS_SRC ? path.resolve(process.env.TASKS_SRC) : path.join(repoRoot, 'src');
  for (const f of ['lib/taskRows.js', 'ui/TaskRow.jsx', 'components/NextUpHome.jsx', 'pages/AdminTasksHome.jsx', 'pages/AdminTasks.jsx']) {
    const text = fs.readFileSync(path.join(srcRoot, f), 'utf8');
    ok(!/send:\s*true/.test(text) && !/approvedAt/.test(text) && !/email\/approve/.test(text) && !/email\/send/.test(text), `${f} never posts a send or a stamp`);
  }
  const home = fs.readFileSync(path.join(srcRoot, 'components/NextUpHome.jsx'), 'utf8'); const tasks = fs.readFileSync(path.join(srcRoot, 'pages/AdminTasksHome.jsx'), 'utf8'); const per = fs.readFileSync(path.join(srcRoot, 'pages/AdminTasks.jsx'), 'utf8');
  ok(/rowView\(/.test(home) && /<TaskRow/.test(home) && /rowView\(/.test(tasks) && /<TaskRow/.test(tasks) && /<TaskRow/.test(per), 'Home, Tasks and the client task list draw the shared TaskRow');
  ok(!/useSwipe|nu-hint|touchstart|onTouchStart/i.test(tasks), 'the Tasks page has no private swipe code');
}

section('P. Portal tasks (inline forms job): the flags, Hide, a new portal task, From them, another client');
{
  const PT = await import(pathToFileURL(path.join(process.env.TASKS_SRC ? path.resolve(process.env.TASKS_SRC) : path.join(repoRoot, 'src'), 'lib', 'portalTasks.js')).href);
  const flat = (set) => (set?.checklists || []).flatMap(l => l.items.map(it => ({ ...it, listId: l.id, listName: l.name })));
  const home = { _id: 'H1', business: 'Legacy Therapy', askFor: 'Sharon Thomas', portal: { token: 'tok', businesses: ['H1', 'B2'] }, checklists: [{ id: 'h', name: 'Tasks', items: [
    { id: 'h1', text: 'Send the hours', done: false, client: true }, { id: 'h2', text: 'Build the page', done: false, share: true, pinned: true }, { id: 'h3', text: 'Order cards', done: false },
    { id: 'h4', text: 'Call the printer', done: false, share: true, addedBy: 'client' }, { id: 'h5', text: 'Find the logo', done: false, client: true, addedBy: 'client' },
  ] }] };
  const biz = { _id: 'B2', business: 'Thomas Trucking', portal: { homeId: 'H1', shown: true }, checklists: [{ id: 't', name: 'Tasks', items: [{ id: 't1', text: 'DOT number', done: false }] }] };
  const other = { _id: 'X9', business: 'Harbor Bakery', askFor: 'Dana', portal: { token: 'tok2' }, checklists: [{ id: 'x', name: 'Tasks', items: [{ id: 'x1', text: 'Not hers', done: false, client: true }] }] };
  const leads = [home, biz, other];
  const m = PT.portalTasksModel(leads, [], 'H1');
  ok(m && m.first === 'Sharon' && m.hasMany && m.businesses.map(b => b.id).join() === 'H1,B2', 'the account: the home and its shown business, her first name');
  ok(!m.rows.some(r => r.bizId === 'X9'), 'another client\'s tasks are never on this page');
  ok(PT.portalTasksModel(leads, [], 'NOPE') === null, 'an id that is not in the list is the not found state (no model)');
  ok(PT.portalTasksModel(leads, [], 'X9').rows.every(r => r.bizId === 'X9'), 'another client\'s id reads only that client\'s account');
  const counts = Object.fromEntries(PT.ptViews(m.rows).map(v => [v.id, v.count]));
  ok(counts.on === 2 && counts.off === 2 && counts.from === 2, `the views: on 2, not shown 2, from them 2 (got ${JSON.stringify(counts)})`);
  ok(JSON.stringify(PT.seesCount(m)) === JSON.stringify({ total: 4, theirs: 2, yours: 2 }), 'she sees 4: 2 theirs (hers and the one she added), 2 yours');

  const theirs = PT.whoPatch(home, 'h3', 'theirs', {});
  const t3 = flat(theirs).find(x => x.id === 'h3');
  ok(t3.client === true && t3.share === false, 'on as theirs writes client true, share false');
  const mine = PT.whoPatch(home, 'h3', 'mine', {});
  const m3 = flat(mine).find(x => x.id === 'h3');
  ok(m3.client === false && m3.share === true, 'on as mine writes client false, share true');
  const hide = PT.hidePatch(home, 'h2', {});
  const x2 = flat(hide).find(x => x.id === 'h2');
  ok(x2.client === false && x2.share === false, 'Hide writes both flags false');
  ok(flat(theirs).filter(x => x.id !== 'h3').every(x => { const was = flat({ checklists: T.normalizeChecklists(home.checklists) }).find(y => y.id === x.id); return JSON.stringify(x) === JSON.stringify(was); }), 'a flag write changes nothing on any other task');
  ok(['text', 'due', 'pinned', 'done', 'note'].every(k => t3[k] === flat({ checklists: T.normalizeChecklists(home.checklists) }).find(y => y.id === 'h3')[k]), 'a flag write leaves the text, the date, the pin and done as they were');
  ok(PT.whoPatch(home, 'nope', 'theirs', {}) === null && PT.whoPatch(home, 'h3', 'everyone', {}) === null, 'an unknown task or an unknown who writes nothing');

  const added = PT.newPortalTaskPatch(biz, { text: '  Send me your W-9  ', who: 'theirs' }, {}, 'ptNEW1');
  const portalLists = added.set.checklists.filter(l => l.id === 'portal');
  ok(portalLists.length === 1 && portalLists[0].name === 'Portal' && portalLists[0].items.length === 1, 'a new portal task makes the Portal list (stable id portal) once');
  ok(flat(added.set).filter(x => x.id === 'ptNEW1').length === 1 && flat(added.set).find(x => x.id === 'ptNEW1').client === true && flat(added.set).find(x => x.id === 'ptNEW1').text === 'Send me your W-9', 'the task lands exactly once, trimmed, theirs');
  const biz2 = { ...biz, checklists: added.set.checklists };
  const again = PT.newPortalTaskPatch(biz2, { text: 'Second', who: 'mine' }, {}, 'ptNEW2');
  ok(again.set.checklists.filter(l => l.id === 'portal').length === 1 && again.set.checklists.find(l => l.id === 'portal').items.map(i => i.id).join() === 'ptNEW1,ptNEW2', 'the next one is found by id: still one Portal list, both tasks in order');
  ok(flat(again.set).find(x => x.id === 'ptNEW2').share === true && flat(again.set).find(x => x.id === 'ptNEW2').client === false, 'a new task as mine is share true, client false');
  const m2 = PT.portalTasksModel([home, biz2, other], [], 'H1');
  const landed = m2.rows.filter(r => r.id === 'ptNEW1');
  ok(landed.length === 1 && landed[0].bizId === 'B2' && PT.viewOf(landed[0]) === 'on', 'the new task is on their portal exactly once, on the business it was made for');
  ok(!m2.rows.some(r => r.id === 'ptNEW1' && r.bizId === 'H1'), 'and not on the home business');
  ok(PT.ptRows(m2.rows, { view: 'on', fresh: ['l:B2:ptNEW1'] })[0].id === 'ptNEW1', 'a fresh task leads On their portal');
  ok(PT.newPortalTaskPatch(biz, { text: '   ', who: 'theirs' }).error === 'text' && PT.newPortalTaskPatch(biz, { text: 'x', who: 'both' }).error === 'who', 'no text or no who writes nothing');
  const tenLists = { checklists: Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, name: `L${i}`, items: [] })) };
  ok(PT.newPortalTaskPatch(tenLists, { text: 'x', who: 'theirs' }).error === 'lists', 'ten checklists and none of them Portal: refused, never dropped by the cap');
  const fullList = { checklists: [{ id: 'portal', name: 'Portal', items: Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, text: `T${i}` })) }] };
  ok(PT.newPortalTaskPatch(fullList, { text: 'x', who: 'theirs' }).error === 'full', 'a Portal list of fifty: refused');
  const doorMade = { checklists: [{ id: 'k9door', name: 'Portal', items: [{ id: 'd1', text: 'Read Testimonials answers' }] }] };
  const onDoor = PT.newPortalTaskPatch(doorMade, { text: 'Logo files', who: 'theirs' }, {}, 'ptDOOR');
  ok(onDoor.set.checklists.filter(l => l.name === 'Portal').length === 1 && onDoor.set.checklists.find(l => l.name === 'Portal').items.map(i => i.id).join() === 'd1,ptDOOR', 'a Portal list the door made earlier (its own id) takes the task: never a second list named Portal');

  const fromRows = PT.ptRows(m.rows, { view: 'from' });
  const hers = fromRows.find(r => r.id === 'h5'); const robs = fromRows.find(r => r.id === 'h4');
  ok(hers && robs && !PT.canTick(hers) && PT.canTick(robs), 'From them: Rob may tick his own, never hers');
  ok(PT.tickPatch(home, 'h5', true, {}) === null, 'a tick on her task from this page writes nothing');
  const robDone = flat(PT.tickPatch(home, 'h4', true, {}, NOW)).find(x => x.id === 'h4');
  ok(robDone.done === true && !!robDone.doneAt, 'a tick on his own is the one done write (completePatch)');

  const hidden = { ...biz, portal: { ...biz.portal, layout: { tabs: [{ id: 't1', name: 'Home', icon: 'home', blocks: [{ id: 'b1', type: 'tasks', hideRob: true }] }] } } };
  const mh = PT.portalTasksModel([home, hidden, other], [], 'H1');
  ok(mh.businesses.find(b => b.id === 'B2').hideRob === true && PT.previewTasks(mh, 'B2').showRob === false, 'hideRob on a business: the page knows and the preview leaves Rob\'s tasks out');
  const pv = PT.previewTasks(m, 'H1');
  ok(pv.mine.map(t => t.itemId).join() === 'h1,h5' && pv.rob.map(t => t.id).join() === 'h2,h4' && pv.rob[0].state === 'progress', 'the preview is the door\'s shape: hers to tick, mine read only (a pin is In progress)');
  const unshown = { ...biz, portal: { homeId: 'H1', shown: false } };
  ok(!PT.portalTasksModel([home, unshown, other], [], 'H1').rows.some(r => r.bizId === 'B2'), 'a hidden business has no portal, so none of its tasks are here');
}

section('P2. Portal tasks, the edges (inline forms job): a pin kept, the business chosen, hers read only, the account guard, hideRob in the count');
{
  const PT = await import(pathToFileURL(path.join(process.env.TASKS_SRC ? path.resolve(process.env.TASKS_SRC) : path.join(repoRoot, 'src'), 'lib', 'portalTasks.js')).href);
  const H = 'e1e1e1e1e1e1e1e1e1e1e1e1', K = 'e2e2e2e2e2e2e2e2e2e2e2e2', J = 'e3e3e3e3e3e3e3e3e3e3e3e3', X = 'e4e4e4e4e4e4e4e4e4e4e4e4';
  const task = (id, text, extra = {}) => ({ id, text, done: false, due: '', ...extra });
  const mkLeads = () => [
    { _id: H, business: 'Legacy Therapy', askFor: 'Sharon Hill', stage: 'client', portal: { businesses: [H, K, J] }, nextAction: { kind: 'custom', label: 'Send the contract', auto: false, taskId: 'h1' }, checklists: [
      { id: 'onb', name: 'Onboarding', items: [task('h1', 'Send the contract', { due: iso(NOW + DAY), pinned: true }), task('h2', 'Pick the photos')] },
    ] },
    { _id: K, business: 'Thomas Trucking', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: true }, checklists: [
      { id: 'trk', name: 'Website', items: [task('k1', 'Write the haul list'), task('k2', 'Build the quote form', { share: true })] },
      { id: 'fromclient', name: 'From Sharon', items: [task('k3', 'Call the insurance agent', { client: true, addedBy: 'client' }), task('k4', 'Call the insurance agent', { share: true, addedBy: 'client' })] },
    ] },
    { _id: J, business: 'Hidden Co', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: false }, checklists: [{ id: 'hid', name: 'Tasks', items: [task('j1', 'Hidden task', { client: true })] }] },
    { _id: X, business: 'Other Co', askFor: 'Pat Doe', stage: 'client', checklists: [{ id: 'oth', name: 'Tasks', items: [task('x1', 'Somebody else\'s task', { client: true })] }] },
  ];
  const leads = mkLeads();
  const byId = (id) => leads.find(l => l._id === id);

  /* a pin is the manual next action: putting the pinned task on the portal keeps both */
  const set = PT.whoPatch(byId(H), 'h1', 'theirs', {});
  ok(set && !('nextAction' in set) && set.checklists.flatMap(l => l.items).find(x => x.id === 'h1')?.pinned === true, 'putting the pinned task on the portal keeps the pin, and the manual next action is not rewritten');

  /* the composer's business: the task lands on that business's lead and nowhere else */
  const owner = PT.portalTasksModel(leads, [], H).owners.find(o => o.kind === 'lead' && o.bizId === K);
  ok(owner && owner.record === byId(K), "the composer's Business picks that business's own lead (an owner of kind lead)");
  const hBefore = JSON.stringify(byId(H).checklists);
  const add = PT.newPortalTaskPatch(owner.record, { text: 'Order the truck decals', who: 'mine', due: iso(NOW + 2 * DAY) }, {}, 'ptnew2');
  Object.assign(byId(K), add.set);
  const nt = byId(K).checklists.find(l => l.id === 'portal')?.items.find(x => x.id === 'ptnew2');
  ok(nt && nt.due === iso(NOW + 2 * DAY) && nt.share === true && nt.client === false && JSON.stringify(byId(H).checklists) === hBefore, 'it carries its due date and the flags, on Trucking only: the home lead is untouched');
  ok(PT.newPortalTaskPatch(byId(K), { text: 'y'.repeat(300), who: 'mine' }, {}, 'ptlong').set.checklists.find(l => l.id === 'portal').items.find(x => x.id === 'ptlong').text.length === PT.PORTAL_TASK_MAX && PT.PORTAL_TASK_MAX === 120, 'the text is capped at 120');

  /* hers are read only here, whoever added them */
  const theirs = PT.whoPatch(byId(K), 'k1', 'theirs', {}); Object.assign(byId(K), theirs);
  const m = PT.portalTasksModel(leads, [], H);
  const k1 = m.rows.find(r => r.id === 'k1');
  ok(k1 && PT.viewOf(k1) === 'on' && PT.canTick(k1) === false && PT.tickPatch(byId(K), 'k1', true, {}, NOW) === null, 'a task Rob made hers is read only on this page too (canTick false, the tick writes nothing)');

  /* the account guard */
  ok(PT.whoPatch(byId(H), 'x1', 'theirs', {}) === null && PT.hidePatch(byId(H), 'k2', {}) === null && PT.tickPatch(byId(H), 'k4', true, {}, NOW) === null, "a task id that is not on the record (another client's, another business's) is refused");
  ok(PT.portalTasksModel([{ ...byId(H), deleted: true }, byId(K)], [], H) === null, 'a deleted client is the not found state');
  ok(PT.portalTasksModel(leads, [], J)?.businesses.every(b => b.id !== J) && !PT.portalTasksModel(leads, [], H).rows.some(r => r.id === 'j1' || r.id === 'x1'), 'opened from the hidden business the page offers only the shown ones; no hidden or other client row');

  /* hideRob: the count leaves Rob's shared tasks on that portal out */
  const hideLeads = mkLeads(); hideLeads.find(l => l._id === K).portal.layout = { tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks: [{ id: 'tb', type: 'tasks', hideRob: true }] }] };
  const shownCount = PT.seesCount(PT.portalTasksModel(mkLeads(), [], H)); const hiddenCount = PT.seesCount(PT.portalTasksModel(hideLeads, [], H));
  ok(hiddenCount.yours === shownCount.yours - 2 && hiddenCount.theirs === shownCount.theirs, `with Show my tasks off on Trucking, Sharon sees two fewer of Rob's (k2 and k4) and the same of hers (${shownCount.yours} to ${hiddenCount.yours})`);
}

console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
