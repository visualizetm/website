/* The client app follows the phone's own text size (portal next, SPEC 1b), node only.
 *
 *   node scripts/text-size-test.mjs
 *
 *   1. The scale (src/clientapp/textSize.js): 17px is 1, 19 grows, 23 stops at 1.35, 14 never shrinks, and anything that is not a
 *      size is 1.
 *   2. The probe, on a page in miniature that keeps or drops Apple's keyword the way a browser does: a browser without it is 1
 *      whatever else it says, a text zoom is never counted twice, it reads again when the app comes back, writes only a change, and
 *      stops clean.
 *   3. The tokens (src/ui/tokens.js): under the client app every type token is the CRM's number times the scale; the CRM's own block
 *      is word for word what it was, and nothing outside the client app's block knows about the scale. The site's own 16px, on the
 *      page and on a phone's fields, grows too in the client app, and no field there is ever under 16px (an iPhone zooms in on one).
 *   4. Sizes typed as px in the client app's own styles do not grow. They are printed with file and line for the milestones that
 *      restyle those screens, and fail only in a file named in OWNED. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { textScale, startTextSize, BODY_PX, SCALE_MAX, SCALE_VAR, APP_ATTR, APPLE_BODY } from '../src/clientapp/textSize.js';
import { tokenStyles } from '../src/ui/tokens.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
/** Files whose sizes have all been moved to tokens: a raw size in one of these fails. A milestone adds a file here once it has moved it. */
const OWNED = [];

let pass = 0; let fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log(`  FAIL ${msg}`); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);

/* ── 1. The scale ─────────────────────────────────────────────── */
eq([BODY_PX, SCALE_MAX, SCALE_VAR, APP_ATTR, APPLE_BODY], [17, 1.35, '--v-text-scale', 'data-v-app', '-apple-system-body'], 'the names and the numbers');
eq(textScale(17), 1, '17px, the iPhone as it ships');
eq(textScale(19), 1.118, '19px, one step up');
eq(textScale(21), 1.235, '21px');
eq(textScale(23), 1.35, '23px is past the top (1.353) and stops at 1.35');
eq(textScale(53), 1.35, '53px, the largest accessibility size');
eq(textScale(16), 1, '16px, a step down, never shrinks');
eq(textScale(14), 1, '14px, the smallest setting, never shrinks');
eq(textScale(13), 1, '13px, what a Mac answers');
eq(textScale('19px'), 1.118, 'a computed style is a string');
for (const junk of [undefined, null, '', 'medium', NaN, Infinity, -Infinity, 0, -19, {}, [], true]) eq(textScale(junk), 1, `junk is 1 (${String(junk)})`);
for (const junk of [null, 0, -17, NaN, 'auto', Infinity]) eq(textScale(23, junk), 1, `a ruler that is not a size is 1 (${String(junk)})`);
eq(textScale(28.5, 25.5), 1.118, 'measured against a ruler a text zoom also grew');

/* ── 2. The probe, on a page in miniature ─────────────────────── */
/* What a browser does with the one line that matters: with Apple's sizes the font shorthand replaces the size before it; without them
 * the declaration is dropped and the size before it stands. A size set after the shorthand wins over it, there as here. A text zoom multiplies whatever is drawn. */
