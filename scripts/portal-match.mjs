#!/usr/bin/env node
/* THE MATCH: the built portal beside the approved design, measured (portal next, docs/PORTAL-NEXT-PROMPT.md "MATCHING THE DESIGN").
 *
 *   npx vite build && node scripts/portal-match.mjs            all 93 pictures: ./dist and ./api, to .tmp-verify/portal-match
 *   node scripts/portal-match.mjs --only 3a,4b                 the screens whose id starts so (a dash is fine: 3a-Home, walk-04)
 *   node scripts/portal-match.mjs --width 390                  the phone's 77, or --width 1440 the computer's 16
 *   node scripts/portal-match.mjs --milestone 4                the screens of milestones 1 to 4 only
 *   node scripts/portal-match.mjs --out <dir> --dist <dir> --api <dir> --lines 40 (how many lines a screen prints, 0 for all)
 *   node scripts/portal-match.mjs --prove                      no build, no browser: every approved screen against itself says
 *                                                              nothing, and against a copy with a row moved 6px, a word changed,
 *                                                              a button's color changed and a row gone says all four
 *
 * WHAT IS COMPARED WITH WHAT
 *   scripts/portal-match-approved.json    the approved side: every part of each of the 93 pictures, measured once in the browser by
 *       measure() below, from the design's own markup and styles (docs/portal-approved/code) in a frame that draws the picture
 *       (its share of pixels off by more than 24 of 255 is each screen's "off", in percent). Nobody edits it by hand.
 *   scripts/portal-match-screens.mjs      how to reach each screen in the build, and EXCEPT, the differences that are allowed.
 *   the build                             opened by scripts/portal-serve.mjs on the real handlers and the design's sample accounts,
 *       Mon, Dec 28, 2026, 5:30 PM New York, at the picture's own size, one device pixel per pixel (every picture is 1x).
 *
 * A PART is a thing a person sees, never a class name: words (a run of text in one element), a tap (a button, a link, a tab, a tick,
 * a switch), a field, a picture, an icon (known by its drawing), a box (a card, a row with a line under it, a bar, a sheet: anything
 * with a surface, named by its first words) and a mark (a surface with nothing in it: a dot, a step of a bar). The whole page is
 * measured, below the fold too. Parts are matched by kind and words in reading order, within the page, the top bar, the side
 * menu, the menu bar, the action bar, an open sheet and what floats. With a sheet or a menu open only that and its scrim count; under a
 * full cover (the welcome, the code) only the cover.
 *
 * A DIFFERENCE: a part missing, a part extra, a different order, different words, another icon, and for a matched part
 *   box          left, top, width or height off by more than 4px. In the page the top counts from the start of the content (the
 *                start itself is one line of its own), in a sheet from the sheet's top left corner, elsewhere from the screen's.
 *   type         font size, weight, line height, struck through
 *   color        of the words, the surface, the edge or the icon, as drawn (see through colors and opacity worked out over what is
 *                behind), more than 6 of 255 away
 *   radius       more than 1px away, a pill being half its height
 *   padding      more than 1px away AND what is inside sits differently (padding nobody can see is not a difference)
 * What it cannot name: a glass bar's blur (its color over the ground is all that is measured), a shadow, and what is inside a picture. The
 * PIXELS column and the side picture show those: approved, built, and where they differ.
 * One cause is one line: parts that moved together, or changed in the same way, are named together. The JSON lists every one.
 *
 * It prints each screen's lines, the EXCEPT list with every reason, then the summary, and exits 1 when anything differs, when a screen
 * is not built yet, or when EXCEPT has a line without a reason. A screen whose address or tap is not in the build says "not built
 * yet" and the run goes on. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)); const REPO = path.resolve(HERE, '..');
export const APPROVED_FILE = path.join(HERE, 'portal-match-approved.json');
const PICS = path.join(REPO, 'docs', 'portal-approved');
export const GROUPS = ['page', 'top', 'side', 'menu', 'bar', 'sheet', 'over', 'cover'];
export const SIZES = { 390: { width: 390, height: 844 }, 1440: { width: 1440, height: 900 } };

/* ── MEASURE: runs in the page, on the approved render and on the build alike. Returns { start, foot, sticks, scrim, parts }. ── */
export function measure() {
  const VW = innerWidth; const VH = innerHeight; const css = new Map(); const st = (e) => { let s = css.get(e); if (!s) { s = getComputedStyle(e); css.set(e, s); } return s; };
  const n1 = (v) => Math.round(v * 2) / 2; const px = (v) => parseFloat(v) || 0;
  const rgba = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v || ''); if (m) { const a = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [a[0], a[1], a[2], a.length > 3 ? a[3] : 1]; } const s = /color\(srgb ([^)]+)\)/.exec(v || ''); if (s) { const a = s[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return [a[0] * 255, a[1] * 255, a[2] * 255, a.length > 3 ? a[3] : 1]; } return [0, 0, 0, 0]; };
  const over = (c, b) => [0, 1, 2].map(i => c[i] * c[3] + b[i] * (1 - c[3])).concat(1); const txt = (c) => c.slice(0, 3).map(v => Math.round(v)).join(' ');
  const far = (a, b) => Math.max(...[0, 1, 2].map(i => Math.abs(a[i] - b[i])));

  /* What scrolls: the window, or the box around main that does. */
  const main = document.querySelector('main'); let box = null; for (let e = main && main.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/auto|scroll/.test(st(e).overflowY)) { box = e; break; }
  const scrolled = box ? box.scrollTop : scrollY;
  const inScroll = (e) => !box || box.contains(e);
  const anchor = (e) => { for (let x = e; x && x !== document.documentElement; x = x.parentElement) { if (x === box) return null; const p = st(x).position; if (p === 'fixed') return x; if (p === 'sticky' && (st(x).bottom !== 'auto' || st(x).top !== 'auto')) return x; } return null; };

  /* Seen or not, and how much of it: every edge that cuts it, but not the fold (a box that scrolls shows the rest later). */
  const shown = (e, r) => {
    let [l, t, R, b] = [r.left, r.top, r.right, r.bottom]; let y = true; let x = true;
    for (let p = e; p && p !== document.body; p = p.parentElement) {
      const s = st(p); if (s.display === 'contents') continue;
      const q = p.getBoundingClientRect(); const scr = p === box || /auto|scroll/.test(s.overflowY);
      if (scr) y = false; if (/auto|scroll/.test(s.overflowX) && s.overflowX !== 'visible' && p !== box && p.scrollWidth > p.clientWidth + 1) x = false;
      if (p !== e || !r.own) { if (y && /hidden|clip/.test(s.overflowY)) { t = Math.max(t, q.top); b = Math.min(b, q.bottom); } if (x && /hidden|clip/.test(s.overflowX)) { l = Math.max(l, q.left); R = Math.min(R, q.right); } }
      if (s.clipPath && /inset\((50|100)%/.test(s.clipPath)) return null;
      if (s.position === 'fixed') break;
    }
    return R - l > 1.5 && b - t > 1.5 ? { left: l, top: t, right: R, bottom: b, width: R - l, height: b - t } : null;
  };
  const see = new Map(); const opacity = (e) => { if (!e || e === document.documentElement) return 1; if (!see.has(e)) see.set(e, px(st(e).opacity) * opacity(e.parentElement)); return see.get(e); };
  const alive = (e) => st(e).visibility === 'visible' && opacity(e) > 0.02;
  const bgs = new Map([[document.documentElement, over(rgba(st(document.documentElement).backgroundColor), [255, 255, 255, 1])]]);
  const ground = (e) => { if (!e) return [255, 255, 255, 1]; if (!bgs.has(e)) bgs.set(e, over(rgba(st(e).backgroundColor), ground(e.parentElement))); return bgs.get(e); };
  const faded = (c, e) => { const o = opacity(e); if (o > 0.985) return c; let top = null; for (let p = e; p && p !== document.documentElement; p = p.parentElement) if (px(st(p).opacity) < 0.985) top = p; const b = ground(top ? top.parentElement : null); return over([c[0], c[1], c[2], o], b); };
  const drawn = (v, e, b) => txt(faded(over(rgba(v), b), e));

  /* The layer that counts: an open dialog or menu, else a cover over the whole screen, else everything. */
  const isDialog = '[role=dialog],[role=alertdialog],dialog[open]';
  const dialogs = [...document.querySelectorAll(isDialog)].filter(e => alive(e) && shown(e, e.getBoundingClientRect())); let dialog = dialogs.length ? dialogs[dialogs.length - 1] : null;
  /* A menu that dropped open is a layer of its own too: the box it floats in. */
  if (!dialog) for (const m of document.querySelectorAll('[role=menu],[role=listbox]')) if (alive(m) && shown(m, m.getBoundingClientRect())) for (let e = m; e && e !== document.body && !dialog; e = e.parentElement) if (/absolute|fixed/.test(st(e).position)) dialog = e;
  let cover = null;
  if (!dialog) {
    const at = [[0.5, 0.5], [0.5, 0.06], [0.5, 0.94], [0.04, 0.5], [0.96, 0.5]].map(([x, y]) => document.elementFromPoint(VW * x, VH * y));
    for (let e = at[0]; e && e !== document.body; e = e.parentElement) { const r = e.getBoundingClientRect(); const s = st(e); if (!(main && e.contains(main)) && /absolute|fixed/.test(s.position) && r.top <= 1 && r.left <= 1 && r.right >= VW - 1 && r.bottom >= VH - 1 && rgba(s.backgroundColor)[3] > 0.98 && at.every(x => x && e.contains(x))) cover = e; }
  }
  const layer = dialog || cover || document.body; const origin = dialog ? dialog.getBoundingClientRect() : null;
  const mr = main && main.getBoundingClientRect(); const start = main && !dialog && !cover ? n1(mr.top + px(st(main).paddingTop) + (anchor(main) ? 0 : scrolled)) : 0;

  const groups = new Map();
  const groupOf = (e) => {
    if (groups.has(e)) return groups.get(e); let g;
    if (dialog) g = e === dialog ? 6 : 5; else if (cover) g = 7;
    else if (e.closest('aside,[role=complementary]')) g = 2;
    else {
      const a = anchor(e);
      if (a || !inScroll(e)) { const t = (a || e).getBoundingClientRect(); g = e.closest('[role=status],[role=alert],[aria-live],[data-tour="bar"]') ? 6 : e.closest('nav') ? (t.top < VH / 2 && t.bottom < VH / 2 ? 1 : 3) : t.top < VH / 2 && t.bottom < VH / 2 ? 1 : 4; if (main && main.contains(e) && a && st(a).position === 'sticky' && st(a).bottom === 'auto') g = 0; } else g = main && !main.contains(e) ? 1 : 0;
    }
    groups.set(e, g); return g;
  };
  let sticks = false;
  const place = (e, r) => {
    const g = groupOf(e); let y = r.top; let x = r.left;
    if (g === 5) { x -= origin.left; y -= origin.top; for (let p = e.parentElement; p && p !== dialog; p = p.parentElement) if (/auto|scroll/.test(st(p).overflowY)) y += p.scrollTop; } else if (g === 0) y += scrolled - start; else if (g === 1) { if (anchor(e) || !inScroll(e)) sticks = true; else y += scrolled; } else if (g === 2) { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(st(p).overflowY)) y += p.scrollTop; }
    return [n1(x), n1(y), n1(r.width), n1(r.height)];
  };
  const inView = (g, r) => g === 0 || g === 1 || g === 5 || g === 2 || (r.bottom > 1 && r.top < VH - 1 && r.right > 1 && r.left < VW - 1);

  /* The parts, in the order they are written. */
  const TAP = 'button,a[href],summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],input[type=checkbox],input[type=radio],input[type=submit],input[type=button]';
  const FIELD = 'textarea,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=submit]):not([type=button])';
  /* Which font draws the words: the first in the list that is here. One the page never loaded, but this computer has, is not the app's. */
  const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|BlinkMacSystemFont)$/i; const pen = document.createElement('canvas').getContext('2d'); const fonts = new Map(); const bare = (s) => s.trim().replace(/^["']|["']$/g, '');
  const wide = (f) => { pen.font = f; return pen.measureText('mmmMMMwiIl0Qg@').width; }; const here = (f) => ['monospace', 'serif'].some(g => Math.abs(wide(`72px "${f}", ${g}`) - wide(`72px ${g}`)) > 0.5);
  const fontOf = (s) => {
    const key = `${s.fontFamily}|${s.fontWeight}`; if (fonts.has(key)) return fonts.get(key); let out = 'a system font';
    for (const f of s.fontFamily.split(',').map(bare)) {
      if (GENERIC.test(f)) break; const own = [...document.fonts].filter(x => bare(x.family).toLowerCase() === f.toLowerCase());
      if (own.length) { const ok = own.filter(x => x.status === 'loaded'); if (!ok.length) continue; const has = ok.some(x => { const [a, b] = String(x.weight).replace('normal', '400').replace('bold', '700').split(' ').map(Number); return +s.fontWeight >= a && +s.fontWeight <= (b || a); }); out = has ? f : `${f} without a ${s.fontWeight}`; break; }
      if (here(f)) { out = `${f} off this computer, never loaded by the page`; break; }
    }
    fonts.set(key, out); return out;
  };
  const type = (s) => ({ ff: fontOf(s), fs: n1(px(s.fontSize)), fw: +s.fontWeight, lh: s.lineHeight === 'normal' ? 0 : n1(px(s.lineHeight)), ls: Math.round(px(s.letterSpacing) * 100) / 100 });
  const ink = (s) => (s.webkitTextFillColor && s.webkitTextFillColor !== s.color ? s.webkitTextFillColor : s.color);
  /* Where a part is on the screen, when all of it is in sight: null under the fold, cut by a box that scrolls, or with something that floats over it. */
  const floats = []; for (const e of (dialog || document).querySelectorAll('*')) { const p = st(e).position; if (!(/fixed|sticky/.test(p) || (p === 'absolute' && box && !dialog && !box.contains(e))) || !alive(e)) continue; const r = e.getBoundingClientRect(); if (r.width * r.height < VW * VH * 0.9) floats.push([e, r]); else for (const q of e.querySelectorAll('*')) if (alive(q) && (rgba(st(q).backgroundColor)[3] > 0.02 || st(q).backgroundImage !== 'none')) { const b = q.getBoundingClientRect(); if (b.width * b.height < VW * VH * 0.9) floats.push([e, b]); } }
  const inSight = (e, v) => {
    if (v.left < 0 || v.top < 0 || v.right > VW || v.bottom > VH) return null; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(st(p).overflowY + st(p).overflowX)) { const q = p.getBoundingClientRect(); if (v.left < q.left - 0.6 || v.top < q.top - 0.6 || v.right > q.right + 0.6 || v.bottom > q.bottom + 0.6) return null; }
    for (const [f, q] of floats) if (!f.contains(e) && !e.contains(f) && v.left < q.right && v.right > q.left && v.top < q.bottom && v.bottom > q.top) return null;
    return [v.left, v.top, v.width, v.height].map(n1);
  };
  const parts = []; const at = []; const clean = (s) => s.replace(/[\s\u00a0]+/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').trim();
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36).slice(-5); };
  const radius = (s, r) => { const half = Math.min(r.width, r.height) / 2; const v = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(q => Math.round(Math.min(half, /%/.test(q) ? half * px(q) / 50 : px(q)) * 2) / 2); return v.every(q => q === v[0]) ? String(v[0]) : v.join(' '); };
  const edges = (s, e, b) => { const v = ['Top', 'Right', 'Bottom', 'Left'].map(k => (s[`border${k}Style`] === 'none' || px(s[`border${k}Width`]) < 0.4 || rgba(s[`border${k}Color`])[3] < 0.02 ? '' : `${n1(px(s[`border${k}Width`]))} ${drawn(s[`border${k}Color`], e, b)}`)); return v.every(q => q === v[0]) ? v[0] : v.map(q => q || '0').join(', '); };
  const surface = (e, s, r, kind, up) => {
    const under = ground(e.parentElement); const own = ground(e); const grad = /gradient|url\(/.test(s.backgroundImage) ? (/url\(/.test(s.backgroundImage) ? 'picture' : 'shaded') : '';
    const has = rgba(s.backgroundColor)[3] > 0.02 && far(own, under) > 1.5; const bd = edges(s, e, own);
    const o = { bg: has ? txt(faded(own, e)) : '', im: grad, r: radius(s, r), bd, pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(v => n1(px(v))).join(' ') };
    /* A shadow with no blur and no offset is an edge: --v-shadow-1 to 3 draw a card's line so, and an open step its ring. */
    if (s.boxShadow !== 'none' && (e.matches(FIELD) || !e.matches(':focus-visible'))) { let wide = 0; for (const q of s.boxShadow.split(/,(?![^(]*\))/)) { const m = /(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/.exec(q); if (m && !+m[1] && !+m[2] && !+m[3] && +m[4] > wide && rgba(q)[3] > 0.02) { o.ring = `${n1(+m[4] - wide)} ${drawn(q, e, under)}`; wide = +m[4]; } } }
    if (s.outlineStyle !== 'none' && px(s.outlineWidth) > 0 && !e.matches(':focus-visible')) o.ring = `${n1(px(s.outlineWidth))} ${drawn(s.outlineColor, e, under)}`;
    const holdsPicture = !kind && o.r !== '0' && /hidden|clip/.test(s.overflowX) && e.querySelector('img,video,canvas');
    if (!kind && !has && !grad && !bd && !o.ring && !holdsPicture) return -1;
    if (!kind && r.width >= VW - 1 && r.height >= VH - 1) return -1;
    return add(e, r, kind || 'box', '', o, up);
  };
  const add = (e, r, k, w, o, up) => { const v = shown(e, Object.assign({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, k === 'text' ? {} : { own: 1 })); const g = groupOf(e); if (!v || !inView(g, v)) return -1; const [x, y, W, H] = place(e, v); parts.push({ k, w, g, p: up, x, y, W, H, ...o }); at.push(inSight(e, v)); return parts.length - 1; };
  const said = (e, s, t) => (/uppercase/.test(s.textTransform) ? clean(t).toUpperCase() : clean(t));
  const walk = (e, up) => {
    if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TITLE|OPTION)$/i.test(e.tagName)) return;
    const s = st(e); if (s.display === 'none') return;
    const r = e.getBoundingClientRect(); const live = alive(e); const name = e.localName; let me = up;
    if (name === 'svg') {
      if (live && r.width) { const SHAPE = 'path,circle,ellipse,rect,line,polyline,polygon,use,image,text'; const shape = e.querySelector(SHAPE); if (shape) { const c = getComputedStyle(shape); const line = c.stroke !== 'none'; const col = line ? c.stroke : c.fill; add(e, r, 'icon', '', { ...(line ? { sw: Math.round(px(c.strokeWidth) * 100) / 100 } : {}), d: hash([...e.querySelectorAll(SHAPE)].map(q => ['d', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'points', 'x1', 'x2', 'y1', 'y2', 'rx', 'ry', 'href'].map(a => q.getAttribute(a) || '').join(' ')).join('|')), c: drawn(col, e, ground(e.parentElement)) }, up); } }
      return;
    }
    if (/^(img|video|canvas|iframe)$/.test(name)) { if (live && r.width) add(e, r, 'picture', '', { r: radius(s, r), fit: s.objectFit, ...((name === 'img' && !e.naturalWidth) || (name === 'video' && (e.error || e.networkState === 3) && !e.poster) ? { dead: 1 } : {}) }, up); return; }
    if (e.matches(FIELD)) {
      if (live) { const v = clean(e.type === 'password' ? '*'.repeat(e.value.length) : e.value || ''); const ph = !v && e.placeholder ? getComputedStyle(e, '::placeholder').color : s.color; const i = surface(e, s, r, 'field', up); if (i >= 0) { const own = ground(e); Object.assign(parts[i], { w: v || clean(e.placeholder || ''), n: clean((e.labels && e.labels[0] && e.labels[0].textContent) || e.getAttribute('aria-label') || ''), ...type(s), c: drawn(ph, e, own) }); } } return;
    }
    if (s.display !== 'contents' && live && r.width) {
      if (e.matches(TAP)) { const i = surface(e, s, r, 'tap', up); if (i >= 0) { me = i; const on = e.checked ?? (e.getAttribute('aria-checked') || e.getAttribute('aria-selected') || e.getAttribute('aria-pressed')); if (on !== null && on !== undefined && on !== '') parts[i].on = String(on) === 'true' ? 1 : 0; parts[i].n = clean(e.getAttribute('aria-label') || ''); } } else if (e !== document.body && e !== layer) { const i = surface(e, s, r, '', up); if (i >= 0) me = i; } else if (e === dialog || (e === cover && e.matches(TAP))) { const i = surface(e, s, r, 'box', -1); if (i >= 0) me = i; }
      for (const q of ['::before', '::after']) {
        const c = getComputedStyle(e, q); if (c.content === 'none' || c.content === 'normal' || c.display === 'none' || c.visibility !== 'visible' || px(c.opacity) < 0.02) continue;
        const w = px(c.width); const h = px(c.height); const b = ground(e); const own = over(rgba(c.backgroundColor), b); const has = rgba(c.backgroundColor)[3] > 0.02 && far(own, b) > 1.5; const bd = edges(c, e, own); if (!(w > 0.4 && h > 0.4) || (!has && !bd)) continue;
        const abs = /absolute|fixed/.test(c.position); const x = r.left + px(s.borderLeftWidth) + (abs ? px(c.left) : px(s.paddingLeft)); const y = r.top + px(s.borderTopWidth) + (abs ? px(c.top) : px(s.paddingTop)); const rr = { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
        add(e, rr, 'mark', '', { bg: has ? txt(faded(own, e)) : '', im: '', r: radius(c, rr), bd, pad: '' }, me);
      }
    }
    let run = ''; let line = null;
    const flush = () => { const t = said(e, s, run); if (t && live && line) { add(e, line, 'text', t, { sp: (/^\s/.test(run) ? 1 : 0) + (/\s$/.test(run) ? 2 : 0), ...type(s), c: drawn(ink(s), e, ground(e)), ...(/line-through/.test(s.textDecorationLine) ? { cut: 1 } : {}) }, me); } run = ''; line = null; };
    for (const n of e.childNodes) {
      if (n.nodeType === 3) { run += n.data; if (n.data.trim()) { const q = document.createRange(); q.selectNodeContents(n); for (const a of q.getClientRects()) if (a.width > 0.2) line = line ? { left: Math.min(line.left, a.left), top: Math.min(line.top, a.top), right: Math.max(line.right, a.right), bottom: Math.max(line.bottom, a.bottom) } : { left: a.left, top: a.top, right: a.right, bottom: a.bottom }; if (line) { line.width = line.right - line.left; line.height = line.bottom - line.top; } } } else if (n.nodeType === 1) { if (n.localName === 'br') { run += ' '; continue; } flush(); walk(n, me); }
    }
    flush();
  };
  walk(layer, -1);

  /* A box with nothing in it is a mark; a box or a tap is called by its first words. */
  const kids = parts.map(() => []); parts.forEach((q, i) => { if (q.p >= 0) kids[q.p].push(i); });
  const first = (i) => { for (const j of kids[i]) { if (parts[j].k === 'text') return parts[j].w; const w = parts[j].k === 'field' ? '' : first(j); if (w) return w; } return ''; };
  const all = (i) => kids[i].map(j => (parts[j].k === 'text' ? parts[j].w : all(j))).filter(Boolean).join(' ');
  parts.forEach((q, i) => { if (q.k === 'box' && !kids[i].length) q.k = 'mark'; if (q.k === 'box') q.w = first(i).slice(0, 48); if (q.k === 'tap') { q.w = all(i).slice(0, 80) || q.n; if (!all(i)) q.said = 1; } });
  let foot = 0; if (main && !dialog && !cover) { const h = box ? box.scrollHeight : document.documentElement.scrollHeight; const low = Math.max(0, ...parts.filter(q => q.g === 0).map(q => q.y + q.H)); if (h > (box ? box.clientHeight : VH) + 1) foot = n1(h - low - start); }
  let scrim = ''; if (dialog) for (const e of document.elementsFromPoint(3, 3)) { if (dialog.contains(e) || /^(HTML|BODY)$/.test(e.tagName)) continue; const c = rgba(st(e).backgroundColor); const r = e.getBoundingClientRect(); if (c[3] > 0.02 && c[3] < 0.99 && r.width >= VW - 1 && r.height >= VH - 1) { const f = st(e).backdropFilter || ''; scrim = `${txt(c)} at ${Math.round(c[3] * 100)}%${/blur/.test(f) ? `, ${f}` : ''}`; break; } }
  return { start, foot, sticks, scrim, sheets: dialogs.length, parts, at };
}

/* ── The approved file: a table of looks and one short row a part. ── */
const LOOKS = ['ff', 'fs', 'fw', 'lh', 'ls', 'sw', 'c', 'cut', 'bg', 'im', 'r', 'bd', 'pad', 'ring', 'd', 'fit', 'on', 'said'];
export function pack(screens) {
  const looks = []; const seen = new Map(); const out = {};
  for (const [id, s] of Object.entries(screens)) {
    const parts = s.parts.map(q => { const look = JSON.stringify(Object.fromEntries(LOOKS.filter(k => q[k] !== undefined && q[k] !== '').map(k => [k, q[k]]))); if (!seen.has(look)) { seen.set(look, looks.length); looks.push(JSON.parse(look)); } const row = [q.k, q.w, q.g, q.p, q.x, q.y, q.W, q.H, seen.get(look)]; if (q.n && q.n !== q.w) row.push(q.n); return row; });
    out[id] = { ...s, parts };
  }
  return { looks, screens: out };
}
export function unpack(file) {
  const out = {};
  for (const [id, s] of Object.entries(file.screens)) out[id] = { ...s, parts: s.parts.map(([k, w, g, p, x, y, W, H, l, n]) => ({ k, w, g, p, x, y, W, H, ...file.looks[l], ...(n ? { n } : {}) })) };
  return out;
}

/* ── SEEN: a part that is in the page and not in the picture of it. The screenshot is read where each part in sight should be: words, an
 * icon and a dot need a pixel on the way to their own color, a picture something in it, and the approved picture's own colors. Whatever
 * hides it (another part on top, a see through fill, a filter, a clip) is caught by the same look. ── */
export function look(got, shot, pic, want) {
  const px = (P, x, y) => { const i = (Math.round(y) * P.width + Math.round(x)) * 4; return [P.data[i], P.data[i + 1], P.data[i + 2]]; }; const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  got.parts.forEach((q, i) => {
    const r = got.at && got.at[i]; if (!r) return; const [l, t, w, h] = r; const x2 = Math.min(shot.width, l + w); const y2 = Math.min(shot.height, t + h);
    if (/^(text|icon|mark)$/.test(q.k)) {
      const c = rgb(q.k === 'mark' ? q.bg : q.c); if (c.length !== 3 || (q.k === 'mark' && (q.im || !q.bg))) return; const seen = new Map(); let best = 999;
      for (let y = Math.ceil(t); y < y2; y++) for (let x = Math.ceil(l); x < x2; x++) { const p = px(shot, x, y); best = Math.min(best, far(p, c)); const k = p.join(' '); seen.set(k, (seen.get(k) || 0) + 1); }
      if (!seen.size) return; const under = rgb([...seen].sort((a, b) => b[1] - a[1])[0][0]); const gap = far(under, c); if (q.k === 'mark' ? best > 24 : gap > 12 && best > gap * 0.7) q.gone = 1;
    } else if (q.k === 'picture' && !q.dead) { let lo = [255, 255, 255]; let hi = [0, 0, 0]; for (let y = Math.ceil(t) + 1; y < y2 - 1; y += 2) for (let x = Math.ceil(l) + 1; x < x2 - 1; x += 2) { const p = px(shot, x, y); lo = lo.map((v, k) => Math.min(v, p[k])); hi = hi.map((v, k) => Math.max(v, p[k])); } if (far(lo, hi) < 8) q.gone = 1; }
  });
  /* The same picture? Both seen as eight by eight squares, each in its own place (the approved file says where it is in sight). */
  if (pic && want) got.same = (i, j) => { const A = want.seen && want.seen[i]; const r = got.at[j]; if (!A || !r || got.parts[j].dead || got.parts[j].gone) return true;
    const tone = (P, [l, t, w, h], n, m) => { const o = [0, 0, 0]; let c = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const p = px(P, Math.min(P.width - 1, l + w * (n + (x + 0.5) / 4) / 8), Math.min(P.height - 1, t + h * (m + (y + 0.5) / 4) / 8)); for (let k = 0; k < 3; k++) o[k] += p[k]; c++; } return o.map(v => v / c); }; let sum = 0; for (let n = 0; n < 8; n++) for (let m = 0; m < 8; m++) sum += far(tone(pic, A, n, m), tone(shot, r, n, m)); return sum / 64 <= 24; };
  return got;
}
/* An open sheet's own corner: what is in it counts from there. */
const sheetOf = (s) => s.parts.find(q => q.g === 6 && q.p < 0 && q.k !== 'text');
const sheetOff = (want, got) => { const a = sheetOf(want); const b = sheetOf(got); return a && b ? [b.x - a.x, b.y - a.y] : [0, 0]; };

/* Words cut into pieces by the markup and not by the eye (one line, one look, a word space or less between) are one part. */
const TYPE = ['ff', 'fs', 'fw', 'lh', 'ls', 'c', 'cut'];
export function join(s) {
  const to = []; const parts = []; const at = []; const last = (q) => { const b = parts[parts.length - 1]; return b && b.k === 'text' && q.k === 'text' && b.p0 === q.p && b.g === q.g && TYPE.every(k => b[k] === q[k]) && Math.abs(b.y - q.y) <= 1 && Math.abs(b.H - q.H) <= 1 && q.H < q.fs * 1.6 && q.x - b.x - b.W > -1 && q.x - b.x - b.W < q.fs * 0.35 ? b : null; };
  s.parts.forEach((q, i) => { const b = last(q); if (b) { const gap = q.x - b.x - b.W; b.w += (gap > q.fs * 0.12 || b.sp & 2 || q.sp & 1 ? ' ' : '') + q.w; b.sp = q.sp; b.W = q.x + q.W - b.x; to.push(parts.length - 1); const [u, v] = [at[at.length - 1], s.at && s.at[i]]; at[at.length - 1] = u && v ? [u[0], u[1], v[0] + v[2] - u[0], u[3]] : null; return; } to.push(parts.length); parts.push({ ...q, p0: q.p }); at.push(s.at ? s.at[i] : null); });
  for (const q of parts) { q.p = q.p >= 0 ? to[q.p] : -1; delete q.p0; } return { ...s, parts, ...(s.at ? { at } : {}) };
}

/* ── COMPARE: two measurements to a list of differences. ── */
const rgb = (s) => String(s || '').split(' ').map(Number);
/* The same token is the same color: 2 of 255 is what rounding two see through layers can cost. The closest two in the design are 4 apart. */
const colorOff = (a, b) => (!a || !b ? a !== b : Math.max(...rgb(a).map((v, i) => Math.abs(v - rgb(b)[i]))) > 2);
const alike = (a, b) => { // how much of two lines is the same, 0 to 1, by the letters in order
  if (a === b) return 1; if (!a || !b) return 0; const n = b.length; let row = new Array(n + 1).fill(0);
  for (let i = 0; i < a.length; i++) { const next = [0]; for (let j = 0; j < n; j++) next.push(a[i] === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j])); row = next; }
  return 2 * row[n] / (a.length + n);
};
const nearBy = (a, b, d) => Math.abs(a.x - b.x) <= d && Math.abs(a.y - b.y) <= d;
/* How well an approved part and a built one go together; 0 is never. The place only settles which of two alike it is. */
function fit(a, b) {
  if (a.k !== b.k) { const s = a.k + b.k; if (/^(tapbox|boxtap|boxmark|markbox)$/.test(s) && nearBy(a, b, 12) && Math.abs(a.W - b.W) <= 12 && Math.abs(a.H - b.H) <= 12) return 4; return 0; }
  const place = Math.max(0, 1 - (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) / 600);
  if (a.k === 'icon') return a.d === b.d ? 5 + place : nearBy(a, b, 12) ? 3 + place : 0;
  if (a.k === 'picture') return Math.abs(a.W - b.W) <= 24 && Math.abs(a.H - b.H) <= 24 ? 6 + place : nearBy(a, b, 24) ? 4 + place : 0;
  if (a.k === 'mark') return Math.abs(a.W - b.W) <= 2 && Math.abs(a.H - b.H) <= 2 ? 3 + (colorOff(a.bg, b.bg) ? 0 : 1) + place : nearBy(a, b, 8) ? 2 + place : 0;
  if (a.w === b.w) return 12 + place * 2;
  const s = alike(a.w, b.w); if (s >= 0.6) return 4 + 4 * s + place; return nearBy(a, b, 10) && (a.k !== 'text' || Math.abs(a.H - b.H) <= 12) ? 3 + place : 0;
}
/* The best pairing that keeps both in order. */
function align(A, B) {
  const n = A.length; const m = B.length; const f = A.map(a => B.map(b => fit(a, b))); const t = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], f[i][j] ? f[i][j] + t[i + 1][j + 1] : 0);
  const pairs = []; let i = 0; let j = 0;
  while (i < n && j < m) { if (f[i][j] && t[i][j] === f[i][j] + t[i + 1][j + 1]) pairs.push([i++, j++]); else if (t[i][j] === t[i + 1][j]) i++; else j++; }
  return pairs;
}
const KIND = { text: '', tap: 'button ', field: 'field ', picture: 'picture ', icon: 'icon ', box: 'box ', mark: 'mark ' };
const quote = (w) => (w.length > 60 ? `"${w.slice(0, 57)}..."` : `"${w}"`);
export function nameOf(parts, i) {
  const q = parts[i]; if (q.k === 'field') return `field ${quote(q.n || q.w)}`; if (q.w) return `${KIND[q.k]}${quote(q.w)}`;
  for (let p = q.p; p >= 0; p = parts[p].p) if (parts[p].w) return `${KIND[q.k]}in ${quote(parts[p].w)}`;
  for (let j = i - 1; j >= 0; j--) if (parts[j].k === 'text' && parts[j].g === q.g) return `${KIND[q.k]}after ${quote(parts[j].w)}`;
  return `${KIND[q.k]}in the ${GROUPS[q.g]}`;
}
/* How far a box's edges are from what is in it (top, right, bottom, left); a sheet and what is in it count from different corners, so not there. */
const insideOf = (parts) => { const u = parts.map(() => null); for (const q of parts) for (let p = q.p; p >= 0 && parts[p].g === q.g; p = parts[p].p) { const b = u[p]; u[p] = b ? [Math.min(b[0], q.x), Math.min(b[1], q.y), Math.max(b[2], q.x + q.W), Math.max(b[3], q.y + q.H)] : [q.x, q.y, q.x + q.W, q.y + q.H]; } return parts.map((q, i) => (u[i] ? [u[i][1] - q.y, q.x + q.W - u[i][2], q.y + q.H - u[i][3], u[i][0] - q.x] : null)); };

