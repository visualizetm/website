import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { BOOT_FRAME_HTML } from './src/shell/bootFrame.js';
import { BOOT_CSS } from './src/shell/bootCss.js';
import { trimStyles } from './src/shell/trimStyles.js';
import { APP_BOOT_CSS, APP_BOOT_HTML } from './src/clientapp/appBoot.js';
import { logoSpinnerStyles } from './src/ui/logoSpinner.styles.js';

/* Brand v3: the public site's loading screen before any JS. The Logo spinner (src/ui/LogoSpinner.jsx
 * renders the same markup, from the same stylesheet string) is painted by the parser inside #root, so it
 * shows while the bundle downloads. React's first commit replaces #root's children, which removes it; the
 * Suspense fallback that takes over is the same fixed layer in the same place, so nothing jumps. It is
 * fixed, so it takes no space and moves nothing. The admin host has its own frame above, so the splash is
 * hidden wherever the pre-paint script set data-vz-boot. */
const SPLASH_CSS = `${logoSpinnerStyles}\nhtml[data-vz-boot] .vz-splash{display:none}`.replace(/\n\s*/g, '');
const SPLASH_HTML = '<div class="lspin lspin--screen vz-splash" role="status" aria-label="Loading"><span class="img-fit img-fit--contain lspin-icon"><img src="/brand/svg/visualize-icon-reversed.svg" width="56" height="56" alt="" aria-hidden="true" draggable="false"></span><span class="lspin-sr">Loading</span></div>';

/* Prompt 14: inject the admin boot frame (src/shell/bootFrame.js) into
 * index.html at build and dev time, so the parser paints the shell outline
 * before the bundle runs. One source for the markup React renders too. The client app's own first markup
 * (src/clientapp/appBoot.js) goes in the same way, right before #root, where React does not reach it. */
function vzBootFrame() {
  return {
    name: 'vz-boot-frame',
    transformIndexHtml(html) {
      return html
        .replace('<!-- vz-boot-css -->', `<style id="vz-boot-css">${BOOT_CSS}${SPLASH_CSS}${APP_BOOT_CSS}</style>`)
        .replace('<!-- vz-app -->', APP_BOOT_HTML)
        .replace('<!-- vz-boot -->', BOOT_FRAME_HTML + SPLASH_HTML);
    },
  };
}

/* The stylesheets without my comments and indents in them (src/shell/trimStyles.js): the build only, never the source or the dev server. */
function vzTrimStyles() {
  return {
    name: 'vz-trim-styles',
    apply: 'build',
    transform(code, id) {
      if (!/\/src\/.*\.jsx?$/.test(id)) return null;
      const out = trimStyles(code, (c) => this.parse(c));
      return out === null ? null : { code: out, map: null };
    },
  };
}

/* Prompt 15: if the admin shell ever builds as its own chunk again (it folds
 * into the entry under the chunk size rule below), this plugin names that
 * chunk in a meta tag once the bundle exists; the pre-paint script reads it
 * and adds a modulepreload on the admin host only, so both chunks download
 * together. A meta tag keeps the inline script static (its CSP hash holds).
 * With the shell in the entry the tag stays empty and the script does nothing. */
function vzAdminPreload() {
  return {
    name: 'vz-admin-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunk = Object.values(ctx.bundle || {}).find(c => c.type === 'chunk' && /AdminApp/.test(c.name || c.fileName));
        return chunk ? html.replace('<meta name="vz-admin-chunk" content="" />', `<meta name="vz-admin-chunk" content="/${chunk.fileName}" />`) : html;
      },
    },
  };
}

/* Prompt 15: the Content-Security-Policy in vercel.json (the admin host's,
 * and since the security audit the marketing host's too) allows exactly
 * one inline script, the pre-paint script in index.html, by hash. Any edit to
 * that script changes the hash; this plugin computes it at build time and
 * writes it into vercel.json (a mismatch would blank the admin in production). */
function vzCspHash() {
  return {
    name: 'vz-csp-hash',
    apply: 'build',
    transformIndexHtml(html) {
      const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
      if (inline.length !== 1) throw new Error(`vz-csp-hash: expected one inline script in index.html, found ${inline.length}`);
      const hash = createHash('sha256').update(inline[0]).digest('base64');
      const path = new URL('./vercel.json', import.meta.url);
      const json = readFileSync(path, 'utf8');
      // Every policy in the file (the admin host's and the marketing host's) pins the same script.
      const next = json.replace(/'sha256-[A-Za-z0-9+/=_]*'/g, `'sha256-${hash}'`);
      if (next !== json) { writeFileSync(path, next); console.log(`vz-csp-hash: vercel.json now pins sha256-${hash}`); }
      return html;
    },
  };
}

