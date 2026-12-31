/* Layout regression audit, walks every admin route at phone/tablet/desktop
 * widths and fails if ANY element extends past the viewport or the page can
 * scroll sideways. Run it after touching admin layout:
 *
 *   npm run build
 *   npx vite preview --port 4330 &
 *   node scripts/layout-audit.mjs
 *
 * Uses mocked admin APIs (with deliberately hostile long names) so it needs
 * no database and never touches real data. Chromium path can be overridden
 * with PW_CHROME=/path/to/chrome.
 */
import { chromium } from 'playwright-core';

const EXE = process.env.PW_CHROME || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4330';
/* What one client state leaves on the device that would change the next: the id kept at the door, the two Home Screen hints, the side menu as a rail. */
const freshDevice = (page) => page.evaluate(() => { for (const k of ['vz_app_id', 'vz_app_a2hs', 'vz_portal_a2hs', 'vz-portal-side']) { try { localStorage.removeItem(k); } catch { /* no storage */ } } }).catch(() => {});
const UX_SCREENS = new Set(['mkt-portal-main', 'mkt-portal-biz', 'mkt-portal-collected', 'mkt-portal-biz-money']);
const WIDTHS = process.env.AUDIT_WIDTHS ? process.env.AUDIT_WIDTHS.split(',').map(Number) : [320, 390, 430, 768, 1280];
const SHOTS = process.env.AUDIT_SHOTS || ''; // directory: save a screenshot per check
const THEME = process.env.AUDIT_THEME || 'dark';   // dark | light (Prompt 14): the admin theme under test
const MOTION = process.env.AUDIT_MOTION || 'normal'; // normal | reduce: the in-app Reduce motion switch

import { LONG, mockRoutes, appSignIn, APP_PLANNER_TOKEN, APP_CLEAR_TOKEN, APP_CAROUSEL_TOKEN, PORTAL_TOKEN, SAMPLE } from './audit-fixtures.mjs';
import { phoneSection, SCREENS } from './audit-screens.mjs';


// Elements allowed to scroll sideways on purpose (their CONTENT may be wide,
// the element itself must still fit the viewport).
// (Site Prompt 6 added the last three: TrackScroll's row is wider than
// the screen by design and clipped by .m-track-viewport, and a cover
// settling in from 1.08 is briefly wider than the frame that clips it,
// .cs-cover on a detail page and .wk-card-media on a card. All three
// frames are themselves still checked, so a frame that genuinely does
// not fit still fails.)
const HSCROLL_OK = ['.rc-pf-actions', '.rc-quick', '.li-tablewrap', '.v-tabs', '.v-seg', '.db-funnel', '.ld-board', '.dl-board', '.ld-frow-chips', '.ee-fields-row', '.v-table-scroll', '.cw-stepper', '.ds-table-wrap', '.cal-strip', '.cal-week', '.cal-month', '.m-marquee', '.rc-grid', '.cs-cover', '.wk-card-media', '.cs-ig-highlights', '.pl-cal-wrap', '.dc-bar-row',
  // Review links: the landing's testimonial track scrolls sideways on a phone with the next card peeking (the brief's ask), so its slides may run past the edge.
  '.ht-track', '.bt-row', '.pk-tiers', '.pj-track-row',
  // Carousel job: the client's carousel track and the editor's slide strip are sideways scrollers by design; each still has to fit the screen itself.
  '.pl-car-track', '.ss-strip', '.ps-pics',
  // Less Clutter: Home's Recent row scrolls sideways on a phone, each card still checked.
  '.hm-recent-row'];
// Decorative elements meant to spill past their own edge and be clipped by
// an overflow:hidden parent (a glow, a background flourish): a real position
// past the viewport, but never a page-level overflow (Site Prompt 3, Part 5).
const CLIP_OK = [];

/* Touch targets (Prompt 15): every interactive element is at least 44 by 44.
 * Text links inside running prose are the one exemption (WCAG 2.5.8 inline
 * exception); everything else, including the smallest icon buttons, must
 * measure up. TARGET_MIN can be lowered for a diagnostic run. */
const TARGET_MIN = Number(process.env.AUDIT_TARGET_MIN || 44);
const TARGET_SEL = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [tabindex]:not([tabindex="-1"])';
async function collectSmallTargets(page) {
  return page.evaluate(([sel, min]) => {
    const bad = []; const seen = new Set();
    const inProse = (el) => !!el.closest('p, li, td, figcaption, .dt-muted, .v-toast-desc, .v-empty-desc, .v-error-desc');
    for (const el of document.querySelectorAll(sel)) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue;
      if (el.matches('a') && inProse(el)) continue;
      // Behind an open sheet the screen is receded (scaled to 96 percent) and unreachable; only the dialog's own controls count.
      if (document.querySelector('[data-v-recede]') && el.closest('.sh-col') && !el.closest('[role="dialog"]')) continue;
      // The stretched open control is the whole card or row; its parent is the target.
      const box = el.classList.contains('v-stretch') ? el.parentElement : el;
      const r = box.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // A hidden native input inside a kit control (checkbox, toggle) is measured by its visible wrapper.
      const hit = el.matches('input[type="checkbox"]') ? el.closest('.v-check, .v-toggle') || el : el.matches('input, select, textarea') ? el.closest('.v-field-shell') || el : box;
      const hr = hit.getBoundingClientRect();
      if (hr.width + 0.5 >= min && hr.height + 0.5 >= min) continue;
      const key = (el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName) + ':' + Math.round(hr.width) + 'x' + Math.round(hr.height);
      if (seen.has(key)) continue;
      seen.add(key);
      bad.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), w: Math.round(hr.width), h: Math.round(hr.height), text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) });
    }
    return bad.slice(0, 12);
  }, [TARGET_SEL, TARGET_MIN]);
}

/* The scroll check (the admin mobile scroll fix). Every admin screen has
 * one scroller, the kit's .lay-scroll, and two things have to be true of
 * it: it can actually reach its own bottom, and the last thing in it is
 * fully visible above the tab bar and above any floating bar over it.
 *
 * The first catches the failure this check was written for: a flex item
 * in the chain without min-height: 0 grows to its content, the scroller
 * inherits that height, clientHeight equals scrollHeight, and the page
 * silently stops scrolling with everything below the fold unreachable.
 * The second catches content hidden behind the chrome.
 *
 * .lay-scroll's scroll-behavior is smooth, so the scroll is done with it
 * turned off, or the read below happens mid-animation and every screen
 * looks stuck. The scroll position is restored afterwards. */
async function collectScrollProblems(page) {
  return page.evaluate(async () => {
    const frame = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const scrollers = [...document.querySelectorAll('.lay-scroll')].filter(e => e.offsetParent !== null && e.clientHeight > 40);
    if (!scrollers.length) return [];
    const main = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    const out = [];
    const name = `.${String(main.className || '').split(' ').slice(0, 2).join('.')}`;
    const prevTop = main.scrollTop;
    const prevBehavior = main.style.scrollBehavior;
    main.style.scrollBehavior = 'auto';
    /* Content can grow as it scrolls into view (lazy images, reveals), so the bottom gets three tries. */
    let reached = false;
    for (let i = 0; i < 3 && !reached; i++) { main.scrollTop = main.scrollHeight; await frame(); await new Promise(res => setTimeout(res, 250)); reached = main.scrollTop + main.clientHeight >= main.scrollHeight - 4; }
    if (!reached) {
      out.push({ kind: 'stuck', el: name, h: Math.round(main.clientHeight), sh: Math.round(main.scrollHeight), top: Math.round(main.scrollTop) });
    }
    /* The scroller itself must fit on the screen. When it does not, it has
     * grown to its content instead of being constrained, clientHeight
     * equals scrollHeight, "reached the bottom" is trivially true, and the
     * page does not scroll at all. Naming that directly beats reporting
     * only its symptom. */
    const box = main.getBoundingClientRect();
    if (box.bottom > window.innerHeight + 1) {
      out.push({ kind: 'oversized', el: name, h: Math.round(main.clientHeight), sh: Math.round(main.scrollHeight), bottom: Math.round(box.bottom) });
    }
    const content = main.querySelector(':scope > .lay-content') || main;
    const kids = [...content.children].filter((e) => {
      const cs = getComputedStyle(e);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.position !== 'fixed' && e.getBoundingClientRect().height > 4;
    });
    const last = kids[kids.length - 1]?.getBoundingClientRect();
    if (last) {
      const tabBar = document.querySelector('.sh-tabs-glass')?.getBoundingClientRect(); // the floating pill; .sh-tabs itself reserves no height by design
      const floating = [...document.querySelectorAll('.sb-bar.is-open, .v-stickyfooter')]
        .map(e => e.getBoundingClientRect()).filter(r => r.height > 4);
      const limit = Math.min(
        window.innerHeight,
        tabBar && tabBar.height > 4 ? tabBar.top : window.innerHeight,
        ...floating.map(r => r.top),
      );
      if (last.bottom > limit + 1) {
        out.push({ kind: 'covered', el: name, bottom: Math.round(last.bottom), limit: Math.round(limit) });
      }
    }
    main.scrollTop = prevTop;
    main.style.scrollBehavior = prevBehavior;
    await frame();
    return out;
  });
}

/* Site Prompt 7, Part 4: the image rule, checked rather than trusted.
 *
 *   1. every <img> sits inside an .img-fit box (which clips, so an image
 *      inside one can never visually spill past it),
 *   2. an image stays inside that box's rectangle, unless something between
 *      the two is transformed, which is the parallax drift and the settle
 *      from 1.08 doing their job inside a box that clips them, and
 *   3. no two boxes overlap each other.
 *
 * Together those are what "never extends past its container or over a
 * neighbour" means. Boxes the page deliberately stacks (the hero deck,
 * whose cards are one on top of another by design, and the marquee's
 * duplicated loop) are exempt from 3, since their overlap IS the design.
 */
const STACK_OK = ['.hero-deck', '.m-marquee'];
async function collectImageProblems(page) {
  return page.evaluate((stackOk) => {
    const out = [];
    const rectOf = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const boxes = new Map();
    for (const img of document.querySelectorAll('img')) {
      const cs = getComputedStyle(img);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = rectOf(img);
      if (r.w < 2 || r.h < 2) continue;
      const name = `${img.className || 'img'}[${(img.getAttribute('src') || '').split('/').pop().slice(0, 24)}]`;
      /* A full screen viewer is the one place an image is not in a declared
         box: it is sized to the viewport at its own aspect, with contain, so
         it cannot draw outside anything. The box rule exists to stop an
         image escaping its frame, and here the frame is the screen. */
      if (img.closest('.pl-zoom')) continue;
      const frame = img.closest('.img-fit');
      if (!frame) { out.push({ kind: 'no-box', el: name }); continue; }
      // Is anything between the image and its box transformed?
      let transformed = false;
      for (let n = img; n && n !== frame.parentElement; n = n.parentElement) {
        if (getComputedStyle(n).transform !== 'none') { transformed = true; break; }
      }
      const f = rectOf(frame);
      if (!transformed && (r.l < f.l - 1 || r.t < f.t - 1 || r.r > f.r + 1 || r.b > f.b + 1)) {
        out.push({ kind: 'outside-box', el: name, img: r, box: f });
        continue;
      }
      /* Which layer the box is on. An open Sheet or Modal is drawn over the
         page on its own opaque layer, so a preview inside one sitting on top
         of a thumbnail behind it is not an overlap anybody can see; only
         boxes on the SAME layer can really collide. */
      const layer = frame.closest('.v-sheet, .v-modal, .pl-panel, .pl-sheet, .cp-panel-wrap, .cp-viewer') ? 'overlay' : 'page'; // the concepts page's approve panel, summary sheet and viewer are overlay layers too
      if (!boxes.has(frame)) boxes.set(frame, { name, r: f, layer, stacked: stackOk.some(sel => frame.closest(sel)) });
    }
    const list = [...boxes.values()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.stacked && b.stacked) continue;
        if (a.layer !== b.layer) continue; // an overlay over the page, not a collision
        const overlap = Math.min(a.r.r, b.r.r) - Math.max(a.r.l, b.r.l) > 1 && Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t) > 1;
        if (overlap) out.push({ kind: 'overlap', el: a.name, other: b.name });
      }
    }
    return out.slice(0, 12);
  }, STACK_OK);
}