export function compare(want0, got0) {
  const want = join(want0); const got = join(got0); const A = want.parts; const B = got.parts; const out = []; const say = (kind, i, j, was, is, extra) => out.push({ kind, part: i >= 0 ? nameOf(A, i) : j >= 0 ? nameOf(B, j) : 'the page', group: i >= 0 ? A[i].g : j >= 0 ? B[j].g : 0, approved: was, built: is, i, j, ...extra });
  if (Math.abs(want.start - got.start) > 4) say('start', -1, -1, `the content starts ${want.start}px down`, `${got.start}px`);
  if (want.sheets !== undefined && got.sheets > Math.max(1, want.sheets)) say('sheets', -1, -1, `${want.sheets} open`, `${got.sheets} open at once`);
  if (want.scrim !== got.scrim) say('scrim', -1, -1, want.scrim || 'nothing behind the sheet', got.scrim || 'nothing');
  if (want.foot && Math.abs(want.foot - got.foot) > 4) say('foot', -1, -1, `${want.foot}px free under the last thing`, `${got.foot}px`);
  if (want.scrolled && want.sticks !== got.sticks) say('scroll', -1, -1, want.sticks ? 'the top bar stays while the page scrolls' : 'the top bar scrolls away with the page', want.sticks ? 'it scrolls away' : 'it stays');
  const pairs = []; const inA = insideOf(A); const inB = insideOf(B);
  /* Four pixels on the screen, not four from a start that is itself four off: a start or a sheet that is near enough to say nothing is added back. */
  const ds = Math.abs(want.start - got.start) > 4 ? 0 : got.start - want.start; const sh = sheetOff(want, got); const so = sh.some(v => Math.abs(v) > 4) ? [0, 0] : sh;
  for (let g = 0; g < GROUPS.length; g++) {
    const ia = A.map((q, i) => i).filter(i => A[i].g === g); const ib = B.map((q, i) => i).filter(i => B[i].g === g); if (!ia.length && !ib.length) continue;
    const hit = align(ia.map(i => A[i]), ib.map(i => B[i])).map(([a, b]) => [ia[a], ib[b]]); const usedA = new Set(hit.map(h => h[0])); const usedB = new Set(hit.map(h => h[1]));
    /* The same thing somewhere else in the order. */
    for (const i of ia) if (!usedA.has(i) && A[i].w && A[i].k !== 'box') { const j = ib.find(x => !usedB.has(x) && B[x].k === A[i].k && B[x].w === A[i].w); if (j !== undefined) { usedA.add(i); usedB.add(j); hit.push([i, j]); const before = (P, k, idx) => { for (let x = idx.indexOf(k) - 1; x >= 0; x--) if (P[idx[x]].k === 'text') return `after ${quote(P[idx[x]].w)}`; return 'first'; }; say('order', i, j, before(A, i, ia), before(B, j, ib)); } }
    for (const i of ia) if (!usedA.has(i)) say('missing', i, -1, '', ''); for (const j of ib) if (!usedB.has(j)) say('extra', -1, j, '', '');
    pairs.push(...hit);
  }
  pairs.sort((a, b) => a[0] - b[0]); const padded = new Set();
  for (const [i, j] of pairs) {
    const a = A[i]; const b = B[j]; const both = (k) => a[k] !== undefined && b[k] !== undefined;
    if (a.k !== b.k && !/mark/.test(a.k + b.k)) say('role', i, j, a.k === 'tap' ? 'something to tap' : 'not a button', b.k === 'tap' ? 'a button' : 'not a button');
    if (a.k !== 'box' && a.k !== 'mark' && a.k === b.k && a.w !== b.w) { const kid = a.k === 'tap' && !a.said && A.some((q, x) => q.k === 'text' && under(A, x, i)); if (!kid) say('words', i, j, a.w, b.w); }
    if (a.k === 'icon' && a.k === b.k && a.d !== b.d) say('icon', i, j, a.d, b.d);
    const off = [b.x - a.x + (a.g === 5 ? so[0] : 0), b.y - a.y + (a.g === 0 ? ds : a.g === 5 ? so[1] : 0), b.W - a.W, b.H - a.H]; if (off.some(v => Math.abs(v) > 4)) say('box', i, j, [a.x, a.y, a.W, a.H], [b.x, b.y, b.W, b.H], { off });
    if (b.dead && !a.dead) say('picture', i, j, 'a picture', 'one that did not load'); else if (b.gone) say('not seen', i, j, 'on the screen', 'in the page and nothing drawn there'); else if (a.k === 'picture' && b.k === 'picture' && got.same && !got.same(i, j)) say('picture', i, j, 'this picture', 'another one');
    if (a.k === 'icon' && both('sw') && a.d === b.d && Math.abs(a.sw - b.sw) > 0.1) say('line', i, j, a.sw, b.sw);
    if (a.fs && b.fs) { if (a.ff && b.ff && a.ff !== b.ff) say('font', i, j, a.ff, b.ff); if (both('ls') && Math.abs(a.ls - b.ls) > 0.06) say('letter spacing', i, j, a.ls, b.ls); if (Math.abs(a.fs - b.fs) > 0.25) say('font size', i, j, a.fs, b.fs); if (a.fw !== b.fw) say('weight', i, j, a.fw, b.fw); if (a.lh && b.lh && Math.abs(a.lh - b.lh) > 0.5) say('line height', i, j, a.lh, b.lh); if (!!a.cut !== !!b.cut) say('struck through', i, j, a.cut ? 'yes' : 'no', b.cut ? 'yes' : 'no'); }
    if (both('c') && colorOff(a.c, b.c)) say('color', i, j, a.c, b.c);
    if (/tap|box|mark|field/.test(a.k)) {
      if (colorOff(a.bg || '', b.bg || '')) say('background', i, j, a.bg || 'none', b.bg || 'none'); if ((a.im || '') !== (b.im || '')) say('background', i, j, a.im || 'plain', b.im || 'plain');
      const ea = String(a.bd || ''); const eb = String(b.bd || ''); const cut = (s) => s.split(', ').map(v => v.split(' ')); if (ea !== eb) { const [x, y] = [cut(ea), cut(eb)]; if (x.length !== y.length || x.some((v, k) => Math.abs((v[0] || 0) - (y[k][0] || 0)) > 0.5 || (v.length > 1 && y[k].length > 1 && colorOff(v.slice(1).join(' '), y[k].slice(1).join(' '))))) say('border', i, j, ea || 'none', eb || 'none'); }
      if ((a.ring || '') !== (b.ring || '')) say('ring', i, j, a.ring || 'none', b.ring || 'none');
      const pa = String(a.pad || '0').split(' ').map(Number); const pb = String(b.pad || '0').split(' ').map(Number); if (inA[i] && inB[j] && pa.length === 4 && pb.length === 4 && pa.some((v, k) => Math.abs(v - pb[k]) > 1 && Math.abs(inA[i][k] - inB[j][k]) > 1)) { say('padding', i, j, a.pad, b.pad); padded.add(i); }
    }
    if (/tap|box|mark|field|picture/.test(a.k) && (a.bg || a.bd || a.ring || a.im || b.bg || b.bd || a.k === 'picture')) { const [x, y] = [String(a.r).split(' '), String(b.r).split(' ')]; const pill = (q) => +q.r > 0 && +q.r === Math.round(Math.min(q.W, q.H)) / 2; if (!(pill(a) && pill(b)) && (x.length !== y.length || x.some((v, k) => Math.abs(v - y[k]) > 0.5))) say('radius', i, j, a.r, b.r); }
    if (both('on') && a.on !== b.on) say('state', i, j, a.on ? 'on' : 'off', b.on ? 'on' : 'off');
  }
  /* SPACING: the room between a part and the one before it in the same box, or the box's own edge when it is the first. The steps of --v-space
   * are 4px, so 4px in place would let a whole step go by: here it is 1.5px. What is already named as moved, or as another size, is not told twice. */
  const moved = new Map(out.filter(q => q.kind === 'box').map(q => [q.i, q.off])); const still = (i, axis) => Math.abs((moved.get(i) || [0, 0])[axis]) <= 4;
  const mate = new Map(pairs); const rows = (P) => { const m = new Map(); P.forEach((q, i) => { const k = `${q.g} ${q.p}`; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return P.map((q, i) => { const l = m.get(`${q.g} ${q.p}`); return l[l.indexOf(i) - 1] ?? -1; }); }; const beforeA = rows(A); const beforeB = rows(B); const near = (v, w) => Math.abs(v - w) <= 1;
  for (const [i, j] of pairs) {
    const [a, b] = [A[i], B[j]]; const [u, v] = [beforeA[i], beforeB[j]]; if (a.k !== b.k || !near(a.W, b.W) || !near(a.H, b.H)) continue;
    if (u >= 0 && v >= 0 && mate.get(u) === v) {
      const [c, d] = [A[u], B[v]]; if (!near(c.W, d.W) || !near(c.H, d.H)) continue; const below = (p, q) => q.y - p.y - p.H; const beside = (p, q) => q.x - p.x - p.W;
      if (below(c, a) > -1 && below(d, b) > -1) { if (Math.abs(below(c, a) - below(d, b)) > 1.5 && still(i, 1) && still(u, 1)) say('space above', i, j, `${below(c, a)}px`, `${below(d, b)}px`); } else if (beside(c, a) > -1 && beside(d, b) > -1 && Math.abs(beside(c, a) - beside(d, b)) > 1.5 && still(i, 0) && still(u, 0) && (a.p < 0 || B[b.p] && near(A[a.p].W, B[b.p].W))) say('space before', i, j, `${beside(c, a)}px`, `${beside(d, b)}px`);
    } else if (u < 0 && v < 0 && a.p >= 0 && b.p >= 0 && mate.get(a.p) === b.p && !padded.has(a.p) && A[a.p].g === a.g) {
      const [c, d] = [A[a.p], B[b.p]]; const [y, x] = [(b.y - d.y) - (a.y - c.y), (b.x - d.x) - (a.x - c.x)]; // what sits in the middle of a box that grew is the box's difference
      if (Math.abs(y) > 1.5 && still(i, 1) && still(a.p, 1) && !(Math.abs(d.H - c.H) > 1 && near(y, (d.H - c.H) / 2))) say('space above', i, j, `${a.y - c.y}px`, `${b.y - d.y}px`); if (Math.abs(x) > 1.5 && still(i, 0) && still(a.p, 0) && !(Math.abs(d.W - c.W) > 1 && near(x, (d.W - c.W) / 2))) say('space before', i, j, `${a.x - c.x}px`, `${b.x - d.x}px`);
    }
  }
  return out;
}
const under = (P, i, top) => { for (let p = P[i].p; p >= 0; p = P[p].p) if (p === top) return true; return false; };

/* One cause, one line. */
export function lines(items) {
  const out = []; const more = (l) => (l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.join(', ')); const names = (l) => more([...new Set(l.map(q => q.part))]);
  for (const kind of ['missing', 'extra']) { let run = []; const end = () => { if (run.length) { const worded = run.filter(q => /"/.test(q.part) && !/^(icon|mark|picture)/.test(q.part)); const l = [...new Set((worded.length ? worded : run).map(q => q.part))]; out.push(`${kind}: ${l.length > 6 ? `${l.slice(0, 5).join(', ')} and ${l.length - 5} more` : l.join(', ')}${worded.length && run.length > worded.length ? ` (${run.length} parts in all)` : ''}, in the ${GROUPS[run[0].group]}`); } run = []; }; const at = kind === 'missing' ? 'i' : 'j'; for (const q of items.filter(x => x.kind === kind)) { if (run.length && (q[at] !== run[run.length - 1][at] + 1 || q.group !== run[0].group)) end(); run.push(q); } end(); }
  for (const q of items) { if (/^(start|foot|scrim|scroll|sheets)$/.test(q.kind)) out.push(`${q.kind}: ${q.approved}, built ${q.built}`); if (q.kind === 'order') out.push(`order: ${q.part} comes ${q.approved}, built ${q.built}`); if (q.kind === 'words') out.push(`words: ${quote(q.approved)}, built ${quote(q.built)}`); if (q.kind === 'role') out.push(`role: ${q.part} is ${q.approved}, built ${q.built}`); if (q.kind === 'icon') out.push(`another drawing: ${q.part}`); }
  let run = []; const same = (a, b) => a.group === b.group && a.off.every((v, k) => Math.abs(v - b.off[k]) <= (k < 2 ? 1 : 4)); const boxes = items.filter(q => q.kind === 'box');
  const tell = () => { if (!run.length) return; const [x, y, w, h] = run[0].off; const t = [Math.abs(x) > 4 && `${Math.abs(x)}px ${x > 0 ? 'right' : 'left'}`, Math.abs(y) > 4 && `${Math.abs(y)}px ${y > 0 ? 'lower' : 'higher'}`, Math.abs(w) > 4 && `${Math.abs(w)}px ${w > 0 ? 'wider' : 'narrower'}`, Math.abs(h) > 4 && `${Math.abs(h)}px ${h > 0 ? 'taller' : 'shorter'}`].filter(Boolean).join(', '); out.push(`box: ${run[0].part} is ${t}${run.length > 1 ? `, and ${run.length - 1} part${run.length > 2 ? 's' : ''} with it, to ${run[run.length - 1].part}` : ` (approved ${run[0].approved.join(' ')}, built ${run[0].built.join(' ')})`}`); run = []; };
  for (const q of boxes) { if (run.length && !same(run[0], q)) tell(); run.push(q); } tell();
  const by = new Map(); for (const q of items.filter(x => /^(font|font size|weight|line height|letter spacing|line|struck through|color|background|border|ring|padding|space above|space before|radius|state|picture|not seen)$/.test(x.kind))) { const k = `${q.kind} ${q.approved}, built ${q.built}`; if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
  for (const [k, l] of by) out.push(`${k}: ${names(l)}`);
  return out;
}

/* ── The allow list. A line without one of the two reasons fails the run. ── */
export const REASONS = ['the server does not send it', 'behavior that had to stay'];
const starts = (id, k) => id === k || id.startsWith(`${k}-`);
export function allow(id, items, except) {
  const left = []; let n = 0;
  for (const q of items) { const e = except.find(x => [].concat(x.screen).some(k => k === '*' || starts(id, k)) && (!x.kind || [].concat(x.kind).includes(q.kind)) && (x.part instanceof RegExp ? x.part.test(q.part) : q.part.includes(x.part))); if (e) { e.used = (e.used || 0) + 1; n++; } else left.push(q); }
  return { left, allowed: n };
}

/* ── THE PROOF, with no browser: nothing against itself, all four faults against a copy. ── */
export function prove(approved) {
  const bad = []; let loud = 0; const copy = (o) => JSON.parse(JSON.stringify(o)); const drop = (s, gone) => { const at = new Map(); const keep = s.parts.filter((q, i) => { if (gone.has(i)) return false; at.set(i, at.size); return true; }); keep.forEach(q => { q.p = at.has(q.p) ? at.get(q.p) : -1; }); s.parts = keep; };
  for (const [id, s] of Object.entries(approved)) {
    if (!s.parts.length) continue; const quiet = compare(s, copy(s)); if (quiet.length) bad.push(`${id} against itself: ${lines(quiet)[0]}`);
    const t = copy(s); const words = t.parts.map((q, i) => i).filter(i => t.parts[i].k === 'text' && t.parts[i].w.length > 6); if (words.length < 4) continue; loud++;
    const [moved, changed, gone] = [words[1], words[2], words[words.length - 1]]; const btn = t.parts.findIndex(q => (q.k === 'tap' || q.k === 'box') && q.bg);
    t.parts[moved].y += 6; const wasWords = t.parts[changed].w; t.parts[changed].w = wasWords.replace(/\S+$/, 'Zebra'); if (btn >= 0) t.parts[btn].bg = t.parts[btn].bg === '1 200 90' ? '200 1 90' : '1 200 90';
    const names = [nameOf(s.parts, moved), wasWords, btn >= 0 ? nameOf(s.parts, btn) : '', nameOf(s.parts, gone)]; drop(t, new Set([gone])); const got = compare(s, t);
    if (!got.some(q => q.kind === 'box' && q.part === names[0] && Math.abs(q.off[1]) === 6)) bad.push(`${id}: ${names[0]} moved 6px and it said nothing`);
    if (!got.some(q => q.kind === 'words' && q.approved === wasWords)) bad.push(`${id}: a word of ${quote(wasWords)} changed and it said nothing`);
    if (btn >= 0 && !got.some(q => q.kind === 'background' && q.i === btn)) bad.push(`${id}: ${names[2]} changed color and it said nothing`);
    if (!got.some(q => q.kind === 'missing' && q.part === names[3])) bad.push(`${id}: ${names[3]} went missing and it said nothing`);
    if (got.length > 4) bad.push(`${id}: four faults, ${got.length} differences: ${lines(got).join(' | ').slice(0, 300)}`);
  }
  return { bad, loud };
}

/* ── THE RUN ── */
async function run(args) {
  const { SCREENS, EXCEPT } = await import('./portal-match-screens.mjs'); const approved = unpack(JSON.parse(fs.readFileSync(APPROVED_FILE, 'utf8')));
  const wrong = EXCEPT.filter(x => !REASONS.includes(x.why) || !x.part || !x.screen); const only = String(args.only || '').split(',').map(s => s.trim()).filter(Boolean);
  const list = SCREENS.filter(s => (!only.length || only.some(k => starts(s.id, k) || s.pic.startsWith(k))) && (!args.width || s.width === Number(args.width)) && (!args.milestone || s.milestone <= Number(args.milestone)));
  if (!list.length) { console.error('portal-match: no screen with that name. The names are in scripts/portal-match-screens.mjs.'); process.exit(2); }
  const dist = path.resolve(args.dist || process.env.AUDIT_DIST || path.join(REPO, 'dist')); const api = path.resolve(args.api || process.env.AUDIT_API || path.join(REPO, 'api'));
  for (const [k, f] of [['--dist', path.join(dist, 'index.html')], ['--api', path.join(api, 'showcase.js')]]) if (!fs.existsSync(f)) { console.error(`portal-match: ${k} has no ${path.basename(f)} (${f})${k === '--dist' ? '. Build first: npx vite build' : ''}`); process.exit(2); }
  const { chromium } = await import('playwright-core'); const { PNG } = (await import('pngjs')).default; const { startPortalServer, clockInit } = await import('./portal-serve.mjs');
  const out = path.resolve(args.out || path.join(REPO, '.tmp-verify', 'portal-match')); fs.mkdirSync(out, { recursive: true }); const t0 = performance.now(); const cap = args.lines === undefined ? 40 : Number(args.lines);
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
  const all = new Map(SCREENS.map(s => [s.key, s])); const results = new Map(); let open = null; let server = null; let tour = null;
  const shut = async () => { if (open) await open.context.close().catch(() => {}); open = null; };
  const serve = async (want) => { if (server && tour === want) return; await shut(); if (server) await server.close(); server = await startPortalServer({ dist, api, account: 'all', tour: want }); tour = want; };
  /* A screen that starts from another one goes on in the same page when that one was just opened. */
  const reach = async (s) => {
    if (s.demo) throw new NotHere(s.demo);
    const from = s.from && all.get(s.from); if (from) { if (open && open.key === s.from) { for (const t of s.taps) await step(open.page, t); await quiet(open); open.key = s.key; return; } await reach(from); for (const t of s.taps) await step(open.page, t); await quiet(open); open.key = s.key; return; }
    await serve(s.serve?.tour !== false); await shut(); server.reset(); if (s.serve?.data) s.serve.data(server.stores); for (const [ms, re] of s.serve?.delay || []) server.setDelay(ms, re); for (const [re, status] of s.serve?.fail || []) for (let i = 0; i < 6; i++) server.failNext(re, status);
    const context = await browser.newContext({ viewport: SIZES[s.width], deviceScaleFactor: 1, isMobile: false, hasTouch: s.width === 390, timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'dark', reducedMotion: s.hold || s.motion ? 'no-preference' : 'reduce', serviceWorkers: 'block' });
    await context.addInitScript({ content: clockInit.content + (s.hour ? `{const p=globalThis.__vzPin;const o=p.off+(${s.hour}-17.5)*3600000;Object.defineProperty(p,'off',{get:()=>o,set:()=>{}});}` : '') }); if (s.browser) await context.addInitScript(s.browser); if (s.account && !s.serve?.signedOut) await context.addCookies([server.cookieFor(s.account)]);
    const page = await context.newPage(); let flying = 0; let last = performance.now(); const down = () => { flying--; last = performance.now(); }; page.on('request', r => { if (r.url().includes('/api/')) { flying++; last = performance.now(); } }); page.on('requestfinished', r => { if (r.url().includes('/api/')) down(); }); page.on('requestfailed', r => { if (r.url().includes('/api/')) down(); });
    open = { context, page, key: '', idle: () => !flying && performance.now() - last > 150, words: s.wait || s.hold || '', slow: !!s.serve?.delay }; await page.goto(`${server.base}/app${s.at === '/' ? '' : s.at}`, { waitUntil: s.hold ? 'commit' : 'load' }); await quiet(open, s);
    const now = new URL(page.url()).pathname.replace(/^\/app/, '') || '/'; if (now !== s.at.split('?')[0] && !(s.lands || []).includes(now)) throw new NotHere(`${s.at} opens ${now}`);
    if (s.wait && !(await page.evaluate(t => document.body.innerText.includes(t), s.wait))) throw new NotHere(`"${s.wait}" never came`);
    if (s.hold && !(await page.evaluate(t => document.body.innerText.includes(t), s.hold))) throw new NotHere(`no "${s.hold}" on opening`);
    for (const t of s.taps) await step(page, t); if (!s.hold) await quiet(open); open.key = s.key;
  };
  const tidy = async (page) => { await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 1500); }))); for (const a of document.getAnimations()) { try { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); } catch { /* it had no end */ } } await new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); }); }); };
  /* Settled: the words waited for are there, no read on its way, nothing that says it is busy (a button that works, a page still in its waiting
   * shape: its file is on the way, which no read tells, unless the picture is of the waiting itself), and the same words three looks in a row. */
  const quiet = async (o, s) => { const words = s ? o.words : ''; const end = performance.now() + (o.slow ? 9000 : words ? 3000 : 6000); let was = null; let n = 0; while (performance.now() < end) { const t = await o.page.evaluate(all => ([...document.querySelectorAll(all ? '[aria-busy=true]' : 'button[aria-busy=true]')].some(e => e.getClientRects().length) || document.getAnimations().some(a => a.effect?.target?.closest?.('button') && a.effect.getComputedTiming().iterations === Infinity) ? `busy ${performance.now()}` : `${document.body.innerText}|${document.querySelectorAll('*').length}`), !words && !o.slow); if (words) { if (t.includes(words)) break; } else if (o.idle() && t === was && t.length > 5) { if (++n >= 2) break; } else n = 0; was = t; await o.page.waitForTimeout(words ? 30 : 60); } await tidy(o.page); };

  for (const s of list.sort((a, b) => (a.serve?.tour === false) - (b.serve?.tour === false))) {
    const want = approved[s.key]; const r = { id: s.id, pic: s.pic, width: s.width, milestone: s.milestone, state: 'same', items: [], lines: [], allowed: 0 }; results.set(s.key, r); const base = path.join(out, s.key.replace('/', '-'));
    const parent = s.from && results.get(s.from);
    try {
      if (parent && parent.state === 'not built yet') throw new NotHere(parent.why.startsWith('it starts from') ? parent.why : `it starts from ${parent.id}: ${parent.why}`);
      if (!want) throw new Error(`no ${s.key} in portal-match-approved.json`);
      await reach(s); if (!open.page.url().startsWith(server.base)) throw new NotHere(`it went to ${new URL(open.page.url()).host || 'nowhere'}`);
      const measured = await open.page.evaluate(measure); const shot = await open.page.screenshot(); fs.writeFileSync(`${base}.built.png`, shot);
      const pic = fs.readFileSync(path.join(PICS, s.pic)); fs.writeFileSync(`${base}.approved.png`, pic); const [A, B] = [PNG.sync.read(pic), PNG.sync.read(shot)]; r.pixels = beside(PNG, A, B, `${base}.side.png`); const got = look(join(measured), B, A, want);
      const a = allow(s.id, compare({ ...want, scrolled: s.taps.some(t => t.scroll) }, got), EXCEPT.filter(x => !wrong.includes(x))); r.items = a.left; r.allowed = a.allowed;
      const twin = s.sameAs && results.get(s.sameAs); if (twin && twin.state !== 'not built yet') { const seen = new Set(twin.items.map(q => `${q.kind}|${q.part}|${q.approved}|${q.built}`)); const n = r.items.length; r.items = r.items.filter(q => !seen.has(`${q.kind}|${q.part}|${q.approved}|${q.built}`)); r.twin = n - r.items.length; }
      r.lines = lines(r.items); if (r.items.length) r.state = 'differs'; else if (r.twin) { r.state = 'differs'; r.only = twin.id; }
    } catch (e) { if (!(e instanceof NotHere)) { r.state = 'failed'; r.why = String(e.message || e).split('\n')[0]; } else { r.state = s.demo ? 'not in the app' : 'not built yet'; r.why = e.message; } if (open && !parent) await shut(); else if (open) open.key = ''; }
    console.log(`\n${s.key}  ${r.only ? `differs only as ${r.only} does` : r.state === 'differs' ? `${r.items.length} difference${r.items.length > 1 ? 's' : ''}` : r.state}${r.why ? `: ${r.why}` : ''}${r.allowed ? `, ${r.allowed} allowed` : ''}${r.twin ? `${r.only ? '' : ', and'} (${r.twin} already named there)`.replace(', and (', `, and as ${s.sameAs} (`) : ''}`); for (const l of cap ? r.lines.slice(0, cap) : r.lines) console.log(`  ${l}`); if (cap && r.lines.length > cap) console.log(`  ... ${r.lines.length - cap} more lines (--lines 0, or the JSON)`);
    fs.writeFileSync(`${base}.json`, JSON.stringify(r, null, 1));
  }
  await shut(); if (server) await server.close(); await browser.close();

  const rows = [...results.values()]; const count = (st) => rows.filter(r => r.state === st).length; const kinds = {}; for (const r of rows) for (const q of r.items) kinds[q.kind] = (kinds[q.kind] || 0) + 1;
  console.log(`\nALLOWED (EXCEPT in scripts/portal-match-screens.mjs), ${EXCEPT.length} lines`); for (const x of EXCEPT) console.log(`  ${[].concat(x.screen).join(', ')}: ${x.part} (${x.kind ? [].concat(x.kind).join(', ') : 'anything'}): ${x.why || 'NO REASON'}${x.note ? `, ${x.note}` : ''}${x.used ? '' : '  [nothing in this run needed it]'}`);
  console.log(`\n${'SCREEN'.padEnd(38)}${'M'.padEnd(3)}${'STATE'.padEnd(16)}${'MISSING'.padStart(8)}${'EXTRA'.padStart(7)}${'WORDS'.padStart(7)}${'BOX'.padStart(6)}${'LOOK'.padStart(6)}${'PIXELS'.padStart(9)}`);
  for (const r of rows) { const c = (...k) => String(r.items.filter(q => k.includes(q.kind)).length || '').padStart(6); const known = c('missing', 'extra', 'words', 'box'); console.log(`${r.pic.replace('.png', '').padEnd(38)}${String(r.milestone).padEnd(3)}${(r.only ? `as ${r.only}` : r.state).slice(0, 15).padEnd(16)}  ${c('missing')} ${c('extra')} ${c('words')}${c('box')}${String(r.items.length - Number(known) || '').padStart(6)}${r.pixels === undefined ? '' : `${r.pixels.toFixed(1)}%`.padStart(9)}`); }
  const demo = count('not in the app'); const good = rows.length - count('differs') - count('not built yet') - count('failed') - demo; const summary = { screens: rows.length, same: good, differs: count('differs'), notBuilt: count('not built yet'), failed: count('failed'), notInTheApp: demo, seconds: Math.round((performance.now() - t0) / 1000), kinds };
  fs.writeFileSync(path.join(out, 'portal-match.json'), JSON.stringify({ summary, except: EXCEPT.map(({ used, ...x }) => ({ ...x, part: String(x.part), used: used || 0 })), screens: rows }, null, 1));
  console.log(`\n${summary.screens} screens: ${good} match, ${summary.differs} differ, ${summary.notBuilt} not built yet, ${summary.failed} failed to open${demo ? `, ${demo} of the demo's own` : ''}. ${summary.seconds} seconds. ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}\nPictures and JSON: ${out}`);
  if (wrong.length) console.log(`\n${wrong.length} EXCEPT line${wrong.length > 1 ? 's' : ''} without a screen, a part or one of the reasons: ${REASONS.join(' / ')}`);
  return summary.differs || summary.notBuilt || summary.failed || wrong.length ? 1 : 0;
}
class NotHere extends Error {}

/* A step: { role, name } taps it, { type, text } fills the field with that label, { scroll } moves the page, { left } waits for a message to leave by itself (it
 * stays five seconds, and a picture taken at its last moment has it one time and not the next). A finger's tap: it must be reachable. */
async function step(page, t) {
  if (t.left) { const till = performance.now() + 9000; while (await page.evaluate(w => document.body.innerText.includes(w), t.left)) { if (performance.now() > till) throw new NotHere(`"${t.left}" never leaves`); await page.waitForTimeout(100); } return; }
  if (t.scroll !== undefined) { await page.evaluate(async n => { const m = document.querySelector('main'); let e = null; for (let p = m && m.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { e = p; break; } e = e || document.scrollingElement; for (let i = 0; i < 12; i++) { const to = Math.min(n === 'end' ? Infinity : n, e.scrollHeight - e.clientHeight); if (i > 1 && Math.abs(e.scrollTop - to) < 1.5) break; e.scrollTo({ top: to, behavior: 'instant' }); await new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); }); } /* a page with smooth scrolling is not caught on its way, and one that grows as it goes is followed to its end */ }, t.scroll); return; }
  /* The walkthrough takes no tap for 400ms after each of its steps (useTour.js, 5), so a second tap of a double tap does nothing: nobody taps that fast. */
  if (!t.type && await page.evaluate(() => !!document.querySelector('[data-tour="bar"]'))) await page.waitForTimeout(450);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const word = t.name || t.type; const names = [new RegExp(`^${esc(word)}$`), new RegExp(`^${esc(word)}\\b`), new RegExp(esc(word))].slice(0, /\w$/.test(word) ? 3 : 2);
  const find = async () => { for (const n of names) for (const role of t.type ? ['textbox'] : t.role.split('|')) { const l = page.getByRole(role, { name: n }); for (let i = Math.min(await l.count(), 12) - 1; i >= 0; i--) { const e = l.nth(i); if (await e.isVisible() && !(await e.evaluate(q => { const d = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(x => x.getBoundingClientRect().height).pop(); return d && !d.contains(q); }))) { if (i && !t.last) { const first = l.first(); if (await first.isVisible() && !(await page.locator('[role=dialog]').count())) return first; } return e; } } } return null; };
  let e = null; const end = performance.now() + 1500; while (!e && performance.now() < end) { e = await find(); if (!e) await page.waitForTimeout(100); }
  if (!e) throw new NotHere(`no ${t.type ? 'field' : t.role.split('|')[0]} "${word}"`);
  if (t.type) await e.fill(t.text); else { try { await e.click({ timeout: 2500 }); } catch { throw new NotHere(`"${word}" is there and a finger cannot reach it`); } }
  await page.mouse.move(0, 0); await page.waitForTimeout(60); // nothing is left under the pointer
}

