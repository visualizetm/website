/* Runs one of the client app's own hooks in node: the real file, with no browser, no page and no React. It is for a rule that lives in
 * a hook because it is about time (an autosave under a send, a form left half changed), where the pure helpers beside it say nothing.
 *
 *   const M = await hooks({ root, from: { 'src/clientapp/forms/formCore.jsx': ['useFormState'] }, stubs: { '/ui$': ['useToast', 'Card'] } });
 *   const h = M.run(() => M.useFormState({ ... }));     h.out is what it answers now; h.unmount() leaves the screen
 *   const c = clock();  await c.go(1500);  c.stop();    the timers of the whole process, by hand
 *
 * React here is the smallest thing that keeps React's own order: a change draws again in the next microtask, an effect runs after the
 * draw and its cleanup before the next one, and leaving runs every cleanup. A stub is a module whose names answer nothing (or
 * globalThis.__stub[name] when a test sets it); a name the file asks for and the list does not have fails the build in words. */
import path from 'node:path';
import { build } from 'esbuild';

const REACT = `
let host = null;
const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const cell = (make) => { const h = host; const c = h.cells[h.i] ??= make(); h.i += 1; return c; };
export function run(fn) {
  const h = { cells: [], i: 0, out: null, queued: false, alive: true };
  h.render = () => {
    h.queued = false; h.i = 0; h.after = []; host = h;
    try { h.out = fn(); } finally { host = null; }
    for (const c of h.after) c.clean?.();
    for (const c of h.after) c.clean = c.fn() || null;
  };
  h.bump = () => { if (h.queued || !h.alive) return; h.queued = true; queueMicrotask(() => { if (h.alive) h.render(); }); };
  h.unmount = () => { h.alive = false; for (const c of h.cells) c.clean?.(); };
  h.render();
  return h;
}
export const useState = (init) => { const h = host; const c = cell(() => ({ v: typeof init === 'function' ? init() : init })); c.set ??= (n) => { const v = typeof n === 'function' ? n(c.v) : n; if (!Object.is(v, c.v)) { c.v = v; h.bump(); } }; return [c.v, c.set]; };
export const useReducer = (f, init) => { const [v, set] = useState(init); return [v, (a) => set((x) => f(x, a))]; };
export const useRef = (v) => cell(() => ({ current: v }));
export const useMemo = (f, d) => { const c = cell(() => ({})); if (!same(c.d, d)) { c.v = f(); c.d = d; } return c.v; };
export const useCallback = (f, d) => useMemo(() => f, d);
export const useEffect = (f, d) => { const h = host; const c = cell(() => ({})); if (!d || !same(c.d, d)) { c.d = d; c.fn = f; h.after.push(c); } };
export const useLayoutEffect = useEffect;
export const useSyncExternalStore = (watch, get) => { const h = host; useEffect(() => watch(h.bump), [watch]); return get(); };
export const useId = () => useRef(':id:').current;
export const createContext = (v) => ({ v });
export const useContext = (c) => c.v;
export const jsx = (type, props) => ({ type, props });
export const jsxs = jsx;
export const Fragment = 'fragment';
export const Suspense = 'suspense';
`;

export async function hooks({ root, from, stubs = {} }) {
  const contents = [`export { run } from 'react';`, ...Object.entries(from).map(([file, names]) => `export { ${names.join(', ')} } from './${file}';`)].join('\n');
  const list = Object.entries(stubs).map(([re, names], i) => ({ filter: new RegExp(re), names, i }));
  const plugin = { name: 'hook-run', setup(b) {
    b.onResolve({ filter: /^react(\/jsx-(dev-)?runtime)?$/ }, () => ({ path: 'react', namespace: 'hook-run' }));
    for (const s of list) b.onResolve({ filter: s.filter }, () => ({ path: `stub-${s.i}`, namespace: 'hook-run' }));
    b.onLoad({ filter: /.*/, namespace: 'hook-run' }, (a) => ({ loader: 'js', contents: a.path === 'react' ? REACT
      : list[Number(a.path.slice(5))].names.map(n => `const _${n} = (...a) => globalThis.__stub?.${n}?.(...a) ?? null;\nexport { _${n} as ${n} };`).join('\n') }));
  } };
  const r = await build({ stdin: { contents, resolveDir: path.resolve(root), loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', define: { 'import.meta.env': '{}' }, logLevel: 'silent', plugins: [plugin] });
  return import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`);
}

/** The process's timers, run by hand. go(ms) moves on, firing each timer in its order with the microtasks between them done. */
export function clock() {
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  let now = 0; let id = 0; const q = [];
  const settle = () => new Promise(r => { setImmediate(r); });
  globalThis.setTimeout = (fn, ms = 0) => { q.push({ id: ++id, at: now + ms, fn }); return id; };
  globalThis.clearTimeout = (x) => { const k = q.findIndex(t => t.id === x); if (k > -1) q.splice(k, 1); };
  return {
    async go(ms = 0) {
      const end = now + ms; await settle();
      for (;;) { q.sort((a, b) => a.at - b.at || a.id - b.id); if (!q.length || q[0].at > end) break; const t = q.shift(); now = t.at; t.fn(); await settle(); }
      now = end; await settle();
    },
    stop() { globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; },
  };
}