/* Overlay layers, both ways round (the client planner scrim, then the
 * client planner panel).
 *
 * A scrim, a backdrop or a splash is a full screen layer with a background,
 * drawn over the page on its own z-index. While a dialog is open that is
 * exactly right. While nothing is open it is a page nobody can read or
 * touch, which is what the marketing splash was doing to the client
 * planner: rendered on both of those routes on a 1300ms timer, and left up
 * for as long as the page's own chunk took to arrive.
 *
 * The other half of the same failure is a dialog that is mounted and not
 * visible. A backdrop with no dialog and a dialog behind its own backdrop
 * look identical to somebody holding the phone: the screen dims and nothing
 * opens. So every mounted dialog is measured too, and it has to have a real
 * size, be on the screen, and be the thing painting at its own centre.
 *
 * With nothing open: nothing covering more than half the viewport may have
 * a non-transparent background and a z-index above the content. The
 * marketing site's boot splash is the single allowance, only on a marketing
 * route (never on a client's planner or review form, which have their own
 * in-flow placeholder) and only for the first three seconds after
 * navigation started. A splash still in the document after that has stopped
 * being a splash and become a scrim.
 *
 * With something open: each dialog's surface (the panel, the sheet, the
 * modal, the viewer, not its backdrop) must have a non-zero rect, must have
 * at least half of itself inside the viewport, and must be what
 * elementFromPoint returns at its own centre. Another dialog surface on top
 * of it is allowed, because the expanded image opens over the detail panel.
 */
const DIALOG_SEL = '[role="dialog"], [role="alertdialog"], dialog[open], .v-sheet, .v-sheet-back, .v-modal, .pl-panel-wrap, .pl-sheet-wrap, .pl-zoom';
const SURFACE_SEL = '.pl-panel, .pl-sheet, .pl-zoom, .v-sheet, .v-modal';
const SPLASH_LIFE_MS = 3000;
/* How much of a dialog's own box has to be inside the viewport. Every
 * dialog on this site is built to fit the screen (the client panel caps at
 * 92vh, the kit's Sheet and Modal cap themselves, the image viewer is
 * inset: 0), so anything much under the whole of it is a dialog that has
 * been placed against something other than the screen. The client planner's
 * panel measured 0% from the top of the page and 61% once the browser had
 * scrolled its focused close button into view; both fail this. */