/* Approved, built and where they differ, side by side; the share of pixels more than 24 of 255 apart, the device's round corners left out. */
export function beside(PNG, a, b, file) {
  const { width: w, height: h } = a; const o = new PNG({ width: w * 3 + 32, height: h }); o.data.fill(255); let n = 0; const R = w < 500 ? 46 : 14;
  const corner = (x, y) => { const dx = x < R ? R - x : x > w - 1 - R ? x - (w - 1 - R) : 0; const dy = y < R ? R - y : y > h - 1 - R ? y - (h - 1 - R) : 0; return dx && dy && dx * dx + dy * dy > (R - 3) * (R - 3); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; let d = 0; for (let k = 0; k < 3; k++) { const v = b.width > x && b.height > y ? b.data[(y * b.width + x) * 4 + k] : 0; d = Math.max(d, Math.abs(a.data[i + k] - v)); o.data[(y * o.width + x) * 4 + k] = a.data[i + k]; o.data[(y * o.width + x + w + 16) * 4 + k] = v; } if (corner(x, y)) d = 0; if (d > 24) n++; for (let k = 0; k < 3; k++) o.data[(y * o.width + x + 2 * w + 32) * 4 + k] = Math.min(255, d * 3); }
  if (file) fs.writeFileSync(file, PNG.sync.write(o)); return 100 * n / (w * h);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = {}; process.argv.slice(2).forEach((a, i, l) => { if (a.startsWith('--')) args[a.slice(2)] = l[i + 1] && !l[i + 1].startsWith('--') ? l[i + 1] : true; });
  if (args.prove) { const approved = unpack(JSON.parse(fs.readFileSync(APPROVED_FILE, 'utf8'))); const { bad, loud } = prove(approved); for (const b of bad) console.log(`  ${b}`); console.log(`${Object.keys(approved).length} approved screens against themselves, ${loud} with four faults each: ${bad.length ? `${bad.length} WRONG` : 'nothing said about the first, all four named every time in the second'}`); process.exit(bad.length ? 1 : 0); }
  process.exit(await run(args));
}
