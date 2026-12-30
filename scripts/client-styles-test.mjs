/* What the client app carries before Home, and what it must not lose for being small (portal next, docs/PORTAL-NEXT-PLAN-OPENING.md).
 * Pure: it reads the source and one small bundle of the kit's two stylesheets; no browser and no build of the site.
 *
 *   1. Every part of the kit a client's screen draws has its styles in appUiStyles (src/ui/appStyles.js), the parts those parts draw
 *      included, in uiStyles' own order, so the cascade is the same.
 *   2. No rule that uiStyles has and appUiStyles leaves out could match an element a client's screen draws. This catches the class one
 *      file puts on and another file styles (.lay-card is on every Card and its rule is in ScrollArea.jsx).
 *   3. Everything under src/clientapp/ reads appUiStyles, and what Home waits for never reaches the admin's words, the CRM's menu, the
 *      block schema, the portal's registry, the price list, the invoices, or a page that has a file of its own.
 *   4. The file maps: src/shared/portalCards.js has no imports, and COPY.clientApp is CLIENT_COPY's own object.
 *   7. The build takes the comments and the indents out of the stylesheets (src/shell/trimStyles.js) and changes no rule: every style
 *      template in src/ reads the same to a CSS parser before and after.
 *
 *   node scripts/client-styles-test.mjs        (CLIENT_STYLES_ROOT=<copy> runs it against a copy, the guard proof's way) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, transform } from 'esbuild';
import { parseAst } from 'rollup/parseAst';
const ROOT = process.env.CLIENT_STYLES_ROOT ? path.resolve(process.env.CLIENT_STYLES_ROOT) : path.resolve(new URL('..', import.meta.url).pathname);
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL', m); } };
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.jsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
/* The comments go first: a file that only talks about a name does not use it. */
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

