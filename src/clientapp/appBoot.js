/*
 * The client app's first markup (portal next, docs/PORTAL-NEXT-PLAN-OPENING.md): what index.html draws before any of the app's code
 * is here. vite.config.js puts APP_BOOT_CSS in the head and APP_BOOT_HTML right before #root, so React never touches it; the app
 * says when it has drawn its own page (html[data-vz-app='done'], src/clientapp/ClientApp.jsx) and this is gone in the same paint.
 *
 * The script in index.html chooses what shows, on the client app's host alone:
 *   html[data-vz-app='frame']   a page of the menu on a device that was signed in: their name's place, the greeting or the page's
 *                               name and the menu's outline, from the few words this device keeps (src/clientapp/open.js), at once
 *   html[data-vz-app='screen']  the same device on a screen that opens over a page: the ground alone
 *   html[data-vz-app='door']    a device that keeps nothing: the ground alone
 *   html[data-vz-app='late']    the app's own first file did not come (src/main.jsx)
 * and data-vz-page='home' | 'posts' | 'rows', whose skeleton shows after half a second. A door waits in the sign in card's shape.
 * When the app's files are what is slow, this says so itself, on the same clock as the app's own waits (src/clientapp/open.js): the
 * line at five seconds, what happened and Try again at fifteen. Those words are in the style, not the markup, because every host is
 * served this page. The words they know are CSS variables on <html> (--vz-hi, --vz-place, --vz-in, --vz-you), drawn by ::before: the body is not there yet when
 * the script runs. The sizes mirror portal.styles.js and switcher.styles.js, so the real page lands on top without a move.
 *
 * Over all of it, the welcome (html[data-vz-wel], SPEC section 8): one CSS animation that is its own clock, so it goes up at 1200ms
 * whatever the page behind it is doing. src/clientapp/open.js (welcome) writes its one line when the answer is in and lets it go
 * from 700ms on; the script ends it on a tap.
 */
import { tokenOf } from '../shell/bootFrame.js';
import { CLIENT_COPY } from '../shared/clientCopy.js';
import { SHAPES, skelCss } from './skelShapes.js';

const box = ({ w, h, r }) => `<i class="vz-skel" style="width:${w};height:${h}px;border-radius:${r}px"></i>`;
const draw = (n) => (n.as ? `<div class="vz-sk-${n.as}">${n.kids.map(draw).join('')}</div>` : box(n));
const shape = (name) => `<div class="vz-sk vz-sk--${name}">${SHAPES[name].map(draw).join('')}</div>`;

export const APP_BOOT_HTML = [
  '<div class="vz-app">',
  '<div class="vz-app-look" aria-hidden="true">',
  '<div class="vz-app-side"></div>',
  '<div class="vz-app-col">',
  '<div class="vz-app-top"><b class="vz-app-mark"></b><b class="vz-app-place"></b><b class="vz-app-you"></b></div>',
  '<div class="vz-app-bar"></div>',
  '<div class="vz-app-hi"></div>',
  `<div class="vz-app-wait">${Object.keys(SHAPES).map(shape).join('')}<p class="vz-app-slow"></p></div>`,
  '</div>',
  '<div class="vz-app-foot"><i class="vz-app-pill"></i><i class="vz-app-fab"></i></div>',
  `<div class="vz-app-door"><div class="vz-app-card">${[box({ w: '112px', h: 34, r: 6 }), box({ w: '156px', h: 32, r: 6 }), box({ w: '100%', h: 68, r: 6 }), box({ w: '100%', h: 56, r: 6 })].join('')}</div><p class="vz-app-slow"></p></div>`,
  '</div>',
  '<div class="vz-app-late"><div role="alert"><b></b><span></span></div><a href=""></a></div>',
  '</div>',
  '<div class="vz-wel" aria-hidden="true"><svg width="56" height="56" viewBox="0 0 1000 1000"><path d="M987.98 717.26A534.16 534.16 0 0 1 717.26 987.98A83.85 83.85 0 0 1 649.05 834.78A366.46 366.46 0 0 0 834.78 649.05A83.85 83.85 0 0 1 987.98 717.26ZM282.74 987.98A534.16 534.16 0 0 1 12.02 717.26A83.85 83.85 0 0 1 165.22 649.05A366.46 366.46 0 0 0 350.95 834.78A83.85 83.85 0 0 1 282.74 987.98ZM12.02 282.74A534.16 534.16 0 0 1 282.74 12.02A83.85 83.85 0 0 1 350.95 165.22A366.46 366.46 0 0 0 165.22 350.95A83.85 83.85 0 0 1 12.02 282.74ZM717.26 12.02A534.16 534.16 0 0 1 987.98 282.74A83.85 83.85 0 0 1 834.78 350.95A366.46 366.46 0 0 0 649.05 165.22A83.85 83.85 0 0 1 717.26 12.02Z"/><circle cx="500" cy="500" r="192.55"/></svg><b class="vz-wel-h"></b><span class="vz-wel-l"></span></div>',
].join('');

