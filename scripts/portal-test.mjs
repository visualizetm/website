#!/usr/bin/env node
/* The client portal against the real handlers (client portal, prompt 1): the token, the whitelist, the module
 * states, documents, the PIN and its limit, the sensitive gate, the 404s.
 * Portal asks (docs/PORTAL-ASKS-DECISIONS.md, C2 and C3): her tasks, against the real door on an in-memory db:
 *   task_add       who me (client: true, on the fromclient list named From <first name>, made once) and who rob (client
 *                  false, shared, addedBy client, one push to Rob titled <First> added a task for you with no task text);
 *                  the title caps (empty, whitespace, 121 characters, tags stripped); who only me or rob; another client's
 *                  biz 404; a business on the account lands on that business's own lead; the 31st add in a day is 429
 *   task_done      she ticks the one she made for herself, never the one she made for Rob (404)
 *   the read       GET ?view=tasks: mine and rob with addedBy, a private task never shows, hideRob empties rob; the plain
 *                  GET keeps its keys and the Main portal carries no tasks
 *   progress       the progress card's stages carry line (Rob's stageNotes or a default) and at from that stage's own stamp
 *   the preview    Rob's view=tasks preview stamps nothing and the preview route takes no task write; the door with no
 *                  session is 401
 *   node scripts/portal-test.mjs        (PORTAL_ROOT=<copy> reads api/ from a copy, for scripts/portal-asks-guard-proof.mjs;
 *                                        ASKS_ONLY=1 runs only the portal asks checks) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { runPortal, repoRoot } from './portal-lib.mjs';
import { clientSignIn } from './client-signin.mjs';

const ROOT = process.env.PORTAL_ROOT ? path.resolve(process.env.PORTAL_ROOT) : repoRoot;

async function runAsks(apiSrc) {
  const results = [];
  const ok = (c, m) => results.push({ ok: !!c, msg: m });
  const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[String(k).toLowerCase()] = v; }, send(p) { this._body = String(p); try { this._json = JSON.parse(this._body); } catch { this._json = null; } this.headersSent = true; return this; }, end() { this.headersSent = true; return this; } });
  const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'portal-asks-')); const apiDst = path.join(tmp, 'api');
  fs.cpSync(apiSrc, apiDst, { recursive: true });
  fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
  fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__asksRob ||= []).push({ ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__asksClient ||= []).push({ leadId: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { return { ok: true }; }\n");
  process.env.SESSION_SECRET = 'test-not-real'; delete process.env.VERCEL; delete process.env.VAPID_PRIVATE_KEY;
  const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
  try {
    const { _stores, _reset } = await load('_lib/mongo.js');
    const showcase = (await load('showcase.js')).default;
    const adminIndex = (await load('admin/index.js')).default;
    const { signSession } = await load('_lib/auth.js');
    const cookie = `vz_admin=${signSession()}`;
    const signIn = clientSignIn({ load, stores: _stores });
    let ip = 1;
    const call = async (method, query, body, c) => { const req = { method, query: { r: 'portal', ...query }, body, headers: { ...(c ? { cookie: c } : {}), 'x-forwarded-for': `198.51.100.${(ip++ % 200) + 1}` }, url: '/api/portal', socket: {} }; const res = fakeRes(); try { await showcase(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
    const door = (body, c) => call('POST', {}, body, c);
    const read = (query, c) => call('GET', query, undefined, c);
    const preview = async (method, query, body) => { const req = { method, query: { r: 'client-app', ...query }, body, headers: { cookie }, url: '/api/admin/index?r=client-app', socket: {} }; const res = fakeRes(); try { await adminIndex(req, res); } catch (e) { res._status = 599; res._json = { thrown: String(e?.message || e) }; } return res; };
    const rob = () => (globalThis.__asksRob ||= []);

    const H = '5f0000000000000000000a01', K = '5f0000000000000000000a02', X = '5f0000000000000000000a03', W = '5f0000000000000000000a04';
    _reset();
    _stores.call_leads = [
      { _id: H, business: 'Legacy Therapy', askFor: 'Sharon Hill', stage: 'client', portal: { token: 'ptokSHARONSHARONSHARON0001', modules: {}, businesses: [H, K] }, checklists: [
        { id: 'rl', name: 'Build', items: [
          { id: 'r1', text: 'Build the contact page', share: true, client: false },
          { id: 'r2', text: 'Private pricing check', share: false, client: false },
          { id: 'c1', text: 'Send your logo files', client: true },
        ] },
      ] },
      { _id: K, business: 'Thomas Trucking', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: true }, checklists: [] },
      { _id: X, business: 'Other Co', askFor: 'Pat Doe', stage: 'client', portal: { token: 'ptokOTHEROTHEROTHEROT0002', modules: {} }, checklists: [] },
      { _id: W, business: 'Busy Co', askFor: 'Wes Long', stage: 'client', portal: { token: 'ptokBUSYBUSYBUSYBUSYB0003', modules: {} }, checklists: [] },
    ];
    _stores.projects = []; _stores.settings = [{ _id: 'profile', name: 'Rob' }];
    const L = (id) => _stores.call_leads.find(l => String(l._id) === id);
    const fromList = (id) => (L(id).checklists || []).find(l => l.id === 'fromclient');
    const itemsOf = (id) => (L(id).checklists || []).flatMap(l => l.items || []);
    const cH = await signIn('ptokSHARONSHARONSHARON0001'); const cW = await signIn('ptokBUSYBUSYBUSYBUSYB0003');
    ok(!!cH && !!cW, 'the clients sign in through the real code door');

    /* the door with no session is 401, whatever it asks */
    let r = await door({ action: 'task_add', title: 'Call the bank', who: 'me' });
    ok(r._status === 401 && !fromList(H), `task_add with no session is 401 and writes nothing (${r._status})`);

    /* who me */
    rob().length = 0;
    r = await door({ action: 'task_add', title: 'Call the bank', who: 'me' }, cH);
    const meItem = itemsOf(H).find(t => t.text === 'Call the bank');
    ok(r._status === 200 && r._json?.ok === true && r._json.task?.listId === 'fromclient' && r._json.task?.who === 'me' && r._json.task?.done === false && r._json.task?.text === 'Call the bank' && r._json.line === 'Added. It is on your list.', `who me: answers the task on fromclient and the line (${r._status} ${JSON.stringify(r._json)})`);
    ok(fromList(H)?.name === 'From Sharon' && meItem && meItem.client === true && !meItem.share && meItem.addedBy === 'client' && !meItem.due, `it lands on her own list From Sharon: client true, not shared, addedBy client, no due (${JSON.stringify(meItem)})`);
    ok(r._json?.task?.itemId === meItem?.id, 'the answer names the item it wrote');
    ok(rob().length === 0, 'a task she keeps for herself pushes nothing');
    r = await door({ action: 'task_add', title: 'Pick the photos', who: 'me' }, cH);
    ok(r._status === 200 && (L(H).checklists || []).filter(l => l.id === 'fromclient').length === 1 && fromList(H).items.length === 2, 'a second add lands in the same list, made once');

    /* who rob */
    const ROB_TASK = 'Swap the hero photo for the new truck';
    r = await door({ action: 'task_add', title: ROB_TASK, who: 'rob' }, cH);
    const robItem = itemsOf(H).find(t => t.text === ROB_TASK);
    ok(r._status === 200 && r._json?.task?.who === 'rob' && r._json.line === 'Added. I will see it on my list.', `who rob: answers the line (${r._status} ${r._json?.line})`);
    ok(robItem && !robItem.client && robItem.share === true && robItem.addedBy === 'client' && !!robItem.due && fromList(H).items.some(t => t.id === robItem.id), `it lands on From Sharon as client false, shared, addedBy client, due today (${JSON.stringify(robItem)})`);
    ok(rob().length === 1 && rob()[0].title === 'Sharon added a task for you' && rob()[0].body === 'Open their tasks to see it.' && rob()[0].category === 'client', `one push to Rob: Sharon added a task for you (${rob().length} ${rob()[0]?.title})`);
    ok(!JSON.stringify(rob()).includes('hero photo') && !JSON.stringify(rob()).includes('truck'), 'the push carries no task text');

    /* the title caps */
    const before = fromList(H).items.length;
    for (const [t, why] of [['', 'an empty title'], ['    \n\t ', 'a title of whitespace only'], ['x'.repeat(121), 'a title of 121 characters']]) {
      r = await door({ action: 'task_add', title: t, who: 'me' }, cH);
      ok(r._status === 400 && typeof r._json?.error === 'string' && fromList(H).items.length === before, `${why} is 400 and writes nothing (${r._status})`);
    }
    r = await door({ action: 'task_add', title: 'y'.repeat(120), who: 'me' }, cH);
    ok(r._status === 200 && itemsOf(H).some(t => t.text === 'y'.repeat(120)), 'a title of exactly 120 characters is fine');
    r = await door({ action: 'task_add', title: '  <b>Send</b>   the <script>x</script>insurance   card  ', who: 'me' }, cH);
    const tagged = itemsOf(H).find(t => t.id === r._json?.task?.itemId);
    ok(r._status === 200 && tagged && !/[<>]/.test(tagged.text) && /^Send the .*insurance card$/.test(tagged.text) && !/\s{2}/.test(tagged.text), `tags are stripped and the whitespace folded and trimmed (${JSON.stringify(tagged?.text)})`);

    /* who values */
    const nowCount = fromList(H).items.length;
    for (const who of ['them', 'ME', '', undefined, ['me'], { $ne: '' }]) {
      r = await door({ action: 'task_add', title: 'A task', who }, cH);
      ok(r._status === 400 && fromList(H).items.length === nowCount, `who ${JSON.stringify(who)} is 400 (${r._status})`);
    }

    /* another client's biz, and a business on the account */
    r = await door({ action: 'task_add', biz: X, title: 'Not mine', who: 'me' }, cH);
    ok(r._status === 404 && !fromList(X) && !itemsOf(H).some(t => t.text === 'Not mine'), `another client's biz is 404 and writes nowhere (${r._status})`);
    r = await door({ action: 'task_add', biz: { $ne: '' }, title: 'Operator', who: 'me' }, cH);
    ok(r._status === 404 && !_stores.call_leads.some(l => (l.checklists || []).some(c => (c.items || []).some(t => t.text === 'Operator'))), `an operator as biz is the same 404 (${r._status})`);
    const homeCount = fromList(H).items.length;
    r = await door({ action: 'task_add', biz: K, title: 'Load the trailer photos', who: 'me' }, cH);
    ok(r._status === 200 && fromList(K)?.name === 'From Sharon' && fromList(K).items.some(t => t.text === 'Load the trailer photos' && t.client === true) && fromList(H).items.length === homeCount, `a business on the account lands on that business's own lead (${r._status})`);

    /* ticking: hers yes, the one she made for Rob never */
    r = await door({ action: 'task_done', listId: 'fromclient', itemId: meItem.id, done: true }, cH);
    ok(r._status === 200 && itemsOf(H).find(t => t.id === meItem.id)?.done === true, `she ticks the task she made for herself (${r._status})`);
    r = await door({ action: 'task_done', listId: 'fromclient', itemId: robItem.id, done: true }, cH);
    ok(r._status === 404 && !itemsOf(H).find(t => t.id === robItem.id)?.done, `she cannot tick the one she made for Rob (${r._status})`);
    r = await door({ action: 'task_done', listId: 'rl', itemId: 'r1', done: true }, cH);
    ok(r._status === 404 && !itemsOf(H).find(t => t.id === 'r1')?.done, "nor one of Rob's own");

    /* her tasks read: GET ?view=tasks */
    r = await read({ view: 'tasks' }, cH);
    const t = r._json?.tasks;
    ok(r._status === 200 && t && Array.isArray(t.mine) && Array.isArray(t.rob) && t.showRob === true, `the tasks read answers { tasks: { mine, rob, showRob } } (${r._status})`);
    const MINE_KEYS = 'addedBy,done,due,itemId,listId,owner,project,text'; const ROB_KEYS = 'addedBy,id,state,text';
    ok(t && t.mine.every(x => Object.keys(x).sort().join(',') === MINE_KEYS) && t.rob.every(x => Object.keys(x).sort().join(',') === ROB_KEYS), `mine and rob carry exactly their keys (${t ? Object.keys(t.mine[0] || {}).sort().join(',') + ' / ' + Object.keys(t.rob[0] || {}).sort().join(',') : ''})`);
    ok(t && t.mine.some(x => x.itemId === 'c1' && x.addedBy !== 'client') && t.mine.some(x => x.itemId === meItem.id && x.addedBy === 'client' && x.done === true && x.listId === 'fromclient'), 'mine: the task Rob set for her and the ones she added, with addedBy');
    ok(t && !t.mine.some(x => x.itemId === robItem.id) && !t.mine.some(x => x.itemId === 'r1'), "mine holds nothing of Rob's");
    ok(t && t.rob.some(x => x.text === 'Build the contact page' && x.addedBy !== 'client') && t.rob.some(x => x.text === ROB_TASK && x.addedBy === 'client'), "rob: what Rob shared and what she added for him, with addedBy");
    ok(t && !JSON.stringify(t).includes('Private pricing check'), 'a task Rob keeps private never shows');
    ok(t && t.rob.every(x => ['next', 'progress', 'done'].includes(x.state)), 'every rob row has a state');
    r = await read({ view: 'tasks', biz: X }, cH);
    ok(r._status === 404, "another client's biz on the tasks read is 404");
    r = await read({ view: 'tasks', biz: K }, cH);
    ok(r._status === 200 && r._json?.tasks?.mine?.some(x => x.text === 'Load the trailer photos') && !r._json.tasks.mine.some(x => x.text === 'Call the bank'), "a business's tasks read is that business's own");
    r = await read({ view: 'tasks' });
    ok(r._status === 401, 'the tasks read with no session is 401');
    r = await read({}, cH);
    ok(r._status === 200 && !('tasks' in (r._json || {})), 'the Main portal read (two businesses) carries no tasks');
    r = await read({ biz: H }, cH);
    ok(r._status === 200 && !('tasks' in (r._json || {})), 'the business read keeps its own keys (decision 11): no tasks key');

    /* "Show my tasks to them" off: hideRob on the tasks block */
    L(H).portal.layout = { tabs: [{ id: 't1', name: 'Home', icon: 'home', blocks: [{ id: 'b1', type: 'tasks', hideRob: true }] }] };
    r = await read({ view: 'tasks' }, cH);
    ok(r._status === 200 && r._json?.tasks?.rob?.length === 0 && r._json.tasks.showRob === false && r._json.tasks.mine.length > 0, 'a tasks block with hideRob empties rob and keeps mine');
    delete L(H).portal.layout;

    /* the progress card's stages (C3): each carries line (Rob's stageNotes, else a plain default, 160 at most) and at, a stamp
     * already on the project for that stage only (createdAt for the first, deliveredAt for delivered), never an invented date */
    _stores.projects = [{ _id: 'pk1', leadId: K, name: 'Website', kind: 'website', stage: 'build', createdAt: '2026-11-02T15:00:00.000Z', stageNotes: { build: `I am building the six pages. ${'z'.repeat(200)}` } }];
    r = await read({ biz: K }, cH);
    const prog = (r._json?.cards || []).find(c => c.id === 'progress');
    const st = (id) => (prog?.stages || []).find(x => x.id === id);
    ok(r._status === 200 && prog && prog.stages.every(x => typeof x.line === 'string' && typeof x.at === 'string'), `the progress card's stages carry line and at (${r._status} ${prog ? prog.stages.length : 'no card'})`);
    ok(st('kickoff')?.at === '2026-11-02T15:00:00.000Z' && ['design', 'revisions', 'build', 'delivery', 'delivered'].every(id => !st(id) || st(id).at === ''), `the first stage's date is createdAt; every other stage with no stamp is '' (${JSON.stringify((prog?.stages || []).map(x => x.at))})`);
    ok(st('build')?.line.startsWith('I am building the six pages.') && st('build').line.length <= 160 && !!st('design')?.line, "Rob's line for a stage, cut to 160; a plain default for one he did not write");
    ok(!JSON.stringify(prog || {}).includes('"note"'), 'no note key in the card (decision 12)');
    _stores.projects[0].stage = 'delivered'; _stores.projects[0].deliveredAt = '2026-12-10T18:00:00.000Z';
    r = await read({ biz: K }, cH);
    const prog2 = (r._json?.cards || []).find(c => c.id === 'progress');
    const d2 = (prog2?.stages || []).find(x => x.id === 'delivered');
    ok(!prog2 || (d2 && d2.at === '2026-12-10T18:00:00.000Z'), `delivered carries deliveredAt when the card shows (${prog2 ? d2?.at : 'card hidden once delivered'})`);
    _stores.projects = [];

    /* Rob's preview: read only, stamps nothing, takes no write */
    const snap = JSON.stringify(_stores.call_leads);
    r = await preview('GET', { view: 'tasks', id: H });
    ok(r._status === 200 && Array.isArray(r._json?.tasks?.mine) && r._json.tasks.rob.some(x => x.text === ROB_TASK), `Rob's preview reads her tasks the way she does (${r._status})`);
    r = await preview('GET', { view: 'portal', id: H, biz: H });
    ok(r._status === 200 && JSON.stringify(_stores.call_leads) === snap, 'the preview reads stamp nothing');
    r = await preview('POST', {}, { action: 'task_add', id: H, title: 'From the preview', who: 'me' });
    ok(r._status >= 400 && JSON.stringify(_stores.call_leads) === snap, `the preview route takes no task write (${r._status})`);
    r = await preview('POST', {}, { action: 'task_done', id: H, listId: 'rl', itemId: 'c1', done: true });
    ok(r._status >= 400 && JSON.stringify(_stores.call_leads) === snap, 'nor a tick');

    /* the limiter: thirty adds a day per client, the 31st is 429 */
    let added = 0;
    for (let i = 1; i <= 30; i++) { const x = await door({ action: 'task_add', title: `Task ${i}`, who: 'me' }, cW); if (x._status === 200) added++; }
    r = await door({ action: 'task_add', title: 'Task 31', who: 'me' }, cW);
    ok(added === 30, `thirty adds in a day all land (${added})`);
    ok(r._status === 429 && !!r._headers['retry-after'] && !itemsOf(W).some(x => x.text === 'Task 31'), `the 31st add in a day is 429 with Retry-After (${r._status})`);
  } catch (e) {
    ok(false, `the portal asks checks threw: ${String(e?.stack || e).slice(0, 300)}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return results;
}

const results = [
  ...(process.env.ASKS_ONLY ? [] : await runPortal(path.join(ROOT, 'api'))),
  ...(await runAsks(path.join(ROOT, 'api'))).map(r => ({ ...r, msg: `asks: ${r.msg}` })),
];
let bad = 0;
for (const r of results) { console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.msg}`); if (!r.ok) bad++; }
console.log(bad ? `\n${bad} of ${results.length} checks failed.` : `\nAll ${results.length} checks pass.`);
process.exit(bad ? 1 : 0);
