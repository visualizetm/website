#!/usr/bin/env node
/* The service worker (public/sw.js) run in a sandbox with the browser's pieces stubbed: a push always shows a notification (Apple
 * revokes permission for a silent one), the payload's title, body and url are used, a tap focuses an open window and sends it to the
 * url or opens one, and a replaced subscription is made again and sent to the server.
 *   node scripts/sw-test.mjs */
import fs from 'fs';
import path from 'path';
import vm from 'node:vm';
const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const section = (t) => console.log(`\n${t}`);
const src = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');

/* A fresh worker per case, so what one case does never leaks into the next. */
function worker({ windows = [], fetchImpl, subscribeImpl, navigateFails = false, focusFails = false, openFails = false } = {}) {
  const listeners = {}; const log = { shown: [], fetches: [], opened: [], navigated: [], focused: [], subscribed: [], closed: 0 };
  const self = {
    addEventListener: (t, f) => { listeners[t] = f; },
    location: { origin: 'https://admin.visualizeclients.com' },
    skipWaiting: () => Promise.resolve(),
    registration: {
      showNotification: (title, opts) => { log.shown.push({ title, opts }); return Promise.resolve(); },
      pushManager: { subscribe: async (opts) => { log.subscribed.push(opts); return subscribeImpl ? subscribeImpl(opts) : { toJSON: () => ({ endpoint: 'https://push.example/new', keys: { p256dh: 'a', auth: 'b' } }) }; } },
    },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: async () => windows.map((w) => ({ ...w, focus: async () => { if (focusFails || w.focusFails) throw new Error('cannot focus'); log.focused.push(w.url); return w; }, navigate: async (u) => { if (navigateFails || w.navigateFails) throw new Error('cannot navigate'); log.navigated.push(u); } })),
      openWindow: async (u) => { if (openFails) throw new Error('cannot open'); log.opened.push(u); return {}; },
    },
  };
  const ctx = vm.createContext({ self, caches: { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [], match: async () => undefined, delete: async () => true }, fetch: async (url, init) => { log.fetches.push({ url: String(url), init }); if (fetchImpl) return fetchImpl(url, init); return { ok: true, json: async () => ({ key: 'SERVER-KEY' }), clone() { return this; } }; }, URL, Response, Promise, JSON, console, setTimeout });
  vm.runInContext(src, ctx);
  const fire = async (type, ev = {}) => { const pending = []; const event = { waitUntil: (p) => pending.push(p), notification: { close: () => { log.closed++; }, data: ev.notificationData }, ...ev }; listeners[type](event); await Promise.allSettled(pending); return pending.length; };
  return { fire, log, listeners };
}

section('1. a push always shows a notification');
{
  let w = worker();
  await w.fire('push', { data: { json: () => ({ title: 'Call back: Bella Rosy, 5:00 PM', body: '(302) 555-0100', url: 'https://admin.visualizeclients.com/leads?open=L1' }) } });
  ok(w.log.shown.length === 1 && w.log.shown[0].title === 'Call back: Bella Rosy, 5:00 PM' && w.log.shown[0].opts.body === '(302) 555-0100', 'the title and body from the payload are shown');
  ok(w.log.shown[0].opts.data.url === 'https://admin.visualizeclients.com/leads?open=L1' && w.log.shown[0].opts.icon === '/icon-192.png' && w.log.shown[0].opts.badge === '/badge-96.png', 'the url rides along, with the icon and the badge');
  w = worker();
  await w.fire('push', {});
  ok(w.log.shown.length === 1 && !!w.log.shown[0].title, 'a push with no data still shows something (a silent push would revoke the permission)', 'sw-always-show');
  w = worker();
  await w.fire('push', { data: { json: () => { throw new Error('not json'); } } });
  ok(w.log.shown.length === 1, 'a payload that is not JSON still shows something');
}

section('2. the tap');
{
  let w = worker({ windows: [{ url: 'https://admin.visualizeclients.com/' }] });
  await w.fire('notificationclick', { notificationData: { url: 'https://admin.visualizeclients.com/tasks?open=L1' } });
  ok(w.log.closed === 1 && w.log.navigated.join() === 'https://admin.visualizeclients.com/tasks?open=L1' && w.log.focused.length === 1 && w.log.opened.length === 0, 'with the app open: the notification closes, the window goes to the url and is focused');
  w = worker({ windows: [] });
  await w.fire('notificationclick', { notificationData: { url: 'https://admin.visualizeclients.com/leads?open=L2' } });
  ok(w.log.opened.join() === 'https://admin.visualizeclients.com/leads?open=L2', 'with no window: one is opened at the url');
  w = worker({ windows: [] });
  await w.fire('notificationclick', { notificationData: undefined });
  ok(w.log.opened.join() === '/', 'a notification with no url opens the home');
  /* The client app's Home opened from a push says so in its address, so the welcome never plays for it (scripts/portal-open-ui-test.mjs
     is the page's half). Its other pages, a Home with a query of its own and the CRM's Home are opened as they are. */
  w = worker({ windows: [] });
  for (const u of ['https://app.visualizeclients.com/', 'https://app.visualizeclients.com', 'https://app.visualizeclients.com/posts', 'https://app.visualizeclients.com/?thanks=1', 'https://admin.visualizeclients.com/']) await w.fire('notificationclick', { notificationData: { url: u } });
  ok(w.log.opened.join(' ') === 'https://app.visualizeclients.com/?from=push https://app.visualizeclients.com/?from=push https://app.visualizeclients.com/posts https://app.visualizeclients.com/?thanks=1 https://admin.visualizeclients.com/', "only the client app's Home carries from=push", 'sw-from-push');
}

