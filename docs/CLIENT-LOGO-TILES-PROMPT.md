Two jobs in order, in one run. Finish the client portal completely and get it live, then fix the client logos in the CRM. No questions, and don't wait for me in between.

If you're in the middle of the portal job, don't drop anything. Let the running agents finish and carry on. If this is a new session, get the branch portal-next and read docs/PORTAL-NEXT-PROGRESS.md, docs/PORTAL-NEXT-PROMPT.md, docs/PORTAL-NEXT-BRIEF.md, docs/PORTAL-NEXT-DECISIONS.md and docs/portal-approved/SPEC.md first, then continue from where they stop.

Save this whole message as docs/CLIENT-LOGO-TILES-PROMPT.md on portal-next, and add "Next: client logos, docs/CLIENT-LOGO-TILES-PROMPT.md" to the progress file, so a usage limit loses nothing.

# PART 1. FINISH THE PORTAL
Nothing in docs/PORTAL-NEXT-PROMPT.md changes. Part 1 is done only when every line is true:
1. New agents look at all 93 pictures on the final version. Every difference left has a reason.
2. The glance test and the first timers (Damian and Sharon) run from the start on the final version, and what they get stuck on is fixed.
3. The scoreboard, before and after, with every target met. A miss is named with its number, never hidden or measured another way.
4. The review against SPEC.md is closed. Any line still open in the progress file is fixed or named.
5. Main is merged in, then the whole gate runs on that exact version: preship:full, the layout, scene, a11y and feel audits, security, back, regression, site-regression, perf-landing, all the CRM checks, and every portal, planner, client app and forms suite with its guard proofs.
6. No audit loosened, no exemption or skip added, no test changed except where behavior changed on purpose.
7. Merged to main and pushed. The Vercel deploy is READY. The live portal, CRM and site all load with Inter.
8. CLAUDE.md, the docs and the progress file match what shipped.
9. The portal report is posted in one code block, as its prompt describes, with every bit of wording that changed from what I approved listed line by line.

Don't start part 2 on a broken or half merged main. If part 1 can't finish, push what works to portal-next, tell me what's stuck and what you need, and stop there.

# PART 2. CLIENT LOGOS: EVERY TILE THE SAME, ONLY THE LOGO CHANGES
Start right after the portal report, from the new main. This one is small: no workflow, no agents. Log your calls in docs/MOBILE-DECISIONS.md.

Read src/ui/LogoTile.jsx, src/lib/clientLogo.js, src/pages/AdminClients.jsx, src/components/record/RecordHeader.jsx, src/components/record/ProfileCard.jsx, the LogoTile part of docs/COMPONENTS.md, and capImageWidth and cloudinaryUrl in src/marketing/showcase.jsx.

## What's wrong (measured on my iPhone, Dec 29)
- Abyssinia and Legacy Therapy fill 100% of the tile's width and lose their top and bottom. Sharpless and Dylan Bonifazio are cut top and bottom too.
- 5 Handy Bros is whole but smaller, 56% wide and 71% tall, on its own #121212 background, so its tile is a different shade.
- Three D Trailer and Perspective Shift say "Add a logo", but both have one saved in brand.logoLink.

Why: the image is object-fit cover in a 4:3 tile. The files have different empty space around the logo. The tile is --v-surface-2 (#1a1a1a) while some files carry #121212. And logoOf never looks at brand.logoLink.

## The job
1. One tile. Same size, ground, border and radius for every client, with a logo or without. The ground is --v-surface-1 (#121212), so a file's own background disappears into it. No logo is the same tile with the initials and "Add a logo" under them. No dashes.
2. Never cut. The whole logo shows, centered, always with space around it.
3. The same visual size. A pure function, logoFit(naturalWidth, naturalHeight, tileRatio) in src/lib/clientLogo.js, gives every logo the same area, so a wide wordmark and a round badge carry the same weight. A square logo is 60% of the tile's height. Never more than 76% of its width or 66% of its height. Proportions never change. Use it in all four sizes (sm, md, lg, fill). Nothing on the page moves when a logo loads.
4. Take off the empty space. logoSrc(url), beside logoOf, asks Cloudinary for e_trim, then a 480px limit, then f_auto,q_auto, put in after /image/upload/ the way capImageWidth does it. An SVG asks for f_png. A URL that already has a transform, and any other host, pass through unchanged. If the trimmed one fails, use the original. If that fails, the initials.
5. Find saved logos. logoOf tries brand.logoLink last, through safeHref like the others. Perspective Shift's is a pasted data: image, which safeHref refuses. Leave that rule alone, I'll upload the file.
6. Everywhere in the CRM. The Clients grid and table, the record's header and Home's Recent row already use LogoTile. ProfileCard puts the logo in a round Avatar, which cuts it: use LogoTile there. Look for any other place and list them. Leave the client portal and the public site alone.

## Rules
- src/ui and var(--v-...) only. Raw hex must not rise. No em dashes anywhere, comments included.
- No new function, env var, cron, stored field or dependency. No database writes. No reading pixels with a canvas.
- Alt text, the stretched button, 44px targets, both themes and Reduce motion stay as they are.
- One ground for every client, never a light tile for one of them. If a logo is hard to read on it, name the client and I'll upload a light version.
- Two ways to do it: the one with less code.

## Tests
- less-clutter-test: logoFit for a square, 4:1, 1:2, a zero and a missing size. logoSrc for a plain Cloudinary link, an SVG, one already transformed, another host and an empty string. logoOf with only brand.logoLink, with everything (the order holds), and with a data: link (no logo).
- A browser check at 320, 390, 430 and 1280. Your sandbox can't reach Cloudinary, so use local fixtures shaped like the real files: a round badge to the edges, a round badge with space, a mark to the edges, a mark on its own #121212, a wide wordmark, a tall mark, an SVG, one that fails, and none. Every tile has the same width, height, ground and border. Every logo sits wholly inside with space on all four sides. Areas are within 10% of each other unless a cap applies. Nothing shifts on load.
- Guard proof: put cover back, and take brand.logoLink out, each in a copy. The check must fail both times.
- Then lint, build, hex, regression, layout-audit and a11y-audit on Clients, Home and the record in both themes, and npm run preship.
- Look at one picture of the grid at 390 with all nine fixtures. They should read as one set.

## Finish
Update docs/COMPONENTS.md, and CLAUDE.md if a line there is no longer true. One commit, push to main, check the deploy is READY.

Second report, its own code block, 15 lines or fewer: the commit and deploy, what changed, every place a logo is drawn, the tests and guard proofs, any existing test you changed and why, the fixtures picture's path, and what to check on my phone (the real logos in the grid, since the trim only runs there, Three D's logo showing up, and any logo that's hard to read).

# STUCK RULE, BOTH PARTS
If the same failure survives three real attempts, or an audit hangs twice, stop that piece, push what works to a branch, and give me a short report: what's stuck, what you tried, what you need. My usage limits are tight.