/* The faster landing prompt: the Home chunk is named in a meta tag the same way, so the pre-paint script can add a
 * modulepreload for it on the public host's front page and the headline does not wait a round trip behind the entry. The chunk is
 * found by the file it holds, never by its name: the client app has a Home of its own (src/clientapp/portal/Home.jsx) and a chunk
 * named after it would be the wrong one.
 * The files that chunk imports are named with it. Without them the browser finds them only once the chunk has arrived, one round
 * trip later: on perf-landing's phone the headline came about 100 ms later. */
function vzHomePreload() {
  return {
    name: 'vz-home-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunks = Object.values(ctx.bundle || {}).filter(c => c.type === 'chunk');
        const chunk = chunks.find(c => (c.moduleIds || []).some(id => id.endsWith('/src/pages/Home.jsx')));
        if (!chunk) return html;
        const own = chunk.imports.filter(f => !chunks.some(c => c.fileName === f && c.isEntry)); // the entry is on its way already
        return html.replace('<meta name="vz-home-chunk" content="" />', `<meta name="vz-home-chunk" content="${[chunk.fileName, ...own].map(f => `/${f}`).join(' ')}" />`);
      },
    },
  };
}

/* Portal next: the files the client app opens with, named in one meta tag the pre-paint script reads on the app host, so they
 * download beside the entry instead of one round trip after another. "core" is what every page waits for (the app and its shell);
 * each of the others is a page's own file and what that imports, without what core already brings. Names only: the folder and the
 * ending are the same for all of them. Found by the file a chunk holds, never by its name. */