const say = (words) => `content:${JSON.stringify(words)}`;
const W = CLIENT_COPY.clientApp.waits;
/* The two lines that wait their turn are in the phone's own letters: words nobody sees yet still send for their font, and Inter then took
 * the line from the app's own files on a phone's first visit. */
const OWN = `font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;`;
const T = Object.fromEntries(['text', 'text-2', 'red', 'red-hover'].map(n => [n, tokenOf(`--v-${n}`)]));
export const APP_BOOT_CSS = `
.vz-app,.vz-wel{display:none}
html[data-vz-wel] .vz-wel{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;position:fixed;inset:0;z-index:400;box-sizing:border-box;padding:0 24px calc(env(safe-area-inset-bottom,0px) + 114px);background:var(--v-ground);color:${T.text};font-family:'Inter',-apple-system,BlinkMacSystemFont,sans-serif;animation:vz-up 320ms cubic-bezier(.3,0,.1,1) 1200ms both}
@keyframes vz-up{to{transform:translateY(-100%)}}
.vz-wel svg{fill:${T.text};margin-bottom:28px}.vz-wel circle{fill:${T.red}}
.vz-wel-h{font-size:36px;line-height:42px;letter-spacing:-.03em;font-weight:800;text-wrap:balance;overflow-wrap:anywhere}
.vz-wel-h:empty::before{content:var(--vz-hi,"")}
.vz-wel-l{margin-top:12px;min-height:52px;font-size:20px;line-height:28px;color:${T['text-2']};text-wrap:pretty}
html[data-vz-app]{color-scheme:dark}
html[data-vz-app],html[data-vz-app] body{margin:0;background:var(--v-ground)}
html[data-vz-app] .vz-splash{display:none}
html[data-vz-app='frame'] .vz-app,html[data-vz-app='screen'] .vz-app,html[data-vz-app='door'] .vz-app,html[data-vz-app='late'] .vz-app{display:block;position:fixed;inset:0;overflow:hidden;background:var(--v-ground);color:${T.text};font-family:'Inter',-apple-system,BlinkMacSystemFont,sans-serif}
.vz-app-look{display:contents}
.vz-app-col{box-sizing:border-box;max-width:480px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 20px 0}
.vz-app-top{display:flex;align-items:center;gap:8px;min-height:44px;margin-bottom:16px}
.vz-app-top b{font-weight:600}
.vz-app-mark{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:32px;height:32px;border-radius:8px;background:var(--vz-mark,var(--v-surface-2));color:var(--vz-ink,${T.text});font-size:13px}
.vz-app-mark::before{content:var(--vz-in,"")}
.vz-app-place{flex:1;min-width:0;font-size:17px;line-height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vz-app-place::before{content:var(--vz-place,"")}
.vz-app-you{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:40px;height:40px;margin-right:2px;border-radius:50%;background:var(--v-surface-2);font-size:13px}
.vz-app-you::before{content:var(--vz-you,"")}
.vz-app-hi{min-height:36px;margin-bottom:20px;font-size:30px;line-height:36px;font-weight:700;letter-spacing:-.02em;overflow-wrap:anywhere}
.vz-app-hi::before{content:var(--vz-hi,"")}
.vz-app-bar{display:none;height:56px}
.vz-app-wait{visibility:hidden;animation:vz-app-in 0s linear 500ms forwards}
@keyframes vz-app-in{to{visibility:visible}}
.vz-sk{display:none}
.vz-app-foot{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);width:min(448px,calc(100% - 40px));transform:translateX(-50%);display:flex;align-items:center;gap:12px}
.vz-app-pill{flex:1;height:64px;border-radius:999px;background:var(--v-surface-1);box-sizing:border-box;border:1px solid var(--v-border)}
.vz-app-fab{width:64px;height:64px;border-radius:999px;background:${T['red-hover']}}
html[data-vz-pill='none'] .vz-app-pill{visibility:hidden}
.vz-app-side,.vz-app-door{display:none}
html[data-vz-app='screen'] .vz-app-top,html[data-vz-app='screen'] .vz-app-hi,html[data-vz-app='screen'] .vz-app-foot,html[data-vz-app='door'] .vz-app-col,html[data-vz-app='door'] .vz-app-foot{display:none}
html[data-vz-app='screen'] .vz-app-bar{display:block}
html[data-vz-app='door'] .vz-app-door{display:flex;align-items:center;justify-content:center;flex-direction:column;position:absolute;inset:0;padding:16px;visibility:hidden;animation:vz-app-in 0s linear 500ms forwards}
.vz-app-card{width:min(380px,100%);box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:16px;padding:16px;border-radius:24px;background:var(--v-surface-1)}
.vz-app-slow{${OWN}margin:0;padding:16px 0 0;text-align:center;font-size:15px;line-height:22px;color:${T['text-2']};visibility:hidden;animation:vz-app-in 0s linear 5s forwards}
.vz-app-slow::before{${say(W.slow)}}
.vz-app-late{position:absolute;inset:0;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:var(--v-ground);${OWN}text-align:center;visibility:hidden;animation:vz-app-in 0s linear 15s forwards}
html[data-vz-app='late'] .vz-app-late{animation:none;visibility:visible}
.vz-app-late div{max-width:340px;display:grid;gap:8px}
.vz-app-late b{font-size:20px;line-height:28px}.vz-app-late b::before{${say(W.failed)}}
.vz-app-late span{font-size:17px;line-height:24px;color:${T['text-2']}}.vz-app-late span::before{${say(W.failedLine)}}
.vz-app-late a{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:min(340px,100%);min-height:56px;border-radius:14px;background:${T['red-hover']};color:${T.text};font-size:17px;font-weight:600;text-decoration:none}
.vz-app-late a::before{${say(CLIENT_COPY.clientApp.now.tryAgain)}}
${skelCss('vz-sk')}
.vz-sk-c{padding:20px;border-radius:24px;background:var(--v-surface-1)}
html[data-vz-page='home'] .vz-sk.vz-sk--home,html[data-vz-page='posts'] .vz-sk.vz-sk--posts,html[data-vz-page='rows'] .vz-sk.vz-sk--rows{display:grid}
@media (min-width:768px){.vz-app-col{max-width:600px;padding-top:32px}}
@media (min-width:1024px){
html[data-vz-wel] .vz-wel{align-items:center;padding-bottom:0}.vz-wel>*{width:560px}.vz-wel svg{width:56px;margin-right:504px}.vz-wel-h{font-size:52px;line-height:58px}
html[data-vz-app='frame'] .vz-app,html[data-vz-app='screen'] .vz-app{display:flex}
html[data-vz-app='frame'] .vz-app-side,html[data-vz-app='screen'] .vz-app-side{display:block;flex:0 0 264px;background:var(--v-surface-1)}
.vz-app-col{flex:1;max-width:1040px;padding:0 32px}
.vz-app-top{height:64px;margin-bottom:12px}.vz-app-mark,.vz-app-foot{display:none}
.vz-app-place{font-size:15px;font-weight:400;color:${T['text-2']}}
.vz-app-hi{min-height:40px;font-size:34px;line-height:40px;margin-bottom:24px}}
`.replace(/\n\s*/g, '');
