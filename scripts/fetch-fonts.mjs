/* Self hosted fonts (Prompt 15, corrected by the faster landing prompt).
 * Downloads the latin subset of the fonts both hosts use from Google Fonts
 * into public/fonts and writes src/fonts.css with the @font-face rules, so
 * the sites serve their type from the same origin (one fewer host for the
 * CSP, offline through the service worker, the preloads in index.html).
 * Run again only to change the set; it needs the network.
 *
 *   node scripts/fetch-fonts.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';

/* Inter is fetched as the variable font, one file per subset (weights 400 to 800): latin, the plain letters every page draws, and
 * latin-ext, the extended face a page asks for only when it holds one of those letters. Barlow Condensed, the admin's display face,
 * is its three static weights. The subset comment sits BEFORE each @font-face in Google's CSS, so it is matched together with the
 * block it names (the first version of this script read the comment that followed a block, which is the next block's: that is how
 * inter.woff2 came to hold the extended letters only). Each face keeps its own unicode-range, and scripts/font-test.mjs reads the
 * files after a run: a file that lost its letters fails preship. */
const FAMILIES = [
  { family: 'Inter', axis: 'wght@400..800', weight: '400 800', files: { 'latin-ext': 'inter.woff2', latin: 'inter-latin.woff2' } },
  { family: 'Barlow Condensed', axis: 'wght@500;600;700', slug: 'barlow-condensed' },
];
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
mkdirSync('public/fonts', { recursive: true });
let css = `/* Self hosted fonts (scripts/fetch-fonts.mjs), font-display: swap. Do not edit by hand. */\n`;
for (const f of FAMILIES) {
  const url = `https://fonts.googleapis.com/css2?family=${f.family.replace(/ /g, '+')}:${f.axis}&display=swap`;
  const text = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
  for (const m of text.matchAll(/\/\* (\S+) \*\/\s*@font-face\s*\{([^}]*)\}/g)) {
    const [, subset, b] = m;
    const named = f.files?.[subset];
    if (f.files ? !named : subset !== 'latin') continue;
    const weight = f.weight || /font-weight:\s*([\d ]+)/.exec(b)?.[1]?.trim();
    const src = /url\((https:[^)]+\.woff2)\)/.exec(b)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(b)?.[1];
    if (!weight || !src) continue;
    const file = named || `${f.slug}-${weight}.woff2`;
    const buf = Buffer.from(await (await fetch(src, { headers: { 'User-Agent': UA } })).arrayBuffer());
    writeFileSync(`public/fonts/${file}`, buf);
    css += `@font-face { font-family: '${f.family}'; font-style: normal; font-weight: ${weight}; font-display: swap; src: url('/fonts/${file}') format('woff2');${range ? ` unicode-range: ${range};` : ''} }\n`;
    console.log(`  ${file}  ${(buf.length / 1024).toFixed(1)} KB`);
  }
}
writeFileSync('src/fonts.css', css);
console.log('wrote src/fonts.css');
