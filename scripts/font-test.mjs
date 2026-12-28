/* The fonts really hold the letters they are asked for (portal next, SPEC 1a). For months public/fonts/inter.woff2 held 733
 * characters and only one plain letter, so every host drew the device's own font and nothing said so. This reads the character map
 * out of each Inter file and fails when a letter, a number or a common mark is missing.
 *
 *   node scripts/font-test.mjs
 *   FONT_ROOT=<copy of the repository> node scripts/font-test.mjs     (the guard proof)
 *
 * It checks: the Inter faces in src/fonts.css name files that exist; every character below is inside a face's unicode-range AND in
 * that face's file (the browser asks only the file whose range matches); the variable weight axis covers 400 to 800; index.html
 * preloads the file that holds the plain letters; scripts/fetch-fonts.mjs writes that same file. No packages: a WOFF2 file is a
 * table directory and one Brotli stream, and its cmap table is stored as it is. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

/** The tables of a WOFF2 file, by tag (glyf and loca stay in their transformed form, which nothing here reads). */
export function woff2Tables(buf) {
  if (buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const n = buf.readUInt16BE(12); const packed = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = buf[p++]; v = v * 128 + (b & 127); if (!(b & 128)) return v; } throw new Error('a bad length'); };
  const dir = [];
  for (let i = 0; i < n; i++) {
    const flags = buf[p++]; let tag = TAGS[flags & 63];
    if ((flags & 63) === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; }
    const version = flags >> 6; const orig = base128();
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    dir.push({ tag, len: transformed ? base128() : orig });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(p, p + packed));
  const out = {}; let at = 0;
  for (const t of dir) { out[t.tag] = data.subarray(at, at + t.len); at += t.len; }
  return out;
}

/** Every character a cmap maps to a real glyph (formats 4 and 12, what a web font carries). */
export function cmapChars(t) {
  const has = new Set();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(4 + i * 8 + 4); const f = t.readUInt16BE(o);
    if (f === 12) for (let g = 0, k = t.readUInt32BE(o + 12); g < k; g++) { const q = o + 16 + g * 12; const from = t.readUInt32BE(q); const to = t.readUInt32BE(q + 4); const id = t.readUInt32BE(q + 8); for (let c = from; c <= to; c++) if (id + c - from) has.add(c); }
    if (f === 4) {
      const seg = t.readUInt16BE(o + 6) / 2; const E = o + 14; const S = E + seg * 2 + 2; const D = S + seg * 2; const R = D + seg * 2;
      for (let s = 0; s < seg; s++) {
        const end = t.readUInt16BE(E + s * 2); const start = t.readUInt16BE(S + s * 2); const delta = t.readUInt16BE(D + s * 2); const ro = t.readUInt16BE(R + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) { let g = ro ? t.readUInt16BE(R + s * 2 + ro + (c - start) * 2) : c; if (!ro || g) g = (g + delta) & 0xffff; if (g) has.add(c); }
      }
    }
  }
  return has;
}

const inRange = (range, c) => !range || range.split(',').some((r) => { const m = /^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i.exec(r.trim()); if (!m) return false; const a = parseInt(m[1], 16); return c >= a && c <= (m[2] ? parseInt(m[2], 16) : a); });
export const MUST = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?\'"()[]{}<>/\\|@#$%&*+-=_~^`', '\u2019', '\u2018', '\u201c', '\u201d', '\u2026', '\u00b7', '\u2022', '\u2013', '\u00a9', '\u00ae', '\u2122', '\u00b0', '\u00d7', '\u00e9', '\u00f1', '\u20ac', '\u00a0'];
const show = (c) => `${c} (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`;

export function runFontTest(root) {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const results = []; const ok = (c, m) => results.push({ ok: !!c, msg: m });
  const faces = [...read('src/fonts.css').matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]).filter((b) => /font-family:\s*'Inter'/.test(b))
    .map((b) => ({ url: /url\('([^']+)'\)/.exec(b)?.[1] || '', range: /unicode-range:\s*([^;]+);/.exec(b)?.[1] || '', weight: /font-weight:\s*([^;]+);/.exec(b)?.[1]?.trim() || '' }));
  ok(faces.length >= 1, `src/fonts.css declares Inter (${faces.length} faces)`);
  for (const f of faces) {
    const file = path.join(root, 'public', f.url);
    f.exists = fs.existsSync(file); ok(f.exists, `${f.url} exists`);
    if (!f.exists) { f.chars = new Set(); continue; }
    const t = woff2Tables(fs.readFileSync(file)); f.chars = cmapChars(t.cmap);
    const v = t.fvar; let axis = '';
    if (v) for (let i = 0, at = v.readUInt16BE(4), size = v.readUInt16BE(10); i < v.readUInt16BE(8); i++) if (v.toString('latin1', at + i * size, at + i * size + 4) === 'wght') axis = `${v.readInt32BE(at + i * size + 4) / 65536} to ${v.readInt32BE(at + i * size + 12) / 65536}`;
    const [lo, hi] = axis.split(' to ').map(Number);
    ok(f.weight === '400 800' && lo <= 400 && hi >= 800, `${f.url} covers weights 400 to 800 (${axis || 'no weight axis'})`);
  }
  const missing = MUST.filter((c) => { const n = c.codePointAt(0); return !faces.some((f) => inRange(f.range, n) && f.chars.has(n)); });
  ok(!missing.length, missing.length ? `Inter is missing ${missing.length} of ${MUST.length} characters: ${missing.slice(0, 12).map(show).join(' ')}` : `Inter holds every letter, number and common mark (${MUST.length})`);
  /* The browser asks only the faces whose range matches, the last declared first: a face that claims a plain letter it does not hold costs a second file. */
  const liars = faces.filter((f) => MUST.some((c) => inRange(f.range, c.codePointAt(0)) && !f.chars.has(c.codePointAt(0))));
  ok(!liars.length, `no Inter face claims a plain character it does not hold${liars.length ? `: ${liars.map((f) => f.url).join(', ')}` : ''}`);
  const plain = faces.find((f) => f.chars.has(0x61) && inRange(f.range, 0x61));
  const name = plain ? path.basename(plain.url, '.woff2') : '';
  const html = read('index.html'); const list = /var fonts = ([^;]+);/.exec(html)?.[1] || '';
  ok(name && (list.match(new RegExp(`'${name}'`, 'g')) || []).length === 2 && !/'inter'/.test(list), `index.html preloads the file with the plain letters on both hosts (${name || 'none'}; ${list})`);
  ok(name && new RegExp(`${name}\\.woff2`).test(read('scripts/fetch-fonts.mjs')), `scripts/fetch-fonts.mjs writes ${name || 'the plain file'}.woff2`);
  return results;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = runFontTest(process.env.FONT_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  for (const r of results) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.msg}`);
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\nfont-test: ${results.length - bad} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
}
