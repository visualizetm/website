#!/usr/bin/env node
/* The walkthrough's practice layer and its one reducer (portal next, docs/portal-approved/SPEC.md section 9;
 * src/clientapp/tour/practice.js), the pure half: what is practice, what answers it, every move of the walkthrough, what the bar says
 * and rings, where payments and files are on any portal, and the words against the approved design. The last part reads the source:
 * practice may never leave the browser, so answerPractice stands first in both doors and nothing in the tour's folder makes a write
 * of its own or keeps anything on the phone.
 *   node scripts/portal-practice-test.mjs     (PRACTICE_ROOT=<copy> reads the code from a copy, for portal-tour-guard-proof.mjs)
 * Both doors are wired, so WIRED stays true: a door that does not name answerPractice fails here, it is never told as waiting. */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { hooks } from './hook-run.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = process.env.PRACTICE_ROOT ? path.resolve(process.env.PRACTICE_ROOT) : repoRoot;
const WIRED = true;
let fails = 0; let passes = 0; const waits = [];
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (${JSON.stringify(a)})`);
const section = (t) => console.log(`\n${t}`);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const P = await import(pathToFileURL(path.join(ROOT, 'src/clientapp/tour/practice.js')).href);
const { memo, forget } = await import(pathToFileURL(path.join(ROOT, 'src/clientapp/memory.js')).href);
const T = await import(pathToFileURL(path.join(ROOT, 'src/shared/portalTour.js')).href);
const { COPY } = await import(pathToFileURL(path.join(ROOT, 'src/shared/copy.js')).href);
const { PRACTICE, EMPTY, turn, isPractice, answerPractice, tell, tourNow, onTour, nextOf, findPages, lineOf, listWay, ringOf, selectorOf, RINGS, practicePosts, WORDS } = P;
const run = (s, ...evs) => evs.reduce(turn, s);
const HEX = '507f1f77bcf86cd799439071';
const DAMIAN = { v: 1, steps: ['code', 'needs', 'task', 'approve', 'idea', 'find', 'message'], done: ['code'], started: false, on: {} };
const SHARON = { v: 1, steps: ['code', 'switch', 'needs', 'task', 'find', 'message'], done: ['code'], started: false, on: { task: 'b1', find: 'b2' } };

section('1. What is practice');
{
  ok(Object.values(PRACTICE).every(id => id.startsWith('practice-')) && new Set(Object.values(PRACTICE)).size === 6, 'six practice ids, each its own, each starting with practice-');
  const practice = [{ action: 'practice', id: PRACTICE.item }, { action: 'task_add', title: 'x', who: 'me', id: PRACTICE.task }, { action: 'task_done', listId: 'practice', itemId: PRACTICE.task, done: true }, { postId: PRACTICE.one, action: 'approve' }, { postId: PRACTICE.two, action: 'request-change', note: '', reason: 'words' }, { action: 'suggest', kind: 'post', subject: 'x', id: PRACTICE.idea }, { action: 'message', text: 'hi', id: PRACTICE.message }];
  ok(practice.every(isPractice), 'every write the walkthrough\'s own controls make is practice');
  const real = [{ postId: HEX, action: 'approve' }, { postId: HEX, action: 'request-change', note: 'practice-1' }, { action: 'task_done', listId: 'fromclient', itemId: 'r_8f3a1c', done: true }, { action: 'task_add', title: 'practice-task', who: 'me' }, { action: 'message', text: 'practice-message' }, { action: 'approve', id: HEX }, { action: 'form_save', id: HEX, answers: { a: 'practice-item' } }, { action: 'tour', step: 'needs' }, { action: 'tour', finish: true }, { action: 'suggest', subject: 'practice-idea' }, { action: 'task_done', listId: 'practice-list', itemId: 't1', done: true }, { action: 'approve', id: 'my-practice-1' }, { action: 'approve', id: 'Practice-1' }, { action: 'push_on', subscription: { id: 'practice-1' } }];
  ok(real.every(b => !isPractice(b)), 'a real one never is, whatever its words say: real ids, a task called practice-task, the walkthrough\'s own saves');
  ok([null, undefined, '', 'practice-1', 7, {}, { id: null }, { id: ['practice-1'] }, { postId: { toString: () => 'practice-1' } }].every(b => !isPractice(b)), 'and nothing odd counts as one');
  ok(real.every(b => answerPractice(b) === null), 'a real write is never answered here: it goes on its way');
}

section('2. The practice posts');
{
  const posts = practicePosts('2026-12-30');
  eq(posts.map(p => [p.id, p.date, p.status, p.kind, p.format, p.shape]), [[PRACTICE.one, '2026-12-31', 'review', 'post', 'portrait', 1], [PRACTICE.two, '2027-01-01', 'review', 'post', 'portrait', 2]], 'two, waiting, for tomorrow and the day after, so they stay in this order over a new year too');
  ok(!/https?:|\/\/|data:|blob:|\.(png|jpe?g|webp|svg|mp4)/i.test(JSON.stringify(posts)) && posts.every(p => p.imageUrl === '' && p.slides.length === 0), 'no url of any kind in them');
  eq(posts.map(p => p.note), ['Is this one good to go?', 'Pretend something is off here.'], 'each says what to practise');
}

section('3. The moves');
{
  const ready = run(EMPTY, { t: 'read', tour: DAMIAN });
  const on = (step, ...evs) => run(ready, { t: 'start', step }, ...evs);
  /* read */
  eq([ready.plan, ready.done, ready.saved], [{ steps: DAMIAN.steps, on: {} }, ['code'], ['code']], 'read: their steps and what is done, from the server');
  ok(turn(ready, { t: 'read', tour: JSON.parse(JSON.stringify(DAMIAN)) }) === ready, 'read: the same answer again changes nothing at all');
  const more = turn(on('task'), { t: 'read', tour: { ...DAMIAN, done: ['code', 'needs'] } });
  ok(more.step === 'task' && more.done.join() === 'code,needs' && more.saved.join() === 'code,needs', 'read: another phone\'s step joins, and the step under way goes on');
  const ahead = turn(run(on('needs'), { t: 'practice', body: { id: PRACTICE.item } }), { t: 'read', tour: DAMIAN });
  ok(ahead.done.includes('needs') && !ahead.saved.includes('needs'), 'read: what is done here and not saved yet is kept, and still waits to be saved');
  ok(turn(EMPTY, { t: 'read', tour: null }) === EMPTY, 'read: none, and none before: nothing');
  eq(turn(on('approve'), { t: 'read', tour: null }), { ...EMPTY, over: true }, 'read: finished on another phone, this one ends quietly');
  const over = turn(ready, { t: 'over' }); const again = turn(ready, { t: 'replay', tour: SHARON });
  ok(turn(over, { t: 'read', tour: DAMIAN }) === over && turn(again, { t: 'read', tour: null }) === again, 'read: once over in this visit, or while it is shown again, an answer moves nothing');
  /* start and leave */
  const mid = on('approve', { t: 'practice', body: { postId: PRACTICE.one, action: 'approve' } });
  eq([turn(mid, { t: 'start', step: 'approve' }), turn({ ...mid, key: 'k', task: { text: 'x' } }, { t: 'start', step: 'idea' })].map(s => [s.step, s.at, s.learned, s.key, s.task]), [['approve', 0, false, '', null], ['idea', 0, false, '', null]], 'start: from any place, always at the step\'s beginning');
  const left = turn(mid, { t: 'leave' });
  ok(left.step === '' && left.at === 0 && left.plan === mid.plan && left.done === mid.done && nextOf(left) === 'needs' && turn(left, { t: 'leave' }) === left, 'leave: the step waits, what is done stays, and leaving twice is nothing');
  /* needs */
  let s = on('needs', { t: 'practice', body: { action: 'practice', id: PRACTICE.item } });
  ok(s.learned && s.done.join() === 'code,needs' && nextOf(s) === 'task', 'needs: Got it on the practice item finishes it');
  /* task */
  s = on('task', { t: 'practice', body: { action: 'task_add', title: ' Send Rob my logo ', who: 'rob', id: PRACTICE.task } });
  ok(s.at === 1 && !s.learned && JSON.stringify(s.task) === JSON.stringify({ text: 'Send Rob my logo', who: 'rob', done: false }), `task: adding one puts it on the list, not done yet (${JSON.stringify(s.task)})`);
  const tick = (done) => ({ t: 'practice', body: { action: 'task_done', listId: 'practice', itemId: PRACTICE.task, done } });
  const t2 = turn(s, tick(true));
  ok(t2.learned && t2.task.done && t2.done.includes('task'), 'task: ticking it finishes the step');
  ok(turn(on('task'), tick(true)).learned === false, 'task: a tick before there is one does nothing');
  const t3 = turn(t2, tick(false));
  ok(t3.learned && t3.task.done === false && t3.done.includes('task') && turn(t2, tick(true)) === t2, 'task: unticking it after that is only the box: the step stays done');
  /* approve */
  const one = (action) => on('approve', { t: 'practice', body: { postId: PRACTICE.one, action } });
  ok(one('approve').at === 1 && one('request-change').at === 1 && !one('approve').learned, 'approve: either answer on the first post moves on, and it is not done yet');
  eq([turn(one('approve'), { t: 'look', n: 2 }).at, turn(one('approve'), { t: 'look', n: 1 }).at, turn(on('approve'), { t: 'look', n: 2 }).at, turn(on('idea'), { t: 'look', n: 2 }).at], [2, 1, 0, 0], 'approve: the second post on screen moves on again, and only then');
  const two = run(one('approve'), { t: 'look', n: 2 }, { t: 'practice', body: { postId: PRACTICE.two, action: 'request-change' } });
  ok(two.learned && two.done.includes('approve') && run(one('approve'), { t: 'look', n: 2 }, { t: 'practice', body: { postId: PRACTICE.two, action: 'approve' } }).learned, 'approve: either answer on the second one finishes it');
  /* idea and message */
  ok(on('idea', { t: 'practice', body: { action: 'suggest', id: PRACTICE.idea } }).learned && on('message', { t: 'practice', body: { action: 'message', id: PRACTICE.message } }).learned, 'idea and message: sending the practice one finishes each');
  /* anything else */
  const others = [['needs', { postId: PRACTICE.one, action: 'approve' }], ['idea', { action: 'message', id: PRACTICE.message }], ['message', { action: 'suggest', id: PRACTICE.idea }], ['approve', { action: 'task_add', id: PRACTICE.task }], ['find', { id: PRACTICE.item }], ['switch', { id: PRACTICE.item }]];
  ok(others.every(([step, body]) => { const at = on(step); return turn(at, { t: 'practice', body }) === at; }) && turn(ready, { t: 'practice', body: { id: PRACTICE.item } }) === ready, 'a practice write of another step, or with none running, moves nothing');
  /* arrive */
  ok(['switch', 'find'].every(step => { const a = on(step, { t: 'arrive', key: 'abc' }); return a.learned && a.key === 'abc' && a.done.includes(step); }), 'arrive: switching and finding finish by getting there, on that very page');
  ok(['needs', 'task', 'approve', 'idea', 'message', ''].every(step => { const a = step ? on(step) : ready; return turn(a, { t: 'arrive', key: 'abc' }) === a; }) && turn(on('find', { t: 'arrive', key: 'a' }), { t: 'arrive', key: 'b' }).key === 'a', 'arrive: no other step does, and the first arrival stands');
  /* saved, end, over, replay, nonsense */
  const kept = turn(ready, { t: 'saved', id: 'needs' });
  ok(kept.saved.join() === 'code,needs' && turn(kept, { t: 'saved', id: 'needs' }) === kept && turn(EMPTY, { t: 'saved', id: 'needs' }) === EMPTY, 'saved: once each, and an answer that lands after Sign out marks nothing');
  eq([turn(two, { t: 'end' }), turn(two, { t: 'over' })], [{ ...EMPTY, over: true, step: 'end' }, { ...EMPTY, over: true }], 'end and over: nothing is left of the visit but that it is over');
  const r = turn(over, { t: 'replay', tour: SHARON });
  eq([r.replay, r.over, r.plan.steps, r.plan.on, r.done, r.saved, r.step], [true, false, SHARON.steps, SHARON.on, ['code'], ['code'], ''], 'replay: from the first step again, even after it is over');
  ok(turn(r, { t: 'end' }).replay === false && turn(ready, { t: 'replay' }) === ready, 'replay: it ends like the first time, and with no steps to show there is none');
  ok([undefined, null, {}, { t: 'toString' }].every(ev => turn(ready, ev) === ready), 'an event nobody named moves nothing');
  ok(Object.isFrozen(EMPTY) && EMPTY.done.join() === 'code' && EMPTY.step === '', 'and the start is never changed by any of it');
  /* the whole thing, both of them */
  const walk = (tour) => { let w = run(EMPTY, { t: 'read', tour }); const order = [];
    const doIt = { switch: [{ t: 'arrive', key: 'a' }], find: [{ t: 'arrive', key: 'b' }], needs: [{ t: 'practice', body: { id: PRACTICE.item } }], task: [{ t: 'practice', body: { action: 'task_add', title: 'x', id: PRACTICE.task } }, tick(true)], approve: [{ t: 'practice', body: { postId: PRACTICE.one } }, { t: 'look', n: 2 }, { t: 'practice', body: { postId: PRACTICE.two } }], idea: [{ t: 'practice', body: { id: PRACTICE.idea } }], message: [{ t: 'practice', body: { id: PRACTICE.message } }] };
    for (let id = nextOf(w); id && order.length < 9; id = nextOf(w)) { order.push(id); w = run(w, { t: 'start', step: id }, ...doIt[id]); if (!w.learned) return ['stuck', id]; }
    return order; };
  eq(walk(DAMIAN), DAMIAN.steps.slice(1), 'from the first step to the last, Damian\'s seven in order');
  eq(walk(SHARON), SHARON.steps.slice(1), 'and Sharon\'s six');
  ok(T.TOUR_STEPS.every(id => WORDS.steps[id]) && Object.keys(WORDS.steps).join() === T.TOUR_STEPS.join() && T.TOUR_STEPS.filter(id => id !== 'code').every(id => WORDS.say[id]?.go && WORDS.say[id]?.why), 'every step there is has its name, its line and its reason');
}

section('4. The store and the answer');
{
  forget(); let heard = 0; const stop = onTour(() => { heard += 1; });
  ok(tourNow() === EMPTY, 'it starts empty');
  const a = answerPractice({ action: 'message', text: 'hi', id: PRACTICE.message });
  ok(a?.ok === true && a.status === 200 && a.practice === true && JSON.stringify(a.data) === '{}' && tourNow() === EMPTY && heard === 0, 'with no step running a practice write is still answered here, and changes nothing');
  tell({ t: 'read', tour: DAMIAN }); tell({ t: 'read', tour: DAMIAN });
  ok(heard === 1 && memo('tour').get('t') === tourNow(), 'a change is told once, an answer that changes nothing is not told, and it lives in the memory Sign out empties');
  tell({ t: 'start', step: 'needs' }); answerPractice({ action: 'practice', id: PRACTICE.item });
  ok(heard === 3 && tourNow().learned && tourNow().done.includes('needs'), 'a practice write is what finishes the step');
  stop(); tell({ t: 'leave' });
  ok(heard === 3, 'and nobody hears after they stop');
  forget();
  ok(tourNow() === EMPTY, 'Sign out leaves nothing of it');
}

section('5. Where payments and files are');
const tabs = [{ id: 'home', label: 'Home', path: '/' }, { id: 'posts', label: 'Posts', path: '/posts' }, { id: 'project', label: 'Project', path: '/project' }, { id: 'money', label: 'Money', path: '/money' }, { id: 'files', label: 'Files', path: '/files' }];
const card = (ref) => ({ id: `b-${ref}`, type: 'card', ref });
const built = (list) => ({ tabs: list.map(([id, label], i) => ({ id, label, path: i ? `/t/${id}` : '/' })), layout: { tabs: list.map(([id, name, blocks]) => ({ id, name, blocks })) } });
{
  const at = (f) => [f.from?.id || '', f.to?.id || '', f.go, f.why];
  eq(at(findPages(tabs, null)), ['money', 'files', 'This is where you pay. Now open Files.', 'Finished files land here, and they are yours to keep.'], 'his four pages: Money, then Files');
  let b = built([['main', 'Trucking', []], ['bills', 'Bills', [{ id: 'x', type: 'text' }, card('pay')]], ['dl', 'Downloads', [card('files')]]]);
  eq(at(findPages(b.tabs, b.layout)), ['bills', 'dl', 'This is where you pay. Now open Downloads.', 'Finished files land here, and they are yours to keep.'], 'both, on pages of his: the first with a card of it, by the page\'s own name');
  b = built([['main', 'Trucking', [card('invoices'), card('brand_kit')]], ['more', 'More', []]]);
  eq(at(findPages(b.tabs, b.layout)), ['main', '', 'You pay here, and your finished files are on this page too.', 'You pay here, and your finished files are on this page too.'], 'both on one page: they have arrived');
  b = built([['main', 'Home', []], ['money', 'Money', []]]);
  eq(at(findPages(b.tabs, b.layout)), ['money', '', 'This is where you pay.', 'This is where you pay.'], 'only payments: a page he kept by that name counts');
  b = built([['main', 'Home', []], ['p', 'Papers', [card('documents')]]]);
  eq(at(findPages(b.tabs, b.layout)), ['p', '', 'Finished files land here, and they are yours to keep.', 'Finished files land here, and they are yours to keep.'], 'only files');
  b = built([['main', 'Home', [card('needs_you')]], ['t', 'Trucks', []]]);
  eq(at(findPages(b.tabs, b.layout)), ['main', '', "When there's something to pay, it's the first thing on Home.", "When there's something to pay, it's the first thing on Home."], 'neither: his first page, and it says so');
  eq([findPages(undefined).from, findPages([], {}).to], [null, null], 'and nothing at all is no page, never a crash');
}

section('6. What the bar says and rings');
{
  const s0 = run(EMPTY, { t: 'read', tour: DAMIAN }); const find = findPages(tabs, null);
  const at = (step, n = 0, learned = false) => ({ ...s0, step, at: n, learned });
  const S = WORDS.say; const both = (s, o) => [lineOf(s, o), ringOf(s, o)];
  eq(both(at('switch')), [S.switch.go, 'switch'], 'switch: the name at the top left');
  eq(both(at('needs')), [S.needs.go, 'open'], 'needs: Open it on the card');
  eq(both(at('needs'), { onItem: true }), [S.needs.item, 'gotit'], 'needs: Got it on the item');
  eq([both(at('task')), both(at('task', 1))], [[S.task.go, 'add'], [S.task.tick, 'tick']], 'task: Add a task, then the box');
  eq([0, 1, 2].map(n => both(at('approve', n))), [[S.approve.go, 'approve'], [S.approve.next, 'next'], [S.approve.ask, 'ask']], 'approve: Approve, the next one, Ask for a change');
  eq(both(at('idea')), [S.idea.go, 'suggest'], 'idea: Suggest an idea');
  eq(both(at('find'), { find }), ['This is where you pay. Now open Files.', { tab: 'files' }], 'find: the page to open, in the menu');
  eq([both(at('message')), both(at('message'), { wide: true })], [[S.message.go, 'message'], [S.message.wide, 'message']], 'message: the red button on a phone, its name on a computer');
  ok(DAMIAN.steps.slice(1).concat('switch').every(step => lineOf(at(step, 0, true), { find }) === (step === 'task' ? S.task.why(WORDS.way.you) : S[step].why) && ringOf(at(step, 0, true), { find }) === ''), 'once a step is done it says why, and nothing is ringed');
  /* The way back to their own list is the row they will see: how many more under the first thing, all of them under our call, Your tasks with nothing else waiting, You on a page I built. */
  const some = [{}, {}, {}]; const wayOf = (...a) => lineOf(at('task', 0, true), { way: listWay(...a) });
  eq([wayOf(some), wayOf(some.slice(1)), wayOf(some, null, true), wayOf(some.slice(2)), wayOf([]), wayOf(undefined), wayOf(some, { tabs: [] })], ['"2 more things" on Home', '"1 more thing" on Home', '"3 more things" on Home', '"Your tasks" on Home', '"Your tasks" on Home', '"Your tasks" on Home', 'your initials and Needs you'].map(x => `To come back, tap ${x}. Your list is at the end.`), 'task done: the way back to the list names the row on their Home, or You on a page I built');
  ok(lineOf(EMPTY) === '' && ringOf(EMPTY) === '' && lineOf(at('end')) === '' && ringOf(null) === '', 'with no step it says and rings nothing');
  ok(Object.keys(RINGS).every(k => selectorOf(k) === RINGS[k]) && ['switch', 'open', 'gotit', 'add', 'tick', 'approve', 'next', 'ask', 'suggest', 'message'].join() === Object.keys(RINGS).sort((x, y) => ['switch', 'open', 'gotit', 'add', 'tick', 'approve', 'next', 'ask', 'suggest', 'message'].indexOf(x) - ['switch', 'open', 'gotit', 'add', 'tick', 'approve', 'next', 'ask', 'suggest', 'message'].indexOf(y)).join(), 'every ring it can ask for has its control');
  eq([selectorOf({ tab: 'files' }), selectorOf({ tab: 'x"] , body { display:none } [a="' }), selectorOf('toString'), selectorOf('')], ['.sh-tab[data-tab="files"], .pa-side-tab[data-tab="files"]', '', '', ''], 'a page\'s ring is its tab, and only a plain id ever reaches the stylesheet');
  /* The hooks are really in the files that draw them. */
  const drawn = [['src/clientapp/portal/PortalApp.jsx', 'className="pa-top-switch"'], ['src/clientapp/portal/Side.jsx', 'className="pa-side-switch"'], ['src/clientapp/tour/Tour.jsx', 'tw-open'], ['src/clientapp/tour/Tour.jsx', 'tw-got'], ['src/clientapp/portal/Tasks.jsx', 'data-action="task-add"'], ['src/clientapp/portal/Tasks.jsx', 'data-task={t.itemId}'], ['src/clientapp/portal/Tasks.jsx', '"pa-task-box"'], ['src/components/planner/Review.jsx', 'pl-approve"'], ['src/components/planner/Review.jsx', 'pl-next"'], ['src/components/planner/Review.jsx', 'pl-ask"'], ['src/components/planner/Ideas.jsx', 'pl-suggest"'], ['src/clientapp/portal/PortalApp.jsx', 'className="pa-fab'], ['src/clientapp/portal/Side.jsx', 'pa-side-msg'], ['src/shell/TabBar.jsx', 'data-tab={n.id}'], ['src/clientapp/portal/Side.jsx', 'pa-side-tab']];
  const gone = drawn.filter(([f, hook]) => !fs.existsSync(path.join(ROOT, f)) || !read(f).includes(hook));
  ok(gone.length === 0, `every hook it rings is still in the file that draws it (${gone.map(g => g.join(' ')).join('; ') || `${drawn.length} of ${drawn.length}`})`);
}

section('7. The words');
{
  /* Every line of the design's own table, word for word. */
  const src = fs.readFileSync(path.join(repoRoot, 'docs/portal-approved/code/logic.js'), 'utf8');
  const table = /const CO = (\{.*\});/.exec(src)?.[1] || '';
  const theirs = [...table.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map(m => m[1] ?? m[2]).filter(x => x.length > 3);
  const said = Object.values(WORDS.say).flatMap(o => Object.values(o).map(v => (typeof v === 'function' ? v('Files') : v)));
  /* Two lines changed after people took the walkthrough (decisions 127 and 156): they looked for the list, and one reached for the red Pay button. */
  const NOW = { "That's your own list. Pick Rob when you add one and it goes to me.": WORDS.say.task.why('Files'), 'Tap the red button and write me anything.': WORDS.say.message.go };
  ok(WORDS.say.task.why('your initials') === 'To come back, tap your initials. Your list is at the end.' && WORDS.say.message.go === 'Tap the round red button and write me anything.' && Object.keys(NOW).every(l => theirs.includes(l)), 'the two lines that changed say where the list is and which red button');
  const missing = theirs.filter(l => !said.includes(NOW[l] || l));
  ok(theirs.length === 19 && missing.length === 0, `all ${theirs.length} lines of the design's, word for word but those two (${missing.join(' | ') || 'none missing'})`);
  const extra = said.filter(l => !theirs.includes(l) && !Object.values(NOW).includes(l));
  eq(extra.sort(), [WORDS.say.find.both, WORDS.say.find.none, WORDS.say.find.pay].sort(), 'and three more, only for a portal he arranged his own way');
  const all = []; const walk = (v) => { if (typeof v === 'string') all.push(v); else if (typeof v === 'function') all.push(String(v(2, 7))); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(WORDS);
  ok(!all.some(l => /[\u2014\u2013]/.test(l)), `no em dash in any of it (${all.length} lines)`);
  const never = /\b(we|our|us|module|block|asset|pending|submit|simply|oops|please note|Rob needs)\b/i;
  ok(!all.some(l => never.test(l)), `nor a word they never read (${all.filter(l => never.test(l)).join(' | ') || 'none'})`);
  ok(COPY.clientApp.tour === WORDS, 'they are read from the client\'s own words, in one place');
}