const APP_FILES = {
  core: ['clientapp/ClientApp.jsx', 'clientapp/portal/PortalApp.jsx'], built: ['clientapp/portal/blocks.jsx'],
  pieces: ['clientapp/portal/Project.jsx', 'clientapp/portal/Money.jsx', 'clientapp/portal/Files.jsx', 'clientapp/portal/TasksBlock.jsx', 'clientapp/forms/InlineForm.jsx'], tour: ['clientapp/tour/Tour.jsx'], // what his blocks may draw from (src/clientapp/portal/pieces.js)
  posts: ['clientapp/posts/index.jsx'], project: ['clientapp/portal/Project.jsx'], money: ['clientapp/portal/Money.jsx'], files: ['clientapp/portal/Files.jsx'],
  you: ['clientapp/portal/You.jsx'], needs: ['clientapp/portal/screens/Needs.jsx'], forms: ['clientapp/forms/FormScreen.jsx'],
};
function vzAppPreload() {
  return {
    name: 'vz-app-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunks = new Map(Object.values(ctx.bundle || {}).filter(c => c.type === 'chunk').map(c => [c.fileName, c]));
        const closure = (names, seen = new Set()) => { for (const n of names) if (chunks.has(n) && !seen.has(n)) { seen.add(n); closure(chunks.get(n).imports, seen); } return seen; };
        const of = (file) => [...chunks.values()].find(c => (c.moduleIds || []).some(id => id.endsWith(`/src/${file}`)))?.fileName;
        const entry = closure([...chunks.values()].filter(c => c.isEntry).map(c => c.fileName)); // on its way already
        const core = closure(APP_FILES.core.map(of));
        const short = (f) => f.replace(/^assets\//, '').replace(/\.js$/, '');
        const text = Object.entries(APP_FILES).map(([name, files]) => {
          const own = [...closure(files.map(of))].filter(f => !entry.has(f) && (name === 'core' || !core.has(f)));
          return `${name}=${own.map(short).join(' ')}`;
        }).concat(`entry=${[...entry].map(short).join(' ')}`).join(';');
        return html.replace('<meta name="vz-app-chunks" content="" />', `<meta name="vz-app-chunks" content="${text}" />`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), vzTrimStyles(), vzBootFrame(), vzAdminPreload(), vzHomePreload(), vzAppPreload(), vzCspHash()],
  base: '/',
  build: {
    // Chunks under 4KB merge into another (Prompt 15): icons shared by several lazy screens were becoming
    // 1KB chunks of their own, each a request in the critical chain. The floor was 20KB until portal next:
    // at that size the public pages, the call sheet and the tables were folded into files a client's phone
    // had to have before Home. Measured then, first script of the client app, the landing and the admin in
    // KB gzipped: 20000 gave 319, 94 and 360; 5000 gave 197, 84 and 330; 4000 gave 192, 79 and 324; 3000
    // and 2000 save nothing more on the client app and ask for more files.
    // Screens stay lazy; the marketing pages stay lazy.
    rollupOptions: {
      // The kit's files do nothing on their own, so a screen takes the parts it draws and not its whole index (a table, a QR code).
      treeshake: { moduleSideEffects: (id) => !/\/src\/ui\//.test(id) },
      output: {
        experimentalMinChunkSize: 4000,
        /* gsap stays in a chunk of its own (Site Prompt 6): only the client
         * showcase page's drifts ask for it, through src/marketing/scroll.js,
         * and the landing never does (the faster landing prompt). */
        manualChunks(id) {
          if (id.includes('node_modules/gsap')) return 'gsap';
          /* The small pieces half the site draws with, in one file (7 KB). Left to the chunk floor above, each was folded into some screen's
           * file, and the client's first page then waited for the forms' stylesheet, the share code and the public site's scroll
           * code to have a chevron: 10 KB and five files, on every host (portal next). */
          if (/@untitled-ui.*\/(Image01|Edit02|ChevronDown|ChevronUp|ChevronLeft|ChevronRight|XClose|Check|Phone|Mail01|Package|CreditCard02|Send01|CheckCircle|Star01|Calendar|Briefcase01|ArrowRight)\.js$|preload-helper|\/src\/marketing\/useHead\.js$|\/src\/(shared\/(color|portalCards)|lib\/linkSend|clientapp\/oldLinks|lib\/safeUrl|ui\/(useMediaQuery|motion))\.js$/.test(id)) return 'bits';
          // The rest of what a client's first page draws comes with Icon.jsx, which names it, and the CRM and the Call Room draw it too.
          if (/\/src\/(ui\/(Icon\.jsx|useScrollFade\.js)|shared\/slides\.js|clientapp\/portal\/routes\.js)$|@untitled-ui.*\/(Minus|Trash01)\.js$/.test(id)) return 'glyphs';
          // The icons the client's other pages draw (src/clientapp/icons.js), its look, and what its cards are built from: files with no imports of
          // their own, so naming them brings nothing else along. Fewer files to ask for, and none that comes only for one icon.
          if (/@untitled-ui.*\/(Camera01|ClockRewind|CursorClick01|Globe01|Lock01|Palette|Printer|Receipt|Settings01|Share01|Type01|Users01)\.js$/.test(id)) return 'glyphs-more';
          if (/\/src\/clientapp\/(portal\/((portal|home|switcher)\.styles|tipRule|pieces)|app\.styles|skelShapes|nextPath|textSize)\.js$|\/src\/shared\/clientCode\.js$/.test(id)) return 'client-look';
          // What every page but Home shares: its look and its helpers, one file those pages bring with them.
          if (/\/src\/(clientapp\/portal\/(PagesLook\.jsx|pages\.styles\.js)|lib\/portalPages\.js)$/.test(id)) return 'client-pages';
          if (/\/src\/(shared\/portalNeeds|lib\/(portalApp|portalIcs))\.js$/.test(id)) return 'client-cards';
          /* What the chunk floor folded into the entry, so every host's first page carried it: the landing's glow and icons only a few
           * screens draw. The tokens are the CRM's and the client app's, never the public site's. */
          if (/\/src\/lib\/spotlight\.js$/.test(id)) return 'spotlight';
          if (/@untitled-ui.*\/(DotsHorizontal|Lightbulb02|MarkerPin01|MessageTextSquare01|Play)\.js$/.test(id)) return 'glyphs-few';
          if (/\/src\/ui\/tokens\.js$/.test(id)) return 'tokens';
          return undefined;
        },
      },
    },
  },
  define: {
    // Vercel injects VERCEL_GIT_COMMIT_SHA at build time — surfaced in the
    // footer so a live deploy can be matched to a commit at a glance.
    __BUILD_SHA__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)),
  },
});