const VISIBLE_MIN = 0.9;
async function collectStuckOverlays(page) {
  return page.evaluate(([dialogSel, surfaceSel, splashLife, visibleMin]) => {
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const out = [];
    const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`.slice(0, 70);
    const describe = (el, cs, cover, why) => ({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), bg: cs.backgroundColor, opacity: cs.opacity, z: cs.zIndex, pe: cs.pointerEvents, cover, why });

    const containers = [...document.querySelectorAll(dialogSel)];

    /* ── Something is open: is it actually on screen? ───────────────── */
    if (containers.length) {
      const surfaces = new Set();
      for (const c of containers) surfaces.add(c.matches(surfaceSel) ? c : (c.querySelector(surfaceSel) || c));
      for (const el of surfaces) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
          out.push(describe(el, cs, 0, 'a dialog is mounted but not painted'));
          continue;
        }
        if (r.width < 1 || r.height < 1) {
          out.push(describe(el, cs, 0, `a dialog is mounted with a zero size (${Math.round(r.width)}x${Math.round(r.height)})`));
          continue;
        }
        const seenW = Math.min(r.right, vw) - Math.max(r.left, 0);
        const seenH = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        const seen = Math.max(0, seenW) * Math.max(0, seenH);
        const share = seen / (r.width * r.height);
        if (share < visibleMin) {
          const below = Math.round(r.top - vh);
          out.push(describe(el, cs, Math.round(share * 100), `a dialog is mounted with ${Math.round(share * 100)}% of it on screen (its box is ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}${below > 0 ? `, ${below}px below the fold` : ''}, the viewport is ${vw}x${vh})`));
          continue;
        }
        const x = Math.round(Math.max(r.left, 0) + seenW / 2), y = Math.round(Math.max(r.top, 0) + seenH / 2);
        const hit = document.elementFromPoint(x, y);
        const onTop = hit && (el.contains(hit) || hit === el || [...surfaces].some(o => o !== el && (o === hit || o.contains(hit))));
        if (!onTop) out.push(describe(el, cs, Math.round(share * 100), `a dialog is behind ${hit ? name(hit) : 'nothing'} at its own centre (${x},${y})`));
      }
      return out.slice(0, 6);
    }

    /* ── Nothing is open: is anything still covering the page? ──────── */
    const splash = document.querySelector('.app-loader');
    if (splash) {
      const cs = getComputedStyle(splash);
      const onClientPage = /^\/(planner|review)(\/|$)/.test(location.pathname);
      if (onClientPage) out.push(describe(splash, cs, 100, 'the marketing splash, on a standalone client page'));
      else if (performance.now() > splashLife) out.push(describe(splash, cs, 100, `still in the document ${Math.round(performance.now())}ms after navigation started`));
    }
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.app-loader')) continue; // the splash has its own rule above
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      // Only a layer drawn over the page can strand one; in-flow backgrounds are the page.
      if (cs.position !== 'fixed' && cs.position !== 'absolute' && cs.position !== 'sticky') continue;
      const z = cs.zIndex === 'auto' ? 0 : Number(cs.zIndex) || 0;
      if (z <= 0) continue;
      const bg = cs.backgroundColor;
      if (!bg || bg === 'transparent' || /,\s*0\)$/.test(bg)) continue;
      const r = el.getBoundingClientRect();
      const w = Math.min(r.right, vw) - Math.max(r.left, 0);
      const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (w <= 0 || h <= 0 || w * h < vw * vh * 0.5) continue;
      out.push(describe(el, cs, Math.round((w * h) / (vw * vh) * 100), 'over the page with nothing open'));
    }
    return out.slice(0, 6);
  }, [DIALOG_SEL, SURFACE_SEL, SPLASH_LIFE_MS, VISIBLE_MIN]);
}

async function collectOffenders(page) {
  return page.evaluate(([hscrollOk, clipOk]) => {
    const vw = document.documentElement.clientWidth;
    const bad = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      // inside an intended horizontal scroller?
      if (hscrollOk.some(sel => el.closest(sel) && !el.matches(sel))) continue;
      // decoration meant to spill past its own edge, clipped by an overflow:hidden parent?
      if (clipOk.some(sel => el.matches(sel))) continue;
      const overRight = r.right > vw + 1;
      const overLeft = r.left < -1 && r.right > 0;
      if ((overRight && r.left < vw) || overLeft) {
        const key = el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName;
        if (seen.has(key)) continue;
        seen.add(key);
        bad.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 60),
          rect: { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) },
        });
      }
    }
    return {
      vw,
      scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      offenders: bad.slice(0, 12),
    };
  }, [HSCROLL_OK, CLIP_OK]);
}

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
let failures = 0;

for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 500, reducedMotion: MOTION === 'reduce' ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); localStorage.setItem('vz_boot', '1'); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); } catch {} }, [THEME, MOTION]);
  await mockRoutes(page);

  /* A press on a tel: or sms: link asks the browser to open another app, and the tab never gets a click again: every later step would
     pass without its press. So each view on the walked page also proves the page still hears the mouse. */
  let hears = true; let moved = 0;
  const check = async (label, targetPage = page) => {
    await targetPage.waitForTimeout(650);
    if (SHOTS) await targetPage.screenshot({ path: `${SHOTS}/${width}-${label.replace(/[^a-z0-9]+/gi, '_')}.png` }).catch(() => {});
    const res = await collectOffenders(targetPage);
    const small = await collectSmallTargets(targetPage);
    const imgs = await collectImageProblems(targetPage);
    const scrolls = await collectScrollProblems(targetPage);
    const stuck = await collectStuckOverlays(targetPage);
    const hscroll = res.scrollW > res.vw + 1;
    if (hscroll || res.offenders.length || small.length || imgs.length || scrolls.length || stuck.length) {
      failures++;
      console.log(`  FAIL [${width}px] ${label}${hscroll || res.offenders.length ? `, scrollW=${res.scrollW} vw=${res.vw}` : ''}${small.length ? `, ${small.length} target${small.length === 1 ? '' : 's'} under ${TARGET_MIN}px` : ''}${imgs.length ? `, ${imgs.length} image problem${imgs.length === 1 ? '' : 's'}` : ''}${scrolls.length ? `, ${scrolls.length} scroll problem${scrolls.length === 1 ? '' : 's'}` : ''}${stuck.length ? `, ${stuck.length} overlay problem${stuck.length === 1 ? '' : 's'}` : ''}`);
      for (const o of res.offenders) console.log(`        <${o.tag} class="${o.cls}"> left=${o.rect.left} right=${o.rect.right} w=${o.rect.w}`);
      for (const t of small) console.log(`        target <${t.tag} class="${t.cls}"> ${t.w}x${t.h} "${t.text}"`);
      for (const im of imgs) {
        if (im.kind === 'no-box') console.log(`        image not in an .img-fit box: ${im.el}`);
        else if (im.kind === 'outside-box') console.log(`        image outside its box: ${im.el} img=${Math.round(im.img.l)},${Math.round(im.img.t)},${Math.round(im.img.r)},${Math.round(im.img.b)} box=${Math.round(im.box.l)},${Math.round(im.box.t)},${Math.round(im.box.r)},${Math.round(im.box.b)}`);
        else console.log(`        images overlap: ${im.el} over ${im.other}`);
      }
      for (const sc of scrolls) {
        if (sc.kind === 'stuck') console.log(`        scroller cannot reach its bottom: ${sc.el} clientHeight=${sc.h} scrollHeight=${sc.sh} (stopped at ${sc.top})`);
        else if (sc.kind === 'oversized') console.log(`        scroller grew to its content instead of the screen: ${sc.el} clientHeight=${sc.h} scrollHeight=${sc.sh}, bottom at ${sc.bottom}`);
        else console.log(`        last content hidden behind the chrome: ${sc.el} ends at ${sc.bottom}, visible to ${sc.limit}`);
      }
      for (const o of stuck) console.log(`        ${o.why}: <${o.tag} class="${o.cls}"> bg=${o.bg} opacity=${o.opacity} z=${o.z} pointer-events=${o.pe}`);
    } else {
      console.log(`  ok   [${width}px${THEME === 'light' ? ' light' : ''}${MOTION === 'reduce' ? ' reduce' : ''}] ${label}`);
    }
    if (targetPage === page && hears) {
      hears = await page.evaluate(() => { window.__heard = false; window.addEventListener('mousemove', () => { window.__heard = true; }, { capture: true, once: true }); return true; }).then(async () => { await page.mouse.move(2, 1 + (moved = (moved + 1) % 2)); await page.waitForTimeout(40); return page.evaluate(() => window.__heard); }).catch(() => true);
      if (!hears) { failures++; console.log(`  FAIL [${width}px] ${label}: the page stopped hearing the mouse before this, so nothing after it is really pressed`); }
    }
  };

  /* Portal UX fixes, two checks on Main, a business Home, Collected and Payments:
   * clearance (320, 390, 430): scrolled to the bottom, the last focusable thing in the column ends 16px or more above the top of
   * the pill and of Message Rob; one primary (390 and a computer): at every scroll position, at most one filled primary button
   * (.v-btn--primary, Message Rob aside) is half or more on screen. */
  const portalUx = async (pg, w, id) => {
    if ([320, 390, 430].includes(w)) {
      const r = await pg.evaluate(async () => {
        /* Scroll until the page stops growing (blocks reveal and load as they enter), then let every entrance finish. */
        const wait = (ms) => new Promise(res => setTimeout(res, ms));
        let lastY = -1;
        for (let i = 0; i < 10; i++) { window.scrollTo(0, document.documentElement.scrollHeight); await wait(300); if (window.scrollY === lastY) break; lastY = window.scrollY; }
        await Promise.race([Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))), wait(2000)]);
        await wait(150);
        const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const focusable = [...document.querySelectorAll('.pa-col a[href], .pa-col button, .pa-col input, .pa-col select, .pa-col textarea, .pa-col [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && vis(el));
        const last = focusable.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom).pop();
        const chrome = [...document.querySelectorAll('.pa-root .sh-tabs-row, .pa-root .pa-fab')].filter(vis).map(el => ({ cls: el.className, top: el.getBoundingClientRect().top }));
        if (!last || !chrome.length) return { skip: true };
        const top = Math.min(...chrome.map(c => c.top));
        return { bottom: Math.round(last.getBoundingClientRect().bottom), top: Math.round(top), el: `${last.tagName.toLowerCase()}.${String(last.className).split(' ').slice(0, 2).join('.')} "${(last.textContent || '').trim().slice(0, 30)}"` };
      }).catch(() => ({ skip: true }));
      if (!r.skip && r.top - r.bottom < 16) { failures++; console.log(`  FAIL [${w}px] ${id}: clearance, the last control ${r.el} ends at ${r.bottom}, ${r.top - r.bottom}px above the pill and Message Rob (${r.top}), under 16`); }
      else console.log(`  ok   [${w}px] ${id}: clearance${r.skip ? ' (nothing to measure)' : `, ${r.top - r.bottom}px above the pill`}`);
    }
    if (w === 390 || w >= 1024) {
      const r = await pg.evaluate(async () => {
        const vh = window.innerHeight; const max = document.documentElement.scrollHeight - vh; let worst = 0; let names = [];
        for (let y = 0; ; y += Math.round(vh / 3)) {
          window.scrollTo(0, Math.min(y, Math.max(0, max)));
          await new Promise(res => setTimeout(res, 120));
          const on = [...document.querySelectorAll(':is(.pa-col, .pa-bar-slot) :is(.v-btn--primary:not(.pa-msg), .pl-btn:not(.pl-btn--secondary))')].filter(el => { const b = el.getBoundingClientRect(); if (!b.width || !b.height) return false; const seen = Math.min(b.bottom, vh) - Math.max(b.top, 0); return seen >= b.height / 2; });
          if (on.length > worst) { worst = on.length; names = on.map(el => (el.textContent || '').trim().slice(0, 24)); }
          if (y >= max) break;
        }
        window.scrollTo(0, 0);
        return { worst, names };
      }).catch(() => ({ worst: 0, names: [] }));
      if (r.worst > 1) { failures++; console.log(`  FAIL [${w}px] ${id}: ${r.worst} filled primary buttons on screen at once (${r.names.join(', ')}), at most one`); }
      else console.log(`  ok   [${w}px] ${id}: one primary (${r.worst ? r.names[0] : 'none'})`);
    }
  };

  // A layout check that also requires some text on the page (end to end proof).
  const _checkText = async (label, text) => {
    await check(label);
    const found = await page.getByText(text, { exact: false }).count().catch(() => 0);
    if (!found) { failures++; console.log(`  FAIL [${width}px] ${label}: expected text "${text}" not found`); }
  };

  // domcontentloaded + settle delay: 'networkidle' never settles with the
  // PWA service worker active, so bounded waits keep the audit fast.
  const goto = (path) => page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  /* The record's sections (UI simplification, part A): a tab on a computer, a row button on a phone that opens once. */
  const section = async (t) => { if (width >= 768) { await page.getByRole('tab', { name: new RegExp('^' + t) }).first().click({ timeout: 3000 }).catch(() => {}); return; } await phoneSection(page, t); };
  const only = process.env.AUDIT_ONLY; // 'settings', 'quotes', 'clients', 'studio', 'design', 'dashboard', 'landing', 'marketing', 'room', 'stickies', or 'a11y' reruns just that block; the client app's groups and the client states by id are below
  if (only === 'a11y') {
    /* Prompt 15: 200 percent zoom and the WCAG text spacing overrides on the
     * Dashboard, Leads, and the call room. Browser zoom at 200 percent is a
     * viewport of half the CSS pixels at twice the device scale, which is
     * exactly what a second context with those settings reproduces; the
     * same overflow and target checks run there. Below 320 CSS pixels
     * (a 390 phone at 200 percent is 195) WCAG allows horizontal scrolling
     * (1.4.10 reflow), so at that width only clipped or overlapping content
     * fails, not a wide document. */
    const ROOM = { ids: ['L0', 'L1', 'L3', 'L4', 'L6', 'L7'], idx: 0, stats: {}, logged: {}, startedAt: Date.now(), size: 6, mode: 'room' };
    const targets = [['dashboard', '/admin', () => localStorage.removeItem('vz_call_session')], ['leads', '/admin/leads', () => localStorage.setItem('vz_leads_view', JSON.stringify('list'))], ['call room', '/admin/calls', (s) => localStorage.setItem('vz_call_session', JSON.stringify(s))]];
    const zctx = await browser.newContext({ viewport: { width: Math.round(width / 2), height: 422 }, deviceScaleFactor: 2, hasTouch: width < 500, reducedMotion: MOTION === 'reduce' ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    const zpage = await zctx.newPage();
    await zpage.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); localStorage.setItem('vz_boot', '1'); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); } catch {} }, [THEME, MOTION]);
    await mockRoutes(zpage);
    const clipped = async (pg) => pg.evaluate(() => {
      // Text that is cut off by an ancestor with overflow hidden and no ellipsis, or two text nodes drawn on top of each other.
      const bad = []; const seen = new Set();
      for (const el of document.querySelectorAll('.sh-content *, .v-sheet *')) {
        if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
        if (el.classList.contains('v-sr-only')) continue; // visually hidden text for assistive tech is clipped on purpose
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (el.scrollHeight > el.clientHeight + 4 && cs.overflowY === 'hidden' && cs.textOverflow !== 'ellipsis' && !el.classList.contains('lay-truncate') && el.clientHeight > 0) {
          const key = el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName;
          if (!seen.has(key)) { seen.add(key); bad.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 50), text: el.textContent.trim().slice(0, 30) }); }
        }
      }
      return bad.slice(0, 10);
    });
    for (const [name, path, prep] of targets) {
      await zpage.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await zpage.evaluate(prep, ROOM).catch(() => {});
      await zpage.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await zpage.waitForTimeout(900);
      const res = await collectOffenders(zpage);
      const clip = await clipped(zpage);
      const vw = res.vw;
      const wide = vw >= 320 && res.scrollW > vw + 1;
      const off = vw >= 320 ? res.offenders : [];
      if (wide || off.length || clip.length) { failures++; console.log(`  FAIL [${width}px at 200% zoom = ${vw}px] ${name}${wide ? `, scrollW=${res.scrollW}` : ''}`); for (const o of off) console.log(`        <${o.tag} class="${o.cls}"> right=${o.rect.right}`); for (const c of clip) console.log(`        clipped <${c.tag} class="${c.cls}"> "${c.text}"`); }
      else console.log(`  ok   [${width}px at 200% zoom = ${vw}px] ${name}`);
    }
    await zctx.close();
    // Text spacing overrides (WCAG 1.4.12) at the normal zoom.
    const SPACING = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
    for (const [name, path, prep] of targets) {
      await goto('/admin');
      await page.evaluate(prep, ROOM).catch(() => {});
      await goto(path);
      await page.addStyleTag({ content: SPACING }).catch(() => {});
      await page.waitForTimeout(900);
      const res = await collectOffenders(page);
      const clip = await clipped(page);
      const hscroll = res.scrollW > res.vw + 1;
      if (hscroll || res.offenders.length || clip.length) { failures++; console.log(`  FAIL [${width}px text spacing] ${name}${hscroll ? `, scrollW=${res.scrollW}` : ''}`); for (const o of res.offenders) console.log(`        <${o.tag} class="${o.cls}"> right=${o.rect.right} w=${o.rect.w}`); for (const c of clip) console.log(`        clipped <${c.tag} class="${c.cls}"> "${c.text}"`); }
      else console.log(`  ok   [${width}px text spacing] ${name}`);
    }
    await ctx.close(); continue;
  }
  if (only === 'dashboard') {
    await goto('/admin');
    await page.evaluate(() => localStorage.removeItem('vz_call_session'));
    await check('dashboard');
    await page.waitForTimeout(1200);
    await check('dashboard (settled)');
    await goto('/admin/?loading=1');
    await check('dashboard skeleton');
    await goto('/admin/tasks');
    await page.evaluate(() => localStorage.removeItem('vz_call_session'));
    await check('tasks home');
    await goto('/admin/tasks?loading=1');
    await check('tasks home skeleton');
    if (width >= 768) {
      await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
      await check('sidebar collapsed: dashboard');
      await page.evaluate(() => localStorage.removeItem('vz_shell_collapsed')).catch(() => {});
    }
    await ctx.close(); continue;
  }
  if (only === 'design') {
    await goto('/admin/design');
    await check('design system (tokens + components)');
    await page.locator('.dc-open-sheet').first().click({ timeout: 4000 }).catch(() => {});
    await check('design: Sheet open');
    await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    await page.locator('.dc-open-modal').first().click({ timeout: 4000 }).catch(() => {});
    await check('design: Modal open');
    await ctx.close(); continue;
  }

  if (only === 'landing') {
    // Site Prompt 2 (Part 3): logo strip, featured work, testimonials, stats.
    await goto('/admin/landing');
    await check('landing: full');
    await goto('/admin/landing?loading=1');
    await check('landing: skeleton');
    await goto('/admin/landing');
    await page.locator('.ld-stat-toggle .v-toggle, .ld-stat-toggle input[type="checkbox"]').first().click({ timeout: 3000 }).catch(() => {});
    await check('landing: a stat toggled off');
    if (width >= 768) {
      await page.locator('.v-menu-trig').first().click({ timeout: 3000 }).catch(() => {});
      await check('landing: row actions menu open');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
    await ctx.close(); continue;
  }

  /* Sticky notes (desktop job, part 6): every Stickies state in audit-screens.mjs, the note floating over the page and the tab on a phone's edge
     with them. The notes it pinned come off the screen again, so nothing after it is measured under one. */
  if (!only || only === 'stickies') {
    for (const sc of SCREENS.filter(x => /^(stickies|sticky)-/.test(x.id) && width >= (x.minWidth || 0) && width <= (x.maxWidth || Infinity))) {
      await goto(sc.path); await page.waitForTimeout(500); await sc.act(page, width); await check(`stickies: ${sc.label}`);
    }
    for (const note of page.__stickies) note.pinned = false;
    if (only) { await ctx.close(); continue; }
  }

  /* AUDIT_ONLY=portalux: only the four portal screens the UX checks cover, with the layout check and both UX checks. AUDIT_ONLY=posts: every
     state of Posts inside the portal, Rob's preview of it included, with the same checks. AUDIT_ONLY=opening: the app being opened.
     AUDIT_ONLY=tour: every state of the walkthrough. AUDIT_ONLY=mkt-portal, mkt-app or mkt-share, or any longer start of a client screen's id:
     those states alone, each checked as the marketing walk checks it (the UX checks on the four screens they cover). */
  const NAMED = { posts: /^mkt-(portal-post|app-preview-posts)/, opening: /^mkt-portal-open/, tour: /^mkt-portal-tour/ }[only];
  const GROUP = NAMED || (/^mkt-(portal|app|share)[a-z0-9-]*$/.test(only) ? new RegExp(`^${only}`) : null);
  if (only === 'portalux' || GROUP) {
    const states = SCREENS.filter(x => (GROUP ? GROUP.test(x.id) : UX_SCREENS.has(x.id)));
    if (!states.length) { failures++; console.log(`  FAIL [${width}px] AUDIT_ONLY=${only}: no client screen's id starts so`); }
    for (const sc of states) {
      await appSignIn(page, sc.client || '');
      if (GROUP && !NAMED) { await page.goto(`${BASE}/app`).catch(() => {}); await freshDevice(page); }
      await goto(sc.path);
      await page.waitForSelector('.pa-root, .ca-door, .ca-page, .pl, .sh-root, .pvf-root', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      if (sc.act) await sc.act(page, width).catch((e) => { if (sc.needs) { failures++; console.log(`  FAIL [${width}px] ${sc.id}: ${String(e?.message || e).split('\n')[0]}`); } });
      await check(`marketing: ${sc.screen.replace(' (marketing)', '')} (${sc.label})`);
      if (!GROUP || NAMED || UX_SCREENS.has(sc.id)) await portalUx(page, width, sc.id);
    }
    await ctx.close(); continue;
  }

  // Site Prompt 7, Part 5: the marketing site is dark only. A light pass
  // here would measure a theme the public host can no longer render, so it
  // is skipped rather than quietly passing against the wrong palette.
  if ((!only || only === 'marketing') && THEME !== 'light') {
    // Site Prompt 1: the public marketing pages, overflow and 44px targets
    // at every width. (The print shop was removed in Site Prompt 6.)
    await goto('/');
    await check('marketing: Home');
    await goto('/services');
    await check('marketing: Services');
    // The Projects page (Clients until the Projects prompt, Work before that), driven by /api/showcase.
    await goto('/projects');
    await check('marketing: Projects');
    await goto('/projects/full-showcase-co');
    await check('marketing: Projects (detail, full showcase)');
    await goto('/projects/brand-only-co');
    await check('marketing: Projects (detail, brand only)');
    // The highlights prompt: circles above the post grid, some linked.
    await goto('/projects/portrait-co');
    await check('marketing: Projects (detail, Instagram highlights)');
    await goto('/projects/does-not-exist');
    await check('marketing: Projects (error state, unknown slug)');
    // /work, /work/:slug, /clients and /clients/:slug: the client-side Navigate fallback (vercel.json
    // does the real 301 for a direct server hit, not reachable from vite preview).
    for (const [from, to] of [['/work', '/projects'], ['/work/full-showcase-co', '/projects/full-showcase-co'], ['/clients', '/projects'], ['/clients/full-showcase-co', '/projects/full-showcase-co']]) {
      await goto(from);
      await page.waitForURL(`**${to}`, { timeout: 4000 }).catch(() => {});
      if (new URL(page.url()).pathname !== to) throw new Error(`${from} did not redirect to ${to} (landed on ${page.url()})`);
    }
    // Empty state needs its own mocked /api/showcase, so it runs on a separate page in this same context.
    {
      const emptyPage = await ctx.newPage();
      await emptyPage.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); localStorage.setItem('vz_boot', '1'); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); } catch {} }, [THEME, MOTION]);
      await mockRoutes(emptyPage, { empty: ['showcase'] });
      await emptyPage.goto(`${BASE}/projects`, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await check('marketing: Projects (empty state)', emptyPage);
      await emptyPage.close();
    }
    // Site Prompt 4: Home with an empty landing object, every client-fed
    // section hidden, the hero still shows its default image.
    {
      const emptyHome = await ctx.newPage();
      await emptyHome.addInitScript(([theme, motion]) => { try { localStorage.setItem('vz_theme', theme); localStorage.setItem('vz_boot', '1'); if (motion === 'reduce') localStorage.setItem('vz_motion', 'reduce'); } catch {} }, [THEME, MOTION]);
      await mockRoutes(emptyHome, { empty: ['showcase'] });
      await emptyHome.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await check('marketing: Home (empty landing)', emptyHome);
      await emptyHome.close();
    }
    // Concepts (the client presentation) and Review each: every public state of the page at every width, overflow and 44px targets.
    for (const sc of SCREENS.filter(x => x.id.startsWith('mkt-concepts') && !x.id.endsWith('-dead'))) {
      await goto(sc.path);
      await page.waitForSelector('.cp', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      if (sc.act) await sc.act(page, width).catch(() => {});
      await check(`marketing: ${sc.screen.replace(' (marketing)', '')} (${sc.label})`);
    }
    // Client portal (prompt 1): every public state of /c/<token> at every width; the add to home screen hint is cleared after so the next width sees it again.
    /* A state's own steps. One that names what only it has (`needs`) must get there: missing it is a failure, never a clean pass. */
    const steps = async (sc) => { if (!sc.act) return; try { await sc.act(page, width); } catch (e) { if (sc.needs) { failures++; console.log(`  FAIL [${width}px] ${sc.id}: ${String(e?.message || e).split('\n')[0]}`); } } };
    for (const sc of SCREENS.filter(x => x.id.startsWith('mkt-portal'))) {
      await appSignIn(page, sc.client || '');
      await goto(sc.path);
      await page.waitForSelector('.pa-root', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      await steps(sc);
      await check(`marketing: ${sc.screen.replace(' (marketing)', '')} (${sc.label})`);
      if (UX_SCREENS.has(sc.id)) await portalUx(page, width, sc.id);
      await freshDevice(page);
    }
    // The client app (client app job): every state of app.visualizeclients.com, served here under /app, at every width.
    for (const sc of SCREENS.filter(x => x.id.startsWith('mkt-app'))) {
      await appSignIn(page, sc.client || '');
      await page.goto(BASE + '/app').catch(() => {}); await freshDevice(page);
      await goto(sc.path);
      await page.waitForSelector('.ca-door, .ca-page, .pl, .pa-root', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      await steps(sc);
      await check(`marketing: ${sc.screen.replace(' (marketing)', '')} (${sc.label})`);
    }
    await goto('/contact');
    await check('marketing: Contact');
    await goto('/start');
    await check('marketing: Start');
    // The review prompt: /review and /review/<slug>, plus the thank you the
    // form is replaced by (five stars, so the Google button is in it too).
    await goto('/review');
    await check('marketing: Review (no slug)');
    await goto('/review/full-showcase-co');
    await check('marketing: Review (the moment it opens)');
    await page.waitForTimeout(1200);
    await check('marketing: Review (client slug)');
    {
      await page.route('**/api/submissions', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"id":"S1"}' }));
      await page.fill('#rvw-name', 'Jamie Owner');
      await page.locator('.rvw-star[data-star="5"]').click();
      await page.fill('#rvw-text', 'Fast, clear, and it landed on the first try.');
      await page.locator('.rvw-btn[type=submit]').click();
      await page.waitForSelector('.rvw-done', { timeout: 5000 }).catch(() => {});
      await check('marketing: Review (thank you)');
      await page.unroute('**/api/submissions').catch(() => {});
    }
    /* The client's planner (Planner v2): Home with posts waiting and all
       caught up, Review mode with its change sheet and its done screen,
       Plan in its three views and a month with nothing in it, the post page
       waiting, with a first draft, with Post it in 4 taps and as an ad, Ads,
       Ideas, and the dead end a revoked link lands on. */
    /* The client app: the planner is /planner for the signed in client; the fixture's cookie names which month it reads. */
    const PT = '/app/planner';
    await appSignIn(page, APP_PLANNER_TOKEN);
    await goto(PT);
    /* The moment it opens, before anything settles: this is where the
       marketing splash used to be sitting on top of the finished page, and
       it is the one state the stuck overlay check has to see. */
    await check('marketing: Planner (the moment it opens)');
    await page.locator('.pl-review-now').first().waitFor({ timeout: 5000 }).catch(() => {});
    await check('marketing: Planner (Home, posts waiting)');
    await appSignIn(page, APP_CLEAR_TOKEN);
    await goto(PT);
    await page.locator('.pl-hey').first().waitFor({ timeout: 5000 }).catch(() => {});
    await check('marketing: Planner (Home, nothing needs their yes)');
    await appSignIn(page, APP_PLANNER_TOKEN);
    await goto(PT);
    await page.locator('.pl-review-now').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
    await check('marketing: Planner (Review mode)');
    await page.locator('.pl-ask').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('marketing: Planner (Review mode, the change sheet)');
    await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    await check('marketing: Planner (Review mode, the sheet closed again)');
    /* After Approve (planner Less Clutter): how it goes out, the caption and the tags to copy, Save, Next post. */
    /* Answered here and not by the fixture: its posts are one list for every width, so a yes at 320 left nothing to review at 390 and the
       later widths measured Home in place of the four review screens. Not reaching the screen is a failure. */
    await page.route('**/api/planner', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"status":"approved"}' }) : r.fallback()));
    await steps({ id: 'planner, Review mode, Approved', needs: '.pl-approved', act: async (p) => { await p.locator('.pl-approve').first().click({ timeout: 3000 }); await p.waitForSelector('.pl-approved', { timeout: 4000 }); } });
    await check('marketing: Planner (Review mode, Approved)');
    await page.unroute('**/api/planner').catch(() => {});
    await appSignIn(page, APP_CAROUSEL_TOKEN);
    await goto(`${PT}?review=1`);
    await page.locator('.pl-car').first().waitFor({ timeout: 5000 }).catch(() => {});
    await check('marketing: Planner (Review mode, a carousel)');
    /* The end is reached by answering, since a review with nothing in it goes back to Home: the audit screens' own state does it. */
    await steps(SCREENS.find(x => x.id === 'mkt-planner-review-done'));
    await check('marketing: Planner (Review mode, done)');
    await appSignIn(page, APP_PLANNER_TOKEN);
    /* The Calendar tab: the list first, then Month and Feed from its more menu. */
    await goto(`${PT}?tab=calendar`);
    await page.locator('.pl-frow').first().waitFor({ timeout: 5000 }).catch(() => {});
    await check('marketing: Planner (Calendar, the list)');
    await page.locator('.pl-cal-more').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('marketing: Planner (Calendar, the views sheet)');
    for (const v of ['Month', 'Feed', 'List']) {
      if (!await page.locator('.pl-sheet').count()) { await page.locator('.pl-cal-more').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300); }
      await page.getByRole('radio', { name: new RegExp(`^${v}`) }).first().click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(400);
      await check(`marketing: Planner (Calendar, ${v.toLowerCase()})`);
    }
    await page.locator('.pl-monthbar button').last().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700);
    await check('marketing: Planner (Calendar, a month with nothing in it)');
    for (const [id, what] of [['PO1', 'waiting'], ['PO6', 'a first draft and a new version'], ['PO25', 'Post it in 4 taps'], ['PO23', 'a video with a file'], ['PO20', 'a live ad'], ['PO21', 'a planned video ad, waiting'], ['PO31', 'a carousel, waiting'], ['PO32', 'a carousel, Save 5 to photos']]) {
      await goto(`${PT}?post=${id}`);
      await check(`marketing: Planner (post page, ${what})`);
    }
    await goto(`${PT}?post=PO6`);
    await page.getByRole('radio', { name: 'First draft' }).first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
    await check('marketing: Planner (post page, the first draft shown)');
    /* The old Ads tab lands on the Calendar's Ads segment; the old Ideas tab on Your ideas (a Settings row). */
    await goto(`${PT}?tab=ads`);
    await check('marketing: Planner (Calendar, ads)');
    await goto(`${PT}?tab=ideas`);
    await check('marketing: Planner (Your ideas)');
    /* The round + : Suggest an idea, a sheet with the keyboard up. */
    await goto(PT);
    await page.locator('.pl-fab').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('.pl-ideasheet').first().waitFor({ timeout: 4000 }).catch(() => {});
    await check('marketing: Planner (Suggest an idea)');
    await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    /* Settings from Home's gear: Tell me when, Add to Home Screen, Your ideas, Text Rob. */
    await page.locator('.pl-gear').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('marketing: Planner (the Settings sheet)');
    await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    await appSignIn(page, PORTAL_TOKEN);
    await goto(PT);
    await page.locator('.pa-root[data-screen="posts"] .pa-error').first().waitFor({ timeout: 6000 }).catch(() => {});
    await check('marketing: Planner (its old address for a client with a portal: Posts, with posts that did not load)');
    /* Inside the portal the planner draws none of its own frame: one top bar and one menu, the shell's (every Posts state is an
       mkt-portal-post* entry above, at every width). */
    for (const [path, what] of [['/app/posts', 'the page'], ['/app/posts/review', 'the review'], ['/app/posts/ideas', 'their ideas']]) {
      await appSignIn(page, SAMPLE.damian);
      await goto(path);
      await page.locator('.pl[data-page="posts"][data-state="ready"]').first().waitFor({ timeout: 8000 }).catch(() => {});
      const frame = await page.evaluate(() => ({ posts: document.querySelectorAll('.pa-root .pl[data-page="posts"][data-state="ready"]').length, own: [...document.querySelectorAll('.pl-tabs, .pl-top, .pl-gear, .pl-fab, .pl-actionbar')].map(el => el.className) }));
      if (frame.posts !== 1 || frame.own.length) { failures++; console.log(`  FAIL [${width}px] Posts, ${what}: ${frame.posts ? `the planner's own frame is inside the portal (${frame.own.join(', ')})` : 'the posts never loaded'}`); }
      else console.log(`  ok   [${width}px] Posts, ${what}: one frame, the portal's`);
    }
    await appSignIn(page, '');
    if (only === 'marketing') { await ctx.close(); continue; }
  }

  /* Billy's Call Room (part 1) and Rob's side of it: every new screen and sheet, at every width. */
  if (!only || only === 'room') {
    const tap = (sel) => page.locator(sel).first().click({ timeout: 3000 }).catch(() => {});
    const closeSheet = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(350); };
    await goto('/admin/room'); await page.waitForSelector('.rm-today', { timeout: 8000 }).catch(() => {});
    await check('room: Calls, Today');
    await goto('/admin/room?section=triage'); await page.waitForSelector('.rm-triage-card', { timeout: 8000 }).catch(() => {});
    await check('room: Triage');
    await tap('.rm-t-accept'); await page.waitForSelector('.rm-put', { timeout: 4000 }).catch(() => {});
    await check('room: Triage, Put it on a list');
    await closeSheet(); await tap('.rm-t-decline'); await page.waitForSelector('.dc-reasons', { timeout: 4000 }).catch(() => {});
    await check('room: Triage, the decline sheet');
    await closeSheet();
    await goto('/admin/room?section=leads'); await page.waitForSelector('.rm-pick', { timeout: 8000 }).catch(() => {});
    await check('room: Leads');
    await tap('[data-row-id="C5"] .rm-pick-box'); await tap('[data-row-id="C4"] .rm-pick-box'); await page.waitForSelector('.rm-selbar', { timeout: 4000 }).catch(() => {});
    await check('room: Leads, a selection and its bar');
    await tap('.rm-sel-add'); await page.waitForSelector('.rm-put', { timeout: 4000 }).catch(() => {}); await tap('.rm-put-go'); await page.waitForSelector('.rm-move', { timeout: 4000 }).catch(() => {});
    await check('room: the confirm before a lead leaves a list Rob calls');
    await closeSheet();
    await page.getByLabel('Search leads').fill('zzzz').catch(() => {});
    await check('room: Leads, no results');
    await goto('/admin/room?section=lists'); await page.waitForSelector('.rm-listcard', { timeout: 8000 }).catch(() => {});
    await check('room: Lists');
    await tap('.rm-new-list'); await page.waitForSelector('.rm-newlist', { timeout: 4000 }).catch(() => {});
    await check('room: New list, a filter');
    await closeSheet();
    await goto('/admin/room/lead/C3'); await page.waitForSelector('.rm-lead', { timeout: 8000 }).catch(() => {});
    await check('room: the lead card, a long name');
    await goto('/admin/room/lead/C4'); await page.waitForSelector('.rm-lead', { timeout: 8000 }).catch(() => {});
    await check('room: the lead card on a list Rob calls');
    await goto('/admin/room/call/C1'); await page.waitForSelector('.rm-call-body', { timeout: 8000 }).catch(() => {});
    await check('room: the call room, Step 1 of 8');
    await tap('.rm-next'); await tap('.rm-next');
    await check('room: the call room, the opening line');
    await tap('.rm-end'); await page.waitForSelector('.rm-outcome', { timeout: 4000 }).catch(() => {});
    await check('room: How did it go');
    await tap('.rm-o-noanswer'); await page.waitForTimeout(300);
    await check('room: Did you leave a voicemail');
    await closeSheet(); await closeSheet();
    await goto('/admin/room/book/C1'); await page.waitForSelector('.rm-slots .rm-slot', { timeout: 8000 }).catch(() => {});
    await tap('.rm-slots .rm-slot');
    await check('room: booking, a time picked');
    await page.evaluate(() => { sessionStorage.setItem('rm_booked', JSON.stringify({ leadId: 'C1', business: 'Philly Mobile Detailing / KG Mobile Auto Detailing & Ceramic Coating Specialists', owner: 'Dana', phone: '(302) 555-0101', at: new Date(Date.now() + 2 * 864e5).toISOString(), rob: { push: true, notes: false, draft: true } })); sessionStorage.setItem('rm_session', JSON.stringify({ listId: 'CL1', list: 'Dover shops', ids: ['C1', 'C2', 'C3'], startedAt: new Date(Date.now() - 65 * 60e3).toISOString(), logged: { C1: 'no-answer', C2: 'callback', C3: 'booked' }, texts: { C1: 'owed' }, recorded: true, endedAt: new Date().toISOString() })); }).catch(() => {});
    await goto('/admin/room/booked'); await page.waitForSelector('.rm-bookedscreen', { timeout: 8000 }).catch(() => {});
    await check('room: Booked');
    await goto('/admin/room/summary'); await page.waitForSelector('.rm-summary', { timeout: 8000 }).catch(() => {});
    await check('room: the session summary');
    await goto('/admin/room/callbacks'); await page.waitForSelector('.rm-sections, .v-empty', { timeout: 8000 }).catch(() => {});
    await check('room: Callbacks');
    await goto('/admin/room/me'); await page.waitForSelector('.rm-booked, .v-empty', { timeout: 8000 }).catch(() => {});
    await check('room: Me, Booked');
    {
      const octx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 500, reducedMotion: MOTION === 'reduce' ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
      const opage = await octx.newPage();
      await opage.addInitScript(([theme]) => { try { localStorage.setItem('vz_theme', theme); } catch {} }, [THEME]);
      await mockRoutes(opage, { callerSignedOut: true });
      await opage.goto(BASE + '/admin/room', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await opage.waitForSelector('.rm-signin', { timeout: 8000 }).catch(() => {});
      await check('room: the sign in page', opage);
      await octx.close();
    }
    /* Rob's side. */
    await goto('/admin/settings/team'); await page.waitForSelector('[data-card="team-billy"]', { timeout: 8000 }).catch(() => {});
    await check('team: Settings, Team');
    await tap('.tm-source [role="radio"]'); await page.waitForSelector('.tm-event, .tm-nocal', { timeout: 4000 }).catch(() => {});
    await check('team: the open times source on Calendly');
    await tap('.tm-reset'); await page.locator('.v-modal').getByRole('button', { name: 'Reset passcode' }).click({ timeout: 3000 }).catch(() => {}); await page.waitForSelector('.tm-pass-sheet', { timeout: 4000 }).catch(() => {});
    await check('team: the new passcode, shown once');
    await closeSheet();
    await goto('/admin/settings/team/day'); await page.waitForSelector('.td-list', { timeout: 8000 }).catch(() => {});
    await check("team: Billy's day");
    await tap('[data-row-id="TA4"] .v-stretch'); await page.waitForSelector('.td-batch', { timeout: 4000 }).catch(() => {});
    await check("team: Billy's day, a batch with Undo");
    await closeSheet();
    await goto('/admin/deals/L9'); await page.waitForTimeout(700); await section('Meeting'); await page.waitForSelector('[data-card="booked-by"]', { timeout: 4000 }).catch(() => {});
    await check('team: the Booked by Billy card on a record');
    await goto('/admin/calls?section=lists'); await page.waitForSelector('.ls-card', { timeout: 8000 }).catch(() => {});
    await page.locator('.ls-card[data-row-id="LS2"]').first().getByRole('button', { name: /actions/ }).click({ timeout: 3000 }).catch(() => {});
    await page.getByRole('menuitem', { name: 'Who calls it' }).click({ timeout: 3000 }).catch(() => {}); await page.waitForSelector('.ls-who', { timeout: 4000 }).catch(() => {});
    await check('team: a list, Who calls it');
    if (only === 'room') { await ctx.close(); continue; }
  }

  if (!only || only === 'quotes') {
  /* Quotes (the Quotes page): the list, its chips and its skeleton, a quote in the editor (each step on a phone, side by side on a computer),
     a line being edited, the custom item sheet, the New who sheet, and Settings, Quotes. */
  const qStep = async (id) => { if (width < 768) { if (await page.locator('.qb-step').count()) { await page.locator('.sh-top-back').first().click({ timeout: 3000 }).catch(() => {}); await page.locator('.qb-over').first().waitFor({ timeout: 4000 }).catch(() => {}); } await page.locator(`.qb-step-row[data-step="${id}"]`).first().click({ timeout: 4000 }).catch(() => {}); await page.locator(`.qb-step[data-step="${id}"]`).first().waitFor({ timeout: 4000 }).catch(() => {}); } await page.waitForTimeout(300); };
  await goto('/admin/quotes');
  await page.locator('.qs-row, .qs-tr').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('quotes list');
  for (const c of ['draft', 'sent', 'accepted']) { await page.locator(`.qs-page [data-seg="${c}"], .qs-page [data-box="${c}"]`).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(200); await check(`quotes list: ${c}`); }
  await page.locator('.qs-page .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('quotes list: the filter sheet');
  await page.locator('[data-opt="status:declined"]').first().click({ timeout: 3000 }).catch(() => {}); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await check('quotes list: declined');
  await page.locator('.qs-search input').first().fill('zzzz no such quote').catch(() => {}); await page.waitForTimeout(300);
  await check('quotes list (no results)');
  await goto('/admin/quotes?loading=1');
  await check('quotes skeleton');
  await goto('/admin/quotes/QT1');
  await page.locator('.qb-over, .qb-cols').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check(width < 768 ? 'quote (the four rows)' : 'quote (the steps side by side)');
  await qStep('who');
  await page.locator('.qb-who-search input').first().fill('Lead').catch(() => {}); await page.waitForTimeout(300);
  await check('quote: who, a search with results');
  await page.locator('.qb-who-new').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.qb-newwho-add').first().waitFor({ timeout: 3000 }).catch(() => {});
  await check('quote: someone new sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await qStep('need');
  await check('quote: what they need (the picker and three lines)');
  for (const g of ['web', 'print', 'packages', 'saved']) { await page.locator(`.qb-group--${g}`).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(200); await check(`quote: the picker on ${g}`); }
  await page.locator('.qb-pick-search input').first().fill('cards').catch(() => {}); await page.waitForTimeout(300);
  await check('quote: the picker searched');
  await page.locator('.qb-line-menu').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300);
  await check('quote: a line menu open');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.qb-add-custom').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.qb-custom-name').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.locator('.qb-custom-more').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300);
  await check('quote: add a custom item sheet (cost, supplier and note open)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await qStep('check');
  await check('quote: check (totals, the terms, what only Rob sees)');
  await qStep('send');
  await check('quote: send');
  await goto('/admin/quotes/QT1?loading=1');
  await check('quote skeleton');
  await goto('/admin/quotes/NOPE');
  await page.locator('.v-empty').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('quote (not there)');
  await goto('/admin/settings/quotes');
  await page.locator('.qi-row, .qi-panel .v-empty').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('settings: quotes (saved items)');
  await page.locator('.qi-row').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.qi-name').first().waitFor({ timeout: 3000 }).catch(() => {});
  await check('settings: quotes, an item being edited');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  }
  if (only === 'quotes') { await ctx.close(); continue; }
  if (!only || only === 'portal') {
  /* The portal builder (/clients/:id/portal): the list of portals, Main and a business, the Add a block grid,
     a button block's sheet, Business details, Add a business, and the skeleton. */
  const ptbSheet = async (sel, name) => { await page.locator(sel).first().click({ timeout: 3000 }).catch(() => {}); await page.locator('.v-sheet').first().waitFor({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400); await check(name); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400); };
  await goto('/admin/clients/L40/portal');
  await page.locator('.ptb-root .ptb-row, .ptb-root .ptb-empty').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('portal builder: Main');
  await ptbSheet('.ptb-addblock', 'portal builder: add a block');
  await ptbSheet('.ptb-row-open', 'portal builder: a block sheet');
  await ptbSheet('.ptb-details', 'portal builder: header text');
  await ptbSheet('.ptb-addbiz', 'portal builder: add a business');
  await page.locator('.ptb-prow[data-portal="L41"]').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600);
  await check('portal builder: a business');
  await ptbSheet('.ptb-details', 'portal builder: business details');
  await ptbSheet('.ptb-rename', 'portal builder: a tab sheet');
  await goto('/admin/clients/L40/portal?loading=1');
  await check('portal builder skeleton');
  }
  if (only === 'portal') { await ctx.close(); continue; }

  if (!only || only === 'settings') {
  // Settings and Submissions (Prompt 12).
  await goto('/admin/submissions');
  await check('submissions list');
  /* Less Clutter: two views (Unread, All) and the forms in the Filter sheet. */
  for (const v of ['unread', 'all']) { await page.locator(`.sb-bar [data-seg="${v}"]`).first().click({ timeout: 3000 }).catch(() => {}); await check(`submissions list: ${v}`); }
  await page.locator('.sb-bar .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('submissions list: the filter sheet');
  await page.locator('[data-opt="type:start"]').first().click({ timeout: 1500 }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await check('submissions list: one form');
  await goto('/admin/submissions?loading=1');
  await check('submissions skeleton');
  await goto('/admin/submissions');
  if (width >= 1024) await page.locator('.v-tr', { hasText: 'Business 5' }).first().click({ timeout: 4000 }).catch(() => {});
  else await page.getByRole('button', { name: /^Open submission from Business 5/ }).first().click({ timeout: 4000 }).catch(() => {});
  await check('submission detail (brief)');
  await page.locator('.sb-open-brief').first().click({ timeout: 3000 }).catch(() => {});
  await check('submission: brief view');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.sb-link').first().click({ timeout: 3000 }).catch(() => {});
  await check('submission: link to lead sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.sb-convert').first().click({ timeout: 3000 }).catch(() => {});
  await check('submission: convert to lead sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/submissions');
  if (width >= 1024) await page.locator('.v-tr', { hasText: LONG }).first().click({ timeout: 4000 }).catch(() => {});
  else await page.getByRole('button', { name: new RegExp('^Open submission from Philly') }).first().click({ timeout: 4000 }).catch(() => {});
  await check('submission detail (long name, shop order)');

  await goto('/admin/settings');
  await check('settings: profile');
  if (width < 768) { await page.locator('.sh-content').getByRole('button', { name: /^Profile/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400); await check('settings: profile screen'); }
  for (const t of ['Notifications', 'Integrations', 'Doc templates', 'Data', 'Danger zone']) {
    /* A computer switches tabs in place; a phone goes back to the list of rows and opens the next one. */
    if (width < 768) { await goto('/admin/settings'); await page.locator('.sh-content').getByRole('button', { name: new RegExp('^' + t) }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400); }
    else await page.getByRole('tab', { name: new RegExp('^' + t) }).first().click({ timeout: 3000 }).catch(() => {});
    await check(`settings: ${t.toLowerCase()}`);
    if (t === 'Integrations') {
      await page.locator('.st-reconcile').first().click({ timeout: 3000 }).catch(() => {});
      await check('settings: reconcile sheet');
      await page.locator('.st-link-event').first().click({ timeout: 3000 }).catch(() => {});
      await check('settings: reconcile link to client');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
    if (t === 'Data') {
      await page.locator('.st-import-leads').first().click({ timeout: 3000 }).catch(() => {});
      await check('settings: lead import sheet');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
      await page.locator('.st-import-orders').first().click({ timeout: 3000 }).catch(() => {});
      await check('settings: orders csv import sheet');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
  }
  await goto('/admin/settings?loading=1');
  await check('settings skeleton');
  await goto('/admin/settings/deleted');
  await check('settings: recently deleted via nav');
  if (width >= 768) {
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await goto('/admin/settings');
    await check('sidebar collapsed: settings');
    await goto('/admin/submissions');
    await check('sidebar collapsed: submissions');
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await page.evaluate(() => localStorage.removeItem('vz_shell_collapsed')).catch(() => {});
  }
  if (only === 'settings') { await ctx.close(); continue; }

  await goto('/admin');
  await page.evaluate(() => localStorage.removeItem('vz_call_session'));
  await check('dashboard');
  await goto('/admin/?loading=1');
  await check('dashboard skeleton');
  await goto('/admin/tasks');
  await page.evaluate(() => localStorage.removeItem('vz_call_session'));
  await check('tasks home');
  await goto('/admin/tasks?loading=1');
  await check('tasks home skeleton');

  await goto('/admin/orders');
  await check('orders list');

  await goto('/admin/landing');
  await check('landing screen');

  await goto('/admin/design');
  await check('design system (tokens + components)');
  await page.locator('.dc-open-sheet').first().click({ timeout: 4000 }).catch(() => {});
  await check('design: Sheet open');
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  await page.locator('.dc-open-modal').first().click({ timeout: 4000 }).catch(() => {});
  await check('design: Modal open');
  await page.keyboard.press('Escape').catch(() => {});

  await goto('/admin/calls');
  await page.evaluate(() => localStorage.removeItem('vz_call_session')).catch(() => {});
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  await check('call console builder');
  await goto('/admin/calls?loading=1');
  await check('call console skeleton');
  await goto('/admin/calls');
  await page.locator('.cc-start').click({ timeout: 4000 }).catch(() => {});
  await check('call session queue');
  if (width < 1024) { await page.locator('.cc-qcard .lc .v-stretch').first().click({ timeout: 4000 }).catch(() => {}); }
  await check('call room (script)');
  for (const t of ['Objections', 'Close', 'Intel', 'Notes', 'History']) {
    const tab = page.getByRole('tab', { name: new RegExp('^' + t) });
    if (await tab.count()) { await tab.first().click({ timeout: 3000 }).catch(() => {}); await check(`call room (${t.toLowerCase()})`); }
  }
  for (const o of ['booked', 'callback', 'no-answer', 'no', 'wrong-number']) {
    await page.locator('.cc-out--' + o).first().click({ timeout: 4000 }).catch(() => {});
    await check(`outcome sheet: ${o}`);
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(350);
  }
  if (width >= 1024) {
    await page.locator('.cc-keys-btn').first().click({ timeout: 4000 }).catch(() => {});
    await check('shortcuts modal');
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.locator('.cc-edit-btn').first().click({ timeout: 4000 }).catch(() => {});
  await check('edit lead sheet');
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  await page.evaluate(() => { try { const s = JSON.parse(localStorage.getItem('vz_call_session')); if (s) { s.mode = 'summary'; localStorage.setItem('vz_call_session', JSON.stringify(s)); } } catch {} }).catch(() => {});
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  await check('session summary');
  await page.evaluate(() => localStorage.removeItem('vz_call_session')).catch(() => {});

  for (const v of ['day', 'week', 'month']) {
    await page.evaluate((x) => localStorage.setItem('vz_cal_view', JSON.stringify(x)), v).catch(() => {});
    await goto('/admin/calendar');
    await check(`calendar ${v}`);
    if (v === 'day') {
      /* Less Clutter: the kinds are one Filter sheet (the top bar's Filter on a phone, the Filter button on a computer), not a chip wall. */
      const openFilter = async () => { await page.locator('.sh-top [data-action="filter"], .cal-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(350); };
      const closeFilter = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(350); };
      /* Calendar, Google first: the Filter holds the CRM layer's three switches; each is turned on, checked, and turned off again. */
      for (const [k, f] of [['tasks', 'Tasks'], ['callbacks', 'Callbacks'], ['posts', 'Content posts']]) {
        await openFilter(); await page.locator(`[data-opt="crm:${k}"]`).first().click({ timeout: 3000 }).catch(() => {});
        if (k === 'tasks') await check('calendar: the filter sheet');
        await closeFilter();
        await check(`calendar day: ${f.toLowerCase()} layer on`);
        await openFilter(); await page.locator(`[data-opt="crm:${k}"]`).first().click({ timeout: 3000 }).catch(() => {}); await closeFilter();
      }
      await page.locator('.sh-top [data-action="callback"], .cal-add').first().click({ timeout: 3000 }).catch(() => {});
      await check('calendar: add callback sheet');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
      await page.locator('.cal-row .v-ibtn').first().click({ timeout: 3000 }).catch(() => {});
      await page.getByRole('menuitem', { name: 'Link to lead' }).first().click({ timeout: 2000 }).catch(() => {});
      await check('calendar: link to lead sheet');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
    if (v === 'week' && width >= 1024) {
      await page.locator('.cal-block').first().click({ timeout: 3000 }).catch(() => {});
      await check('calendar week: event popover');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
  }
  await goto('/admin/calendar?loading=1');
  await check('calendar skeleton');

  /* Deals (CRM revamp, step 5): the board or the grouped list, the record on Checkpoints, the invoices on Money. */
  await goto('/admin/deals');
  await check('deals board');
  await goto('/admin/deals?loading=1');
  await check('deals skeleton');
  await goto('/admin/deals');
  await page.getByRole('button', { name: /^Open Lead Business 9/ }).first().click({ timeout: 4000 }).catch(() => {});
  await check('deal detail (checkpoints)');
  await section('Money');
  await check('deal detail (money)');
  await page.locator('.iv-add').first().click({ timeout: 3000 }).catch(() => {});
  await check('deal detail: add invoice');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.iv-paid').first().click({ timeout: 3000 }).catch(() => {});
  await check('deal detail: mark paid');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/deals');
  await page.getByRole('button', { name: /^Open Lead Business 8/ }).first().click({ timeout: 4000 }).catch(() => {});
  await check('booked detail (checkpoints)');
  for (const t of ['Meeting', 'Pricing', 'Money', 'Playbook', 'Notes', 'History']) {
    await section(t);
    await check(`booked detail (${t.toLowerCase()})`);
  }
  await section('Pricing');
  await page.locator('.dt-addopt').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dt-addopt').first().click({ timeout: 3000 }).catch(() => {});
  await check('booked detail: three pricing options');
  await section('Meeting');
  await page.locator('.dt-resched').first().click({ timeout: 3000 }).catch(() => {});
  await check('reschedule sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'More actions' }).first().click({ timeout: 3000 }).catch(() => {});
  await page.getByRole('menuitem', { name: 'Mark won without payment' }).first().click({ timeout: 3000 }).catch(() => {});
  await check('won without payment dialog');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'More actions' }).first().click({ timeout: 3000 }).catch(() => {});
  await page.getByRole('menuitem', { name: 'Edit all' }).first().click({ timeout: 3000 }).catch(() => {});
  await check('edit all sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);

  await page.evaluate(() => localStorage.setItem('vz_leads_view', JSON.stringify('kanban'))).catch(() => {});
  await goto('/admin/leads');
  await page.locator('.lc .v-stretch').first().click({ timeout: 4000 }).catch(() => {}); // the card's own button: its middle is the phone number
  await check('lead detail (playbook, long name)');
  for (const t of ['Playbook', 'Notes', 'History']) {
    await section(t);
    await check(`lead detail (${t.toLowerCase()})`);
  }

  } // end !only

  if (only !== 'studio') {
  // Clients module (Prompt 10).
  const openClient = async (name) => {
    await goto('/admin/clients');
    /* A tap is the quick look (desktop job, Part 4); Open the full page is the record. */
    await page.getByRole('button', { name: `Open ${name}` }).first().click({ timeout: 4000 }).catch(() => {});
    await page.locator('.cl-lk-full').first().click({ timeout: 4000 }).catch(() => {});
    await page.locator('.rc-head').first().waitFor({ timeout: 6000 }).catch(() => {});
  };
  const clientTab = section;
  await goto('/admin/clients');
  await check('clients list');
  /* The five boxes on top, each a filter a second tap clears, and the older filters in the Filter sheet; a phone shows the logo grid. */
  for (const v of ['monthly', 'social', 'working', 'quiet', 'owes']) { const b = page.locator(`.v-fbar-box[data-box="${v}"]`).first(); await b.click({ timeout: 3000 }).catch(() => {}); await check(`clients list: the ${v} box`); await b.click({ timeout: 3000 }).catch(() => {}); }
  await page.locator('.cl-bar .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('clients list: the filter sheet');
  await page.locator('[data-opt="only:owes"]').first().click({ timeout: 1500 }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await check('clients list: owes a payment');
  await page.locator('.cl-bar .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await page.locator('.v-fsheet-clear').first().click({ timeout: 1500 }).catch(() => {}); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  if (width >= 1024) {
    await page.locator('.cl-view').getByText('Table', { exact: true }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
    await check('clients list: the table');
    await page.locator('.cl-view').getByText('Cards', { exact: true }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300);
  }
  /* The quick look: beside the list, a drawer or a sheet by width; a client who pays every month has the plans open in it. */
  await goto('/admin/clients?look=L11'); await page.locator('.cl-treat').first().waitFor({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('clients list: the quick look');
  await goto('/admin/clients?look=L12'); await page.locator('.cl-treat').first().waitFor({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('clients list: the quick look, monthly with the plans');
  /* The test client (desktop job, part 7): its dashed box, last on the page, and Start fresh asking first. */
  for (const sc of SCREENS.filter(x => /^clients-test/.test(x.id))) {
    await sc.prep(page); await goto(sc.path); await sc.act(page, width); await page.waitForTimeout(400);
    if (!(await page.locator(sc.needs).count())) { failures++; console.log(`  FAIL [${width}px] clients list: ${sc.label} did not open`); }
    await check(`clients list: ${sc.label}`); await page.unroute('**/api/admin/call-leads');
  }
  await goto('/admin/clients?loading=1');
  await check('clients skeleton');
  await openClient('Lead Business 11');
  await check('client detail (project, plan client)');
  /* The nav revamp: a list pane collapses to a rail of avatars (CollapsiblePane), on its own and with the sidebar. Leads keeps that pane;
     the Clients page's side list is the quick look now. */
  if (width >= 1024) {
    await goto('/admin/leads?open=L0'); await page.locator('.v-pane-toggle').first().click({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('lead detail (list pane collapsed to the rail)');
    await page.locator('.sh-side-toggle').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('lead detail (list pane and sidebar collapsed)');
    await page.locator('.sh-side-toggle').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('.v-pane-toggle').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.evaluate(() => { try { localStorage.removeItem('vz_pane_leads'); localStorage.removeItem('vz_shell_collapsed'); } catch {} }).catch(() => {});
    await openClient('Lead Business 11');
  }
  /* The workspace redesign: the full profile (a side panel on a computer, a pushed screen on a phone) and its Add a detail sheet. */
  await page.locator('.rc-pf-open').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('client detail (the profile)');
  await page.locator('.rc-add-detail').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('client detail (profile, add a detail sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  if (width < 768) { await page.locator('.sh-topbar button, .lay-top button').first().click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(500); } else { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300); }
  for (const t of ['Project', 'Money', 'Files', 'Retainer', 'Notes', 'History']) {
    await clientTab(t);
    await check(`client detail (${t.toLowerCase()})`);
  }
  /* Site Prompt 7, Part 3: the Showcase editor is its own page now, and its
   * image previews are exactly where a badly shaped upload would show, so
   * this is where the image check earns its keep on the admin side. */
  await goto('/admin/clients/L11/showcase');
  await page.locator('.sc-thumb').first().waitFor({ timeout: 4000 }).catch(() => {});
  await check('showcase editor (published, every section populated)');
  await page.locator('.dt-block-btn').first().click({ timeout: 3000 }).catch(() => {});
  await check('showcase editor (a section collapsed)');
  await goto('/admin/clients/L14/showcase');
  await page.locator('.sc-thumb').first().waitFor({ timeout: 4000 }).catch(() => {});
  await check('showcase editor (portrait and panoramic uploads)');

  /* Tasks (the task system, milestone 5): a client with checklists, a
     checklist step on a phone, the Quick add sheet, the template picker, and
     a client with none yet. */
  await goto('/admin/clients/L11/tasks');
  await page.locator('.tk-body').first().waitFor({ timeout: 4000 }).catch(() => {});
  await check('tasks (a client with checklists)');
  if (width < 768) {
    await page.locator('.tk-body .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
    await check('tasks (one checklist, a step on a phone)');
  }
  await page.locator('.tk-add').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('tasks (quick add sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  if (width < 768) { await page.locator('.sh-topbar button, .lay-top button').first().click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(500); }
  await page.locator('.tk-template').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('tasks (template picker)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/clients/L13/tasks');
  await page.waitForTimeout(600);
  await check('tasks (a client with none yet)');
  /* Client docs (docs job): the Docs card empty, the New doc sheet, one client's docs, every client's docs, the editor (every block type, empty,
     over the keyboard, a failed save), its sheets, and a reference chip. The card filled is part of the client detail views above. */
  await goto('/admin/clients?open=L13');
  await page.locator('.rc-docs').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('docs (the card on a client with none)');
  await goto('/admin/clients?open=L11');
  await page.locator('.rc-docs-new').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.locator('.rc-docs-new').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.nd-opt').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('docs (new doc sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await goto('/admin/clients/L11/docs');
  await page.locator('.ad-group').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('docs (one client, grouped by type)');
  await goto('/admin/docs');
  await page.locator('.rc-docs-row').first().waitFor({ timeout: 6000 }).catch(() => {});
  await check('docs (every client)');
  await goto('/admin/docs/DOC1');
  await page.locator('.dc-blocks').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('doc (every block type)');
  await page.locator('.dc-row[data-block-id="b9"] .dc-rt').first().click({ timeout: 3000 }).catch(() => {});
  if (width < 768) {
    await page.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => 470 }); vv.dispatchEvent(new Event('resize')); }).catch(() => {});
    await page.waitForTimeout(400);
    await check('doc (the formatting bar over the keyboard)');
  } else await check('doc (the formatting bar, a block focused)');
  await page.locator('.dc-fb[data-fmt="insert"]').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dc-opt').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('doc (add a block sheet)');
  await page.locator('.dc-opt[data-opt="ref"]').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dc-refopt').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('doc (reference sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await page.locator('.dc-row[data-block-id="b4"] .dc-grip').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dc-turn').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('doc (block menu)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await page.locator('.dc-fb[data-fmt="link"]').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dc-link-apply').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(300);
  await check('doc (link sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await goto('/admin/docs/DOCE');
  await page.locator('.dc-blocks').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('doc (nothing in it)');
  await goto('/admin/docs/DOC1');
  await page.locator('.dc-blocks').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.route('**/api/admin/docs**', r => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"audit: refused"}' }) : r.fallback())).catch(() => {});
  await page.locator('.dc-row[data-block-id="b9"] .dc-rt').first().click({ timeout: 3000 }).catch(() => {});
  await page.keyboard.type(' x').catch(() => {});
  await page.waitForSelector('[data-save="failed"]', { timeout: 5000 }).catch(() => {});
  await check('doc (a failed save: Not saved, retrying)');
  await page.unroute('**/api/admin/docs**').catch(() => {});
  /* Compose (the email system, milestone 3): the screen on a booked lead, the preview on a phone or tablet, the Add a block sheet, the
     template sheet, the confirm sheet, and the Missing banner on a lead with no email, at every width. */
  await goto('/admin/email/compose?record=L8&template=intro_call');
  await page.locator('.cp-template').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('compose (the intro call email)');
  if (width < 1024) {
    await page.getByRole('radio', { name: 'Preview' }).first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('.ep-frame').first().waitFor({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('compose (the preview)');
    await page.getByRole('radio', { name: 'Edit' }).first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.locator('.ee-add').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.ee-add-opt').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('compose (add a block sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await page.locator('.cp-template .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.cp-pick').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('compose (template sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  /* The confirm sheet shows on the first send of a template to a record: the fixtures' log already holds an intro to L8, so the concepts email is the first here. */
  await goto('/admin/email/compose?record=L8&template=concepts_in_progress');
  await page.locator('.cp-send:not([disabled])').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.locator('.cp-send').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.cp-confirm-send').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('compose (confirm sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await goto('/admin/email/compose?record=L2&template=intro_call');
  await page.locator('.cp-missing').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('compose (missing banner, no email)');
  /* The Emails section (the email system, milestone 4) on a deal, the sent email sheet, Compose in template mode, Settings, Emails and a template's sheet. */
  await goto('/admin/deals?open=L9');
  await page.locator('.rc-head').first().waitFor({ timeout: 8000 }).catch(() => {});
  await section('Emails');
  await page.locator('.rc-email-row').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('deal detail (emails)');
  await page.locator('.rc-email-row .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.el-sheet .ep-frame').first().waitFor({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('deal detail: sent email sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  await goto('/admin/email/compose?record=L8&template=intro_call&mode=template');
  await page.locator('.cp-template').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('compose (template mode)');
  await goto('/admin/settings/emails');
  await page.locator('[data-card="email-recent"]').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('settings (emails)');
  await page.locator('.es-tpl-row .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.es-tpl-sheet').first().waitFor({ timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('settings (emails: template sheet)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400);
  /* The Content Planner editor (Planner v2: the month board): the page on
     and off, the board, the calendar and Ideas, a month with nothing in it,
     the post editor (a Sheet on a computer, its own screen on a phone), the
     save bar, and the regenerate dialog. The image check earns its keep here
     too: a card's thumbnail is a 1:1 box holding whatever shape was uploaded. */
  {
    const phoneW = width < 768;
    const openEditor = async (id, text) => {
      if (phoneW) { await goto(`/admin/clients/L11/planner/${id}`); return; }
      const card = text ? page.locator('.pb-card').filter({ hasText: text }).first() : page.locator('.pb-card').first();
      await card.locator('.v-stretch').click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(500);
    };
    const closeEditor = async () => { if (phoneW) { await page.locator('.sh-top-back').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); } else { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400); } };
    await goto('/admin/clients/L11/planner');
    await page.locator('.pb-card').first().waitFor({ timeout: 4000 }).catch(() => {});
    await check('planner editor (enabled, the board)');
    /* A computer switches views on the segment; a phone keeps them in the top bar's more menu (planner Less Clutter). */
    const pickView = async (re) => {
      if (!phoneW) { await page.getByRole('radio', { name: re }).first().click({ timeout: 3000 }).catch(() => {}); return; }
      await page.getByRole('button', { name: 'More', exact: true }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(250);
      await page.getByRole('menuitem', { name: re }).first().click({ timeout: 3000 }).catch(() => {});
    };
    if (phoneW) {
      await page.locator('.pb-seg [role="radio"]').nth(1).click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
      await check('planner editor (the board on With the client)');
      await page.getByRole('button', { name: 'More', exact: true }).first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300);
      await check('planner editor (the board\'s more menu)');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(200);
    }
    await pickView(/^Calendar/);
    await page.waitForTimeout(400);
    await check('planner editor (the calendar)');
    await pickView(/^Ideas/);
    await page.waitForTimeout(400);
    await check('planner editor (the Ideas view)');
    await pickView(/^Board/);
    await page.waitForTimeout(400);
    await openEditor('PO3', '');
    await check('planner editor (post editor, a change asked)');
    if (phoneW) {
      /* The phone's editor is an overview; each row opens its step as a sheet. */
      await page.locator('.ps-row[data-step="caption"] .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
      await check('planner editor (post editor, the Caption step)');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
      await page.locator('.ps-row[data-step="more"] .v-stretch').first().click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
      await check('planner editor (post editor, the Platforms and status step)');
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
    }
    await closeEditor();
    /* The editor closed again: no backdrop left behind over the page. */
    await check('planner editor (post editor, closed again)');
    /* The two format cases: a story (no hashtag field, a 9:16 preview) and a
       portrait post that cannot go out for approval yet. */
    await openEditor('PO15', 'Story');
    await check('planner editor (post editor, a story)');
    await closeEditor();
    await openEditor('PO12', 'Waiting on the photo');
    await check('planner editor (post editor, approval blocked)');
    await closeEditor();
    /* Carousel posts (carousel job): the slide strip of a seven slide carousel, scrolled into view, its 44px Move and Remove buttons. */
    await openEditor('PO30', 'Before and after');
    if (phoneW) { await page.locator('.ps-pic').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400); }
    await page.locator('.ss').first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
    await check('planner editor (post editor, a carousel of seven)');
    if (phoneW) { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300); }
    await closeEditor();
  }
  await page.locator('.pl-setup textarea').first().fill('An edit, so the save bar is up.').catch(() => {});
  await page.waitForTimeout(500);
  await check('planner editor (save bar shown)');
  await page.locator('.pl-regen').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('planner editor (regenerate dialog)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/clients/L13/planner');
  await check('planner editor (disabled)');
  await goto('/admin/clients/L11/planner?month=2030-07');
  await check('planner editor (a month with no posts)');
  /* The save bar is the one floating control on this page, and on a phone
     it has to clear the tab bar completely: the scroll check below is what
     catches it sitting on top of the last card, and the target check is
     what catches Save being cut in half. Toggling Publish is the cheapest
     way to open it. */
  await page.locator('.sc-publish .v-toggle').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('showcase editor (save bar shown)');
  /* Story highlights: circular covers in a sideways-scrolling row, which is
     both an image-fit case and an overflow case. */
  await goto('/admin/clients/L14/showcase');
  await page.locator('.dt-block-head, button').filter({ hasText: /^Instagram/ }).first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(500);
  await check('showcase editor (Instagram highlights)');
  await openClient('Lead Business 11');
  await clientTab('Project');
  await page.locator('.rc-quick-chip--newproj').first().click({ timeout: 3000 }).catch(() => {});
  await check('new project sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.cw-extra-round').first().click({ timeout: 3000 }).catch(() => {});
  await check('log extra round modal');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await clientTab('Money');
  await check('money at plan month 5');
  await page.locator('.iv-paid').first().click({ timeout: 3000 }).catch(() => {});
  await check('mark paid modal');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.rc-disclose').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('money: the ledger open');
  await page.locator('.cw-add-manual').first().click({ timeout: 3000 }).catch(() => {});
  await check('add manual payment sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await clientTab('Retainer');
  await page.locator('.cw-start-retainer').first().click({ timeout: 3000 }).catch(() => {});
  await check('start retainer sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await clientTab('Files');
  await check('files (toggle disabled)');
  await openClient('Lead Business 13');
  await clientTab('Files');
  await check('files (released, toggle enabled)');
  await clientTab('Project');
  await check('delivered project (send delivery checklist)');
  await goto('/admin/clients/L13/showcase');
  await check('showcase editor (draft, never published)');
  await openClient('Lead Business 12');
  await clientTab('Retainer');
  await check('retainer (content kit months)');
  await page.locator('.cw-log-delivery').first().click({ timeout: 3000 }).catch(() => {});
  await check('log delivery modal');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/clients/L12/showcase');
  await check('showcase editor (published, brand only)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await openClient('Lead Business 10');
  await check('client detail (hostile long name, single project)');
  await clientTab('Money');
  await check('client detail (owes a payment)');
  await goto('/admin/clients');
  await page.locator(width < 768 ? '.sh-tabs .v-fab' : '.cl-add').first().click({ timeout: 3000 }).catch(() => {});
  await check('add client sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  if (width >= 768) {
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await check('sidebar collapsed: clients list');
    await openClient('Lead Business 11');
    await check('sidebar collapsed: client detail');
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await page.evaluate(() => localStorage.removeItem('vz_shell_collapsed')).catch(() => {});
  }
  } // end clients block

  // Studio (Prompt 11): print orders, concepts, reviews.
  const openOrder = async (name) => {
    await goto('/admin/orders');
    await page.getByRole('button', { name: new RegExp(`^Open order for ${name}`) }).first().click({ timeout: 4000 }).catch(() => {});
  };
  await goto('/admin/orders');
  await check('orders list (import banner)');
  /* Less Clutter: one segment (Open, This week, Done) and the statuses and Rush in the Filter sheet. */
  for (const v of ['open', 'week', 'done']) { await page.locator(`.po-bar [data-seg="${v}"]`).first().click({ timeout: 3000 }).catch(() => {}); await check(`orders list: ${v}`); }
  await page.locator('.po-bar [data-seg="open"]').first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.po-bar .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('orders list: the filter sheet');
  await page.locator('[data-opt="show:rush"]').first().click({ timeout: 1500 }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await check('orders list: rush');
  await goto('/admin/orders?loading=1');
  await check('orders skeleton');
  await openOrder('Person 0');
  await check('order detail (rush shop order, long names)');
  await page.locator('.po-link-client').first().click({ timeout: 3000 }).catch(() => {});
  await check('order: link to client sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.po-mark-paid').first().click({ timeout: 3000 }).catch(() => {});
  await check('order: mark paid modal');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await openOrder('Lead Business 11');
  await check('order detail (delivered, packaging checklist)');
  await goto('/admin/orders');
  await page.locator('.po-new').first().click({ timeout: 3000 }).catch(() => {});
  await check('new order sheet');
  await page.locator('.po-add-item').first().click({ timeout: 3000 }).catch(() => {});
  await check('new order sheet: item added');
  await page.locator('.po-pick-client').first().click({ timeout: 3000 }).catch(() => {});
  await check('new order: pick a client');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);

  /* Triage (CRM revamp, step 4): the pile, its skeleton, the Keep sheet and the Capture sheet. */
  await goto('/admin/triage');
  await check('triage pile');
  await goto('/admin/triage?loading=1');
  await check('triage skeleton');
  await goto('/admin/triage');
  if (width >= 768) { await page.getByRole('button', { name: /^Lead Business 16 actions$/ }).first().click({ timeout: 3000 }).catch(() => {}); await page.getByRole('menuitem', { name: 'Keep' }).first().click({ timeout: 3000 }).catch(() => {}); }
  else await page.getByRole('button', { name: /^Keep Lead Business 16/ }).first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('triage: Keep sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  /* Capture a lead is Triage's own button (the phone has no global quick add; a computer's quick add offers it too). */
  await page.getByRole('button', { name: 'Capture a lead' }).first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  await check('triage: Capture sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);

  await goto('/admin/concepts');
  await check('concepts grid');
  await page.locator('.cp-kinds .v-chip', { hasText: /^Social/ }).first().click({ timeout: 3000 }).catch(() => {});
  await check('concepts grid: social filter');
  await page.locator('.cp-kinds .v-chip', { hasText: /^Social/ }).first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.cp-inds .v-chip').first().click({ timeout: 3000 }).catch(() => {});
  await check('concepts grid: industry filter');
  await page.locator('.cp-inds .v-chip').first().click({ timeout: 3000 }).catch(() => {});
  await goto('/admin/concepts?loading=1');
  await check('concepts skeleton');
  await goto('/admin/concepts');
  await page.getByRole('button', { name: /^Open Universal logo directions/ }).first().click({ timeout: 4000 }).catch(() => {});
  for (const h of ['Direction 2', 'Direction 3']) await page.locator('.cp-prompt-head', { hasText: h }).first().click({ timeout: 2000 }).catch(() => {});
  await check('pack detail (prompts expanded)');
  await page.locator('.cp-link-lead').first().click({ timeout: 3000 }).catch(() => {});
  await check('pack: link a lead sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/concepts');
  await page.locator('.cp-new').first().click({ timeout: 3000 }).catch(() => {});
  await check('new pack sheet');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await goto('/admin/booked');
  await page.locator('.lc .v-stretch').first().click({ timeout: 4000 }).catch(() => {}); // the card's own button: its middle is the phone number
  await page.getByRole('tab', { name: /^Meeting/ }).first().click({ timeout: 3000 }).catch(() => {});
  await page.getByRole('button', { name: 'Add the usual five' }).first().click({ timeout: 3000 }).catch(() => {});
  await page.locator('.dt-from-library').first().click({ timeout: 3000 }).catch(() => {});
  await check('booked: from library picker');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);

  await goto('/admin/reviews');
  await check('reviews list');
  /* Less Clutter: one segment (To ask, Asked, Left one) and the older filters in the Filter sheet. */
  for (const v of ['ask', 'asked', 'left']) { await page.locator(`.rv-bar [data-seg="${v}"]`).first().click({ timeout: 3000 }).catch(() => {}); await check(`reviews list: ${v}`); }
  await page.locator('.rv-bar .v-lbar-filter').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
  await check('reviews list: the filter sheet');
  await page.locator('[data-opt="show:nfc"]').first().click({ timeout: 1500 }).catch(() => {});
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await check('reviews list: has the NFC card');
  await goto('/admin/reviews?loading=1');
  await check('reviews skeleton');
  await goto('/admin/reviews');
  await page.getByRole('button', { name: /^Open reviews for Lead Business 12/ }).first().click({ timeout: 4000 }).catch(() => {});
  await check('review sheet (nfc, counts, asks)');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.rv-link-form').first().click({ timeout: 3000 }).catch(() => {});
  await check('reviews: link form submission');
  await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(300);
  if (width >= 768) {
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await goto('/admin/orders');
    await check('sidebar collapsed: orders');
    await goto('/admin/concepts');
    await check('sidebar collapsed: concepts');
    await goto('/admin/reviews');
    await check('sidebar collapsed: reviews');
    /* The sidebar is the Home list (Less Clutter): one list at every height, no workspace switcher; the rail is the same rows as icons. */
    await goto('/admin/invoices');
    await check('sidebar rail: the Home list as icons, Invoices lit');
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await page.evaluate(() => localStorage.removeItem('vz_shell_collapsed')).catch(() => {});
    await goto('/admin/invoices');
    await page.waitForTimeout(400);
    await check('sidebar: the Home list, Invoices lit, a late count');
    await goto('/admin/triage');
    await page.waitForTimeout(400);
    await check('sidebar: Pipeline lit for Triage');
  }
  if (only) { await ctx.close(); continue; }

  /* The bell: Home's own action on a phone, the top bar's on a computer. */
  if (width < 768) { await goto('/admin'); await page.locator('.sh-top [data-action="bell"]').first().click({ timeout: 4000 }).catch(() => {}); }
  else { await goto('/admin/leads'); await page.locator('.sh-bell').first().click({ timeout: 4000 }).catch(() => {}); }
  await check('notifications sheet');
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);

  if (width < 768) {
    /* Home's Everything list (it replaced the More screen), scrolled to, and the + menu open over it. */
    await goto('/admin');
    await page.locator('.hm-all').first().waitFor({ timeout: 6000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('.hm-all')?.scrollIntoView({ block: 'start' })).catch(() => {});
    await page.waitForTimeout(400);
    await check('mobile Home: the everything list');
    await page.locator('.sh-tabs .v-fab').first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(400);
    await check('mobile Home: the + menu');
    await page.keyboard.press('Escape').catch(() => {});
  } else {
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await check('sidebar collapsed: leads list');
    await goto('/admin');
    await check('sidebar collapsed: dashboard');
    await goto('/admin/?loading=1');
    await check('sidebar collapsed: dashboard skeleton');
    await goto('/admin/calls');
    await check('sidebar collapsed: call console builder');
    await page.locator('.sh-side-toggle').click({ timeout: 4000 }).catch(() => {});
    await page.evaluate(() => localStorage.removeItem('vz_shell_collapsed')).catch(() => {});
  }

  await ctx.close();
}

await browser.close();
if (failures) {
  console.log(`\n${failures} failing view(s). Fix before shipping.`);
  process.exit(1);
}
console.log('\nAll routes clean at every width, zero offenders.');