section('8. The first welcome: a save that fails is sent again, and the welcome does not come back meanwhile');
{
  const NEW = { ...DAMIAN, started: false, done: ['code'] }; const hear = (s, tour) => turn(s, { t: 'read', tour });
  const fresh = hear(EMPTY, NEW); const met = turn(fresh, { t: 'met' });
  ok(fresh.met === false && fresh.saved.join() === 'code' && met.met === true && !met.saved.includes('code') && met.done.includes('code') && turn(met, { t: 'met' }) === met, 'their tap: the code is still to be saved, once');
  ok(hear(met, NEW) === met && hear(met, { ...NEW, started: true }).saved.includes('code') && turn(met, { t: 'saved', id: 'code' }).saved.includes('code'), 'an answer that says nobody began does not count it as saved, one that says they did does');
  ok([{ t: 'over' }, { t: 'end' }, { t: 'replay', tour: NEW }].every(ev => turn(met, ev).met === true), 'and it stays answered whatever comes after it in this visit');
  const H = await hooks({ root: ROOT, from: { 'src/clientapp/tour/useTour.js': ['useTour'] } });
  const visit = async (readOnly) => {
    const sent = []; let online = false; const loc = { pathname: '/', key: 'k', state: null };
    const o = { data: { tour: NEW }, state: 'ready', route: { screen: 'home', id: '', focused: false }, rel: '/', tab: 'home', tabs, layout: null, bizId: '', readOnly, wide: false, location: loc, api: '/api/portal',
      post: async (b) => { sent.push(b.step); return online ? { ok: true, status: 200 } : { ok: false, status: 0 }; }, goApp() {}, reload() {}, toast: { error() {} } };
    const wait = () => new Promise(r => { setTimeout(r, 5); });
    const h = H.run(() => H.useTour({ ...o })); await wait(); const before = [h.out.met, sent.length];
    h.out.meet(); await wait(); const off = [h.out.met, sent.join()];
    o.data = { tour: { ...NEW } }; h.bump(); await wait(); const again = [h.out.met, sent.join()]; // the app read the door again, still offline
    online = true; o.data = { tour: { ...NEW } }; h.bump(); await wait(); const on = [h.out.met, sent.join()];
    o.data = { tour: { ...NEW, started: true } }; h.bump(); await wait(); const last = sent.join(); h.unmount();
    return [before, off, again, on, last];
  };
  eq(await visit(false), [[false, 0], [true, 'code'], [true, 'code,code'], [true, 'code,code,code'], 'code,code,code'], 'the save goes out at the tap and again on each read until it gets through, then never again');
}
{
  const H = await hooks({ root: ROOT, from: { 'src/clientapp/tour/useTour.js': ['useTour'] } }); // a store of its own
  let posts = 0; const h = H.run(() => H.useTour({ data: { tour: { ...DAMIAN, started: false } }, state: 'ready', route: { screen: 'home', id: '', focused: false }, rel: '/', tab: 'home', tabs, layout: null, bizId: '', readOnly: true, location: { pathname: '/', key: 'k', state: null }, api: '/x', post: async () => { posts += 1; return { ok: true }; }, goApp() {}, reload() {}, toast: {} }));
  h.out.meet(); await new Promise(r => { setTimeout(r, 5); }); ok(h.out.met === true && posts === 0, 'and in my preview it goes nowhere'); h.unmount();
  const app = read('src/clientapp/portal/PortalApp.jsx');
  ok(/const notWelcomed = !!data\?\.tour && !data\.tour\.started && !tour\.met;/.test(app) && !/useCallback|post\(/.test(read('src/clientapp/portal/FirstTime.jsx')), 'the portal asks the visit too, and the welcome has no save of its own');
}

section('9. Practice never leaves the browser');
{
  /* The body of the function a door opens with, its comments aside. */
  const bodyOf = (file, open) => { const src = read(file); const i = src.indexOf(open); return i < 0 ? '' : src.slice(i + open.length).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').trim(); };
  const FIRST = /^const (\w+) = answerPractice\(body\);\s*if \(\1\) return \1;/;
  for (const [door, file, open] of [['the portal\'s post', 'src/clientapp/portal/PortalApp.jsx', 'const post = useCallback(async (body) => {'], ['the planner\'s write', 'src/clientapp/posts/usePosts.js', 'const write = useCallback(async (body) => {']]) {
    const body = bodyOf(file, open);
    ok(!!body, `${door} is where this looks for it (${file})`);
    if (!/answerPractice/.test(read(file)) && !WIRED) { waits.push(`${door} (${file}): answerPractice is not in it yet`); continue; }
    ok(FIRST.test(body), `answerPractice is the first thing ${door} does, before the preview's check and before any request`);
    ok(/import \{[^}]*\banswerPractice\b[^}]*\} from '\.\.\/tour\/practice(\.js)?'/.test(read(file)), `${door} takes it from the tour's own file`);
    const rest = body.replace(FIRST, '');
    ok(rest.search(/if \(readOnly\)/) >= 0 && rest.search(/if \(readOnly\)/) < rest.search(/fetch\(/), `and my preview's own check still stands before the request, in ${door}`);
  }
  const files = fs.readdirSync(path.join(ROOT, 'src/clientapp/tour')).filter(f => /\.jsx?$/.test(f));
  const found = files.filter(f => /\bfetch\b|sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|document\.cookie/.test(read(`src/clientapp/tour/${f}`)));
  ok(files.length >= 3 && found.length === 0, `nothing in the tour's folder makes a request of its own or keeps anything on the phone (${files.join(', ')}${found.length ? `: ${found.join(', ')}` : ''})`);
  const imports = read('src/clientapp/tour/practice.js').match(/from '([^']+)'/g) || [];
  ok(imports.every(i => /\.js'$/.test(i)) && !imports.some(i => /react/.test(i)), `the store and the reducer are plain, with no React in them (${imports.join(', ')})`);
}

if (waits.length) console.log(`\n${waits.length} waiting for the wiring, not checked:\n${waits.map(w => `  wait ${w}`).join('\n')}`);
console.log(`\n${passes} passed, ${fails} failed${waits.length ? `, ${waits.length} waiting` : ''}`);
process.exit(fails ? 1 : 0);