section('2b. a tap that cannot drive the window');
{
  let w = worker({ windows: [{ url: 'https://other.example/', navigateFails: true }, { url: 'https://admin.visualizeclients.com/' }] });
  await w.fire('notificationclick', { notificationData: { url: 'https://admin.visualizeclients.com/leads?open=L3' } });
  ok(w.log.navigated.join() === 'https://admin.visualizeclients.com/leads?open=L3' && w.log.opened.length === 0, 'a window that refuses to navigate is skipped, the next one is used');
  w = worker({ windows: [{ url: 'https://admin.visualizeclients.com/' }], navigateFails: true });
  await w.fire('notificationclick', { notificationData: { url: 'https://admin.visualizeclients.com/tasks?open=L4' } });
  ok(w.log.opened.join() === 'https://admin.visualizeclients.com/tasks?open=L4', 'if no window can be driven the tap opens one: it is never swallowed', 'sw-tap-fallback');
  w = worker({ windows: [{ url: 'https://admin.visualizeclients.com/' }], focusFails: true });
  await w.fire('notificationclick', { notificationData: { url: 'https://admin.visualizeclients.com/' } });
  ok(w.log.opened.length === 1, 'a window that cannot be focused falls through to opening one');
  w = worker({ windows: [], openFails: true });
  let threw = false; try { await w.fire('notificationclick', { notificationData: { url: '/' } }); } catch { threw = true; }
  ok(!threw, 'and when even that fails the worker does not throw');
}

section('2c. a repeat replaces the banner');
{
  const w = worker();
  await w.fire('push', { data: { json: () => ({ title: 'Task: Call Dana, Co', body: '', url: '/tasks', tag: 'tk:call_leads:1:next:99' }) } });
  ok(w.log.shown[0].opts.tag === 'tk:call_leads:1:next:99' && w.log.shown[0].opts.renotify === true, 'a payload with a tag shows with that tag, so the same reminder again replaces it');
  const w2 = worker();
  await w2.fire('push', { data: { json: () => ({ title: 'Paid: X $5', body: '', url: '/' }) } });
  ok(!('tag' in w2.log.shown[0].opts), 'a payload without one gets none');
}

section('3. a replaced subscription is made again and sent to the server');
{
  const key = new Uint8Array([1, 2, 3]);
  let w = worker();
  await w.fire('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: key } } });
  const post = w.log.fetches.find(f => f.url === '/api/admin/push-subscribe');
  ok(w.log.subscribed.length === 1 && w.log.subscribed[0].userVisibleOnly === true && w.log.subscribed[0].applicationServerKey === key, 'it subscribes again with the old subscription\'s key and userVisibleOnly', 'sw-resubscribe');
  ok(!!post && post.init.method === 'POST' && post.init.credentials === 'include' && JSON.parse(post.init.body).subscription.endpoint === 'https://push.example/new', 'and posts the new subscription with the cookie');
  w = worker();
  await w.fire('pushsubscriptionchange', { oldSubscription: null });
  ok(w.log.fetches[0].url === '/api/push-key' && w.log.subscribed[0].applicationServerKey === 'SERVER-KEY', 'with no old subscription it asks the server for the key');
  w = worker();
  await w.fire('pushsubscriptionchange', { newSubscription: { toJSON: () => ({ endpoint: 'https://push.example/given', keys: {} }) } });
  ok(w.log.subscribed.length === 0 && JSON.parse(w.log.fetches[0].init.body).subscription.endpoint === 'https://push.example/given', 'a browser that already made the new one gets it posted, not made twice');
  w = worker({ fetchImpl: async () => { throw new Error('offline'); } });
  const n = await w.fire('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: key } } });
  ok(n === 1, 'a failure is swallowed: the app subscribes again on its next open');
}

section('4. the Call Room is network only');
{
  /* Billy's Call Room: a /api/caller/ response is never answered from a cache and never stored in one. The copy under test has a caller URL
   * put on the cached list, so the rule holds whatever that list says (scripts/caller-guard-proof.mjs cuts the rule and this must fail). */
  const rigged = src.replace("const API_CACHED = [", "const API_CACHED = ['/api/caller/home', ");
  const run = (url) => {
    const listeners = {}; const log = { responded: 0, puts: 0 };
    const self = { addEventListener: (t, f) => { listeners[t] = f; }, location: { origin: 'https://admin.visualizeclients.com' }, skipWaiting: () => Promise.resolve(), clients: { claim: () => Promise.resolve() }, registration: {} };
    const ctx = vm.createContext({ self, caches: { open: async () => ({ addAll: async () => {}, put: async () => { log.puts++; } }), keys: async () => [], match: async () => undefined, delete: async () => true }, fetch: async () => ({ ok: true, clone() { return this; } }), URL, Response, Promise, JSON, console, setTimeout });
    vm.runInContext(rigged, ctx);
    listeners.fetch({ request: { method: 'GET', url, mode: 'cors', cache: 'default', headers: { get: () => null } }, respondWith: () => { log.responded++; }, waitUntil: () => {} });
    return log;
  };
  ok(rigged !== src, 'the cached list is where the test expects it');
  for (const a of ['home', 'session', 'open-times']) { const hit = run(`https://admin.visualizeclients.com/api/caller/${a}`); ok(hit.responded === 0 && hit.puts === 0, `/api/caller/${a} goes straight to the network: no cached answer, nothing stored`); }
  ok(run('https://admin.visualizeclients.com/api/admin/call-leads').responded === 1, 'the admin list it does cache is still handled (the test can see a handled request)');
}

console.log(`\n${passes} passed, ${fails} failed.`);
process.exit(fails ? 1 : 0);