function page({ apple = 0, supports = 'honest', zoom = 1, floor = 0, observer = true, body = true } = {}) {
  const s = { apple, zoom, floor, writes: [], reads: 0, frames: [], observers: [], vis: 'visible' };
  const listeners = { doc: new Map(), win: new Map() };
  const target = (m) => ({ addEventListener: (n, f) => { if (!m.has(n)) m.set(n, new Set()); m.get(n).add(f); }, removeEventListener: (n, f) => m.get(n)?.delete(f) });
  const element = (tag) => {
    const css = new Map(); const kids = [];
    const n = { tag, kids, parent: null, attrs: new Map(), css,
      style: { setProperty: (k, v) => { if (k === 'font' && v === APPLE_BODY && !s.apple) return; css.delete(k); css.set(k, v); if (k === 'font') css.delete('font-size'); if (n === root) s.writes.push([k, v]); }, removeProperty: (k) => css.delete(k) },
      setAttribute: (k, v) => n.attrs.set(k, v), removeAttribute: (k) => n.attrs.delete(k), getAttribute: (k) => n.attrs.get(k) ?? null,
      appendChild: (k) => { k.parent = n; kids.push(k); return k; }, remove: () => { if (n.parent) n.parent.kids.splice(n.parent.kids.indexOf(n), 1); n.parent = null; } };
    return n;
  };
  const root = element('html'); const bodyEl = body ? element('body') : null;
  const doc = { documentElement: root, body: bodyEl, createElement: element, get visibilityState() { return s.vis; }, ...target(listeners.doc) };
  const win = { document: doc, ...target(listeners.win), requestAnimationFrame: (f) => { s.frames.push(f); return s.frames.length; },
    getComputedStyle: (n) => { s.reads++; const own = n.css.has('font-size') ? parseFloat(n.css.get('font-size')) : n.css.get('font') === APPLE_BODY ? s.apple : 16; return { fontSize: `${Math.max(s.floor, own * s.zoom)}px` }; } };
  if (supports !== 'none') win.CSS = { supports: (p, v) => (supports === 'liar' ? true : p === 'font' && v === APPLE_BODY && !!s.apple) };
  if (observer) win.ResizeObserver = class { constructor(f) { this.f = f; this.on = []; s.observers.push(this); } observe(n) { this.on.push(n); } disconnect() { this.on = []; this.off = true; } };
  return { s, win, doc, root, body: bodyEl,
    scale: () => root.css.get(SCALE_VAR), listening: () => [...listeners.doc.values(), ...listeners.win.values()].reduce((n, x) => n + x.size, 0),
    fire: (on, name) => { for (const f of [...(listeners[on].get(name) || [])]) f({}); }, resized: () => { for (const o of s.observers) if (o.on.length) o.f([]); }, frame: () => { const q = s.frames.splice(0); for (const f of q) f(); } };
}
{
  const p = page({ apple: 19 }); startTextSize(p.win);
  eq(p.scale(), '1.118', 'an iPhone one step up writes 1.118 on <html>');
  eq(p.root.getAttribute(APP_ATTR), 'client', 'and marks <html> as the client app');
  eq(p.s.writes.length, 1, 'one write, before anything else runs');
  const box = p.body.kids[0];
  eq([p.body.kids.length, box?.getAttribute('aria-hidden'), box?.css.get('visibility'), box?.css.get('position'), box?.css.get('width'), box?.css.get('height'), box?.css.get('overflow'), box?.css.get('pointer-events')], [1, 'true', 'hidden', 'fixed', '0', '0', 'hidden', 'none'], 'the probe is one hidden box of no size, out of the page and out of the way');
}
for (const [px, want] of [[13, '1'], [14, '1'], [17, '1'], [23, '1.35'], [53, '1.35']]) { const p = page({ apple: px }); startTextSize(p.win); eq(p.scale(), want, `Apple's body size at ${px}px (13 is a Mac, 14 the smallest iPhone setting, 17 an iPhone or an iPad as it ships, 53 the largest)`); }
/* A browser without Apple's sizes, whatever it says about them. */
for (const supports of ['honest', 'liar', 'none']) {
  const p = page({ apple: 0, supports }); startTextSize(p.win);
  eq([p.scale(), p.body.kids.length, p.listening(), p.s.observers.length], ['1', 0, 0, 0], `a browser that drops the keyword (CSS.supports: ${supports}) is 1, with no probe and nothing listening`);
}
{ const p = page({ apple: 0, supports: 'liar', floor: 40 }); startTextSize(p.win); eq(p.scale(), '1', 'two probes that agree only because of a minimum font size are still 1, the ruler has it too'); }
{ const p = page({ apple: 19, body: false }); startTextSize(p.win); eq(p.scale(), '1', 'a page with nowhere to put the probe is 1, not an error'); }
{ const p = page({ apple: 19 }); p.win.getComputedStyle = () => { throw new Error('no'); }; startTextSize(p.win); eq(p.scale(), '1', 'a browser that throws is 1, not an error'); }
/* A text zoom: the browser grows every word itself, so the scale stays the phone's own. */
{
  const p = page({ apple: 19, zoom: 1.5 }); startTextSize(p.win); eq(p.scale(), '1.118', 'a text zoom of 150% is not counted twice');
  const q = page({ apple: 17 }); startTextSize(q.win); q.s.zoom = 2; q.resized(); q.frame(); eq([q.scale(), q.s.writes.length], ['1', 1], 'a zoom while the app is open is read again and changes nothing');
}
/* Again when the app comes back, and when the setting changes under it. */
{
  const p = page({ apple: 17 }); const stop = startTextSize(p.win); eq(p.scale(), '1', 'opens at 17');
  const before = p.s.reads; p.s.vis = 'hidden'; p.s.apple = 23; p.fire('doc', 'visibilitychange');
  eq([p.scale(), p.s.reads], ['1', before], 'going to the back reads nothing');
  p.s.vis = 'visible'; p.fire('doc', 'visibilitychange'); eq(p.scale(), '1.35', 'back in front, the new size is there');
  p.s.apple = 19; p.fire('win', 'pageshow'); eq(p.scale(), '1.118', 'the same on pageshow, a page the browser kept');
  p.s.apple = 21; p.resized(); eq(p.scale(), '1.118', 'the probe changed size: nothing in the observer\'s own turn');
  p.frame(); eq(p.scale(), '1.235', 'and the new size on the next frame');
  const writes = p.s.writes.length; p.fire('doc', 'visibilitychange'); p.fire('win', 'pageshow'); p.resized(); p.frame();
  eq(p.s.writes.length, writes, 'the same size again writes nothing, so nothing can loop');
  ok(p.s.observers.length === 1 && p.s.observers[0].on.length === 1 && p.s.observers[0].on[0].parent === p.body.kids[0], 'what is watched is the probe, never the page');
  p.resized(); stop(); p.s.apple = 23; p.frame(); p.fire('doc', 'visibilitychange'); p.fire('win', 'pageshow');
  eq([p.root.css.has(SCALE_VAR), p.root.getAttribute(APP_ATTR), p.body.kids.length, p.listening(), !!p.s.observers[0].off], [false, null, 0, 0, true], 'stopping takes the scale, the mark, the probe and every listener away, and a frame already asked for does nothing');
  startTextSize(p.win); eq([p.scale(), p.body.kids.length], ['1.35', 1], 'and it starts again clean (React runs an effect twice in development)');
}
{ const p = page({ apple: 17, observer: false }); const stop = startTextSize(p.win); p.s.apple = 19; p.fire('win', 'resize'); p.frame(); eq(p.scale(), '1.118', 'no ResizeObserver: the window\'s resize stands in'); stop(); eq(p.listening(), 0, 'and is taken away too'); }
/* Who starts it, and what it never does. */
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.(js|jsx|css)$/.test(d.name) ? [`${dir}/${d.name}`] : []));
const SRC = walk('src');
eq(SRC.filter((f) => /from '[^']*\/textSize(\.js)?'/.test(code(f))), ['src/clientapp/ClientApp.jsx'], 'only the client app starts it (not the CRM, the Call Room, the site or Rob\'s previews)');
eq(SRC.filter((f) => /data-v-app|--v-text-scale/.test(code(f))).sort(), ['src/clientapp/textSize.js', 'src/ui/tokens.js'], 'only this file and the tokens name the mark or the scale');
ok(/\n {2}useTextSize\(\);/.test(read('src/clientapp/ClientApp.jsx')), 'ClientApp calls it at the top level of the app, not in one screen');
ok(/useLayoutEffect\(\(\) => startTextSize\(\), \[\]\)/.test(code('src/clientapp/textSize.js')), 'in a layout effect with no dependencies: before the paint, once');
ok(!/localStorage|sessionStorage|indexedDB|cookie|fetch\(|sendBeacon|setState|useState/.test(code('src/clientapp/textSize.js')), 'nothing stored, nothing sent, no state');
ok(!/offset(Width|Height|Top|Left)|client(Width|Height)|scroll(Width|Height)|getBoundingClientRect|getClientRects|innerText/.test(code('src/clientapp/textSize.js')), 'it reads a style and never a box, so it never asks the browser for a layout');

/* ── 3. The tokens ────────────────────────────────────────────── */
const css = tokenStyles.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ''); // the only media block zeroes durations
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2].trim() }));
const decls = (sel) => { const r = rules.filter((x) => x.sel === sel); eq(r.length, 1, `one rule for ${sel}`); return new Map([...(r[0]?.body || '').matchAll(/(--v-[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])); };
const CLIENT = "html[data-v-app='client'] .lay-root"; const CRM = "[data-v-type='crm'] .lay-root, .lay-root[data-v-type='crm']";
const base = decls('.lay-root'); const crm = decls(CRM); const client = decls(CLIENT);
/* The type tokens: a name that is type and a value in px (so a colour like --v-text-2 and a tracking are not in it). */
const isType = ([k, v]) => /^--v-(text|display|lh)-/.test(k) && /^[\d.]+px$/.test(v);
const today = new Map([...base, ...crm].filter(isType)); // what a client's screen reads today, the CRM's number over the base
/* The value at a scale, worked out from the text of the token: this knows only calc, one px number, the scale and min(). */
const at = (v, scale) => { const m = /^calc\(([\d.]+)px \* (?:var\(--v-text-scale, 1\)|min\(var\(--v-text-scale, 1\), ([\d.]+)\))\)$/.exec(v || ''); return m ? Number(m[1]) * Math.min(scale, m[2] ? Number(m[2]) : Infinity) : NaN; };
eq([...client.keys()].sort(), [...today.keys()].sort(), 'the client app scales every type token there is, and nothing else');
ok(today.size >= 23, `there are type tokens to scale (${today.size})`);
for (const [k, v] of today) {
  const px = parseFloat(v); const tab = /-tab$/.test(k); const top = tab ? 1.15 : 1.35;
  eq(at(client.get(k), 1), px, `${k} at 1 is the CRM's ${px}px`);
  ok(Math.abs(at(client.get(k), 1.1) - px * 1.1) < 1e-9, `${k} multiplies by the scale (${client.get(k)})`);
  ok(Math.abs(at(client.get(k), 1.35) - px * top) < 1e-9, `${k} at the top is ${px * top}px`);
}
/* SPEC 1b's four sizes, and a line that always has room for its letters. */
eq(['--v-text-md', '--v-text-sm', '--v-text-xs', '--v-text-3xl'].map((k) => at(client.get(k), 1)), [17, 15, 13, 30], 'read and tap 17, supporting 15, dates and small labels 13, page title 30');
for (const k of ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', 'tab']) ok(at(client.get(`--v-lh-${k}`), 1.35) >= at(client.get(`--v-text-${k}`), 1.35) * 1.15, `--v-lh-${k} grows with its size`);
/* It wins over the CRM's rule wherever it is in the page, and it is not a theme or a second base block. */
const weight = (sel) => { const q = sel.replace(/\[[^\]]*\]|\.[\w-]+/g, '.'); return [(q.match(/\./g) || []).length, (q.match(/(^|\s)[a-z]/g) || []).length]; };
const [c1, c2] = [weight(CLIENT), weight('.lay-root[data-v-type=x]')];
ok(c1[0] > c2[0] || (c1[0] === c2[0] && c1[1] > c2[1]), `the client app's rule is the stronger one (${c1} over ${c2})`);
ok(!/data-v-theme|data-v-type/.test(CLIENT), 'the Design page, which reads the base block and the light one, does not read it');
/* Every type token the client app's own files and the kit ask for is in the block. */
const USERS = [...walk('src/clientapp'), ...walk('src/components/planner'), 'src/pages/Planner.jsx', 'src/shell/TabBar.jsx', ...walk('src/ui')].filter((f) => f !== 'src/ui/tokens.js');
const asked = new Set(USERS.flatMap((f) => [...read(f).matchAll(/(?:font-size|line-height|fontSize|lineHeight|(?<![-\w])font):[^;}]*?var\((--v-[a-z0-9-]+)/g)].map((m) => m[1])));
eq([...asked].filter((k) => !client.has(k)), [], `every token the client app and the kit give a size or a line height is scaled (${asked.size} of them)`);
ok(['--v-text-xs', '--v-text-sm', '--v-text-md', '--v-text-3xl', '--v-lh-md'].every((k) => asked.has(k)), 'and the list was really read');
for (const k of ['--v-space-4', '--v-tap', '--v-tap-lg', '--v-control-h', '--v-row', '--v-tabbar-h', '--v-fab', '--v-icon-md', '--v-gutter', '--v-radius-lg']) ok(!client.has(k), `${k} is not type and does not move`);
/* A client's screen that set its own type token would sit above the scale. */
eq(USERS.flatMap((f) => [...read(f).matchAll(/(--v-(?:text|display|lh)-[a-z0-9-]+):\s*[\d.]+px/g)].map((m) => `${f} ${m[1]}`)), [], 'no screen or kit piece types a type token of its own');

/* The CRM's block, word for word as it was before this job (166af45), and the rest of the text without a trace of the scale. */
const CRM_BLOCK = `
    --v-font-display: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    --v-title-case: none;
    --v-text-xs: 13px;  --v-lh-xs: 18px;  --v-ls-xs: 0.02em;
    --v-text-sm: 15px;  --v-lh-sm: 20px;
    --v-text-md: 17px;  --v-lh-md: 24px;
    --v-text-lg: 17px;  --v-lh-lg: 24px;  --v-ls-lg: -0.01em;
    --v-text-xl: 20px;  --v-lh-xl: 26px;  --v-ls-xl: -0.015em;
    --v-text-2xl: 24px; --v-lh-2xl: 30px; --v-ls-2xl: -0.02em;
    --v-text-3xl: 30px; --v-lh-3xl: 36px; --v-ls-3xl: -0.02em;
    --v-ls-display-sm: -0.02em; --v-ls-display-md: -0.02em; --v-ls-display-lg: -0.02em;
    --v-text-tab: 11px; --v-lh-tab: 14px;
    --v-text-tile: 16px;        /* a client's name under its logo tile */
    --v-tabbar-h: 64px;
    --v-fab: 64px;
    --v-row: 52px;              /* a flat list row */
    --v-radius-tile: 18px;      /* a logo tile */
  `;
ok(tokenStyles.includes(`  [data-v-type='crm'] .lay-root, .lay-root[data-v-type='crm'] {${CRM_BLOCK}}`), 'the CRM\'s type block is word for word what it was');
eq(tokenStyles.split("data-v-type='crm'] .lay-root").length - 1, 1, 'and there is only one of it');
const mine = tokenStyles.indexOf(`  ${CLIENT} {`); const outside = tokenStyles.slice(0, mine);
const APP = "html[data-v-app='client']"; const SITE = 'font-size: calc(16px * var(--v-text-scale, 1))';
const FIELDS = `@media (max-width: 768px) { ${APP} .lay-root :is(input, textarea, select) { ${SITE} !important; } }`;
/* Five pages in the menu on a phone under 360px: at the largest text two names would touch, so there the label's token stays at its own number (Posts made it five). */
const FIVE = `@media (max-width: 359px) { ${APP} .lay-root[data-tabs='five'] { --v-text-tab: 11px; } }`;
eq(tokenStyles.slice(mine).trim().split('\n').slice(1).map((l) => l.trim()), [FIVE, `${APP} body { ${SITE}; }`, FIELDS], 'the client app\'s part is the end of the text: its tokens, a narrow phone\'s five names, the page\'s own size and a phone\'s fields, each under its mark');
ok(mine > 0 && (tokenStyles.slice(mine).match(/\{/g) || []).length === 6, 'and nothing else is in it');
/* The two sizes the site sets for every host, which the two rules above answer: the same number, at the same width, and stronger. */
const site = read('src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
ok(/(^|\})\s*body \{[^}]*font-size: 16px;/.test(site), 'src/index.css still sets the page to 16px, what the client app multiplies');
ok(/@media \(max-width: 768px\) \{\s*input, textarea, select \{\s*font-size: 16px !important;\s*\}\s*\}/.test(site), 'and a phone\'s fields to 16px with !important, at 768px and under');
/* No field a person types in is under 16px, on a phone or wider: the class on each one has a size, a token of 16 or more at a scale of 1. */
const typed = [...walk('src/clientapp'), ...walk('src/components/planner'), 'src/pages/Planner.jsx', 'src/ui/Input.jsx', 'src/ui/Textarea.jsx', 'src/ui/Select.jsx'].flatMap((f) => [...code(f).matchAll(/<(?:input|textarea|select)\b(?:=>|[^>])*>/g)].map((m) => ({ f, tag: m[0] })))
  .filter((x) => !/type="(?:file|radio|checkbox|color)"|\bhidden\b/.test(x.tag));
const sheets = USERS.map(read).join('\n');
const sizeOf = (cls) => { const m = [...sheets.matchAll(new RegExp(`(?:^|\\})\\s*\\.${cls} \\{([^}]*)\\}`, 'gm'))].map((x) => /font-size:\s*([^;}]+)/.exec(x[1])?.[1].trim()).filter(Boolean)[0]; const t = /^var\((--v-[a-z0-9-]+)\)$/.exec(m || ''); return t ? at(client.get(t[1]), 1) : parseFloat(m); };
const fields = typed.map((x) => { const cls = /className="([\w-]+)/.exec(x.tag)?.[1] || ''; return { where: `${x.f} .${cls}`, px: sizeOf(cls) }; });
ok(fields.length >= 5, `the fields were really read (${fields.length})`);
eq(fields.filter((x) => !(x.px >= 16)), [], 'every field in the client app is 16px or more, so an iPhone never zooms in on one');
ok(!/data-v-app|--v-text-scale/.test(outside), 'nothing before it names the scale, so without the mark every number is the plain one');
eq([...new Map([...decls('.lay-root'), ...decls(CRM)].filter(isType))].filter(([, v]) => !/^[\d.]+px$/.test(v)), [], 'a CRM screen reads plain px');

/* ── 4. Sizes that would not grow ─────────────────────────────── */
/* A font size, or a line height in px, written as a number instead of a token. */
const RAW_SIZE = /font-size:\s*([^;}`]+)|(?<![-\w])font:\s*([^;}`]*\d(?:px|rem|em|pt)[^;}`]*)|fontSize:\s*([^,}]+)/g;
const RAW_LINE = /line-height:\s*([\d.]+(?:px|rem))/g;
const fixed = (v) => /\d(px|rem|em|pt)?\s*['"]?$|\d(px|rem|pt)/.test(v) && !/var\(--v-(text|display)-/.test(v) && !/^['"]?0(px)?['"]?$/.test(v.trim());
const findRaw = (text) => text.split('\n').flatMap((line, i) => [
  ...[...line.matchAll(RAW_SIZE)].map((m) => (m[1] || m[2] || m[3]).trim()).filter(fixed).map((v) => ({ line: i + 1, what: `size ${v}` })),
  ...[...line.matchAll(RAW_LINE)].map((m) => ({ line: i + 1, what: `line height ${m[1]}` })),
]);
/* The finder itself, on a line of each kind. */
eq(findRaw('.a { font-size: 34px; line-height: 40px; }').map((r) => r.what), ['size 34px', 'line height 40px'], 'finds a px size and its line height');
eq(findRaw(".a { font: 600 15px/20px Inter; }\n<i style={{ fontSize: 20 }} />\n.b { font-size: 0.875rem; }").map((r) => `${r.line} ${r.what}`), ['1 size 600 15px/20px Inter', '2 size 20', '3 size 0.875rem'], 'and in the shorthand, in a style object and in rem');
eq(findRaw('.a { font-size: var(--v-text-md); line-height: var(--v-lh-md); } .b { font-size: var(--v-text-tab, 11px); line-height: 1.1; } .c { font-size: 0; } .d { font: inherit; line-height: 1; }'), [], 'and not a token, a ratio, a zero or inherit');
const raw = [...walk('src/clientapp'), ...walk('src/components/planner'), 'src/pages/Planner.jsx'].flatMap((f) => findRaw(read(f)).map((r) => ({ ...r, file: f })));
const sizes = raw.filter((r) => r.what.startsWith('size')); const lines = raw.filter((r) => !r.what.startsWith('size'));
console.log(`Sizes that do not grow with the phone's text (${sizes.length}), to move to tokens by the milestone that restyles the screen:`);
for (const r of sizes) console.log(`  ${r.file}:${r.line}  ${r.what}`);
console.log(`Line heights in px (${lines.length}), which stay put while the words above them grow:`);
for (const r of lines) console.log(`  ${r.file}:${r.line}  ${r.what}`);
eq(raw.filter((r) => OWNED.includes(r.file)).map((r) => `${r.file}:${r.line} ${r.what}`), [], `no raw size in a file this job has moved (${OWNED.length} files)`);
eq(OWNED.filter((f) => !fs.existsSync(path.join(ROOT, f))), [], 'every file named in OWNED exists');

console.log(`\ntext-size-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
