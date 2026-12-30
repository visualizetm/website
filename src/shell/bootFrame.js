/* The boot frame (Prompt 14): the shell's outline in skeleton, painted by the
 * parser before the bundle runs and rendered again by React while the session
 * check is in flight, so a signed in user never sees blank ground or a login
 * flash. index.html gets this markup and CSS through the Vite plugin in
 * vite.config.js (one source, no hand copy); AdminApp renders the same string
 * through BootFrame.jsx.
 *
 * Which variant shows is decided by the pre-paint script in index.html:
 *   html[data-vz-boot='shell']  the signed in frame (vz_boot hint present)
 *   html[data-vz-boot='login']  the login card outline (no hint)
 *   html[data-vz-side='rail']   the collapsed sidebar (vz_shell_collapsed)
 * This file is the markup only, since BootFrame.jsx is in every page's first
 * file; its CSS is bootCss.js, which only the build reads. The geometry
 * mirrors the shell (sidebar 240 or 68, top bar 60, tab bar 58) so the real
 * shell lands on top without a shift. Motion honors both
 * prefers-reduced-motion and html[data-v-motion='reduce'].
 */
const skel = (w, h, extra = '') => `<i class="vz-skel" style="width:${w};height:${h}${extra ? ';' + extra : ''}"></i>`;
const navRow = () => `<div class="vz-boot-nav">${skel('18px', '18px', 'border-radius:5px')}${skel('62%', '12px')}</div>`;
const card = (h) => `<div class="vz-boot-card" style="height:${h}px">${skel('40%', '12px')}${skel('55%', '26px')}</div>`;

export const BOOT_FRAME_HTML = [
  '<div class="vz-boot vz-boot--shell" aria-hidden="true">',
  '<aside class="vz-boot-side">',
  `<div class="vz-boot-brand">${skel('28px', '28px', 'border-radius:8px')}${skel('88px', '16px')}</div>`,
  `<div class="vz-boot-navs">${navRow().repeat(4)}<span class="vz-boot-gap"></span>${navRow().repeat(3)}<span class="vz-boot-gap"></span>${navRow().repeat(3)}</div>`,
  `<div class="vz-boot-user">${skel('32px', '32px', 'border-radius:999px')}${skel('56%', '12px')}</div>`,
  '</aside>',
  '<div class="vz-boot-col">',
  `<header class="vz-boot-top">${skel('132px', '22px')}<span class="vz-boot-top-r">${skel('44px', '44px', 'border-radius:10px').repeat(3)}</span></header>`,
  '<main class="vz-boot-main"><div class="vz-boot-content">',
  `${skel('58%', '32px')}${skel('42%', '14px')}`,
  `<div class="vz-boot-row">${card(92).repeat(4)}</div>`,
  `<div class="vz-boot-grid">${card(132).repeat(4)}</div>`,
  `<div class="vz-boot-card vz-boot-card--tall">${skel('30%', '12px')}${skel('100%', '56px')}${skel('100%', '56px')}${skel('100%', '56px')}</div>`,
  '</div></main>',
  `<nav class="vz-boot-tabs">${`<span class="vz-boot-tab">${skel('26px', '26px', 'border-radius:999px')}${skel('34px', '10px')}</span>`.repeat(6)}</nav>`,
  '</div></div>',
  '<div class="vz-boot vz-boot--login" aria-hidden="true"><div class="vz-boot-login">',
  `${skel('110px', '22px')}${skel('68px', '28px')}${skel('96px', '14px')}${skel('100%', '44px', 'border-radius:10px;margin-top:8px')}${skel('100%', '56px', 'border-radius:16px')}`,
  '</div></div>',
].join('');