/* ── Imports, read as text. A static import and an `export ... from` are followed; `import('...')` is a file of its own and is not. ── */
const resolve = (from, spec) => {
  const p = path.posix.join(path.posix.dirname(from), spec);
  return [p, `${p}.js`, `${p}.jsx`, `${p}/index.js`].find(x => fs.existsSync(path.join(ROOT, x)) && fs.statSync(path.join(ROOT, x)).isFile()) || '';
};
const importsOf = (f) => [...code(f).matchAll(/(?:^|\n)\s*(?:import|export)\s+(?:([^'";]*?)\s+from\s+)?'(\.[^']+)'/g)].map(m => {
  const what = m[1] || ''; const named = [...(/\{([^}]*)\}/.exec(what)?.[1] || '').split(',')].map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean);
  return { file: resolve(f, m[2]), spec: m[2], named };
});
/* The kit's index hands each name on from one file: a screen that imports Card from '../ui' uses Card.jsx, not all of the kit. */
const INDEX = 'src/ui/index.js'; const KIT = {};
for (const m of code(INDEX).matchAll(/import\s+([^'";]*?)\s+from\s+'(\.[^']+)'/g)) {
  const file = resolve(INDEX, m[2]);
  for (const n of [/^([A-Za-z]\w*)/.exec(m[1])?.[1], ...(/\{([^}]*)\}/.exec(m[1])?.[1] || '').split(',').map(x => x.trim())].filter(Boolean)) KIT[n] = file;
}
/** Everything a set of files pulls in, the kit's index read name by name. `into` says whether to go on through a file. */
const closure = (files, into = () => true) => {
  const seen = new Map(files.map(f => [f, ''])); const q = [...files];
  while (q.length) {
    const f = q.pop();
    for (const i of importsOf(f)) for (const t of i.file === INDEX ? i.named.map(n => KIT[n] || INDEX) : [i.file]) if (t && !seen.has(t) && into(t)) { seen.set(t, f); q.push(t); }
  }
  return seen;
};

/* Rob's frame round the preview (PreviewFrame.jsx) is a CRM page and reads the CRM's own sheet; the rest is what a client can open. */
const FRAME = 'src/clientapp/PreviewFrame.jsx';
const SCREENS = [...walk('src/clientapp').filter(f => f !== FRAME), ...walk('src/components/planner'), 'src/shell/TabBar.jsx', 'src/shell/useEdgeBack.js'];
const isKit = (f) => /^src\/ui\//.test(f) && f !== 'src/ui/appStyles.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'client-styles-')); const out = path.join(tmp, 'styles.cjs');
await build({ stdin: { contents: "export { uiStyles } from './src/ui/index.js'; export { appUiStyles } from './src/ui/appStyles.js'; export { tokenStyles } from './src/ui/tokens.js';", resolveDir: ROOT }, bundle: true, format: 'cjs', platform: 'node', outfile: out, jsx: 'automatic', logLevel: 'error' });
const { uiStyles, appUiStyles, tokenStyles } = await import(pathToFileURL(out).href);
fs.rmSync(tmp, { recursive: true, force: true });

console.log('1. Every part of the kit a client sees has its styles.');
/* The sheets each kit file exports, each looked for by the rules it starts with. */
const kit = [...closure(SCREENS, f => f !== 'src/ui/appStyles.js').keys()].filter(isKit); // the list itself is not a reason to be on it
ok(kit.length > 20 && ['Card', 'Sheet', 'Modal', 'Toast', 'Tooltip', 'Popover', 'FieldShell', 'Spinner', 'Badge'].every(n => kit.includes(`src/ui/${n}.jsx`)), `the client app draws ${kit.length} of the kit's files, the ones inside other parts among them`);
const sheetsOf = (f) => [...read(f).matchAll(/export const (\w*[sS]tyles) = `([\s\S]*?)`;/g)].map(m => ({ name: m[1], text: m[2] })).filter(s => s.text.trim());
const opening = (t) => t.split(/\$\{|\\/)[0].slice(0, 400); // as it stands in the bundle: no filled in value and no escape yet
const order = [];
ok(appUiStyles.startsWith(tokenStyles) && uiStyles.startsWith(tokenStyles), 'both sheets start with the tokens, whole');
for (const f of kit.filter(x => x !== 'src/ui/tokens.js')) for (const s of sheetsOf(f)) {
  const line = opening(s.text);
  if (!/\{/.test(line)) { ok(false, `${f}'s ${s.name} starts with a rule this check can read`); continue; }
  if (!uiStyles.includes(line)) { ok(new RegExp(`<style>\\{[^}]*${s.name}`).test(read(f)) || /tokens\.js$|\.styles\.js$|Logo\.jsx$/.test(f), `${f}'s ${s.name} is in neither sheet, so ${path.basename(f)} draws it itself`); continue; }
  ok(appUiStyles.includes(line), `${path.basename(f)} is drawn in the client app and its ${s.name} is in appUiStyles`);
  order.push([uiStyles.indexOf(line), appUiStyles.indexOf(line), s.name]);
}
ok(order.length >= 20, `${order.length} sheets looked at`);
order.sort((a, b) => a[0] - b[0]);
ok(order.every((o, i) => !i || o[1] > order[i - 1][1]), `the two sheets have the shared parts in the same order (${order.map(o => o[2]).join(', ')})`);
ok(appUiStyles.length < uiStyles.length / 2, `the client's sheet is ${Math.round(appUiStyles.length / 1024)} KB of the kit's ${Math.round(uiStyles.length / 1024)} KB`);

console.log('2. No rule left out could match what a client sees.');
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const selectors = (s) => [...bare(s).matchAll(/([^{};]+)\{/g)].map(m => m[1].trim().replace(/\s+/g, ' ')).filter(t => t && !t.startsWith('@') && !/^(from|to|\d+%)/.test(t)).flatMap(t => t.split(/,(?![^(]*\))/).map(p => p.trim()));
const kept = new Set(selectors(appUiStyles)); const left = [...new Set(selectors(uiStyles))].filter(x => !kept.has(x));
/* The words in the scripts of those files, their own stylesheets taken out; a class built from a start (`v-pill--${tone}`) is known by that start. */
const words = new Set(); const starts = new Set(); const tags = new Set();
for (const f of [...SCREENS, ...kit]) {
  if (/(styles|tokens)\.js$/i.test(f)) continue;
  const t = code(f).replace(/export const \w*[sS]tyles = `[\s\S]*?`;/g, '').replace(/(^|\n)import [^\n]*/g, '');
  for (const m of t.matchAll(/(?<![\w-])[A-Za-z_][\w-]*/g)) words.add(m[0]);
  for (const m of t.matchAll(/<([a-z][a-z0-9]*)[\s>/]/g)) tags.add(m[1]);
  for (const m of t.matchAll(/(?<![\w-])([A-Za-z_][\w-]*-)\$\{/g)) if (m[1].length > 3) starts.add(m[1]);
}
const drawn = (c) => words.has(c) || [...starts].some(s => c.startsWith(s));
const classes = (sel) => [...sel.replace(/:not\([^)]*\)/g, '').matchAll(/\.([A-Za-z_][\w-]*)/g)].map(m => m[1]);
/* `:has(select)` needs that element inside it as well as the class outside. */
const inside = (sel) => [...sel.matchAll(/:has\(\s*>?\s*([a-z][a-z0-9]*)\s*\)/g)].map(m => m[1]);
const lost = left.filter(sel => classes(sel).every(drawn) && inside(sel).every(x => tags.has(x)));
ok(left.length > 400, `${left.length} of the kit's rules are left out`);
ok(!lost.length, `none of them could match an element a client's screen draws${lost.length ? `: ${lost.slice(0, 12).join(' | ')}` : ''}`);
const frames = (s) => new Set([...s.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1])); const inApp = frames(appUiStyles);
const text = `${appUiStyles}\n${SCREENS.map(read).join('\n')}`;
const gone = [...frames(uiStyles)].filter(k => !inApp.has(k) && new RegExp(`(?<![\\w-])${k}(?![\\w-])`).test(text));
ok(!gone.length, `no animation is named whose frames were left out${gone.length ? `: ${gone.join(', ')}` : ''}`);
const sets = (s) => new Set([...bare(s).matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])); const has = sets(appUiStyles);
const unset = [...sets(uiStyles)].filter(v => !has.has(v) && new RegExp(`var\\(${v}\\)`).test(text));
ok(!unset.length, `no token is read with nothing to fall back on whose value was left out${unset.length ? `: ${unset.join(', ')}` : ''}`);

console.log('3. What Home waits for.');
for (const f of walk('src/clientapp')) if (f !== FRAME) ok(!/\buiStyles\b/.test(code(f)), `${f} does not carry the CRM's stylesheet`);
ok(/<style>\{appUiStyles \+ appStyles\}/.test(read('src/clientapp/ClientApp.jsx')) && /<style>\{\(readOnly \? appUiStyles : ''\) \+/.test(read('src/clientapp/portal/PortalApp.jsx')), 'the kit is on the page once: from ClientApp, and from the portal only in a preview, which has no ClientApp');
const APP = 'src/clientapp/portal/PortalApp.jsx';
const first = closure(['src/clientapp/ClientApp.jsx', APP]);
const chain = (f) => { const c = []; for (let x = f; x; x = first.get(x)) c.unshift(path.basename(x)); return c.join(' > '); };
const HEAVY = ['src/ui/icons.jsx', 'src/shared/semantics.js', 'src/shared/copy.js', 'src/shell/nav.js', 'src/shared/portalModules.js', 'src/shared/portalBlocks.js', 'src/shared/pricing.js', 'src/lib/invoices.js', INDEX,
  'src/clientapp/portal/PagesLook.jsx', 'src/clientapp/portal/pages.styles.js', 'src/shell/bootCss.js',
  ...['Project', 'Money', 'Files', 'You', 'blocks', 'sheets', 'Tasks', 'TasksBlock'].map(n => `src/clientapp/portal/${n}.jsx`), 'src/clientapp/tour/Tour.jsx', 'src/clientapp/icons.js', 'src/clientapp/forms/forms.styles.js', 'src/clientapp/forms/FormScreen.jsx', 'src/clientapp/posts/index.jsx', 'src/clientapp/share/SharePage.jsx'];
for (const f of HEAVY) { ok(fs.existsSync(path.join(ROOT, f)), `${f} is still where this check looks`); ok(!first.has(f), `Home does not wait for ${f}${first.has(f) ? ` (${chain(f)})` : ''}`); }
ok([...first.keys()].every(f => !/^src\/(pages|room)\//.test(f) && !/^src\/clientapp\/portal\/screens\//.test(f)), 'and for no page of the CRM, the site or the Call Room, and no screen that opens over it');
ok(first.has('src/clientapp/portal/Home.jsx') && first.has('src/shared/clientCopy.js') && first.has('src/shared/portalCards.js') && first.has('src/ui/appStyles.js'), 'Home, its words, the card maps and its stylesheet come with the shell');
for (const n of ['Project', 'Money', 'Files', 'You', 'blocks', 'sheets', 'TasksBlock']) ok(new RegExp(`(?:later|page)\\(\\(\\) => import\\('\\./${n}\\.jsx'\\)\\)`).test(read(APP)), `${n} is a file of its own`);
/* All businesses draws from blocks.jsx, so what only a page of his blocks needs is not that file's either: it comes with the block that draws it (pieces.js). */
const main = closure(['src/clientapp/ClientApp.jsx', APP, 'src/clientapp/portal/blocks.jsx']);
for (const f of ['src/clientapp/portal/Tasks.jsx', 'src/clientapp/portal/TasksBlock.jsx', 'src/clientapp/icons.js', 'src/clientapp/forms/forms.styles.js', 'src/clientapp/tour/Tour.jsx']) ok(!main.has(f), `nor does All businesses for ${f}`);
/* Words nobody sees yet still send for their font: Inter once went ahead of the app's own files on a phone's first visit because of two hidden lines. */
const { APP_BOOT_CSS } = await load('src/clientapp/appBoot.js');
for (const c of ['vz-app-slow', 'vz-app-late']) { const r = new RegExp(`\\.${c}\\{([^}]*)\\}`).exec(APP_BOOT_CSS)?.[1] || ''; ok(/visibility:hidden/.test(r) && /font-family:-apple-system/.test(r) && !/Inter/.test(r), `.${c} waits its turn in the phone's own letters`); }
const vite = read('vite.config.js');
ok(/moduleIds[^\n]*endsWith\('\/src\/pages\/Home\.jsx'\)/.test(vite) && !/\/\^Home-\//.test(vite), "the landing's preload finds its page by the file it holds, not by a name the client app's Home also has");
ok(/chunk\.imports\.filter/.test(read('vite.config.js')) && /home\.content\.split\(' '\)\.forEach/.test(read('index.html')), "the front page's chunk is asked for with the files it imports, so the headline does not wait a round trip more for them");

console.log('4. Its icons.');
const { piecesOf } = await load('src/clientapp/portal/pieces.js');
ok(piecesOf([{ type: 'needs' }, { type: 'businesses' }]).length === 0 && piecesOf([{ type: 'tasks' }, { type: 'card', ref: 'files' }]).join() === 'tasks,files,icons', 'a page of his blocks waits for what its own blocks draw from, All businesses for nothing');
const namesIn = (f, list) => [...(new RegExp(`${list} = \\{([\\s\\S]*?)\\n\\};`).exec(bare(read(f)))?.[1] || '').matchAll(/(\w+)(?:: \w+)?,/g)].map(m => m[1]);
const own = new Set(namesIn('src/ui/Icon.jsx', 'ICON_SET')); const late = new Set(/addIcons\(\{([^}]*)\}\)/.exec(read('src/clientapp/icons.js'))[1].split(',').map(x => x.trim()).filter(Boolean)); const every = new Set([...own, ...namesIn('src/ui/icons.jsx', 'ICONS')]);
ok(own.size > 40 && late.size > 10 && every.size > 110 && [...own, ...late].every(n => every.has(n)), `the first page has ${own.size} icons of ${every.size}, the pages after it ${late.size} more`);
for (const f of [...walk('src/clientapp').filter(x => x !== FRAME), 'src/shared/portalCards.js', 'src/shared/portalNeeds.js', 'src/lib/portalApp.js']) {
  const used = [...new Set([...code(f).matchAll(/['"](\w+)['"]/g)].map(m => m[1]).filter(n => every.has(n) && !own.has(n)))]; if (!used.length) continue;
  const byPiece = f === 'src/clientapp/portal/BuiltCards.jsx' && piecesOf([{ type: 'card', ref: 'referral' }]).includes('icons') && /icons: later\(\(\) => import\('\.\.\/icons'\)/.test(read(APP)); // his cards: the icons come with the page that has one
  ok(used.every(n => late.has(n)) && (byPiece || /^import '(\.\.?\/)+icons';$/m.test(read(f))), `${f} brings the icons it draws that the first page has not: ${used.join(', ')}`);
}
for (const f of ['src/pages/AdminApp.jsx', 'src/room/RoomApp.jsx']) ok(/^addIcons\(ICONS\);/m.test(read(f)) && /^addSemantics\(ID_LISTS\);/m.test(read(f)), `${f} has every icon, and what a label's id means, before it draws`);

console.log('5. The files that hold the words and the maps.');
ok(!importsOf('src/shared/portalCards.js').length && !importsOf('src/shared/clientCopy.js').length, 'neither imports anything');
const { COPY } = await load('src/shared/copy.js'); const { CLIENT_COPY } = await load('src/shared/clientCopy.js');
ok(Object.keys(CLIENT_COPY).length > 0 && Object.keys(CLIENT_COPY).every(k => COPY[k] === CLIENT_COPY[k]), `COPY hands on the client's words as they are (${Object.keys(CLIENT_COPY).join(', ')})`);
/* A key a client's file reads that is not in the client's words would be undefined on a phone and nowhere else. */
for (const f of walk('src/clientapp').filter(x => /CLIENT_COPY as COPY/.test(code(x)))) for (const m of code(f).matchAll(/\bCOPY\.(\w+)(?:\.(\w+))?(?:\.(\w+))?/g)) {
  const [, a, b, c] = m; const v = CLIENT_COPY[a]; const at = !b ? v : v?.[b]; const deep = !c || typeof at !== 'object' ? at : at?.[c];
  ok(deep !== undefined, `${f} reads ${m[0]}, which is in the client's words`);
}

console.log('6. How a sheet moves.');
{ /* SPEC 1e: a sheet rises once in 260ms, from the tokens, so Reduce motion (which zeroes them) still stills it. */
  const ms = (n) => Number(new RegExp(`--v-dur-${n}: (\\d+)ms;`).exec(tokenStyles)?.[1]);
  const rule = /\.pa-sheet\.v-sheet--bottom:not\(\.is-closing\) \{ animation-duration: calc\(([^;]*)\); \}/.exec(read('src/clientapp/portal/portal.styles.js'))?.[1] || '';
  const sum = rule.replace(/var\(--v-dur-(\w+)\)/g, (_, n) => ms(n));
  const took = /^[\d\s+*/.]+$/.test(sum) ? Function(`return ${sum}`)() : NaN;
  ok(took === 260 && !/\dms/.test(rule), `a client's sheet rises in 260ms, made of the kit's own times (${rule || 'no rule'} is ${took})`);
}

console.log('7. The stylesheets lose their comments in the build, and nothing else.');
{
  const { trimStyles, styleTemplates } = await load('src/shell/trimStyles.js'); let sheets = 0, before = 0, after = 0; const bad = [], left = [];
  const sheet = (js) => styleTemplates(parseAst(js)).map(t => ({ name: t.name, css: t.quasis.map(q => js.slice(q.start, q.end)).join('x0').replace(/\\([`$\\])/g, '$1') })); // x0 stands where a value goes in
  const flat = async (css) => (await transform(css, { loader: 'css', minify: true, logLevel: 'silent' })).code;
  for (const f of walk('src')) {
    const js = (await transform(read(f), { loader: 'jsx', jsx: 'automatic' })).code; const cut = trimStyles(js, parseAst); if (cut === null) continue;
    const a = sheet(js); const b = sheet(cut); before += js.length; after += cut.length;
    if (a.length !== b.length) { bad.push(f); continue; }
    for (let i = 0; i < a.length; i++) { sheets++; if (await flat(a[i].css) !== await flat(b[i].css)) bad.push(`${f} ${a[i].name}`); if (/\/\*/.test(b[i].css)) left.push(`${f} ${a[i].name}`); }
  }
  ok(sheets > 150 && !bad.length, `all ${sheets} sheets say the same without them${bad.length ? `: ${bad.join(', ')}` : ''}`);
  ok(!left.length, `none keeps a comment${left.length ? `: ${left.join(', ')}` : ''}`);
  ok(before - after > 50 * 1024 && /plugins: \[react\(\), vzTrimStyles\(\)/.test(vite), `and the build runs it (${Math.round((before - after) / 1024)} KB of them)`);
  ok(trimStyles("const a = '/* kept */'; const xStyles = `\n  .a { color: red; } /* gone */\n  .b { width: ${w /* mine */}px; }\n`;", parseAst) === "const a = '/* kept */'; const xStyles = `\n.a { color: red; }\n.b { width: ${w /* mine */}px; }\n`;", 'only a stylesheet is touched, and never what is between ${ }');
}

console.log(`\nclient-styles-test: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
